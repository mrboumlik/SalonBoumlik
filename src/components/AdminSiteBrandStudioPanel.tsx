import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Cloud,
  CloudOff,
  Copy,
  Download,
  Eye,
  EyeOff,
  Facebook,
  Image as ImageIcon,
  Instagram,
  Landmark,
  Languages,
  Layers,
  Link2,
  MapPin,
  MessageCircle,
  Moon,
  Music2,
  Palette,
  Pencil,
  Phone,
  Plus,
  Printer,
  QrCode,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldCheck,
  Sparkles,
  Sun,
  Trash2,
  Wifi,
  X,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { FIRESTORE_DATABASE_ID } from '../utils/firebase';
import { pickLang } from '../utils/i18n';
import { showToast } from '../utils/notifications';
import { TimeFormatToggle } from './TimeFormatToggle';
import { SalonRulesAdminControl } from './SalonRulesAdminControl';
import {
  BANK_QUICK_PRESETS,
  BankPaymentMethodConfig,
  DEFAULT_BANK_PAYMENT_METHODS,
  DEFAULT_SECTION_COPY_HINTS,
  DEFAULT_SITE_BRAND_CONFIG,
  DEFAULT_SOCIAL_LINKS,
  HomeSectionConfigItem,
  HomeSectionKey,
  SITE_BRAND_SECURITY_RULE_HINT,
  SiteBrandConfig,
  SiteBrandDraftBackup,
  SocialLinkConfig,
  WifiSecurityMode,
  clearSiteBrandDraftBackup,
  exportSiteBrandConfigJson,
  extractFirestoreErrorMeta,
  fetchLatestSiteBrandConfig,
  fillAllSocialLinksWithPresets,
  getSiteBrandConfigWarnings,
  hasSectionCustomCopy,
  isSafeSectionLinkUrl,
  readSiteBrandDraftBackup,
  resetSiteBrandConfig,
  resolveSectionLocalizedText,
  sanitizeBankId,
  sanitizeSocialId,
  saveSiteBrandConfig,
  saveSiteBrandDraftBackup,
  useSiteBrandConfig,
  useSiteBrandSyncMeta,
  validateSiteBrandMediaAssets,
  validateSiteBrandUrls,
} from '../utils/siteBrandStore';
import {
  SECONDARY_LOCALE_META,
  SECONDARY_SECTION_LANGUAGES,
  SectionFieldKey,
  SecondarySectionLang,
  hasAnySectionTranslations,
  isSectionTranslationOutdated,
  pruneClearedFieldTranslations,
  syncAllSectionsOnSave,
  syncSectionTranslations,
} from '../utils/sectionTranslator';
import {
  normalizeSafeHttpUrl,
  resolveGeneralBookingQrUrl,
  resolveLiveWifiQrPayload,
} from '../utils/liveQrGenerator';
import {
  SOCIAL_PLATFORM_PRESETS,
  getSocialMonogram,
  getSocialPlatformPreset,
  getSocialQrKind,
  isSafeSocialHref,
  resolveSocialIcon,
} from '../utils/socialIcons';
import { LiveBrandedQr } from './LiveBrandedQr';

interface AdminSiteBrandStudioPanelProps {
  staffName: string;
}

type StudioSubTab = 'identity' | 'sections' | 'contact';

const SECTION_META: Record<
  HomeSectionKey,
  {
    labelAr: string;
    labelFr: string;
    descAr: string;
    descFr: string;
  }
> = {
  services_showcase: {
    labelAr: 'بطاقة الخدمات والأثمنة',
    labelFr: 'Vitrine Services & Tarifs',
    descAr: 'بطاقة تصفح الخدمات في الصفحة الرئيسية (لا يغير الأسعار أبداً).',
    descFr: 'Carte d’accès aux services sur l’accueil (ne modifie aucun prix).',
  },
  packs: {
    labelAr: 'شريط الباقات والملخص السريع',
    labelFr: 'Bandeau Packs & Résumé',
    descAr: 'شريط ساعات العمل والباقات والوصول السريع أسفل شبكة البطاقات.',
    descFr: 'Bandeau horaires, résumé fidélité et accès rapide sous la grille.',
  },
  loyalty_banner: {
    labelAr: 'بطاقة / بانر برنامج الولاء',
    labelFr: 'Bannière Programme Fidélité',
    descAr: 'بطاقة النقاط والمكافآت للزبناء في الصفحة الرئيسية.',
    descFr: 'Carte des points et récompenses clients sur l’accueil.',
  },
  social_strip: {
    labelAr: 'شريط التواصل الاجتماعي',
    labelFr: 'Bandeau Réseaux Sociaux',
    descAr: 'أيقونات إنستغرام وفيسبوك وTikTok وواتساب في الواجهة والفوتر.',
    descFr: 'Icônes Instagram, Facebook, TikTok et WhatsApp dans le hero et le pied de page.',
  },
  booking_ctas: {
    labelAr: 'أزرار الحجز والتتبع الرئيسية',
    labelFr: 'Boutons Réservation & Suivi',
    descAr: 'أزرار «احجز موعد»، «تتبع الموعد»، «واتساب»، و«الاتجاهات» في الواجهة.',
    descFr: 'Boutons « Réserver », « Suivi », « WhatsApp » et « Itinéraire » du hero.',
  },
  footer_notes: {
    labelAr: 'ملاحظات ووصف الفوتر',
    labelFr: 'Notes & Description Pied de page',
    descAr: 'النص التعريفي المختصر وملاحظات الصالون أسفل الموقع.',
    descFr: 'Texte court de présentation et notes du salon en bas de page.',
  },
  floating_bottom_bar: {
    labelAr: 'الشريط السفلي العائم و«مساعد بومليك»',
    labelFr: 'Barre basse mobile & Assistant Boumlik',
    descAr: 'يظهر في الصفحة الرئيسية فقط ويبقى مفعّلاً افتراضياً ما لم تُوقفه يدوياً.',
    descFr: 'Affiché uniquement sur l’accueil ; actif par défaut sauf désactivation manuelle.',
  },
};

