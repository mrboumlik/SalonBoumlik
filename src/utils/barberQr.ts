import QRCode from 'qrcode';
import { BarberStaff, Language, RosterMemberAccount } from '../types';
import { OFFICIAL_SALON_BOUMLIK_BRAND_ASSETS, SALON_INFO } from '../data/barbershopData';
import { getBarberIdentityTokens } from './barberIdentity';
import { pickLang } from './i18n';
import { CANONICAL_ORIGIN } from './routes';

export interface BarberQrCardSubject {
  id: string;
  nameAr: string;
  nameFr: string;
  nameEn?: string;
  chairNumber?: string;
  chairLabelAr?: string;
  chairLabelFr?: string;
  colorKey?: RosterMemberAccount['colorKey'];
  accentHex?: string;
  tintHex?: string;
}

export interface BarberChairConfig {
  chairNumber: string; // '01', '02', '03', '04'
  chairLabelAr: string; // 'كرسي 01'
  chairLabelFr: string; // 'CHAIR 01'
  shortSlug: string; // 'hassan', 'anouar', 'lahcen', 'hamza'
  normalizedNameAr: string;
  normalizedNameFr: string;
  colorKey: RosterMemberAccount['colorKey'];
  accentHex: string;
  tintHex: string;
}

export const GENERAL_SALON_QR_ID = 'general-salon';

export const GENERAL_SALON_CHAIR_CONFIG: BarberChairConfig = {
  chairNumber: '00',
  chairLabelAr: 'حجز المواعيد',
  chairLabelFr: 'RÉSERVATION',
  shortSlug: 'general',
  normalizedNameAr: 'صالون بومليك',
  normalizedNameFr: 'اختر الحلاق والوقت المناسب لك',
  colorKey: 'amber',
  accentHex: '#D4AF37',
  tintHex: '#251E11',
};

export const GENERAL_SALON_CHAIR_SUBJECT: BarberQrCardSubject = {
  id: GENERAL_SALON_QR_ID,
  nameAr: 'صالون بومليك',
  nameFr: 'اختر الحلاق والوقت المناسب لك',
  nameEn: 'Salon Boumlik',
  chairNumber: '00',
  chairLabelAr: 'حجز المواعيد',
  chairLabelFr: 'RÉSERVATION',
  colorKey: 'amber',
  accentHex: '#D4AF37',
  tintHex: '#251E11',
};

