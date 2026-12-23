import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  Armchair,
  ArrowLeft,
  ArrowRight,
  Bike,
  CigaretteOff,
  Clock,
  Expand,
  Globe,
  MapPin,
  MessageSquareHeart,
  Phone,
  Printer,
  Scissors,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Trash2,
  Users,
  UtensilsCrossed,
  VolumeX,
  X,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { pickLang } from '../utils/i18n';
import {
  SalonRuleIconKey,
  SalonRuleItem,
  SalonRulesConfig,
  useSalonRulesConfig,
} from '../utils/salonRulesConfig';
import { SalonBoumlikCrest } from './BrandMark';
import { BidiToken } from './BidiToken';
import { ModalPortal } from './ModalPortal';
import {
  formatSalonDisplayPhone,
  useSalonProfileSettings,
} from '../utils/salonSettingsStore';
import { useSiteBrandConfig } from '../utils/siteBrandStore';
import { formatDateTimeDMY, useTimeFormatMode } from '../utils/dateFormat';

interface SalonRulesCardProps {
  variant?: 'compact' | 'page' | 'modal' | 'card' | 'trigger';
  isOpen?: boolean;
  onClose?: () => void;
  onOpenRulesPage?: () => void;
  onBack?: () => void;
  showPrintButton?: boolean;
  autoPrint?: boolean;
  onAutoPrintDone?: () => void;
  configOverride?: SalonRulesConfig;
}

const RULE_ICON_MAP: Record<SalonRuleIconKey, React.ComponentType<{ className?: string }>> = {
  bike: Bike,
  smoking: CigaretteOff,
  scissors: Scissors,
  trash: Trash2,
  noise: VolumeX,
  respect: MessageSquareHeart,
  chair: Armchair,
  wait: Clock,
  food: UtensilsCrossed,
  zone: ShieldAlert,
  phone: Smartphone,
  kids: Users,
};

function triggerDarkGoldA4Print(): void {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  const cls = 'printing-salon-rules';
  document.body.classList.add(cls);
  const cleanup = () => {
    document.body.classList.remove(cls);
    window.removeEventListener('afterprint', cleanup);
  };
  window.addEventListener('afterprint', cleanup);
  window.setTimeout(() => {
    try {
      window.print();
    } finally {
      window.setTimeout(cleanup, 600);
    }
  }, 120);
}

const RuleGridTile: React.FC<{
  rule: SalonRuleItem;
  displayNumber: string;
  compact?: boolean;
  forPrint?: boolean;
}> = ({ rule, displayNumber, compact = false, forPrint = false }) => {
  const Icon = RULE_ICON_MAP[rule.icon] || ShieldAlert;

  return (
    <div
      className={`relative rounded-xl border flex flex-col items-center text-center transition-colors ${
        forPrint
          ? 'p-2.5 bg-[#121318] border-[#D4AF37]/45'
          : compact
          ? 'p-3 bg-[#121318]/95 border-[#D4AF37]/30 hover:border-[#D4AF37]/65'
          : 'p-3.5 sm:p-4 bg-[#121318]/95 border-[#D4AF37]/35'
      }`}
    >
      <BidiToken className="absolute top-1.5 end-2 font-mono text-[9px] font-black text-[#D4AF37]/75 tracking-wider">
        {displayNumber}
      </BidiToken>

      <div
        className={`relative rounded-full flex items-center justify-center mb-2 shrink-0 border-2 ${
          forPrint ? 'w-11 h-11' : compact ? 'w-10 h-10' : 'w-12 h-12'
        } ${
          rule.isProhibition
            ? 'bg-[#1B0F10] border-[#D4AF37] text-[#F5D77A]'
            : 'bg-[#161914] border-[#D4AF37] text-[#F5D77A]'
        }`}
      >
        <Icon className={forPrint ? 'w-5 h-5' : compact ? 'w-4.5 h-4.5' : 'w-5.5 h-5.5'} />
        {rule.isProhibition && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-full border-2 border-red-500/80 flex items-center justify-center"
          >
            <span className="w-full h-[2px] bg-red-500/85 rotate-45 rounded-full" />
          </span>
        )}
      </div>

      <h4
        className={`font-black text-[#F9E7A8] leading-snug ${
          forPrint ? 'text-[11.5px]' : 'text-xs sm:text-[13px]'
        }`}
      >
        {rule.titleAr}
      </h4>

      {rule.descAr && (
        <p
          className={`text-zinc-300/90 leading-snug mt-0.5 ${
            forPrint ? 'text-[9.5px]' : 'text-[10.5px] sm:text-[11px]'
          }`}
        >
          {rule.descAr}
        </p>
      )}
    </div>
  );
};

