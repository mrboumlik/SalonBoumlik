import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  ExternalLink,
  Facebook,
  FileDown,
  FileText,
  Globe,
  Instagram,
  Landmark,
  Languages,
  MapPin,
  MessageCircle,
  Moon,
  Music2,
  QrCode,
  RefreshCw,
  Settings2,
  Sparkles,
  Sun,
  Wifi,
  X,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { OFFICIAL_SALON_BOUMLIK_BRAND_ASSETS, SALON_INFO } from '../data/barbershopData';
import { useShopPricingConfig } from '../utils/shopPricingStore';
import {
  getEnabledBanks,
  getEnabledSocialLinks,
  resolvePrintMenuBank,
  useSiteBrandConfig,
} from '../utils/siteBrandStore';
import { resolveSocialIcon } from '../utils/socialIcons';
import { LiveBrandedQr } from './LiveBrandedQr';
import {
  PRICE_MENU_DEFAULT_TIKTOK_HANDLE,
  PRICE_MENU_PHONE_LTR,
  PriceMenuCategoryGroup,
  PriceMenuLanguage,
  PriceMenuPageFormat,
  PriceMenuTheme,
  buildPriceMenuData,
  downloadPriceMenuPdf,
  downloadPriceMenuPng,
  getPriceMenuConfigWarnings,
  splitPriceMenuColumns,
} from '../utils/priceMenuExport';
import { pickLang } from '../utils/i18n';
import { safeCopyToClipboard } from '../utils/safeBrowser';
import { showToast } from '../utils/notifications';
import { ModalPortal } from './ModalPortal';