export const CANONICAL_BARBER_CHAIRS: Record<string, BarberChairConfig> = {
  hassan: {
    chairNumber: '01',
    chairLabelAr: 'كرسي 01',
    chairLabelFr: 'CHAIR 01',
    shortSlug: 'hassan',
    normalizedNameAr: 'حسن ايت بومليك',
    normalizedNameFr: 'HASSAN AIT BOUMLIK',
    colorKey: 'amber',
    accentHex: '#D4AF37', // Refined warm metallic gold
    tintHex: '#251E11',
  },
  'anouar-arif': {
    chairNumber: '02',
    chairLabelAr: 'كرسي 02',
    chairLabelFr: 'CHAIR 02',
    shortSlug: 'anouar',
    normalizedNameAr: 'انور عريف',
    normalizedNameFr: 'ANOUAR ARIF',
    colorKey: 'blue',
    accentHex: '#3B82F6',
    tintHex: '#142038',
  },
  anouar: {
    chairNumber: '02',
    chairLabelAr: 'كرسي 02',
    chairLabelFr: 'CHAIR 02',
    shortSlug: 'anouar',
    normalizedNameAr: 'انور عريف',
    normalizedNameFr: 'ANOUAR ARIF',
    colorKey: 'blue',
    accentHex: '#3B82F6',
    tintHex: '#142038',
  },
  'lahcen-lhanz': {
    chairNumber: '03',
    chairLabelAr: 'كرسي 03',
    chairLabelFr: 'CHAIR 03',
    shortSlug: 'lahcen',
    normalizedNameAr: 'لحسن الهنز',
    normalizedNameFr: 'LAHCEN EL HANZ',
    colorKey: 'emerald',
    accentHex: '#10B981',
    tintHex: '#122921',
  },
  lahcen: {
    chairNumber: '03',
    chairLabelAr: 'كرسي 03',
    chairLabelFr: 'CHAIR 03',
    shortSlug: 'lahcen',
    normalizedNameAr: 'لحسن الهنز',
    normalizedNameFr: 'LAHCEN EL HANZ',
    colorKey: 'emerald',
    accentHex: '#10B981',
    tintHex: '#122921',
  },
  hamza: {
    chairNumber: '04',
    chairLabelAr: 'كرسي 04',
    chairLabelFr: 'CHAIR 04',
    shortSlug: 'hamza',
    normalizedNameAr: 'حمزة ايت بومليك',
    normalizedNameFr: 'HAMZA AIT BOUMLIK',
    colorKey: 'violet',
    accentHex: '#A855F7',
    tintHex: '#231C36',
  },
  'hamza-ait-boumlik': {
    chairNumber: '04',
    chairLabelAr: 'كرسي 04',
    chairLabelFr: 'CHAIR 04',
    shortSlug: 'hamza',
    normalizedNameAr: 'حمزة ايت بومليك',
    normalizedNameFr: 'HAMZA AIT BOUMLIK',
    colorKey: 'violet',
    accentHex: '#A855F7',
    tintHex: '#231C36',
  },
  'mounir-querdeny': {
    chairNumber: '04',
    chairLabelAr: 'كرسي 04',
    chairLabelFr: 'CHAIR 04',
    shortSlug: 'mounir',
    normalizedNameAr: 'منير كرديني',
    normalizedNameFr: 'MOUNIR QUERDENY',
    colorKey: 'violet',
    accentHex: '#A855F7',
    tintHex: '#231C36',
  },
};

export const CANONICAL_CHAIR_BARBERS: BarberQrCardSubject[] = [
  {
    id: 'hassan',
    nameAr: 'حسن ايت بومليك',
    nameFr: 'HASSAN AIT BOUMLIK',
    nameEn: 'Hassan Ait Boumlik',
    chairNumber: '01',
    chairLabelAr: 'كرسي 01',
    chairLabelFr: 'CHAIR 01',
    colorKey: 'amber',
    accentHex: '#D4AF37',
    tintHex: '#251E11',
  },
  {
    id: 'anouar-arif',
    nameAr: 'انور عريف',
    nameFr: 'ANOUAR ARIF',
    nameEn: 'Anouar Arif',
    chairNumber: '02',
    chairLabelAr: 'كرسي 02',
    chairLabelFr: 'CHAIR 02',
    colorKey: 'blue',
    accentHex: '#3B82F6',
    tintHex: '#142038',
  },
  {
    id: 'lahcen-lhanz',
    nameAr: 'لحسن الهنز',
    nameFr: 'LAHCEN EL HANZ',
    nameEn: 'Lahcen El Hanz',
    chairNumber: '03',
    chairLabelAr: 'كرسي 03',
    chairLabelFr: 'CHAIR 03',
    colorKey: 'emerald',
    accentHex: '#10B981',
    tintHex: '#122921',
  },
  {
    id: 'hamza',
    nameAr: 'حمزة ايت بومليك',
    nameFr: 'HAMZA AIT BOUMLIK',
    nameEn: 'Hamza Ait Boumlik',
    chairNumber: '04',
    chairLabelAr: 'كرسي 04',
    chairLabelFr: 'CHAIR 04',
    colorKey: 'violet',
    accentHex: '#A855F7',
    tintHex: '#231C36',
  },
];

