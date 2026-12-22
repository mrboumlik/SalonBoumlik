import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Bell,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Cloud,
  CloudOff,
  Edit3,
  Eye,
  EyeOff,
  FileText,
  Globe,
  Landmark,
  ListChecks,
  Megaphone,
  Plus,
  QrCode,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Sliders,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { Language } from '../types';
import { CIH_QR_IMAGE_SRC, compressBankQrImageFile } from '../utils/cihReceipt';
import { extractFirestoreFailure, FIRESTORE_DATABASE_ID } from '../utils/firebase';
import { MultiLangText, pickLang } from '../utils/i18n';
import { showToast } from '../utils/notifications';
import { formatDateTimeDMY, useTimeFormatMode } from '../utils/dateFormat';
import {
  BookingBannerConfig,
  BookingFieldOptionConfig,
  BookingFormFieldConfig,
  CONFIG_LANGUAGES,
  DEFAULT_BOOKING_TRACKING_CONFIG,
  LookupRulesConfig,
  PaymentMethodConfig,
  TrackingNoticeConfig,
  TrackingVisibleElement,
  resolveConfigText,
  saveBookingAndTrackingConfig,
  useBookingAndTrackingConfig,
} from '../utils/bookingTrackingStore';

interface AdminBookingTrackingConfigPanelProps {
  staffName: string;
}

function getLangValue(map: MultiLangText | undefined, targetLang: Language): string {
  if (!map) return '';
  return map[targetLang] ?? '';
}

function setLangValue(map: MultiLangText | undefined, targetLang: Language, value: string): MultiLangText {
  return {
    ...(map || {}),
    [targetLang]: value,
  };
}

function swapItems<T>(arr: T[], index: number, delta: -1 | 1): T[] {
  const nextIndex = index + delta;
  if (nextIndex < 0 || nextIndex >= arr.length) return arr;
  const copy = [...arr];
  const [moved] = copy.splice(index, 1);
  copy.splice(nextIndex, 0, moved);
  return copy;
}