interface PrintablePriceMenuModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const PrintablePriceMenuModal: React.FC<PrintablePriceMenuModalProps> = ({
  isOpen,
  onClose,
}) => {
  const { lang } = useLanguage();
  const shopConfig = useShopPricingConfig();
  const siteBrand = useSiteBrandConfig();

  const [menuLang, setMenuLang] = useState<PriceMenuLanguage>('bilingual');
  const [cardTheme, setCardTheme] = useState<PriceMenuTheme>('dark');
  const [pageFormat, setPageFormat] = useState<PriceMenuPageFormat>('a4');
  const [tiktokHandle, setTiktokHandle] = useState<string>(
    siteBrand.tiktokHandle || PRICE_MENU_DEFAULT_TIKTOK_HANDLE
  );
  const [instagramHandle, setInstagramHandle] = useState<string>(
    siteBrand.instagramHandle || ''
  );
  const [facebookHandle, setFacebookHandle] = useState<string>(
    siteBrand.facebookHandle || ''
  );
  const [wifiSsid, setWifiSsid] = useState<string>(siteBrand.wifiSsid || '');
  const [wifiPassword, setWifiPassword] = useState<string>(siteBrand.wifiPassword || '');
  const enabledBanks = useMemo(() => getEnabledBanks(siteBrand), [siteBrand]);
  const [selectedBankId, setSelectedBankId] = useState<string>(
    () => resolvePrintMenuBank(siteBrand).id
  );
  const [showSettings, setShowSettings] = useState<boolean>(false);
  const [copied, setCopied] = useState(false);
  const [downloadingPng, setDownloadingPng] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  // Keep modal inputs live-synced whenever saved Site & Brand Studio settings update
  useEffect(() => {
    setTiktokHandle(siteBrand.tiktokHandle || PRICE_MENU_DEFAULT_TIKTOK_HANDLE);
    setInstagramHandle(siteBrand.instagramHandle || '');
    setFacebookHandle(siteBrand.facebookHandle || '');
    setWifiSsid(siteBrand.wifiSsid || '');
    setWifiPassword(siteBrand.wifiPassword || '');
  }, [
    siteBrand.tiktokHandle,
    siteBrand.instagramHandle,
    siteBrand.facebookHandle,
    siteBrand.wifiSsid,
    siteBrand.wifiPassword,
  ]);

  useEffect(() => {
    setSelectedBankId((prev) => {
      if (enabledBanks.some((b) => b.id === prev)) return prev;
      return resolvePrintMenuBank(siteBrand).id;
    });
  }, [enabledBanks, siteBrand]);

  const activeMenuBank = useMemo(
    () => resolvePrintMenuBank(siteBrand, selectedBankId),
    [siteBrand, selectedBankId]
  );

  const syncedMenuSocialLinks = useMemo(() => {
    const base = getEnabledSocialLinks(siteBrand);
    return base.map((entry) => {
      if (entry.platform === 'instagram') {
        return { ...entry, handle: instagramHandle.trim() || entry.handle };
      }
      if (entry.platform === 'facebook') {
        return { ...entry, handle: facebookHandle.trim() || entry.handle };
      }
      if (entry.platform === 'tiktok') {
        return { ...entry, handle: tiktokHandle.trim() || entry.handle };
      }
      return entry;
    });
  }, [siteBrand, instagramHandle, facebookHandle, tiktokHandle]);

  const menuData = useMemo(
    () =>
      buildPriceMenuData(shopConfig, {
        tiktokHandle,
        instagramHandle,
        facebookHandle,
        socialLinks: syncedMenuSocialLinks,
        wifiSsid,
        wifiPassword,
        wifiSecurity: siteBrand.wifiSecurity,
        phoneDisplay: siteBrand.phoneDisplay || PRICE_MENU_PHONE_LTR,
        bankId: activeMenuBank.id,
        bankName: activeMenuBank.name,
        bankShortLabel: activeMenuBank.shortLabel,
        cihQrImageSrc: activeMenuBank.qrImageUrl,
        cihAccountHolder: activeMenuBank.accountHolder,
        cihAccountNumber: activeMenuBank.rib,
      }),
    [
      shopConfig,
      tiktokHandle,
      instagramHandle,
      facebookHandle,
      syncedMenuSocialLinks,
      wifiSsid,
      wifiPassword,
      siteBrand.wifiSecurity,
      siteBrand.phoneDisplay,
      activeMenuBank,
    ]
  );
  const configWarnings = useMemo(() => getPriceMenuConfigWarnings(menuData), [menuData]);
  const { leftCats, rightCats } = useMemo(
    () => splitPriceMenuColumns(menuData.categories, menuLang),
    [menuData.categories, menuLang]
  );
  const isLight = cardTheme === 'light';
  const isRtl = menuLang === 'ar' || menuLang === 'bilingual';

  // Single clean Escape key handler
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleCopyBookingLink = async () => {
    const ok = await safeCopyToClipboard(menuData.bookingUrl);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
      showToast(
        pickLang(lang, {
          ar: 'تم نسخ رابط الحجز العام ✓',
          fr: 'Lien de réservation copié ✓',
          amz: 'ⵉⵜⵜⵓⵏⵖⵍ ⵓⵙⵖⵏ ⵏ ⵓⵙⵉⵀⵍ ✓',
          en: 'General booking link copied ✓',
          es: 'Enlace general copiado ✓',
          zh: '通用预约链接已复制 ✓',
          pt: 'Ligação geral copiada ✓',
          de: 'Allgemeiner Buchungslink kopiert ✓',
          hi: 'सामान्य बुकिंग लिंक कॉपी हो गया ✓',
        }),
        menuData.displayUrl,
        'success'
      );
    }
  };

  const handleDownloadPng = async () => {
    if (downloadingPng) return;
    setDownloadingPng(true);
    try {
      await downloadPriceMenuPng({
        data: menuData,
        theme: cardTheme,
        menuLang,
        format: pageFormat,
      });
      showToast(
        pickLang(lang, {
          ar: `تم تحميل لائحة الأسعار بدقة 300 DPI (${pageFormat.toUpperCase()} PNG) ✓`,
          fr: `Menu tarifs 300 DPI (${pageFormat.toUpperCase()} PNG) téléchargé ✓`,
          amz: `ⵜⴻⵜⵜⵓⴳⵎ ⵜⴰⵍⴳⴰⵎⵜ ⵏ ⵡⴰⵜⵉⴳⵏ (PNG) ✓`,
          en: `Price menu PNG (${pageFormat.toUpperCase()} • 300 DPI) downloaded ✓`,
          es: `Lista de precios PNG (${pageFormat.toUpperCase()} • 300 DPI) descargada ✓`,
          zh: `已下载 300 DPI 价目表图片 (${pageFormat.toUpperCase()} PNG) ✓`,
          pt: `Tabela de preços PNG (${pageFormat.toUpperCase()} • 300 DPI) transferida ✓`,
          de: `Preisliste PNG (${pageFormat.toUpperCase()} • 300 DPI) heruntergeladen ✓`,
          hi: `मूल्य सूची PNG (${pageFormat.toUpperCase()} • 300 DPI) डाउनलोड हो गई ✓`,
        }),
        '',
        'success'
      );
    } catch (err) {
      console.error('Price menu PNG error:', err);
      showToast('تعذر إنشاء صورة لائحة الأسعار حالياً.', '', 'warning');
    } finally {
      setDownloadingPng(false);
    }
  };

  const handleDownloadPdf = async () => {
    if (downloadingPdf) return;
    setDownloadingPdf(true);
    try {
      await downloadPriceMenuPdf({
        data: menuData,
        theme: cardTheme,
        menuLang,
        format: pageFormat,
      });
      showToast(
        pickLang(lang, {
          ar: `تم تحميل ملف PDF صفحة واحدة (${pageFormat.toUpperCase()}) جاهز للطباعة ✓`,
          fr: `PDF 1 page (${pageFormat.toUpperCase()}) téléchargé ✓`,
          amz: `ⵉⵜⵜⵓⴳⵎ PDF ⵏ ⵜⴰⵙⵏⴰ ⵢⴰⵜ (${pageFormat.toUpperCase()}) ✓`,
          en: `Single-page ${pageFormat.toUpperCase()} PDF downloaded ✓`,
          es: `PDF de 1 página (${pageFormat.toUpperCase()}) descargado ✓`,
          zh: `已下载单页 ${pageFormat.toUpperCase()} PDF ✓`,
          pt: `PDF de 1 página (${pageFormat.toUpperCase()}) transferido ✓`,
          de: `Einseitiges ${pageFormat.toUpperCase()}-PDF heruntergeladen ✓`,
          hi: `1-पेज ${pageFormat.toUpperCase()} PDF डाउनलोड हो गया ✓`,
        }),
        '',
        'success'
      );
    } catch (err) {
      console.error('Price menu PDF error:', err);
      showToast('تعذر إنشاء ملف PDF حالياً.', '', 'warning');
    } finally {
      setDownloadingPdf(false);
    }
  };

  const formatPriceBadge = (priceMAD: number, hasTiers?: boolean, minTier?: number) => {
    if (hasTiers && typeof minTier === 'number') {
      if (menuLang === 'ar') return `ابتداءً من ${minTier} د.م`;
      return `dès ${minTier} MAD`;
    }
    if (menuLang === 'ar') return `${priceMAD} درهم`;
    if (menuLang === 'fr') return `${priceMAD} MAD`;
    return `${priceMAD} MAD`;
  };

  const renderCategoryCard = (cat: PriceMenuCategoryGroup) => (
    <React.Fragment key={cat.key}>
      <div
        className={`rounded-xl p-2.5 border ${
          isLight
            ? 'bg-white/90 border-[#B45309]/25'
            : 'bg-[#12141E]/85 border-[#D4AF37]/25'
        }`}
      >
        <div
          className={`px-2 py-1 rounded-lg mb-2 text-[11px] font-black ${
            isLight
              ? 'bg-[#D4AF37]/15 text-amber-900'
              : 'bg-[#D4AF37]/12 text-[#F5D77F]'
          }`}
        >
          {menuLang === 'ar'
            ? cat.titleAr
            : menuLang === 'fr'
            ? cat.titleFr
            : `${cat.titleAr} • ${cat.titleFr}`}
        </div>

        <div className="space-y-1.5">
          {cat.items.map((item) => {
            const hasTiers = Boolean(item.subTiers && item.subTiers.length > 0);
            const minTier = hasTiers
              ? Math.min(...(item.subTiers?.map((t) => t.priceMAD) || [item.priceMAD]))
              : undefined;
            return (
              <div
                key={item.id}
                className={`pb-1.5 last:pb-0 border-b last:border-b-0 ${
                  isLight ? 'border-slate-200/80' : 'border-white/10'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div
                      className={`text-[11px] font-bold leading-snug ${
                        isLight ? 'text-slate-900' : 'text-white'
                      }`}
                    >
                      {item.popular ? '★ ' : ''}
                      {menuLang === 'fr' ? item.nameFr : item.nameAr}
                    </div>
                    <div
                      className={`text-[9.5px] leading-tight ${
                        isLight ? 'text-slate-500' : 'text-zinc-400'
                      }`}
                    >
                      {menuLang === 'bilingual'
                        ? `${item.nameFr} • ${item.durationMinutes} min`
                        : menuLang === 'ar'
                        ? `${item.durationMinutes} دقيقة`
                        : `${item.durationMinutes} min`}
                    </div>
                  </div>
                  <span
                    dir={menuLang === 'ar' ? 'rtl' : 'ltr'}
                    className={`shrink-0 px-2 py-0.5 rounded-md text-[10px] font-black font-mono border [unicode-bidi:isolate] ${
                      isLight
                        ? 'bg-[#FAF3DF] border-[#B45309]/35 text-amber-900'
                        : 'bg-[#D4AF37]/15 border-[#D4AF37]/45 text-[#F5D77F]'
                    }`}
                  >
                    {formatPriceBadge(item.priceMAD, hasTiers, minTier)}
                  </span>
                </div>

                {item.subTiers && item.subTiers.length > 0 && (
                  <div className="mt-1.5 space-y-1 ps-2">
                    {item.subTiers.map((tier) => (
                      <div
                        key={tier.tone}
                        className={`grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 text-[9.5px] leading-snug ${
                          isLight ? 'text-slate-600' : 'text-zinc-300'
                        }`}
                      >
                        <span className="min-w-0 truncate">
                          •{' '}
                          {menuLang === 'ar'
                            ? tier.labelAr
                            : menuLang === 'fr'
                            ? tier.labelFr
                            : `${tier.labelAr} • ${tier.labelFr}`}
                        </span>
                        <span
                          dir={menuLang === 'ar' ? 'rtl' : 'ltr'}
                          className={`shrink-0 text-end font-mono font-bold tabular-nums whitespace-nowrap [unicode-bidi:isolate] ${
                            isLight ? 'text-amber-800' : 'text-[#F5D77F]'
                          }`}
                        >
                          {menuLang === 'ar'
                            ? `${tier.priceMAD} درهم`
                            : `${tier.priceMAD} MAD`}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {cat.key === 'protein' && (
        <div
          className={`rounded-xl px-2.5 py-2 border text-center space-y-0.5 ${
            isLight
              ? 'bg-[#FAF3DF]/80 border-[#D4AF37]'
              : 'bg-[#D4AF37]/10 border-[#D4AF37]/70'
          }`}
        >
          <div
            className={`text-[10px] font-black ${
              isLight ? 'text-amber-900' : 'text-[#F5D77F]'
            }`}
          >
            {menuLang === 'ar'
              ? 'الدفع والراحة داخل الصالون'
              : menuLang === 'fr'
              ? 'PAIEMENT & CONFORT AU SALON'
              : 'طرق الدفع والراحة • PAIEMENT & CONFORT'}
          </div>
          <div
            className={`text-[9.5px] font-bold ${
              isLight ? 'text-slate-900' : 'text-white'
            }`}
          >
            {menuLang === 'ar'
              ? `الدفع نقداً (Cash) • تحويل بنكي (${menuData.cih.bankName || 'CIH Bank'})`
              : menuLang === 'fr'
              ? `Espèces (Cash) • Virement ${menuData.cih.bankName || 'CIH Bank'}`
              : `نقداً (Cash) • تحويل بنكي ${menuData.cih.bankName || 'CIH Bank'} • Espèces`}
          </div>
          <div
            className={`text-[8.5px] font-semibold ${
              isLight ? 'text-slate-600' : 'text-zinc-300'
            }`}
          >
            {menuLang === 'ar'
              ? 'تكييف • نظافة • احترام المواعيد'
              : menuLang === 'fr'
              ? 'Climatisation • Hygiène • Ponctualité'
              : 'تكييف • نظافة • احترام المواعيد • Clim & Hygiène'}
          </div>
        </div>
      )}
    </React.Fragment>
  );

  return (
    <ModalPortal>
      <div
        className="fixed inset-0 z-[118] flex items-center justify-center p-2.5 sm:p-5 sb-modal-backdrop overflow-y-auto"
        role="dialog"
        aria-modal="true"
        aria-labelledby="price-menu-modal-title"
      >
        <div className="w-full max-w-4xl my-auto rounded-3xl bg-[#0F1017] border border-amber-500/40 shadow-2xl overflow-hidden text-xs text-white">
          {/* Top Luxury Gold Accent Bar */}
          <div className="h-1.5 w-full bg-gradient-to-r from-amber-600 via-yellow-400 to-amber-600" />

          <div className="p-4 sm:p-6 space-y-4 max-h-[92vh] overflow-y-auto">
            {/* Header */}
            <div className="flex items-start justify-between gap-3 border-b border-zinc-800/80 pb-3">
              <div>
                <div className="flex items-center gap-2">
                  <FileText className="w-5 h-5 text-amber-400 shrink-0" />
                  <h3
                    id="price-menu-modal-title"
                    className="text-base sm:text-lg font-black text-white tracking-wide"
                  >
                    {pickLang(lang, {
                      ar: 'لائحة الأسعار والخدمات للطباعة • Salon Boumlik',
                      fr: 'Menu Tarifs & Services Imprimable • Salon Boumlik',
                      amz: 'ⵜⴰⵍⴳⴰⵎⵜ ⵏ ⵡⴰⵜⵉⴳⵏ • Salon Boumlik',
                      en: 'Printable Price & Service Menu • Salon Boumlik',
                      es: 'Lista de Precios Imprimible • Salon Boumlik',
                      zh: '可打印价目表 • Salon Boumlik',
                      pt: 'Tabela de Preços Imprimível • Salon Boumlik',
                      de: 'Druckbare Preisliste • Salon Boumlik',
                      hi: 'प्रिंट करने योग्य मूल्य सूची • Salon Boumlik',
                    })}
                  </h3>
                </div>
                <p className="text-[11px] sm:text-xs text-amber-200/80 mt-1">
                  {pickLang(lang, {
                    ar: 'مربوطة مباشرة بأسعار الصالون الحية (Firestore) مع رمز QR للحجز العام • جاهزة للطباعة صفحة واحدة (A4 / A5) أو PNG بدقة 300 DPI',
                    fr: 'Synchronisée en direct avec les tarifs Firestore et QR de réservation • Export 1 page A4/A5 PDF ou PNG 300 DPI',
                    amz: 'ⵜⴻⵜⵜⵓⵙⵎⵓⵏ ⵙ ⵡⴰⵜⵉⴳⵏ ⵏ ⵓⵙⴰⵍⵓⵏ • A4 / A5 PDF & 300 DPI PNG',
                    en: 'Synced live with Salon Boumlik Firestore prices & general booking QR • Export single-page A4/A5 PDF or 300 DPI PNG',
                    es: 'Sincronizada en vivo con precios de Firestore • Exportar PDF A4/A5 1 página o PNG 300 DPI',
                    zh: '实时同步门店 Firestore 价格与通用预约二维码 • 支持单页 A4/A5 PDF 或 300 DPI PNG 导出',
                    pt: 'Sincronizada ao vivo com preços do Firestore • Exportar PDF A4/A5 1 página ou PNG 300 DPI',
                    de: 'Live synchronisiert mit Firestore-Preisen • 1-Seiten A4/A5 PDF oder 300 DPI PNG',
                    hi: 'Firestore की लाइव कीमतों व सामान्य बुकिंग QR के साथ सिंक • 1-पेज A4/A5 PDF या 300 DPI PNG',
                  })}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close"
                className="p-1.5 rounded-xl text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Controls Bar: Language + Theme + Page Format */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-2.5">
              {/* Language Switcher */}
              <div className="p-2.5 rounded-2xl bg-zinc-900/80 border border-zinc-800 space-y-1.5">
                <div className="flex items-center gap-1.5 text-[11px] font-bold text-zinc-300">
                  <Languages className="w-3.5 h-3.5 text-amber-400" />
                  <span>لغة اللائحة:</span>
                </div>
                <div className="grid grid-cols-3 gap-1">
                  <button
                    type="button"
                    onClick={() => setMenuLang('bilingual')}
                    className={`min-h-[34px] px-1.5 py-1 rounded-lg text-[10.5px] font-black transition-all cursor-pointer border ${
                      menuLang === 'bilingual'
                        ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                        : 'bg-zinc-800/70 border-transparent text-zinc-400 hover:text-white'
                    }`}
                  >
                    ثنائي اللغة
                  </button>
                  <button
                    type="button"
                    onClick={() => setMenuLang('ar')}
                    className={`min-h-[34px] px-1.5 py-1 rounded-lg text-[10.5px] font-black transition-all cursor-pointer border ${
                      menuLang === 'ar'
                        ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                        : 'bg-zinc-800/70 border-transparent text-zinc-400 hover:text-white'
                    }`}
                  >
                    العربية
                  </button>
                  <button
                    type="button"
                    onClick={() => setMenuLang('fr')}
                    className={`min-h-[34px] px-1.5 py-1 rounded-lg text-[10.5px] font-black transition-all cursor-pointer border ${
                      menuLang === 'fr'
                        ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                        : 'bg-zinc-800/70 border-transparent text-zinc-400 hover:text-white'
                    }`}
                  >
                    Français
                  </button>
                </div>
              </div>

              {/* Theme Toggle */}
              <div className="p-2.5 rounded-2xl bg-zinc-900/80 border border-zinc-800 space-y-1.5">
                <div className="flex items-center gap-1.5 text-[11px] font-bold text-zinc-300">
                  <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                  <span>طراز الطباعة:</span>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setCardTheme('dark')}
                    className={`min-h-[34px] px-2 py-1 rounded-lg text-[10.5px] font-black flex items-center justify-center gap-1 transition-all cursor-pointer border ${
                      cardTheme === 'dark'
                        ? 'bg-[#181924] border-amber-400 text-amber-300'
                        : 'bg-zinc-800/70 border-transparent text-zinc-400 hover:text-white'
                    }`}
                  >
                    <Moon className="w-3 h-3 text-amber-400" />
                    <span>Dark Gold</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setCardTheme('light')}
                    className={`min-h-[34px] px-2 py-1 rounded-lg text-[10.5px] font-black flex items-center justify-center gap-1 transition-all cursor-pointer border ${
                      cardTheme === 'light'
                        ? 'bg-[#FAF8F4] border-amber-600 text-amber-950'
                        : 'bg-zinc-800/70 border-transparent text-zinc-400 hover:text-white'
                    }`}
                  >
                    <Sun className="w-3 h-3 text-amber-600" />
                    <span>Light Luxury</span>
                  </button>
                </div>
              </div>

              {/* Page Format Selector */}
              <div className="p-2.5 rounded-2xl bg-zinc-900/80 border border-zinc-800 space-y-1.5">
                <div className="flex items-center gap-1.5 text-[11px] font-bold text-zinc-300">
                  <Globe className="w-3.5 h-3.5 text-amber-400" />
                  <span>مقاس الورق (صفحة واحدة):</span>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setPageFormat('a4')}
                    className={`min-h-[34px] px-2 py-1 rounded-lg text-[10.5px] font-black transition-all cursor-pointer border ${
                      pageFormat === 'a4'
                        ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                        : 'bg-zinc-800/70 border-transparent text-zinc-400 hover:text-white'
                    }`}
                  >
                    A4 (210×297mm)
                  </button>
                  <button
                    type="button"
                    onClick={() => setPageFormat('a5')}
                    className={`min-h-[34px] px-2 py-1 rounded-lg text-[10.5px] font-black transition-all cursor-pointer border ${
                      pageFormat === 'a5'
                        ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                        : 'bg-zinc-800/70 border-transparent text-zinc-400 hover:text-white'
                    }`}
                  >
                    A5 (148×210mm)
                  </button>
                </div>
              </div>
            </div>

            {/* Collapsible Configurable Social & Wi-Fi Settings + Admin Warning Strip */}
            <div className="rounded-xl bg-zinc-900/60 border border-zinc-800/80 overflow-hidden">
              <button
                type="button"
                onClick={() => setShowSettings((prev) => !prev)}
                className="w-full px-3 py-2 flex items-center justify-between gap-2 text-[11px] font-bold text-zinc-200 hover:bg-zinc-800/50 transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-1.5 min-w-0">
                  <Settings2 className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span className="truncate">إعدادات Wi-Fi وحسابات التواصل الاجتماعي</span>
                  {configWarnings.length > 0 && (
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-amber-500/15 border border-amber-400/40 text-amber-300 text-[9.5px] font-bold shrink-0">
                      <AlertTriangle className="w-3 h-3 shrink-0" />
                      {configWarnings.length}
                    </span>
                  )}
                </span>
                {showSettings ? (
                  <ChevronUp className="w-4 h-4 text-zinc-400 shrink-0" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-zinc-400 shrink-0" />
                )}
              </button>

              {!showSettings && configWarnings.length > 0 && (
                <div className="px-3 pb-2 flex items-start gap-1.5 text-[10px] text-amber-300/90 leading-snug">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                  <span>{configWarnings[0]}</span>
                </div>
              )}

              {showSettings && (
                <div className="px-3 pb-3 pt-1 space-y-2 border-t border-zinc-800/70">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    <label className="space-y-1">
                      <span className="flex items-center gap-1 text-[10px] font-bold text-zinc-400">
                        <Wifi className="w-3 h-3 text-amber-400" />
                        <span>Wi-Fi SSID</span>
                      </span>
                      <input
                        type="text"
                        dir="ltr"
                        value={wifiSsid}
                        onChange={(e) => setWifiSsid(e.target.value)}
                        placeholder="Salon Wi-Fi Name"
                        className="w-full bg-zinc-950/70 border border-zinc-800 focus:border-amber-400/70 rounded-lg px-2.5 py-1.5 text-[11px] font-mono text-white placeholder:text-zinc-500 outline-none"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="flex items-center gap-1 text-[10px] font-bold text-zinc-400">
                        <Wifi className="w-3 h-3 text-amber-400" />
                        <span>Wi-Fi Password</span>
                      </span>
                      <input
                        type="text"
                        dir="ltr"
                        value={wifiPassword}
                        onChange={(e) => setWifiPassword(e.target.value)}
                        placeholder="اتركه فارغاً للشبكة المفتوحة"
                        className="w-full bg-zinc-950/70 border border-zinc-800 focus:border-amber-400/70 rounded-lg px-2.5 py-1.5 text-[11px] font-mono text-white placeholder:text-zinc-500 outline-none"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="flex items-center gap-1 text-[10px] font-bold text-zinc-400">
                        <Music2 className="w-3 h-3 text-amber-400" />
                        <span>TikTok (اختياري)</span>
                      </span>
                      <input
                        type="text"
                        dir="ltr"
                        value={tiktokHandle}
                        onChange={(e) => setTiktokHandle(e.target.value)}
                        placeholder="@your_tiktok"
                        className="w-full bg-zinc-950/70 border border-zinc-800 focus:border-amber-400/70 rounded-lg px-2.5 py-1.5 text-[11px] font-mono text-white placeholder:text-zinc-500 outline-none"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="flex items-center gap-1 text-[10px] font-bold text-zinc-400">
                        <Instagram className="w-3 h-3 text-amber-400" />
                        <span>Instagram</span>
                      </span>
                      <input
                        type="text"
                        dir="ltr"
                        value={instagramHandle}
                        onChange={(e) => setInstagramHandle(e.target.value)}
                        placeholder="@SalonBoumlik"
                        className="w-full bg-zinc-950/70 border border-zinc-800 focus:border-amber-400/70 rounded-lg px-2.5 py-1.5 text-[11px] font-mono text-white placeholder:text-zinc-500 outline-none"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="flex items-center gap-1 text-[10px] font-bold text-zinc-400">
                        <Facebook className="w-3 h-3 text-amber-400" />
                        <span>Facebook</span>
                      </span>
                      <input
                        type="text"
                        dir="ltr"
                        value={facebookHandle}
                        onChange={(e) => setFacebookHandle(e.target.value)}
                        placeholder="SalonBoumlik"
                        className="w-full bg-zinc-950/70 border border-zinc-800 focus:border-amber-400/70 rounded-lg px-2.5 py-1.5 text-[11px] font-mono text-white placeholder:text-zinc-500 outline-none"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="flex items-center gap-1 text-[10px] font-bold text-zinc-400">
                        <Landmark className="w-3 h-3 text-amber-400" />
                        <span>
                          {pickLang(lang, {
                            ar: 'البنك في QR الطباعة (A4)',
                            fr: 'Banque du QR (A4)',
                          })}
                        </span>
                      </span>
                      <select
                        value={activeMenuBank.id}
                        onChange={(e) => setSelectedBankId(e.target.value)}
                        className="w-full bg-zinc-950/70 border border-zinc-800 focus:border-amber-400/70 rounded-lg px-2.5 py-1.5 text-[11px] font-bold text-white outline-none"
                      >
                        {enabledBanks.map((bank) => (
                          <option key={bank.id} value={bank.id} className="bg-zinc-950 text-white">
                            {bank.name} ({bank.shortLabel})
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>

                  {configWarnings.length > 0 && (
                    <div className="rounded-lg bg-amber-500/10 border border-amber-400/35 px-2.5 py-2 space-y-1">
                      {configWarnings.map((w, idx) => (
                        <div
                          key={idx}
                          className="flex items-start gap-1.5 text-[10px] text-amber-200 leading-snug"
                        >
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                          <span>{w}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Live Luxury Preview Sheet (#printable-price-menu) */}
            <div className="p-2.5 sm:p-4 rounded-2xl bg-[#07080B] border border-amber-500/20 flex justify-center">
              <div
                id="printable-price-menu"
                dir={isRtl ? 'rtl' : 'ltr'}
                className={`w-full max-w-[680px] rounded-2xl border-2 border-[#D4AF37] p-4 sm:p-6 relative overflow-hidden transition-colors duration-200 ${
                  isLight
                    ? 'bg-[#FAF8F4] text-slate-900 shadow-xl'
                    : 'bg-[#090A0E] text-white shadow-2xl'
                }`}
              >
                {/* Inner Decorative Frame */}
                <div
                  className={`absolute inset-2 rounded-xl border pointer-events-none ${
                    isLight ? 'border-[#B45309]/30' : 'border-[#D4AF37]/35'
                  }`}
                />
                <span className="absolute top-2.5 left-2.5 w-1.5 h-1.5 bg-[#D4AF37] rotate-45 pointer-events-none" />
                <span className="absolute top-2.5 right-2.5 w-1.5 h-1.5 bg-[#D4AF37] rotate-45 pointer-events-none" />
                <span className="absolute bottom-2.5 left-2.5 w-1.5 h-1.5 bg-[#D4AF37] rotate-45 pointer-events-none" />
                <span className="absolute bottom-2.5 right-2.5 w-1.5 h-1.5 bg-[#D4AF37] rotate-45 pointer-events-none" />

                <div className="relative z-10 space-y-4">
                  {/* Brand Header */}
                  <div className="flex flex-col items-center text-center">
                    <div
                      className={`px-3.5 py-1.5 rounded-xl border flex items-center justify-center ${
                        isLight
                          ? 'bg-white border-[#D4AF37]/60 shadow-xs'
                          : 'bg-[#FAF9F6] border-[#D4AF37] shadow-sm'
                      }`}
                    >
                      <img
                        src={
                          OFFICIAL_SALON_BOUMLIK_BRAND_ASSETS.officialLogoTransparentPng ||
                          SALON_INFO.media.logoClean
                        }
                        alt="Salon Boumlik"
                        className="h-9 sm:h-11 w-auto object-contain select-none"
                      />
                    </div>
                    <div
                      dir="ltr"
                      className={`mt-1.5 text-[9.5px] sm:text-[10px] font-bold tracking-[0.2em] uppercase [unicode-bidi:isolate] ${
                        isLight ? 'text-amber-900' : 'text-[#C5A880]'
                      }`}
                    >
                      TAROUDANT • SALON BOUMLIK
                    </div>
                    <h4
                      className={`mt-1.5 text-lg sm:text-xl font-black leading-tight ${
                        isLight ? 'text-slate-900' : 'text-white'
                      }`}
                    >
                      {menuLang === 'ar'
                        ? 'لائحة الأسعار والخدمات'
                        : menuLang === 'fr'
                        ? 'TARIFS & PRESTATIONS'
                        : 'لائحة الأسعار والخدمات • TARIFS & SERVICES'}
                    </h4>
                    <p
                      className={`text-[10px] sm:text-[11px] font-semibold mt-0.5 ${
                        isLight ? 'text-slate-600' : 'text-zinc-400'
                      }`}
                    >
                      {menuLang === 'ar'
                        ? 'خدمات حلاقة وعناية رجالية احترافية • تارودانت'
                        : menuLang === 'fr'
                        ? 'Soins & Coiffure exclusivement masculins • Taroudant'
                        : 'خدمات حلاقة وعناية رجالية • Coiffure & Soins Masculins'}
                    </p>
                  </div>

                  {/* Two-Column Balanced Service Categories Grid (+ Payment & Comfort Card under Protein) */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-start">
                    <div className="space-y-2.5">
                      {(isRtl ? rightCats : leftCats).map(renderCategoryCard)}
                    </div>
                    <div className="space-y-2.5">
                      {(isRtl ? leftCats : rightCats).map(renderCategoryCard)}
                    </div>
                  </div>

                  {/* Compact Refined Loyalty & Appointments Strip */}
                  <div
                    className={`rounded-xl px-3 py-2 border text-center ${
                      isLight
                        ? 'bg-[#D4AF37]/12 border-[#D4AF37] text-amber-950'
                        : 'bg-[#D4AF37]/12 border-[#D4AF37]/80 text-white'
                    }`}
                  >
                    <div
                      className={`text-[11px] font-black ${
                        isLight ? 'text-amber-900' : 'text-[#F5D77F]'
                      }`}
                    >
                      {menuLang === 'ar'
                        ? '★ برنامج الوفاء والمواعيد'
                        : menuLang === 'fr'
                        ? '★ PROGRAMME FIDÉLITÉ & RENDEZ-VOUS'
                        : '★ برنامج الوفاء والمواعيد • FIDÉLITÉ & RENDEZ-VOUS'}
                    </div>
                    <div
                      className={`text-[9.5px] mt-0.5 leading-snug ${
                        isLight ? 'text-slate-700' : 'text-zinc-300'
                      }`}
                    >
                      {menuLang === 'ar'
                        ? 'اجمع زياراتك واختر عند بلوغ المكافأة: الاستفادة من الهدية أو الاحتفاظ بالنقط • حجز مسبق سريع بدون انتظار'
                        : menuLang === 'fr'
                        ? 'Cumulez vos visites : réclamez votre cadeau ou gardez vos points • Réservation rapide sans attente'
                        : 'اجمع زياراتك: هدية أو الاحتفاظ بالنقط • Réclamez votre cadeau ou gardez vos points • Sans attente'}
                    </div>
                  </div>

                  {/* Active Packs / Bundles */}
                  {menuData.bundles.length > 0 && (
                    <div
                      className={`rounded-xl p-2.5 border ${
                        isLight
                          ? 'bg-white/95 border-[#D4AF37]'
                          : 'bg-[#12141E]/90 border-[#D4AF37]/75'
                      }`}
                    >
                      <div
                        className={`text-center text-[11px] font-black mb-2 ${
                          isLight ? 'text-amber-900' : 'text-[#F5D77F]'
                        }`}
                      >
                        {menuLang === 'ar'
                          ? '★ الباقات الخاصة والعروض المجمعة'
                          : menuLang === 'fr'
                          ? '★ PACKS & OFFRES SPÉCIALES'
                          : '★ الباقات الخاصة والعروض • PACKS & OFFRES'}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        {menuData.bundles.slice(0, 6).map((bundle) => (
                          <div
                            key={bundle.id}
                            className={`px-2.5 py-1.5 rounded-lg flex items-center justify-between gap-2 text-[10px] border ${
                              isLight
                                ? 'bg-[#D4AF37]/10 border-[#B45309]/25 text-slate-900'
                                : 'bg-[#D4AF37]/10 border-[#D4AF37]/25 text-white'
                            }`}
                          >
                            <span className="font-bold truncate">
                              {menuLang === 'fr' ? bundle.labelFr : bundle.labelAr}
                            </span>
                            <span
                              dir={menuLang === 'ar' ? 'rtl' : 'ltr'}
                              className={`font-mono font-black shrink-0 [unicode-bidi:isolate] ${
                                isLight ? 'text-amber-900' : 'text-[#F5D77F]'
                              }`}
                            >
                              {menuLang === 'ar'
                                ? `${bundle.bundlePriceMAD} درهم`
                                : `${bundle.bundlePriceMAD} MAD`}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Social Media Strip (synced with Site & Brand Studio, overflow-safe up to 6 entries) */}
                  <div
                    dir="ltr"
                    className={`rounded-xl px-2.5 py-2 border flex flex-wrap items-center justify-around gap-x-3 gap-y-1.5 overflow-hidden ${
                      isLight
                        ? 'bg-white/90 border-[#B45309]/25 text-slate-800'
                        : 'bg-[#12141E]/85 border-[#D4AF37]/25 text-zinc-100'
                    }`}
                  >
                    {menuData.social.items && menuData.social.items.length > 0 ? (
                      menuData.social.items.slice(0, 6).map((item) => {
                        const displayVal =
                          item.handle?.trim() ||
                          (item.platform === 'whatsapp' ? menuData.social.whatsappDisplay : '') ||
                          item.url.replace(/^https?:\/\/(?:www\.)?/i, '').replace(/\/$/, '') ||
                          item.label;
                        return (
                          <div
                            key={item.id}
                            className="inline-flex items-center gap-1.5 text-[10px] font-bold min-w-0 max-w-full"
                          >
                            {resolveSocialIcon(item.platform, item.url, item.iconUrl, {
                              className: 'w-3.5 h-3.5 text-[#D4AF37] shrink-0',
                              label: item.label,
                            })}
                            <span className="font-mono truncate max-w-[140px] [unicode-bidi:isolate]">
                              {displayVal}
                            </span>
                          </div>
                        );
                      })
                    ) : (
                      <>
                        {menuData.social.instagramHandle && (
                          <div className="inline-flex items-center gap-1.5 text-[10px] font-bold">
                            <Instagram className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
                            <span className="font-mono [unicode-bidi:isolate]">
                              {menuData.social.instagramHandle}
                            </span>
                          </div>
                        )}
                        {menuData.social.facebookHandle && (
                          <div className="inline-flex items-center gap-1.5 text-[10px] font-bold">
                            <Facebook className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
                            <span className="font-mono [unicode-bidi:isolate]">
                              {menuData.social.facebookHandle}
                            </span>
                          </div>
                        )}
                        {menuData.social.tiktokHandle && (
                          <div className="inline-flex items-center gap-1.5 text-[10px] font-bold">
                            <Music2 className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
                            <span className="font-mono [unicode-bidi:isolate]">
                              {menuData.social.tiktokHandle}
                            </span>
                          </div>
                        )}
                        <div className="inline-flex items-center gap-1.5 text-[10px] font-bold">
                          <MessageCircle className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
                          <span dir="ltr" className="font-mono [unicode-bidi:isolate]">
                            {PRICE_MENU_PHONE_LTR}
                          </span>
                        </div>
                      </>
                    )}
                  </div>

                  {/* Footer: Info Header (Maps cue + +1px Hours + LTR Phone) + 3 Equal-Height QR Cards */}
                  <div
                    className={`rounded-xl p-3 border space-y-3 ${
                      isLight
                        ? 'bg-white border-[#B45309]/35'
                        : 'bg-[#10121A] border-[#D4AF37]/45'
                    }`}
                  >
                    {/* Salon Info Header Row */}
                    <div
                      className={`pb-2.5 border-b text-center space-y-1.5 ${
                        isLight ? 'border-[#B45309]/20' : 'border-[#D4AF37]/25'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5">
                        <span
                          className={`text-xs sm:text-[13px] font-black ${
                            isLight ? 'text-slate-900' : 'text-white'
                          }`}
                        >
                          {menuLang === 'ar'
                            ? 'صالون بومليك — تارودانت'
                            : menuLang === 'fr'
                            ? 'Salon Boumlik — Taroudant'
                            : 'صالون بومليك • SALON BOUMLIK'}
                        </span>
                        <span
                          dir="ltr"
                          className={`px-2.5 py-0.5 rounded-lg font-mono font-black text-[11px] border [unicode-bidi:isolate] ${
                            isLight
                              ? 'bg-[#FAF3DF] border-[#D4AF37] text-amber-950'
                              : 'bg-[#D4AF37]/15 border-[#D4AF37] text-[#F5D77F]'
                          }`}
                        >
                          {PRICE_MENU_PHONE_LTR}
                        </span>
                        <span
                          dir="ltr"
                          className={`px-2 py-0.5 rounded-lg font-mono font-bold text-[10px] border [unicode-bidi:isolate] ${
                            isLight
                              ? 'bg-[#FAF8F4] border-[#B45309]/30 text-slate-900'
                              : 'bg-[#161924] border-[#D4AF37]/40 text-white'
                          }`}
                        >
                          {menuData.displayUrl}
                        </span>
                      </div>

                      <div
                        className={`inline-flex flex-wrap items-center justify-center gap-1 text-[9.5px] leading-snug ${
                          isLight ? 'text-slate-600' : 'text-zinc-300'
                        }`}
                      >
                        <MapPin className="w-3 h-3 text-[#D4AF37] shrink-0" />
                        <span>
                          {menuLang === 'fr' ? menuData.addressFr : menuData.addressAr}
                        </span>
                        {menuLang === 'bilingual' && (
                          <span dir="ltr" className="opacity-85 [unicode-bidi:isolate]">
                            • {menuData.addressFr}
                          </span>
                        )}
                        <span
                          dir="ltr"
                          className={`font-semibold [unicode-bidi:isolate] ${
                            isLight ? 'text-amber-800' : 'text-[#F5D77F]'
                          }`}
                        >
                          • Google Maps: Salon Boumlik
                        </span>
                      </div>

                      <div
                        className={`text-[10.5px] font-bold leading-snug ${
                          isLight ? 'text-slate-800' : 'text-zinc-100'
                        }`}
                      >
                        {menuLang === 'fr' ? menuData.hoursFr : menuData.hoursAr}
                      </div>
                    </div>

                    {/* 3 Equal-Height Framed QR Cards (Booking | CIH Bank | Wi-Fi) */}
                    <div
                      className={`grid grid-cols-1 gap-2.5 items-stretch ${
                        menuData.wifi ? 'sm:grid-cols-3' : 'sm:grid-cols-2'
                      }`}
                    >
                      {/* Card 1: Main Booking QR */}
                      <div
                        className={`rounded-xl p-2.5 border flex flex-col items-center justify-between gap-1.5 w-full ${
                          isLight
                            ? 'bg-[#FAF8F4] border-[#D4AF37]'
                            : 'bg-[#141722] border-[#D4AF37]/80'
                        }`}
                      >
                        <div
                          className={`text-[9.5px] font-black text-center whitespace-nowrap ${
                            isLight ? 'text-amber-900' : 'text-[#F5D77F]'
                          }`}
                        >
                          حجز المواعيد • Scan to Book
                        </div>
                        <div className="w-24 h-24 rounded-xl bg-white p-1.5 border border-[#D4AF37] flex items-center justify-center shrink-0">
                          <LiveBrandedQr
                            payload={menuData.bookingUrl}
                            kind="booking"
                            alt="Salon Boumlik Booking QR"
                            pixelSize={480}
                            quietModules={1}
                          />
                        </div>
                        <div className="text-center leading-tight">
                          <span
                            dir="ltr"
                            className={`block text-[8.5px] font-mono font-bold [unicode-bidi:isolate] ${
                              isLight ? 'text-slate-900' : 'text-white'
                            }`}
                          >
                            {menuData.displayUrl}
                          </span>
                          <span
                            className={`block text-[8px] ${
                              isLight ? 'text-slate-500' : 'text-zinc-400'
                            }`}
                          >
                            امسح للحجز المباشر
                          </span>
                        </div>
                      </div>

                      {/* Card 2: Selected Bank QR (pure white quiet zone) */}
                      <div
                        className={`rounded-xl p-2.5 border flex flex-col items-center justify-between gap-1.5 w-full ${
                          isLight
                            ? 'bg-[#FAF8F4] border-[#D4AF37]'
                            : 'bg-[#141722] border-[#D4AF37]/80'
                        }`}
                      >
                        <div
                          className={`inline-flex items-center gap-1 text-[9.5px] font-black text-center whitespace-nowrap ${
                            isLight ? 'text-amber-900' : 'text-[#F5D77F]'
                          }`}
                        >
                          <Landmark className="w-3 h-3 shrink-0" />
                          <span>{menuData.cih.bankName || 'CIH Bank'} • دفع سريع / QR</span>
                        </div>
                        <div className="w-24 h-24 rounded-xl bg-white p-1.5 border border-[#D4AF37] flex items-center justify-center shrink-0">
                          {menuData.cih.qrImageSrc ? (
                            <img
                              src={menuData.cih.qrImageSrc}
                              alt={`Salon Boumlik ${menuData.cih.bankName || 'CIH Bank'} QR`}
                              className="w-full h-full object-contain select-none"
                            />
                          ) : (
                            <div dir="ltr" className="text-center text-slate-900 leading-tight px-1">
                              <span className="block text-[11px] font-black uppercase">
                                {menuData.cih.bankShortLabel || menuData.cih.bankName || 'BANK'}
                              </span>
                              <span className="block text-[8px] font-mono font-bold text-slate-600 mt-0.5">
                                QR / RIB
                              </span>
                            </div>
                          )}
                        </div>
                        <div
                          dir="ltr"
                          className={`text-[8.5px] font-mono font-bold text-center leading-tight [unicode-bidi:isolate] ${
                            isLight ? 'text-slate-900' : 'text-white'
                          }`}
                        >
                          <span className="block truncate max-w-[155px]">
                            {menuData.cih.accountNumber || menuData.cih.bankName || 'CIH Bank'}
                          </span>
                          <span
                            className={`block text-[7.5px] font-sans ${
                              isLight ? 'text-slate-500' : 'text-zinc-400'
                            }`}
                          >
                            {menuData.cih.accountHolder}
                          </span>
                        </div>
                      </div>

                      {/* Card 3: Salon Wi-Fi QR */}
                      {menuData.wifi && (
                        <div
                          className={`rounded-xl p-2.5 border flex flex-col items-center justify-between gap-1.5 w-full ${
                            isLight
                              ? 'bg-[#FAF8F4] border-[#D4AF37]'
                              : 'bg-[#141722] border-[#D4AF37]/80'
                          }`}
                        >
                          <div
                            className={`inline-flex items-center gap-1 text-[9.5px] font-black whitespace-nowrap ${
                              isLight ? 'text-amber-900' : 'text-[#F5D77F]'
                            }`}
                          >
                            <Wifi className="w-3 h-3 shrink-0" />
                            <span>Wi-Fi الصالون • Free Wi-Fi</span>
                          </div>
                          <div className="w-24 h-24 rounded-xl bg-white p-1.5 border border-[#D4AF37] flex items-center justify-center shrink-0">
                            <LiveBrandedQr
                              payload={menuData.wifi.qrUri}
                              kind="wifi"
                              alt="Salon Boumlik Wi-Fi QR"
                              pixelSize={420}
                              quietModules={1}
                            />
                          </div>
                          <div
                            dir="ltr"
                            className={`text-[8.5px] font-mono font-bold text-center leading-tight [unicode-bidi:isolate] ${
                              isLight ? 'text-slate-900' : 'text-white'
                            }`}
                          >
                            <span className="block truncate max-w-[155px]">
                              SSID: {menuData.wifi.ssid}
                            </span>
                            <span
                              className={`block text-[7.5px] ${
                                isLight ? 'text-slate-500' : 'text-zinc-400'
                              }`}
                            >
                              {menuData.wifi.password
                                ? `PASS: ${menuData.wifi.password} • ${menuData.wifi.security}`
                                : menuData.wifi.security}
                            </span>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Action Buttons: 1-Page PDF + 300 DPI PNG + Copy Booking Link */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <button
                type="button"
                disabled={downloadingPdf}
                onClick={handleDownloadPdf}
                className="min-h-[44px] px-3.5 py-2 rounded-xl bg-gradient-to-r from-amber-600 via-amber-500 to-yellow-500 hover:from-amber-500 hover:to-yellow-400 text-zinc-950 font-black text-xs flex items-center justify-center gap-2 shadow-lg shadow-amber-500/20 cursor-pointer disabled:opacity-60 transition-transform active:scale-[0.98]"
              >
                {downloadingPdf ? (
                  <RefreshCw className="w-4 h-4 animate-spin" />
                ) : (
                  <FileDown className="w-4 h-4" />
                )}
                <span>
                  {pickLang(lang, {
                    ar: `تحميل PDF صفحة واحدة (${pageFormat.toUpperCase()})`,
                    fr: `Télécharger PDF 1 page (${pageFormat.toUpperCase()})`,
                    amz: `ⴰⴳⵎ PDF ⵜⴰⵙⵏⴰ ⵢⴰⵜ (${pageFormat.toUpperCase()})`,
                    en: `Download 1-Page PDF (${pageFormat.toUpperCase()})`,
                    es: `PDF 1 página (${pageFormat.toUpperCase()})`,
                    zh: `下载单页 PDF (${pageFormat.toUpperCase()})`,
                    pt: `PDF 1 página (${pageFormat.toUpperCase()})`,
                    de: `1-Seiten-PDF (${pageFormat.toUpperCase()})`,
                    hi: `1-पेज PDF डाउनलोड (${pageFormat.toUpperCase()})`,
                  })}
                </span>
              </button>

              <button
                type="button"
                disabled={downloadingPng}
                onClick={handleDownloadPng}
                className="min-h-[44px] px-3.5 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 border border-amber-500/35 text-white font-bold text-xs flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 transition-colors"
              >
                {downloadingPng ? (
                  <RefreshCw className="w-4 h-4 text-amber-400 animate-spin" />
                ) : (
                  <Download className="w-4 h-4 text-amber-400" />
                )}
                <span>
                  {pickLang(lang, {
                    ar: `تحميل PNG بدقة 300 DPI (${pageFormat.toUpperCase()})`,
                    fr: `PNG Haute Définition 300 DPI (${pageFormat.toUpperCase()})`,
                    amz: `ⴰⴳⵎ PNG 300 DPI (${pageFormat.toUpperCase()})`,
                    en: `Download 300 DPI PNG (${pageFormat.toUpperCase()})`,
                    es: `Descargar PNG 300 DPI (${pageFormat.toUpperCase()})`,
                    zh: `下载 300 DPI 图片 (${pageFormat.toUpperCase()})`,
                    pt: `Transferir PNG 300 DPI (${pageFormat.toUpperCase()})`,
                    de: `300-DPI-PNG (${pageFormat.toUpperCase()})`,
                    hi: `300 DPI PNG डाउनलोड (${pageFormat.toUpperCase()})`,
                  })}
                </span>
              </button>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleCopyBookingLink}
                  className="flex-1 min-h-[44px] px-3 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-200 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  {copied ? (
                    <Check className="w-4 h-4 text-emerald-400" />
                  ) : (
                    <Copy className="w-4 h-4 text-amber-400" />
                  )}
                  <span>{copied ? 'تم النسخ' : 'نسخ الرابط'}</span>
                </button>
                <a
                  href={menuData.bookingUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  title="معاينة رابط الحجز العام"
                  className="min-h-[44px] px-3 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-300 hover:text-white flex items-center justify-center cursor-pointer transition-colors"
                >
                  <ExternalLink className="w-4 h-4 text-amber-400" />
                </a>
              </div>
            </div>
          </div>
        </div>
      </div>
    </ModalPortal>
  );
};