export function getBarberChairConfig(
  barberId?: string,
  fallbackNameAr?: string,
  fallbackNameFr?: string
): BarberChairConfig {
  const idClean = (barberId || '').toLowerCase().trim();
  const nameArClean = (fallbackNameAr || '').toLowerCase().trim();
  const nameFrClean = (fallbackNameFr || '').toLowerCase().trim();

  if (idClean === GENERAL_SALON_QR_ID || idClean === 'general' || idClean === 'salon') {
    return GENERAL_SALON_CHAIR_CONFIG;
  }

  if (CANONICAL_BARBER_CHAIRS[idClean]) {
    return CANONICAL_BARBER_CHAIRS[idClean];
  }

  // Name based heuristics
  if (idClean === 'hassan' || idClean === 'all' || nameArClean.includes('حسن') || nameFrClean.includes('hassan')) {
    return CANONICAL_BARBER_CHAIRS.hassan;
  }
  if (idClean.includes('anouar') || nameArClean.includes('انور') || nameArClean.includes('أنور') || nameFrClean.includes('anouar')) {
    return CANONICAL_BARBER_CHAIRS['anouar-arif'];
  }
  if (idClean.includes('lahcen') || nameArClean.includes('لحسن') || nameFrClean.includes('lahcen')) {
    return CANONICAL_BARBER_CHAIRS['lahcen-lhanz'];
  }
  if (idClean.includes('hamza') || nameArClean.includes('حمزة') || nameArClean.includes('حمزه') || nameFrClean.includes('hamza')) {
    return CANONICAL_BARBER_CHAIRS.hamza;
  }
  if (idClean.includes('mounir') || nameArClean.includes('منير') || nameFrClean.includes('mounir')) {
    return CANONICAL_BARBER_CHAIRS['mounir-querdeny'];
  }

  // Fallback for custom staff
  const tone = getBarberIdentityTokens(barberId, fallbackNameAr);
  return {
    chairNumber: '05',
    chairLabelAr: 'كرسي 05',
    chairLabelFr: 'CHAIR 05',
    shortSlug: idClean.replace(/[^a-z0-9_-]/g, '') || 'chair',
    normalizedNameAr: fallbackNameAr || 'حلاق الصالون',
    normalizedNameFr: (fallbackNameFr || 'SALON BARBER').toUpperCase(),
    colorKey: tone.colorKey,
    accentHex: tone.accentHex,
    tintHex: tone.tintHex,
  };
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

export function isGeneralSalonQr(barberId?: string): boolean {
  const idClean = (barberId || '').toLowerCase().trim();
  return idClean === GENERAL_SALON_QR_ID || idClean === 'general' || idClean === 'salon';
}

/**
 * Builds the dedicated direct QR booking URL for an active barber chair,
 * or the main Salon Boumlik booking origin for the General Salon option.
 */
export function buildBarberBookingUrl(barberId: string): string {
  if (isGeneralSalonQr(barberId)) {
    return CANONICAL_ORIGIN;
  }
  const cfg = getBarberChairConfig(barberId);
  return `${resolveQrTargetOrigin()}/b/${cfg.shortSlug}`;
}

/**
 * Builds a concise, clean display URL for printing on chair cards.
 * Example: www.salonboumlik.com/b/hassan or www.salonboumlik.com
 */
export function buildBarberDisplayShortUrl(barberId: string): string {
  if (isGeneralSalonQr(barberId)) {
    return 'www.salonboumlik.com';
  }
  const cfg = getBarberChairConfig(barberId);
  return `www.salonboumlik.com/b/${cfg.shortSlug}`;
}

/**
 * Generates a high-contrast QR Code Data URL encoding the barber's dedicated booking URL.
 */
export async function generateBarberBookingQrDataUrl(
  barberId: string,
  sizePx = 540
): Promise<string> {
  const targetUrl = buildBarberBookingUrl(barberId);
  return QRCode.toDataURL(targetUrl, {
    width: sizePx,
    margin: 1,
    errorCorrectionLevel: 'H',
    color: {
      dark: '#0C0D12',
      light: '#FFFFFF',
    },
  });
}

export function toBarberQrSubjectFromRoster(member: RosterMemberAccount): BarberQrCardSubject {
  const cfg = getBarberChairConfig(member.id, member.nameAr, member.nameFr);
  const tone = getBarberIdentityTokens(member.id, member.nameAr, member.colorKey);
  return {
    id: member.id,
    nameAr: cfg.normalizedNameAr || member.nameAr,
    nameFr: cfg.normalizedNameFr || member.nameFr,
    nameEn: member.nameEn || cfg.normalizedNameFr,
    chairNumber: cfg.chairNumber,
    chairLabelAr: cfg.chairLabelAr,
    chairLabelFr: cfg.chairLabelFr,
    colorKey: member.colorKey || cfg.colorKey,
    accentHex: cfg.accentHex || tone.accentHex,
    tintHex: cfg.tintHex || tone.tintHex,
  };
}

export function toBarberQrSubjectFromStaff(barber: BarberStaff): BarberQrCardSubject {
  const cfg = getBarberChairConfig(barber.id, barber.name.ar, barber.name.fr);
  const tone = getBarberIdentityTokens(barber.id, barber.name.ar);
  return {
    id: barber.id,
    nameAr: cfg.normalizedNameAr || barber.name.ar,
    nameFr: cfg.normalizedNameFr || barber.name.fr,
    nameEn: barber.name.en || cfg.normalizedNameFr,
    chairNumber: cfg.chairNumber,
    chairLabelAr: cfg.chairLabelAr,
    chairLabelFr: cfg.chairLabelFr,
    colorKey: tone.colorKey,
    accentHex: cfg.accentHex || tone.accentHex,
    tintHex: cfg.tintHex || tone.tintHex,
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

function drawDiamond(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number
) {
  ctx.beginPath();
  ctx.moveTo(cx, cy - size);
  ctx.lineTo(cx + size, cy);
  ctx.lineTo(cx, cy + size);
  ctx.lineTo(cx - size, cy);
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

export type BarberQrCardTheme = 'dark' | 'light';

/**
 * Builds a valid, exact 1-page 100mm x 150mm (283.46pt x 425.20pt) PDF 1.4 Blob
 * embedding a high-resolution JPEG image with zero margins, zero headers/footers,
 * and zero risk of multi-page browser print duplication.
 */
function buildSinglePageJpegPdfBlob(
  jpegDataUrl: string,
  pixelWidth: number,
  pixelHeight: number
): Blob {
  const base64 = jpegDataUrl.split(',')[1] || '';
  const binaryStr = atob(base64);
  const jpegBytes = new Uint8Array(binaryStr.length);
  for (let i = 0; i < binaryStr.length; i += 1) {
    jpegBytes[i] = binaryStr.charCodeAt(i);
  }

  // Exact 100mm x 150mm (10x15cm) in PDF points (1 in = 25.4 mm = 72 pt)
  const pageW = 283.46;
  const pageH = 425.20;
  const contentStream = `q\n${pageW.toFixed(2)} 0 0 ${pageH.toFixed(2)} 0 0 cm\n/Im0 Do\nQ\n`;

  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [0]; // object 0 unused
  let currentOffset = 0;

  const pushStr = (s: string) => {
    const b = encoder.encode(s);
    chunks.push(b);
    currentOffset += b.length;
  };
  const pushBytes = (b: Uint8Array) => {
    chunks.push(b);
    currentOffset += b.length;
  };

  pushStr('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');

  // 1: Catalog
  offsets.push(currentOffset);
  pushStr('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  // 2: Pages (strictly Count 1)
  offsets.push(currentOffset);
  pushStr('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n');

  // 3: Single 100mm x 150mm Page
  offsets.push(currentOffset);
  pushStr(
    `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW.toFixed(2)} ${pageH.toFixed(2)}] ` +
      `/Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n`
  );

  // 4: Embedded High-DPI JPEG Image XObject
  offsets.push(currentOffset);
  pushStr(
    `4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${pixelWidth} /Height ${pixelHeight} ` +
      `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`
  );
  pushBytes(jpegBytes);
  pushStr('\nendstream\nendobj\n');

  // 5: Content stream placing image full-bleed edge-to-edge
  offsets.push(currentOffset);
  const contentBytes = encoder.encode(contentStream);
  pushStr(`5 0 obj\n<< /Length ${contentBytes.length} >>\nstream\n`);
  pushBytes(contentBytes);
  pushStr('endstream\nendobj\n');

  // Cross-reference table
  const xrefOffset = currentOffset;
  pushStr(`xref\n0 ${offsets.length}\n`);
  pushStr('0000000000 65535 f \n');
  for (let i = 1; i < offsets.length; i += 1) {
    pushStr(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  }

  pushStr(
    `trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`
  );

  return new Blob(chunks as BlobPart[], { type: 'application/pdf' });
}

function getCardDownloadBasename(
  barber: BarberQrCardSubject,
  theme: BarberQrCardTheme
): string {
  const chairCfg = getBarberChairConfig(barber.id, barber.nameAr, barber.nameFr);
  const themeSuffix = theme === 'light' ? 'Light' : 'Dark';
  if (isGeneralSalonQr(barber.id)) {
    return `Salon_Boumlik_General_Booking_${themeSuffix}`;
  }
  return `Salon_Boumlik_Chair_${chairCfg.chairNumber}_${chairCfg.shortSlug}_${themeSuffix}`;
}

/**
 * Renders a razor-sharp 1500 x 2250 px (~381 DPI for 10x15cm / A6 portrait) Chair or General Salon QR Card
 * onto an offscreen HTMLCanvasElement with vector-crisp QR modules drawn directly from the matrix.
 */
export async function renderBarberChairQrCardCanvas(params: {
  barber: BarberQrCardSubject;
  theme?: BarberQrCardTheme;
}): Promise<HTMLCanvasElement> {
  const { barber, theme = 'dark' } = params;
  const isLight = theme === 'light';
  const isGeneral = isGeneralSalonQr(barber.id);
  const chairCfg = getBarberChairConfig(barber.id, barber.nameAr, barber.nameFr);
  const targetUrl = buildBarberBookingUrl(barber.id);
  const shortUrl = buildBarberDisplayShortUrl(barber.id);

  // Load Brand Logo Image
  const logoImg = await loadCanvasImage(
    OFFICIAL_SALON_BOUMLIK_BRAND_ASSETS.officialLogoTransparentPng || SALON_INFO.media.logoClean
  );

  // Logical design space 1200 x 1800, backed at 1.25x = 1500 x 2250 px (~381 DPI @ 10x15cm)
  const scale = 1.25;
  const width = 1200;
  const height = 1800;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D unavailable');

  ctx.scale(scale, scale);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  const setCanvasDir = (dir: 'ltr' | 'rtl') => {
    try {
      (ctx as unknown as { direction?: string }).direction = dir;
    } catch {
      // ignore on older browsers without Canvas direction property
    }
  };

  // 1. Base Fill & Background Gradient
  if (isLight) {
    ctx.fillStyle = '#FAF8F4';
    ctx.fillRect(0, 0, width, height);

    const radialBg = ctx.createRadialGradient(600, 480, 50, 600, 480, 750);
    radialBg.addColorStop(0, '#FFFFFF');
    radialBg.addColorStop(0.65, '#F7F3EB');
    radialBg.addColorStop(1, '#EDE7DA');
    ctx.fillStyle = radialBg;
    ctx.fillRect(0, 0, width, height);
  } else {
    ctx.fillStyle = '#090A0E';
    ctx.fillRect(0, 0, width, height);

    const radialBg = ctx.createRadialGradient(600, 480, 50, 600, 480, 750);
    radialBg.addColorStop(0, '#151824');
    radialBg.addColorStop(0.65, '#0C0D13');
    radialBg.addColorStop(1, '#08080C');
    ctx.fillStyle = radialBg;
    ctx.fillRect(0, 0, width, height);
  }

  // 2. Outer Luxury Gold Double Border & Print-Safe Margin (48px)
  const cardX = 48;
  const cardY = 48;
  const cardW = width - 96;
  const cardH = height - 96;
  const cardRadius = 36;

  drawRoundedBox(ctx, cardX, cardY, cardW, cardH, cardRadius);
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = '#D4AF37';
  ctx.stroke();

  const innerInset = 16;
  drawRoundedBox(
    ctx,
    cardX + innerInset,
    cardY + innerInset,
    cardW - innerInset * 2,
    cardH - innerInset * 2,
    cardRadius - 10
  );
  ctx.lineWidth = 1;
  ctx.strokeStyle = isLight ? 'rgba(180, 83, 9, 0.35)' : 'rgba(212, 175, 55, 0.45)';
  ctx.stroke();

  // Corner Diamond Flourishes
  const corners = [
    { x: cardX + innerInset + 10, y: cardY + innerInset + 10 },
    { x: cardX + cardW - innerInset - 10, y: cardY + innerInset + 10 },
    { x: cardX + innerInset + 10, y: cardY + cardH - innerInset - 10 },
    { x: cardX + cardW - innerInset - 10, y: cardY + cardH - innerInset - 10 },
  ];
  ctx.fillStyle = '#D4AF37';
  corners.forEach(({ x, y }) => {
    drawDiamond(ctx, x, y, 5);
    ctx.fill();
  });

  // 3. Top Master Brand Emblem with Clean Contrast Badge
  const badgeW = 320;
  const badgeH = 145;
  const badgeX = (width - badgeW) / 2;
  const badgeY = 78;

  drawRoundedBox(ctx, badgeX, badgeY, badgeW, badgeH, 22);
  ctx.fillStyle = isLight ? '#FFFFFF' : '#FAF9F6';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = '#D4AF37';
  ctx.stroke();

  if (logoImg) {
    const logoW = 270;
    const logoH = 125;
    ctx.drawImage(logoImg, (width - logoW) / 2, badgeY + (badgeH - logoH) / 2, logoW, logoH);
  } else {
    setCanvasDir('ltr');
    ctx.textAlign = 'center';
    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 36px "Cinzel", Georgia, serif';
    ctx.fillText('SALON BOUMLIK', width / 2, badgeY + 85);
  }

  // Location & Direct Booking Line (replaces inaccurate EST. 2016)
  setCanvasDir('ltr');
  ctx.textAlign = 'center';
  ctx.fillStyle = isLight ? '#78350F' : '#C5A880';
  ctx.font = 'bold 20px "Cinzel", "Segoe UI", sans-serif';
  ctx.fillText('TAROUDANT • DIRECT BOOKING', width / 2, 252);

  // Decorative Gold Line with Centered Diamond
  ctx.strokeStyle = isLight ? 'rgba(180, 83, 9, 0.45)' : 'rgba(212, 175, 55, 0.5)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(300, 275);
  ctx.lineTo(560, 275);
  ctx.moveTo(640, 275);
  ctx.lineTo(900, 275);
  ctx.stroke();
  drawDiamond(ctx, width / 2, 275, 6);
  ctx.fillStyle = '#D4AF37';
  ctx.fill();

  // 4. Chair / General Salon Badge Pill
  const pillW = isGeneral ? 400 : 340;
  const pillH = 54;
  const pillX = (width - pillW) / 2;
  const pillY = 308;

  drawRoundedBox(ctx, pillX, pillY, pillW, pillH, 27);
  const pillGrad = ctx.createLinearGradient(pillX, pillY, pillX + pillW, pillY + pillH);
  pillGrad.addColorStop(0, '#E5C378');
  pillGrad.addColorStop(0.5, '#D4AF37');
  pillGrad.addColorStop(1, '#B8860B');
  ctx.fillStyle = pillGrad;
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = '#FFF3C4';
  ctx.stroke();

  setCanvasDir('rtl');
  ctx.textAlign = 'center';
  ctx.fillStyle = '#0A0B10';
  ctx.font = 'bold 24px "Cairo", "Segoe UI", Tahoma, sans-serif';
  ctx.fillText(`${chairCfg.chairLabelAr}  •  ${chairCfg.chairLabelFr}`, width / 2, pillY + 36);

  // 5. Barber / Salon Typography Block
  setCanvasDir('rtl');
  ctx.textAlign = 'center';
  ctx.fillStyle = isLight ? '#0F172A' : '#FFFFFF';
  ctx.font = isGeneral
    ? 'bold 60px "Cairo", "Almarai", "Segoe UI", Tahoma, sans-serif'
    : 'bold 54px "Cairo", "Almarai", "Segoe UI", Tahoma, sans-serif';
  if (!isLight) {
    ctx.shadowColor = 'rgba(0, 0, 0, 0.7)';
    ctx.shadowBlur = 12;
  }
  ctx.fillText(drawTruncatedText(ctx, chairCfg.normalizedNameAr, width - 160), width / 2, 424);

  setCanvasDir(isGeneral ? 'rtl' : 'ltr');
  ctx.fillStyle = isLight ? '#92400E' : '#F5D77F';
  ctx.font = isGeneral
    ? 'bold 26px "Cairo", "Almarai", "Segoe UI", Tahoma, sans-serif'
    : 'bold 25px "Cinzel", "Plus Jakarta Sans", "Segoe UI", sans-serif';
  ctx.shadowBlur = 0;
  ctx.fillText(drawTruncatedText(ctx, chairCfg.normalizedNameFr, width - 160), width / 2, 478);

  // 6. High-Contrast Pure White Quiet Zone for Vector-Sharp QR
  const quietZoneSize = 720;
  const quietZoneX = (width - quietZoneSize) / 2;
  const quietZoneY = 525;

  ctx.save();
  ctx.shadowColor = isLight ? 'rgba(0, 0, 0, 0.08)' : 'rgba(212, 175, 55, 0.3)';
  ctx.shadowBlur = isLight ? 16 : 32;
  drawRoundedBox(ctx, quietZoneX, quietZoneY, quietZoneSize, quietZoneSize, 32);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.restore();

  drawRoundedBox(ctx, quietZoneX, quietZoneY, quietZoneSize, quietZoneSize, 32);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = isLight ? 'rgba(180, 83, 9, 0.35)' : 'rgba(212, 175, 55, 0.35)';
  ctx.stroke();

  // Draw Vector-Sharp QR directly from module matrix (zero bitmap blur/pixelation)
  const qrMatrix = QRCode.create(targetUrl, { errorCorrectionLevel: 'H' });
  const moduleCount = qrMatrix.modules.size;
  const qrQuietMarginModules = 1;
  const totalModules = moduleCount + qrQuietMarginModules * 2;
  const qrDrawSize = 620;
  const moduleSize = qrDrawSize / totalModules;
  const qrStartX = quietZoneX + (quietZoneSize - qrDrawSize) / 2;
  const qrStartY = quietZoneY + (quietZoneSize - qrDrawSize) / 2;

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#0C0D12';
  for (let row = 0; row < moduleCount; row += 1) {
    for (let col = 0; col < moduleCount; col += 1) {
      if (qrMatrix.modules.get(row, col)) {
        const mx = qrStartX + (col + qrQuietMarginModules) * moduleSize;
        const my = qrStartY + (row + qrQuietMarginModules) * moduleSize;
        // Slight overlap (0.04) prevents hairline white gaps between dark modules in print/PDF viewers
        ctx.fillRect(mx, my, moduleSize + 0.04, moduleSize + 0.04);
      }
    }
  }
  ctx.restore();

  // 7. Camera Scan Cue
  setCanvasDir('rtl');
  ctx.textAlign = 'center';
  ctx.fillStyle = isLight ? '#0F172A' : '#FFFFFF';
  ctx.font = 'bold 27px "Cairo", "Segoe UI", Tahoma, sans-serif';
  ctx.fillText(
    isGeneral
      ? '📷  وجّه كاميرا الهاتف نحو الرمز لحجز موعدك'
      : '📷  وجّه كاميرا هاتفك نحو الرمز للحجز المباشر',
    width / 2,
    1310
  );

  setCanvasDir('ltr');
  ctx.fillStyle = isLight ? '#475569' : '#94A3B8';
  ctx.font = '600 18px "Plus Jakarta Sans", "Segoe UI", sans-serif';
  ctx.fillText('Point your phone camera to view live slots & book directly', width / 2, 1348);

  // 8. Service Highlights Tag
  const tagW = 860;
  const tagH = 58;
  const tagX = (width - tagW) / 2;
  const tagY = 1395;

  drawRoundedBox(ctx, tagX, tagY, tagW, tagH, 16);
  ctx.fillStyle = isLight ? '#FFFFFF' : 'rgba(255, 255, 255, 0.05)';
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = isLight ? 'rgba(180, 83, 9, 0.35)' : 'rgba(212, 175, 55, 0.35)';
  ctx.stroke();

  setCanvasDir('rtl');
  ctx.textAlign = 'center';
  ctx.fillStyle = isLight ? '#1E293B' : '#E2E8F0';
  ctx.font = 'bold 22px "Cairo", "Segoe UI", sans-serif';
  ctx.fillText('الأوقات المتاحة والمحجوزة مباشرة  •  حجز سريع بدون انتظار', width / 2, tagY + 38);

  // 9. Contact Info — separate Arabic label & strictly LTR phone line so digits NEVER reverse
  setCanvasDir('rtl');
  ctx.textAlign = 'center';
  ctx.fillStyle = isLight ? '#92400E' : '#F5D77F';
  ctx.font = 'bold 22px "Cairo", "Segoe UI", sans-serif';
  ctx.fillText('هاتف وواتساب الصالون (تارودانت)', width / 2, 1498);

  setCanvasDir('ltr');
  ctx.textAlign = 'center';
  ctx.fillStyle = isLight ? '#78350F' : '#F5D77F';
  ctx.font = 'bold 28px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
  ctx.fillText('+212 6 35 39 25 03', width / 2, 1540);

  // 10. Clean Canonical Bottom Link Pill
  const pillLinkW = 760;
  const pillLinkH = 68;
  const pillLinkX = (width - pillLinkW) / 2;
  const pillLinkY = 1585;

  drawRoundedBox(ctx, pillLinkX, pillLinkY, pillLinkW, pillLinkH, 20);
  ctx.fillStyle = isLight ? '#FFFFFF' : '#12141D';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#D4AF37';
  ctx.stroke();

  setCanvasDir('ltr');
  ctx.textAlign = 'center';
  ctx.fillStyle = isLight ? '#0F172A' : '#FFFFFF';
  ctx.font = 'bold 25px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
  ctx.fillText(shortUrl, width / 2, pillLinkY + 44);

  // 11. Subtle Print Metadata Footer
  setCanvasDir('ltr');
  ctx.fillStyle = isLight ? 'rgba(71, 85, 105, 0.65)' : 'rgba(148, 163, 184, 0.55)';
  ctx.font = 'bold 13px "Cinzel", "Segoe UI", sans-serif';
  ctx.fillText(
    `SALON BOUMLIK • TAROUDANT • 10x15CM / A6 QR CARD (${isLight ? 'LIGHT LUXURY' : 'DARK GOLD'})`,
    width / 2,
    1715
  );

  return canvas;
}

/**
 * Generates and downloads an ultra-high-resolution print-ready PNG (~381 DPI, 1500 x 2250 px, 10x15cm).
 */
export async function downloadBarberChairQrCardPng(params: {
  barber: BarberQrCardSubject;
  lang?: Language;
  existingQrDataUrl?: string;
  theme?: BarberQrCardTheme;
}): Promise<void> {
  const { barber, theme = 'dark' } = params;
  const canvas = await renderBarberChairQrCardCanvas({ barber, theme });
  const filename = `${getCardDownloadBasename(barber, theme)}.png`;
  const dataUrl = canvas.toDataURL('image/png');
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

/**
 * Generates and downloads a guaranteed single-page 10x15cm (100mm x 150mm) PDF
 * with zero browser print headers/footers and zero multi-page duplication.
 */
export async function downloadBarberChairQrCardPdf(params: {
  barber: BarberQrCardSubject;
  lang?: Language;
  theme?: BarberQrCardTheme;
}): Promise<void> {
  const { barber, theme = 'dark' } = params;
  const canvas = await renderBarberChairQrCardCanvas({ barber, theme });
  const jpegDataUrl = canvas.toDataURL('image/jpeg', 0.96);
  const pdfBlob = buildSinglePageJpegPdfBlob(jpegDataUrl, canvas.width, canvas.height);
  const objectUrl = URL.createObjectURL(pdfBlob);
  const filename = `${getCardDownloadBasename(barber, theme)}.pdf`;
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 4000);
}
