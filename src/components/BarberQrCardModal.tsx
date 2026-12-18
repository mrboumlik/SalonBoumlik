import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Moon,
  Printer,
  QrCode,
  RefreshCw,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { OFFICIAL_SALON_BOUMLIK_BRAND_ASSETS, SALON_INFO } from '../data/barbershopData';
import {
  BarberQrCardSubject,
  BarberQrCardTheme,
  CANONICAL_CHAIR_BARBERS,
  buildBarberBookingUrl,
  buildBarberDisplayShortUrl,
  downloadBarberChairQrCardPng,
  generateBarberBookingQrDataUrl,
  getBarberChairConfig,
} from '../utils/barberQr';
import { pickLang } from '../utils/i18n';
import { safeCopyToClipboard } from '../utils/safeBrowser';
import { showToast } from '../utils/notifications';
import { ModalPortal } from './ModalPortal';

interface BarberQrCardModalProps {
  barber: BarberQrCardSubject | null;
  onClose: () => void;
}

export const BarberQrCardModal: React.FC<BarberQrCardModalProps> = ({
  barber: initialBarber,
  onClose,
}) => {
  const { lang } = useLanguage();
  const [selectedBarberId, setSelectedBarberId] = useState<string>(
    initialBarber?.id || 'hassan'
  );
  const [cardTheme, setCardTheme] = useState<BarberQrCardTheme>('dark');
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);
  const [downloading, setDownloading] = useState(false);

  // Sync initial barber when opened
  useEffect(() => {
    if (initialBarber?.id) {
      setSelectedBarberId(initialBarber.id);
    }
  }, [initialBarber]);

  // Build the list of selectable chair barbers (Canonical 4 + any custom initial barber)
  const chairBarbersList = useMemo(() => {
    const list = [...CANONICAL_CHAIR_BARBERS];
    if (
      initialBarber &&
      !list.some((b) => b.id.toLowerCase() === initialBarber.id.toLowerCase())
    ) {
      list.push(initialBarber);
    }
    return list;
  }, [initialBarber]);

  // Active subject for preview and export
  const activeSubject: BarberQrCardSubject = useMemo(() => {
    const matched = chairBarbersList.find(
      (b) => b.id.toLowerCase() === selectedBarberId.toLowerCase()
    );
    if (matched) return matched;
    if (initialBarber) return initialBarber;
    return CANONICAL_CHAIR_BARBERS[0];
  }, [chairBarbersList, selectedBarberId, initialBarber]);

  const chairCfg = useMemo(
    () =>
      getBarberChairConfig(
        activeSubject.id,
        activeSubject.nameAr,
        activeSubject.nameFr
      ),
    [activeSubject]
  );

  const bookingUrl = useMemo(
    () => buildBarberBookingUrl(activeSubject.id),
    [activeSubject.id]
  );
  const shortDisplayUrl = useMemo(
    () => buildBarberDisplayShortUrl(activeSubject.id),
    [activeSubject.id]
  );

  // Generate crisp QR code on barber switch
  useEffect(() => {
    let active = true;
    void generateBarberBookingQrDataUrl(activeSubject.id, 540)
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [activeSubject.id]);

  if (!initialBarber && !selectedBarberId) return null;

  const handleCopyLink = async () => {
    const ok = await safeCopyToClipboard(bookingUrl);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
      showToast(
        pickLang(lang, {
          ar: 'تم نسخ رابط الحجز المباشر ✓',
          fr: 'Lien de réservation copié ✓',
          amz: 'ⵉⵜⵜⵓⵏⵖⵍ ⵓⵙⵖⵏ ⵏ ⵓⵙⵉⵀⵍ ✓',
          en: 'Direct booking link copied ✓',
          es: 'Enlace de reserva copiado ✓',
          zh: '直接预约链接已复制 ✓',
          pt: 'Ligação de marcação copiada ✓',
          de: 'Buchungslink kopiert ✓',
          hi: 'बुकिंग लिंक कॉपी हो गया ✓',
        }),
        shortDisplayUrl,
        'success'
      );
    }
  };

  const handleDownloadPng = async () => {
    if (downloading) return;
    setDownloading(true);
    try {
      await downloadBarberChairQrCardPng({
        barber: activeSubject,
        lang,
        existingQrDataUrl: qrDataUrl || undefined,
        theme: cardTheme,
      });
      const themeLabel = cardTheme === 'light' ? 'Light Luxury' : 'Dark Gold';
      showToast(
        pickLang(lang, {
          ar: `تم تحميل بطاقة ${chairCfg.chairLabelAr} (${chairCfg.normalizedNameAr} • ${themeLabel}) بدقة 300 DPI جاهزة للطباعة ✓`,
          fr: `Carte ${chairCfg.chairLabelFr} (${chairCfg.normalizedNameFr} • ${themeLabel}) 300 DPI téléchargée ✓`,
          amz: `ⵜⴻⵜⵜⵓⴳⵎ ⵜⴽⴰⵕⴹⴰ ${chairCfg.chairLabelAr} (${themeLabel}) ✓`,
          en: `Print-ready 300 DPI card downloaded for ${chairCfg.chairLabelFr} (${chairCfg.normalizedNameFr} • ${themeLabel}) ✓`,
          es: `Tarjeta lista para imprimir descargada para ${chairCfg.chairLabelFr} (${themeLabel}) ✓`,
          zh: `已下载 ${chairCfg.chairLabelFr} 的 300 DPI 打印版卡片 (${themeLabel}) ✓`,
          pt: `Cartão de impressão 300 DPI transferido para ${chairCfg.chairLabelFr} (${themeLabel}) ✓`,
          de: `Druckfertige 300-DPI-Karte für ${chairCfg.chairLabelFr} (${themeLabel}) heruntergeladen ✓`,
          hi: `${chairCfg.chairLabelFr} के लिए प्रिंट-रेडी 300 DPI कार्ड डाउनलोड हो गया (${themeLabel}) ✓`,
        }),
        '',
        'success'
      );
    } catch (err) {
      console.error('Download card error:', err);
      showToast(
        pickLang(lang, {
          ar: 'تعذر إنشاء صورة بطاقة QR حالياً.',
          fr: 'Impossible de générer la carte QR.',
          amz: 'ⵓⵔ ⵉⵣⵎⵉⵔ ⴰⴷ ⵉⵙⴽⵔ ⵜⴰⴽⴰⵕⴹⴰ QR.',
          en: 'Unable to generate QR card image right now.',
          es: 'No se pudo generar la tarjeta QR ahora.',
          zh: '暂时无法生成二维码卡片图片。',
          pt: 'Não foi possível gerar a imagem do cartão QR agora.',
          de: 'QR-Kartenbild konnte derzeit nicht erstellt werden.',
          hi: 'अभी QR कार्ड छवि बनाना संभव नहीं है।',
        }),
        '',
        'warning'
      );
    } finally {
      setDownloading(false);
    }
  };

  const handleDirectPrint = () => {
    if (typeof window === 'undefined') return;
    document.body.classList.add('printing-chair-card');
    const cleanup = () => {
      document.body.classList.remove('printing-chair-card');
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    window.print();
    setTimeout(cleanup, 2500);
  };

  return (
    <ModalPortal>
      <div
        className="fixed inset-0 z-[115] flex items-center justify-center p-3 sm:p-5 sb-modal-backdrop overflow-y-auto"
        role="dialog"
        aria-modal="true"
        aria-labelledby="barber-qr-modal-title"
      >
        <div className="w-full max-w-xl my-auto rounded-3xl bg-[#0F1017] border border-amber-500/40 shadow-2xl overflow-hidden text-xs text-white">
          {/* Top Luxury Gold Accent Bar */}
          <div className="h-1.5 w-full bg-gradient-to-r from-amber-600 via-yellow-400 to-amber-600" />

          <div className="p-4 sm:p-6 space-y-4 sm:space-y-5">
            {/* Modal Header */}
            <div className="flex items-start justify-between gap-3 border-b border-zinc-800/80 pb-3 sm:pb-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-400 shadow-[0_0_8px_rgba(245,158,11,0.6)]" />
                  <h3
                    id="barber-qr-modal-title"
                    className="text-base sm:text-lg font-black text-white tracking-wide"
                  >
                    {pickLang(lang, {
                      ar: 'بطاقات QR لكراسي الحلاقة • Salon Boumlik',
                      fr: 'Cartes QR Fauteuils • Salon Boumlik',
                      amz: 'ⵜⵉⴽⴰⵕⴹⵉⵡⵉⵏ QR ⵏ ⵉⵙⵉⵎⴰⵏ • Salon Boumlik',
                      en: 'Barber Chair QR Cards • Salon Boumlik',
                      es: 'Tarjetas QR de Sillones • Salon Boumlik',
                      zh: '理发椅专属二维码卡 • Salon Boumlik',
                      pt: 'Cartões QR de Cadeira • Salon Boumlik',
                      de: 'Stuhl-QR-Karten • Salon Boumlik',
                      hi: 'नाई की कुर्सी QR कार्ड • Salon Boumlik',
                    })}
                  </h3>
                </div>
                <p className="text-[11px] sm:text-xs text-amber-200/80 mt-1">
                  {pickLang(lang, {
                    ar: 'تصميم فاخر مقاس (10x15cm / A6) جاهز للطباعة والتعليق أمام المرايا والكراسي بتارودانت',
                    fr: 'Format 10x15cm / A6 prêt pour lamination mate et miroirs à Taroudant',
                    amz: 'ⴰⵙⴽⴽⵉⵍ 10x15cm ⵉⴳⴰⵏ ⴰⵔⴰⵎⵙⴰⵏ ⵉ ⵜⵉⴼⵉⵡⵉⵏ',
                    en: 'Luxury print-ready 10x15cm / A6 layout for salon mirrors and chair stations in Taroudant',
                    es: 'Plantilla 10x15cm / A6 lista para imprimir y colgar en espejos',
                    zh: '10x15厘米/A6 标准尺寸奢华设计，适合打印过塑后挂在镜前',
                    pt: 'Modelo luxo 10x15cm / A6 pronto para impressão e plastificação',
                    de: 'Druckfertiges 10x15cm / A6 Luxuslayout für Spiegel & Stühle',
                    hi: 'दर्पण और कुर्सियों के लिए लक्ज़री 10x15cm / A6 प्रिंट-रेडी टेम्पलेट',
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

            {/* Chair Switcher Tabs (Hassan, Anouar, Lahcen, Hamza) */}
            <div className="space-y-1.5">
              <label className="text-[11px] font-bold text-zinc-400 block">
                {pickLang(lang, {
                  ar: 'اختر كرسي الحلاق للعرض والطباعة:',
                  fr: 'Sélectionnez le fauteuil du coiffeur :',
                  amz: 'ⴼⵔⵏ ⴰⵙⵉⵎ ⵏ ⵓⵃⴼⴼⴰⴼ :',
                  en: 'Select barber chair to preview & print:',
                  es: 'Selecciona el sillón del barbero:',
                  zh: '选择理发师机位卡片：',
                  pt: 'Selecione a cadeira do barbeiro:',
                  de: 'Wählen Sie den Friseurstuhl:',
                  hi: 'पूर्वावलोकन और प्रिंट के लिए नाई की कुर्सी चुनें:',
                })}
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {chairBarbersList.map((b) => {
                  const bCfg = getBarberChairConfig(b.id, b.nameAr, b.nameFr);
                  const isSelected =
                    b.id.toLowerCase() === selectedBarberId.toLowerCase();
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => setSelectedBarberId(b.id)}
                      className={`min-h-[44px] px-2.5 py-2 rounded-xl text-xs font-bold flex flex-col items-center justify-center text-center transition-all cursor-pointer border ${
                        isSelected
                          ? 'bg-gradient-to-b from-amber-500/25 to-amber-600/10 border-amber-400 text-white shadow-md shadow-amber-500/10 ring-1 ring-amber-400/40'
                          : 'bg-zinc-900/80 hover:bg-zinc-800 border-zinc-800 text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      <span className="text-[10px] uppercase font-mono tracking-wider text-amber-300 font-bold">
                        {bCfg.chairLabelAr}
                      </span>
                      <span className="text-[11.5px] font-black truncate max-w-full">
                        {bCfg.normalizedNameAr.split(' ')[0]} {bCfg.normalizedNameAr.split(' ')[1] || ''}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Optional Print Theme Toggle (Dark Gold vs Light Luxury) */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 p-2.5 rounded-2xl bg-zinc-900/70 border border-zinc-800">
              <div className="flex items-center gap-1.5 text-zinc-300">
                <Sparkles className="w-4 h-4 text-amber-400 shrink-0" />
                <span className="text-[11px] font-bold">
                  {pickLang(lang, {
                    ar: 'طراز وخلفية البطاقة للطباعة:',
                    fr: 'Thème et fond pour impression :',
                    amz: 'ⵜⴰⵡⵍⴰⴼⵜ ⵏ ⵜⴽⴰⵕⴹⴰ :',
                    en: 'Print card style & background:',
                    es: 'Tema y fondo de la tarjeta:',
                    zh: '打印卡片配色与背景：',
                    pt: 'Tema e fundo do cartão:',
                    de: 'Kartenstil & Hintergrund:',
                    hi: 'प्रिंट कार्ड शैली और पृष्ठभूमि:',
                  })}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setCardTheme('dark')}
                  className={`min-h-[34px] px-3 py-1 rounded-xl text-[11px] font-black flex items-center justify-center gap-1.5 transition-all cursor-pointer border ${
                    cardTheme === 'dark'
                      ? 'bg-[#181924] border-amber-400 text-amber-300 shadow-xs ring-1 ring-amber-400/30'
                      : 'bg-zinc-800/80 border-transparent text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  <Moon className="w-3.5 h-3.5 text-amber-400" />
                  <span>
                    {pickLang(lang, {
                      ar: 'Dark Gold (افتراضي)',
                      fr: 'Dark Gold (Défaut)',
                      amz: 'Dark Gold (ⴰⵎⵣⵡⴰⵔ)',
                      en: 'Dark Gold (Default)',
                      es: 'Dark Gold (Predeterminado)',
                      zh: '黑金奢华 (默认)',
                      pt: 'Dark Gold (Predefinido)',
                      de: 'Dark Gold (Standard)',
                      hi: 'डार्क गोल्ड (डिफ़ॉल्ट)',
                    })}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setCardTheme('light')}
                  className={`min-h-[34px] px-3 py-1 rounded-xl text-[11px] font-black flex items-center justify-center gap-1.5 transition-all cursor-pointer border ${
                    cardTheme === 'light'
                      ? 'bg-[#FAF8F4] border-amber-600 text-amber-950 shadow-xs ring-1 ring-amber-500/30'
                      : 'bg-zinc-800/80 border-transparent text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  <Sun className="w-3.5 h-3.5 text-amber-600" />
                  <span>
                    {pickLang(lang, {
                      ar: 'Light Luxury (عاجي فاخر)',
                      fr: 'Light Luxury (Ivoire)',
                      amz: 'Light Luxury (ⴰⵎⵍⵍⴰⵍ)',
                      en: 'Light Luxury (Cream/Gold)',
                      es: 'Light Luxury (Crema/Oro)',
                      zh: '香槟象牙白 (省墨/防反光)',
                      pt: 'Light Luxury (Marfim)',
                      de: 'Light Luxury (Creme/Gold)',
                      hi: 'लाइट लक्ज़री (क्रीम/गोल्ड)',
                    })}
                  </span>
                </button>
              </div>
            </div>

            {/* Interactive Luxury Print Preview Card Container */}
            <div className="relative p-3 sm:p-4 rounded-2xl bg-[#07080B] border border-amber-500/20 shadow-inner flex flex-col items-center">
              {/* Actual Printable 10x15cm Frame (#printable-chair-card) */}
              <div
                id="printable-chair-card"
                className={`w-full max-w-[340px] sm:max-w-[360px] aspect-[2/3] rounded-2xl border-2 border-[#D4AF37] p-4 sm:p-5 flex flex-col justify-between items-center text-center relative overflow-hidden select-none transition-colors duration-200 ${
                  cardTheme === 'light'
                    ? 'bg-[#FAF8F4] text-slate-900 shadow-xl'
                    : 'bg-[#090A0E] text-white shadow-2xl'
                }`}
              >
                {/* Inner Decorative Framing & Corner Flourishes */}
                <div
                  className={`absolute inset-2 sm:inset-2.5 rounded-xl border pointer-events-none transition-colors ${
                    cardTheme === 'light' ? 'border-[#B45309]/30' : 'border-[#D4AF37]/40'
                  }`}
                />
                <span className="absolute top-3 left-3 w-1.5 h-1.5 bg-[#D4AF37] rotate-45 pointer-events-none" />
                <span className="absolute top-3 right-3 w-1.5 h-1.5 bg-[#D4AF37] rotate-45 pointer-events-none" />
                <span className="absolute bottom-3 left-3 w-1.5 h-1.5 bg-[#D4AF37] rotate-45 pointer-events-none" />
                <span className="absolute bottom-3 right-3 w-1.5 h-1.5 bg-[#D4AF37] rotate-45 pointer-events-none" />

                {/* Top Section: Brand Emblem on Contrast Badge & Location Tag */}
                <div className="w-full pt-1 z-10 flex flex-col items-center">
                  <div
                    className={`px-3.5 py-1.5 rounded-xl border flex items-center justify-center transition-colors ${
                      cardTheme === 'light'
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
                      className="h-9 sm:h-11 w-auto object-contain select-none filter drop-shadow"
                    />
                  </div>
                  <div
                    className={`mt-1.5 text-[9px] sm:text-[10px] font-bold tracking-[0.2em] uppercase transition-colors ${
                      cardTheme === 'light' ? 'text-amber-900' : 'text-[#C5A880]'
                    }`}
                  >
                    TAROUDANT • EST. 2016
                  </div>
                  <div className="mt-1 flex items-center justify-center gap-2 w-36">
                    <span
                      className={`h-px flex-1 bg-gradient-to-r from-transparent ${
                        cardTheme === 'light' ? 'to-amber-700/50' : 'to-[#D4AF37]/60'
                      }`}
                    />
                    <span className="w-1.5 h-1.5 bg-[#D4AF37] rotate-45" />
                    <span
                      className={`h-px flex-1 bg-gradient-to-l from-transparent ${
                        cardTheme === 'light' ? 'to-amber-700/50' : 'to-[#D4AF37]/60'
                      }`}
                    />
                  </div>
                </div>

                {/* Middle Section A: Chair Badge & Normalized Barber Typography */}
                <div className="w-full z-10 my-1 flex flex-col items-center">
                  <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-gradient-to-r from-[#E5C378] via-[#D4AF37] to-[#B8860B] text-[#0A0B10] text-[10px] sm:text-[11px] font-black shadow-xs">
                    <span>{chairCfg.chairLabelAr}</span>
                    <span className="text-[8px] opacity-70">•</span>
                    <span>{chairCfg.chairLabelFr}</span>
                  </div>
                  <h4
                    className={`mt-1 text-lg sm:text-xl font-black font-arabic tracking-tight leading-tight transition-colors ${
                      cardTheme === 'light' ? 'text-slate-900' : 'text-white'
                    }`}
                  >
                    {chairCfg.normalizedNameAr}
                  </h4>
                  <div
                    className={`text-[9.5px] sm:text-[10px] font-bold tracking-[0.18em] uppercase leading-none mt-0.5 transition-colors ${
                      cardTheme === 'light' ? 'text-amber-800' : 'text-[#F5D77F]'
                    }`}
                  >
                    {chairCfg.normalizedNameFr}
                  </div>
                </div>

                {/* Middle Section B: High-Contrast White Quiet Zone for QR (Zero Heavy Gray Border) */}
                <div className="w-full z-10 flex flex-col items-center my-1">
                  <div
                    className={`w-44 h-44 sm:w-48 sm:h-48 rounded-2xl bg-white p-2.5 flex items-center justify-center shrink-0 transition-shadow ${
                      cardTheme === 'light'
                        ? 'border border-[#D4AF37]/40 shadow-md'
                        : 'shadow-[0_8px_30px_rgba(212,175,55,0.22)]'
                    }`}
                  >
                    {qrDataUrl ? (
                      <img
                        src={qrDataUrl}
                        alt={`QR ${chairCfg.normalizedNameFr}`}
                        className="w-full h-full object-contain sb-qr-crisp select-none"
                      />
                    ) : (
                      <QrCode className="w-12 h-12 text-zinc-400 animate-pulse" />
                    )}
                  </div>
                </div>

                {/* Bottom Section: Scan Cue, Unified Contact, and Clean Link Pill */}
                <div className="w-full z-10 space-y-1 sm:space-y-1.5 pb-1 flex flex-col items-center">
                  <div className="space-y-0.5">
                    <div
                      className={`text-[10.5px] sm:text-[11px] font-black leading-tight transition-colors ${
                        cardTheme === 'light' ? 'text-slate-900' : 'text-white'
                      }`}
                    >
                      📷 وجّه كاميرا الهاتف نحو الرمز للحجز المباشر
                    </div>
                    <div
                      className={`text-[8.5px] sm:text-[9px] font-medium leading-none transition-colors ${
                        cardTheme === 'light' ? 'text-slate-600' : 'text-zinc-400'
                      }`}
                    >
                      Point camera to view live open slots &amp; book instantly
                    </div>
                  </div>

                  {/* Unified Single Clean Phone Format: +212 6 35 39 25 03 */}
                  <div
                    className={`text-[9.5px] sm:text-[10px] font-bold leading-tight flex items-center gap-1.5 justify-center transition-colors ${
                      cardTheme === 'light' ? 'text-amber-800' : 'text-[#F5D77F]'
                    }`}
                  >
                    <span>هاتف وواتساب الصالون:</span>
                    <bdi dir="ltr" className="font-mono font-bold">
                      +212 6 35 39 25 03
                    </bdi>
                  </div>

                  {/* Clean Bottom Link Pill */}
                  <div
                    className={`px-3 py-1 rounded-xl font-mono text-[9px] sm:text-[10px] font-bold tracking-tight shadow-xs transition-colors ${
                      cardTheme === 'light'
                        ? 'bg-white border-2 border-[#D4AF37] text-slate-900'
                        : 'bg-[#12141D] border border-[#D4AF37]/80 text-white'
                    }`}
                  >
                    {shortDisplayUrl}
                  </div>
                </div>
              </div>

              {/* Direct Booking Link Copier */}
              <div className="mt-3.5 w-full flex items-center gap-2 p-2 rounded-xl bg-zinc-900 border border-zinc-800">
                <input
                  type="text"
                  readOnly
                  dir="ltr"
                  value={bookingUrl}
                  onFocus={(e) => e.currentTarget.select()}
                  className="flex-1 min-w-0 bg-transparent px-2 text-[11px] font-mono text-zinc-300 outline-none"
                />
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="min-h-[34px] px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-white font-bold text-[11px] flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors"
                >
                  {copied ? (
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="w-3.5 h-3.5 text-amber-400" />
                  )}
                  <span>
                    {copied
                      ? pickLang(lang, {
                          ar: 'تم النسخ',
                          fr: 'Copié',
                          amz: 'ⵉⵜⵜⵓⵏⵖⵍ',
                          en: 'Copied',
                          es: 'Copiado',
                          zh: '已复制',
                          pt: 'Copiado',
                          de: 'Kopiert',
                          hi: 'कॉपी हो गया',
                        })
                      : pickLang(lang, {
                          ar: 'نسخ الرابط',
                          fr: 'Copier',
                          amz: 'ⵏⵖⵍ',
                          en: 'Copy Link',
                          es: 'Copiar',
                          zh: '复制链接',
                          pt: 'Copiar ligação',
                          de: 'Link kopieren',
                          hi: 'लिंक कॉपी करें',
                        })}
                  </span>
                </button>
              </div>
            </div>

            {/* Action Buttons: High-DPI PNG Download + Native Print / PDF + Preview */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {/* Primary Download PNG */}
              <button
                type="button"
                disabled={downloading}
                onClick={handleDownloadPng}
                className="min-h-[44px] px-3.5 py-2 rounded-xl bg-gradient-to-r from-amber-600 via-amber-500 to-yellow-500 hover:from-amber-500 hover:to-yellow-400 text-zinc-950 font-black text-xs flex items-center justify-center gap-2 shadow-lg shadow-amber-500/20 cursor-pointer disabled:opacity-60 transition-transform active:scale-[0.98]"
              >
                {downloading ? (
                  <RefreshCw className="w-4 h-4 animate-spin" />
                ) : (
                  <Download className="w-4 h-4" />
                )}
                <span>
                  {pickLang(lang, {
                    ar: 'تحميل بطاقة عالية الدقة (PNG 10x15cm)',
                    fr: 'Télécharger Carte (PNG 10x15cm)',
                    amz: 'ⴰⴳⵎ ⵜⴰⴽⴰⵕⴹⴰ (PNG 10x15cm)',
                    en: 'Download High-DPI (PNG 10x15cm)',
                    es: 'Descargar Tarjeta (PNG 10x15cm)',
                    zh: '下载 300 DPI 高清卡片 (PNG)',
                    pt: 'Transferir Cartão (PNG 10x15cm)',
                    de: 'Karte herunterladen (PNG 10x15cm)',
                    hi: 'हाई-DPI कार्ड डाउनलोड करें (PNG)',
                  })}
                </span>
              </button>

              {/* Direct Print / PDF */}
              <button
                type="button"
                onClick={handleDirectPrint}
                className="min-h-[44px] px-3.5 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 border border-amber-500/30 text-white font-bold text-xs flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <Printer className="w-4 h-4 text-amber-400" />
                <span>
                  {pickLang(lang, {
                    ar: 'طباعة مباشرة (Print / PDF)',
                    fr: 'Imprimer directement (PDF)',
                    amz: 'ⵙⵉⴳⴳⵣ (Print / PDF)',
                    en: 'Direct Print (Print / PDF)',
                    es: 'Imprimir directo (PDF)',
                    zh: '直接打印 (Print / PDF)',
                    pt: 'Imprimir direto (PDF)',
                    de: 'Direkt drucken (PDF)',
                    hi: 'सीधा प्रिंट करें (Print / PDF)',
                  })}
                </span>
              </button>

              {/* Preview Booking Page */}
              <a
                href={bookingUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[44px] px-3.5 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-300 hover:text-white font-bold text-xs flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <ExternalLink className="w-4 h-4 text-amber-400" />
                <span>
                  {pickLang(lang, {
                    ar: 'معاينة صفحة الحجز',
                    fr: 'Aperçu de la page',
                    amz: 'ⵥⵕ ⵜⴰⵙⵏⴰ ⵏ ⵓⵙⵉⵀⵍ',
                    en: 'Preview Booking Page',
                    es: 'Ver página de reserva',
                    zh: '预览预约页面',
                    pt: 'Ver página de marcação',
                    de: 'Buchungsseite ansehen',
                    hi: 'बुकिंग पेज देखें',
                  })}
                </span>
              </a>
            </div>
          </div>
        </div>
      </div>
    </ModalPortal>
  );
};