export const AdminSiteBrandStudioPanel: React.FC<AdminSiteBrandStudioPanelProps> = ({
  staffName,
}) => {
  const { lang } = useLanguage();
  const savedConfig = useSiteBrandConfig();

  const syncMeta = useSiteBrandSyncMeta();

  const [draft, setDraft] = useState<SiteBrandConfig>(() => savedConfig);
  const [loadingLiveDoc, setLoadingLiveDoc] = useState(true);
  const [subTab, setSubTab] = useState<StudioSubTab>('identity');
  const [expandedSectionKey, setExpandedSectionKey] = useState<HomeSectionKey | null>(null);
  const [localeOverrideOpenBySection, setLocaleOverrideOpenBySection] = useState<
    Partial<Record<HomeSectionKey, boolean>>
  >({});
  const [activeOverrideLocaleBySection, setActiveOverrideLocaleBySection] = useState<
    Partial<Record<HomeSectionKey, SecondarySectionLang>>
  >({});
  const [retranslatingKey, setRetranslatingKey] = useState<HomeSectionKey | null>(null);
  const [expandedBankId, setExpandedBankId] = useState<string | null>('cih_bank');
  const [expandedSocialId, setExpandedSocialId] = useState<string | null>(null);
  const [previewLang, setPreviewLang] = useState<'ar' | 'fr' | 'en'>('ar');
  const [isDirty, setIsDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [cooldownSec, setCooldownSec] = useState(0);
  const [saveErrorInfo, setSaveErrorInfo] = useState<{
    code: string;
    message: string;
    docPath: string;
    operation: string;
    databaseId: string;
    at: string;
    savedLocally: boolean;
    payloadKeys?: string[];
    payloadFieldTypes?: Record<string, string>;
    rejectedFields?: string[];
  } | null>(null);
  const [ruleHintExpanded, setRuleHintExpanded] = useState(false);
  const [copiedRuleHint, setCopiedRuleHint] = useState(false);
  const [pendingBackup, setPendingBackup] = useState<SiteBrandDraftBackup | null>(() => {
    const existing = readSiteBrandDraftBackup();
    return existing && existing.pendingCloudSync ? existing : null;
  });

  useEffect(() => {
    if (cooldownSec <= 0) return;
    const t = window.setTimeout(() => setCooldownSec((s) => Math.max(0, s - 1)), 1000);
    return () => window.clearTimeout(t);
  }, [cooldownSec]);

  useEffect(() => {
    if (!copiedRuleHint) return;
    const t = window.setTimeout(() => setCopiedRuleHint(false), 2000);
    return () => window.clearTimeout(t);
  }, [copiedRuleHint]);

  const isDirtyRef = useRef(false);
  useEffect(() => {
    isDirtyRef.current = isDirty;
  }, [isDirty]);

  // Explicitly load the full current Firestore document before editing
  useEffect(() => {
    let active = true;
    setLoadingLiveDoc(true);
    fetchLatestSiteBrandConfig()
      .then((res) => {
        if (!active) return;
        if (res.exists && !isDirtyRef.current) {
          setDraft(res.config);
        }
      })
      .catch((err) => {
        console.warn('[AdminSiteBrandStudioPanel] Initial live Firestore fetch failed:', err);
      })
      .finally(() => {
        if (active) setLoadingLiveDoc(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // Sync incoming Firestore updates only when user is not editing unsaved draft
  useEffect(() => {
    if (!isDirty) {
      setDraft(savedConfig);
    }
  }, [savedConfig, isDirty]);

  const showPendingBackupBanner = Boolean(
    pendingBackup &&
      pendingBackup.pendingCloudSync &&
      !isDirty &&
      (!savedConfig.updatedAt || pendingBackup.savedAt >= savedConfig.updatedAt)
  );

  const handleRestoreLocalBackup = () => {
    if (!pendingBackup) return;
    setDraft(pendingBackup.config);
    setIsDirty(true);
    setConfirmReset(false);
    setSaveErrorInfo(null);
    showToast(
      lang === 'fr' ? 'Brouillon local restauré ✓' : 'تمت استعادة المسودة المحلية ✓',
      lang === 'fr'
        ? 'Cliquez sur « Enregistrer » pour publier vers Firestore dès que la connexion est prête.'
        : 'اضغط «حفظ ونشر» لنشر التعديلات إلى Firestore عندما يكون الاتصال متاحاً.',
      'info'
    );
  };

  const handleDismissLocalBackup = () => {
    clearSiteBrandDraftBackup();
    setPendingBackup(null);
  };

  const handleCopyRuleHint = async () => {
    try {
      await navigator.clipboard?.writeText(SITE_BRAND_SECURITY_RULE_HINT);
      setCopiedRuleHint(true);
    } catch {
      // Clipboard may be blocked in restricted contexts
    }
  };

  const warnings = useMemo(() => getSiteBrandConfigWarnings(draft), [draft]);

  const updateField = <K extends keyof SiteBrandConfig>(key: K, value: SiteBrandConfig[K]) => {
    setIsDirty(true);
    setConfirmReset(false);
    setDraft((prev) => ({ ...prev, [key]: value }));
  };

  const toggleSectionVisibility = (key: HomeSectionKey) => {
    setIsDirty(true);
    setConfirmReset(false);
    setDraft((prev) => ({
      ...prev,
      sections: prev.sections.map((s) => (s.key === key ? { ...s, visible: !s.visible } : s)),
    }));
  };

  type SectionEditableField =
    | 'titleAr'
    | 'titleFr'
    | 'subtitleAr'
    | 'subtitleFr'
    | 'badgeAr'
    | 'badgeFr'
    | 'ctaLabelAr'
    | 'ctaLabelFr'
    | 'ctaUrl';

  const updateSectionCopyField = (
    key: HomeSectionKey,
    field: SectionEditableField,
    value: string
  ) => {
    setIsDirty(true);
    setConfirmReset(false);
    setDraft((prev) => {
      const nextSections = prev.sections.map((s) => {
        if (s.key !== key) return s;
        let updated: HomeSectionConfigItem = { ...s };
        if (value) {
          updated[field] = value;
        } else {
          delete updated[field];
        }
        const baseField: SectionFieldKey | null =
          field === 'titleAr' || field === 'titleFr'
            ? 'title'
            : field === 'subtitleAr' || field === 'subtitleFr'
            ? 'subtitle'
            : field === 'badgeAr' || field === 'badgeFr'
            ? 'badge'
            : field === 'ctaLabelAr' || field === 'ctaLabelFr'
            ? 'ctaLabel'
            : null;
        if (baseField && !value.trim()) {
          updated = pruneClearedFieldTranslations(updated, baseField);
        }
        return updated;
      });
      const patch: Partial<SiteBrandConfig> = {};
      if (key === 'footer_notes' && field === 'subtitleAr') {
        patch.footerNoteAr = value;
      } else if (key === 'footer_notes' && field === 'subtitleFr') {
        patch.footerNoteFr = value;
      }
      return {
        ...prev,
        ...patch,
        sections: nextSections,
      };
    });
  };

  const updateSectionManualTranslation = (
    key: HomeSectionKey,
    locale: SecondarySectionLang,
    field: SectionFieldKey,
    value: string
  ) => {
    setIsDirty(true);
    setConfirmReset(false);
    setDraft((prev) => ({
      ...prev,
      sections: prev.sections.map((s) => {
        if (s.key !== key) return s;
        const nextTranslations = { ...(s.translations || {}) };
        const nextBucket = { ...(nextTranslations[locale] || {}) };
        if (value.trim()) {
          nextBucket[field] = value;
        } else {
          delete nextBucket[field];
        }
        if (Object.keys(nextBucket).length > 0) {
          nextTranslations[locale] = nextBucket;
        } else {
          delete nextTranslations[locale];
        }
        const manualSet = new Set<SecondarySectionLang>(s.manualLocales || []);
        manualSet.add(locale);
        return {
          ...s,
          translations: Object.keys(nextTranslations).length > 0 ? nextTranslations : undefined,
          manualLocales: Array.from(manualSet),
        };
      }),
    }));
  };

  const restoreLocaleAutoTranslation = async (
    key: HomeSectionKey,
    locale: SecondarySectionLang
  ) => {
    const target = draft.sections.find((s) => s.key === key);
    if (!target) return;
    setRetranslatingKey(key);
    try {
      const nextManual = (target.manualLocales || []).filter((l) => l !== locale);
      const prepared: HomeSectionConfigItem = {
        ...target,
        manualLocales: nextManual.length > 0 ? nextManual : undefined,
        translationSourceHash: undefined,
      };
      const synced = await syncSectionTranslations(prepared, { skipCache: false });
      setIsDirty(true);
      setConfirmReset(false);
      setDraft((prev) => ({
        ...prev,
        sections: prev.sections.map((s) => (s.key === key ? synced : s)),
      }));
    } finally {
      setRetranslatingKey(null);
    }
  };

  const handleRetranslateSection = async (key: HomeSectionKey) => {
    const target = draft.sections.find((s) => s.key === key);
    if (!target || retranslatingKey === key) return;
    setRetranslatingKey(key);
    try {
      const synced = await syncSectionTranslations(target, {
        forceAll: true,
        skipCache: true,
      });
      setIsDirty(true);
      setConfirmReset(false);
      setDraft((prev) => ({
        ...prev,
        sections: prev.sections.map((s) => (s.key === key ? synced : s)),
      }));
      showToast(
        lang === 'fr'
          ? 'Autres langues actualisées (cliquez sur Enregistrer pour publier).'
          : 'تمت إعادة ترجمة باقي اللغات تلقائياً — اضغط «حفظ ونشر» لتثبيتها.',
        '',
        'success'
      );
    } finally {
      setRetranslatingKey(null);
    }
  };

  const resetSectionCopyOverrides = (key: HomeSectionKey) => {
    setIsDirty(true);
    setConfirmReset(false);
    setDraft((prev) => {
      const patch: Partial<SiteBrandConfig> = {};
      if (key === 'footer_notes') {
        patch.footerNoteAr = DEFAULT_SITE_BRAND_CONFIG.footerNoteAr;
        patch.footerNoteFr = DEFAULT_SITE_BRAND_CONFIG.footerNoteFr;
      }
      return {
        ...prev,
        ...patch,
        sections: prev.sections.map((s) =>
          s.key === key ? { key: s.key, visible: s.visible, order: s.order } : s
        ),
      };
    });
    setLocaleOverrideOpenBySection((prev) => ({ ...prev, [key]: false }));
    showToast(
      lang === 'fr'
        ? 'Textes de cette section réinitialisés (cliquez sur Enregistrer pour publier).'
        : 'تمت استعادة النصوص الافتراضية لهذا القسم — اضغط «حفظ ونشر» لتطبيقها.',
      '',
      'info'
    );
  };

  const moveSection = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= draft.sections.length) return;
    setIsDirty(true);
    setConfirmReset(false);
    setDraft((prev) => {
      const next = prev.sections.map((s) => ({ ...s }));
      const temp = next[index];
      next[index] = next[target];
      next[target] = temp;
      return {
        ...prev,
        sections: next.map((item, idx) => ({ ...item, order: idx })),
      };
    });
  };

  const syncLegacyCihMirror = (
    banks: BankPaymentMethodConfig[]
  ): Pick<SiteBrandConfig, 'cihAccountHolder' | 'cihAccountNumber' | 'cihQrImageUrl'> => {
    const cih = banks.find((b) => b.id === 'cih_bank') || banks[0];
    return {
      cihAccountHolder: cih?.accountHolder || DEFAULT_SITE_BRAND_CONFIG.cihAccountHolder,
      cihAccountNumber: cih?.rib || DEFAULT_SITE_BRAND_CONFIG.cihAccountNumber,
      cihQrImageUrl: cih?.qrImageUrl || DEFAULT_SITE_BRAND_CONFIG.cihQrImageUrl,
    };
  };

  const addBankEntry = (preset?: {
    idPrefix: string;
    name: string;
    shortLabel: string;
    note: string;
  }) => {
    if (draft.banks.length >= 12) {
      showToast(
        lang === 'fr' ? 'Maximum 12 banques autorisées.' : 'الحد الأقصى هو 12 بنكاً.',
        '',
        'warning'
      );
      return;
    }
    setIsDirty(true);
    setConfirmReset(false);
    const baseId = preset ? sanitizeBankId(preset.idPrefix) : `bank_${Date.now().toString(36).slice(-4)}`;
    let nextId = baseId;
    let counter = 2;
    const existingIds = new Set(draft.banks.map((b) => b.id));
    while (existingIds.has(nextId)) {
      nextId = `${baseId.slice(0, 34)}_${counter++}`;
    }
    const newBank: BankPaymentMethodConfig = {
      id: nextId,
      name: preset?.name || (lang === 'fr' ? 'Nouvelle Banque' : 'بنك جديد'),
      shortLabel: preset?.shortLabel || 'BNK',
      accountHolder: draft.cihAccountHolder || 'حسن ايت بومليك',
      rib: '',
      qrImageUrl: '',
      note: preset?.note || '',
      enabled: true,
    };
    setDraft((prev) => {
      const nextBanks = [...prev.banks, newBank];
      return {
        ...prev,
        banks: nextBanks,
        ...syncLegacyCihMirror(nextBanks),
      };
    });
    setExpandedBankId(nextId);
  };

  const updateBankEntry = <K extends keyof BankPaymentMethodConfig>(
    bankId: string,
    field: K,
    value: BankPaymentMethodConfig[K]
  ) => {
    setIsDirty(true);
    setConfirmReset(false);
    setDraft((prev) => {
      const nextBanks = prev.banks.map((b) =>
        b.id === bankId ? { ...b, [field]: value } : b
      );
      const validPrintBankId =
        nextBanks.find((b) => b.id === prev.printMenuBankId && b.enabled)?.id ||
        nextBanks.find((b) => b.enabled)?.id ||
        nextBanks[0]?.id ||
        'cih_bank';
      return {
        ...prev,
        banks: nextBanks,
        printMenuBankId: validPrintBankId,
        ...syncLegacyCihMirror(nextBanks),
      };
    });
  };

  const moveBankEntry = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= draft.banks.length) return;
    setIsDirty(true);
    setConfirmReset(false);
    setDraft((prev) => {
      const nextBanks = prev.banks.map((b) => ({ ...b }));
      const tmp = nextBanks[index];
      nextBanks[index] = nextBanks[target];
      nextBanks[target] = tmp;
      return {
        ...prev,
        banks: nextBanks,
        ...syncLegacyCihMirror(nextBanks),
      };
    });
  };

  const removeBankEntry = (bankId: string) => {
    if (draft.banks.length <= 1) {
      showToast(
        lang === 'fr'
          ? 'Au moins une banque doit rester configurée.'
          : 'يجب الاحتفاظ ببنك واحد على الأقل.',
        '',
        'warning'
      );
      return;
    }
    setIsDirty(true);
    setConfirmReset(false);
    setDraft((prev) => {
      const nextBanks = prev.banks.filter((b) => b.id !== bankId);
      const validPrintBankId =
        nextBanks.find((b) => b.id === prev.printMenuBankId && b.enabled)?.id ||
        nextBanks.find((b) => b.enabled)?.id ||
        nextBanks[0]?.id ||
        'cih_bank';
      return {
        ...prev,
        banks: nextBanks,
        printMenuBankId: validPrintBankId,
        ...syncLegacyCihMirror(nextBanks),
      };
    });
    if (expandedBankId === bankId) setExpandedBankId(null);
  };

  const syncLegacySocialMirror = (
    socialLinks: SocialLinkConfig[]
  ): Pick<
    SiteBrandConfig,
    | 'instagramHandle'
    | 'instagramUrl'
    | 'facebookHandle'
    | 'facebookUrl'
    | 'tiktokHandle'
    | 'tiktokUrl'
  > => {
    const ig = socialLinks.find((s) => s.platform === 'instagram');
    const fb = socialLinks.find((s) => s.platform === 'facebook');
    const tt = socialLinks.find((s) => s.platform === 'tiktok');
    return {
      instagramHandle: ig?.handle ?? '',
      instagramUrl: ig?.url ?? '',
      facebookHandle: fb?.handle ?? '',
      facebookUrl: fb?.url ?? '',
      tiktokHandle: tt && tt.enabled ? tt.handle : '',
      tiktokUrl: tt && tt.enabled ? tt.url : '',
    };
  };

  const addSocialEntry = (platformPreset?: string) => {
    const preset = getSocialPlatformPreset(platformPreset);
    if (draft.socialLinks.length >= 24) {
      if (preset) {
        const existingMatch = draft.socialLinks.find((s) => s.platform === preset.platform);
        if (existingMatch) {
          setExpandedSocialId(existingMatch.id);
          return;
        }
      }
      showToast(
        lang === 'fr' ? 'Maximum 24 liens sociaux autorisés.' : 'الحد الأقصى هو 24 رابط تواصل.',
        '',
        'warning'
      );
      return;
    }
    const baseId = preset
      ? sanitizeSocialId(preset.platform)
      : `social_${Date.now().toString(36).slice(-4)}`;
    let nextId = baseId;
    let counter = 2;
    const existingIds = new Set(draft.socialLinks.map((s) => s.id));
    while (existingIds.has(nextId)) {
      nextId = `${baseId.slice(0, 34)}_${counter++}`;
    }
    const waDigits = (draft.whatsappDigits || '212635392503').replace(/\D/g, '') || '212635392503';
    const resolvedHandle =
      preset?.platform === 'whatsapp' || preset?.platform === 'phone'
        ? draft.phoneDisplay || '+212 6 35 39 25 03'
        : preset?.defaultHandle || 'SalonBoumlik';
    const resolvedUrl =
      preset?.platform === 'whatsapp'
        ? `https://wa.me/${waDigits}`
        : preset?.platform === 'phone'
        ? `tel:+${waDigits}`
        : preset?.platform === 'maps'
        ? draft.mapsUrl || preset.defaultUrl
        : preset?.platform === 'review'
        ? draft.googleReviewUrl || preset.defaultUrl
        : preset?.defaultUrl || 'https://www.salonboumlik.com';

    const newEntry: SocialLinkConfig = {
      id: nextId,
      platform: preset ? preset.platform : 'custom',
      label:
        preset && preset.platform !== 'custom'
          ? preset.label
          : preset?.platform === 'custom'
          ? 'Salon Boumlik'
          : lang === 'fr'
          ? 'Nouveau lien'
          : 'رابط جديد',
      handle: resolvedHandle,
      url: resolvedUrl,
      enabled: true,
      includeQr: true,
    };
    setIsDirty(true);
    setConfirmReset(false);
    setDraft((prev) => {
      const nextSocials = [...prev.socialLinks, newEntry];
      return {
        ...prev,
        socialLinks: nextSocials,
        ...syncLegacySocialMirror(nextSocials),
      };
    });
    setExpandedSocialId(nextId);
  };

  const allSocialsShown =
    draft.socialLinks.length > 0 && draft.socialLinks.every((s) => s.enabled);

  const fillAllSocialPresets = () => {
    const nextSocials = fillAllSocialLinksWithPresets(draft.socialLinks, {
      phoneDisplay: draft.phoneDisplay,
      whatsappDigits: draft.whatsappDigits,
      mapsUrl: draft.mapsUrl,
      googleReviewUrl: draft.googleReviewUrl,
    });
    setIsDirty(true);
    setConfirmReset(false);
    setDraft((prev) => {
      const nextDraft: SiteBrandConfig = {
        ...prev,
        socialLinks: nextSocials,
        ...syncLegacySocialMirror(nextSocials),
      };
      saveSiteBrandDraftBackup(nextDraft, { pendingCloudSync: true });
      return nextDraft;
    });
    setPendingBackup(readSiteBrandDraftBackup());
    showToast(
      lang === 'fr'
        ? 'Les 16 plateformes ont été pré-remplies (SalonBoumlik) ✓'
        : 'تمت تعبئة جميع المنصات الـ 16 بإعدادات SalonBoumlik ✓',
      lang === 'fr'
        ? 'Affichez ou masquez chaque réseau avec l’icône œil puis enregistrez ou exportez.'
        : 'يمكنك إظهار أو إخفاء أي منصة بالعين، وتصدير JSON أو الحفظ في أي وقت.',
      'success'
    );
  };

  const toggleAllSocialVisibility = () => {
    if (draft.socialLinks.length === 0) return;
    const nextEnabled = !allSocialsShown;
    setIsDirty(true);
    setConfirmReset(false);
    setDraft((prev) => {
      const nextSocials = prev.socialLinks.map((s) => ({ ...s, enabled: nextEnabled }));
      const nextDraft: SiteBrandConfig = {
        ...prev,
        socialLinks: nextSocials,
        ...syncLegacySocialMirror(nextSocials),
      };
      saveSiteBrandDraftBackup(nextDraft, { pendingCloudSync: true });
      return nextDraft;
    });
    setPendingBackup(readSiteBrandDraftBackup());
    showToast(
      nextEnabled
        ? lang === 'fr'
          ? 'Toutes les plateformes sont affichées ✓'
          : 'تم إظهار جميع المنصات ✓'
        : lang === 'fr'
        ? 'Toutes les plateformes sont masquées'
        : 'تم إخفاء جميع المنصات',
      '',
      'info'
    );
  };

  const updateSocialEntry = <K extends keyof SocialLinkConfig>(
    socialId: string,
    field: K,
    value: SocialLinkConfig[K]
  ) => {
    setIsDirty(true);
    setConfirmReset(false);
    setDraft((prev) => {
      const nextSocials = prev.socialLinks.map((s) => {
        if (s.id !== socialId) return s;
        const next: SocialLinkConfig = { ...s, [field]: value };
        if (field === 'platform') {
          const preset = SOCIAL_PLATFORM_PRESETS.find((p) => p.platform === value);
          if (preset && (!s.label || s.label === 'رابط جديد' || s.label === 'Nouveau lien' || SOCIAL_PLATFORM_PRESETS.some((p) => p.label === s.label))) {
            next.label = preset.label;
          }
        }
        return next;
      });
      return {
        ...prev,
        socialLinks: nextSocials,
        ...syncLegacySocialMirror(nextSocials),
      };
    });
  };

  const moveSocialEntry = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= draft.socialLinks.length) return;
    setIsDirty(true);
    setConfirmReset(false);
    setDraft((prev) => {
      const nextSocials = prev.socialLinks.map((s) => ({ ...s }));
      const tmp = nextSocials[index];
      nextSocials[index] = nextSocials[target];
      nextSocials[target] = tmp;
      return {
        ...prev,
        socialLinks: nextSocials,
        ...syncLegacySocialMirror(nextSocials),
      };
    });
  };

  const removeSocialEntry = (socialId: string) => {
    setIsDirty(true);
    setConfirmReset(false);
    setDraft((prev) => {
      const nextSocials = prev.socialLinks.filter((s) => s.id !== socialId);
      return {
        ...prev,
        socialLinks: nextSocials,
        ...syncLegacySocialMirror(nextSocials),
      };
    });
    if (expandedSocialId === socialId) setExpandedSocialId(null);
  };

  const resetSocialDefaults = () => {
    setIsDirty(true);
    setConfirmReset(false);
    const nextSocials = DEFAULT_SOCIAL_LINKS.map((s) => ({ ...s }));
    setDraft((prev) => ({
      ...prev,
      socialLinks: nextSocials,
      ...syncLegacySocialMirror(nextSocials),
    }));
    setExpandedSocialId(null);
    showToast(
      lang === 'fr'
        ? 'Réseaux réinitialisés — cliquez sur Enregistrer pour publier.'
        : 'تمت استعادة روابط التواصل الافتراضية — اضغط «حفظ ونشر» لتطبيقها.',
      '',
      'info'
    );
  };

  const mediaValidation = useMemo(() => validateSiteBrandMediaAssets(draft), [draft]);
  const urlValidationIssues = useMemo(
    () => validateSiteBrandUrls(draft, { requirePrimaryBankQr: true }),
    [draft]
  );

  const handleSave = async () => {
    if (saving || loadingLiveDoc || cooldownSec > 0) return;

    // Always back up the explicit draft locally first so edits are never lost
    saveSiteBrandDraftBackup(draft, { pendingCloudSync: true });
    setPendingBackup(readSiteBrandDraftBackup());

    if (!mediaValidation.ok || urlValidationIssues.length > 0) {
      const code = !mediaValidation.ok
        ? mediaValidation.reason === 'base64'
          ? 'base64-not-allowed'
          : mediaValidation.reason === 'oversized_url'
          ? 'oversized-url'
          : 'invalid-argument'
        : 'invalid-argument';
      const primaryDetail = !mediaValidation.ok
        ? `${mediaValidation.fieldLabel}: ${
            mediaValidation.reason === 'base64'
              ? 'data:image/base64 blocked (use https:// or /... URL)'
              : mediaValidation.reason === 'oversized_url'
              ? 'URL exceeds 500 chars'
              : mediaValidation.reason === 'missing_bank_qr'
              ? 'Primary bank QR URL is required (https:// or /...)'
              : 'Invalid or unsafe URL (use https:// or /...)'
          }`
        : urlValidationIssues.join('; ');
      const rejected = Array.from(
        new Set([...(!mediaValidation.ok ? [primaryDetail] : []), ...urlValidationIssues])
      );
      saveSiteBrandDraftBackup(draft, {
        pendingCloudSync: true,
        lastErrorCode: code,
        lastErrorMessage: primaryDetail,
      });
      setSaveErrorInfo({
        code,
        message: primaryDetail,
        docPath: 'settings/siteBrandStudio',
        operation: 'validateMedia',
        databaseId: FIRESTORE_DATABASE_ID,
        at: new Date().toISOString(),
        savedLocally: true,
        rejectedFields: rejected,
      });
      showToast(
        lang === 'fr'
          ? !mediaValidation.ok && mediaValidation.reason === 'base64'
            ? 'Image base64 bloquée'
            : !mediaValidation.ok && mediaValidation.reason === 'oversized_url'
            ? 'URL trop longue (> 500)'
            : 'URL ou QR bancaire invalide'
          : !mediaValidation.ok && mediaValidation.reason === 'base64'
          ? 'صورة base64 مرفوضة'
          : !mediaValidation.ok && mediaValidation.reason === 'oversized_url'
          ? 'الرابط طويل جداً (> 500)'
          : 'رابط أو صورة QR للبنك غير صالحة',
        lang === 'fr'
          ? `${primaryDetail} — Brouillon conservé localement.`
          : `${primaryDetail} — تم حفظ المسودة محلياً.`,
        'warning'
      );
      return;
    }

    setSaving(true);
    setConfirmReset(false);
    setSaveErrorInfo(null);
    try {
      let syncedSections = draft.sections;
      try {
        syncedSections = await syncAllSectionsOnSave(draft.sections);
      } catch (translationErr) {
        console.warn(
          '[AdminSiteBrandStudioPanel] Non-blocking section auto-translation fallback:',
          translationErr
        );
        syncedSections = draft.sections;
      }

      const { id: _id, updatedAt: _u, updatedBy: _b, ...restPayload } = draft;
      const saved = await saveSiteBrandConfig(
        {
          ...restPayload,
          sections: syncedSections,
        },
        staffName
      );
      setDraft(saved);
      setIsDirty(false);
      setCooldownSec(3);
      setPendingBackup(null);
      setSaveErrorInfo(null);
      showToast(
        pickLang(lang, {
          ar: 'تم الحفظ في Firestore ✓',
          fr: 'Enregistré dans Firestore ✓',
          amz: 'ⵉⵜⵜⵓⵃⴹⴰ ✓',
          en: 'Saved to Firestore ✓',
          es: 'Guardado en Firestore ✓',
          zh: '已保存至 Firestore ✓',
          pt: 'Guardado no Firestore ✓',
          de: 'In Firestore gespeichert ✓',
          hi: 'Firestore में सहेजा गया ✓',
        }),
        pickLang(lang, {
          ar: 'تم نشر إعدادات الهوية والموقع بنجاح.',
          fr: 'Configuration Studio enregistrée et publiée.',
          amz: 'ⵉⵜⵜⵓⵃⴹⴰ ⵓⵙⵖⴰⵍ ⵏ ⵓⵙⵉⵜ.',
          en: 'Site & Brand Studio settings published successfully.',
          es: 'Configuración publicada correctamente.',
          zh: '品牌与网站设置已成功发布。',
          pt: 'Configurações publicadas com sucesso.',
          de: 'Studio-Einstellungen erfolgreich veröffentlicht.',
          hi: 'साइट और ब्रांड सेटिंग्स सफलतापूर्वक प्रकाशित हुईं।',
        }),
        'success'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.startsWith('WRITE_COOLDOWN:')) {
        const secs = Math.max(1, Number(msg.split(':')[1]) || 3);
        setCooldownSec(secs);
        showToast(
          lang === 'fr' ? `Patientez (${secs}s)` : `يرجى الانتظار (${secs}ث)`,
          lang === 'fr'
            ? 'Protection anti-clics multiples active.'
            : 'حماية من الضغط المتكرر لحصة Firestore.',
          'info'
        );
      } else {
        const {
          code,
          message,
          docPath,
          operation,
          databaseId,
          payloadKeys,
          payloadFieldTypes,
          rejectedFields,
        } = extractFirestoreErrorMeta(err);
        const resolvedDocPath = docPath || 'settings/siteBrandStudio';
        const resolvedOperation = operation || 'setDoc';
        const resolvedDbId = databaseId || FIRESTORE_DATABASE_ID;
        console.error('[AdminSiteBrandStudioPanel] Save to Firestore failed:', {
          databaseId: resolvedDbId,
          docPath: resolvedDocPath,
          operation: resolvedOperation,
          errorCode: code,
          message,
          rejectedFields,
          payloadKeys,
          payloadFieldTypes,
          err,
        });
        const refreshedBackup = readSiteBrandDraftBackup();
        setPendingBackup(refreshedBackup && refreshedBackup.pendingCloudSync ? refreshedBackup : null);
        setSaveErrorInfo({
          code,
          message,
          docPath: resolvedDocPath,
          operation: resolvedOperation,
          databaseId: resolvedDbId,
          at: new Date().toISOString(),
          savedLocally: true,
          payloadKeys,
          payloadFieldTypes,
          rejectedFields,
        });
        if (code === 'permission-denied' || code === 'unauthenticated') {
          setRuleHintExpanded(true);
        }

        showToast(
          pickLang(lang, {
            ar: `تعذّر الحفظ (${code})`,
            fr: `Erreur Firestore (${code})`,
            amz: `ⵜⴰⵣⴳⵍⵜ (${code})`,
            en: `Save failed (${code})`,
            es: `Error al guardar (${code})`,
            zh: `保存失败 (${code})`,
            pt: `Erro ao guardar (${code})`,
            de: `Speicherfehler (${code})`,
            hi: `सहेजना विफल (${code})`,
          }),
          pickLang(lang, {
            ar: 'تم حفظ مسودتك محلياً حتى لا تضيع التعديلات. راجع تفاصيل الخطأ أدناه.',
            fr: 'Brouillon sauvegardé localement pour éviter toute perte. Voir le détail ci-dessous.',
            amz: 'ⵉⵜⵜⵓⵃⴹⴰ ⵓⵙⵖⴰⵍ ⴳ ⵓⵎⵙⵙⵓⴷⵙ.',
            en: 'A local draft backup was saved so your edits are safe. See error details below.',
            es: 'Se guardó un respaldo local para no perder tus cambios.',
            zh: '已在本地保存草稿备份，修改不会丢失，请查看下方错误详情。',
            pt: 'Rascunho guardado localmente para proteger as alterações.',
            de: 'Ein lokaler Entwurf wurde gesichert. Details siehe unten.',
            hi: 'बदलाव सुरक्षित रखने के लिए स्थानीय ड्राफ़्ट सहेजा गया है।',
          }),
          'warning'
        );
      }
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    if (resetting || cooldownSec > 0) return;
    if (!confirmReset) {
      setConfirmReset(true);
      return;
    }
    setResetting(true);
    try {
      const next = await resetSiteBrandConfig(staffName);
      setDraft(next);
      setIsDirty(false);
      setConfirmReset(false);
      setCooldownSec(3);
      showToast(
        pickLang(lang, {
          ar: 'تمت استعادة الإعدادات الافتراضية الآمنة لصالون بومليك ✓',
          fr: 'Valeurs par défaut restaurées ✓',
          amz: 'ⵓⵔⵔⵉⵏ ⵉⵙⵖⴰⵍⵏ ⵉⵎⵣⵡⵓⵔⴰ ✓',
          en: 'Reset to default code settings ✓',
          es: 'Valores predeterminados restaurados ✓',
          zh: '已恢复代码默认设置 ✓',
          pt: 'Valores padrão restaurados ✓',
          de: 'Standardwerte wiederhergestellt ✓',
          hi: 'डिफ़ॉल्ट सेटिंग्स बहाल की गईं ✓',
        }),
        '',
        'info'
      );
    } catch (err) {
      const {
        code,
        message,
        docPath,
        operation,
        databaseId,
        payloadKeys,
        payloadFieldTypes,
        rejectedFields,
      } = extractFirestoreErrorMeta(err);
      const resolvedDocPath = docPath || 'settings/siteBrandStudio';
      const resolvedOperation = operation || 'setDoc(reset)';
      const resolvedDbId = databaseId || FIRESTORE_DATABASE_ID;
      console.error('[AdminSiteBrandStudioPanel] Reset in Firestore failed:', {
        databaseId: resolvedDbId,
        docPath: resolvedDocPath,
        operation: resolvedOperation,
        errorCode: code,
        message,
        rejectedFields,
        payloadKeys,
        payloadFieldTypes,
        err,
      });
      setSaveErrorInfo({
        code,
        message,
        docPath: resolvedDocPath,
        operation: resolvedOperation,
        databaseId: resolvedDbId,
        at: new Date().toISOString(),
        savedLocally: false,
        payloadKeys,
        payloadFieldTypes,
        rejectedFields,
      });
      if (code === 'permission-denied' || code === 'unauthenticated') {
        setRuleHintExpanded(true);
      }
      showToast(
        pickLang(lang, {
          ar: `تعذرت استعادة الإعدادات الافتراضية (${code})`,
          fr: `Impossible de restaurer les valeurs par défaut (${code})`,
          amz: `ⵜⴰⵣⴳⵍⵜ (${code})`,
          en: `Could not reset settings (${code})`,
          es: `No se pudo restablecer (${code})`,
          zh: `恢复默认失败 (${code})`,
          pt: `Erro ao restaurar (${code})`,
          de: `Zurücksetzen fehlgeschlagen (${code})`,
          hi: `रीसेट विफल रहा (${code})`,
        }),
        resolvedDocPath,
        'warning'
      );
    } finally {
      setResetting(false);
    }
  };

  const handleExportJson = () => {
    exportSiteBrandConfigJson(draft);
    showToast(
      pickLang(lang, {
        ar: 'تم تصدير ملف JSON لإعدادات الهوية ✓',
        fr: 'Fichier JSON exporté ✓',
        amz: 'ⵉⵜⵜⵓⵙⵓⴼⵖ JSON ✓',
        en: 'Exported JSON backup ✓',
        es: 'JSON exportado ✓',
        zh: '已导出 JSON 配置备份 ✓',
        pt: 'JSON exportado ✓',
        de: 'JSON-Backup exportiert ✓',
        hi: 'JSON बैकअप निर्यात हुआ ✓',
      }),
      '',
      'success'
    );
  };

  const isPreviewDark = draft.defaultTheme === 'dark_gold';

  return (
    <div className="space-y-4 pb-24 max-w-full min-w-0 overflow-x-clip">
      {/* Header Banner */}
      <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#13151B] border border-stone-200 dark:border-zinc-800 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3 max-w-full min-w-0 overflow-x-clip">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-11 h-11 rounded-2xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/35 flex items-center justify-center text-amber-700 dark:text-amber-400 shrink-0">
            <Palette className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white break-words min-w-0">
                {pickLang(lang, {
                  ar: 'تخصيص الموقع والهوية — Studio',
                  fr: 'Studio Site & Identité Visuelle',
                  amz: 'ⴰⵙⵏⴼⵍ ⵏ ⵓⵙⵉⵜ',
                  en: 'Site & Brand Studio',
                  es: 'Estudio de Marca y Sitio',
                  zh: '品牌与网站自定义工作室',
                  pt: 'Estúdio de Marca e Site',
                  de: 'Website- & Marken-Studio',
                  hi: 'साइट और ब्रांड स्टूडियो',
                })}
              </h2>
              <span className="px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 text-[10px] font-black text-emerald-800 dark:text-emerald-300 inline-flex items-center gap-1 shrink-0">
                <ShieldCheck className="w-3 h-3" />
                <span>{pickLang(lang, { ar: 'الإدارة فقط (حسن)', fr: 'Admin (Hassan)', amz: 'Admin', en: 'Hassan Only', es: 'Solo Admin', zh: '仅限总管理员', pt: 'Apenas Admin', de: 'Nur Admin', hi: 'केवल एडमिन' })}</span>
              </span>
              {isDirty || syncMeta.status === 'dirty' ? (
                <span className="px-2 py-0.5 rounded-md bg-amber-100 dark:bg-amber-500/20 border border-amber-300 dark:border-amber-500/40 text-[10px] font-black text-amber-900 dark:text-amber-200 inline-flex items-center gap-1 shrink-0">
                  <CloudOff className="w-3 h-3" />
                  <span>{lang === 'fr' ? 'Non publié encore' : 'غير منشور بعد'}</span>
                </span>
              ) : syncMeta.status === 'failed' || saveErrorInfo ? (
                <span className="px-2 py-0.5 rounded-md bg-rose-100 dark:bg-rose-500/20 border border-rose-300 dark:border-rose-500/40 text-[10px] font-black text-rose-800 dark:text-rose-200 inline-flex items-center gap-1 shrink-0">
                  <CloudOff className="w-3 h-3" />
                  <span>{lang === 'fr' ? 'Échec Firestore ✗' : 'فشل النشر في Firestore ✗'}</span>
                </span>
              ) : syncMeta.status === 'published' ? (
                <span className="px-2 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-500/20 border border-emerald-300 dark:border-emerald-500/40 text-[10px] font-black text-emerald-900 dark:text-emerald-200 inline-flex items-center gap-1 shrink-0">
                  <Cloud className="w-3 h-3" />
                  <span>{lang === 'fr' ? 'Publié dans Firestore ✓' : 'منشور في Firestore ✓'}</span>
                </span>
              ) : (
                <span className="px-2 py-0.5 rounded-md bg-stone-200 dark:bg-zinc-800 border border-stone-300 dark:border-zinc-700 text-[10px] font-black text-stone-700 dark:text-zinc-300 inline-flex items-center gap-1 shrink-0">
                  <CloudOff className="w-3 h-3" />
                  <span>{lang === 'fr' ? 'Local uniquement' : 'محلي فقط'}</span>
                </span>
              )}
            </div>
            <p className="text-xs text-stone-600 dark:text-zinc-400 mt-0.5 leading-relaxed">
              {pickLang(lang, {
                ar: 'تحكّم مباشر في الشعار، النصوص، المظهر الافتراضي، ترتيب الأقسام، السوشيال، Wi-Fi وبيانات CIH Bank من مكان واحد مع حفظ فوري في Firestore.',
                fr: 'Personnalisez logos, textes, thème par défaut, ordre des sections, réseaux, Wi-Fi et CIH Bank avec sauvegarde Firestore.',
                amz: 'ⵙⵏⴼⵍ ⵜⵉⵙⵖⴰⵍ ⵏ ⵓⵙⵉⵜ ⵙ Firestore.',
                en: 'Edit logos, copy, default theme, section order, socials, Wi-Fi, and CIH Bank config live in Firestore.',
                es: 'Edita logos, textos, tema, orden de secciones, redes, Wi-Fi y CIH Bank en Firestore.',
                zh: '统一实时编辑品牌标识、文案、默认主题、板块顺序、社交链接、Wi-Fi 和 CIH 银行信息。',
                pt: 'Edite logótipos, textos, tema, ordem de secções, redes, Wi-Fi e CIH Bank no Firestore.',
                de: 'Logos, Texte, Standard-Design, Reihenfolge, Socials, WLAN & CIH Bank live in Firestore anpassen.',
                hi: 'लोगो, टेक्स्ट, डिफ़ॉल्ट थीम, सेक्शन क्रम, सोशल, Wi-Fi और CIH बैंक लाइव संपादित करें।',
              })}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-stretch sm:items-center gap-2 w-full lg:w-auto min-w-0">
          <TimeFormatToggle compact />
          <button
            type="button"
            onClick={handleExportJson}
            className="min-h-[38px] min-w-0 px-3 py-2 rounded-xl bg-stone-100 dark:bg-zinc-900 hover:bg-stone-200 dark:hover:bg-zinc-800 border border-stone-200 dark:border-zinc-700 text-slate-800 dark:text-zinc-200 font-bold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Download className="w-4 h-4 shrink-0" />
            <span className="truncate">
              {pickLang(lang, {
                ar: 'تصدير JSON',
                fr: 'Exporter JSON',
                amz: 'JSON',
                en: 'Export JSON',
                es: 'Exportar JSON',
                zh: '导出 JSON',
                pt: 'Exportar JSON',
                de: 'JSON exportieren',
                hi: 'JSON निर्यात',
              })}
            </span>
          </button>

          <button
            type="button"
            disabled={resetting}
            onClick={() => void handleReset()}
            className={`min-h-[38px] min-w-0 px-3 py-2 rounded-xl font-bold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer border transition-colors ${
              confirmReset
                ? 'bg-rose-600 hover:bg-rose-500 text-white border-rose-600'
                : 'bg-rose-50 dark:bg-rose-500/10 hover:bg-rose-100 dark:hover:bg-rose-500/20 text-rose-800 dark:text-rose-200 border-rose-200 dark:border-rose-500/35'
            }`}
          >
            <RotateCcw className="w-4 h-4 shrink-0" />
            <span className="truncate">
              {resetting
                ? '...'
                : confirmReset
                ? pickLang(lang, {
                    ar: 'تأكيد استعادة الافتراضي',
                    fr: 'Confirmer réinitialisation',
                    amz: 'ⵙⵙⵏⵜⵎ',
                    en: 'Confirm Reset',
                    es: 'Confirmar',
                    zh: '确认恢复默认',
                    pt: 'Confirmar',
                    de: 'Zurücksetzen bestätigen',
                    hi: 'रीसेट की पुष्टि करें',
                  })
                : pickLang(lang, {
                    ar: 'استعادة الافتراضي',
                    fr: 'Réinitialiser',
                    amz: 'ⵓⵔⵔⵉ ⵖⵔ ⵓⵎⵣⵡⴰⵔⵓ',
                    en: 'Reset Defaults',
                    es: 'Restablecer',
                    zh: '恢复默认',
                    pt: 'Restaurar padrão',
                    de: 'Standard',
                    hi: 'डिफ़ॉल्ट बहाल करें',
                  })}
            </span>
          </button>

          <button
            type="button"
            disabled={saving || loadingLiveDoc || cooldownSec > 0}
            onClick={() => void handleSave()}
            className="min-h-[38px] min-w-0 px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 disabled:opacity-60 text-white font-black text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
          >
            <Save className="w-4 h-4 shrink-0" />
            <span className="truncate">
              {loadingLiveDoc
                ? (lang === 'fr' ? 'Chargement...' : 'جاري التحميل...')
                : saving
                ? pickLang(lang, { ar: 'جاري الحفظ...', fr: 'Sauvegarde...', amz: 'ⴰⵃⴹⵓ...', en: 'Saving...', es: 'Guardando...', zh: '保存中...', pt: 'Guardando...', de: 'Speichern...', hi: 'सहेज रहा है...' })
                : cooldownSec > 0
                ? (lang === 'fr' ? `Patientez (${cooldownSec}s)` : `انتظر (${cooldownSec}ث)`)
                : pickLang(lang, { ar: 'حفظ ونشر', fr: 'Enregistrer', amz: 'ⵃⴹⵓ', en: 'Save', es: 'Guardar', zh: '保存', pt: 'Guardar', de: 'Speichern', hi: 'सहेजें' })}
            </span>
          </button>
        </div>
      </div>

      {/* Firestore Save Failure Diagnostic + Local Backup Notice */}
      {saveErrorInfo && (
        <div className="p-3.5 sm:p-4 rounded-2xl bg-rose-50 dark:bg-rose-500/10 border border-rose-300 dark:border-rose-500/40 text-rose-950 dark:text-rose-100 space-y-2.5 max-w-full min-w-0 overflow-x-clip">
          <div className="flex items-start justify-between gap-2 min-w-0">
            <div className="flex items-start gap-2.5 min-w-0 flex-1">
              <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-black">
                    {lang === 'fr' ? 'Échec de publication Firestore ✗' : 'فشل النشر في Firestore ✗'}
                  </span>
                  <span
                    dir="ltr"
                    className="px-2 py-0.5 rounded-md bg-rose-600 text-white text-[10px] font-mono font-black break-all"
                  >
                    {saveErrorInfo.code}
                  </span>
                  <span
                    dir="ltr"
                    className="px-2 py-0.5 rounded-md bg-white/80 dark:bg-zinc-900 border border-rose-300 dark:border-rose-500/40 text-rose-900 dark:text-rose-200 text-[10px] font-mono font-bold break-all"
                  >
                    {`${saveErrorInfo.operation} → ${saveErrorInfo.docPath}`}
                  </span>
                  <span
                    dir="ltr"
                    className="px-2 py-0.5 rounded-md bg-white/80 dark:bg-zinc-900 border border-rose-300 dark:border-rose-500/40 text-rose-900 dark:text-rose-200 text-[10px] font-mono break-all"
                  >
                    {`DB: ${saveErrorInfo.databaseId}`}
                  </span>
                  {saveErrorInfo.savedLocally && (
                    <span className="px-2 py-0.5 rounded-md bg-amber-100 dark:bg-amber-500/20 border border-amber-300 dark:border-amber-500/40 text-[10px] font-black text-amber-900 dark:text-amber-200">
                      {lang === 'fr' ? 'Brouillon local de secours' : 'نسخة احتياطية محلية فقط'}
                    </span>
                  )}
                </div>

                <p className="text-[11px] leading-relaxed break-words">
                  {saveErrorInfo.code === 'permission-denied' || saveErrorInfo.code === 'unauthenticated'
                    ? lang === 'fr'
                      ? 'Les règles de sécurité Firestore ont refusé l’écriture sur settings/siteBrandStudio (vérifiez le déploiement de firestore.rules).'
                      : 'رفضت قواعد أمان Firestore الكتابة في المسار settings/siteBrandStudio — تأكد من نشر قواعد الأمان المحدثة.'
                    : saveErrorInfo.code === 'invalid-argument'
                    ? lang === 'fr'
                      ? 'Un champ contient une valeur non valide pour Firestore (vérifiez les liens et longueurs).'
                      : 'أحد الحقول يحتوي قيمة غير صالحة لـ Firestore — تحقّق من الروابط وطول النصوص.'
                    : saveErrorInfo.code === 'unavailable' || saveErrorInfo.code === 'deadline-exceeded'
                    ? lang === 'fr'
                      ? 'Connexion réseau interrompue ou serveur indisponible. Vos modifications restent sauvegardées localement.'
                      : 'تعذّر الاتصال بـ Firestore مؤقتاً. تعديلاتك محفوظة محلياً ولن تضيع.'
                    : saveErrorInfo.message}
                </p>

                {saveErrorInfo.message && (
                  <p dir="ltr" className="text-[10px] font-mono text-rose-800/90 dark:text-rose-200/85 break-all">
                    {saveErrorInfo.message}
                  </p>
                )}

                {saveErrorInfo.payloadKeys && saveErrorInfo.payloadKeys.length > 0 && (
                  <div
                    dir="ltr"
                    className="mt-2 p-2.5 rounded-xl bg-white/90 dark:bg-zinc-950/80 border border-rose-200 dark:border-rose-500/30 space-y-1.5 text-[10px] font-mono text-slate-800 dark:text-zinc-200"
                  >
                    <div className="font-bold text-rose-900 dark:text-rose-200">
                      {`Object.keys(payload) [${saveErrorInfo.payloadKeys.length}]:`}
                    </div>
                    <div className="break-all text-slate-700 dark:text-zinc-300">
                      {saveErrorInfo.payloadKeys.join(', ')}
                    </div>
                    {saveErrorInfo.rejectedFields && saveErrorInfo.rejectedFields.length > 0 ? (
                      <div className="pt-1 border-t border-rose-200/70 dark:border-rose-500/20">
                        <div className="font-bold text-rose-700 dark:text-rose-300">
                          {`Rejected fields (${saveErrorInfo.rejectedFields.length}):`}
                        </div>
                        <ul className="list-disc pl-4 space-y-0.5 text-rose-800 dark:text-rose-200">
                          {saveErrorInfo.rejectedFields.map((issue, idx) => (
                            <li key={idx} className="break-all">
                              {issue}
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : (
                      <div className="pt-1 border-t border-rose-200/70 dark:border-rose-500/20 text-emerald-700 dark:text-emerald-300 font-semibold">
                        ✓ Client schema check passed all rules in isValidSiteBrandConfig / isValidSiteBrandUpdate (if permission-denied persists, firestore.rules on the server is unpublished/outdated).
                      </div>
                    )}
                    {saveErrorInfo.payloadFieldTypes && (
                      <details className="pt-1">
                        <summary className="cursor-pointer font-semibold text-slate-700 dark:text-zinc-300">
                          Field types & sizes
                        </summary>
                        <div className="mt-1 grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-0.5 text-[9.5px] text-slate-600 dark:text-zinc-400">
                          {Object.entries(saveErrorInfo.payloadFieldTypes).map(([k, t]) => (
                            <div key={k} className="break-all">
                              <span className="font-bold text-slate-800 dark:text-zinc-200">{k}</span>
                              {`: ${t}`}
                            </div>
                          ))}
                        </div>
                      </details>
                    )}
                  </div>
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

          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            <button
              type="button"
              disabled={saving || loadingLiveDoc || cooldownSec > 0}
              onClick={() => void handleSave()}
              className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 disabled:opacity-60 text-white text-[11px] font-black inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>{lang === 'fr' ? 'Réessayer' : 'إعادة المحاولة'}</span>
            </button>

            <button
              type="button"
              onClick={handleExportJson}
              className="px-3 py-1.5 rounded-lg bg-white dark:bg-zinc-900 border border-rose-200 dark:border-rose-500/40 text-rose-900 dark:text-rose-100 text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{lang === 'fr' ? 'Exporter JSON' : 'نسخة JSON احتياطية'}</span>
            </button>

            <button
              type="button"
              onClick={() => setRuleHintExpanded((prev) => !prev)}
              className="px-3 py-1.5 rounded-lg bg-white/80 dark:bg-zinc-900/80 border border-rose-200 dark:border-rose-500/30 text-rose-900 dark:text-rose-200 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>
                {lang === 'fr' ? 'Règle Firestore requise' : 'متطلب قاعدة Firestore'}
              </span>
              {ruleHintExpanded ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>
          </div>

          {ruleHintExpanded && (
            <div className="p-2.5 rounded-xl bg-white dark:bg-zinc-950 border border-rose-200 dark:border-rose-500/30 space-y-1.5 min-w-0 max-w-full">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[10px] font-black text-slate-700 dark:text-zinc-300">
                  {lang === 'fr'
                    ? 'Chemin cible : settings/siteBrandStudio'
                    : 'المسار المطلوب في firestore.rules : settings/siteBrandStudio'}
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopyRuleHint()}
                  className="px-2 py-1 rounded-md bg-stone-100 dark:bg-zinc-900 hover:bg-stone-200 dark:hover:bg-zinc-800 text-[10px] font-bold text-slate-800 dark:text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
                >
                  {copiedRuleHint ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                  <span>{copiedRuleHint ? (lang === 'fr' ? 'Copié' : 'تم النسخ') : (lang === 'fr' ? 'Copier' : 'نسخ')}</span>
                </button>
              </div>
              <pre
                dir="ltr"
                className="text-[10px] font-mono text-slate-800 dark:text-zinc-200 whitespace-pre-wrap break-all bg-stone-50 dark:bg-zinc-900 p-2 rounded-lg border border-stone-200 dark:border-zinc-800"
              >
                {SITE_BRAND_SECURITY_RULE_HINT}
              </pre>
            </div>
          )}
        </div>
      )}

      {/* Pending Local Draft Recovery Banner */}
      {showPendingBackupBanner && pendingBackup && (
        <div className="p-3.5 rounded-2xl bg-sky-50 dark:bg-sky-500/10 border border-sky-300 dark:border-sky-500/40 text-sky-950 dark:text-sky-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 max-w-full min-w-0">
          <div className="space-y-0.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs font-black">
              <RotateCcw className="w-4 h-4 text-sky-700 dark:text-sky-300 shrink-0" />
              <span>
                {lang === 'fr'
                  ? 'Un brouillon local non synchronisé a été retrouvé'
                  : 'توجد مسودة محلية محفوظة لم تُنشر بعد إلى Firestore'}
              </span>
              {pendingBackup.lastErrorCode && (
                <span
                  dir="ltr"
                  className="px-1.5 py-0.5 rounded bg-sky-200/80 dark:bg-sky-500/25 text-[10px] font-mono"
                >
                  {pendingBackup.lastErrorCode}
                </span>
              )}
            </div>
            <p className="text-[11px] text-sky-900/85 dark:text-sky-200/85">
              {lang === 'fr'
                ? 'Restaurez votre dernière version locale pour ne perdre aucune modification.'
                : 'يمكنك استعادة آخر تعديل محفوظ محلياً على هذا الجهاز ثم إعادة الحفظ.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleRestoreLocalBackup}
              className="px-3 py-1.5 rounded-xl bg-sky-700 hover:bg-sky-600 text-white text-xs font-black cursor-pointer"
            >
              {lang === 'fr' ? 'Restaurer le brouillon' : 'استعادة المسودة المحلية'}
            </button>
            <button
              type="button"
              onClick={handleDismissLocalBackup}
              className="px-3 py-1.5 rounded-xl bg-white dark:bg-zinc-900 border border-sky-200 dark:border-sky-500/35 text-sky-900 dark:text-sky-200 text-xs font-bold cursor-pointer"
            >
              {lang === 'fr' ? 'Ignorer' : 'تجاهل'}
            </button>
          </div>
        </div>
      )}

      {/* Explicit Placeholder / Missing Values Warning Banner */}
      {warnings.length > 0 && (
        <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-500/10 border border-amber-300 dark:border-amber-500/40 text-amber-950 dark:text-amber-100 space-y-1.5 max-w-full min-w-0">
          <div className="flex items-center gap-2 text-xs font-black">
            <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
            <span>
              {pickLang(lang, {
                ar: `تنبيهات الإعداد (${warnings.length}) — يرجى مراجعة القيم الفارغة أو المؤقتة:`,
                fr: `Alertes de configuration (${warnings.length}) — valeurs manquantes ou temporaires :`,
                amz: `ⵉⵏⵖⵎⵉⵙⵏ (${warnings.length}) :`,
                en: `Config warnings (${warnings.length}) — review missing/placeholder values:`,
                es: `Avisos de configuración (${warnings.length}):`,
                zh: `配置提醒 (${warnings.length}) — 请检查缺失或占位内容：`,
                pt: `Avisos de configuração (${warnings.length}):`,
                de: `Konfigurationshinweise (${warnings.length}):`,
                hi: `कॉन्फ़िगरेशन चेतावनियाँ (${warnings.length}):`,
              })}
            </span>
          </div>
          <ul className="space-y-1 text-[11px] ps-6 list-disc">
            {warnings.map((w) => (
              <li key={w.id} className="break-words">
                <strong className="font-black me-1">[{w.field}]</strong>
                {lang === 'fr' ? w.messageFr : w.messageAr}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Sub-navigation Tabs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 max-w-full min-w-0">
        {(
          [
            {
              id: 'identity' as StudioSubTab,
              icon: Palette,
              labelAr: '1. الشعارات والهوية والشعار اللفظي',
              labelFr: '1. Logos, Identité & Slogan',
            },
            {
              id: 'sections' as StudioSubTab,
              icon: Layers,
              labelAr: '2. إظهار وترتيب الأقسام',
              labelFr: '2. Visibilité & Ordre des Sections',
            },
            {
              id: 'contact' as StudioSubTab,
              icon: Wifi,
              labelAr: '3. التواصل، السوشيال، Wi-Fi و CIH',
              labelFr: '3. Contact, Réseaux, Wi-Fi & CIH',
            },
          ]
        ).map((tab) => {
          const Icon = tab.icon;
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              className={`min-h-[42px] min-w-0 px-3 py-2 rounded-xl text-xs font-black flex items-center gap-2 border transition-colors cursor-pointer ${
                active
                  ? 'bg-slate-900 dark:bg-amber-500 text-white dark:text-zinc-950 border-slate-900 dark:border-amber-400 shadow-xs'
                  : 'bg-white dark:bg-[#13151B] text-slate-800 dark:text-zinc-200 border-stone-200 dark:border-zinc-800 hover:border-amber-400'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate">{lang === 'fr' ? tab.labelFr : tab.labelAr}</span>
            </button>
          );
        })}
      </div>

      {/* Main Content Split: Editor + Live Preview */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start max-w-full min-w-0">
        {/* Editor Column */}
        <div className="xl:col-span-7 space-y-4 min-w-0 max-w-full">
          {subTab === 'identity' && (
            <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#13151B] border border-stone-200 dark:border-zinc-800 shadow-xs space-y-4 min-w-0 max-w-full">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 dark:border-zinc-800 pb-3">
                <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <ImageIcon className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>{lang === 'fr' ? 'Logos, Identité & Thème par défaut' : 'الشعارات والهوية والمظهر الافتراضي'}</span>
                </h3>
                <span className="text-[10px] font-bold text-stone-500 dark:text-zinc-400">
                  {lang === 'fr' ? 'Sans EST. 2016' : 'بدون EST. 2016'}
                </span>
              </div>

              {/* Site Logo & Print Emblem Uploads */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3 rounded-xl bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 space-y-2 min-w-0">
                  <label className="text-[11px] font-black text-slate-800 dark:text-zinc-200 block">
                    {lang === 'fr' ? 'Logo principal du site' : 'شعار الموقع الرئيسي'}
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={draft.siteLogoUrl}
                    onChange={(e) => updateField('siteLogoUrl', e.target.value)}
                    placeholder="/assets/salon-boumlik-logo.png"
                    className="w-full px-3 py-2 rounded-lg bg-white dark:bg-zinc-950 border border-stone-200 dark:border-zinc-700 text-xs font-mono text-slate-900 dark:text-white"
                  />
                  {(/^data:/i.test(draft.siteLogoUrl.trim()) ||
                    draft.siteLogoUrl.trim().length > 500) && (
                    <p className="text-[10px] font-bold text-rose-600 dark:text-rose-400">
                      {/^data:/i.test(draft.siteLogoUrl.trim())
                        ? lang === 'fr'
                          ? 'Base64 bloqué — utilisez une URL https:// ou /...'
                          : 'صور base64 مرفوضة — أدخل رابط https:// أو /...'
                        : lang === 'fr'
                        ? 'URL trop longue (maximum 500 caractères)'
                        : 'الرابط يتجاوز الحد المسموح (500 حرف)'}
                    </p>
                  )}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[10px] font-bold text-stone-500 dark:text-zinc-400">
                      {lang === 'fr'
                        ? 'URL https:// ou /... uniquement (pas de base64)'
                        : 'رابط https:// أو مسار /... فقط (بدون base64)'}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        updateField('siteLogoUrl', DEFAULT_SITE_BRAND_CONFIG.siteLogoUrl)
                      }
                      className="text-[11px] font-bold text-amber-700 dark:text-amber-400 hover:underline cursor-pointer"
                    >
                      {lang === 'fr' ? 'Défaut' : 'الافتراضي'}
                    </button>
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 space-y-2 min-w-0">
                  <label className="text-[11px] font-black text-slate-800 dark:text-zinc-200 block">
                    {lang === 'fr' ? 'Emblème d’impression (Override)' : 'أيقونة/شعار الطباعة البديل'}
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={draft.printEmblemUrl}
                    onChange={(e) => updateField('printEmblemUrl', e.target.value)}
                    placeholder="/assets/salon-boumlik-pole.png"
                    className="w-full px-3 py-2 rounded-lg bg-white dark:bg-zinc-950 border border-stone-200 dark:border-zinc-700 text-xs font-mono text-slate-900 dark:text-white"
                  />
                  {(/^data:/i.test(draft.printEmblemUrl.trim()) ||
                    draft.printEmblemUrl.trim().length > 500) && (
                    <p className="text-[10px] font-bold text-rose-600 dark:text-rose-400">
                      {/^data:/i.test(draft.printEmblemUrl.trim())
                        ? lang === 'fr'
                          ? 'Base64 bloqué — utilisez une URL https:// ou /...'
                          : 'صور base64 مرفوضة — أدخل رابط https:// أو /...'
                        : lang === 'fr'
                        ? 'URL trop longue (maximum 500 caractères)'
                        : 'الرابط يتجاوز الحد المسموح (500 حرف)'}
                    </p>
                  )}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[10px] font-bold text-stone-500 dark:text-zinc-400">
                      {lang === 'fr'
                        ? 'URL https:// ou /... uniquement (pas de base64)'
                        : 'رابط https:// أو مسار /... فقط (بدون base64)'}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        updateField('printEmblemUrl', DEFAULT_SITE_BRAND_CONFIG.printEmblemUrl)
                      }
                      className="text-[11px] font-bold text-amber-700 dark:text-amber-400 hover:underline cursor-pointer"
                    >
                      {lang === 'fr' ? 'Défaut' : 'الافتراضي'}
                    </button>
                  </div>
                </div>
              </div>

              {/* Brand Name AR / FR */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1 min-w-0">
                  <label className="text-[11px] font-black text-slate-700 dark:text-zinc-300 block">
                    اسم العلامة (عربي)
                  </label>
                  <input
                    type="text"
                    dir="rtl"
                    value={draft.brandNameAr}
                    onChange={(e) => updateField('brandNameAr', e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700 text-xs font-bold text-slate-900 dark:text-white"
                  />
                </div>
                <div className="space-y-1 min-w-0">
                  <label className="text-[11px] font-black text-slate-700 dark:text-zinc-300 block">
                    Nom de la marque (FR)
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={draft.brandNameFr}
                    onChange={(e) => updateField('brandNameFr', e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700 text-xs font-bold text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              {/* Location Tag AR / FR */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1 min-w-0">
                  <label className="text-[11px] font-black text-slate-700 dark:text-zinc-300 block">
                    وسم الموقع (عربي)
                  </label>
                  <input
                    type="text"
                    dir="rtl"
                    value={draft.locationTagAr}
                    onChange={(e) => updateField('locationTagAr', e.target.value)}
                    placeholder="صالون بومليك • تارودانت"
                    className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700 text-xs text-slate-900 dark:text-white"
                  />
                </div>
                <div className="space-y-1 min-w-0">
                  <label className="text-[11px] font-black text-slate-700 dark:text-zinc-300 block">
                    Badge lieu (FR — بدون EST. 2016)
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={draft.locationTagFr}
                    onChange={(e) => updateField('locationTagFr', e.target.value)}
                    placeholder="TAROUDANT • SALON BOUMLIK"
                    className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700 text-xs text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              {/* Slogan AR / FR */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1 min-w-0">
                  <label className="text-[11px] font-black text-slate-700 dark:text-zinc-300 block">
                    الشعار الرئيسي / Slogan (عربي)
                  </label>
                  <input
                    type="text"
                    dir="rtl"
                    value={draft.sloganAr}
                    onChange={(e) => updateField('sloganAr', e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700 text-xs text-slate-900 dark:text-white"
                  />
                </div>
                <div className="space-y-1 min-w-0">
                  <label className="text-[11px] font-black text-slate-700 dark:text-zinc-300 block">
                    Slogan principal (FR)
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={draft.sloganFr}
                    onChange={(e) => updateField('sloganFr', e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700 text-xs text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              {/* Hero Subcopy AR / FR */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1 min-w-0">
                  <label className="text-[11px] font-black text-slate-700 dark:text-zinc-300 block">
                    النص الثانوي بالواجهة (عربي)
                  </label>
                  <textarea
                    rows={2}
                    dir="rtl"
                    value={draft.heroSubcopyAr}
                    onChange={(e) => updateField('heroSubcopyAr', e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700 text-xs text-slate-900 dark:text-white resize-y"
                  />
                </div>
                <div className="space-y-1 min-w-0">
                  <label className="text-[11px] font-black text-slate-700 dark:text-zinc-300 block">
                    Sous-titre Hero (FR)
                  </label>
                  <textarea
                    rows={2}
                    dir="ltr"
                    value={draft.heroSubcopyFr}
                    onChange={(e) => updateField('heroSubcopyFr', e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700 text-xs text-slate-900 dark:text-white resize-y"
                  />
                </div>
              </div>

              {/* Footer Note AR / FR */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1 min-w-0">
                  <label className="text-[11px] font-black text-slate-700 dark:text-zinc-300 block">
                    وصف الفوتر المختصر (عربي)
                  </label>
                  <textarea
                    rows={2}
                    dir="rtl"
                    value={draft.footerNoteAr}
                    onChange={(e) => updateField('footerNoteAr', e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700 text-xs text-slate-900 dark:text-white resize-y"
                  />
                </div>
                <div className="space-y-1 min-w-0">
                  <label className="text-[11px] font-black text-slate-700 dark:text-zinc-300 block">
                    Description pied de page (FR)
                  </label>
                  <textarea
                    rows={2}
                    dir="ltr"
                    value={draft.footerNoteFr}
                    onChange={(e) => updateField('footerNoteFr', e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700 text-xs text-slate-900 dark:text-white resize-y"
                  />
                </div>
              </div>

              {/* Default Theme Selector */}
              <div className="space-y-2 pt-1">
                <label className="text-[11px] font-black text-slate-700 dark:text-zinc-300 block">
                  {lang === 'fr' ? 'Thème par défaut pour les nouveaux visiteurs' : 'المظهر الافتراضي للزوار الجدد'}
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => updateField('defaultTheme', 'dark_gold')}
                    className={`p-3 rounded-xl border text-start flex items-center gap-2.5 cursor-pointer transition-all ${
                      draft.defaultTheme === 'dark_gold'
                        ? 'bg-[#0C0D12] text-amber-300 border-amber-500 ring-1 ring-amber-500/40'
                        : 'bg-stone-50 dark:bg-zinc-900 text-slate-800 dark:text-zinc-200 border-stone-200 dark:border-zinc-700'
                    }`}
                  >
                    <Moon className="w-4 h-4 shrink-0 text-amber-400" />
                    <div className="min-w-0">
                      <div className="text-xs font-black whitespace-nowrap">Dark Gold</div>
                      <div className="text-[10px] opacity-80">أسود وذهبي فاخر</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => updateField('defaultTheme', 'light_luxury')}
                    className={`p-3 rounded-xl border text-start flex items-center gap-2.5 cursor-pointer transition-all ${
                      draft.defaultTheme === 'light_luxury'
                        ? 'bg-[#FAF9F6] text-slate-900 border-amber-500 ring-1 ring-amber-500/40'
                        : 'bg-stone-50 dark:bg-zinc-900 text-slate-800 dark:text-zinc-200 border-stone-200 dark:border-zinc-700'
                    }`}
                  >
                    <Sun className="w-4 h-4 shrink-0 text-amber-600" />
                    <div className="min-w-0">
                      <div className="text-xs font-black whitespace-nowrap">Light Luxury</div>
                      <div className="text-[10px] opacity-80">عاجي فاخر ومريح</div>
                    </div>
                  </button>
                </div>
              </div>

              {/* Local Date & Time Format Preference (24h / 12h) */}
              <TimeFormatToggle />

              {/* Salon Rules ("قوانين المحل") Manager, A4/A3 PDF & Image Exporter & Firestore Publisher */}
              <SalonRulesAdminControl staffName={staffName} />
            </div>
          )}

          {subTab === 'sections' && (
            <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#13151B] border border-stone-200 dark:border-zinc-800 shadow-xs space-y-3 min-w-0 max-w-full">
              <div className="border-b border-stone-100 dark:border-zinc-800 pb-3">
                <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <Layers className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>{lang === 'fr' ? 'Visibilité, ordre et édition des blocs' : 'إظهار/إخفاء وترتيب وتعديل أقسام الموقع'}</span>
                </h3>
                <p className="text-[11px] text-stone-500 dark:text-zinc-400 mt-1 leading-relaxed">
                  {lang === 'fr'
                    ? 'Cliquez sur « Modifier » ou sur le titre d’une section pour éditer ses textes, badges et liens. La sauvegarde Firestore se fait uniquement via « Enregistrer ».'
                    : 'اضغط على «تعديل» أو على عنوان أي قسم لتعديل نصوصه والشارات والأزرار والروابط مباشرة. لا يُكتب أي تغيير في Firestore إلا عند الضغط على «حفظ ونشر».'}
                </p>
              </div>

              <div className="space-y-2.5">
                {draft.sections.map((section, idx) => {
                  const meta = SECTION_META[section.key];
                  const hints = DEFAULT_SECTION_COPY_HINTS[section.key];
                  const isExpanded = expandedSectionKey === section.key;
                  const isFooterCustomized =
                    section.key === 'footer_notes' &&
                    (draft.footerNoteAr !== DEFAULT_SITE_BRAND_CONFIG.footerNoteAr ||
                      draft.footerNoteFr !== DEFAULT_SITE_BRAND_CONFIG.footerNoteFr);
                  const isCustomized = hasSectionCustomCopy(section) || isFooterCustomized;
                  const hasAutoTranslations = hasAnySectionTranslations(section);
                  const translationOutdated = isSectionTranslationOutdated(section);
                  const isLocaleAccordionOpen = Boolean(localeOverrideOpenBySection[section.key]);
                  const activeOverrideLocale: SecondarySectionLang =
                    activeOverrideLocaleBySection[section.key] || 'en';
                  const isRetranslating = retranslatingKey === section.key;
                  const urlInvalid =
                    Boolean(section.ctaUrl?.trim()) &&
                    !isSafeSectionLinkUrl(section.ctaUrl || '');

                  return (
                    <div
                      key={section.key}
                      className={`rounded-xl border transition-colors min-w-0 max-w-full overflow-hidden ${
                        isExpanded
                          ? 'bg-amber-50/40 dark:bg-amber-500/5 border-amber-400/70 dark:border-amber-500/50 ring-1 ring-amber-400/20'
                          : section.visible
                          ? 'bg-stone-50 dark:bg-zinc-900/80 border-stone-200 dark:border-zinc-700'
                          : 'bg-stone-100/60 dark:bg-zinc-950/60 border-dashed border-stone-300 dark:border-zinc-800 opacity-80'
                      }`}
                    >
                      {/* Clickable Section Header Row */}
                      <div className="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 min-w-0">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedSectionKey((prev) =>
                              prev === section.key ? null : section.key
                            )
                          }
                          aria-expanded={isExpanded}
                          className="flex items-start gap-2.5 min-w-0 flex-1 text-start cursor-pointer group"
                        >
                          <span className="w-6 h-6 rounded-lg bg-white dark:bg-zinc-800 border border-stone-200 dark:border-zinc-700 text-[11px] font-mono font-black flex items-center justify-center shrink-0 text-amber-700 dark:text-amber-400 mt-0.5">
                            {idx + 1}
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                              <span className="text-xs font-black text-slate-900 dark:text-white break-words group-hover:text-amber-700 dark:group-hover:text-amber-400 transition-colors">
                                {lang === 'fr' ? meta.labelFr : meta.labelAr}
                              </span>
                              {isCustomized && (
                                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-300/70 dark:border-amber-500/30 whitespace-nowrap">
                                  {lang === 'fr' ? 'Personnalisé' : 'مخصّص'}
                                </span>
                              )}
                              {hasAutoTranslations && (
                                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-500/30 inline-flex items-center gap-1 whitespace-nowrap">
                                  <Languages className="w-3 h-3 shrink-0" />
                                  <span>{lang === 'fr' ? 'Auto-traduit' : 'مترجم تلقائياً'}</span>
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-stone-500 dark:text-zinc-400 leading-snug break-words mt-0.5">
                              {lang === 'fr' ? meta.descFr : meta.descAr}
                            </div>
                          </div>
                        </button>

                        <div className="flex flex-wrap items-center justify-end gap-1.5 shrink-0 min-w-0">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedSectionKey((prev) =>
                                prev === section.key ? null : section.key
                              )
                            }
                            className={`min-h-[32px] px-2.5 py-1 rounded-lg text-[11px] font-black inline-flex items-center gap-1 cursor-pointer border whitespace-nowrap transition-colors ${
                              isExpanded
                                ? 'bg-amber-600 text-white border-amber-600'
                                : 'bg-white dark:bg-zinc-800 text-amber-800 dark:text-amber-300 border-amber-300/80 dark:border-amber-500/40 hover:bg-amber-50 dark:hover:bg-amber-500/10'
                            }`}
                          >
                            {isExpanded ? (
                              <>
                                <ChevronUp className="w-3.5 h-3.5 shrink-0" />
                                <span>{lang === 'fr' ? 'Fermer' : 'إغلاق'}</span>
                              </>
                            ) : (
                              <>
                                <Pencil className="w-3 h-3 shrink-0" />
                                <span>{lang === 'fr' ? 'Modifier' : 'تعديل'}</span>
                                <ChevronDown className="w-3 h-3 shrink-0 opacity-75" />
                              </>
                            )}
                          </button>

                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => moveSection(idx, -1)}
                            aria-label="Move up"
                            className="w-8 h-8 rounded-lg bg-white dark:bg-zinc-800 border border-stone-200 dark:border-zinc-700 flex items-center justify-center disabled:opacity-35 cursor-pointer hover:border-amber-400 shrink-0"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === draft.sections.length - 1}
                            onClick={() => moveSection(idx, 1)}
                            aria-label="Move down"
                            className="w-8 h-8 rounded-lg bg-white dark:bg-zinc-800 border border-stone-200 dark:border-zinc-700 flex items-center justify-center disabled:opacity-35 cursor-pointer hover:border-amber-400 shrink-0"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleSectionVisibility(section.key)}
                            className={`min-h-[32px] px-2.5 py-1 rounded-lg text-[11px] font-black inline-flex items-center gap-1 cursor-pointer border whitespace-nowrap shrink-0 ${
                              section.visible
                                ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/40'
                                : 'bg-stone-200 dark:bg-zinc-800 text-stone-700 dark:text-zinc-300 border-stone-300 dark:border-zinc-700'
                            }`}
                          >
                            {section.visible ? (
                              <>
                                <Eye className="w-3.5 h-3.5 shrink-0" />
                                <span>{lang === 'fr' ? 'Visible' : 'ظاهر'}</span>
                              </>
                            ) : (
                              <>
                                <EyeOff className="w-3.5 h-3.5 shrink-0" />
                                <span>{lang === 'fr' ? 'Masqué' : 'مخفي'}</span>
                              </>
                            )}
                          </button>
                        </div>
                      </div>

                      {/* Inline Mobile-Safe Section Editor Drawer */}
                      {isExpanded && (
                        <div className="border-t border-amber-200/80 dark:border-amber-500/25 bg-white dark:bg-[#101217] p-3.5 sm:p-4 space-y-3 min-w-0 max-w-full">
                          <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-stone-100 dark:border-zinc-800 min-w-0">
                            <div className="space-y-1 min-w-0 flex-1">
                              <div className="text-[11px] font-bold text-stone-500 dark:text-zinc-400 leading-snug">
                                {lang === 'fr'
                                  ? 'Modifiez uniquement AR & FR : les 7 autres langues sont synchronisées automatiquement à l’enregistrement.'
                                  : 'عدّل العربية والفرنسية فقط — تتحدّث باقي اللغات (EN, AMZ, ES...) تلقائياً عند الضغط على «حفظ ونشر».'}
                              </div>
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200/80 dark:border-emerald-500/30 text-[10px] font-black text-emerald-800 dark:text-emerald-300">
                                  <Languages className="w-3 h-3 shrink-0" />
                                  <span>
                                    {lang === 'fr'
                                      ? 'Auto-traduit (7 langues)'
                                      : 'مترجم تلقائياً · 7 لغات'}
                                  </span>
                                </span>
                                {translationOutdated && (
                                  <span className="text-[10px] font-bold text-amber-700 dark:text-amber-300">
                                    {lang === 'fr'
                                      ? '• Synchronisation au prochain enregistrement'
                                      : '• سيتم تحديث الترجمة عند الحفظ'}
                                  </span>
                                )}
                              </div>
                            </div>

                            <button
                              type="button"
                              disabled={isRetranslating}
                              onClick={() => handleRetranslateSection(section.key)}
                              className="min-h-[30px] px-2.5 py-1 rounded-lg bg-stone-100 hover:bg-stone-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 border border-stone-200 dark:border-zinc-700 text-[11px] font-black text-slate-800 dark:text-zinc-100 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-60 shrink-0"
                            >
                              <RefreshCw
                                className={`w-3 h-3 text-amber-600 shrink-0 ${
                                  isRetranslating ? 'animate-spin' : ''
                                }`}
                              />
                              <span>
                                {lang === 'fr'
                                  ? 'Re-traduire les autres langues'
                                  : 'إعادة ترجمة باقي اللغات'}
                              </span>
                            </button>
                          </div>

                          {hints.showTitle && (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 min-w-0">
                              <div className="space-y-1 min-w-0">
                                <label className="text-[11px] font-black text-slate-700 dark:text-zinc-300 block">
                                  {lang === 'fr' ? 'Titre (AR)' : 'عنوان القسم (عربي)'}
                                </label>
                                <input
                                  type="text"
                                  dir="rtl"
                                  maxLength={100}
                                  value={section.titleAr || ''}
                                  onChange={(e) =>
                                    updateSectionCopyField(section.key, 'titleAr', e.target.value)
                                  }
                                  placeholder={hints.titleAr}
                                  className="w-full min-w-0 px-3 py-2 rounded-xl bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700 text-xs text-slate-900 dark:text-white"
                                />
                              </div>
                              <div className="space-y-1 min-w-0">
                                <label className="text-[11px] font-black text-slate-700 dark:text-zinc-300 block">
                                  Titre (FR)
                                </label>
                                <input
                                  type="text"
                                  dir="ltr"
                                  maxLength={100}
                                  value={section.titleFr || ''}
                                  onChange={(e) =>
                                    updateSectionCopyField(section.key, 'titleFr', e.target.value)
                                  }
                                  placeholder={hints.titleFr}
                                  className="w-full min-w-0 px-3 py-2 rounded-xl bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700 text-xs text-slate-900 dark:text-white"
                                />
                              </div>
                            </div>
                          )}

                          {hints.showSubtitle && (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 min-w-0">
                              <div className="space-y-1 min-w-0">
                                <label className="text-[11px] font-black text-slate-700 dark:text-zinc-300 block">
                                  {lang === 'fr' ? 'Sous-titre / Note (AR)' : 'الوصف / النص الفرعي (عربي)'}
                                </label>
                                <textarea
                                  rows={2}
                                  dir="rtl"
                                  maxLength={240}
                                  value={
                                    section.key === 'footer_notes'
                                      ? section.subtitleAr ?? draft.footerNoteAr
                                      : section.subtitleAr || ''
                                  }
                                  onChange={(e) =>
                                    updateSectionCopyField(
                                      section.key,
                                      'subtitleAr',
                                      e.target.value
                                    )
                                  }
                                  placeholder={hints.subtitleAr}
                                  className="w-full min-w-0 px-3 py-2 rounded-xl bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700 text-xs text-slate-900 dark:text-white resize-y"
                                />
                              </div>
                              <div className="space-y-1 min-w-0">
                                <label className="text-[11px] font-black text-slate-700 dark:text-zinc-300 block">
                                  Sous-titre / Description (FR)
                                </label>
                                <textarea
                                  rows={2}
                                  dir="ltr"
                                  maxLength={240}
                                  value={
                                    section.key === 'footer_notes'
                                      ? section.subtitleFr ?? draft.footerNoteFr
                                      : section.subtitleFr || ''
                                  }
                                  onChange={(e) =>
                                    updateSectionCopyField(
                                      section.key,
                                      'subtitleFr',
                                      e.target.value
                                    )
                                  }
                                  placeholder={hints.subtitleFr}
                                  className="w-full min-w-0 px-3 py-2 rounded-xl bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700 text-xs text-slate-900 dark:text-white resize-y"
                                />
                              </div>
                            </div>
                          )}

                          {hints.showBadge && (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 min-w-0">
                              <div className="space-y-1 min-w-0">
                                <label className="text-[11px] font-black text-slate-700 dark:text-zinc-300 block">
                                  {section.key === 'floating_bottom_bar'
                                    ? lang === 'fr'
                                      ? 'Libellé court « Suivi » (AR)'
                                      : 'نص زر «تتبع» المختصر (عربي)'
                                    : lang === 'fr'
                                    ? 'Badge / Info courte (AR)'
                                    : 'الشارة / السطر التعريفي (عربي)'}
                                </label>
                                <input
                                  type="text"
                                  dir="rtl"
                                  maxLength={60}
                                  value={section.badgeAr || ''}
                                  onChange={(e) =>
                                    updateSectionCopyField(section.key, 'badgeAr', e.target.value)
                                  }
                                  placeholder={hints.badgeAr}
                                  className="w-full min-w-0 px-3 py-2 rounded-xl bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700 text-xs text-slate-900 dark:text-white"
                                />
                              </div>
                              <div className="space-y-1 min-w-0">
                                <label className="text-[11px] font-black text-slate-700 dark:text-zinc-300 block">
                                  {section.key === 'floating_bottom_bar'
                                    ? 'Libellé court « Suivi » (FR)'
                                    : 'Badge / Info courte (FR)'}
                                </label>
                                <input
                                  type="text"
                                  dir="ltr"
                                  maxLength={60}
                                  value={section.badgeFr || ''}
                                  onChange={(e) =>
                                    updateSectionCopyField(section.key, 'badgeFr', e.target.value)
                                  }
                                  placeholder={hints.badgeFr}
                                  className="w-full min-w-0 px-3 py-2 rounded-xl bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700 text-xs text-slate-900 dark:text-white"
                                />
                              </div>
                            </div>
                          )}

                          {hints.showCtaLabel && (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 min-w-0">
                              <div className="space-y-1 min-w-0">
                                <label className="text-[11px] font-black text-slate-700 dark:text-zinc-300 block">
                                  {lang === 'fr' ? 'Texte du bouton CTA (AR)' : 'نص الزر الرئيسي (عربي)'}
                                </label>
                                <input
                                  type="text"
                                  dir="rtl"
                                  maxLength={60}
                                  value={section.ctaLabelAr || ''}
                                  onChange={(e) =>
                                    updateSectionCopyField(
                                      section.key,
                                      'ctaLabelAr',
                                      e.target.value
                                    )
                                  }
                                  placeholder={hints.ctaLabelAr}
                                  className="w-full min-w-0 px-3 py-2 rounded-xl bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700 text-xs text-slate-900 dark:text-white"
                                />
                              </div>
                              <div className="space-y-1 min-w-0">
                                <label className="text-[11px] font-black text-slate-700 dark:text-zinc-300 block">
                                  Texte du bouton CTA (FR)
                                </label>
                                <input
                                  type="text"
                                  dir="ltr"
                                  maxLength={60}
                                  value={section.ctaLabelFr || ''}
                                  onChange={(e) =>
                                    updateSectionCopyField(
                                      section.key,
                                      'ctaLabelFr',
                                      e.target.value
                                    )
                                  }
                                  placeholder={hints.ctaLabelFr}
                                  className="w-full min-w-0 px-3 py-2 rounded-xl bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700 text-xs text-slate-900 dark:text-white"
                                />
                              </div>
                            </div>
                          )}

                          {hints.showCtaUrl && (
                            <div className="space-y-1 min-w-0">
                              <label className="text-[11px] font-black text-slate-700 dark:text-zinc-300 flex items-center gap-1">
                                <Link2 className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                                <span>
                                  {lang === 'fr'
                                    ? 'Lien personnalisé (optionnel : /... ou https://...)'
                                    : 'رابط مخصّص اختياري (مسار /... أو https://...)'}
                                </span>
                              </label>
                              <input
                                type="text"
                                dir="ltr"
                                maxLength={300}
                                value={section.ctaUrl || ''}
                                onChange={(e) =>
                                  updateSectionCopyField(section.key, 'ctaUrl', e.target.value)
                                }
                                placeholder={hints.ctaUrlPlaceholder}
                                className={`w-full min-w-0 px-3 py-2 rounded-xl bg-stone-50 dark:bg-zinc-900 border text-xs font-mono text-slate-900 dark:text-white ${
                                  urlInvalid
                                    ? 'border-red-400 dark:border-red-500'
                                    : 'border-stone-200 dark:border-zinc-700'
                                }`}
                              />
                              {urlInvalid && (
                                <p className="text-[10px] font-bold text-red-600 dark:text-red-400">
                                  {lang === 'fr'
                                    ? 'URL non autorisée — utilisez /... ou https://...'
                                    : 'رابط غير صالح — استخدم مساراً يبدأ بـ / أو https://'}
                                </p>
                              )}
                            </div>
                          )}

                          {section.key === 'social_strip' && (
                            <div className="p-2.5 rounded-xl bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2">
                              <span className="text-[11px] text-stone-600 dark:text-zinc-300">
                                {lang === 'fr'
                                  ? 'Les liens Instagram, Facebook, TikTok et WhatsApp se règlent dans l’onglet Contact & QR.'
                                  : 'روابط Instagram وFacebook وTikTok وWhatsApp تُعدَّل من تبويب «التواصل وWi-Fi وCIH».'}
                              </span>
                              <button
                                type="button"
                                onClick={() => setSubTab('contact')}
                                className="px-2.5 py-1 rounded-lg bg-white dark:bg-zinc-800 border border-amber-300/80 dark:border-amber-500/40 text-[11px] font-black text-amber-800 dark:text-amber-300 cursor-pointer hover:bg-amber-50 dark:hover:bg-amber-500/10 whitespace-nowrap"
                              >
                                {lang === 'fr' ? 'Ouvrir Contact & QR' : 'فتح روابط التواصل'}
                              </button>
                            </div>
                          )}

                          {/* Optional Collapsed-by-Default Per-Locale Overrides */}
                          <div className="rounded-xl border border-stone-200 dark:border-zinc-800 bg-stone-50/70 dark:bg-zinc-900/50 overflow-hidden min-w-0 max-w-full">
                            <button
                              type="button"
                              aria-expanded={isLocaleAccordionOpen}
                              onClick={() =>
                                setLocaleOverrideOpenBySection((prev) => ({
                                  ...prev,
                                  [section.key]: !prev[section.key],
                                }))
                              }
                              className="w-full px-3 py-2 flex items-center justify-between gap-2 text-start cursor-pointer hover:bg-stone-100/80 dark:hover:bg-zinc-800/60 transition-colors min-w-0"
                            >
                              <span className="inline-flex items-center gap-1.5 text-[11px] font-black text-slate-700 dark:text-zinc-200 min-w-0 truncate">
                                <Languages className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                                <span className="truncate">
                                  {lang === 'fr'
                                    ? 'Ajuster une langue manuellement (optionnel)'
                                    : 'تخصيص يدوي لباقي اللغات (EN, AMZ, ES... اختياري)'}
                                </span>
                              </span>
                              {isLocaleAccordionOpen ? (
                                <ChevronUp className="w-3.5 h-3.5 text-stone-500 shrink-0" />
                              ) : (
                                <ChevronDown className="w-3.5 h-3.5 text-stone-500 shrink-0" />
                              )}
                            </button>

                            {isLocaleAccordionOpen && (
                              <div className="p-3 border-t border-stone-200 dark:border-zinc-800 bg-white dark:bg-[#101217] space-y-2.5 min-w-0 max-w-full">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  {SECONDARY_SECTION_LANGUAGES.map((localeCode) => {
                                    const metaLoc = SECONDARY_LOCALE_META[localeCode];
                                    const isActiveLoc = activeOverrideLocale === localeCode;
                                    const isManual = Boolean(section.manualLocales?.includes(localeCode));
                                    return (
                                      <button
                                        key={localeCode}
                                        type="button"
                                        onClick={() =>
                                          setActiveOverrideLocaleBySection((prev) => ({
                                            ...prev,
                                            [section.key]: localeCode,
                                          }))
                                        }
                                        className={`px-2 py-1 rounded-lg text-[10px] font-black border cursor-pointer inline-flex items-center gap-1 whitespace-nowrap ${
                                          isActiveLoc
                                            ? 'bg-amber-600 text-white border-amber-600'
                                            : 'bg-stone-50 dark:bg-zinc-900 text-slate-700 dark:text-zinc-300 border-stone-200 dark:border-zinc-700'
                                        }`}
                                      >
                                        <span>{metaLoc.code}</span>
                                        <span className="opacity-80 font-semibold">
                                          {metaLoc.nativeLabel}
                                        </span>
                                        {isManual && (
                                          <span
                                            className={`w-1.5 h-1.5 rounded-full ${
                                              isActiveLoc ? 'bg-white' : 'bg-amber-500'
                                            }`}
                                          />
                                        )}
                                      </button>
                                    );
                                  })}
                                </div>

                                <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-stone-500 dark:text-zinc-400">
                                  <span>
                                    {SECONDARY_LOCALE_META[activeOverrideLocale].code} ·{' '}
                                    {lang === 'fr'
                                      ? SECONDARY_LOCALE_META[activeOverrideLocale].frLabel
                                      : SECONDARY_LOCALE_META[activeOverrideLocale].arLabel}
                                  </span>
                                  {section.manualLocales?.includes(activeOverrideLocale) && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        restoreLocaleAutoTranslation(
                                          section.key,
                                          activeOverrideLocale
                                        )
                                      }
                                      className="px-2 py-0.5 rounded bg-stone-100 hover:bg-stone-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-[10px] font-bold text-amber-700 dark:text-amber-300 cursor-pointer"
                                    >
                                      {lang === 'fr'
                                        ? 'Revenir à la traduction auto'
                                        : 'استعادة الترجمة التلقائية'}
                                    </button>
                                  )}
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 min-w-0">
                                  {hints.showTitle && (
                                    <div className="space-y-1 min-w-0">
                                      <label className="text-[10px] font-bold text-slate-600 dark:text-zinc-400 block">
                                        {lang === 'fr' ? 'Titre' : 'العنوان'} (
                                        {SECONDARY_LOCALE_META[activeOverrideLocale].code})
                                      </label>
                                      <input
                                        type="text"
                                        dir="ltr"
                                        maxLength={100}
                                        value={
                                          section.translations?.[activeOverrideLocale]?.title || ''
                                        }
                                        onChange={(e) =>
                                          updateSectionManualTranslation(
                                            section.key,
                                            activeOverrideLocale,
                                            'title',
                                            e.target.value
                                          )
                                        }
                                        placeholder={lang === 'fr' ? 'Traduction auto...' : 'ترجمة تلقائية...'}
                                        className="w-full min-w-0 px-2.5 py-1.5 rounded-lg bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700 text-[11px] text-slate-900 dark:text-white"
                                      />
                                    </div>
                                  )}

                                  {hints.showBadge && (
                                    <div className="space-y-1 min-w-0">
                                      <label className="text-[10px] font-bold text-slate-600 dark:text-zinc-400 block">
                                        {lang === 'fr' ? 'Badge' : 'الشارة'} (
                                        {SECONDARY_LOCALE_META[activeOverrideLocale].code})
                                      </label>
                                      <input
                                        type="text"
                                        dir="ltr"
                                        maxLength={60}
                                        value={
                                          section.translations?.[activeOverrideLocale]?.badge || ''
                                        }
                                        onChange={(e) =>
                                          updateSectionManualTranslation(
                                            section.key,
                                            activeOverrideLocale,
                                            'badge',
                                            e.target.value
                                          )
                                        }
                                        placeholder={lang === 'fr' ? 'Traduction auto...' : 'ترجمة تلقائية...'}
                                        className="w-full min-w-0 px-2.5 py-1.5 rounded-lg bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700 text-[11px] text-slate-900 dark:text-white"
                                      />
                                    </div>
                                  )}

                                  {hints.showCtaLabel && (
                                    <div className="space-y-1 min-w-0">
                                      <label className="text-[10px] font-bold text-slate-600 dark:text-zinc-400 block">
                                        {lang === 'fr' ? 'Bouton CTA' : 'نص الزر'} (
                                        {SECONDARY_LOCALE_META[activeOverrideLocale].code})
                                      </label>
                                      <input
                                        type="text"
                                        dir="ltr"
                                        maxLength={60}
                                        value={
                                          section.translations?.[activeOverrideLocale]?.ctaLabel || ''
                                        }
                                        onChange={(e) =>
                                          updateSectionManualTranslation(
                                            section.key,
                                            activeOverrideLocale,
                                            'ctaLabel',
                                            e.target.value
                                          )
                                        }
                                        placeholder={lang === 'fr' ? 'Traduction auto...' : 'ترجمة تلقائية...'}
                                        className="w-full min-w-0 px-2.5 py-1.5 rounded-lg bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700 text-[11px] text-slate-900 dark:text-white"
                                      />
                                    </div>
                                  )}

                                  {hints.showSubtitle && (
                                    <div className="space-y-1 min-w-0 sm:col-span-2">
                                      <label className="text-[10px] font-bold text-slate-600 dark:text-zinc-400 block">
                                        {lang === 'fr' ? 'Description' : 'الوصف'} (
                                        {SECONDARY_LOCALE_META[activeOverrideLocale].code})
                                      </label>
                                      <input
                                        type="text"
                                        dir="ltr"
                                        maxLength={240}
                                        value={
                                          section.translations?.[activeOverrideLocale]?.subtitle || ''
                                        }
                                        onChange={(e) =>
                                          updateSectionManualTranslation(
                                            section.key,
                                            activeOverrideLocale,
                                            'subtitle',
                                            e.target.value
                                          )
                                        }
                                        placeholder={lang === 'fr' ? 'Traduction auto...' : 'ترجمة تلقائية...'}
                                        className="w-full min-w-0 px-2.5 py-1.5 rounded-lg bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700 text-[11px] text-slate-900 dark:text-white"
                                      />
                                    </div>
                                  )}
                                </div>
                              </div>
                            )}
                          </div>

                          {/* Section Footer Actions */}
                          <div className="pt-2.5 border-t border-stone-100 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => resetSectionCopyOverrides(section.key)}
                              className="min-h-[32px] px-2.5 py-1 rounded-lg bg-stone-100 hover:bg-stone-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 border border-stone-200 dark:border-zinc-700 text-[11px] font-bold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                            >
                              <RotateCcw className="w-3 h-3 shrink-0" />
                              <span>
                                {lang === 'fr'
                                  ? 'Réinitialiser cette section'
                                  : 'استعادة افتراضي القسم'}
                              </span>
                            </button>

                            <button
                              type="button"
                              onClick={() => setExpandedSectionKey(null)}
                              className="min-h-[32px] px-3 py-1 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-[11px] font-black cursor-pointer whitespace-nowrap"
                            >
                              {lang === 'fr' ? 'Terminer l’édition' : 'إغلاق المحرر'}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {subTab === 'contact' && (
            <div className="space-y-4 min-w-0 max-w-full">
              {/* Contact & Social Links */}
              <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#13151B] border border-stone-200 dark:border-zinc-800 shadow-xs space-y-3.5 min-w-0 max-w-full">
                <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2 border-b border-stone-100 dark:border-zinc-800 pb-2.5">
                  <Phone className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>{lang === 'fr' ? 'Téléphone, WhatsApp & Réseaux Sociaux' : 'الهاتف، واتساب ومواقع التواصل'}</span>
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1 min-w-0">
                    <label className="text-[11px] font-black text-slate-700 dark:text-zinc-300 block">
                      {lang === 'fr' ? 'Téléphone affiché (LTR)' : 'رقم الهاتف للعرض (LTR)'}
                    </label>
                    <input
                      type="text"
                      dir="ltr"
                      value={draft.phoneDisplay}
                      onChange={(e) => updateField('phoneDisplay', e.target.value)}
                      placeholder="+212 6 35 39 25 03"
                      className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700 text-xs font-mono text-slate-900 dark:text-white"
                    />
                  </div>
                  <div className="space-y-1 min-w-0">
                    <label className="text-[11px] font-black text-slate-700 dark:text-zinc-300 block">
                      {lang === 'fr' ? 'WhatsApp (chiffres LTR)' : 'رقم واتساب الدولي (أرقام فقط)'}
                    </label>
                    <input
                      type="text"
                      dir="ltr"
                      value={draft.whatsappDigits}
                      onChange={(e) =>
                        updateField('whatsappDigits', e.target.value.replace(/\D/g, ''))
                      }
                      placeholder="212635392503"
                      className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700 text-xs font-mono text-slate-900 dark:text-white"
                    />
                  </div>
                </div>

                {/* Dynamic Social Media & Contact Links CRUD Manager */}
                <div className="pt-3 border-t border-stone-100 dark:border-zinc-800 space-y-3 min-w-0">
                  <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
                    <div className="min-w-0">
                      <h4 className="text-xs font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                        <Link2 className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                        <span>
                          {lang === 'fr'
                            ? `Réseaux sociaux & liens (${draft.socialLinks.length}/24 • ${draft.socialLinks.filter((s) => s.enabled).length} actifs)`
                            : `إدارة روابط التواصل الاجتماعي (${draft.socialLinks.length}/24 • ${draft.socialLinks.filter((s) => s.enabled).length} ظاهر)`}
                        </span>
                      </h4>
                      <p className="text-[10px] text-stone-500 dark:text-zinc-400">
                        {lang === 'fr'
                          ? 'Toutes les plateformes sont prêtes : activez/masquez via l’œil et choisissez le QR.'
                          : 'جميع المنصات جاهزة — فعّل أو أخفِ بأيقونة العين واختر ظهورها في QR وقائمة الأسعار A4.'}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={fillAllSocialPresets}
                        className="min-h-[32px] px-2.5 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-800 dark:text-amber-300 text-[10.5px] font-black inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                        title={
                          lang === 'fr'
                            ? 'Pré-remplir les 16 plateformes avec SalonBoumlik'
                            : 'تعبئة جميع المنصات الـ 16 بروابط SalonBoumlik الافتراضية'
                        }
                      >
                        <Sparkles className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          {lang === 'fr'
                            ? 'Tout remplir (SalonBoumlik)'
                            : 'تعبئة الكل (SalonBoumlik)'}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={toggleAllSocialVisibility}
                        className={`min-h-[32px] px-2.5 py-1 rounded-lg border text-[10.5px] font-black inline-flex items-center gap-1 cursor-pointer whitespace-nowrap transition-colors ${
                          allSocialsShown
                            ? 'bg-stone-100 dark:bg-zinc-800 border-stone-300 dark:border-zinc-700 text-slate-700 dark:text-zinc-200 hover:bg-stone-200 dark:hover:bg-zinc-700'
                            : 'bg-emerald-500/15 hover:bg-emerald-500/25 border-emerald-500/40 text-emerald-800 dark:text-emerald-300'
                        }`}
                        title={
                          lang === 'fr'
                            ? 'Afficher / Masquer toutes les plateformes'
                            : 'تبديل إظهار الكل / إخفاء الكل'
                        }
                      >
                        {allSocialsShown ? (
                          <EyeOff className="w-3.5 h-3.5 shrink-0" />
                        ) : (
                          <Eye className="w-3.5 h-3.5 shrink-0" />
                        )}
                        <span>
                          {allSocialsShown
                            ? lang === 'fr'
                              ? 'Tout masquer'
                              : 'إخفاء الكل'
                            : lang === 'fr'
                            ? 'Tout afficher'
                            : 'إظهار الكل'}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => addSocialEntry('custom')}
                        className="min-h-[32px] px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-[11px] font-black inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                      >
                        <Plus className="w-3.5 h-3.5 shrink-0" />
                        <span>{lang === 'fr' ? 'Ajouter' : 'إضافة رابط'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={resetSocialDefaults}
                        className="min-h-[32px] px-2 py-1 rounded-lg border border-stone-300 dark:border-zinc-700 text-stone-700 dark:text-zinc-300 hover:bg-stone-100 dark:hover:bg-zinc-800 text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                        title={lang === 'fr' ? 'Restaurer les liens par défaut' : 'استعادة الافتراضي'}
                      >
                        <RotateCcw className="w-3 h-3 shrink-0" />
                        <span>{lang === 'fr' ? 'Défaut' : 'استعادة الافتراضي'}</span>
                      </button>
                    </div>
                  </div>

                  {/* Quick Add / Jump Presets */}
                  <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                    {(['youtube', 'snapchat', 'x', 'telegram', 'tiktok', 'threads', 'linkedin', 'website'] as const).map(
                      (pk) => {
                        const preset = SOCIAL_PLATFORM_PRESETS.find((p) => p.platform === pk);
                        if (!preset) return null;
                        const existsInList = draft.socialLinks.some((s) => s.platform === pk);
                        return (
                          <button
                            key={pk}
                            type="button"
                            onClick={() => addSocialEntry(pk)}
                            className={`px-2 py-1 rounded-lg border text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors ${
                              existsInList
                                ? 'bg-amber-50/70 dark:bg-amber-500/10 border-amber-300/60 dark:border-amber-500/30 text-amber-900 dark:text-amber-200 hover:border-amber-500'
                                : 'bg-stone-50 dark:bg-zinc-900 border-stone-200 dark:border-zinc-800 hover:border-amber-500/60 text-slate-700 dark:text-zinc-300'
                            }`}
                          >
                            {existsInList ? (
                              <Check className="w-2.5 h-2.5 text-emerald-600 shrink-0" />
                            ) : (
                              <Plus className="w-2.5 h-2.5 text-amber-600 shrink-0" />
                            )}
                            {resolveSocialIcon(preset.platform, '', '', { className: 'w-3 h-3 shrink-0' })}
                            <span>{preset.label}</span>
                          </button>
                        );
                      }
                    )}
                  </div>

                  {/* Social Links List */}
                  <div className="space-y-2 min-w-0">
                    {draft.socialLinks.map((entry, idx) => {
                      const isExpanded = expandedSocialId === entry.id;
                      const iconHasBase64 = /^data:/i.test((entry.iconUrl || '').trim());
                      const urlInvalid = Boolean(entry.url.trim()) && !isSafeSocialHref(entry.url);
                      const presetMeta = SOCIAL_PLATFORM_PRESETS.find(
                        (p) => p.platform === entry.platform
                      );
                      return (
                        <div
                          key={entry.id}
                          className={`rounded-xl border transition-colors min-w-0 overflow-hidden ${
                            entry.enabled
                              ? 'bg-stone-50/70 dark:bg-zinc-900/70 border-stone-200 dark:border-zinc-800'
                              : 'bg-stone-100/60 dark:bg-zinc-950/60 border-dashed border-stone-300 dark:border-zinc-800 opacity-75'
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 min-w-0">
                            <button
                              type="button"
                              onClick={() => setExpandedSocialId(isExpanded ? null : entry.id)}
                              className="flex items-center gap-2.5 min-w-0 flex-1 text-start cursor-pointer"
                            >
                              <div className="w-8 h-8 rounded-lg bg-white dark:bg-zinc-800 border border-stone-200 dark:border-zinc-700 text-slate-800 dark:text-zinc-100 flex items-center justify-center shrink-0">
                                {resolveSocialIcon(entry.platform, entry.url, entry.iconUrl, {
                                  className: 'w-4 h-4',
                                  label: entry.label,
                                })}
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                                  <span className="text-xs font-black text-slate-900 dark:text-white truncate">
                                    {entry.label || presetMeta?.label || entry.platform}
                                  </span>
                                  {entry.includeQr && entry.enabled && Boolean(entry.url.trim()) && (
                                    <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-800 dark:text-amber-300 text-[9px] font-black inline-flex items-center gap-0.5 shrink-0">
                                      <QrCode className="w-2.5 h-2.5" />
                                      QR
                                    </span>
                                  )}
                                  {!entry.enabled && (
                                    <span className="px-1.5 py-0.5 rounded bg-stone-200 dark:bg-zinc-800 text-stone-600 dark:text-zinc-400 text-[9px] font-bold shrink-0">
                                      {lang === 'fr' ? 'Masqué' : 'مخفي'}
                                    </span>
                                  )}
                                </div>
                                <div
                                  dir="ltr"
                                  className="text-[10px] font-mono text-stone-500 dark:text-zinc-400 truncate"
                                >
                                  {entry.handle || entry.url || '—'}
                                </div>
                              </div>
                            </button>

                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => updateSocialEntry(entry.id, 'enabled', !entry.enabled)}
                                className={`w-7 h-7 rounded-lg border flex items-center justify-center cursor-pointer transition-colors ${
                                  entry.enabled
                                    ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-700 dark:text-emerald-300'
                                    : 'bg-stone-200/70 dark:bg-zinc-800 border-stone-300 dark:border-zinc-700 text-stone-500 dark:text-zinc-400'
                                }`}
                                title={entry.enabled ? (lang === 'fr' ? 'Masquer' : 'إخفاء') : (lang === 'fr' ? 'Afficher' : 'إظهار')}
                              >
                                {entry.enabled ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                              </button>
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={() => moveSocialEntry(idx, -1)}
                                className="w-7 h-7 rounded-lg border border-stone-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-slate-700 dark:text-zinc-200 disabled:opacity-35 flex items-center justify-center cursor-pointer"
                                title={lang === 'fr' ? 'Monter' : 'تحريك لأعلى'}
                              >
                                <ArrowUp className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={idx === draft.socialLinks.length - 1}
                                onClick={() => moveSocialEntry(idx, 1)}
                                className="w-7 h-7 rounded-lg border border-stone-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-slate-700 dark:text-zinc-200 disabled:opacity-35 flex items-center justify-center cursor-pointer"
                                title={lang === 'fr' ? 'Descendre' : 'تحريك لأسفل'}
                              >
                                <ArrowDown className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setExpandedSocialId(isExpanded ? null : entry.id)}
                                className="w-7 h-7 rounded-lg border border-amber-500/35 bg-amber-500/10 text-amber-800 dark:text-amber-300 flex items-center justify-center cursor-pointer"
                                title={lang === 'fr' ? 'Modifier' : 'تعديل'}
                              >
                                {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <Pencil className="w-3 h-3" />}
                              </button>
                              <button
                                type="button"
                                onClick={() => removeSocialEntry(entry.id)}
                                className="w-7 h-7 rounded-lg border border-red-500/30 bg-red-500/10 text-red-600 dark:text-red-400 flex items-center justify-center cursor-pointer"
                                title={lang === 'fr' ? 'Supprimer' : 'حذف'}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          {isExpanded && (
                            <div className="px-3 pb-3 pt-2.5 border-t border-stone-200 dark:border-zinc-800 space-y-2.5 bg-white dark:bg-[#101218] min-w-0">
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                <div className="space-y-1 min-w-0">
                                  <label className="text-[10px] font-black text-slate-700 dark:text-zinc-300 block">
                                    {lang === 'fr' ? 'Plateforme (icône auto)' : 'المنصة (أيقونة تلقائية)'}
                                  </label>
                                  <select
                                    value={entry.platform}
                                    onChange={(e) => updateSocialEntry(entry.id, 'platform', e.target.value)}
                                    className="w-full px-2.5 py-1.5 rounded-lg bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700 text-xs font-bold text-slate-900 dark:text-white"
                                  >
                                    {SOCIAL_PLATFORM_PRESETS.map((p) => (
                                      <option key={p.platform} value={p.platform} className="bg-white dark:bg-zinc-950">
                                        {lang === 'fr' ? p.label : `${p.labelAr} (${p.label})`}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                                <div className="space-y-1 min-w-0">
                                  <label className="text-[10px] font-black text-slate-700 dark:text-zinc-300 block">
                                    {lang === 'fr' ? 'Nom affiché (Label)' : 'الاسم الظاهر'}
                                  </label>
                                  <input
                                    type="text"
                                    value={entry.label}
                                    onChange={(e) => updateSocialEntry(entry.id, 'label', e.target.value)}
                                    placeholder={presetMeta?.label || 'Instagram'}
                                    maxLength={48}
                                    className="w-full px-2.5 py-1.5 rounded-lg bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700 text-xs font-bold text-slate-900 dark:text-white"
                                  />
                                </div>
                              </div>

                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                <div className="space-y-1 min-w-0">
                                  <label className="text-[10px] font-black text-slate-700 dark:text-zinc-300 block">
                                    Handle / {lang === 'fr' ? 'Identifiant' : 'المعرّف'}
                                  </label>
                                  <input
                                    type="text"
                                    dir="ltr"
                                    value={entry.handle}
                                    onChange={(e) => updateSocialEntry(entry.id, 'handle', e.target.value)}
                                    placeholder={presetMeta?.handlePlaceholder || '@SalonBoumlik'}
                                    maxLength={80}
                                    className="w-full px-2.5 py-1.5 rounded-lg bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700 text-xs font-mono text-slate-900 dark:text-white"
                                  />
                                </div>
                                <div className="space-y-1 min-w-0">
                                  <label className="text-[10px] font-black text-slate-700 dark:text-zinc-300 block">
                                    URL / {lang === 'fr' ? 'Lien' : 'الرابط الكامل'}
                                  </label>
                                  <input
                                    type="text"
                                    dir="ltr"
                                    value={entry.url}
                                    onChange={(e) => updateSocialEntry(entry.id, 'url', e.target.value)}
                                    placeholder={presetMeta?.urlPlaceholder || 'https://...'}
                                    maxLength={500}
                                    className={`w-full px-2.5 py-1.5 rounded-lg bg-stone-50 dark:bg-zinc-900 border text-xs font-mono text-slate-900 dark:text-white ${
                                      urlInvalid
                                        ? 'border-red-500'
                                        : 'border-stone-200 dark:border-zinc-700'
                                    }`}
                                  />
                                  {urlInvalid && (
                                    <p className="text-[10px] text-red-500 font-bold">
                                      {lang === 'fr'
                                        ? 'Utilisez https://, http://, tel: ou mailto:'
                                        : 'استخدم رابط https:// أو http:// أو tel: أو mailto:'}
                                    </p>
                                  )}
                                </div>
                              </div>

                              <div className="space-y-1 min-w-0">
                                <label className="text-[10px] font-black text-slate-700 dark:text-zinc-300 block">
                                  {lang === 'fr'
                                    ? 'URL d’icône personnalisée (optionnel, https:// ou /...)'
                                    : 'رابط أيقونة مخصصة (اختياري — https:// أو /... بدون base64)'}
                                </label>
                                <input
                                  type="text"
                                  dir="ltr"
                                  value={entry.iconUrl || ''}
                                  onChange={(e) => updateSocialEntry(entry.id, 'iconUrl', e.target.value)}
                                  placeholder="https://... أو /icons/custom.png"
                                  maxLength={500}
                                  className={`w-full px-2.5 py-1.5 rounded-lg bg-stone-50 dark:bg-zinc-900 border text-xs font-mono text-slate-900 dark:text-white ${
                                    iconHasBase64
                                      ? 'border-red-500'
                                      : 'border-stone-200 dark:border-zinc-700'
                                  }`}
                                />
                                {iconHasBase64 && (
                                  <p className="text-[10px] text-red-500 font-bold">
                                    {lang === 'fr'
                                      ? 'Images base64 interdites (quota Firestore).'
                                      : 'ممنوع حفظ صور base64 — أدخل رابطاً مباشراً فقط.'}
                                  </p>
                                )}
                              </div>

                              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                                <label className="inline-flex items-center gap-2 text-[11px] font-bold text-slate-800 dark:text-zinc-200 cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={entry.includeQr !== false}
                                    onChange={(e) => updateSocialEntry(entry.id, 'includeQr', e.target.checked)}
                                    className="rounded border-stone-300 text-amber-600 focus:ring-amber-500"
                                  />
                                  <span>
                                    {lang === 'fr'
                                      ? 'Générer un QR code pour ce lien'
                                      : 'توليد رمز QR مباشر لهذا الرابط'}
                                  </span>
                                </label>
                                <button
                                  type="button"
                                  onClick={() => setExpandedSocialId(null)}
                                  className="min-h-[30px] px-3 py-1 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-[10px] font-black cursor-pointer"
                                >
                                  {lang === 'fr' ? 'Fermer' : 'إغلاق'}
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                    {draft.socialLinks.length === 0 && (
                      <div className="p-4 rounded-xl border border-dashed border-stone-300 dark:border-zinc-700 text-center text-xs text-stone-500 dark:text-zinc-400">
                        {lang === 'fr'
                          ? 'Aucun lien configuré — ajoutez un réseau ci-dessus.'
                          : 'لا توجد روابط تواصل حالياً — اضغط «إضافة رابط» أو اختر منصة أعلاه.'}
                      </div>
                    )}
                  </div>
                </div>

                {/* Maps & Reviews */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-stone-100 dark:border-zinc-800">
                  <div className="space-y-1 min-w-0">
                    <label className="text-[11px] font-black text-slate-700 dark:text-zinc-300 flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                      <span>Google Maps URL</span>
                    </label>
                    <input
                      type="url"
                      dir="ltr"
                      value={draft.mapsUrl}
                      onChange={(e) => updateField('mapsUrl', e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700 text-xs font-mono text-slate-900 dark:text-white"
                    />
                  </div>
                  <div className="space-y-1 min-w-0">
                    <label className="text-[11px] font-black text-slate-700 dark:text-zinc-300 block">
                      Google Review URL
                    </label>
                    <input
                      type="url"
                      dir="ltr"
                      value={draft.googleReviewUrl}
                      onChange={(e) => updateField('googleReviewUrl', e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700 text-xs font-mono text-slate-900 dark:text-white"
                    />
                  </div>
                </div>

                {/* Live QR Previews for Booking, Maps, Review & Every Enabled Social Link with includeQr */}
                <div className="pt-3 border-t border-stone-100 dark:border-zinc-800 space-y-2.5 min-w-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-black text-slate-800 dark:text-zinc-200">
                      {lang === 'fr'
                        ? 'Aperçu QR en direct (Correction H • icône ≤ 20%)'
                        : 'معاينة رموز QR المباشرة (دقة H • أيقونة ≤ 20%)'}
                    </span>
                    <span className="text-[10px] font-bold text-stone-500 dark:text-zinc-400">
                      {lang === 'fr'
                        ? 'Testez avec votre téléphone avant impression'
                        : 'اختبرها بكاميرا الهاتف قبل الطباعة'}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5 min-w-0">
                    {(
                      [
                        {
                          key: 'booking',
                          kind: 'booking' as const,
                          label: lang === 'fr' ? 'Réservation' : 'حجز المواعيد',
                          payload: resolveGeneralBookingQrUrl(),
                          customLabel: undefined as string | undefined,
                        },
                        {
                          key: 'maps',
                          kind: 'maps' as const,
                          label: 'Google Maps',
                          payload: normalizeSafeHttpUrl(draft.mapsUrl),
                          customLabel: undefined as string | undefined,
                        },
                        {
                          key: 'review',
                          kind: 'review' as const,
                          label: lang === 'fr' ? 'Avis Google' : 'تقييم Google',
                          payload: normalizeSafeHttpUrl(draft.googleReviewUrl),
                          customLabel: undefined as string | undefined,
                        },
                        ...draft.socialLinks
                          .filter(
                            (s) =>
                              s.enabled &&
                              s.includeQr !== false &&
                              isSafeSocialHref(s.url) &&
                              Boolean(s.url.trim())
                          )
                          .map((s) => ({
                            key: `social_${s.id}`,
                            kind: getSocialQrKind(s.platform, s.url),
                            label: s.label || s.platform,
                            payload: s.url.trim(),
                            customLabel: getSocialMonogram(s.label, s.platform, s.url),
                          })),
                      ]
                    )
                      .filter((item) => Boolean(item.payload))
                      .map((item) => (
                        <div
                          key={item.key}
                          className="p-2 rounded-xl bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 flex flex-col items-center gap-1.5 min-w-0"
                        >
                          <div className="w-20 h-20 sm:w-22 sm:h-22 rounded-lg bg-white p-1 border border-stone-200 flex items-center justify-center shrink-0">
                            <LiveBrandedQr
                              payload={item.payload}
                              kind={item.kind}
                              customLabel={item.customLabel}
                              alt={`${item.label} QR`}
                              pixelSize={320}
                            />
                          </div>
                          <span className="text-[10px] font-black text-slate-800 dark:text-zinc-200 text-center truncate w-full">
                            {item.label}
                          </span>
                        </div>
                      ))}
                  </div>
                </div>
              </div>

              {/* Wi-Fi Settings */}
              <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#13151B] border border-stone-200 dark:border-zinc-800 shadow-xs space-y-3 min-w-0 max-w-full">
                <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2 border-b border-stone-100 dark:border-zinc-800 pb-2.5">
                  <Wifi className="w-4 h-4 text-blue-600 shrink-0" />
                  <span>{lang === 'fr' ? 'Wi-Fi du Salon' : 'إعدادات Wi-Fi الصالون'}</span>
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="space-y-1 min-w-0">
                    <label className="text-[11px] font-black text-slate-700 dark:text-zinc-300 block">
                      SSID
                    </label>
                    <input
                      type="text"
                      dir="ltr"
                      value={draft.wifiSsid}
                      onChange={(e) => updateField('wifiSsid', e.target.value)}
                      placeholder="@SalonBoumlik"
                      className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700 text-xs font-mono text-slate-900 dark:text-white"
                    />
                  </div>
                  <div className="space-y-1 min-w-0">
                    <label className="text-[11px] font-black text-slate-700 dark:text-zinc-300 block">
                      {lang === 'fr' ? 'Mot de passe' : 'كلمة المرور'}
                    </label>
                    <input
                      type="text"
                      dir="ltr"
                      value={draft.wifiPassword}
                      onChange={(e) => updateField('wifiPassword', e.target.value)}
                      placeholder="@SalonBoumlik"
                      className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700 text-xs font-mono text-slate-900 dark:text-white"
                    />
                  </div>
                  <div className="space-y-1 min-w-0">
                    <label className="text-[11px] font-black text-slate-700 dark:text-zinc-300 block">
                      {lang === 'fr' ? 'Sécurité' : 'نوع الحماية'}
                    </label>
                    <select
                      dir="ltr"
                      value={draft.wifiSecurity}
                      onChange={(e) =>
                        updateField('wifiSecurity', e.target.value as WifiSecurityMode)
                      }
                      className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700 text-xs font-mono text-slate-900 dark:text-white"
                    >
                      <option value="WPA">WPA / WPA2</option>
                      <option value="WEP">WEP</option>
                      <option value="nopass">Open (No Password)</option>
                    </select>
                  </div>
                </div>

                {/* Live Wi-Fi QR Preview */}
                {draft.wifiSsid.trim() && (
                  <div className="p-3 rounded-xl bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 flex flex-col sm:flex-row items-center gap-3 min-w-0">
                    <div className="w-24 h-24 rounded-xl bg-white p-1.5 border border-blue-400/60 flex items-center justify-center shrink-0 shadow-xs">
                      <LiveBrandedQr
                        payload={resolveLiveWifiQrPayload({
                          ssid: draft.wifiSsid,
                          password: draft.wifiPassword,
                          security: draft.wifiSecurity,
                        })}
                        kind="wifi"
                        alt="Live Wi-Fi QR Preview"
                        pixelSize={360}
                      />
                    </div>
                    <div className="space-y-1 text-center sm:text-start min-w-0 flex-1">
                      <div className="text-[11px] font-black text-slate-900 dark:text-white">
                        {lang === 'fr'
                          ? 'QR Wi-Fi généré en direct (Correction H)'
                          : 'معاينة QR Wi-Fi المباشرة (يتحدّث تلقائياً)'}
                      </div>
                      <p className="text-[10px] text-stone-500 dark:text-zinc-400 leading-relaxed">
                        {lang === 'fr'
                          ? 'Encodage standard avec échappement automatique des caractères spéciaux (; : , \\). Scannez pour vérifier.'
                          : 'ترميز قياسي مع معالجة تلقائية للرموز الخاصة (; : , \\). امسح الرمز بهاتفك للتأكد قبل الحفظ والطباعة.'}
                      </p>
                      <div
                        dir="ltr"
                        className="text-[10px] font-mono text-blue-700 dark:text-blue-300 bg-white dark:bg-zinc-950 border border-stone-200 dark:border-zinc-700 rounded-lg px-2 py-1 break-all text-start"
                      >
                        {resolveLiveWifiQrPayload({
                          ssid: draft.wifiSsid,
                          password: draft.wifiPassword,
                          security: draft.wifiSecurity,
                        })}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Multi-Bank QR Payment Manager */}
              <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#13151B] border border-stone-200 dark:border-zinc-800 shadow-xs space-y-3.5 min-w-0 max-w-full">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 dark:border-zinc-800 pb-2.5">
                  <div className="min-w-0">
                    <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                      <Landmark className="w-4 h-4 text-amber-600 shrink-0" />
                      <span>
                        {lang === 'fr'
                          ? 'Banques & QR de paiement (Multi-Banques)'
                          : 'الحسابات البنكية ورموز QR (متعدد البنوك)'}
                      </span>
                    </h3>
                    <p className="text-[11px] text-stone-500 dark:text-zinc-400 mt-0.5 leading-snug">
                      {lang === 'fr'
                        ? 'Ajoutez, activez ou réordonnez vos banques. Utilisez uniquement des URLs https:// ou /... (sans base64).'
                        : 'أضف أو فعّل أو رتّب البنوك المتاحة للحجز وCaisse وطباعة A4 (روابط https:// أو /... فقط بدون base64).'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => addBankEntry()}
                    className="min-h-[34px] px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-[11px] font-black inline-flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5 shrink-0" />
                    <span>{lang === 'fr' ? 'Ajouter une banque' : 'إضافة بنك'}</span>
                  </button>
                </div>

                {/* Quick Moroccan Bank Presets */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[10px] font-bold text-stone-500 dark:text-zinc-400">
                    {lang === 'fr' ? 'Ajout rapide :' : 'إضافة سريعة:'}
                  </span>
                  {BANK_QUICK_PRESETS.map((preset) => (
                    <button
                      key={preset.idPrefix}
                      type="button"
                      onClick={() => addBankEntry(preset)}
                      className="px-2 py-1 rounded-lg bg-stone-50 hover:bg-amber-50 dark:bg-zinc-900 dark:hover:bg-amber-500/10 border border-stone-200 dark:border-zinc-700 hover:border-amber-400 text-[10px] font-bold text-slate-700 dark:text-zinc-200 cursor-pointer whitespace-nowrap"
                    >
                      + {preset.shortLabel}
                    </button>
                  ))}
                </div>

                {/* Bank Cards List */}
                <div className="space-y-2.5 min-w-0">
                  {draft.banks.map((bank, idx) => {
                    const isExpanded = expandedBankId === bank.id;
                    const isPrintDefault = draft.printMenuBankId === bank.id;
                    const isBase64Qr = /^data:/i.test((bank.qrImageUrl || '').trim());

                    return (
                      <div
                        key={bank.id}
                        className={`rounded-xl border transition-colors min-w-0 max-w-full overflow-hidden ${
                          isExpanded
                            ? 'bg-amber-50/35 dark:bg-amber-500/5 border-amber-400/70 dark:border-amber-500/50'
                            : bank.enabled
                            ? 'bg-stone-50 dark:bg-zinc-900/70 border-stone-200 dark:border-zinc-700'
                            : 'bg-stone-100/60 dark:bg-zinc-950/60 border-dashed border-stone-300 dark:border-zinc-800 opacity-75'
                        }`}
                      >
                        <div className="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 min-w-0">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedBankId((prev) => (prev === bank.id ? null : bank.id))
                            }
                            className="flex items-center gap-2.5 min-w-0 flex-1 text-start cursor-pointer"
                          >
                            <span className="w-8 h-8 rounded-lg bg-white dark:bg-zinc-800 border border-amber-400/50 text-[10px] font-mono font-black flex items-center justify-center shrink-0 text-amber-700 dark:text-amber-300">
                              {(bank.shortLabel || bank.name.slice(0, 3)).slice(0, 4).toUpperCase()}
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                                <span className="text-xs font-black text-slate-900 dark:text-white truncate">
                                  {bank.name}
                                </span>
                                {isPrintDefault && (
                                  <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-sky-100 dark:bg-sky-500/20 text-sky-800 dark:text-sky-300 text-[9.5px] font-black border border-sky-300/70 dark:border-sky-500/30 whitespace-nowrap">
                                    <Printer className="w-2.5 h-2.5 shrink-0" />
                                    <span>A4</span>
                                  </span>
                                )}
                                {!bank.enabled && (
                                  <span className="px-1.5 py-0.5 rounded bg-stone-200 dark:bg-zinc-800 text-stone-600 dark:text-zinc-400 text-[9.5px] font-bold whitespace-nowrap">
                                    {lang === 'fr' ? 'Désactivé' : 'معطّل'}
                                  </span>
                                )}
                              </div>
                              <div dir="ltr" className="text-[10px] font-mono text-stone-500 dark:text-zinc-400 truncate text-start">
                                {bank.rib || (lang === 'fr' ? 'RIB non renseigné' : 'RIB غير مُدخل')}
                              </div>
                            </div>
                          </button>

                          <div className="flex flex-wrap items-center justify-end gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => updateField('printMenuBankId', bank.id)}
                              disabled={!bank.enabled}
                              title={lang === 'fr' ? 'Afficher sur le menu A4' : 'اعتماد في قائمة الطباعة A4'}
                              className={`min-h-[30px] px-2 py-1 rounded-lg text-[10px] font-black inline-flex items-center gap-1 border cursor-pointer disabled:opacity-40 whitespace-nowrap ${
                                isPrintDefault
                                  ? 'bg-sky-600 text-white border-sky-600'
                                  : 'bg-white dark:bg-zinc-800 text-slate-700 dark:text-zinc-300 border-stone-200 dark:border-zinc-700 hover:border-sky-400'
                              }`}
                            >
                              <Printer className="w-3 h-3 shrink-0" />
                              <span>A4</span>
                            </button>

                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => moveBankEntry(idx, -1)}
                              aria-label="Move bank up"
                              className="w-7 h-7 rounded-lg bg-white dark:bg-zinc-800 border border-stone-200 dark:border-zinc-700 flex items-center justify-center disabled:opacity-35 cursor-pointer hover:border-amber-400 shrink-0"
                            >
                              <ArrowUp className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === draft.banks.length - 1}
                              onClick={() => moveBankEntry(idx, 1)}
                              aria-label="Move bank down"
                              className="w-7 h-7 rounded-lg bg-white dark:bg-zinc-800 border border-stone-200 dark:border-zinc-700 flex items-center justify-center disabled:opacity-35 cursor-pointer hover:border-amber-400 shrink-0"
                            >
                              <ArrowDown className="w-3 h-3" />
                            </button>

                            <button
                              type="button"
                              onClick={() => updateBankEntry(bank.id, 'enabled', !bank.enabled)}
                              className={`min-h-[30px] px-2 py-1 rounded-lg text-[10px] font-black inline-flex items-center gap-1 border cursor-pointer whitespace-nowrap ${
                                bank.enabled
                                  ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/40'
                                  : 'bg-stone-200 dark:bg-zinc-800 text-stone-700 dark:text-zinc-300 border-stone-300 dark:border-zinc-700'
                              }`}
                            >
                              {bank.enabled ? (
                                <Eye className="w-3 h-3 shrink-0" />
                              ) : (
                                <EyeOff className="w-3 h-3 shrink-0" />
                              )}
                              <span>{bank.enabled ? (lang === 'fr' ? 'Actif' : 'مفعّل') : (lang === 'fr' ? 'Off' : 'معطّل')}</span>
                            </button>

                            <button
                              type="button"
                              onClick={() =>
                                setExpandedBankId((prev) => (prev === bank.id ? null : bank.id))
                              }
                              className="min-h-[30px] px-2 py-1 rounded-lg bg-white dark:bg-zinc-800 border border-amber-300/80 dark:border-amber-500/40 text-amber-800 dark:text-amber-300 text-[10px] font-black inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                            >
                              <Pencil className="w-3 h-3 shrink-0" />
                              <span>{isExpanded ? (lang === 'fr' ? 'Fermer' : 'إغلاق') : (lang === 'fr' ? 'Éditer' : 'تعديل')}</span>
                            </button>
                          </div>
                        </div>

                        {isExpanded && (
                          <div className="border-t border-amber-200/70 dark:border-amber-500/20 bg-white dark:bg-[#101217] p-3.5 space-y-3 min-w-0">
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                              <div className="space-y-1 sm:col-span-2 min-w-0">
                                <label className="text-[11px] font-black text-slate-700 dark:text-zinc-300 block">
                                  {lang === 'fr' ? 'Nom de la banque' : 'اسم البنك'}
                                </label>
                                <input
                                  type="text"
                                  dir="ltr"
                                  maxLength={80}
                                  value={bank.name}
                                  onChange={(e) => updateBankEntry(bank.id, 'name', e.target.value)}
                                  placeholder="CIH Bank"
                                  className="w-full min-w-0 px-3 py-2 rounded-xl bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700 text-xs text-slate-900 dark:text-white"
                                />
                              </div>
                              <div className="space-y-1 min-w-0">
                                <label className="text-[11px] font-black text-slate-700 dark:text-zinc-300 block">
                                  {lang === 'fr' ? 'Abrégé (badge)' : 'اختصار قصير'}
                                </label>
                                <input
                                  type="text"
                                  dir="ltr"
                                  maxLength={32}
                                  value={bank.shortLabel}
                                  onChange={(e) => updateBankEntry(bank.id, 'shortLabel', e.target.value)}
                                  placeholder="CIH"
                                  className="w-full min-w-0 px-3 py-2 rounded-xl bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700 text-xs font-mono text-slate-900 dark:text-white"
                                />
                              </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                              <div className="space-y-1 min-w-0">
                                <label className="text-[11px] font-black text-slate-700 dark:text-zinc-300 block">
                                  {lang === 'fr' ? 'Titulaire du compte' : 'صاحب الحساب'}
                                </label>
                                <input
                                  type="text"
                                  maxLength={100}
                                  value={bank.accountHolder}
                                  onChange={(e) =>
                                    updateBankEntry(bank.id, 'accountHolder', e.target.value)
                                  }
                                  placeholder="حسن ايت بومليك"
                                  className="w-full min-w-0 px-3 py-2 rounded-xl bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700 text-xs text-slate-900 dark:text-white"
                                />
                              </div>
                              <div className="space-y-1 min-w-0">
                                <label className="text-[11px] font-black text-slate-700 dark:text-zinc-300 block">
                                  {lang === 'fr' ? 'N° Compte / RIB (LTR)' : 'رقم الحساب / RIB (LTR)'}
                                </label>
                                <input
                                  type="text"
                                  dir="ltr"
                                  maxLength={48}
                                  value={bank.rib}
                                  onChange={(e) => updateBankEntry(bank.id, 'rib', e.target.value)}
                                  placeholder="4698323211022800"
                                  className="w-full min-w-0 px-3 py-2 rounded-xl bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700 text-xs font-mono text-slate-900 dark:text-white"
                                />
                              </div>
                            </div>

                            <div className="space-y-1 min-w-0">
                              <label className="text-[11px] font-black text-slate-700 dark:text-zinc-300 block">
                                {lang === 'fr'
                                  ? 'URL image QR (https:// ou /... — sans base64)'
                                  : 'رابط صورة QR للبنك (https:// أو /... — بدون base64)'}
                              </label>
                              <input
                                type="text"
                                dir="ltr"
                                maxLength={500}
                                value={bank.qrImageUrl}
                                onChange={(e) =>
                                  updateBankEntry(bank.id, 'qrImageUrl', e.target.value)
                                }
                                placeholder="/assets/bank-qr.png"
                                className={`w-full min-w-0 px-3 py-2 rounded-xl bg-stone-50 dark:bg-zinc-900 border text-xs font-mono text-slate-900 dark:text-white ${
                                  isBase64Qr
                                    ? 'border-red-500'
                                    : 'border-stone-200 dark:border-zinc-700'
                                }`}
                              />
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                {isBase64Qr ? (
                                  <span className="text-[10px] font-bold text-red-600 dark:text-red-400">
                                    {lang === 'fr'
                                      ? 'Base64 bloqué — utilisez une URL ou un chemin /...'
                                      : 'يُمنع حفظ صور base64 — أدخل رابطاً مباشراً فقط.'}
                                  </span>
                                ) : (
                                  <span className="text-[10px] text-stone-500 dark:text-zinc-400">
                                    {lang === 'fr'
                                      ? 'URL légère uniquement pour protéger le quota Firestore.'
                                      : 'رابط أو مسار خفيف فقط لحماية حصة Firestore.'}
                                  </span>
                                )}
                                {bank.id === 'cih_bank' && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateBankEntry(
                                        bank.id,
                                        'qrImageUrl',
                                        DEFAULT_BANK_PAYMENT_METHODS[0].qrImageUrl
                                      )
                                    }
                                    className="text-[10px] font-bold text-amber-700 dark:text-amber-400 hover:underline cursor-pointer"
                                  >
                                    {lang === 'fr' ? 'QR CIH par défaut' : 'استعادة QR CIH الافتراضي'}
                                  </button>
                                )}
                              </div>
                            </div>

                            <div className="space-y-1 min-w-0">
                              <label className="text-[11px] font-black text-slate-700 dark:text-zinc-300 block">
                                {lang === 'fr' ? 'Note client (optionnel)' : 'ملاحظة قصيرة للزبون (اختياري)'}
                              </label>
                              <input
                                type="text"
                                maxLength={180}
                                value={bank.note || ''}
                                onChange={(e) => updateBankEntry(bank.id, 'note', e.target.value)}
                                placeholder={
                                  lang === 'fr'
                                    ? 'Ex: Virement instantané sans frais'
                                    : 'مثال: تحويل فوري مجاني عبر التطبيق البنكي'
                                }
                                className="w-full min-w-0 px-3 py-2 rounded-xl bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700 text-xs text-slate-900 dark:text-white"
                              />
                            </div>

                            {/* Live Bank Custom QR Preview (pure white frame, untouched) */}
                            {bank.qrImageUrl.trim() && !isBase64Qr && (
                              <div className="p-2.5 rounded-xl bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 flex flex-col sm:flex-row items-center gap-3 min-w-0">
                                <div className="w-20 h-20 rounded-xl bg-white p-1.5 border border-amber-400/70 flex items-center justify-center shrink-0">
                                  <img
                                    src={bank.qrImageUrl}
                                    alt={`${bank.name} QR Preview`}
                                    className="w-full h-full object-contain select-none"
                                  />
                                </div>
                                <div className="space-y-0.5 text-center sm:text-start min-w-0 flex-1">
                                  <div className="text-[11px] font-black text-slate-900 dark:text-white">
                                    {bank.name} • QR
                                  </div>
                                  <p className="text-[10px] text-stone-500 dark:text-zinc-400 leading-snug">
                                    {lang === 'fr'
                                      ? 'Image QR bancaire intacte dans un cadre blanc pour une lecture fiable.'
                                      : 'تبقى صورة QR البنكية كما هي داخل إطار أبيض نقي لضمان قراءة بنكية دقيقة.'}
                                  </p>
                                </div>
                              </div>
                            )}

                            <div className="pt-2 border-t border-stone-100 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2">
                              {draft.banks.length > 1 ? (
                                <button
                                  type="button"
                                  onClick={() => removeBankEntry(bank.id)}
                                  className="min-h-[30px] px-2.5 py-1 rounded-lg bg-red-50 hover:bg-red-100 dark:bg-red-500/10 dark:hover:bg-red-500/20 border border-red-200 dark:border-red-500/30 text-[11px] font-bold text-red-700 dark:text-red-300 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                                >
                                  <Trash2 className="w-3 h-3 shrink-0" />
                                  <span>{lang === 'fr' ? 'Supprimer' : 'حذف البنك'}</span>
                                </button>
                              ) : (
                                <span className="text-[10px] text-stone-400">
                                  {lang === 'fr'
                                    ? 'Banque principale requise'
                                    : 'البنك الأساسي مطلوب دائماً'}
                                </span>
                              )}

                              <button
                                type="button"
                                onClick={() => setExpandedBankId(null)}
                                className="min-h-[30px] px-3 py-1 rounded-lg bg-stone-100 hover:bg-stone-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-[11px] font-black text-slate-800 dark:text-white cursor-pointer whitespace-nowrap"
                              >
                                {lang === 'fr' ? 'Fermer' : 'إغلاق'}
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Live Preview Column */}
        <div className="xl:col-span-5 space-y-3 min-w-0 max-w-full xl:sticky xl:top-24">
          <div className="p-4 rounded-2xl bg-white dark:bg-[#13151B] border border-stone-200 dark:border-zinc-800 shadow-xs space-y-3 min-w-0 max-w-full">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-amber-600 shrink-0" />
                <span>{lang === 'fr' ? 'Aperçu en direct avant sauvegarde' : 'معاينة مباشرة قبل الحفظ'}</span>
              </span>
              <div className="inline-flex rounded-lg border border-stone-200 dark:border-zinc-700 overflow-hidden text-[10px] font-black">
                <button
                  type="button"
                  onClick={() => setPreviewLang('ar')}
                  className={`px-2.5 py-1 cursor-pointer ${
                    previewLang === 'ar'
                      ? 'bg-amber-600 text-white'
                      : 'bg-stone-50 dark:bg-zinc-900 text-slate-700 dark:text-zinc-300'
                  }`}
                >
                  AR
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewLang('fr')}
                  className={`px-2.5 py-1 cursor-pointer ${
                    previewLang === 'fr'
                      ? 'bg-amber-600 text-white'
                      : 'bg-stone-50 dark:bg-zinc-900 text-slate-700 dark:text-zinc-300'
                  }`}
                >
                  FR
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewLang('en')}
                  className={`px-2.5 py-1 cursor-pointer ${
                    previewLang === 'en'
                      ? 'bg-amber-600 text-white'
                      : 'bg-stone-50 dark:bg-zinc-900 text-slate-700 dark:text-zinc-300'
                  }`}
                >
                  EN
                </button>
              </div>
            </div>

            {/* Live Luxury Brand Card Preview */}
            <div
              dir={previewLang === 'ar' ? 'rtl' : 'ltr'}
              className={`rounded-2xl p-5 border space-y-4 transition-colors ${
                isPreviewDark
                  ? 'bg-[#0C0D12] border-amber-500/40 text-zinc-100'
                  : 'bg-[#FAF9F6] border-amber-500/35 text-slate-900'
              }`}
            >
              <div className="flex items-center justify-between gap-3">
                <div className="inline-flex items-center gap-2.5 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-[#FAF9F6] border border-amber-500/35 p-1 flex items-center justify-center shrink-0 overflow-hidden">
                    <img
                      src={draft.printEmblemUrl}
                      alt="Print Emblem Preview"
                      className="w-full h-full object-contain"
                    />
                  </div>
                  <div className="min-w-0">
                    <div
                      className={`text-sm font-black truncate ${
                        isPreviewDark ? 'text-white' : 'text-slate-900'
                      }`}
                    >
                      {previewLang === 'ar' ? draft.brandNameAr : draft.brandNameFr}
                    </div>
                    <div
                      className={`text-[10px] font-bold tracking-wider truncate ${
                        isPreviewDark ? 'text-amber-300' : 'text-amber-800'
                      }`}
                    >
                      {previewLang === 'ar' ? draft.locationTagAr : draft.locationTagFr}
                    </div>
                  </div>
                </div>
                <span
                  className={`px-2 py-0.5 rounded-md text-[10px] font-black shrink-0 ${
                    isPreviewDark
                      ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                      : 'bg-amber-100 text-amber-900 border border-amber-300'
                  }`}
                >
                  {isPreviewDark ? 'Dark Gold' : 'Light Luxury'}
                </span>
              </div>

              <div className="rounded-xl bg-[#FAF9F6] border border-stone-200 p-3 flex items-center justify-center">
                <img
                  src={draft.siteLogoUrl}
                  alt="Site Logo Preview"
                  className="h-14 w-auto max-w-full object-contain"
                />
              </div>

              <div className="space-y-1 text-center">
                <div
                  className={`text-sm font-black ${
                    isPreviewDark ? 'text-amber-300' : 'text-amber-800'
                  }`}
                >
                  {previewLang === 'ar' ? draft.sloganAr : draft.sloganFr}
                </div>
                <div
                  className={`text-xs leading-relaxed ${
                    isPreviewDark ? 'text-zinc-300' : 'text-stone-600'
                  }`}
                >
                  {previewLang === 'ar' ? draft.heroSubcopyAr : draft.heroSubcopyFr}
                </div>
              </div>

              <div
                className={`pt-3 border-t flex flex-wrap items-center justify-between gap-2 text-[11px] ${
                  isPreviewDark ? 'border-zinc-800 text-zinc-300' : 'border-stone-200 text-stone-700'
                }`}
              >
                <span dir="ltr" className="font-mono font-bold">
                  {draft.phoneDisplay}
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  {draft.socialLinks
                    .filter((s) => s.enabled && (s.url?.trim() || s.handle?.trim()))
                    .map((s) => (
                      <span
                        key={s.id}
                        title={s.label}
                        className={`inline-flex items-center justify-center ${
                          s.platform === 'whatsapp' ? 'text-emerald-500' : 'opacity-85'
                        }`}
                      >
                        {resolveSocialIcon(s.platform, s.url, s.iconUrl, {
                          className: 'w-3.5 h-3.5 shrink-0',
                          label: s.label,
                        })}
                      </span>
                    ))}
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 text-[10px] opacity-80">
                <span className="inline-flex items-center gap-1 truncate">
                  <Wifi className="w-3 h-3 shrink-0" />
                  <span dir="ltr">{draft.wifiSsid || '—'}</span>
                </span>
                <span className="inline-flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3 text-emerald-500 shrink-0" />
                  <span>
                    {draft.sections.filter((s) => s.visible).length}/{draft.sections.length}{' '}
                    {lang === 'fr' ? 'sections' : 'أقسام ظاهرة'}
                  </span>
                </span>
              </div>

              {/* Active Section Mini Live Preview when editing a section */}
              {subTab === 'sections' &&
                expandedSectionKey &&
                (() => {
                  const activeSec = draft.sections.find((s) => s.key === expandedSectionKey);
                  if (!activeSec) return null;
                  const hints = DEFAULT_SECTION_COPY_HINTS[activeSec.key];
                  const secMeta = SECTION_META[activeSec.key];
                  const pTitle = resolveSectionLocalizedText(
                    activeSec,
                    previewLang,
                    'title',
                    previewLang === 'ar' ? hints.titleAr : hints.titleFr
                  );
                  const pSubtitle = resolveSectionLocalizedText(
                    activeSec,
                    previewLang,
                    'subtitle',
                    activeSec.key === 'footer_notes'
                      ? previewLang === 'ar'
                        ? draft.footerNoteAr || hints.subtitleAr
                        : draft.footerNoteFr || hints.subtitleFr
                      : previewLang === 'ar'
                      ? hints.subtitleAr
                      : hints.subtitleFr
                  );
                  const pBadge = resolveSectionLocalizedText(
                    activeSec,
                    previewLang,
                    'badge',
                    previewLang === 'ar' ? hints.badgeAr : hints.badgeFr
                  );
                  const pCta = resolveSectionLocalizedText(
                    activeSec,
                    previewLang,
                    'ctaLabel',
                    previewLang === 'ar' ? hints.ctaLabelAr : hints.ctaLabelFr
                  );

                  return (
                    <div
                      className={`p-3 rounded-xl border space-y-1.5 ${
                        isPreviewDark
                          ? 'bg-zinc-900/90 border-amber-500/35'
                          : 'bg-white border-amber-400/50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-[10px] font-bold">
                        <span className={isPreviewDark ? 'text-amber-300' : 'text-amber-800'}>
                          {previewLang === 'ar' ? secMeta.labelAr : secMeta.labelFr}
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded ${
                            activeSec.visible
                              ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                              : 'bg-stone-500/15 text-stone-500'
                          }`}
                        >
                          {activeSec.visible
                            ? previewLang === 'ar'
                              ? 'ظاهر'
                              : 'Visible'
                            : previewLang === 'ar'
                            ? 'مخفي'
                            : 'Masqué'}
                        </span>
                      </div>
                      {hints.showTitle && (
                        <div className="text-xs font-black leading-snug">{pTitle}</div>
                      )}
                      {hints.showSubtitle && pSubtitle && (
                        <div className="text-[11px] opacity-80 leading-snug">{pSubtitle}</div>
                      )}
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5">
                        {hints.showBadge && pBadge ? (
                          <span className="text-[10px] font-bold opacity-75 truncate">{pBadge}</span>
                        ) : (
                          <span />
                        )}
                        {hints.showCtaLabel && pCta && (
                          <span className="px-2 py-0.5 rounded-md bg-amber-600 text-white text-[10px] font-black whitespace-nowrap">
                            {pCta}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })()}
            </div>

            <div className="text-[10px] text-stone-500 dark:text-zinc-400 flex flex-wrap items-center justify-between gap-2 pt-1">
              <span>
                {lang === 'fr' ? 'Dernière mise à jour :' : 'آخر تحديث:'}{' '}
                <bdi dir="ltr" className="font-mono">
                  {savedConfig.updatedAt.slice(0, 16).replace('T', ' ')}
                </bdi>
              </span>
              <span className="truncate">{savedConfig.updatedBy}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
