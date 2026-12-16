import QRCode from 'qrcode';
import { BarberStaff, Language, RosterMemberAccount } from '../types';
import { SALON_INFO } from '../data/barbershopData';
import { getBarberIdentityTokens } from './barberIdentity';
import { pickLang } from './i18n';
import { CANONICAL_ORIGIN } from './routes';

export interface BarberQrCardSubject {
  id: string;
  nameAr: string;
  nameFr: string;
  nameEn?: string;
  colorKey?: RosterMemberAccount['colorKey'];
  accentHex?: string;
  tintHex?: string;
}

export function resolveQrTargetOrigin(): string {
  if (typeof window !== 'undefined' && window.location) {
    const host = (window.location.hostname || '').toLowerCase();
    if (host === 'salonboumlik.com' || host === 'www.salonboumlik.com') {
      return CANONICAL_ORIGIN;
    }
    if (window.location.origin) {
      return window.location.origin.replace(/\/+$/, '');
    }
  }
  return CANONICAL_ORIGIN;
}

/**
 * Builds the dedicated direct QR booking URL for an active barber.
 * Example: https://www.salonboumlik.com/b/hassan
 */
export function buildBarberBookingUrl(barberId: string): string {
  const cleanId = encodeURIComponent(String(barberId || '').trim());
  return `${resolveQrTargetOrigin()}/b/${cleanId}`;
}

/**
 * Builds a concise display URL for printing on chair cards.
 */
export function buildBarberDisplayShortUrl(barberId: string): string {
  const cleanId = encodeURIComponent(String(barberId || '').trim());
  return `www.salonboumlik.com/b/${cleanId}`;
}

/**
 * Generates a high-contrast QR Code Data URL encoding the barber's dedicated booking URL.
 */
export async function generateBarberBookingQrDataUrl(
  barberId: string,
  sizePx = 360
): Promise<string> {
  const targetUrl = buildBarberBookingUrl(barberId);
  return QRCode.toDataURL(targetUrl, {
    width: sizePx,
    margin: 2,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#09090B',
      light: '#FFFFFF',
    },
  });
}

export function toBarberQrSubjectFromRoster(member: RosterMemberAccount): BarberQrCardSubject {
  const tone = getBarberIdentityTokens(member.id, member.nameAr, member.colorKey);
  return {
    id: member.id,
    nameAr: member.nameAr,
    nameFr: member.nameFr,
    nameEn: member.nameEn,
    colorKey: member.colorKey,
    accentHex: tone.accentHex,
    tintHex: tone.tintHex,
  };
}

export function toBarberQrSubjectFromStaff(barber: BarberStaff): BarberQrCardSubject {
  const tone = getBarberIdentityTokens(barber.id, barber.name.ar);
  return {
    id: barber.id,
    nameAr: barber.name.ar,
    nameFr: barber.name.fr,
    nameEn: barber.name.en,
    colorKey: tone.colorKey,
    accentHex: tone.accentHex,
    tintHex: tone.tintHex,
  };
}

function loadCanvasImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (!src) {
      resolve(null);
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawRoundedBox(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawTruncatedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let clipped = text;
  while (clipped.length > 1 && ctx.measureText(`${clipped}…`).width > maxWidth) {
    clipped = clipped.slice(0, -1);
  }
  return `${clipped}…`;
}

/**
 * Generates and downloads a clean, high-contrast printable PNG Chair QR Card
 * tailored to the barber's calm identity color and Salon Boumlik branding.
 */
export async function downloadBarberChairQrCardPng(params: {
  barber: BarberQrCardSubject;
  lang?: Language;
  existingQrDataUrl?: string;
}): Promise<void> {
  const { barber, lang = 'ar', existingQrDataUrl } = params;
  const tone = getBarberIdentityTokens(barber.id, barber.nameAr, barber.colorKey);
  const accentHex = barber.accentHex || tone.accentHex;
  const tintHex = barber.tintHex || tone.tintHex;

  const qrDataUrl =
    existingQrDataUrl || (await generateBarberBookingQrDataUrl(barber.id, 420));

  const [qrImg, cleanLogoImg, poleLogoImg] = await Promise.all([
    loadCanvasImage(qrDataUrl),
    loadCanvasImage(SALON_INFO.media.logoClean),
    loadCanvasImage(SALON_INFO.media.logoPole),
  ]);
  const logoImg = cleanLogoImg || poleLogoImg;

  const width = 640;
  const height = 880;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D unavailable');

  // Crisp Light Mode Printable Background
  ctx.fillStyle = '#FAF9F6';
  ctx.fillRect(0, 0, width, height);

  // Outer Card Plate
  drawRoundedBox(ctx, 24, 24, width - 48, height - 48, 34);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = accentHex;
  ctx.stroke();

  // Top Accent Stripe inside card
  ctx.save();
  drawRoundedBox(ctx, 24, 24, width - 48, height - 48, 34);
  ctx.clip();
  ctx.fillStyle = accentHex;
  ctx.fillRect(24, 24, width - 48, 16);
  ctx.restore();

  // Header Brand Bar
  if (logoImg) {
    drawRoundedBox(ctx, 56, 62, 64, 64, 16);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#E7E5E4';
    ctx.stroke();
    ctx.drawImage(logoImg, 62, 68, 52, 52);
  }

  ctx.textAlign = 'left';
  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 26px "Segoe UI", Tahoma, Arial, sans-serif';
  ctx.fillText('SALON BOUMLIK', logoImg ? 136 : 56, 92);

  ctx.fillStyle = '#64748B';
  ctx.font = 'bold 14px "Segoe UI", Tahoma, Arial, sans-serif';
  ctx.fillText('TAROUDANT • DIRECT CHAIR BOOKING', logoImg ? 136 : 56, 118);

  // Calm Tinted Barber Name Band
  drawRoundedBox(ctx, 52, 152, width - 104, 132, 24);
  ctx.fillStyle = tintHex;
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = accentHex;
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = accentHex;
  ctx.font = 'bold 15px "Segoe UI", Tahoma, Arial, sans-serif';
  ctx.fillText(
    pickLang(lang, {
      ar: 'امسح الكود للحجز المباشر مع الحلاق',
      fr: 'SCANNEZ POUR RÉSERVER DIRECTEMENT AVEC',
      amz: 'ⵙⴽⴰⵏⵉ ⵉ ⵓⵙⵉⵀⵍ ⵓⵙⵔⵉⴷ ⴰⴽⴷ',
      en: 'SCAN TO BOOK DIRECTLY WITH',
      es: 'ESCANEA PARA RESERVAR DIRECTO CON',
      zh: '扫码直接预约理发师',
      pt: 'ESCANEIE PARA RESERVAR DIRETO COM',
      de: 'SCANNEN FÜR DIREKTE BUCHUNG BEI',
      hi: 'सीधे बुक करने के लिए स्कैन करें',
    }),
    width / 2,
    185
  );

  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 34px "Segoe UI", Tahoma, Arial, sans-serif';
  ctx.fillText(drawTruncatedText(ctx, barber.nameAr, width - 150), width / 2, 232);

  ctx.fillStyle = '#334155';
  ctx.font = '600 18px "Segoe UI", Tahoma, Arial, sans-serif';
  ctx.fillText(drawTruncatedText(ctx, barber.nameFr, width - 150), width / 2, 264);

  // Centered Scannable QR Plate
  const qrPlateSize = 368;
  const qrPlateX = (width - qrPlateSize) / 2;
  const qrPlateY = 312;

  drawRoundedBox(ctx, qrPlateX, qrPlateY, qrPlateSize, qrPlateSize, 28);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = '#E2E8F0';
  ctx.stroke();

  if (qrImg) {
    const qrDrawSize = 320;
    ctx.drawImage(
      qrImg,
      (width - qrDrawSize) / 2,
      qrPlateY + (qrPlateSize - qrDrawSize) / 2,
      qrDrawSize,
      qrDrawSize
    );
  }

  // Instructions Block Below QR
  ctx.textAlign = 'center';
  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 21px "Segoe UI", Tahoma, Arial, sans-serif';
  ctx.fillText(
    pickLang(lang, {
      ar: 'الأوقات المفتوحة والمحجوزة مباشرة + حجز في ثوانٍ',
      fr: 'Créneaux libres & réservés en direct + réservation rapide',
      amz: 'ⵜⵉⵣⵉ ⵉⵕⵥⵎⵏ ⵓⵙⵔⵉⴷ + ⴰⵙⵉⵀⵍ ⵉⵣⵔⴱⵏ',
      en: 'Live Open & Booked Slots + Quick Booking',
      es: 'Horarios en vivo + reserva rápida',
      zh: '实时查看可约与已约时段 + 秒速预约',
      pt: 'Horários livres e ocupados ao vivo + reserva rápida',
      de: 'Freie & gebuchte Zeiten live + Schnellbuchung',
      hi: 'लाइव उपलब्ध व बुक स्लॉट + त्वरित बुकिंग',
    }),
    width / 2,
    724
  );

  ctx.fillStyle = '#475569';
  ctx.font = '600 15px "Segoe UI", Tahoma, Arial, sans-serif';
  ctx.fillText(
    pickLang(lang, {
      ar: 'أدخل الاسم والهاتف فقط — بدون انتظار في الصالون',
      fr: 'Nom & téléphone uniquement — simple et rapide',
      amz: 'ⵉⵙⵎ ⴷ ⵓⵟⵟⵓⵏ ⵏ ⵜⵉⵍⵉⴼⵓⵏ ⴽⴰ — ⴱⵍⴰ ⴰⵇⵇⵍ',
      en: 'Name & phone only — live slot view & instant request',
      es: 'Solo nombre y teléfono — reserva al instante',
      zh: '仅需姓名与手机号 — 到店免排队等待',
      pt: 'Apenas nome e telefone — simples e rápido',
      de: 'Nur Name & Telefon — schnell ohne Wartezeit',
      hi: 'केवल नाम और फ़ोन नंबर — बिना इंतज़ार',
    }),
    width / 2,
    756
  );

  // Short Canonical URL Footer Pill
  drawRoundedBox(ctx, 88, 782, width - 176, 46, 14);
  ctx.fillStyle = '#F8FAFC';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = '#CBD5E1';
  ctx.stroke();

  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 16px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
  ctx.fillText(
    drawTruncatedText(ctx, buildBarberDisplayShortUrl(barber.id), width - 210),
    width / 2,
    811
  );

  // Trigger Download
  const slugSafe = barber.id.replace(/[^a-zA-Z0-9_-]/g, '-');
  const filename = `Salon_Boumlik_QR_${slugSafe}.png`;
  const dataUrl = canvas.toDataURL('image/png');
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