interface PosterSurfaceProps {
  id?: string;
  forPrint?: boolean;
  config: SalonRulesConfig;
  phoneDisplay: string;
  displayUrl: string;
  mapsUrl: string;
  enabledSocials: Array<{ id: string; label: string; handle: string; url: string }>;
  websiteQrUrl: string;
  mapsQrUrl: string;
}

const SalonRulesPosterSurface: React.FC<PosterSurfaceProps> = ({
  id,
  forPrint = false,
  config,
  phoneDisplay,
  displayUrl,
  mapsUrl,
  enabledSocials,
  websiteQrUrl,
  mapsQrUrl,
}) => {
  const visibleRules = useMemo(
    () => config.rules.filter((r) => r.visible),
    [config.rules]
  );

  const gridColsClass = useMemo(() => {
    if (forPrint) {
      if (visibleRules.length > 12) return 'grid-cols-4 gap-2.5';
      return 'grid-cols-3 gap-3';
    }
    return 'grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-3';
  }, [forPrint, visibleRules.length]);

  const showSocialBlock = config.showSocialLinks && enabledSocials.length > 0;
  const showQrBlock = config.showQrCodes && Boolean(websiteQrUrl || mapsQrUrl);

  return (
    <div
      id={id}
      dir="rtl"
      lang="ar"
      className={`relative overflow-hidden bg-[#09090B] text-white border-2 border-[#D4AF37] ${
        forPrint
          ? 'w-[210mm] h-[297mm] mx-auto p-[10mm] rounded-none flex flex-col justify-between'
          : 'rounded-2xl p-5 sm:p-7 shadow-2xl'
      }`}
    >
      {/* Inner hairline gold poster frame */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute border border-[#D4AF37]/40 ${
          forPrint ? 'inset-[5mm] rounded-sm' : 'inset-2 sm:inset-2.5 rounded-xl'
        }`}
      />

      {/* Corner gold geometric ornaments */}
      <span aria-hidden="true" className="pointer-events-none absolute top-3 start-3 w-4 h-4 border-t-2 border-s-2 border-[#D4AF37]" />
      <span aria-hidden="true" className="pointer-events-none absolute top-3 end-3 w-4 h-4 border-t-2 border-e-2 border-[#D4AF37]" />
      <span aria-hidden="true" className="pointer-events-none absolute bottom-3 start-3 w-4 h-4 border-b-2 border-s-2 border-[#D4AF37]" />
      <span aria-hidden="true" className="pointer-events-none absolute bottom-3 end-3 w-4 h-4 border-b-2 border-e-2 border-[#D4AF37]" />

      {/* Header Emblem & Title */}
      <div className="relative z-10 text-center space-y-1.5 pb-3 border-b border-[#D4AF37]/35">
        <div className="flex justify-center">
          <div className="p-1 rounded-2xl border border-[#D4AF37]/60 bg-[#121318]">
            <SalonBoumlikCrest
              className={forPrint ? 'w-12 h-12' : 'w-12 h-12'}
              alt="Salon Boumlik"
            />
          </div>
        </div>

        <div className="inline-flex items-center gap-2 text-[10px] sm:text-[11px] font-bold tracking-widest text-[#D4AF37] uppercase">
          <span className="h-[1px] w-6 bg-[#D4AF37]/60" aria-hidden="true" />
          <BidiToken>SALON BOUMLIK • TAROUDANT</BidiToken>
          <span className="h-[1px] w-6 bg-[#D4AF37]/60" aria-hidden="true" />
        </div>

        <h3
          className={`font-black font-display tracking-tight text-transparent bg-clip-text bg-gradient-to-b from-[#FFF3C4] via-[#E5C158] to-[#B8860B] ${
            forPrint ? 'text-3xl leading-tight' : 'text-3xl sm:text-4xl'
          }`}
        >
          {config.posterTitleAr || 'قوانين المحل'}
        </h3>

        {config.posterSubtitleAr && (
          <p className="text-[11px] sm:text-xs text-zinc-300 max-w-xl mx-auto leading-relaxed">
            {config.posterSubtitleAr}
          </p>
        )}
      </div>

      {/* Dynamic Visible Rules Grid */}
      <div className={`relative z-10 grid ${gridColsClass} ${forPrint ? 'my-auto py-3' : 'pt-5'}`}>
        {visibleRules.length > 0 ? (
          visibleRules.map((rule, idx) => (
            <RuleGridTile
              key={rule.id}
              rule={rule}
              displayNumber={String(idx + 1).padStart(2, '0')}
              forPrint={forPrint}
            />
          ))
        ) : (
          <div className="col-span-full py-8 text-center text-xs text-zinc-400">
            لا توجد قواعد مفعّلة حالياً للعرض.
          </div>
        )}
      </div>

      {/* Footer Signature, Social Links, Website/Maps & Optional QR Codes */}
      <div className="relative z-10 mt-3 pt-3 border-t border-[#D4AF37]/35 space-y-2.5">
        {config.footerNoteAr && (
          <p className="text-center text-xs sm:text-sm font-black text-[#F5D77A]">
            {config.footerNoteAr}
          </p>
        )}

        {(showSocialBlock || showQrBlock) && (
          <div
            className={`flex flex-wrap items-center justify-center gap-4 ${
              forPrint ? 'pt-1' : 'pt-1.5'
            }`}
          >
            {showSocialBlock && (
              <div className="flex flex-wrap items-center justify-center gap-1.5 max-w-lg">
                {enabledSocials.slice(0, 6).map((soc) => (
                  <span
                    key={soc.id}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-[#D4AF37]/35 bg-[#121318] text-[10px] text-zinc-200"
                  >
                    <span className="font-bold text-[#F5D77A]">{soc.label}</span>
                    <span aria-hidden="true" className="text-zinc-500">•</span>
                    <BidiToken className="font-mono text-zinc-300">{soc.handle}</BidiToken>
                  </span>
                ))}
              </div>
            )}

            {showQrBlock && (
              <div className="flex items-center justify-center gap-3 shrink-0">
                {websiteQrUrl && (
                  <div className="flex flex-col items-center gap-1">
                    <div className="p-1 rounded-lg bg-white border border-[#D4AF37]">
                      <img
                        src={websiteQrUrl}
                        alt="Salon Boumlik Website QR"
                        className={forPrint ? 'w-14 h-14 sb-qr-crisp block' : 'w-14 h-14 sb-qr-crisp block'}
                      />
                    </div>
                    <span className="text-[9px] font-bold text-[#F5D77A]">الموقع والحجز</span>
                  </div>
                )}
                {mapsQrUrl && (
                  <div className="flex flex-col items-center gap-1">
                    <div className="p-1 rounded-lg bg-white border border-[#D4AF37]">
                      <img
                        src={mapsQrUrl}
                        alt="Salon Boumlik Google Maps QR"
                        className={forPrint ? 'w-14 h-14 sb-qr-crisp block' : 'w-14 h-14 sb-qr-crisp block'}
                      />
                    </div>
                    <span className="text-[9px] font-bold text-[#F5D77A]">Google Maps</span>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {config.showWebsiteAndMaps && (
          <div className="flex flex-wrap items-center justify-center gap-2.5 text-[10.5px] sm:text-[11px] text-zinc-300">
            <span className="inline-flex items-center gap-1">
              <MapPin className="w-3.5 h-3.5 text-[#D4AF37]" />
              <span>شارع بئر أنزران، تارودانت</span>
            </span>
            <span aria-hidden="true" className="text-[#D4AF37]/60">•</span>
            <span className="inline-flex items-center gap-1">
              <Phone className="w-3.5 h-3.5 text-[#D4AF37]" />
              <BidiToken className="font-mono font-bold text-[#F9E7A8]">
                {phoneDisplay}
              </BidiToken>
            </span>
            <span aria-hidden="true" className="text-[#D4AF37]/60">•</span>
            <span className="inline-flex items-center gap-1">
              <Globe className="w-3.5 h-3.5 text-[#D4AF37]" />
              <BidiToken className="font-mono text-zinc-300">{displayUrl}</BidiToken>
            </span>
            {mapsUrl && !forPrint && (
              <>
                <span aria-hidden="true" className="text-[#D4AF37]/60">•</span>
                <a
                  href={mapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#F5D77A] hover:underline font-bold"
                >
                  Google Maps
                </a>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export const SalonRulesCard: React.FC<SalonRulesCardProps> = ({
  variant = 'compact',
  isOpen = false,
  onClose,
  onOpenRulesPage,
  onBack,
  showPrintButton = true,
  autoPrint = false,
  onAutoPrintDone,
  configOverride,
}) => {
  const { lang, isRtl } = useLanguage();
  useTimeFormatMode();
  const [storedConfig] = useSalonRulesConfig();
  const config = configOverride || storedConfig;
  const salonSettings = useSalonProfileSettings();
  const siteBrand = useSiteBrandConfig();
  const [modalOpen, setModalOpen] = useState(false);
  const [websiteQrUrl, setWebsiteQrUrl] = useState('');
  const [mapsQrUrl, setMapsQrUrl] = useState('');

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

  const effectiveModalOpen = variant === 'modal' ? isOpen : modalOpen;
  const needsQr = config.showQrCodes && (variant === 'page' || effectiveModalOpen);

  useEffect(() => {
    if (!needsQr) return;
    let active = true;
    QRCode.toDataURL(websiteFullUrl, { width: 220, margin: 1, errorCorrectionLevel: 'M' })
      .then((url) => {
        if (active) setWebsiteQrUrl(url);
      })
      .catch(() => {
        if (active) setWebsiteQrUrl('');
      });

    if (mapsUrl && /^https?:\/\//i.test(mapsUrl)) {
      QRCode.toDataURL(mapsUrl, { width: 220, margin: 1, errorCorrectionLevel: 'M' })
        .then((url) => {
          if (active) setMapsQrUrl(url);
        })
        .catch(() => {
          if (active) setMapsQrUrl('');
        });
    } else {
      setMapsQrUrl('');
    }
    return () => {
      active = false;
    };
  }, [needsQr, websiteFullUrl, mapsUrl]);

  const closeEffectiveModal = () => {
    if (variant === 'modal') {
      onClose?.();
    } else {
      setModalOpen(false);
    }
  };

  useEffect(() => {
    if (!effectiveModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        closeEffectiveModal();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [effectiveModalOpen]);

  useEffect(() => {
    if (variant === 'modal' && isOpen && autoPrint) {
      const timer = window.setTimeout(() => {
        triggerDarkGoldA4Print();
        onAutoPrintDone?.();
      }, 260);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [variant, isOpen, autoPrint, onAutoPrintDone]);

  const shouldRenderPrintPortal = effectiveModalOpen || variant === 'page';

  const printPortalNode = shouldRenderPrintPortal ? (
    <ModalPortal>
      <div className="salon-rules-print-root hidden">
        <SalonRulesPosterSurface
          id="printable-salon-rules"
          forPrint
          config={config}
          phoneDisplay={phoneDisplay}
          displayUrl={displayUrl}
          mapsUrl={mapsUrl}
          enabledSocials={enabledSocials}
          websiteQrUrl={websiteQrUrl}
          mapsQrUrl={mapsQrUrl}
        />
      </div>
    </ModalPortal>
  ) : null;

  const modalNode = effectiveModalOpen ? (
    <ModalPortal>
      <div
        className="fixed inset-0 z-[120] bg-black/80 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
        onClick={closeEffectiveModal}
      >
        <div
          dir={isRtl ? 'rtl' : 'ltr'}
          lang={lang}
          onClick={(e) => e.stopPropagation()}
          className="relative w-full max-w-4xl max-h-[92vh] overflow-y-auto rounded-2xl bg-[#0B0C10] border border-[#D4AF37]/40 p-3 sm:p-4 space-y-3 shadow-2xl"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-zinc-800">
            <div className="flex items-center gap-2 text-xs sm:text-sm font-black text-[#F5D77A]">
              <ShieldCheck className="w-4 h-4 text-[#D4AF37] shrink-0" />
              <span>{config.posterTitleAr || 'قوانين المحل'}</span>
              <span aria-hidden="true" className="text-zinc-600">•</span>
              <BidiToken className="text-xs font-bold text-zinc-400">
                Salon Boumlik (A4)
              </BidiToken>
            </div>

            <div className="flex items-center gap-2">
              {showPrintButton && (
                <button
                  type="button"
                  onClick={triggerDarkGoldA4Print}
                  className="min-h-[36px] px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#B8860B] hover:from-[#E5C158] hover:to-[#D4AF37] text-black font-black text-xs inline-flex items-center gap-1.5 cursor-pointer shadow-sm"
                >
                  <Printer className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {pickLang(lang, { ar: 'طباعة A4', fr: 'Imprimer A4', en: 'Print A4' })}
                  </span>
                </button>
              )}
              <button
                type="button"
                onClick={closeEffectiveModal}
                aria-label={pickLang(lang, { ar: 'إغلاق', fr: 'Fermer', en: 'Close' })}
                className="w-9 h-9 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-200 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <SalonRulesPosterSurface
            config={config}
            phoneDisplay={phoneDisplay}
            displayUrl={displayUrl}
            mapsUrl={mapsUrl}
            enabledSocials={enabledSocials}
            websiteQrUrl={websiteQrUrl}
            mapsQrUrl={mapsQrUrl}
          />
        </div>
      </div>
    </ModalPortal>
  ) : null;

  if (variant === 'modal') {
    return (
      <>
        {modalNode}
        {printPortalNode}
      </>
    );
  }

  if (variant === 'page') {
    return (
      <>
        <section
          dir={isRtl ? 'rtl' : 'ltr'}
          lang={lang}
          className="max-w-4xl mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              {onBack && (
                <button
                  type="button"
                  onClick={onBack}
                  className="min-h-[38px] px-3 rounded-xl bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 hover:border-amber-500/50 text-slate-800 dark:text-zinc-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {isRtl ? <ArrowRight className="w-4 h-4" /> : <ArrowLeft className="w-4 h-4" />}
                  <span>{pickLang(lang, { ar: 'رجوع', fr: 'Retour', en: 'Back' })}</span>
                </button>
              )}
              <div>
                <h1 className="text-base sm:text-lg font-black text-slate-900 dark:text-white">
                  {config.posterTitleAr || 'قوانين المحل'}
                </h1>
                {config.updatedAt && (
                  <p className="text-[11px] text-stone-500 dark:text-zinc-400 font-mono">
                    {pickLang(lang, { ar: 'آخر تحديث:', fr: 'Mis à jour :', en: 'Updated:' })}{' '}
                    <BidiToken>{formatDateTimeDMY(config.updatedAt)}</BidiToken>
                  </p>
                )}
              </div>
            </div>

            {showPrintButton && (
              <button
                type="button"
                onClick={triggerDarkGoldA4Print}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-[#0B0C10] hover:bg-zinc-900 border border-[#D4AF37] text-[#F5D77A] text-xs font-black inline-flex items-center gap-2 cursor-pointer shadow-sm"
              >
                <Printer className="w-4 h-4 text-[#D4AF37]" />
                <span>
                  {pickLang(lang, { ar: 'طباعة A4 (أسود وذهبي)', fr: 'Imprimer A4', en: 'Print A4' })}
                </span>
              </button>
            )}
          </div>

          <SalonRulesPosterSurface
            config={config}
            phoneDisplay={phoneDisplay}
            displayUrl={displayUrl}
            mapsUrl={mapsUrl}
            enabledSocials={enabledSocials}
            websiteQrUrl={websiteQrUrl}
            mapsQrUrl={mapsQrUrl}
          />
        </section>
        {printPortalNode}
      </>
    );
  }

  // Default compact link/button (used on Home & Booking without bloating layout)
  return (
    <>
      <div className="flex justify-center">
        <button
          type="button"
          onClick={() => {
            if (onOpenRulesPage) {
              onOpenRulesPage();
            } else {
              setModalOpen(true);
            }
          }}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0B0C10] hover:bg-zinc-900 border border-[#D4AF37]/60 text-[#F5D77A] text-xs font-black shadow-xs transition-colors cursor-pointer"
        >
          <ShieldCheck className="w-4 h-4 text-[#D4AF37] shrink-0" />
          <span>{config.posterTitleAr || 'قوانين المحل'}</span>
          <Expand className="w-3.5 h-3.5 opacity-75 shrink-0" />
        </button>
      </div>
      {modalNode}
      {printPortalNode}
    </>
  );
};