export const AdminBookingTrackingConfigPanel: React.FC<AdminBookingTrackingConfigPanelProps> = ({
  staffName,
}) => {
  const { lang } = useLanguage();
  useTimeFormatMode();
  const config = useBookingAndTrackingConfig();

  // Which language the admin is currently editing in the configurator ('default' maps to 'ar' with fallback badge)
  const [editLocale, setEditLocale] = useState<'default' | Language>('ar');
  const activeEditLang: Language = editLocale === 'default' ? 'ar' : editLocale;
  const activeLangMeta = CONFIG_LANGUAGES.find((l) => l.code === activeEditLang) || CONFIG_LANGUAGES[0];

  const [bookingFieldsDraft, setBookingFieldsDraft] = useState<BookingFormFieldConfig[]>(config.bookingFields);
  const [paymentMethodsDraft, setPaymentMethodsDraft] = useState<PaymentMethodConfig[]>(config.paymentMethods);
  const [trackingElementsDraft, setTrackingElementsDraft] = useState<TrackingVisibleElement[]>(config.trackingElements);
  const [bookingBannersDraft, setBookingBannersDraft] = useState<BookingBannerConfig[]>(config.bookingBanners);
  const [trackingNoticesDraft, setTrackingNoticesDraft] = useState<TrackingNoticeConfig[]>(config.trackingNotices);
  const [lookupRulesDraft, setLookupRulesDraft] = useState<LookupRulesConfig>(config.lookupRules);

  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [saving, setSaving] = useState(false);
  const [publishState, setPublishState] = useState<'idle' | 'published' | 'failed'>('idle');
  const [saveErrorInfo, setSaveErrorInfo] = useState<{
    databaseId: string;
    docPath: string;
    operation: string;
    code: string;
    message: string;
  } | null>(null);
  const [expandedOptionsFieldId, setExpandedOptionsFieldId] = useState<string | null>(null);
  const [editingCustomFieldId, setEditingCustomFieldId] = useState<string | null>(null);

  // Sync live Firestore config into drafts when user does not have unsaved local edits
  useEffect(() => {
    if (hasUnsavedChanges) return;
    setBookingFieldsDraft(config.bookingFields);
    setPaymentMethodsDraft(config.paymentMethods);
    setTrackingElementsDraft(config.trackingElements);
    setBookingBannersDraft(config.bookingBanners);
    setTrackingNoticesDraft(config.trackingNotices);
    setLookupRulesDraft(config.lookupRules);
  }, [config, hasUnsavedChanges]);

  // New Custom Field modal state
  const [showNewFieldModal, setShowNewFieldModal] = useState(false);
  const [newFieldKey, setNewFieldKey] = useState('');
  const [newFieldLabel, setNewFieldLabel] = useState('');
  const [newFieldPlaceholder, setNewFieldPlaceholder] = useState('');
  const [newFieldHelper, setNewFieldHelper] = useState('');
  const [newFieldType, setNewFieldType] = useState<BookingFormFieldConfig['type']>('text');
  const [newFieldOptionsRaw, setNewFieldOptionsRaw] = useState('');

  // New Payment Method modal state
  const [showNewPaymentModal, setShowNewPaymentModal] = useState(false);
  const [newPayId, setNewPayId] = useState('');
  const [newPayName, setNewPayName] = useState('');
  const [newPayBadge, setNewPayBadge] = useState('');
  const [newPayHolder, setNewPayHolder] = useState('');
  const [newPayAccount, setNewPayAccount] = useState('');
  const [newPayQrUrl, setNewPayQrUrl] = useState('');
  const [newPayInstructions, setNewPayInstructions] = useState('');
  const [uploadingQrTargetId, setUploadingQrTargetId] = useState<string | null>(null);

  const handleBankQrFileSelect = async (target: 'new' | string, file: File | null) => {
    if (!file) return;
    setUploadingQrTargetId(target);
    try {
      const compressedDataUrl = await compressBankQrImageFile(file);
      if (target === 'new') {
        setNewPayQrUrl(compressedDataUrl);
      } else {
        setPaymentMethodsDraft((prev) =>
          prev.map((m) => (m.id === target ? { ...m, qrImageUrl: compressedDataUrl } : m))
        );
        setHasUnsavedChanges(true);
      }
      showToast('تم تحميل وضغط صورة رمز QR بنجاح ✓', '', 'success');
    } catch (err) {
      console.warn('Bank QR image upload failed:', err);
      showToast('تعذر قراءة الصورة. تأكد أنها صورة صالحة (PNG / JPG / WebP).', '', 'warning');
    } finally {
      setUploadingQrTargetId((prev) => (prev === target ? null : prev));
    }
  };

  const handlePersist = async (
    overrides?: {
      bookingFields?: BookingFormFieldConfig[];
      paymentMethods?: PaymentMethodConfig[];
      trackingElements?: TrackingVisibleElement[];
      bookingBanners?: BookingBannerConfig[];
      trackingNotices?: TrackingNoticeConfig[];
      lookupRules?: LookupRulesConfig;
    },
    successMsg = 'تم حفظ إعدادات الحجز والتتبع ومزامنتها عبر جميع اللغات ✓'
  ) => {
    const payload = {
      bookingFields: overrides?.bookingFields ?? bookingFieldsDraft,
      paymentMethods: overrides?.paymentMethods ?? paymentMethodsDraft,
      trackingElements: overrides?.trackingElements ?? trackingElementsDraft,
      bookingBanners: overrides?.bookingBanners ?? bookingBannersDraft,
      trackingNotices: overrides?.trackingNotices ?? trackingNoticesDraft,
      lookupRules: overrides?.lookupRules ?? lookupRulesDraft,
    };

    setSaving(true);
    setSaveErrorInfo(null);
    const docPath = 'settings/bookingAndTrackingConfig';
    const operation = 'setDoc';
    try {
      await saveBookingAndTrackingConfig(payload, staffName);
      setHasUnsavedChanges(false);
      setPublishState('published');
      setSaveErrorInfo(null);
      showToast(successMsg, `${docPath} • DB: ${FIRESTORE_DATABASE_ID}`, 'success');
    } catch (err) {
      const diag = extractFirestoreFailure(err, operation, docPath);
      console.error('[AdminBookingTrackingConfigPanel] Failed to save booking & tracking config:', {
        databaseId: diag.databaseId,
        docPath: diag.docPath,
        operation: diag.operation,
        errorCode: diag.errorCode,
        errorMessage: diag.errorMessage,
        err,
      });
      setPublishState('failed');
      setSaveErrorInfo({
        databaseId: diag.databaseId,
        docPath: diag.docPath,
        operation: diag.operation,
        code: diag.errorCode,
        message: diag.errorMessage,
      });
      showToast(
        `فشل النشر في Firestore ✗ (${diag.errorCode})`,
        `${diag.operation} → ${diag.docPath} (DB: ${diag.databaseId})`,
        'warning'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleAddCustomField = () => {
    if (!newFieldKey.trim() || !newFieldLabel.trim()) {
      showToast('أدخل مفتاح الحقل وعنوانه على الأقل.', '', 'warning');
      return;
    }
    const cleanKey = newFieldKey
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_]+/g, '_')
      .replace(/^_+|_+$/g, '') || `custom_${Date.now()}`;

    const initialLabel: MultiLangText = {
      ar: newFieldLabel.trim(),
      [activeEditLang]: newFieldLabel.trim(),
    };
    const initialPlaceholder: MultiLangText = {
      ar: newFieldPlaceholder.trim(),
      [activeEditLang]: newFieldPlaceholder.trim(),
    };
    const initialHelper: MultiLangText = {
      ar: newFieldHelper.trim(),
      [activeEditLang]: newFieldHelper.trim(),
    };

    const parsedChoiceOptions: BookingFieldOptionConfig[] | undefined =
      newFieldType === 'select'
        ? (newFieldOptionsRaw
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean).length > 0
            ? newFieldOptionsRaw
                .split(',')
                .map((s) => s.trim())
                .filter(Boolean)
            : ['خيار 1', 'خيار 2']
          ).map((text, idx) => ({
            id: `opt_${Date.now()}_${idx}`,
            value: `opt_${idx + 1}`,
            label: { ar: text, [activeEditLang]: text },
            visible: true,
          }))
        : undefined;

    const created: BookingFormFieldConfig = {
      id: `custom_${Date.now()}`,
      key: cleanKey,
      label: initialLabel,
      placeholder: initialPlaceholder,
      helper: initialHelper,
      visible: true,
      required: false,
      type: newFieldType,
      options: parsedChoiceOptions?.map((o) => o.value),
      choiceOptions: parsedChoiceOptions,
      isCustom: true,
    };

    const nextFields = [...bookingFieldsDraft, created];
    setBookingFieldsDraft(nextFields);
    if (created.type === 'select') {
      setExpandedOptionsFieldId(created.id);
    }
    setShowNewFieldModal(false);
    setNewFieldKey('');
    setNewFieldLabel('');
    setNewFieldPlaceholder('');
    setNewFieldHelper('');
    setNewFieldType('text');
    setNewFieldOptionsRaw('');
    void handlePersist({ bookingFields: nextFields }, 'تمت إضافة الحقل الجديد بنجاح ✓');
  };

  const handleAddPaymentMethod = () => {
    if (!newPayId.trim() || !newPayName.trim()) {
      showToast('أدخل معرف الطريقة واسمها على الأقل.', '', 'warning');
      return;
    }
    const cleanId =
      newPayId
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9_]+/g, '_')
        .replace(/^_+|_+$/g, '') || `bank_${Date.now()}`;

    const created: PaymentMethodConfig = {
      id: cleanId,
      name: { ar: newPayName.trim(), [activeEditLang]: newPayName.trim() },
      badge: { ar: newPayBadge.trim(), [activeEditLang]: newPayBadge.trim() },
      holderName: newPayHolder.trim() || 'HASSAN AIT BOUMLIK',
      accountNumber: newPayAccount.trim() || '',
      instructions: {
        ar: newPayInstructions.trim() || 'تحويل بنكي عبر التطبيق أو الوكالة',
        [activeEditLang]: newPayInstructions.trim() || 'تحويل بنكي عبر التطبيق أو الوكالة',
      },
      qrImageUrl: newPayQrUrl.trim() || undefined,
      isDefault: false,
      visible: true,
      isCustom: true,
    };

    const nextPayments = [...paymentMethodsDraft, created];
    setPaymentMethodsDraft(nextPayments);
    setShowNewPaymentModal(false);
    setNewPayId('');
    setNewPayName('');
    setNewPayBadge('');
    setNewPayHolder('');
    setNewPayAccount('');
    setNewPayQrUrl('');
    setNewPayInstructions('');
    void handlePersist({ paymentMethods: nextPayments }, 'تمت إضافة طريقة الدفع الجديدة بنجاح ✓');
  };

  const handleAddBanner = () => {
    const created: BookingBannerConfig = {
      id: `banner_${Date.now()}`,
      title: { ar: 'تنبيه جديد للحجز', fr: 'Information réservation', en: 'Booking Notice' },
      message: {
        ar: 'اكتب نص التنبيه الذي سيظهر للزبناء في خطوات الحجز...',
        fr: 'Message visible par les clients pendant la réservation...',
        en: 'Message displayed to clients during booking...',
      },
      visible: true,
      type: 'info',
      isCustom: true,
    };
    const nextBanners = [...bookingBannersDraft, created];
    setBookingBannersDraft(nextBanners);
    setHasUnsavedChanges(true);
  };

  const handleAddTrackingNotice = () => {
    const created: TrackingNoticeConfig = {
      id: `notice_${Date.now()}`,
      title: { ar: 'بطاقة تنبيه للزبون', fr: 'Information client', en: 'Client Notice' },
      notice: {
        ar: 'يرجى إحضار رمز التذكرة أو رقم الهاتف عند الوصول للصالون.',
        fr: 'Veuillez présenter votre code ticket à l’arrivée.',
        en: 'Please show your ticket code upon arrival.',
      },
      visible: true,
      type: 'info',
      isCustom: true,
    };
    const nextNotices = [...trackingNoticesDraft, created];
    setTrackingNoticesDraft(nextNotices);
    setHasUnsavedChanges(true);
  };

  const renderFallbackHint = (map: MultiLangText | undefined) => {
    if (activeEditLang === 'ar') return null;
    const fallbackText = resolveConfigText(map, 'ar');
    if (!fallbackText) return null;
    return (
      <div className="text-[10px] text-stone-400 dark:text-zinc-500 truncate">
        المرجع الافتراضي: <span className="font-semibold text-stone-600 dark:text-zinc-300">{fallbackText}</span>
      </div>
    );
  };

  return (
    <div className="space-y-6 pb-24" dir={lang === 'ar' ? 'rtl' : 'ltr'}>
      {/* Header Banner */}
      <div className="p-4 sm:p-6 rounded-2xl bg-white dark:bg-[#13151B] border border-amber-300/60 dark:border-amber-500/35 border-s-4 border-s-amber-600 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-2xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/35 flex items-center justify-center text-amber-700 dark:text-amber-400 shrink-0">
              <Sliders className="w-5 h-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white">
                  {pickLang(lang, {
                    ar: 'إعدادات الحجز والتتبع — التحكم الكامل متعدد اللغات',
                    fr: 'Configuration Réservation & Suivi Multilingue',
                    amz: 'ⵜⵉⵙⵖⴰⵍ ⵏ ⵓⵙⵉⵀⴰⵔ ⴷ ⵓⴹⴼⴰⵕ',
                    en: 'Multi-Language Booking & Tracking Config Center',
                    es: 'Configuración Multilingüe de Reserva y Seguimiento',
                    zh: '多语言预约与追踪动态配置中心',
                    pt: 'Configuração Multilíngue de Reserva e Rastreio',
                    de: 'Mehrsprachige Buchungs- & Tracking-Konfiguration',
                    hi: 'बहुभाषी बुकिंग और ट्रैकिंग कॉन्फ़िगरेशन सेंटर',
                  })}
                </h2>
                {hasUnsavedChanges ? (
                  <span className="px-2 py-0.5 rounded-md bg-amber-100 dark:bg-amber-500/20 border border-amber-300 dark:border-amber-500/40 text-[10px] font-black text-amber-900 dark:text-amber-200 inline-flex items-center gap-1">
                    <CloudOff className="w-3 h-3" />
                    <span>غير منشور بعد</span>
                  </span>
                ) : publishState === 'failed' || saveErrorInfo ? (
                  <span className="px-2 py-0.5 rounded-md bg-rose-100 dark:bg-rose-500/20 border border-rose-300 dark:border-rose-500/40 text-[10px] font-black text-rose-800 dark:text-rose-200 inline-flex items-center gap-1">
                    <CloudOff className="w-3 h-3" />
                    <span>فشل النشر في Firestore ✗</span>
                  </span>
                ) : (
                  <span className="px-2 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-500/20 border border-emerald-300 dark:border-emerald-500/40 text-[10px] font-black text-emerald-900 dark:text-emerald-200 inline-flex items-center gap-1">
                    <Cloud className="w-3 h-3" />
                    <span>منشور في Firestore ✓</span>
                  </span>
                )}
              </div>
              <p className="text-xs text-stone-600 dark:text-zinc-400 mt-0.5">
                {pickLang(lang, {
                  ar: 'تحكم في كل نصوص وخيارات الحجز، البنوك (CIH وغيرها)، وعناصر وإشعارات التتبع بجميع اللغات مع التراجع التلقائي للعربية عند ترك أي ترجمة فارغة (بدون المساس بأسعار الخدمات).',
                  fr: 'Contrôlez chaque champ, bannière, banque (CIH) et élément de suivi dans toutes les langues, sans toucher aux tarifs des services.',
                  amz: 'ⵙⵡⵓⴷⴷⵓ ⵉⴳⵔⴰⵏ ⵏ ⵓⵙⵉⵀⴰⵔ, ⵜⵉⵖⴰⵔⵉⵏ ⵏ ⵓⵅⵍⵍⵚ ⴷ ⵓⴹⴼⴰⵕ ⵙ ⵜⵓⵜⵍⴰⵢⵉⵏ ⵎⴰⵕⵕⴰ.',
                  en: 'Edit every booking field, option, banner, payment account (CIH), and tracking notice across all languages with automatic fallback (service prices remain untouched).',
                  es: 'Controla campos, opciones, bancos y seguimiento en todos los idiomas sin tocar precios.',
                  zh: '在所有支持语言中管理预约字段、选项、银行账户及追踪提示，留空将自动回退，不影响服务价格。',
                  pt: 'Controle campos, opções, bancos e rastreio em todos os idiomas sem alterar preços.',
                  de: 'Steuern Sie Buchungsfelder, Optionen, Banken und Tracking-Hinweise in allen Sprachen ohne Preisänderungen.',
                  hi: 'सभी भाषाओं में बुकिंग फ़ील्ड, विकल्प, बैंक और ट्रैकिंग नोटिस नियंत्रित करें (सेवा कीमतें अपरिवर्तित रहती हैं)।',
                })}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {hasUnsavedChanges && (
              <button
                type="button"
                onClick={() => {
                  setBookingFieldsDraft(config.bookingFields);
                  setPaymentMethodsDraft(config.paymentMethods);
                  setTrackingElementsDraft(config.trackingElements);
                  setBookingBannersDraft(config.bookingBanners);
                  setTrackingNoticesDraft(config.trackingNotices);
                  setLookupRulesDraft(config.lookupRules);
                  setHasUnsavedChanges(false);
                }}
                className="min-h-[42px] px-3.5 py-2 rounded-xl bg-stone-100 dark:bg-zinc-800 hover:bg-stone-200 dark:hover:bg-zinc-700 text-stone-700 dark:text-zinc-300 font-bold text-xs flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>تراجع</span>
              </button>
            )}
            <button
              type="button"
              disabled={saving}
              onClick={() => void handlePersist()}
              className={`min-h-[42px] px-5 py-2.5 rounded-xl font-black text-xs flex items-center justify-center gap-2 shadow-sm cursor-pointer disabled:opacity-60 ${
                hasUnsavedChanges
                  ? 'bg-amber-500 hover:bg-amber-400 text-black'
                  : 'bg-zinc-900 dark:bg-amber-500 hover:bg-zinc-800 dark:hover:bg-amber-400 text-white dark:text-zinc-950'
              }`}
            >
              {saving ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              <span>{hasUnsavedChanges ? 'حفظ التغييرات غير المحفوظة' : 'حفظ التعديلات الشاملة'}</span>
            </button>
          </div>
        </div>

        {saveErrorInfo && (
          <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-300 dark:border-rose-500/40 text-rose-950 dark:text-rose-100 space-y-1.5 text-xs">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-start gap-2 min-w-0 flex-1">
                <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                <div className="space-y-1 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5 font-black">
                    <span>فشل النشر في Firestore ✗ (مع السبب)</span>
                    <span dir="ltr" className="px-1.5 py-0.5 rounded bg-rose-600 text-white text-[10px] font-mono">
                      {saveErrorInfo.code}
                    </span>
                    <span dir="ltr" className="px-1.5 py-0.5 rounded bg-white/80 dark:bg-zinc-900 border border-rose-300 dark:border-rose-500/40 text-[10px] font-mono">
                      {`${saveErrorInfo.operation} → ${saveErrorInfo.docPath}`}
                    </span>
                    <span dir="ltr" className="px-1.5 py-0.5 rounded bg-white/80 dark:bg-zinc-900 border border-rose-300 dark:border-rose-500/40 text-[10px] font-mono">
                      {`DB: ${saveErrorInfo.databaseId}`}
                    </span>
                  </div>
                  {saveErrorInfo.message && (
                    <p dir="ltr" className="text-[10px] font-mono text-rose-800 dark:text-rose-200 break-all">
                      {saveErrorInfo.message}
                    </p>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSaveErrorInfo(null)}
                aria-label="Close error banner"
                className="p-1 rounded-lg hover:bg-rose-200/60 dark:hover:bg-rose-500/20 text-rose-700 dark:text-rose-300 shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Multi-Language Editor Switcher */}
        <div className="p-3 rounded-xl bg-stone-50 dark:bg-zinc-900/70 border border-stone-200 dark:border-zinc-800 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 font-black text-slate-800 dark:text-zinc-100">
              <Globe className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              <span>لغة التحرير الحالية:</span>
              <span className="px-2 py-0.5 rounded-md bg-amber-500/15 border border-amber-500/30 text-amber-800 dark:text-amber-300 font-bold">
                {editLocale === 'default'
                  ? 'الافتراضي / الكل (العربية)'
                  : `${activeLangMeta.label} (${activeLangMeta.nativeName})`}
              </span>
            </div>
            <span className="text-[11px] text-stone-500 dark:text-zinc-400">
              إذا تُرك أي حقل فارغاً في لغة معينة، يظهر النص العربي/الافتراضي تلقائياً للزبون.
            </span>
          </div>

          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setEditLocale('default')}
              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                editLocale === 'default'
                  ? 'bg-zinc-900 dark:bg-amber-500 text-white dark:text-black border-zinc-900 dark:border-amber-500'
                  : 'bg-white dark:bg-zinc-950 text-stone-700 dark:text-zinc-300 border-stone-200 dark:border-zinc-800 hover:border-amber-400'
              }`}
            >
              افتراضي / الكل
            </button>
            {CONFIG_LANGUAGES.map((item) => {
              const isSelected = editLocale === item.code;
              return (
                <button
                  key={item.code}
                  type="button"
                  onClick={() => setEditLocale(item.code)}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer flex items-center gap-1.5 ${
                    isSelected
                      ? 'bg-amber-500 text-black border-amber-500 shadow-2xs'
                      : 'bg-white dark:bg-zinc-950 text-stone-700 dark:text-zinc-300 border-stone-200 dark:border-zinc-800 hover:border-amber-400'
                  }`}
                >
                  <span className="font-mono text-[10px] opacity-75">{item.shortCode}</span>
                  <span>{item.nativeName}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* SECTION 1: Booking Fields & Banners Manager (`بلاصة الحجز`) */}
      <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#13151B] border border-stone-200 dark:border-zinc-800 shadow-xs space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 dark:border-zinc-800 pb-3">
          <div className="flex items-center gap-2">
            <CalendarDays className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            <h3 className="text-sm font-black text-slate-900 dark:text-white">
              1. إدارة حقول وخيارات ولافتات الحجز («بلاصة الحجز»)
            </h3>
          </div>
          <button
            type="button"
            onClick={() => setShowNewFieldModal(true)}
            className="px-3 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 text-amber-800 dark:text-amber-300 font-bold text-xs flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>إضافة حقل جديد</span>
          </button>
        </div>

        <div className="space-y-3">
          {bookingFieldsDraft.map((field, idx) => {
            const isSelect = field.type === 'select';
            const optionsList = field.choiceOptions || [];
            const showOptions = expandedOptionsFieldId === field.id;
            const showCustomMeta = editingCustomFieldId === field.id;

            return (
              <div
                key={field.id}
                className={`p-3.5 rounded-xl border space-y-3 ${
                  field.visible
                    ? 'bg-stone-50/70 dark:bg-zinc-900/60 border-stone-200 dark:border-zinc-800'
                    : 'bg-zinc-100/60 dark:bg-zinc-950/40 border-dashed border-zinc-300 dark:border-zinc-800 opacity-75'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="w-6 h-6 rounded-lg bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 font-mono text-xs flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    <span className="font-mono text-[11px] font-bold text-slate-700 dark:text-zinc-200">
                      {field.key}
                    </span>
                    <span className="text-[10px] font-mono text-stone-500 dark:text-zinc-400 px-1.5 py-0.5 rounded bg-stone-200 dark:bg-zinc-800">
                      {field.type}
                    </span>
                    {field.isCustom && (
                      <span className="text-[10px] font-bold text-purple-700 dark:text-purple-300 bg-purple-100 dark:bg-purple-950/40 px-1.5 py-0.5 rounded">
                        مخصص
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => {
                        setBookingFieldsDraft((prev) => swapItems(prev, idx, -1));
                        setHasUnsavedChanges(true);
                      }}
                      className="p-1.5 rounded-lg border border-stone-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-stone-600 dark:text-zinc-300 disabled:opacity-35 cursor-pointer"
                      title="تحريك للأعلى"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === bookingFieldsDraft.length - 1}
                      onClick={() => {
                        setBookingFieldsDraft((prev) => swapItems(prev, idx, 1));
                        setHasUnsavedChanges(true);
                      }}
                      className="p-1.5 rounded-lg border border-stone-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-stone-600 dark:text-zinc-300 disabled:opacity-35 cursor-pointer"
                      title="تحريك للأسفل"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setBookingFieldsDraft((prev) =>
                          prev.map((f) => (f.id === field.id ? { ...f, required: !f.required } : f))
                        );
                        setHasUnsavedChanges(true);
                      }}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-bold border cursor-pointer transition-colors ${
                        field.required
                          ? 'bg-amber-500 text-black border-amber-500'
                          : 'bg-white dark:bg-zinc-900 text-stone-600 dark:text-zinc-400 border-stone-200 dark:border-zinc-700'
                      }`}
                    >
                      {field.required ? 'إجباري' : 'اختياري'}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setBookingFieldsDraft((prev) =>
                          prev.map((f) => (f.id === field.id ? { ...f, visible: !f.visible } : f))
                        );
                        setHasUnsavedChanges(true);
                      }}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-bold border cursor-pointer flex items-center gap-1 transition-colors ${
                        field.visible
                          ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-500/40'
                          : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 border-zinc-300 dark:border-zinc-700'
                      }`}
                    >
                      {field.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                      <span>{field.visible ? 'ظاهر' : 'مخفي'}</span>
                    </button>

                    {isSelect && (field.isCustom || field.key === 'drinkPreference') && (
                      <button
                        type="button"
                        onClick={() => setExpandedOptionsFieldId(showOptions ? null : field.id)}
                        className="px-2.5 py-1.5 rounded-lg text-xs font-bold border border-sky-300 dark:border-sky-500/40 bg-sky-50 dark:bg-sky-950/30 text-sky-800 dark:text-sky-300 flex items-center gap-1 cursor-pointer"
                      >
                        <ListChecks className="w-3.5 h-3.5" />
                        <span>الخيارات ({optionsList.length})</span>
                        {showOptions ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                      </button>
                    )}

                    {field.isCustom && (
                      <>
                        <button
                          type="button"
                          onClick={() => setEditingCustomFieldId(showCustomMeta ? null : field.id)}
                          className="p-1.5 rounded-lg bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700 text-stone-700 dark:text-zinc-300 cursor-pointer"
                          title="تعديل خصائص الحقل"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const next = bookingFieldsDraft.filter((f) => f.id !== field.id);
                            setBookingFieldsDraft(next);
                            setHasUnsavedChanges(true);
                          }}
                          className="p-1.5 rounded-lg bg-red-50 dark:bg-red-950/30 text-red-600 border border-red-200 dark:border-red-500/40 hover:bg-red-100 cursor-pointer"
                          title="حذف الحقل المخصص"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {/* Custom Field Meta Editor */}
                {field.isCustom && showCustomMeta && (
                  <div className="p-3 rounded-lg bg-white dark:bg-zinc-950 border border-purple-200 dark:border-purple-500/30 grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                    <div>
                      <label className="text-[10px] font-bold text-stone-500 block mb-1">مفتاح الحقل (Key):</label>
                      <input
                        type="text"
                        dir="ltr"
                        value={field.key}
                        onChange={(e) => {
                          const val = e.target.value;
                          setBookingFieldsDraft((prev) =>
                            prev.map((f) => (f.id === field.id ? { ...f, key: val } : f))
                          );
                          setHasUnsavedChanges(true);
                        }}
                        className="w-full px-2.5 py-1.5 rounded-lg bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700 font-mono text-xs"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-stone-500 block mb-1">نوع الحقل (Type):</label>
                      <select
                        value={field.type}
                        onChange={(e) => {
                          const nextType = e.target.value as BookingFormFieldConfig['type'];
                          setBookingFieldsDraft((prev) =>
                            prev.map((f) =>
                              f.id === field.id
                                ? {
                                    ...f,
                                    type: nextType,
                                    choiceOptions:
                                      nextType === 'select' && (!f.choiceOptions || f.choiceOptions.length === 0)
                                        ? [
                                            {
                                              id: `opt_${Date.now()}_1`,
                                              value: 'opt_1',
                                              label: { ar: 'خيار 1', fr: 'Option 1', en: 'Option 1' },
                                              visible: true,
                                            },
                                          ]
                                        : f.choiceOptions,
                                  }
                                : f
                            )
                          );
                          setHasUnsavedChanges(true);
                        }}
                        className="w-full px-2.5 py-1.5 rounded-lg bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700 text-xs"
                      >
                        <option value="text">نص قصير (Text)</option>
                        <option value="tel">هاتف (Tel)</option>
                        <option value="email">بريد إلكتروني (Email)</option>
                        <option value="textarea">نص طويل (Textarea)</option>
                        <option value="select">قائمة خيارات (Select)</option>
                        <option value="checkbox">خيار تفعيل (Checkbox)</option>
                      </select>
                    </div>
                  </div>
                )}

                {/* Per-Language Label / Placeholder / Helper Inputs */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-xs">
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-stone-500 dark:text-zinc-400 block">
                      العنوان ({activeLangMeta.shortCode}):
                    </label>
                    <input
                      type="text"
                      dir={activeLangMeta.dir}
                      value={getLangValue(field.label, activeEditLang)}
                      onChange={(e) => {
                        const val = e.target.value;
                        setBookingFieldsDraft((prev) =>
                          prev.map((f) =>
                            f.id === field.id ? { ...f, label: setLangValue(f.label, activeEditLang, val) } : f
                          )
                        );
                        setHasUnsavedChanges(true);
                      }}
                      placeholder={resolveConfigText(field.label, 'ar', 'عنوان الحقل')}
                      className="w-full bg-white dark:bg-zinc-950 border border-stone-200 dark:border-zinc-700 rounded-lg px-2.5 py-1.5 font-bold text-slate-900 dark:text-white focus:border-amber-500 outline-none"
                    />
                    {renderFallbackHint(field.label)}
                  </div>

                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-stone-500 dark:text-zinc-400 block">
                      النص التوضيحي / Placeholder ({activeLangMeta.shortCode}):
                    </label>
                    <input
                      type="text"
                      dir={activeLangMeta.dir}
                      value={getLangValue(field.placeholder, activeEditLang)}
                      onChange={(e) => {
                        const val = e.target.value;
                        setBookingFieldsDraft((prev) =>
                          prev.map((f) =>
                            f.id === field.id
                              ? { ...f, placeholder: setLangValue(f.placeholder, activeEditLang, val) }
                              : f
                          )
                        );
                        setHasUnsavedChanges(true);
                      }}
                      placeholder={resolveConfigText(field.placeholder, 'ar', '...')}
                      className="w-full bg-white dark:bg-zinc-950 border border-stone-200 dark:border-zinc-700 rounded-lg px-2.5 py-1.5 text-slate-800 dark:text-zinc-200 focus:border-amber-500 outline-none"
                    />
                    {renderFallbackHint(field.placeholder)}
                  </div>

                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-stone-500 dark:text-zinc-400 block">
                      وصف إضافي / Helper ({activeLangMeta.shortCode}):
                    </label>
                    <input
                      type="text"
                      dir={activeLangMeta.dir}
                      value={getLangValue(field.helper, activeEditLang)}
                      onChange={(e) => {
                        const val = e.target.value;
                        setBookingFieldsDraft((prev) =>
                          prev.map((f) =>
                            f.id === field.id
                              ? { ...f, helper: setLangValue(f.helper, activeEditLang, val) }
                              : f
                          )
                        );
                        setHasUnsavedChanges(true);
                      }}
                      placeholder={resolveConfigText(field.helper, 'ar', 'نص مساعدة أسفل الحقل (اختياري)...')}
                      className="w-full bg-white dark:bg-zinc-950 border border-stone-200 dark:border-zinc-700 rounded-lg px-2.5 py-1.5 text-stone-700 dark:text-zinc-300 focus:border-amber-500 outline-none"
                    />
                    {renderFallbackHint(field.helper)}
                  </div>
                </div>

                {/* Select Options Manager */}
                {isSelect && showOptions && (
                  <div className="p-3 rounded-xl bg-white dark:bg-zinc-950 border border-sky-200 dark:border-sky-500/30 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-black text-sky-900 dark:text-sky-200">
                        خيارات القائمة ({activeLangMeta.shortCode}):
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          const newOpt: BookingFieldOptionConfig = {
                            id: `opt_${Date.now()}`,
                            value: `opt_${optionsList.length + 1}`,
                            label: {
                              ar: `خيار ${optionsList.length + 1}`,
                              [activeEditLang]: `Option ${optionsList.length + 1}`,
                            },
                            visible: true,
                          };
                          setBookingFieldsDraft((prev) =>
                            prev.map((f) => {
                              if (f.id !== field.id) return f;
                              const nextOpts = [...(f.choiceOptions || []), newOpt];
                              return {
                                ...f,
                                choiceOptions: nextOpts,
                                options: nextOpts.map((o) => o.value),
                              };
                            })
                          );
                          setHasUnsavedChanges(true);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-sky-500/15 text-sky-800 dark:text-sky-300 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                        <span>إضافة خيار</span>
                      </button>
                    </div>

                    {optionsList.length === 0 ? (
                      <p className="text-[11px] text-stone-400">لا توجد خيارات بعد.</p>
                    ) : (
                      <div className="space-y-2">
                        {optionsList.map((opt, optIdx) => (
                          <div
                            key={opt.id}
                            className="flex flex-wrap sm:flex-nowrap items-center gap-2 p-2 rounded-lg bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800"
                          >
                            <input
                              type="text"
                              dir="ltr"
                              value={opt.value}
                              onChange={(e) => {
                                const val = e.target.value;
                                setBookingFieldsDraft((prev) =>
                                  prev.map((f) => {
                                    if (f.id !== field.id) return f;
                                    const nextOpts = (f.choiceOptions || []).map((o) =>
                                      o.id === opt.id ? { ...o, value: val } : o
                                    );
                                    return {
                                      ...f,
                                      choiceOptions: nextOpts,
                                      options: nextOpts.map((o) => o.value),
                                    };
                                  })
                                );
                                setHasUnsavedChanges(true);
                              }}
                              className="w-24 bg-white dark:bg-zinc-950 border border-stone-200 dark:border-zinc-700 rounded px-2 py-1 text-[11px] font-mono"
                              placeholder="value"
                            />
                            <input
                              type="text"
                              dir={activeLangMeta.dir}
                              value={getLangValue(opt.label, activeEditLang)}
                              onChange={(e) => {
                                const val = e.target.value;
                                setBookingFieldsDraft((prev) =>
                                  prev.map((f) => {
                                    if (f.id !== field.id) return f;
                                    const nextOpts = (f.choiceOptions || []).map((o) =>
                                      o.id === opt.id
                                        ? { ...o, label: setLangValue(o.label, activeEditLang, val) }
                                        : o
                                    );
                                    return { ...f, choiceOptions: nextOpts };
                                  })
                                );
                                setHasUnsavedChanges(true);
                              }}
                              placeholder={resolveConfigText(opt.label, 'ar', 'اسم الخيار')}
                              className="flex-1 min-w-[140px] bg-white dark:bg-zinc-950 border border-stone-200 dark:border-zinc-700 rounded px-2.5 py-1 text-xs font-semibold"
                            />
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                disabled={optIdx === 0}
                                onClick={() => {
                                  setBookingFieldsDraft((prev) =>
                                    prev.map((f) => {
                                      if (f.id !== field.id) return f;
                                      const nextOpts = swapItems(f.choiceOptions || [], optIdx, -1);
                                      return {
                                        ...f,
                                        choiceOptions: nextOpts,
                                        options: nextOpts.map((o) => o.value),
                                      };
                                    })
                                  );
                                  setHasUnsavedChanges(true);
                                }}
                                className="p-1 rounded border border-stone-200 dark:border-zinc-700 disabled:opacity-35 cursor-pointer"
                              >
                                <ArrowUp className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                disabled={optIdx === optionsList.length - 1}
                                onClick={() => {
                                  setBookingFieldsDraft((prev) =>
                                    prev.map((f) => {
                                      if (f.id !== field.id) return f;
                                      const nextOpts = swapItems(f.choiceOptions || [], optIdx, 1);
                                      return {
                                        ...f,
                                        choiceOptions: nextOpts,
                                        options: nextOpts.map((o) => o.value),
                                      };
                                    })
                                  );
                                  setHasUnsavedChanges(true);
                                }}
                                className="p-1 rounded border border-stone-200 dark:border-zinc-700 disabled:opacity-35 cursor-pointer"
                              >
                                <ArrowDown className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setBookingFieldsDraft((prev) =>
                                    prev.map((f) => {
                                      if (f.id !== field.id) return f;
                                      const nextOpts = (f.choiceOptions || []).map((o) =>
                                        o.id === opt.id ? { ...o, visible: !o.visible } : o
                                      );
                                      return { ...f, choiceOptions: nextOpts };
                                    })
                                  );
                                  setHasUnsavedChanges(true);
                                }}
                                className={`p-1 rounded border cursor-pointer ${
                                  opt.visible
                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-300'
                                    : 'bg-zinc-200 text-zinc-600 border-zinc-300'
                                }`}
                              >
                                {opt.visible ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setBookingFieldsDraft((prev) =>
                                    prev.map((f) => {
                                      if (f.id !== field.id) return f;
                                      const nextOpts = (f.choiceOptions || []).filter((o) => o.id !== opt.id);
                                      return {
                                        ...f,
                                        choiceOptions: nextOpts,
                                        options: nextOpts.map((o) => o.value),
                                      };
                                    })
                                  );
                                  setHasUnsavedChanges(true);
                                }}
                                className="p-1 rounded bg-red-50 text-red-600 border border-red-200 cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Booking Banners Sub-section */}
        <div className="pt-4 border-t border-stone-100 dark:border-zinc-800 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Megaphone className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              <h4 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white">
                لافتات وتنبيهات أعلى صفحة الحجز
              </h4>
            </div>
            <button
              type="button"
              onClick={handleAddBanner}
              className="px-3 py-1.5 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-800 dark:text-amber-300 font-bold text-xs flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>إضافة لافتة حجز</span>
            </button>
          </div>

          {bookingBannersDraft.length === 0 ? (
            <p className="text-xs text-stone-500 dark:text-zinc-400 bg-stone-50 dark:bg-zinc-900/50 p-3 rounded-xl border border-dashed border-stone-200 dark:border-zinc-800">
              لا توجد لافتات مضافة حالياً. اضغط «إضافة لافتة حجز» لعرض رسالة أو إعلان مخصص في صفحة الحجز.
            </p>
          ) : (
            <div className="space-y-2.5">
              {bookingBannersDraft.map((banner, bIdx) => (
                <div
                  key={banner.id}
                  className={`p-3.5 rounded-xl border space-y-2.5 ${
                    banner.visible
                      ? 'bg-amber-50/40 dark:bg-amber-950/15 border-amber-200 dark:border-amber-500/30'
                      : 'bg-zinc-100/60 dark:bg-zinc-950/40 border-dashed border-zinc-300 opacity-75'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <select
                      value={banner.type}
                      onChange={(e) => {
                        const nextType = e.target.value as BookingBannerConfig['type'];
                        setBookingBannersDraft((prev) =>
                          prev.map((b) => (b.id === banner.id ? { ...b, type: nextType } : b))
                        );
                        setHasUnsavedChanges(true);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700 text-xs font-bold"
                    >
                      <option value="info">معلومة (أزرق/رمادي)</option>
                      <option value="warning">تنبيه مهم (أصفر)</option>
                      <option value="success">بشرى / عرض (أخضر)</option>
                    </select>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={bIdx === 0}
                        onClick={() => {
                          setBookingBannersDraft((prev) => swapItems(prev, bIdx, -1));
                          setHasUnsavedChanges(true);
                        }}
                        className="p-1.5 rounded-lg border border-stone-200 dark:border-zinc-700 disabled:opacity-35 cursor-pointer"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={bIdx === bookingBannersDraft.length - 1}
                        onClick={() => {
                          setBookingBannersDraft((prev) => swapItems(prev, bIdx, 1));
                          setHasUnsavedChanges(true);
                        }}
                        className="p-1.5 rounded-lg border border-stone-200 dark:border-zinc-700 disabled:opacity-35 cursor-pointer"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setBookingBannersDraft((prev) =>
                            prev.map((b) => (b.id === banner.id ? { ...b, visible: !b.visible } : b))
                          );
                          setHasUnsavedChanges(true);
                        }}
                        className={`px-2.5 py-1 rounded-lg border text-xs font-bold flex items-center gap-1 cursor-pointer ${
                          banner.visible
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-300'
                            : 'bg-zinc-200 text-zinc-600 border-zinc-300'
                        }`}
                      >
                        {banner.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                        <span>{banner.visible ? 'ظاهر' : 'مخفي'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setBookingBannersDraft((prev) => prev.filter((b) => b.id !== banner.id));
                          setHasUnsavedChanges(true);
                        }}
                        className="p-1.5 rounded-lg bg-red-50 text-red-600 border border-red-200 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
                    <div className="space-y-1">
                      <label className="text-[10px] font-bold text-stone-500 block">
                        عنوان اللافتة ({activeLangMeta.shortCode}):
                      </label>
                      <input
                        type="text"
                        dir={activeLangMeta.dir}
                        value={getLangValue(banner.title, activeEditLang)}
                        onChange={(e) => {
                          const val = e.target.value;
                          setBookingBannersDraft((prev) =>
                            prev.map((b) =>
                              b.id === banner.id ? { ...b, title: setLangValue(b.title, activeEditLang, val) } : b
                            )
                          );
                          setHasUnsavedChanges(true);
                        }}
                        placeholder={resolveConfigText(banner.title, 'ar', 'عنوان اللافتة')}
                        className="w-full bg-white dark:bg-zinc-950 border border-stone-200 dark:border-zinc-700 rounded-lg px-2.5 py-1.5 font-bold"
                      />
                      {renderFallbackHint(banner.title)}
                    </div>
                    <div className="space-y-1">
                      <label className="text-[10px] font-bold text-stone-500 block">
                        نص الرسالة ({activeLangMeta.shortCode}):
                      </label>
                      <input
                        type="text"
                        dir={activeLangMeta.dir}
                        value={getLangValue(banner.message, activeEditLang)}
                        onChange={(e) => {
                          const val = e.target.value;
                          setBookingBannersDraft((prev) =>
                            prev.map((b) =>
                              b.id === banner.id ? { ...b, message: setLangValue(b.message, activeEditLang, val) } : b
                            )
                          );
                          setHasUnsavedChanges(true);
                        }}
                        placeholder={resolveConfigText(banner.message, 'ar', 'نص الرسالة')}
                        className="w-full bg-white dark:bg-zinc-950 border border-stone-200 dark:border-zinc-700 rounded-lg px-2.5 py-1.5"
                      />
                      {renderFallbackHint(banner.message)}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* SECTION 2: Payment & Bank Methods Manager (`البنوك وطرق الدفع`) */}
      <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#13151B] border border-stone-200 dark:border-zinc-800 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 dark:border-zinc-800 pb-3">
          <div className="flex items-center gap-2">
            <Landmark className="w-4 h-4 text-sky-600 dark:text-sky-400" />
            <h3 className="text-sm font-black text-slate-900 dark:text-white">
              2. إدارة البنوك وطرق الدفع (CIH Bank والمزيد)
            </h3>
          </div>
          <button
            type="button"
            onClick={() => setShowNewPaymentModal(true)}
            className="px-3 py-1.5 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/35 text-sky-800 dark:text-sky-300 font-bold text-xs flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>إضافة بنك / طريقة دفع</span>
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
          {paymentMethodsDraft.map((method, mIdx) => (
            <div
              key={method.id}
              className={`p-4 rounded-xl border space-y-3 ${
                method.visible
                  ? 'bg-sky-50/40 dark:bg-sky-950/20 border-sky-200 dark:border-sky-500/30'
                  : 'bg-zinc-100/60 dark:bg-zinc-950/40 border-dashed border-zinc-300 dark:border-zinc-800 opacity-75'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-[11px] font-bold text-sky-800 dark:text-sky-300">
                  {method.id}
                </span>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    disabled={mIdx === 0}
                    onClick={() => {
                      setPaymentMethodsDraft((prev) => swapItems(prev, mIdx, -1));
                      setHasUnsavedChanges(true);
                    }}
                    className="p-1 rounded border border-stone-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 disabled:opacity-35 cursor-pointer"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={mIdx === paymentMethodsDraft.length - 1}
                    onClick={() => {
                      setPaymentMethodsDraft((prev) => swapItems(prev, mIdx, 1));
                      setHasUnsavedChanges(true);
                    }}
                    className="p-1 rounded border border-stone-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 disabled:opacity-35 cursor-pointer"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPaymentMethodsDraft((prev) =>
                        prev.map((m) => (m.id === method.id ? { ...m, isDefault: true } : { ...m, isDefault: false }))
                      );
                      setHasUnsavedChanges(true);
                    }}
                    className={`px-2 py-1 rounded text-[10px] font-bold border cursor-pointer ${
                      method.isDefault
                        ? 'bg-sky-600 text-white border-sky-600'
                        : 'bg-white dark:bg-zinc-900 text-stone-600 dark:text-zinc-400 border-stone-200 dark:border-zinc-700'
                    }`}
                  >
                    {method.isDefault ? 'الافتراضي' : 'جعله افتراضي'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPaymentMethodsDraft((prev) =>
                        prev.map((m) => (m.id === method.id ? { ...m, visible: !m.visible } : m))
                      );
                      setHasUnsavedChanges(true);
                    }}
                    className={`p-1 rounded border cursor-pointer ${
                      method.visible
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-300'
                        : 'bg-zinc-200 text-zinc-600 border-zinc-300'
                    }`}
                  >
                    {method.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                  </button>
                  {method.isCustom && (
                    <button
                      type="button"
                      onClick={() => {
                        setPaymentMethodsDraft((prev) => prev.filter((m) => m.id !== method.id));
                        setHasUnsavedChanges(true);
                      }}
                      className="p-1 rounded bg-red-50 text-red-600 border border-red-200 cursor-pointer"
                      title="حذف طريقة الدفع"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                <div className="space-y-1">
                  <span className="text-[10px] text-stone-500 font-bold block">
                    اسم البنك / الطريقة ({activeLangMeta.shortCode}):
                  </span>
                  <input
                    type="text"
                    dir={activeLangMeta.dir}
                    value={getLangValue(method.name, activeEditLang)}
                    onChange={(e) => {
                      const val = e.target.value;
                      setPaymentMethodsDraft((prev) =>
                        prev.map((m) =>
                          m.id === method.id ? { ...m, name: setLangValue(m.name, activeEditLang, val) } : m
                        )
                      );
                      setHasUnsavedChanges(true);
                    }}
                    placeholder={resolveConfigText(method.name, 'ar', 'اسم طريقة الدفع')}
                    className="w-full bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700 rounded-lg px-2.5 py-1.5 font-black text-slate-900 dark:text-white"
                  />
                  {renderFallbackHint(method.name)}
                </div>

                <div className="space-y-1">
                  <span className="text-[10px] text-stone-500 font-bold block">
                    الشارة / Badge ({activeLangMeta.shortCode}):
                  </span>
                  <input
                    type="text"
                    dir={activeLangMeta.dir}
                    value={getLangValue(method.badge, activeEditLang)}
                    onChange={(e) => {
                      const val = e.target.value;
                      setPaymentMethodsDraft((prev) =>
                        prev.map((m) =>
                          m.id === method.id ? { ...m, badge: setLangValue(m.badge, activeEditLang, val) } : m
                        )
                      );
                      setHasUnsavedChanges(true);
                    }}
                    placeholder={resolveConfigText(method.badge, 'ar', 'اختياري / مباشر...')}
                    className="w-full bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700 rounded-lg px-2.5 py-1.5 text-slate-800 dark:text-zinc-200"
                  />
                  {renderFallbackHint(method.badge)}
                </div>

                <div>
                  <span className="text-[10px] text-stone-500 font-bold block">اسم صاحب الحساب:</span>
                  <input
                    type="text"
                    value={method.holderName}
                    onChange={(e) => {
                      const val = e.target.value;
                      setPaymentMethodsDraft((prev) =>
                        prev.map((m) => (m.id === method.id ? { ...m, holderName: val } : m))
                      );
                      setHasUnsavedChanges(true);
                    }}
                    className="w-full bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700 rounded-lg px-2.5 py-1.5 font-bold text-slate-900 dark:text-white mt-0.5"
                  />
                </div>

                <div>
                  <span className="text-[10px] text-stone-500 font-bold block">رقم الحساب / RIB:</span>
                  <input
                    type="text"
                    dir="ltr"
                    value={method.accountNumber}
                    onChange={(e) => {
                      const val = e.target.value;
                      setPaymentMethodsDraft((prev) =>
                        prev.map((m) => (m.id === method.id ? { ...m, accountNumber: val } : m))
                      );
                      setHasUnsavedChanges(true);
                    }}
                    className="w-full bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700 rounded-lg px-2.5 py-1.5 font-mono font-black text-sky-700 dark:text-sky-300 mt-0.5"
                  />
                </div>
              </div>

              <div className="space-y-1 text-xs">
                <span className="text-[10px] text-stone-500 font-bold block">
                  تعليمات الدفع ({activeLangMeta.shortCode}):
                </span>
                <input
                  type="text"
                  dir={activeLangMeta.dir}
                  value={getLangValue(method.instructions, activeEditLang)}
                  onChange={(e) => {
                    const val = e.target.value;
                    setPaymentMethodsDraft((prev) =>
                      prev.map((m) =>
                        m.id === method.id
                          ? { ...m, instructions: setLangValue(m.instructions, activeEditLang, val) }
                          : m
                      )
                    );
                    setHasUnsavedChanges(true);
                  }}
                  placeholder={resolveConfigText(method.instructions, 'ar', 'تعليمات التحويل للزبون')}
                  className="w-full bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700 rounded-lg px-2.5 py-1.5 text-stone-700 dark:text-zinc-300"
                />
                {renderFallbackHint(method.instructions)}
              </div>

              <div className="space-y-1.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[10px] text-stone-500 font-bold flex items-center gap-1">
                    <QrCode className="w-3 h-3" />
                    <span>صورة أو رابط رمز QR (اختياري):</span>
                  </span>
                  {method.id === 'cih_bank' && method.qrImageUrl !== CIH_QR_IMAGE_SRC && (
                    <button
                      type="button"
                      onClick={() => {
                        setPaymentMethodsDraft((prev) =>
                          prev.map((m) => (m.id === method.id ? { ...m, qrImageUrl: CIH_QR_IMAGE_SRC } : m))
                        );
                        setHasUnsavedChanges(true);
                      }}
                      className="text-[10px] font-bold text-amber-700 dark:text-amber-300 underline cursor-pointer"
                    >
                      استعادة QR الافتراضي لـ CIH
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <label
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border font-bold text-[11px] cursor-pointer transition-colors ${
                      uploadingQrTargetId === method.id
                        ? 'bg-sky-50 dark:bg-sky-950/40 border-sky-300 dark:border-sky-600 text-sky-700 dark:text-sky-300'
                        : 'bg-sky-600 hover:bg-sky-500 border-sky-600 text-white'
                    }`}
                  >
                    <Upload className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {uploadingQrTargetId === method.id
                        ? 'جاري تجهيز الصورة...'
                        : 'تحميل صورة من الهاتف'}
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      disabled={uploadingQrTargetId === method.id}
                      onChange={(e) => {
                        const file = e.target.files?.[0] || null;
                        void handleBankQrFileSelect(method.id, file);
                        e.target.value = '';
                      }}
                      className="hidden"
                    />
                  </label>

                  {method.qrImageUrl?.trim() && (
                    <div className="flex items-center gap-2 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700 rounded-lg p-1 pe-2">
                      <img
                        src={method.qrImageUrl.trim()}
                        alt="QR Preview"
                        className="w-10 h-10 rounded object-contain bg-white border border-stone-100 shrink-0"
                      />
                      <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-400">
                        {method.qrImageUrl.startsWith('data:image/') ? 'صورة من الهاتف ✓' : 'معاينة QR ✓'}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setPaymentMethodsDraft((prev) =>
                            prev.map((m) => (m.id === method.id ? { ...m, qrImageUrl: '' } : m))
                          );
                          setHasUnsavedChanges(true);
                        }}
                        title="إزالة صورة QR"
                        aria-label="إزالة صورة QR"
                        className="p-1 rounded bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 dark:hover:bg-rose-900/60 text-rose-600 dark:text-rose-400 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  )}
                </div>

                <input
                  type="text"
                  dir="ltr"
                  value={method.qrImageUrl?.startsWith('data:image/') ? '' : method.qrImageUrl || ''}
                  onChange={(e) => {
                    const val = e.target.value;
                    setPaymentMethodsDraft((prev) =>
                      prev.map((m) => (m.id === method.id ? { ...m, qrImageUrl: val } : m))
                    );
                    setHasUnsavedChanges(true);
                  }}
                  placeholder={
                    method.qrImageUrl?.startsWith('data:image/')
                      ? 'تم تحميل صورة من الهاتف (أو الصق رابطاً بديلاً https://...)'
                      : 'أو الصق رابطاً اختيارياً: https://... أو /assets/...'
                  }
                  className="w-full bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700 rounded-lg px-2.5 py-1.5 font-mono text-[11px] text-stone-600 dark:text-zinc-300"
                />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* SECTION 3: Tracking View Manager (`بلاصة التتبع`) */}
      <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#13151B] border border-stone-200 dark:border-zinc-800 shadow-xs space-y-5">
        <div className="flex items-center gap-2 border-b border-stone-100 dark:border-zinc-800 pb-3">
          <FileText className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          <h3 className="text-sm font-black text-slate-900 dark:text-white">
            3. إدارة صفحة التتبع والبحث والإشعارات («بلاصة التتبع»)
          </h3>
        </div>

        {/* Lookup Bar Config */}
        <div className="p-3.5 rounded-xl bg-stone-50/70 dark:bg-zinc-900/60 border border-stone-200 dark:border-zinc-800 space-y-3 text-xs">
          <div className="flex items-center gap-2 font-black text-slate-900 dark:text-white">
            <Search className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <span>خيارات البحث في صفحة التتبع</span>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                setLookupRulesDraft((prev) => ({ ...prev, visiblePhoneLookup: !prev.visiblePhoneLookup }));
                setHasUnsavedChanges(true);
              }}
              className={`px-3 py-1.5 rounded-lg border font-bold cursor-pointer ${
                lookupRulesDraft.visiblePhoneLookup
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-300'
                  : 'bg-zinc-200 text-zinc-600 border-zinc-300'
              }`}
            >
              بحث برقم الهاتف: {lookupRulesDraft.visiblePhoneLookup ? 'ظاهر ✓' : 'مخفي'}
            </button>
            <button
              type="button"
              onClick={() => {
                setLookupRulesDraft((prev) => ({ ...prev, visibleCodeLookup: !prev.visibleCodeLookup }));
                setHasUnsavedChanges(true);
              }}
              className={`px-3 py-1.5 rounded-lg border font-bold cursor-pointer ${
                lookupRulesDraft.visibleCodeLookup
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-300'
                  : 'bg-zinc-200 text-zinc-600 border-zinc-300'
              }`}
            >
              بحث برمز التذكرة: {lookupRulesDraft.visibleCodeLookup ? 'ظاهر ✓' : 'مخفي'}
            </button>
          </div>

          <div className="space-y-1">
            <label className="text-[10px] font-bold text-stone-500 block">
              نص التوضيح في خانة البحث ({activeLangMeta.shortCode}):
            </label>
            <input
              type="text"
              dir={activeLangMeta.dir}
              value={getLangValue(lookupRulesDraft.lookupPlaceholder, activeEditLang)}
              onChange={(e) => {
                const val = e.target.value;
                setLookupRulesDraft((prev) => ({
                  ...prev,
                  lookupPlaceholder: setLangValue(prev.lookupPlaceholder, activeEditLang, val),
                }));
                setHasUnsavedChanges(true);
              }}
              placeholder={resolveConfigText(lookupRulesDraft.lookupPlaceholder, 'ar', 'أدخل رقم الهاتف أو التذكرة...')}
              className="w-full bg-white dark:bg-zinc-950 border border-stone-200 dark:border-zinc-700 rounded-lg px-2.5 py-1.5"
            />
            {renderFallbackHint(lookupRulesDraft.lookupPlaceholder)}
          </div>
        </div>

        {/* Tracking Elements */}
        <div className="space-y-2.5">
          {trackingElementsDraft.map((el, eIdx) => (
            <div
              key={el.id}
              className={`p-3.5 rounded-xl border space-y-2.5 ${
                el.visible
                  ? 'bg-emerald-50/40 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-500/30'
                  : 'bg-zinc-100/60 dark:bg-zinc-950/40 border-dashed border-zinc-300 dark:border-zinc-800 opacity-75'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[11px] font-bold text-emerald-800 dark:text-emerald-300">
                  {el.id}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={eIdx === 0}
                    onClick={() => {
                      setTrackingElementsDraft((prev) => swapItems(prev, eIdx, -1));
                      setHasUnsavedChanges(true);
                    }}
                    className="p-1.5 rounded-lg border border-stone-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 disabled:opacity-35 cursor-pointer"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={eIdx === trackingElementsDraft.length - 1}
                    onClick={() => {
                      setTrackingElementsDraft((prev) => swapItems(prev, eIdx, 1));
                      setHasUnsavedChanges(true);
                    }}
                    className="p-1.5 rounded-lg border border-stone-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 disabled:opacity-35 cursor-pointer"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTrackingElementsDraft((prev) =>
                        prev.map((item) => (item.id === el.id ? { ...item, visible: !item.visible } : item))
                      );
                      setHasUnsavedChanges(true);
                    }}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-bold border flex items-center gap-1 cursor-pointer ${
                      el.visible
                        ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-300'
                        : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 border-zinc-300'
                    }`}
                  >
                    {el.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                    <span>{el.visible ? 'ظاهر' : 'مخفي'}</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-stone-500 block">
                    عنوان القسم ({activeLangMeta.shortCode}):
                  </label>
                  <input
                    type="text"
                    dir={activeLangMeta.dir}
                    value={getLangValue(el.label, activeEditLang)}
                    onChange={(e) => {
                      const val = e.target.value;
                      setTrackingElementsDraft((prev) =>
                        prev.map((item) =>
                          item.id === el.id ? { ...item, label: setLangValue(item.label, activeEditLang, val) } : item
                        )
                      );
                      setHasUnsavedChanges(true);
                    }}
                    placeholder={resolveConfigText(el.label, 'ar', 'عنوان العنصر')}
                    className="w-full bg-white dark:bg-zinc-950 border border-stone-200 dark:border-zinc-700 rounded-lg px-2.5 py-1.5 font-bold"
                  />
                  {renderFallbackHint(el.label)}
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-stone-500 block">
                    الوصف المساعد ({activeLangMeta.shortCode}):
                  </label>
                  <input
                    type="text"
                    dir={activeLangMeta.dir}
                    value={getLangValue(el.description, activeEditLang)}
                    onChange={(e) => {
                      const val = e.target.value;
                      setTrackingElementsDraft((prev) =>
                        prev.map((item) =>
                          item.id === el.id
                            ? { ...item, description: setLangValue(item.description, activeEditLang, val) }
                            : item
                        )
                      );
                      setHasUnsavedChanges(true);
                    }}
                    placeholder={resolveConfigText(el.description, 'ar', 'وصف القسم')}
                    className="w-full bg-white dark:bg-zinc-950 border border-stone-200 dark:border-zinc-700 rounded-lg px-2.5 py-1.5"
                  />
                  {renderFallbackHint(el.description)}
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Tracking Notices & Custom Info Cards */}
        <div className="pt-4 border-t border-stone-100 dark:border-zinc-800 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Bell className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <h4 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white">
                تنبيهات وبطاقات المعلومات المخصصة في التتبع
              </h4>
            </div>
            <button
              type="button"
              onClick={handleAddTrackingNotice}
              className="px-3 py-1.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-800 dark:text-emerald-300 font-bold text-xs flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>إضافة بطاقة تنبيه للتتبع</span>
            </button>
          </div>

          <div className="space-y-2.5">
            {trackingNoticesDraft.map((item, nIdx) => (
              <div
                key={item.id}
                className={`p-3.5 rounded-xl border space-y-2.5 ${
                  item.visible
                    ? 'bg-emerald-50/40 dark:bg-emerald-950/15 border-emerald-200 dark:border-emerald-500/30'
                    : 'bg-zinc-100/60 dark:bg-zinc-950/40 border-dashed border-zinc-300 opacity-75'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <select
                    value={item.type || 'info'}
                    onChange={(e) => {
                      const nextType = e.target.value as TrackingNoticeConfig['type'];
                      setTrackingNoticesDraft((prev) =>
                        prev.map((n) => (n.id === item.id ? { ...n, type: nextType } : n))
                      );
                      setHasUnsavedChanges(true);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700 text-xs font-bold"
                  >
                    <option value="info">معلومة عامة</option>
                    <option value="warning">تنبيه مهم</option>
                    <option value="success">رسالة ترحيب / نجاح</option>
                  </select>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={nIdx === 0}
                      onClick={() => {
                        setTrackingNoticesDraft((prev) => swapItems(prev, nIdx, -1));
                        setHasUnsavedChanges(true);
                      }}
                      className="p-1.5 rounded-lg border border-stone-200 dark:border-zinc-700 disabled:opacity-35 cursor-pointer"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={nIdx === trackingNoticesDraft.length - 1}
                      onClick={() => {
                        setTrackingNoticesDraft((prev) => swapItems(prev, nIdx, 1));
                        setHasUnsavedChanges(true);
                      }}
                      className="p-1.5 rounded-lg border border-stone-200 dark:border-zinc-700 disabled:opacity-35 cursor-pointer"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setTrackingNoticesDraft((prev) =>
                          prev.map((n) => (n.id === item.id ? { ...n, visible: !n.visible } : n))
                        );
                        setHasUnsavedChanges(true);
                      }}
                      className={`px-2.5 py-1 rounded-lg border text-xs font-bold flex items-center gap-1 cursor-pointer ${
                        item.visible
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-300'
                          : 'bg-zinc-200 text-zinc-600 border-zinc-300'
                      }`}
                    >
                      {item.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                      <span>{item.visible ? 'ظاهر' : 'مخفي'}</span>
                    </button>
                    {item.isCustom && (
                      <button
                        type="button"
                        onClick={() => {
                          setTrackingNoticesDraft((prev) => prev.filter((n) => n.id !== item.id));
                          setHasUnsavedChanges(true);
                        }}
                        className="p-1.5 rounded-lg bg-red-50 text-red-600 border border-red-200 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-stone-500 block">
                      عنوان البطاقة (اختياري - {activeLangMeta.shortCode}):
                    </label>
                    <input
                      type="text"
                      dir={activeLangMeta.dir}
                      value={getLangValue(item.title, activeEditLang)}
                      onChange={(e) => {
                        const val = e.target.value;
                        setTrackingNoticesDraft((prev) =>
                          prev.map((n) =>
                            n.id === item.id ? { ...n, title: setLangValue(n.title, activeEditLang, val) } : n
                          )
                        );
                        setHasUnsavedChanges(true);
                      }}
                      placeholder={resolveConfigText(item.title, 'ar', 'عنوان التنبيه (اختياري)')}
                      className="w-full bg-white dark:bg-zinc-950 border border-stone-200 dark:border-zinc-700 rounded-lg px-2.5 py-1.5 font-bold"
                    />
                    {renderFallbackHint(item.title)}
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-stone-500 block">
                      نص التنبيه ({activeLangMeta.shortCode}):
                    </label>
                    <input
                      type="text"
                      dir={activeLangMeta.dir}
                      value={getLangValue(item.notice, activeEditLang)}
                      onChange={(e) => {
                        const val = e.target.value;
                        setTrackingNoticesDraft((prev) =>
                          prev.map((n) =>
                            n.id === item.id ? { ...n, notice: setLangValue(n.notice, activeEditLang, val) } : n
                          )
                        );
                        setHasUnsavedChanges(true);
                      }}
                      placeholder={resolveConfigText(item.notice, 'ar', 'اكتب نص التنبيه...')}
                      className="w-full bg-white dark:bg-zinc-950 border border-stone-200 dark:border-zinc-700 rounded-lg px-2.5 py-1.5"
                    />
                    {renderFallbackHint(item.notice)}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Footer Quick Actions: Restore Factory Defaults */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-2 text-xs text-stone-500 dark:text-zinc-400">
        <span>آخر تحديث: {formatDateTimeDMY(config.updatedAt)} · {config.updatedBy}</span>
        <button
          type="button"
          onClick={() => {
            setBookingFieldsDraft(DEFAULT_BOOKING_TRACKING_CONFIG.bookingFields);
            setPaymentMethodsDraft(DEFAULT_BOOKING_TRACKING_CONFIG.paymentMethods);
            setTrackingElementsDraft(DEFAULT_BOOKING_TRACKING_CONFIG.trackingElements);
            setBookingBannersDraft(DEFAULT_BOOKING_TRACKING_CONFIG.bookingBanners);
            setTrackingNoticesDraft(DEFAULT_BOOKING_TRACKING_CONFIG.trackingNotices);
            setLookupRulesDraft(DEFAULT_BOOKING_TRACKING_CONFIG.lookupRules);
            setHasUnsavedChanges(true);
          }}
          className="px-3 py-1.5 rounded-lg border border-stone-200 dark:border-zinc-800 hover:border-amber-400 text-stone-600 dark:text-zinc-300 font-bold cursor-pointer"
        >
          تحميل القيم الافتراضية للمعاينة
        </button>
      </div>

      {/* Modal: Add Custom Field */}
      {showNewFieldModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75">
          <div className="bg-white dark:bg-zinc-900 border border-amber-500/40 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <h3 className="text-base font-black text-slate-900 dark:text-white">
              إضافة حقل مخصص جديد لنموذج الحجز ({activeLangMeta.shortCode})
            </h3>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-stone-700 dark:text-zinc-300 mb-1">
                  مفتاح الحقل (Key انجليزي بدون مسافات):
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={newFieldKey}
                  onChange={(e) => setNewFieldKey(e.target.value)}
                  placeholder="hair_style"
                  className="w-full bg-stone-50 dark:bg-zinc-800 border border-stone-200 dark:border-zinc-700 rounded-xl px-3 py-2 font-mono"
                />
              </div>
              <div>
                <label className="block font-bold text-stone-700 dark:text-zinc-300 mb-1">
                  عنوان الحقل ({activeLangMeta.nativeName}):
                </label>
                <input
                  type="text"
                  dir={activeLangMeta.dir}
                  value={newFieldLabel}
                  onChange={(e) => setNewFieldLabel(e.target.value)}
                  placeholder="مثال: نوع الحلاقة المطلوبة"
                  className="w-full bg-stone-50 dark:bg-zinc-800 border border-stone-200 dark:border-zinc-700 rounded-xl px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-bold text-stone-700 dark:text-zinc-300 mb-1">
                  نص التوضيح (Placeholder):
                </label>
                <input
                  type="text"
                  dir={activeLangMeta.dir}
                  value={newFieldPlaceholder}
                  onChange={(e) => setNewFieldPlaceholder(e.target.value)}
                  placeholder="اكتب هنا..."
                  className="w-full bg-stone-50 dark:bg-zinc-800 border border-stone-200 dark:border-zinc-700 rounded-xl px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-bold text-stone-700 dark:text-zinc-300 mb-1">
                  وصف إضافي أسفل الحقل (اختياري):
                </label>
                <input
                  type="text"
                  dir={activeLangMeta.dir}
                  value={newFieldHelper}
                  onChange={(e) => setNewFieldHelper(e.target.value)}
                  placeholder="مساعدة سريعة للزبون..."
                  className="w-full bg-stone-50 dark:bg-zinc-800 border border-stone-200 dark:border-zinc-700 rounded-xl px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-bold text-stone-700 dark:text-zinc-300 mb-1">نوع الحقل:</label>
                <select
                  value={newFieldType}
                  onChange={(e) => setNewFieldType(e.target.value as BookingFormFieldConfig['type'])}
                  className="w-full bg-stone-50 dark:bg-zinc-800 border border-stone-200 dark:border-zinc-700 rounded-xl px-3 py-2"
                >
                  <option value="text">نص قصير (Text)</option>
                  <option value="tel">رقم هاتف (Tel)</option>
                  <option value="email">بريد إلكتروني (Email)</option>
                  <option value="textarea">نص طويل (Textarea)</option>
                  <option value="select">قائمة خيارات (Select)</option>
                  <option value="checkbox">خيار تفعيل (Checkbox)</option>
                </select>
              </div>
              {newFieldType === 'select' && (
                <div>
                  <label className="block font-bold text-stone-700 dark:text-zinc-300 mb-1">
                    الخيارات الأولية (افصل بينها بفاصلة ,):
                  </label>
                  <input
                    type="text"
                    value={newFieldOptionsRaw}
                    onChange={(e) => setNewFieldOptionsRaw(e.target.value)}
                    placeholder="خيار 1, خيار 2, خيار 3"
                    className="w-full bg-stone-50 dark:bg-zinc-800 border border-stone-200 dark:border-zinc-700 rounded-xl px-3 py-2"
                  />
                </div>
              )}
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowNewFieldModal(false)}
                className="px-4 py-2 rounded-xl bg-stone-100 dark:bg-zinc-800 text-stone-700 dark:text-zinc-300 font-bold cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={handleAddCustomField}
                className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-black cursor-pointer shadow-xs"
              >
                إضافة الحقل
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Add Payment Method */}
      {showNewPaymentModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75">
          <div className="bg-white dark:bg-zinc-900 border border-sky-500/40 rounded-2xl max-w-md w-full max-h-[90vh] overflow-y-auto p-6 space-y-4 shadow-2xl">
            <h3 className="text-base font-black text-slate-900 dark:text-white">
              إضافة طريقة دفع أو حساب بنكي جديد ({activeLangMeta.shortCode})
            </h3>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-stone-700 dark:text-zinc-300 mb-1">
                  معرف البنك / الطريقة (ID انجليزي):
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={newPayId}
                  onChange={(e) => setNewPayId(e.target.value)}
                  placeholder="attijariwafa"
                  className="w-full bg-stone-50 dark:bg-zinc-800 border border-stone-200 dark:border-zinc-700 rounded-xl px-3 py-2 font-mono"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-bold text-stone-700 dark:text-zinc-300 mb-1">الاسم:</label>
                  <input
                    type="text"
                    dir={activeLangMeta.dir}
                    value={newPayName}
                    onChange={(e) => setNewPayName(e.target.value)}
                    placeholder="التجاري وفا بنك"
                    className="w-full bg-stone-50 dark:bg-zinc-800 border border-stone-200 dark:border-zinc-700 rounded-xl px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-bold text-stone-700 dark:text-zinc-300 mb-1">الشارة (اختياري):</label>
                  <input
                    type="text"
                    dir={activeLangMeta.dir}
                    value={newPayBadge}
                    onChange={(e) => setNewPayBadge(e.target.value)}
                    placeholder="سريع / فوري"
                    className="w-full bg-stone-50 dark:bg-zinc-800 border border-stone-200 dark:border-zinc-700 rounded-xl px-3 py-2"
                  />
                </div>
              </div>
              <div>
                <label className="block font-bold text-stone-700 dark:text-zinc-300 mb-1">اسم صاحب الحساب:</label>
                <input
                  type="text"
                  value={newPayHolder}
                  onChange={(e) => setNewPayHolder(e.target.value)}
                  placeholder="HASSAN AIT BOUMLIK"
                  className="w-full bg-stone-50 dark:bg-zinc-800 border border-stone-200 dark:border-zinc-700 rounded-xl px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-bold text-stone-700 dark:text-zinc-300 mb-1">رقم الحساب / RIB:</label>
                <input
                  type="text"
                  dir="ltr"
                  value={newPayAccount}
                  onChange={(e) => setNewPayAccount(e.target.value)}
                  placeholder="007..."
                  className="w-full bg-stone-50 dark:bg-zinc-800 border border-stone-200 dark:border-zinc-700 rounded-xl px-3 py-2 font-mono"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block font-bold text-stone-700 dark:text-zinc-300">
                  صورة أو رابط رمز QR (اختياري):
                </label>

                <div className="flex flex-wrap items-center gap-2">
                  <label
                    className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border font-bold text-xs cursor-pointer transition-colors ${
                      uploadingQrTargetId === 'new'
                        ? 'bg-sky-50 dark:bg-sky-950/40 border-sky-300 dark:border-sky-600 text-sky-700 dark:text-sky-300'
                        : 'bg-sky-600 hover:bg-sky-500 border-sky-600 text-white'
                    }`}
                  >
                    <Upload className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {uploadingQrTargetId === 'new'
                        ? 'جاري تجهيز الصورة...'
                        : 'تحميل صورة من الهاتف'}
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      disabled={uploadingQrTargetId === 'new'}
                      onChange={(e) => {
                        const file = e.target.files?.[0] || null;
                        void handleBankQrFileSelect('new', file);
                        e.target.value = '';
                      }}
                      className="hidden"
                    />
                  </label>

                  {newPayQrUrl.trim() && (
                    <div className="flex items-center gap-2 bg-stone-50 dark:bg-zinc-800 border border-stone-200 dark:border-zinc-700 rounded-xl p-1.5 pe-2.5">
                      <img
                        src={newPayQrUrl.trim()}
                        alt="QR Preview"
                        className="w-12 h-12 rounded-lg object-contain bg-white border border-stone-200 shrink-0"
                      />
                      <div className="flex flex-col gap-0.5">
                        <span className="text-[10.5px] font-black text-emerald-700 dark:text-emerald-400">
                          {newPayQrUrl.startsWith('data:image/') ? 'صورة من الهاتف جاهزة ✓' : 'معاينة QR جاهزة ✓'}
                        </span>
                        <button
                          type="button"
                          onClick={() => setNewPayQrUrl('')}
                          className="inline-flex items-center gap-1 text-[10px] font-bold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer self-start"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>إزالة الصورة</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                <input
                  type="text"
                  dir="ltr"
                  value={newPayQrUrl.startsWith('data:image/') ? '' : newPayQrUrl}
                  onChange={(e) => setNewPayQrUrl(e.target.value)}
                  placeholder={
                    newPayQrUrl.startsWith('data:image/')
                      ? 'تم اختيار صورة من الهاتف (أو الصق رابطاً بديلاً https://...)'
                      : 'أو الصق رابطاً اختيارياً: https://... أو /assets/...'
                  }
                  className="w-full bg-stone-50 dark:bg-zinc-800 border border-stone-200 dark:border-zinc-700 rounded-xl px-3 py-2 font-mono text-[11px]"
                />
              </div>
              <div>
                <label className="block font-bold text-stone-700 dark:text-zinc-300 mb-1">تعليمات الدفع:</label>
                <input
                  type="text"
                  dir={activeLangMeta.dir}
                  value={newPayInstructions}
                  onChange={(e) => setNewPayInstructions(e.target.value)}
                  placeholder="تعليمات للزبون..."
                  className="w-full bg-stone-50 dark:bg-zinc-800 border border-stone-200 dark:border-zinc-700 rounded-xl px-3 py-2"
                />
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setShowNewPaymentModal(false);
                  setNewPayQrUrl('');
                }}
                className="px-4 py-2 rounded-xl bg-stone-100 dark:bg-zinc-800 text-stone-700 dark:text-zinc-300 font-bold cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={handleAddPaymentMethod}
                className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-black cursor-pointer shadow-xs"
              >
                إضافة الحساب
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
