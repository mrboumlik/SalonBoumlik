import React, { useState } from 'react';
import { AnimatePresence, motion, MotionConfig } from 'motion/react';
import {
  Scissors,
  Sparkles,
  Check,
  Plus,
  Trash2,
  ShoppingCart,
  Tag,
  Clock,
  ArrowRight,
  Award,
  Lock,
  Unlock,
  Gift,
  ChevronDown,
  ChevronUp,
  Zap,
  X,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import {
  BASE_SERVICES,
  COLOR_LABELS,
  COVERAGE_LABELS,
  ServiceDefinition,
  calculateCartPricing,
  formatServicePriceLabel,
  getGiftLabel,
  resolveDisplayServicePrice,
} from '../utils/pricingEngine';
import {
  getEffectiveBundlesForBarber,
  getEffectiveStandaloneNoWaitRules,
  getEffectiveUpsellConfig,
  getVisibleBaseServices,
  resolveEffectiveServicePrices,
  useShopPricingConfig,
} from '../utils/shopPricingStore';
import { getServiceLoyaltyPoints, useLoyaltyConfig } from '../utils/loyaltyConfigStore';
import { HairColorConfig, PricingEngineResult } from '../types';
import { formatDurationMinutes, getCurrencyBadgeLabel, getCurrencyName, pickLang } from '../utils/i18n';
import { BidiToken } from './BidiToken';

interface ServicesSectionProps {
  selectedIds: string[];
  onToggleServiceId: (id: string) => void;
  onSetServiceIds?: (ids: string[]) => void;
  colorConfig: HairColorConfig;
  onChangeColorConfig: (cfg: HairColorConfig) => void;
  proteinPrice: number;
  onChangeProteinPrice: (price: number) => void;
  pricingResult: PricingEngineResult;
  proteinGiftServiceId?: string;
  onSwapProteinGift?: (newServiceId: string) => void;
  onRemoveProteinGift?: () => void;
  onRestoreProteinGift?: () => void;
  noWaitRequested?: boolean;
  onToggleNoWaitRequested?: () => void;
  onProceedToBooking: () => void;
}

export const ServicesSection: React.FC<ServicesSectionProps> = ({
  selectedIds,
  onToggleServiceId,
  onSetServiceIds,
  colorConfig,
  onChangeColorConfig,
  proteinPrice,
  onChangeProteinPrice,
  pricingResult,
  proteinGiftServiceId = 'haircut',
  onSwapProteinGift,
  onRemoveProteinGift,
  onRestoreProteinGift,
  noWaitRequested = true,
  onToggleNoWaitRequested,
  onProceedToBooking,
}) => {
  const { lang } = useLanguage();
  const shopPricingConfig = useShopPricingConfig();
  const loyaltyConfig = useLoyaltyConfig();
  const [activeCategory, setActiveCategory] = useState<string>('all');
  const [onlyStaffFavorites, setOnlyStaffFavorites] = useState<boolean>(false);
  const [isSummaryExpanded, setIsSummaryExpanded] = useState<boolean>(false);
  const [expandedDescIds, setExpandedDescIds] = useState<Record<string, boolean>>({});
  const [isDiscountsExpanded, setIsDiscountsExpanded] = useState<boolean>(false);

  const nowLocal = new Date();
  const todayLocalStr = `${nowLocal.getFullYear()}-${String(nowLocal.getMonth() + 1).padStart(2, '0')}-${String(nowLocal.getDate()).padStart(2, '0')}`;
  const resolvedTodayPricing = resolveEffectiveServicePrices({
    dateStr: todayLocalStr,
    shopConfig: shopPricingConfig,
  });

  const visibleBaseServices = getVisibleBaseServices(shopPricingConfig);
  const staffFavoritesCount = visibleBaseServices.filter((s) => Boolean(s.staffFavorite)).length;
  const standaloneRules = getEffectiveStandaloneNoWaitRules(shopPricingConfig);
  const upsellConfig = getEffectiveUpsellConfig(shopPricingConfig);

  const categories = [
    {
      id: 'all',
      label: {
        fr: 'Tous les Services',
        ar: 'جميع الخدمات',
        en: 'All Services',
        amz: 'ⵎⴰⵕⵕⴰ ⵉⵎⵓⵙⵙⵓⵜⵏ',
        es: 'Todos los servicios',
        zh: '全部服务',
        pt: 'Todos os Serviços',
        de: 'Alle Leistungen',
        hi: 'सभी सेवाएं',
      },
    },
    {
      id: 'haircut',
      label: {
        fr: 'Cheveux & Coiffage',
        ar: 'الشعر والتصفيف',
        en: 'Hair & Styling',
        amz: 'ⵓⵣⵣⴰⵔ',
        es: 'Cabello y peinado',
        zh: '美发造型',
        pt: 'Cabelo & Estilo',
        de: 'Haar & Styling',
        hi: 'बाल और स्टाइलिंग',
      },
    },
    {
      id: 'beard',
      label: {
        fr: 'Barbe & Rasage',
        ar: 'اللحية والشارب',
        en: 'Beard & Shave',
        amz: 'ⵜⴰⵎⴰⵔⵜ',
        es: 'Barba y afeitado',
        zh: '胡须与剃须',
        pt: 'Barba & Navalha',
        de: 'Bart & Rasur',
        hi: 'दाढ़ी और शेव',
      },
    },
    {
      id: 'facial',
      label: {
        fr: 'Soins Visage',
        ar: 'العناية بالوجه',
        en: 'Facial Care',
        amz: 'ⵓⴷⵎ',
        es: 'Cuidado facial',
        zh: '面部护理',
        pt: 'Cuidados Faciais',
        de: 'Gesichtspflege',
        hi: 'फेशियल केयर',
      },
    },
    {
      id: 'treatments',
      label: {
        fr: 'Kératine & Soins',
        ar: 'البروتين والعلاجات',
        en: 'Keratin & Treatments',
        amz: 'ⴰⵙⵓⵊⵊⵉ',
        es: 'Tratamientos',
        zh: '角蛋白护理',
        pt: 'Queratina & Tratamentos',
        de: 'Keratin & Pflege',
        hi: 'केराटिन व ट्रीटमेंट',
      },
    },
    {
      id: 'color',
      label: {
        fr: 'Colorations',
        ar: 'الصباغة والألوان',
        en: 'Hair Coloring',
        amz: 'ⴰⴽⵍⵓ',
        es: 'Coloración',
        zh: '染发服务',
        pt: 'Coloração',
        de: 'Haarfarbe',
        hi: 'हेयर कलरिंग',
      },
    },
  ];

  const filteredServices = visibleBaseServices.filter((s) => {
    if (onlyStaffFavorites && !s.staffFavorite) return false;
    if (activeCategory === 'all') return true;
    if (activeCategory === 'haircut') return s.category === 'haircut' || s.category === 'wash';
    if (activeCategory === 'beard') return s.category === 'beard';
    if (activeCategory === 'facial') return s.category === 'facial';
    if (activeCategory === 'treatments') return s.category === 'protein' || s.category === 'relaxing';
    if (activeCategory === 'color') return s.category === 'color';
    return true;
  });

  const staffFavoriteToggleLabel = pickLang(lang, {
    ar: 'توصيات الحلاقين',
    fr: 'Favoris de l’équipe',
    en: 'Staff Favorites',
    amz: 'ⵉⵙⵜⴰⵢⵏ ⵏ ⵉⵎⴽⵔⴰⴹⵏ',
    es: 'Favoritos del equipo',
    zh: '理发师推荐',
    pt: 'Favoritos da equipa',
    de: 'Team-Favoriten',
    hi: 'टीम की पसंद',
  });

  const staffFavoriteBadgeLabel = pickLang(lang, {
    ar: 'توصية الحلاقين',
    fr: 'Favori équipe',
    en: 'Staff Favorite',
    amz: 'ⴰⵙⵜⴰⵢ ⵏ ⵓⵙⴰⵍⵓⵏ',
    es: 'Recomendado',
    zh: '理发师力荐',
    pt: 'Favorito',
    de: 'Favorit',
    hi: 'पसंदीदा',
  });

  const ui = {
    badge: pickLang(lang, {
      fr: 'Tarifs Clairs & Remises Automatiques',
      ar: 'أسعار واضحة وتخفيضات الباقات التلقائية',
      en: 'Transparent Pricing & Live Bundle Savings',
      amz: 'ⴰⵜⵉⴳⵏ ⵉⴼⴰⵡⵏ ⴷ ⵉⵙⵙⵏⴼⵍⵏ',
      es: 'Precios claros y descuentos automáticos',
      zh: '透明定价与套餐自动优惠',
      pt: 'Preços claros e descontos automáticos',
      de: 'Klare Preise & Paket-Rabatte',
      hi: 'पारदर्शी मूल्य व ऑटो कॉम्बो बचत',
    }),
    title: pickLang(lang, {
      fr: 'Prestations & Panier Dynamique',
      ar: 'قائمة الخدمات والأثمنة',
      en: 'Barbershop Services & Live Cart',
      amz: 'ⵜⵉⵡⵓⵔⵉⵡⵉⵏ ⴷ ⵓⵇⵔⴰⴱ',
      es: 'Servicios y carrito interactivo',
      zh: '服务项目与实时购物车',
      pt: 'Serviços e Carrinho',
      de: 'Leistungen & Warenkorb',
      hi: 'सेवाएं और लाइव कार्ट',
    }),
    subtitle: pickLang(lang, {
      fr: 'Sélectionnez vos soins ou filtrez par « Favoris de l’équipe ». Remises combos calculées automatiquement.',
      ar: 'اختر الخدمات المناسبة لك أو فعّل زر «توصيات الحلاقين». تُحسب تخفيضات الباقات تلقائياً.',
      en: 'Select your grooming services or toggle Staff Favorites. Bundle savings calculate automatically.',
      amz: 'ⴼⵔⵏ ⵜⵉⵡⵓⵔⵉⵡⵉⵏ ⵏⵏⴽ ⵏⵖ ⵥⵕ ⵉⵙⵜⴰⵢⵏ ⵏ ⵉⵎⴽⵔⴰⴹⵏ. ⵜⵉⵙⵏⴼⴰⵍ ⵜⵜⵓⵃⵙⴰⴱⵏⵜ ⵙ ⵜⵉⵣⵣⵍⴰ.',
      es: 'Selecciona tus servicios o activa Favoritos del equipo. Descuentos automáticos.',
      zh: '选择所需护理服务或筛选「理发师推荐」，套餐折扣自动计算。',
      pt: 'Selecione os seus serviços ou filtre por favoritos. Descontos calculados automaticamente.',
      de: 'Wählen Sie Ihre Leistungen oder Team-Favoriten. Paket-Rabatte werden automatisch berechnet.',
      hi: 'अपनी सेवाएं चुनें या टीम की पसंद फ़िल्टर करें। कॉम्बो छूट अपने आप लागू होती है।',
    }),
    cartTitle: pickLang(lang, {
      fr: 'Votre Panier & Total Estimé',
      ar: 'سلة الخدمات المختارة',
      en: 'Your Grooming Cart',
      amz: 'ⴰⵇⵔⴰⴱ ⵏⵏⴽ',
      es: 'Tu cesta de servicios',
      zh: '已选服务清单',
      pt: 'O Seu Carrinho',
      de: 'Ihr Warenkorb',
      hi: 'आपकी चयनित सेवाएं',
    }),
    emptyCart: pickLang(lang, {
      fr: 'Aucun service sélectionné. Cliquez sur un soin pour l’ajouter.',
      ar: 'السلة فارغة. اضغط على أي خدمة لإضافتها.',
      en: 'No service added yet. Click any service to add.',
      amz: 'ⵓⵔⵜⴰ ⵜⴼⵔⵉⵏⴷ ⴰⵎⵢⴰ.',
      es: 'Ningún servicio seleccionado.',
      zh: '暂未选择服务，请点击任意项目添加。',
      pt: 'Nenhum serviço selecionado. Clique para adicionar.',
      de: 'Noch kein Service gewählt. Tippen Sie auf eine Leistung.',
      hi: 'अभी कोई सेवा नहीं चुनी गई। जोड़ने के लिए क्लिक करें।',
    }),
    proceedBtn: pickLang(lang, {
      fr: 'Valider et Choisir l’Heure',
      ar: 'تأكيد وحجز الموعد الآن',
      en: 'Proceed to Book Appointment',
      amz: 'ⵙⵙⴷⵓ ⴰⵙⵔⵓⵙ',
      es: 'Continuar con la reserva',
      zh: '确认并选择时间',
      pt: 'Confirmar e Escolher Hora',
      de: 'Weiter zur Terminwahl',
      hi: 'आगे बढ़ें और समय चुनें',
    }),
    savingsLabel: pickLang(lang, {
      fr: 'Économie Réalisée :',
      ar: 'إجمالي التوفير لك:',
      en: 'Total Savings:',
      amz: 'ⵜⵉⵙⵏⴼⴰⵍ:',
      es: 'Ahorro total:',
      zh: '总计节省:',
      pt: 'Poupança total:',
      de: 'Gesamtersparnis:',
      hi: 'कुल बचत:',
    }),
    totalLabel: pickLang(lang, {
      fr: 'Total à Payer :',
      ar: 'المجموع الإجمالي:',
      en: 'Total Amount:',
      amz: 'ⵜⵉⵖⵔⴰⴷ ⵎⴰⵕⵕⴰ:',
      es: 'Total a pagar:',
      zh: '应付总额:',
      pt: 'Total a pagar:',
      de: 'Gesamtbetrag:',
      hi: 'कुल राशि:',
    }),
  };

  const formatDuration = (mins: number) =>
    formatDurationMinutes(lang, mins, { compact: true });

  const totalEstimatedDuration = visibleBaseServices.filter((s) => selectedIds.includes(s.id)).reduce(
    (sum, s) => sum + (resolvedTodayPricing.durationMap[s.id] ?? s.durationMinutes),
    0
  );

  const haircutLivePrice = resolvedTodayPricing.priceMap['haircut'] ?? 25;
  const beardLivePrice = resolvedTodayPricing.priceMap['beard'] ?? 15;
  const hiddenSet = new Set(shopPricingConfig.hiddenServiceIds || []);
  const visibleSelectedIds = selectedIds.filter((id) => !hiddenSet.has(id));
  const serviceCartItems = pricingResult.items.filter((item) => item.serviceId !== 'no-wait-fee');
  const noWaitSummary = pricingResult.noWaitSummary;

  const activeSalonBundles = getEffectiveBundlesForBarber(shopPricingConfig);
  const haircutBeardBundle = activeSalonBundles.find(
    (b) =>
      b.active &&
      b.serviceIds.length === 2 &&
      b.serviceIds.includes('haircut') &&
      b.serviceIds.includes('beard')
  );
  const comboRegularSum = haircutLivePrice + beardLivePrice;
  const comboBundlePrice = haircutBeardBundle ? haircutBeardBundle.bundlePriceMAD : 35;
  const comboSavings = Math.max(0, comboRegularSum - comboBundlePrice);
  const isDefaultComboActive =
    !hiddenSet.has('haircut') &&
    !hiddenSet.has('beard') &&
    resolvedTodayPricing.activeSpecialRuleLabels.length === 0 &&
    Boolean(haircutBeardBundle) &&
    comboSavings > 0;

  // Dynamic +5 MAD Haircut -> Beard Upsell Preview
  const showHaircutBeardUpsell =
    upsellConfig.haircutBeardUpsellEnabled &&
    resolvedTodayPricing.activeSpecialRuleLabels.length === 0 &&
    visibleSelectedIds.length === 1 &&
    visibleSelectedIds[0] === 'haircut' &&
    !hiddenSet.has('beard');

  const beardUpsellPreview = showHaircutBeardUpsell
    ? calculateCartPricing({
        selectedIds: ['haircut', 'beard'],
        colorConfig,
        proteinPrice,
        lang,
        effectiveServicePrices: resolvedTodayPricing.priceMap,
        colorTierPrices: resolvedTodayPricing.colorTierPrices,
        hairColorLockedBySpecialRule: resolvedTodayPricing.hairColorLockedBySpecialRule,
        hiddenServiceIds: shopPricingConfig.hiddenServiceIds,
        serviceBundles: shopPricingConfig.serviceBundles,
        standaloneNoWaitRules: standaloneRules,
        noWaitRequested,
        proteinGiftServiceId,
      })
    : null;
  const beardUpsellDelta = beardUpsellPreview
    ? Math.max(0, beardUpsellPreview.finalTotal - pricingResult.finalTotal)
    : 5;

  // Dynamic Protein Free Gift Swap/Remove State
  const isProteinSelected = visibleSelectedIds.includes('protein');
  const showProteinGiftPanel =
    isProteinSelected &&
    upsellConfig.proteinFreeHaircutEnabled &&
    resolvedTodayPricing.activeSpecialRuleLabels.length === 0;
  const activeProteinGiftDef =
    proteinGiftServiceId !== 'removed'
      ? BASE_SERVICES.find((s) => s.id === proteinGiftServiceId)
      : undefined;
  const availableProteinSwapServices = (upsellConfig.proteinGiftSwapServiceIds ?? [])
    .map((id) => visibleBaseServices.find((s) => s.id === id))
    .filter((s): s is ServiceDefinition => Boolean(s) && s?.id !== 'protein');

  const handleClearSelection = () => {
    if (onSetServiceIds) {
      onSetServiceIds([]);
    } else {
      visibleSelectedIds.forEach((id) => onToggleServiceId(id));
    }
    if (onRestoreProteinGift) {
      // reset opt-out without forcing items back in
    }
  };

  return (
    <MotionConfig reducedMotion="user">
    <section
      id="services"
      className="py-8 sm:py-12 bg-[#FAF9F6] dark:bg-[#0B0C10] text-slate-900 dark:text-white relative transition-colors"
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Section Header */}
        <div className="text-center max-w-3xl mx-auto mb-8">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-lg bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 text-xs font-bold text-amber-700 dark:text-amber-400 mb-3 shadow-2xs">
            <Tag className="w-3.5 h-3.5" />
            <span>{ui.badge}</span>
          </div>

          <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-slate-900 dark:text-white font-display">
            {ui.title}
          </h2>

          <p className="mt-2 text-xs sm:text-sm text-stone-600 dark:text-zinc-400 leading-relaxed">
            {ui.subtitle}
          </p>
          <div className="mt-2.5 flex justify-center">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-stone-100 dark:bg-zinc-900 border border-stone-200/80 dark:border-zinc-800 text-[11px] font-semibold text-stone-600 dark:text-zinc-400">
              <span dir="ltr" className="font-mono font-bold text-amber-700 dark:text-amber-400">
                {getCurrencyBadgeLabel(lang)}
              </span>
            </span>
          </div>

          {/* Compact Combo Highlight or Active Special Day Pricing Notice */}
          {resolvedTodayPricing.activeSpecialRuleLabels.length > 0 ? (
            <div className="mt-4 inline-flex flex-wrap items-center justify-center gap-2 px-4 py-2 rounded-2xl bg-amber-50 dark:bg-amber-500/15 border border-amber-300/80 dark:border-amber-500/35 text-xs shadow-2xs">
              <Sparkles className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 flex-shrink-0" />
              <span className="font-black text-amber-900 dark:text-amber-200">
                {pickLang(lang, {
                  ar: 'تسعيرة خاصة مفعلة لليوم:',
                  fr: 'Tarif spécial du jour actif :',
                  amz: 'ⴰⵜⵉⴳ ⵓⵣⵍⵉⴳ ⵏ ⵡⴰⵙⵙ :',
                  en: 'Today’s special pricing active:',
                  es: 'Tarifa especial de hoy:',
                  zh: '今日特惠价生效中:',
                  pt: 'Tarifa especial de hoje ativa:',
                  de: 'Heutiger Sonderpreis aktiv:',
                  hi: 'आज की विशेष दर सक्रिय:',
                })}
              </span>
              <span className="font-bold text-amber-700 dark:text-amber-300">
                {resolvedTodayPricing.activeSpecialRuleLabels.join(' • ')}
              </span>
            </div>
          ) : isDefaultComboActive ? (
            <div className="mt-4 inline-flex flex-wrap items-center justify-center gap-2 sm:gap-3 px-4 py-2 rounded-2xl bg-white dark:bg-[#13151B] border border-stone-200 dark:border-zinc-800 text-xs shadow-2xs">
              <span className="font-bold text-slate-800 dark:text-zinc-200">
                {pickLang(lang, {
                  ar: 'باقة الحسانة + اللحية:',
                  fr: 'Combo Coupe + Barbe :',
                  en: 'Haircut + Beard Combo:',
                  amz: 'ⵜⴰⴽⵔⴹⴰ + ⵜⴰⵎⴰⵔⵜ:',
                  es: 'Combo Corte + Barba:',
                  zh: '剪发 + 修须套餐:',
                  pt: 'Combo Corte + Barba:',
                  de: 'Kombi Schnitt + Bart:',
                  hi: 'हेयरकट + दाढ़ी कॉम्बो:',
                })}
              </span>
              <span dir="ltr" className="font-mono font-bold line-through text-stone-400 dark:text-zinc-500">
                {comboRegularSum} MAD
              </span>
              <span dir="ltr" className="font-mono font-black text-amber-700 dark:text-amber-400 text-sm">
                {comboBundlePrice} MAD
              </span>
              <span className="bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 px-2 py-0.5 rounded-md font-bold text-[10px] border border-emerald-200 dark:border-emerald-500/30">
                {pickLang(lang, {
                  ar: `وفر ${comboSavings} دراهم`,
                  fr: `-${comboSavings} MAD`,
                  amz: `-${comboSavings} MAD`,
                  en: `Save ${comboSavings} MAD`,
                  es: `Ahorra ${comboSavings} MAD`,
                  zh: `立省 ${comboSavings} MAD`,
                  pt: `Poupe ${comboSavings} MAD`,
                  de: `-${comboSavings} MAD`,
                  hi: `${comboSavings} MAD बचाएं`,
                })}
              </span>
            </div>
          ) : null}
        </div>

        {/* Dedicated Toggleable Staff Favorites Button + Category Filter Tabs */}
        <div className="flex flex-wrap items-center justify-center gap-2 pb-4 mb-6">
          <button
            type="button"
            aria-pressed={onlyStaffFavorites}
            onClick={() => setOnlyStaffFavorites((prev) => !prev)}
            className={`px-4 py-2 rounded-xl text-xs font-black transition-all whitespace-nowrap cursor-pointer flex items-center gap-1.5 border ${
              onlyStaffFavorites
                ? 'bg-amber-600 text-white border-amber-600 shadow-sm'
                : 'bg-amber-50 dark:bg-amber-500/10 text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-500/20 border-amber-300 dark:border-amber-500/35'
            }`}
          >
            <Award
              className={`w-3.5 h-3.5 flex-shrink-0 ${
                onlyStaffFavorites ? 'text-white' : 'text-amber-600 dark:text-amber-400'
              }`}
            />
            <span>{staffFavoriteToggleLabel}</span>
            <span
              className={`px-1.5 py-0.2 rounded text-[10px] font-mono tabular-nums ${
                onlyStaffFavorites
                  ? 'bg-black/20 text-white'
                  : 'bg-amber-200/60 dark:bg-amber-500/20 text-amber-900 dark:text-amber-200'
              }`}
            >
              {staffFavoritesCount}
            </span>
          </button>

          {categories.map((cat) => {
            const isActive = activeCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setActiveCategory(cat.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer flex items-center gap-1.5 ${
                  isActive
                    ? 'bg-slate-900 dark:bg-zinc-100 text-white dark:text-slate-950 border border-slate-900 dark:border-zinc-100 shadow-xs'
                    : 'bg-white dark:bg-[#13151B] text-stone-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white border border-stone-200 dark:border-zinc-800'
                }`}
              >
                <span>{pickLang(lang, cat.label)}</span>
              </button>
            );
          })}
        </div>

        {/* Compact Animated Collapsible Selection Summary Bar */}
        <AnimatePresence initial={false}>
          {visibleSelectedIds.length > 0 && (
            <motion.div
              key="services-compact-summary"
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18 }}
              className="mb-5 rounded-2xl bg-white dark:bg-[#13151B] border border-stone-200 dark:border-zinc-800 shadow-xs overflow-hidden"
            >
              <div className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 bg-stone-50/70 dark:bg-zinc-900/50">
                <button
                  type="button"
                  onClick={() => setIsSummaryExpanded((p) => !p)}
                  className="flex items-center gap-2 text-xs font-black text-slate-900 dark:text-white cursor-pointer"
                >
                  <ShoppingCart className="w-4 h-4 flex-shrink-0 text-amber-600 dark:text-amber-400" />
                  <span>
                    {serviceCartItems.length}{' '}
                    {pickLang(lang, {
                      ar: 'خدمات مختارة',
                      fr: 'soins sélectionnés',
                      amz: 'ⵜⵉⵡⵓⵔⵉⵡⵉⵏ',
                      en: 'selected',
                      es: 'seleccionados',
                      zh: '已选项目',
                      pt: 'selecionados',
                      de: 'ausgewählt',
                      hi: 'चयनित सेवाएं',
                    })}
                  </span>
                  {totalEstimatedDuration > 0 && (
                    <span className="text-[11px] font-semibold tabular-nums text-stone-500 dark:text-zinc-400">
                      · {formatDuration(totalEstimatedDuration)}
                    </span>
                  )}
                  {isSummaryExpanded ? (
                    <ChevronUp className="w-3.5 h-3.5 flex-shrink-0 text-stone-400" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5 flex-shrink-0 text-stone-400" />
                  )}
                </button>

                <div className="flex items-center gap-2.5">
                  {noWaitSummary?.applied && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/35 text-[10px] font-bold text-amber-800 dark:text-amber-300">
                      <Lock className="w-3 h-3 flex-shrink-0" />
                      <span>
                        {pickLang(lang, {
                          ar: `دون انتظار +${noWaitSummary.feeMAD} MAD`,
                          fr: `Sans attente +${noWaitSummary.feeMAD} MAD`,
                          amz: `ⴱⵍⴰ ⵜⴰⵎⴰⵔⴰ +${noWaitSummary.feeMAD}`,
                          en: `No-wait +${noWaitSummary.feeMAD} MAD`,
                          es: `Sin espera +${noWaitSummary.feeMAD}`,
                          zh: `免排队 +${noWaitSummary.feeMAD} MAD`,
                          pt: `Sem espera +${noWaitSummary.feeMAD} MAD`,
                          de: `Ohne Wartezeit +${noWaitSummary.feeMAD} MAD`,
                          hi: `बिना प्रतीक्षा +${noWaitSummary.feeMAD} MAD`,
                        })}
                      </span>
                    </span>
                  )}
                  <div className="flex items-baseline gap-1.5">
                    {pricingResult.totalSavings > 0 && (
                      <span dir="ltr" className="text-[11px] font-mono line-through text-stone-400 tabular-nums">
                        {pricingResult.originalSubtotal}
                      </span>
                    )}
                    <span dir="ltr" className="text-sm sm:text-base font-mono font-black text-amber-700 dark:text-amber-400 tabular-nums">
                      {pricingResult.finalTotal} MAD
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={onProceedToBooking}
                    className="px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-black text-[11px] flex items-center gap-1 cursor-pointer transition-colors"
                  >
                    <span>
                      {pickLang(lang, {
                        ar: 'حجز الآن',
                        fr: 'Réserver',
                        amz: 'ⵙⵔⵓⵙ',
                        en: 'Book',
                        es: 'Reservar',
                        zh: '立即预约',
                        pt: 'Reservar',
                        de: 'Buchen',
                        hi: 'बुक करें',
                      })}
                    </span>
                    <ArrowRight className="w-3 h-3 flex-shrink-0 rtl:rotate-180" />
                  </button>
                </div>
              </div>

              <AnimatePresence initial={false}>
                {isSummaryExpanded && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.16 }}
                    className="overflow-hidden border-t border-stone-100 dark:border-zinc-800/80"
                  >
                    <div className="px-3.5 py-2 flex flex-wrap items-center gap-1.5">
                      {serviceCartItems.map((item) => (
                        <span
                          key={item.serviceId}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-stone-100 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 text-[11px] font-bold text-slate-800 dark:text-zinc-200"
                        >
                          <span>{item.name}</span>
                          <span dir="ltr" className="font-mono text-amber-700 dark:text-amber-400">
                            {item.finalPrice === 0 ? getGiftLabel(lang) : `${item.finalPrice}`}
                          </span>
                          <button
                            type="button"
                            onClick={() => onToggleServiceId(item.serviceId)}
                            className="text-stone-400 hover:text-rose-500 cursor-pointer"
                            aria-label={`Remove ${item.name}`}
                          >
                            <X className="w-3 h-3 flex-shrink-0" />
                          </button>
                        </span>
                      ))}
                      {pricingResult.totalSavings > 0 && (
                        <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400 px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-500/30">
                          {pickLang(lang, {
                            ar: `تخفيض تلقائي -${pricingResult.totalSavings} MAD`,
                            fr: `Remise auto -${pricingResult.totalSavings} MAD`,
                            amz: `ⴰⵙⵙⵏⵇⵙ -${pricingResult.totalSavings} MAD`,
                            en: `Auto discount -${pricingResult.totalSavings} MAD`,
                            es: `Descuento auto -${pricingResult.totalSavings} MAD`,
                            zh: `自动优惠 -${pricingResult.totalSavings} MAD`,
                            pt: `Desconto auto -${pricingResult.totalSavings} MAD`,
                            de: `Auto-Rabatt -${pricingResult.totalSavings} MAD`,
                            hi: `स्वतः छूट -${pricingResult.totalSavings} MAD`,
                          })}
                        </span>
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Smart Dynamic Upsell Banners (+5 MAD Beard & Free Protein Haircut) */}
        <AnimatePresence initial={false}>
          {showHaircutBeardUpsell && beardUpsellPreview && (
            <motion.div
              key="haircut-beard-upsell"
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18 }}
              className="mb-5 p-3.5 sm:p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/25 border border-amber-300 dark:border-amber-500/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="flex items-start gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-amber-500/15 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
                  <Zap className="w-4 h-4" />
                </div>
                <div className="text-xs">
                  <div className="font-black text-slate-900 dark:text-white">
                    {pickLang(lang, {
                      ar: `عرض ذكي: أضف طراساج اللحية بـ +${beardUpsellDelta} MAD فقط (المجموع ${beardUpsellPreview.finalTotal} بدل ${beardUpsellPreview.originalSubtotal} MAD)`,
                      fr: `Offre maline : ajoutez la Barbe pour seulement +${beardUpsellDelta} MAD (${beardUpsellPreview.finalTotal} au lieu de ${beardUpsellPreview.originalSubtotal} MAD)`,
                      amz: `ⴰⵙⵓⵎⵔ: ⵔⵏⵓ ⵜⴰⵎⴰⵔⵜ ⵙ +${beardUpsellDelta} MAD ⵖⴰⵙ (${beardUpsellPreview.finalTotal} MAD)`,
                      en: `Smart offer: Add Beard Trim for just +${beardUpsellDelta} MAD (${beardUpsellPreview.finalTotal} instead of ${beardUpsellPreview.originalSubtotal} MAD)`,
                      es: `Oferta: Añade Barba por solo +${beardUpsellDelta} MAD (${beardUpsellPreview.finalTotal} en lugar de ${beardUpsellPreview.originalSubtotal} MAD)`,
                      zh: `超值推荐：仅需 +${beardUpsellDelta} MAD 加选胡须修剪（总价 ${beardUpsellPreview.finalTotal} MAD，原价 ${beardUpsellPreview.originalSubtotal} MAD）`,
                      pt: `Oferta inteligente: Adicione Barba por apenas +${beardUpsellDelta} MAD (${beardUpsellPreview.finalTotal} em vez de ${beardUpsellPreview.originalSubtotal} MAD)`,
                      de: `Smart-Angebot: Bartpflege für nur +${beardUpsellDelta} MAD hinzufügen (${beardUpsellPreview.finalTotal} statt ${beardUpsellPreview.originalSubtotal} MAD)`,
                      hi: `स्मार्ट ऑफर: सिर्फ़ +${beardUpsellDelta} MAD में बियर्ड ट्रिम जोड़ें (${beardUpsellPreview.originalSubtotal} के बजाय ${beardUpsellPreview.finalTotal} MAD)`,
                    })}
                  </div>
                  <p className="text-[11px] text-amber-900/80 dark:text-amber-200/80 mt-0.5">
                    {pickLang(lang, {
                      ar: 'بدل 30 MAD للحسانة وحدها مع رسوم دون انتظار، استفد من باقة الحسانة + اللحية وتخفيض تلقائي 5 دراهم.',
                      fr: 'Au lieu de 30 MAD pour la coupe seule sans attente, profitez du pack Coupe + Barbe avec remise automatique.',
                      amz: 'ⵉⴼ 30 MAD ⵉ ⵜⴽⵔⴹⴰ ⵡⴰⵃⴷⵓⵜ, ⵙⴼⴰⵢⴷ ⵙⴳ ⵜⴰⴽⵔⴹⴰ + ⵜⴰⵎⴰⵔⵜ.',
                      en: 'Instead of 30 MAD for a standalone haircut with no-wait, unlock the full combo discount.',
                      es: 'En lugar de 30 MAD por el corte solo, aprovecha el descuento del pack completo.',
                      zh: '相比单剪 30 MAD，选择“理发+修须”组合立享自动立减优惠。',
                      pt: 'Em vez de 30 MAD só pelo corte sem espera, aproveite o desconto do combo Corte + Barba.',
                      de: 'Statt 30 MAD für den Einzelschnitt ohne Wartezeit sichern Sie sich das Kombi-Paket mit Rabatt.',
                      hi: 'बिना प्रतीक्षा के अकेले हेयरकट के 30 MAD के बजाय कॉम्बो छूट का लाभ उठाएं।',
                    })}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onToggleServiceId('beard')}
                className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-black text-xs flex items-center justify-center gap-1.5 shrink-0 shadow-xs cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>
                  {pickLang(lang, {
                    ar: `أضف اللحية (+${beardUpsellDelta} MAD)`,
                    fr: `Ajouter Barbe (+${beardUpsellDelta} MAD)`,
                    amz: `ⵔⵏⵓ ⵜⴰⵎⴰⵔⵜ (+${beardUpsellDelta})`,
                    en: `Add Beard (+${beardUpsellDelta} MAD)`,
                    es: `Añadir Barba (+${beardUpsellDelta} MAD)`,
                    zh: `加选修须 (+${beardUpsellDelta} MAD)`,
                    pt: `Adicionar Barba (+${beardUpsellDelta} MAD)`,
                    de: `Bart hinzufügen (+${beardUpsellDelta} MAD)`,
                    hi: `दाढ़ी जोड़ें (+${beardUpsellDelta} MAD)`,
                  })}
                </span>
              </button>
            </motion.div>
          )}

          {showProteinGiftPanel && (
            <motion.div
              key="protein-gift-upsell"
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18 }}
              className="mb-5 p-3.5 sm:p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/25 border border-emerald-300 dark:border-emerald-500/40 space-y-2.5 text-xs"
            >
              {proteinGiftServiceId === 'removed' ? (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-emerald-900 dark:text-emerald-200">
                    {pickLang(lang, {
                      ar: 'تمت إزالة هدية «الحسانة المجانية (فابور)» المشمولة مع البروتين.',
                      fr: 'La coupe offerte incluse avec le soin Protéine a été retirée.',
                      amz: 'ⵜⴻⵜⵜⵓⴽⴽⵙ ⵜⴽⵔⴹⴰ ⴼⴰⴱⵓⵔ ⵏ ⵓⴱⵔⵓⵜⵉⵏ.',
                      en: 'The complimentary Haircut included with Protein was removed.',
                      es: 'El corte gratis incluido con la Proteína ha sido retirado.',
                      zh: '蛋白护理附赠的免费理发已移除。',
                      pt: 'O corte gratuito incluído no tratamento de Proteína foi removido.',
                      de: 'Der kostenlose Haarschnitt zur Proteinbehandlung wurde entfernt.',
                      hi: 'प्रोटीन के साथ शामिल मुफ़्त हेयरकट हटा दिया गया है।',
                    })}
                  </span>
                  {onRestoreProteinGift && (
                    <button
                      type="button"
                      onClick={onRestoreProteinGift}
                      className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-[11px] cursor-pointer"
                    >
                      {pickLang(lang, {
                        ar: '🎁 استرجاع حسانة مجانية (0 MAD)',
                        fr: '🎁 Rétablir Coupe Offerte (0 MAD)',
                        amz: '🎁 ⵔⴰⵔ ⵜⴰⴽⵔⴹⴰ ⴼⴰⴱⵓⵔ (0 MAD)',
                        en: '🎁 Restore Free Haircut (0 MAD)',
                        es: '🎁 Restaurar Corte Gratis (0 MAD)',
                        zh: '🎁 恢复免费理发 (0 MAD)',
                        pt: '🎁 Restaurar Corte Grátis (0 MAD)',
                        de: '🎁 Kostenlosen Schnitt wiederherstellen (0 MAD)',
                        hi: '🎁 मुफ़्त हेयरकट वापस जोड़ें (0 MAD)',
                      })}
                    </button>
                  )}
                </div>
              ) : (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Gift className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <span className="font-black text-emerald-950 dark:text-emerald-100">
                        {pickLang(lang, {
                          ar: `🎁 هدية مجانية (فابور — 0 MAD) مضافة تلقائياً مع البروتين: ${activeProteinGiftDef?.name.ar || 'حسانة شعر'}`,
                          fr: `🎁 Cadeau OFFERT (0 MAD) ajouté avec la Protéine : ${activeProteinGiftDef?.name.fr || 'Coupe Homme'}`,
                          amz: `🎁 ⵜⵉⴽⴽⵉ ⴼⴰⴱⵓⵔ (0 MAD) ⴷ ⵓⴱⵔⵓⵜⵉⵏ: ${activeProteinGiftDef?.name.amz || activeProteinGiftDef?.name.ar || 'ⵜⴰⴽⵔⴹⴰ'}`,
                          en: `🎁 Complimentary Gift (0 MAD) auto-added with Protein: ${activeProteinGiftDef?.name.en || 'Haircut'}`,
                          es: `🎁 Regalo GRATIS (0 MAD) añadido con Proteína: ${activeProteinGiftDef?.name.es || 'Corte'}`,
                          zh: `🎁 蛋白护理自动赠送 (0 MAD)：${activeProteinGiftDef?.name.zh || activeProteinGiftDef?.name.en || '男士理发'}`,
                          pt: `🎁 Brinde GRÁTIS (0 MAD) incluído com Proteína: ${activeProteinGiftDef?.name.pt || activeProteinGiftDef?.name.en || 'Corte'}`,
                          de: `🎁 Gratis-Geschenk (0 MAD) zur Proteinbehandlung: ${activeProteinGiftDef?.name.de || activeProteinGiftDef?.name.en || 'Haarschnitt'}`,
                          hi: `🎁 प्रोटीन के साथ मुफ़्त उपहार (0 MAD): ${activeProteinGiftDef?.name.hi || activeProteinGiftDef?.name.en || 'हेयरकट'}`,
                        })}
                      </span>
                    </div>
                    {onRemoveProteinGift && (
                      <button
                        type="button"
                        onClick={onRemoveProteinGift}
                        className="px-2.5 py-1 rounded-lg bg-white dark:bg-zinc-900 border border-emerald-300 dark:border-emerald-500/35 text-rose-600 dark:text-rose-400 font-bold text-[11px] cursor-pointer"
                      >
                        {pickLang(lang, {
                          ar: 'إزالة الهدية',
                          fr: 'Retirer le cadeau',
                          amz: 'ⴽⴽⵙ ⵜⵉⴽⴽⵉ',
                          en: 'Remove gift',
                          es: 'Quitar regalo',
                          zh: '移除赠品',
                          pt: 'Remover brinde',
                          de: 'Geschenk entfernen',
                          hi: 'उपहार हटाएं',
                        })}
                      </button>
                    )}
                  </div>

                  {onSwapProteinGift && availableProteinSwapServices.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      <span className="text-[11px] font-bold text-emerald-800 dark:text-emerald-300">
                        {pickLang(lang, {
                          ar: 'أو استبدلها بخدمة أخرى مجاناً (0 MAD):',
                          fr: 'Ou échangez-la gratuitement contre :',
                          amz: 'ⵏⵖ ⵙⵏⴼⵍ ⵙ ⵜⵡⵓⵔⵉ ⵢⴰⴹⵏ ⴼⴰⴱⵓⵔ :',
                          en: 'Or swap for another free service (0 MAD):',
                          es: 'O cámbialo gratis por otro servicio:',
                          zh: '或免费更换为其他项目 (0 MAD)：',
                          pt: 'Ou troque gratuitamente por outro serviço (0 MAD):',
                          de: 'Oder kostenlos gegen einen anderen Service tauschen (0 MAD):',
                          hi: 'या किसी अन्य मुफ़्त सेवा (0 MAD) से बदलें:',
                        })}
                      </span>
                      {proteinGiftServiceId !== 'haircut' && !hiddenSet.has('haircut') && (
                        <button
                          type="button"
                          onClick={() => onSwapProteinGift('haircut')}
                          className="px-2.5 py-1 rounded-lg bg-white dark:bg-zinc-900 border border-emerald-300 dark:border-emerald-500/40 text-emerald-800 dark:text-emerald-200 font-bold text-[11px] cursor-pointer hover:bg-emerald-100 dark:hover:bg-emerald-900/40"
                        >
                          {BASE_SERVICES.find((s) => s.id === 'haircut')?.name[lang] || 'حسانة شعر'}
                        </button>
                      )}
                      {availableProteinSwapServices.map((swapSrv) => {
                        const isActiveGift = proteinGiftServiceId === swapSrv.id;
                        return (
                          <button
                            key={swapSrv.id}
                            type="button"
                            onClick={() => onSwapProteinGift(swapSrv.id)}
                            className={`px-2.5 py-1 rounded-lg border font-bold text-[11px] cursor-pointer transition-colors ${
                              isActiveGift
                                ? 'bg-emerald-600 text-white border-emerald-600'
                                : 'bg-white dark:bg-zinc-900 border-emerald-300 dark:border-emerald-500/40 text-emerald-800 dark:text-emerald-200 hover:bg-emerald-100 dark:hover:bg-emerald-900/40'
                            }`}
                          >
                            {isActiveGift ? '✓ ' : ''}
                            {swapSrv.name[lang] || swapSrv.name.ar}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        {/* 2-Column Layout: Services Catalog + Sticky Live Cart */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Services Grid */}
          <div className="lg:col-span-7 xl:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {filteredServices.map((service: ServiceDefinition) => {
              const isSelected = selectedIds.includes(service.id);
              const name = service.name[lang] || service.name.fr;
              const baseDesc = service.description[lang] || service.description.fr;
              const desc =
                service.id === 'hair-color' && !resolvedTodayPricing.hairColorLockedBySpecialRule
                  ? pickLang(lang, {
                      ar: `صباغة احترافية بجودة عالية: رمادي أو أبيض (${resolvedTodayPricing.colorTierPrices.grey_white} د.م) / أزرق أو أحمر أو أشقر (${resolvedTodayPricing.colorTierPrices.blue_red} د.م) / بني أو أصفر (${resolvedTodayPricing.colorTierPrices.brown_blonde} د.م) - تشمل التنظيف والتثبيت`,
                      fr: `Coloration professionnelle complète ou mèches : Gris/Blanc (${resolvedTodayPricing.colorTierPrices.grey_white} MAD), Bleu/Rouge/Blond (${resolvedTodayPricing.colorTierPrices.blue_red} MAD), Marron/Jaune (${resolvedTodayPricing.colorTierPrices.brown_blonde} MAD) - Soin fixateur inclus`,
                      amz: `ⴰⴽⵍⵓ ⵏ ⵓⵣⵣⴰⵔ: ⴰⵎⵍⵍⴰⵍ/ⴰⵙⵎⴰⵎ (${resolvedTodayPricing.colorTierPrices.grey_white} MAD) / ⴰⵣⵔⴳⴰⵏ/ⴰⵣⴳⴳⵯⴰⵖ/ⴰⵡⵔⴰⵖ (${resolvedTodayPricing.colorTierPrices.blue_red} MAD) / ⴰⵇⵀⵡⵉ/ⴰⵡⵔⴰⵖ (${resolvedTodayPricing.colorTierPrices.brown_blonde} MAD)`,
                      en: `Professional hair coloring (full or highlights): Grey/White (${resolvedTodayPricing.colorTierPrices.grey_white} MAD), Blue/Red/Blonde (${resolvedTodayPricing.colorTierPrices.blue_red} MAD), Brown/Yellow (${resolvedTodayPricing.colorTierPrices.brown_blonde} MAD) - Fixing care included`,
                      es: `Coloración profesional completa o mechas: Gris/Blanco (${resolvedTodayPricing.colorTierPrices.grey_white} MAD), Azul/Rojo/Rubio (${resolvedTodayPricing.colorTierPrices.blue_red} MAD), Castaño/Amarillo (${resolvedTodayPricing.colorTierPrices.brown_blonde} MAD) - Cuidado fijador incluido`,
                      zh: `专业全染或挑染：灰/白 (${resolvedTodayPricing.colorTierPrices.grey_white} MAD)、蓝/红/浅金 (${resolvedTodayPricing.colorTierPrices.blue_red} MAD)、棕/黄 (${resolvedTodayPricing.colorTierPrices.brown_blonde} MAD) - 含固色护理`,
                      pt: `Coloração profissional completa ou madeixas: Cinza/Branco (${resolvedTodayPricing.colorTierPrices.grey_white} MAD), Azul/Vermelho/Loiro (${resolvedTodayPricing.colorTierPrices.blue_red} MAD), Castanho/Amarelo (${resolvedTodayPricing.colorTierPrices.brown_blonde} MAD) - Cuidado fixador incluído`,
                      de: `Professionelle Haarfärbung oder Strähnen: Grau/Weiß (${resolvedTodayPricing.colorTierPrices.grey_white} MAD), Blau/Rot/Blond (${resolvedTodayPricing.colorTierPrices.blue_red} MAD), Braun/Gelb (${resolvedTodayPricing.colorTierPrices.brown_blonde} MAD) - Inkl. Fixierpflege`,
                      hi: `प्रोफेशनल हेयर कलर (फुल या हाइलाइट्स): ग्रे/व्हाइट (${resolvedTodayPricing.colorTierPrices.grey_white} MAD), ब्लू/रेड/ब्लॉन्ड (${resolvedTodayPricing.colorTierPrices.blue_red} MAD), ब्राउन/येलो (${resolvedTodayPricing.colorTierPrices.brown_blonde} MAD) - फिक्सिंग केयर सहित`,
                    })
                  : baseDesc;
              const resolvedDuration =
                resolvedTodayPricing.durationMap[service.id] ?? service.durationMinutes;
              const resolvedBasePrice =
                resolvedTodayPricing.priceMap[service.id] ?? service.basePrice;
              const isSpecialToday = resolvedTodayPricing.specialRuleAffectedServiceIds.includes(
                service.id
              );
              const standaloneRule = standaloneRules.find(
                (r) => r.serviceId === service.id && r.enabled
              );

              return (
                <motion.div
                  layout="position"
                  key={service.id}
                  onClick={() => onToggleServiceId(service.id)}
                  className={`group relative p-4 sm:p-4.5 rounded-2xl cursor-pointer transition-colors duration-150 flex flex-col justify-between ${
                    isSelected
                      ? 'bg-white dark:bg-[#161922] border-2 border-amber-600 dark:border-amber-500 shadow-sm'
                      : 'bg-white dark:bg-[#13151B] hover:border-amber-500/50 border border-stone-200 dark:border-zinc-800 shadow-2xs'
                  }`}
                >
                  <div>
                    {/* Header: Name, Inline Metadata & Check */}
                    <div className="flex items-start justify-between gap-2.5 mb-2">
                      <div className="flex-1 min-w-0">
                        <h3 className="font-black text-slate-900 dark:text-white text-sm sm:text-base group-hover:text-amber-700 dark:group-hover:text-amber-400 transition-colors leading-snug">
                          {name}
                        </h3>
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-stone-500 dark:text-zinc-400 mt-0.5">
                          <span className="inline-flex items-center gap-1 font-semibold tabular-nums text-stone-600 dark:text-zinc-300">
                            <Clock className="w-3 h-3 flex-shrink-0 text-amber-600 dark:text-amber-400" />
                            <span>{formatDuration(resolvedDuration)}</span>
                          </span>
                          {resolvedBasePrice > 0 &&
                            getServiceLoyaltyPoints(service.id, resolvedBasePrice, loyaltyConfig) > 0 && (
                              <>
                                <span aria-hidden="true">·</span>
                                <BidiToken className="inline-flex items-center gap-0.5 font-mono font-bold text-amber-700 dark:text-amber-300">
                                  {`+${getServiceLoyaltyPoints(service.id, resolvedBasePrice, loyaltyConfig)} pts`}
                                </BidiToken>
                              </>
                            )}
                          {service.staffFavorite && (
                            <>
                              <span>·</span>
                              <span className="font-bold text-amber-700 dark:text-amber-400 inline-flex items-center gap-1">
                                <Award className="w-3 h-3 flex-shrink-0" />
                                <span>{staffFavoriteBadgeLabel}</span>
                              </span>
                            </>
                          )}
                          {isSpecialToday && (
                            <>
                              <span>·</span>
                              <span className="font-bold text-amber-700 dark:text-amber-300">
                                {pickLang(lang, {
                                  ar: 'تسعيرة اليوم',
                                  fr: 'Tarif du jour',
                                  amz: 'ⴰⵜⵉⴳ ⵏ ⵡⴰⵙⵙ',
                                  en: 'Today rate',
                                  es: 'Tarifa hoy',
                                  zh: '今日价格',
                                  pt: 'Tarifa de hoje',
                                  de: 'Tagespreis',
                                  hi: 'आज की दर',
                                })}
                              </span>
                            </>
                          )}
                        </div>
                      </div>

                      {/* Select Toggle Box */}
                      <div
                        className={`w-7 h-7 rounded-xl flex items-center justify-center flex-shrink-0 transition-all ${
                          isSelected
                            ? 'bg-amber-600 dark:bg-amber-500 text-white dark:text-slate-950'
                            : 'bg-stone-100 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700 text-stone-500 dark:text-zinc-400'
                        }`}
                      >
                        {isSelected ? <Check className="w-4 h-4 stroke-[3]" /> : <Plus className="w-4 h-4" />}
                      </div>
                    </div>

                    <div className="mb-2.5">
                      <button
                        type="button"
                        aria-expanded={Boolean(expandedDescIds[service.id])}
                        onClick={(e) => {
                          e.stopPropagation();
                          setExpandedDescIds((prev) => ({
                            ...prev,
                            [service.id]: !prev[service.id],
                          }));
                        }}
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-stone-500 dark:text-zinc-400 hover:text-amber-700 dark:hover:text-amber-400 transition-colors cursor-pointer"
                      >
                        <span>
                          {pickLang(lang, {
                            ar: 'التفاصيل',
                            fr: 'Détails',
                            amz: 'ⵉⴼⵔⵓⵔⵉⵜⵏ',
                            en: 'Details',
                            es: 'Detalles',
                            zh: '详情',
                            pt: 'Detalhes',
                            de: 'Details',
                            hi: 'विवरण',
                          })}
                        </span>
                        <ChevronDown
                          className={`w-3.5 h-3.5 flex-shrink-0 transition-transform duration-200 ${
                            expandedDescIds[service.id] ? 'rotate-180' : ''
                          }`}
                        />
                      </button>

                      {expandedDescIds[service.id] && (
                        <div className="mt-2 pt-2 border-t border-stone-100 dark:border-zinc-800/80 space-y-2">
                          <p className="text-xs text-stone-600 dark:text-zinc-400 leading-relaxed">
                            {desc}
                          </p>
                          {standaloneRule && resolvedTodayPricing.activeSpecialRuleLabels.length === 0 && (
                            <div className="text-[11px] text-amber-800/85 dark:text-amber-300/85 font-semibold flex items-center gap-1">
                              <Lock className="w-3 h-3 shrink-0" />
                              <span>
                                {pickLang(lang, {
                                  ar: `فردي دون انتظار: ${standaloneRule.promoFinalPriceMAD} MAD`,
                                  fr: `Seul sans attente : ${standaloneRule.promoFinalPriceMAD} MAD`,
                                  amz: `ⵡⴰⵃⴷⵓⵜ ⴱⵍⴰ ⵜⴰⵎⴰⵔⴰ: ${standaloneRule.promoFinalPriceMAD} MAD`,
                                  en: `Standalone no-wait: ${standaloneRule.promoFinalPriceMAD} MAD`,
                                  es: `Solo sin espera: ${standaloneRule.promoFinalPriceMAD} MAD`,
                                  zh: `单项免排队：${standaloneRule.promoFinalPriceMAD} MAD`,
                                  pt: `Individual sem espera: ${standaloneRule.promoFinalPriceMAD} MAD`,
                                  de: `Einzeln ohne Wartezeit: ${standaloneRule.promoFinalPriceMAD} MAD`,
                                  hi: `अकेले बिना प्रतीक्षा: ${standaloneRule.promoFinalPriceMAD} MAD`,
                                })}
                              </span>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Service Specific Customizers */}
                  {service.id === 'hair-color' && isSelected && (
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="p-3 bg-stone-50 dark:bg-zinc-900/90 rounded-xl border border-stone-200 dark:border-zinc-700 space-y-3 mb-3 text-xs"
                    >
                      {!resolvedTodayPricing.hairColorLockedBySpecialRule ? (
                        <div>
                          <label className="text-[11px] font-bold text-slate-700 dark:text-zinc-300 block mb-1">
                            {pickLang(lang, {
                              ar: 'اختر لون الصباغة:',
                              fr: 'Nuance de couleur :',
                              amz: 'ⴰⴽⵍⵓ ⵏ ⵓⵣⵣⴰⵔ :',
                              en: 'Color shade:',
                              es: 'Tono de color:',
                              zh: '选择发色：',
                              pt: 'Tom da cor:',
                              de: 'Farbton:',
                              hi: 'रंग चुनें:',
                            })}
                          </label>
                          <select
                            value={colorConfig.tone}
                            onChange={(e) =>
                              onChangeColorConfig({
                                ...colorConfig,
                                tone: e.target.value as HairColorConfig['tone'],
                              })
                            }
                            className="w-full bg-white dark:bg-zinc-950 border border-stone-300 dark:border-zinc-700 rounded-lg p-2 text-slate-900 dark:text-white text-xs font-semibold focus:border-amber-500 focus:outline-none"
                          >
                            <option value="grey_white">
                              {COLOR_LABELS.grey_white[lang] || COLOR_LABELS.grey_white.fr} — {resolvedTodayPricing.colorTierPrices.grey_white} MAD
                            </option>
                            <option value="blue_red">
                              {COLOR_LABELS.blue_red[lang] || COLOR_LABELS.blue_red.fr} — {resolvedTodayPricing.colorTierPrices.blue_red} MAD
                            </option>
                            <option value="brown_blonde">
                              {COLOR_LABELS.brown_blonde[lang] || COLOR_LABELS.brown_blonde.fr} — {resolvedTodayPricing.colorTierPrices.brown_blonde} MAD
                            </option>
                          </select>
                        </div>
                      ) : (
                        <div className="text-[11px] font-bold text-amber-800 dark:text-amber-300">
                          {pickLang(lang, {
                            ar: 'التعريفة النشطة اليوم للخدمة:',
                            fr: 'Tarif actif du jour :',
                            amz: 'ⴰⵜⵉⴳ ⵏ ⵡⴰⵙⵙ :',
                            en: 'Active salon rate today:',
                            es: 'Tarifa activa de hoy:',
                            zh: '今日执行价：',
                            pt: 'Tarifa ativa hoje:',
                            de: 'Aktiver Tagespreis:',
                            hi: 'आज की सक्रिय दर:',
                          })}{' '}
                          <span dir="ltr" className="font-mono font-black">
                            {resolvedBasePrice} MAD
                          </span>
                        </div>
                      )}

                      <div>
                        <label className="text-[11px] font-bold text-slate-700 dark:text-zinc-300 block mb-1.5">
                          {pickLang(lang, {
                            ar: 'نوع التغطية:',
                            fr: 'Application :',
                            amz: 'ⴰⵏⴰⵡ ⵏ ⵓⴽⵍⵓ :',
                            en: 'Coverage:',
                            es: 'Aplicación:',
                            zh: '覆盖方式：',
                            pt: 'Cobertura:',
                            de: 'Abdeckung:',
                            hi: 'कवरेज प्रकार:',
                          })}
                        </label>
                        <div className="grid grid-cols-2 gap-2">
                          <label className="flex items-center gap-2 p-2 rounded-lg bg-white dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 cursor-pointer text-xs">
                            <input
                              type="radio"
                              name="color-coverage"
                              checked={colorConfig.coverage === 'full'}
                              onChange={() => onChangeColorConfig({ ...colorConfig, coverage: 'full' })}
                              className="accent-amber-600"
                            />
                            <span className="text-slate-800 dark:text-zinc-200">
                              {COVERAGE_LABELS.full[lang] || COVERAGE_LABELS.full.fr}
                            </span>
                          </label>

                          <label className="flex items-center gap-2 p-2 rounded-lg bg-white dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 cursor-pointer text-xs">
                            <input
                              type="radio"
                              name="color-coverage"
                              checked={colorConfig.coverage === 'highlights'}
                              onChange={() => onChangeColorConfig({ ...colorConfig, coverage: 'highlights' })}
                              className="accent-amber-600"
                            />
                            <span className="text-slate-800 dark:text-zinc-200">
                              {COVERAGE_LABELS.highlights[lang] || COVERAGE_LABELS.highlights.fr}
                            </span>
                          </label>
                        </div>
                      </div>
                    </div>
                  )}

                  {service.id === 'protein' && isSelected && (
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="p-3 bg-stone-50 dark:bg-zinc-900/90 rounded-xl border border-stone-200 dark:border-zinc-700 space-y-2 mb-3 text-xs"
                    >
                      {resolvedBasePrice === 200 ? (
                        <>
                          <label className="text-[11px] font-bold text-slate-700 dark:text-zinc-300 block">
                            {pickLang(lang, {
                              ar: 'طول وكثافة الشعر:',
                              fr: 'Longueur de cheveux :',
                              amz: 'ⵜⵉⵖⵣⵉ ⵏ ⵓⵣⵣⴰⵔ :',
                              en: 'Hair length & density:',
                              es: 'Largo del cabello:',
                              zh: '发长与发量：',
                              pt: 'Comprimento do cabelo:',
                              de: 'Haarlänge & Dichte:',
                              hi: 'बालों की लंबाई और घनापन:',
                            })}
                          </label>
                          <div className="grid grid-cols-3 gap-1.5" dir="ltr">
                            {[200, 250, 300].map((p) => (
                              <button
                                key={p}
                                type="button"
                                onClick={() => onChangeProteinPrice(p)}
                                className={`p-1.5 rounded-lg text-center font-mono font-bold transition-colors cursor-pointer ${
                                  proteinPrice === p
                                    ? 'bg-amber-600 text-white'
                                    : 'bg-white dark:bg-zinc-950 text-slate-700 dark:text-zinc-400 border border-stone-200 dark:border-zinc-800'
                                }`}
                              >
                                {p} MAD
                              </button>
                            ))}
                          </div>
                        </>
                      ) : (
                        <div className="text-[11px] font-bold text-amber-800 dark:text-amber-300">
                          {pickLang(lang, {
                            ar: 'التعريفة النشطة اليوم للبروتين:',
                            fr: 'Tarif actif du jour :',
                            amz: 'ⴰⵜⵉⴳ ⵏ ⵡⴰⵙⵙ :',
                            en: 'Active protein rate today:',
                            es: 'Tarifa activa de hoy:',
                            zh: '今日蛋白护理价：',
                            pt: 'Tarifa de proteína hoje:',
                            de: 'Aktiver Proteinpreis heute:',
                            hi: 'आज की प्रोटीन दर:',
                          })}{' '}
                          <span dir="ltr" className="font-mono font-black">
                            {resolvedBasePrice} MAD
                          </span>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Bottom Price Tag */}
                  <div className="pt-3 border-t border-stone-100 dark:border-zinc-800/80 flex items-center justify-between">
                    <span className="text-xs text-stone-500 dark:text-zinc-400">
                      {service.id === 'protein' && resolvedBasePrice === 200
                        ? pickLang(lang, {
                            ar: 'يبدأ من',
                            fr: 'À partir de',
                            amz: 'ⵙⴳ',
                            en: 'Starting at',
                            es: 'Desde',
                            zh: '起价',
                            pt: 'A partir de',
                            de: 'Ab',
                            hi: 'शुरुआती कीमत',
                          })
                        : pickLang(lang, {
                            ar: 'الثمن',
                            fr: 'Tarif',
                            amz: 'ⴰⵜⵉⴳ',
                            en: 'Price',
                            es: 'Precio',
                            zh: '价格',
                            pt: 'Preço',
                            de: 'Preis',
                            hi: 'कीमत',
                          })}
                    </span>
                    {(() => {
                      const effectiveCardPrice = resolveDisplayServicePrice(
                        service.id,
                        resolvedTodayPricing.priceMap,
                        colorConfig,
                        proteinPrice,
                        resolvedTodayPricing.colorTierPrices,
                        resolvedTodayPricing.hairColorLockedBySpecialRule
                      );

                      if (effectiveCardPrice === 0) {
                        return (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/35 font-black text-sm text-emerald-700 dark:text-emerald-300">
                            <span>🎁</span>
                            <span>{getGiftLabel(lang)}</span>
                          </span>
                        );
                      }

                      return (
                        <span dir="ltr" className="font-mono text-lg font-black text-slate-900 dark:text-white">
                          {formatServicePriceLabel(effectiveCardPrice, lang, 'MAD')}
                        </span>
                      );
                    })()}
                  </div>
                </motion.div>
              );
            })}
          </div>

          {/* Sticky Live Cart */}
          <div className="lg:col-span-5 xl:col-span-4 sticky top-20">
            <div className="p-5 sm:p-6 rounded-2xl bg-white dark:bg-[#13151B] border border-stone-200 dark:border-zinc-800 shadow-sm space-y-5">
              {/* Cart Header */}
              <div className="flex items-center justify-between gap-2 border-b border-stone-200 dark:border-zinc-800 pb-4">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200/80 dark:border-amber-500/20 flex items-center justify-center flex-shrink-0 text-amber-700 dark:text-amber-400">
                    <ShoppingCart className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-black text-slate-900 dark:text-white text-base truncate">{ui.cartTitle}</h3>
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-stone-500 dark:text-zinc-400">
                      <span>
                        {serviceCartItems.length}{' '}
                        {pickLang(lang, {
                          ar: 'خدمة مختارة',
                          fr: 'soins',
                          amz: 'ⵜⵉⵡⵓⵔⵉⵡⵉⵏ',
                          en: 'selected',
                          es: 'seleccionados',
                          zh: '项已选',
                          pt: 'selecionados',
                          de: 'ausgewählt',
                          hi: 'चयनित',
                        })}
                      </span>
                      {totalEstimatedDuration > 0 && (
                        <>
                          <span>•</span>
                          <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400 font-semibold tabular-nums">
                            <Clock className="w-3 h-3 flex-shrink-0" />
                            <span>{formatDuration(totalEstimatedDuration)}</span>
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                {serviceCartItems.length > 0 && (
                  <button
                    type="button"
                    onClick={handleClearSelection}
                    className="text-xs text-stone-500 dark:text-zinc-400 hover:text-amber-700 dark:hover:text-amber-400 transition-colors flex items-center gap-1 flex-shrink-0 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5 flex-shrink-0" />
                    <span>
                      {pickLang(lang, {
                        ar: 'تفريغ',
                        fr: 'Vider',
                        amz: 'ⵙⴼⴰⴹ',
                        en: 'Clear',
                        es: 'Vaciar',
                        zh: '清空',
                        pt: 'Limpar',
                        de: 'Leeren',
                        hi: 'साफ़ करें',
                      })}
                    </span>
                  </button>
                )}
              </div>

              {/* Optional Unlocked No-Wait Toggle when Admin unlocked it and currently OFF */}
              {noWaitSummary?.canClientToggle && !noWaitSummary.applied && onToggleNoWaitRequested && (
                <button
                  type="button"
                  onClick={onToggleNoWaitRequested}
                  className="w-full p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-500/35 text-xs font-bold text-amber-800 dark:text-amber-300 flex items-center justify-between gap-2 cursor-pointer"
                >
                  <span className="flex items-center gap-1.5 min-w-0 text-start">
                    <Unlock className="w-3.5 h-3.5 flex-shrink-0" />
                    <span className="leading-snug">
                      {pickLang(lang, {
                        ar: `تفعيل «موعد دون انتظار» (+${noWaitSummary.feeMAD} MAD)`,
                        fr: `Activer « Sans attente » (+${noWaitSummary.feeMAD} MAD)`,
                        amz: `ⵙⵎⵓⵙ «ⴱⵍⴰ ⵜⴰⵎⴰⵔⴰ» (+${noWaitSummary.feeMAD} MAD)`,
                        en: `Enable "No-Wait Priority" (+${noWaitSummary.feeMAD} MAD)`,
                        es: `Activar "Sin espera" (+${noWaitSummary.feeMAD} MAD)`,
                        zh: `启用“免排队优先” (+${noWaitSummary.feeMAD} MAD)`,
                        pt: `Ativar "Sem Espera" (+${noWaitSummary.feeMAD} MAD)`,
                        de: `"Ohne Wartezeit" aktivieren (+${noWaitSummary.feeMAD} MAD)`,
                        hi: `"बिना प्रतीक्षा" चालू करें (+${noWaitSummary.feeMAD} MAD)`,
                      })}
                    </span>
                  </span>
                  <Plus className="w-3.5 h-3.5 flex-shrink-0" />
                </button>
              )}

              {/* Items List */}
              {pricingResult.items.length === 0 ? (
                <div className="py-8 text-center text-stone-500 dark:text-zinc-400 text-xs">
                  <Scissors className="w-7 h-7 text-stone-300 dark:text-zinc-700 mx-auto mb-2" />
                  <p>{ui.emptyCart}</p>
                </div>
              ) : (
                <div className="space-y-2 max-h-[320px] overflow-y-auto pe-1">
                  {pricingResult.items.map((item) => {
                    const isNoWaitRow = item.serviceId === 'no-wait-fee' || Boolean(item.isLockedNoWaitFee);
                    const isLockedRow = isNoWaitRow && Boolean(noWaitSummary?.locked);
                    const canToggleNoWait = isNoWaitRow && Boolean(noWaitSummary?.canClientToggle) && Boolean(onToggleNoWaitRequested);

                    return (
                      <div
                        key={item.serviceId}
                        className={`p-3 rounded-xl border flex items-center justify-between gap-3 text-xs ${
                          isNoWaitRow
                            ? 'bg-amber-50/70 dark:bg-amber-950/25 border-amber-200 dark:border-amber-500/35'
                            : 'bg-stone-50 dark:bg-zinc-900/70 border-stone-200 dark:border-zinc-800'
                        }`}
                      >
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-1.5 min-w-0">
                            {isNoWaitRow && (
                              <Lock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                            )}
                            <span className="font-bold text-slate-900 dark:text-white truncate">{item.name}</span>
                            {(() => {
                              const matched = BASE_SERVICES.find((s) => s.id === item.serviceId);
                              const resolvedCartDuration =
                                resolvedTodayPricing.durationMap[item.serviceId] ?? matched?.durationMinutes;
                              return resolvedCartDuration ? (
                                <span className="text-[10px] font-medium tabular-nums text-stone-500 dark:text-zinc-400 flex-shrink-0">
                                  ({formatDuration(resolvedCartDuration)})
                                </span>
                              ) : null;
                            })()}
                          </div>
                          {item.discountApplied && (
                            <span className="text-[10px] text-emerald-700 dark:text-emerald-400 font-medium block truncate">
                              ✓ {item.discountApplied}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {item.originalPrice !== item.finalPrice && (
                            <span dir="ltr" className="font-mono text-stone-400 dark:text-zinc-500 line-through text-[11px] tabular-nums">
                              {item.originalPrice}
                            </span>
                          )}
                          <span
                            dir={item.finalPrice === 0 ? undefined : 'ltr'}
                            className={`font-mono font-black text-sm tabular-nums ${
                              item.finalPrice === 0
                                ? 'text-emerald-700 dark:text-emerald-300'
                                : 'text-slate-900 dark:text-white'
                            }`}
                          >
                            {item.finalPrice === 0 ? `🎁 ${getGiftLabel(lang)}` : `${item.finalPrice} MAD`}
                          </span>

                          {isLockedRow ? (
                            <span
                              className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300 text-[10px] font-black"
                              title={pickLang(lang, {
                                ar: 'إلزامي للخدمة الفردية',
                                fr: 'Obligatoire pour 1 service',
                                amz: 'ⵉⴱⵣⵣⵉⵣ',
                                en: 'Required for standalone service',
                                es: 'Obligatorio para 1 servicio',
                                zh: '单项预约必选',
                                pt: 'Obrigatório para 1 serviço',
                                de: 'Erforderlich für Einzelservice',
                                hi: 'अकेली सेवा के लिए अनिवार्य',
                              })}
                            >
                              {pickLang(lang, {
                                ar: 'إلزامي',
                                fr: 'Requis',
                                amz: 'ⵉⴱⵣⵣⵉⵣ',
                                en: 'Locked',
                                es: 'Fijo',
                                zh: '必选',
                                pt: 'Obrigatório',
                                de: 'Pflicht',
                                hi: 'अनिवार्य',
                              })}
                            </span>
                          ) : canToggleNoWait ? (
                            <button
                              type="button"
                              onClick={onToggleNoWaitRequested}
                              className="p-1 text-stone-400 hover:text-amber-700 dark:hover:text-amber-400 transition-colors cursor-pointer"
                              aria-label="Toggle No-Wait"
                            >
                              <Trash2 className="w-3.5 h-3.5 flex-shrink-0" />
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onToggleServiceId(item.serviceId)}
                              className="p-1 text-stone-400 hover:text-amber-700 dark:hover:text-amber-400 transition-colors cursor-pointer"
                              aria-label="Remove"
                            >
                              <Trash2 className="w-3.5 h-3.5 flex-shrink-0" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Discounts & Overrides Breakdown (Collapsed Until Tapped) */}
              {pricingResult.discountsBreakdown.length > 0 && (
                <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-500/30 text-xs overflow-hidden">
                  <button
                    type="button"
                    aria-expanded={isDiscountsExpanded}
                    onClick={() => setIsDiscountsExpanded((prev) => !prev)}
                    className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-start cursor-pointer hover:bg-emerald-100/50 dark:hover:bg-emerald-900/20 transition-colors"
                  >
                    <span className="font-bold text-emerald-800 dark:text-emerald-400 text-[11px] uppercase tracking-wider truncate">
                      {pickLang(lang, {
                        ar: 'التخفيض التلقائي المطبق',
                        fr: 'Remise Automatique Appliquée',
                        amz: 'ⴰⵙⵙⵏⵇⵙ ⵉⵜⵜⵓⵙⴽⴰⵔⵏ',
                        en: 'Automatic Discount Applied',
                        es: 'Descuento Automático',
                        zh: '已自动应用折扣',
                        pt: 'Desconto Automático Aplicado',
                        de: 'Automatischer Rabatt angewendet',
                        hi: 'स्वचालित छूट लागू',
                      })}
                    </span>
                    <span className="flex items-center gap-1.5 flex-shrink-0">
                      {pricingResult.totalSavings > 0 && (
                        <span dir="ltr" className="font-mono font-bold text-emerald-700 dark:text-emerald-300 text-[11px] tabular-nums">
                          -{pricingResult.totalSavings} MAD
                        </span>
                      )}
                      <ChevronDown
                        className={`w-3.5 h-3.5 flex-shrink-0 text-emerald-700 dark:text-emerald-400 transition-transform duration-200 ${
                          isDiscountsExpanded ? 'rotate-180' : ''
                        }`}
                      />
                    </span>
                  </button>

                  {isDiscountsExpanded && (
                    <div className="px-3.5 pb-3 pt-2 border-t border-emerald-200/80 dark:border-emerald-500/25 space-y-1.5">
                      {pricingResult.discountsBreakdown.map((disc, idx) => (
                        <div key={idx} className="flex justify-between items-center text-emerald-700 dark:text-emerald-300 text-[11px]">
                          <span>• {disc.title}</span>
                          <span dir="ltr" className="font-mono font-bold tabular-nums">-{disc.savedMAD} MAD</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Total & Savings Banner */}
              {pricingResult.items.length > 0 && (
                <div className="space-y-3 pt-3 border-t border-stone-200 dark:border-zinc-800">
                  {pricingResult.totalSavings > 0 && (
                    <div className="p-3 rounded-xl bg-amber-50/80 dark:bg-amber-500/10 border border-amber-200/80 dark:border-amber-500/30 flex items-center justify-between text-xs font-bold">
                      <span className="text-amber-900 dark:text-amber-300 flex items-center gap-1.5">
                        <Sparkles className="w-4 h-4 flex-shrink-0 text-amber-600 dark:text-amber-400" />
                        <span>{ui.savingsLabel}</span>
                      </span>
                      <span dir="ltr" className="font-mono text-base font-black text-emerald-700 dark:text-emerald-400 tabular-nums">
                        {pricingResult.totalSavings} MAD
                      </span>
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <span className="text-xs text-stone-600 dark:text-zinc-400 block">
                        {ui.totalLabel}{' '}
                        <span className="text-[10px] text-stone-500 dark:text-zinc-500 font-medium">
                          ({getCurrencyName(lang)})
                        </span>
                      </span>
                      {pricingResult.totalSavings > 0 && (
                        <span dir="ltr" className="text-[11px] text-stone-400 line-through font-mono inline-block tabular-nums">
                          {pricingResult.originalSubtotal} MAD
                        </span>
                      )}
                    </div>
                    <span dir="ltr" className="font-mono text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tabular-nums flex-shrink-0">
                      {pricingResult.finalTotal}{' '}
                      <span className="text-amber-700 dark:text-amber-400 text-lg">MAD</span>
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={onProceedToBooking}
                    className="w-full py-3.5 px-4 rounded-xl bg-amber-600 hover:bg-amber-500 active:scale-[0.98] text-white font-black text-sm flex items-center justify-center gap-2 shadow-sm transition-all cursor-pointer"
                  >
                    <span className="leading-tight text-center">{ui.proceedBtn}</span>
                    <ArrowRight className="w-4 h-4 flex-shrink-0 rtl:rotate-180" />
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
    </MotionConfig>
  );
};
