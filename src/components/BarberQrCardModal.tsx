import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  QrCode,
  RefreshCw,
  X,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { getBarberIdentityTokens } from '../utils/barberIdentity';
import {
  BarberQrCardSubject,
  buildBarberBookingUrl,
  buildBarberDisplayShortUrl,
  downloadBarberChairQrCardPng,
  generateBarberBookingQrDataUrl,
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
  barber,
  onClose,
}) => {
  const { lang } = useLanguage();
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    if (!barber) {
      setQrDataUrl('');
      return;
    }
    let active = true;
    void generateBarberBookingQrDataUrl(barber.id, 380)
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [barber]);

  if (!barber) return null;

  const tone = getBarberIdentityTokens(barber.id, barber.nameAr, barber.colorKey);
  const bookingUrl = buildBarberBookingUrl(barber.id);
  const shortUrl = buildBarberDisplayShortUrl(barber.id);

  const handleCopy = async () => {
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
          pt: 'Ligação de marcação direta copiada ✓',
          de: 'Direkter Buchungslink kopiert ✓',
          hi: 'सीधा बुकिंग लिंक कॉपी हो गया ✓',
        }),
        '',
        'success'
      );
    }
  };

  const handleDownloadCard = async () => {
    if (downloading) return;
    setDownloading(true);
    try {
      await downloadBarberChairQrCardPng({
        barber,
        lang,
        existingQrDataUrl: qrDataUrl || undefined,
      });
      showToast(
        pickLang(lang, {
          ar: `تم تحميل بطاقة QR الخاصة بالحلاق ${barber.nameAr} ✓`,
          fr: `Carte QR téléchargée pour ${barber.nameFr} ✓`,
          amz: `ⵜⴻⵜⵜⵓⴳⵎ ⵜⴽⴰⵕⴹⴰ QR ⵏ ${barber.nameAr} ✓`,
          en: `QR Chair Card downloaded for ${barber.nameFr} ✓`,
          es: `Tarjeta QR descargada para ${barber.nameFr} ✓`,
          zh: `已下载 ${barber.nameFr} 的理发椅二维码卡片 ✓`,
          pt: `Cartão QR transferido para ${barber.nameFr} ✓`,
          de: `QR-Stuhlkarte für ${barber.nameFr} heruntergeladen ✓`,
          hi: `${barber.nameFr} के लिए QR चेयर कार्ड डाउनलोड हो गया ✓`,
        }),
        '',
        'success'
      );
    } catch {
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

  return (
    <ModalPortal>
      <div
        className="fixed inset-0 z-[115] flex items-center justify-center p-4 sb-modal-backdrop"
        role="dialog"
        aria-modal="true"
        aria-labelledby="barber-qr-modal-title"
      >
        <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#141720] border border-stone-200 dark:border-zinc-800 shadow-2xl overflow-hidden text-xs">
          {/* Calm Barber Accent Top Stripe */}
          <div
            className="h-2 w-full"
            style={{ backgroundColor: tone.accentHex }}
          />

          <div className="p-4 sm:p-5 space-y-4">
            {/* Modal Header */}
            <div className="flex items-start justify-between gap-2 pb-3 border-b border-stone-100 dark:border-zinc-800">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${tone.dotClass}`} />
                  <h3
                    id="barber-qr-modal-title"
                    className="text-sm sm:text-base font-black text-slate-900 dark:text-white truncate"
                  >
                    {barber.nameAr}
                  </h3>
                </div>
                <p className="text-[11px] text-stone-500 dark:text-zinc-400 mt-0.5 truncate">
                  {barber.nameFr} •{' '}
                  {pickLang(lang, {
                    ar: 'بطاقة QR للحجز المباشر أمام الكرسي',
                    fr: 'Carte QR réservation directe au fauteuil',
                    amz: 'ⵜⴰⴽⴰⵕⴹⴰ QR ⵉ ⵓⵙⵉⵀⵍ ⵓⵙⵔⵉⴷ',
                    en: 'Direct Chair Booking QR Card',
                    es: 'Tarjeta QR de reserva directa',
                    zh: '理发椅扫码直约卡片',
                    pt: 'Cartão QR de marcação direta na cadeira',
                    de: 'Direktbuchungs-QR-Karte am Platz',
                    hi: 'चेयर डायरेक्ट बुकिंग QR कार्ड',
                  })}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close"
                className="p-1.5 rounded-lg text-stone-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white hover:bg-stone-100 dark:hover:bg-zinc-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Scannable QR Preview Plate */}
            <div className={`p-4 rounded-2xl border text-center space-y-3 ${tone.cardSurfaceClass}`}>
              <div className="mx-auto w-48 h-48 p-2.5 rounded-2xl bg-white border border-stone-200 shadow-sm flex items-center justify-center">
                {qrDataUrl ? (
                  <img
                    src={qrDataUrl}
                    alt={`QR ${barber.nameFr}`}
                    className="w-full h-full object-contain"
                  />
                ) : (
                  <QrCode className="w-10 h-10 text-stone-400 animate-pulse" />
                )}
              </div>

              <div className="space-y-1">
                <div className="text-[11px] font-bold text-slate-700 dark:text-zinc-200">
                  {pickLang(lang, {
                    ar: 'امسح الكود للحجز المباشر وعرض الأوقات المفتوحة والمحجوزة',
                    fr: 'Scannez pour voir les créneaux libres/réservés et réserver',
                    amz: 'ⵙⴽⴰⵏⵉ ⵉ ⵜⵉⵣⵉ ⵉⵕⵥⵎⵏ ⴷ ⵓⵙⵉⵀⵍ ⵉⵣⵔⴱⵏ',
                    en: 'Scan for live open & booked slots + 1-screen quick booking',
                    es: 'Escanea para ver turnos libres/ocupados y reservar',
                    zh: '扫码实时查看空闲/已约时段并一屏快速预约',
                    pt: 'Digitalize para ver horários livres/ocupados e marcar num ecrã',
                    de: 'Scannen für freie/gebuchte Zeiten & schnelle Buchung',
                    hi: 'खुले और बुक किए गए स्लॉट देखने व त्वरित बुकिंग के लिए स्कैन करें',
                  })}
                </div>
                <bdi
                  dir="ltr"
                  className="inline-block px-2.5 py-1 rounded-lg bg-white/90 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-700 font-mono text-[11px] font-bold text-slate-800 dark:text-zinc-200"
                >
                  {shortUrl}
                </bdi>
              </div>
            </div>

            {/* Direct Link Bar */}
            <div className="flex items-center gap-2 p-2 rounded-xl bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800">
              <input
                type="text"
                readOnly
                dir="ltr"
                value={bookingUrl}
                onFocus={(e) => e.currentTarget.select()}
                className="flex-1 min-w-0 bg-transparent px-2 text-[11px] font-mono text-slate-700 dark:text-zinc-300 outline-none"
              />
              <button
                type="button"
                onClick={handleCopy}
                className="min-h-[36px] px-3 py-1.5 rounded-lg bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700 text-slate-800 dark:text-zinc-100 font-bold text-[11px] flex items-center gap-1.5 hover:bg-stone-100 dark:hover:bg-zinc-800 cursor-pointer shrink-0"
              >
                {copied ? (
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                ) : (
                  <Copy className="w-3.5 h-3.5 text-amber-600" />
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

            {/* Primary Download Chair Card CTA */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                disabled={downloading}
                onClick={handleDownloadCard}
                className="min-h-[44px] px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-black text-xs flex items-center justify-center gap-2 shadow-sm cursor-pointer disabled:opacity-60"
              >
                {downloading ? (
                  <RefreshCw className="w-4 h-4 animate-spin" />
                ) : (
                  <Download className="w-4 h-4" />
                )}
                <span>
                  {pickLang(lang, {
                    ar: 'تحميل بطاقة QR للطباعة (PNG)',
                    fr: 'Télécharger Carte QR (PNG)',
                    amz: 'ⴰⴳⵎ ⵜⴰⴽⴰⵕⴹⴰ QR (PNG)',
                    en: 'Download Chair Card (PNG)',
                    es: 'Descargar Tarjeta QR (PNG)',
                    zh: '下载打印版二维码卡 (PNG)',
                    pt: 'Transferir Cartão QR (PNG)',
                    de: 'Stuhlkarte herunterladen (PNG)',
                    hi: 'प्रिंट QR कार्ड डाउनलोड करें (PNG)',
                  })}
                </span>
              </button>

              <a
                href={bookingUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[44px] px-4 py-2.5 rounded-xl bg-stone-100 hover:bg-stone-200 dark:bg-zinc-900 dark:hover:bg-zinc-800 border border-stone-200 dark:border-zinc-700 text-slate-900 dark:text-zinc-100 font-bold text-xs flex items-center justify-center gap-2 transition-colors"
              >
                <ExternalLink className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                <span>
                  {pickLang(lang, {
                    ar: 'معاينة صفحة الحجز',
                    fr: 'Aperçu de la page',
                    amz: 'ⵥⵕ ⵜⴰⵙⵏⴰ',
                    en: 'Preview Booking Page',
                    es: 'Ver página',
                    zh: '预览预约页面',
                    pt: 'Pré-visualizar página',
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
