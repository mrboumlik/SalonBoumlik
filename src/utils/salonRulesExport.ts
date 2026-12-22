import { OFFICIAL_SALON_BOUMLIK_BRAND_ASSETS } from '../data/barbershopData';
import type { SalonRuleIconKey, SalonRulesConfig } from './salonRulesConfig';
import { drawBrandedQrOnCanvas } from './liveQrGenerator';

export type SalonRulesPosterTheme = 'dark_gold' | 'light_print';
export type SalonRulesPageSize = 'a4' | 'a3';
export type SalonRulesExportFormat = 'pdf' | 'png' | 'jpg';

export interface SalonRulesSocialBadge {
  id: string;
  label: string;
  handle: string;
  url: string;
}

export interface SalonRulesExportParams {
  config: SalonRulesConfig;
  theme: SalonRulesPosterTheme;
  pageSize: SalonRulesPageSize;
  phoneDisplay: string;
  displayUrl: string;
  websiteFullUrl: string;
  mapsUrl: string;
  enabledSocials: SalonRulesSocialBadge[];
  logoUrl?: string;
}

export const SALON_RULES_PAGE_SPECS: Record<
  SalonRulesPageSize,
  {
    label: string;
    dimensionsMm: string;
    /** Pixel dimensions in portrait matching ISO 216 1:√2 */
    widthPx: number;
    heightPx: number;
    /** Exact PDF MediaBox points (1 in = 25.4 mm = 72 pt) */
    pdfWidthPt: number;
    pdfHeightPt: number;
  }
> = {
  a4: {
    label: 'A4',
    dimensionsMm: '210 × 297 mm',
    widthPx: 2480,
    heightPx: 3508, // ~300 DPI
    pdfWidthPt: 595.28,
    pdfHeightPt: 841.89,
  },
  a3: {
    label: 'A3',
    dimensionsMm: '297 × 420 mm',
    widthPx: 2970,
    heightPx: 4200, // ~254 DPI crisp poster print, safe across mobile Safari & desktop memory
    pdfWidthPt: 841.89,
    pdfHeightPt: 1190.55,
  },
};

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

function truncateTextToWidth(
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

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const cleaned = String(text || '').replace(/\s+/g, ' ').trim();
  if (!cleaned) return [];
  const words = cleaned.split(' ');
  const lines: string[] = [];
  let current = '';

  for (let i = 0; i < words.length; i += 1) {
    const word = words[i];
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) {
        lines.push(current);
        if (lines.length >= maxLines) {
          lines[maxLines - 1] = truncateTextToWidth(
            ctx,
            `${lines[maxLines - 1]} ${word}`,
            maxWidth
          );
          return lines;
        }
      }
      current = truncateTextToWidth(ctx, word, maxWidth);
    }
  }
  if (current) lines.push(current);
  return lines.slice(0, maxLines);
}

/**
 * Crisp minimal vector line icons centered at (cx, cy) scaled to `size`.
 */
function drawRuleVectorIcon(
  ctx: CanvasRenderingContext2D,
  icon: SalonRuleIconKey,
  cx: number,
  cy: number,
  size: number,
  color: string
) {
  ctx.save();
  ctx.translate(cx, cy);
  const k = size / 24;
  ctx.scale(k, k);
  ctx.translate(-12, -12);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 2.0;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const line = (x1: number, y1: number, x2: number, y2: number) => {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  };
  const circle = (x: number, y: number, r: number) => {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.stroke();
  };

  switch (icon) {
    case 'bike':
      circle(6, 17, 3.5);
      circle(18, 17, 3.5);
      ctx.beginPath();
      ctx.moveTo(6, 17);
      ctx.lineTo(10, 11);
      ctx.lineTo(15, 11);
      ctx.lineTo(18, 17);
      ctx.moveTo(10, 11);
      ctx.lineTo(12.5, 17);
      ctx.lineTo(15, 11);
      ctx.moveTo(14.5, 8);
      ctx.lineTo(17, 8);
      ctx.stroke();
      break;
    case 'smoking':
      drawRoundedBox(ctx, 3, 14, 15, 3.5, 0.8);
      ctx.stroke();
      line(15, 14, 15, 17.5);
      line(20, 14, 20, 17.5);
      ctx.beginPath();
      ctx.moveTo(18, 11);
      ctx.bezierCurveTo(18, 9, 20.5, 9, 20.5, 7);
      ctx.moveTo(15, 11);
      ctx.bezierCurveTo(15, 9, 17.5, 9, 17.5, 7);
      ctx.stroke();
      break;
    case 'scissors':
      circle(6.5, 6.5, 2.5);
      circle(6.5, 17.5, 2.5);
      line(8.5, 8.2, 19.5, 18.5);
      line(8.5, 15.8, 19.5, 5.5);
      break;
    case 'trash':
      line(4, 7, 20, 7);
      line(9, 4, 15, 4);
      line(9, 4, 9, 7);
      line(15, 4, 15, 7);
      ctx.beginPath();
      ctx.moveTo(6.5, 7);
      ctx.lineTo(7.8, 20);
      ctx.lineTo(16.2, 20);
      ctx.lineTo(17.5, 7);
      ctx.stroke();
      line(10.2, 11, 10.6, 16.5);
      line(13.8, 11, 13.4, 16.5);
      break;
    case 'noise':
      ctx.beginPath();
      ctx.moveTo(4, 9.5);
      ctx.lineTo(8, 9.5);
      ctx.lineTo(13, 5.5);
      ctx.lineTo(13, 18.5);
      ctx.lineTo(8, 14.5);
      ctx.lineTo(4, 14.5);
      ctx.closePath();
      ctx.stroke();
      line(16.5, 9, 21, 15);
      line(21, 9, 16.5, 15);
      break;
    case 'respect':
      ctx.beginPath();
      ctx.moveTo(12, 20);
      ctx.bezierCurveTo(12, 20, 4, 14.5, 4, 9);
      ctx.bezierCurveTo(4, 6, 6.5, 4, 9, 4);
      ctx.bezierCurveTo(10.6, 4, 11.6, 4.9, 12, 6);
      ctx.bezierCurveTo(12.4, 4.9, 13.4, 4, 15, 4);
      ctx.bezierCurveTo(17.5, 4, 20, 6, 20, 9);
      ctx.bezierCurveTo(20, 14.5, 12, 20, 12, 20);
      ctx.stroke();
      break;
    case 'chair':
      drawRoundedBox(ctx, 6.5, 4.5, 11, 8.5, 2);
      ctx.stroke();
      line(5, 13, 19, 13);
      line(6, 13, 6, 18);
      line(18, 13, 18, 18);
      line(6, 16, 18, 16);
      line(12, 16, 12, 20.5);
      line(8.5, 20.5, 15.5, 20.5);
      break;
    case 'wait':
      circle(12, 12, 8.5);
      line(12, 7.5, 12, 12);
      line(12, 12, 15.5, 14.2);
      break;
    case 'food':
      line(7, 4, 7, 11);
      line(5, 4, 5, 9);
      line(9, 4, 9, 9);
      line(5, 9, 9, 9);
      line(7, 11, 7, 20);
      ctx.beginPath();
      ctx.moveTo(15.5, 4);
      ctx.bezierCurveTo(18.5, 4, 18.5, 12, 15.5, 12);
      ctx.closePath();
      ctx.stroke();
      line(15.5, 12, 15.5, 20);
      break;
    case 'zone':
      ctx.beginPath();
      ctx.moveTo(12, 3.5);
      ctx.lineTo(19, 6.5);
      ctx.lineTo(19, 12.2);
      ctx.bezierCurveTo(19, 16.5, 15.8, 19.3, 12, 20.8);
      ctx.bezierCurveTo(8.2, 19.3, 5, 16.5, 5, 12.2);
      ctx.lineTo(5, 6.5);
      ctx.closePath();
      ctx.stroke();
      line(12, 8.5, 12, 13);
      circle(12, 16, 0.8);
      break;
    case 'phone':
      drawRoundedBox(ctx, 7, 3, 10, 18, 2);
      ctx.stroke();
      line(10.5, 17.8, 13.5, 17.8);
      break;
    case 'kids':
    default:
      circle(9, 8.5, 3);
      circle(16.5, 10, 2.2);
      ctx.beginPath();
      ctx.moveTo(4, 19);
      ctx.bezierCurveTo(4, 14.5, 14, 14.5, 14, 19);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(14.5, 19);
      ctx.bezierCurveTo(14.5, 15.8, 20, 15.8, 20, 19);
      ctx.stroke();
      break;
  }

  ctx.restore();
}

/**
 * Pure TypeScript zero-dependency single-page PDF 1.4 generator for A4 & A3 portrait.
 */
function buildSinglePageRulesPdfBlob(
  jpegDataUrl: string,
  pixelWidth: number,
  pixelHeight: number,
  pageSize: SalonRulesPageSize
): Blob {
  const base64 = jpegDataUrl.split(',')[1] || '';
  const binaryStr = atob(base64);
  const jpegBytes = new Uint8Array(binaryStr.length);
  for (let i = 0; i < binaryStr.length; i += 1) {
    jpegBytes[i] = binaryStr.charCodeAt(i);
  }

  const spec = SALON_RULES_PAGE_SPECS[pageSize];
  const pageW = spec.pdfWidthPt;
  const pageH = spec.pdfHeightPt;
  const contentStream = `q\n${pageW.toFixed(2)} 0 0 ${pageH.toFixed(2)} 0 0 cm\n/Im0 Do\nQ\n`;

  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [0];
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

  offsets.push(currentOffset);
  pushStr('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  offsets.push(currentOffset);
  pushStr('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n');

  offsets.push(currentOffset);
  pushStr(
    `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW.toFixed(2)} ${pageH.toFixed(2)}] ` +
      `/Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n`
  );

  offsets.push(currentOffset);
  pushStr(
    `4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${pixelWidth} /Height ${pixelHeight} ` +
      `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`
  );
  pushBytes(jpegBytes);
  pushStr('\nendstream\nendobj\n');

  offsets.push(currentOffset);
  const contentBytes = encoder.encode(contentStream);
  pushStr(`5 0 obj\n<< /Length ${contentBytes.length} >>\nstream\n`);
  pushBytes(contentBytes);
  pushStr('endstream\nendobj\n');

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

export function getSalonRulesFilenameBase(
  theme: SalonRulesPosterTheme,
  pageSize: SalonRulesPageSize
): string {
  const themeTag = theme === 'light_print' ? 'Light' : 'DarkGold';
  return `Salon_Boumlik_Rules_${pageSize.toUpperCase()}_${themeTag}`;
}

export async function renderSalonRulesCanvas(
  params: SalonRulesExportParams
): Promise<HTMLCanvasElement> {
  const {
    config,
    theme,
    pageSize,
    phoneDisplay,
    displayUrl,
    websiteFullUrl,
    mapsUrl,
    enabledSocials,
    logoUrl,
  } = params;

  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // proceed with loaded system Arabic fonts
    }
  }

  const spec = SALON_RULES_PAGE_SPECS[pageSize];
  const isLight = theme === 'light_print';

  // Logical ISO 216 portrait canvas space (scales cleanly to A4 2480x3508 or A3 2970x4200)
  const W = 1240;
  const H = 1754;
  const scaleX = spec.widthPx / W;
  const scaleY = spec.heightPx / H;

  const canvas = document.createElement('canvas');
  canvas.width = spec.widthPx;
  canvas.height = spec.heightPx;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D unavailable');

  ctx.scale(scaleX, scaleY);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  const setDir = (dir: 'ltr' | 'rtl') => {
    try {
      (ctx as unknown as { direction?: string }).direction = dir;
    } catch {
      // ignore older engines
    }
  };

  const palette = isLight
    ? {
        bg: '#FFFFFF',
        bgInner: '#FAF8F4',
        borderOuter: '#B8860B',
        borderInner: 'rgba(184, 134, 11, 0.35)',
        titleFillStart: '#7C5806',
        titleFillEnd: '#1E293B',
        brandTag: '#92400E',
        subtitle: '#475569',
        cardBg: '#FFFFFF',
        cardBorder: 'rgba(184, 134, 11, 0.42)',
        cardTitle: '#0F172A',
        cardDesc: '#475569',
        cardNumber: '#92400E',
        iconBgProhibit: '#FEF2F2',
        iconBgNormal: '#FEFCE8',
        iconBorder: '#B8860B',
        iconColor: '#7C5806',
        slashColor: '#DC2626',
        divider: 'rgba(184, 134, 11, 0.32)',
        footerAccent: '#92400E',
        footerText: '#334155',
        chipBg: '#FAF5E8',
        chipBorder: 'rgba(184, 134, 11, 0.4)',
        chipHandle: '#334155',
        logoBg: '#FAF8F4',
        qrDark: '#0F172A',
        qrFrame: '#B8860B',
      }
    : {
        bg: '#09090B',
        bgInner: '#121318',
        borderOuter: '#D4AF37',
        borderInner: 'rgba(212, 175, 55, 0.40)',
        titleFillStart: '#FFF3C4',
        titleFillEnd: '#C89B27',
        brandTag: '#D4AF37',
        subtitle: '#D4D4D8',
        cardBg: '#121318',
        cardBorder: 'rgba(212, 175, 55, 0.45)',
        cardTitle: '#F9E7A8',
        cardDesc: '#D4D4D8',
        cardNumber: 'rgba(212, 175, 55, 0.85)',
        iconBgProhibit: '#1B0F10',
        iconBgNormal: '#161914',
        iconBorder: '#D4AF37',
        iconColor: '#F5D77A',
        slashColor: '#EF4444',
        divider: 'rgba(212, 175, 55, 0.35)',
        footerAccent: '#F5D77A',
        footerText: '#D4D4D8',
        chipBg: '#121318',
        chipBorder: 'rgba(212, 175, 55, 0.38)',
        chipHandle: '#E4E4E7',
        logoBg: '#121318',
        qrDark: '#09090B',
        qrFrame: '#D4AF37',
      };

  // 1. Background
  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, W, H);

  if (!isLight) {
    const grad = ctx.createRadialGradient(W / 2, H * 0.25, 100, W / 2, H / 2, H * 0.72);
    grad.addColorStop(0, 'rgba(212, 175, 55, 0.08)');
    grad.addColorStop(1, 'rgba(9, 9, 11, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);
  } else {
    ctx.fillStyle = palette.bgInner;
    ctx.fillRect(34, 34, W - 68, H - 68);
  }

  // 2. Outer + Inner Gold Frames + Corner Ornaments
  ctx.strokeStyle = palette.borderOuter;
  ctx.lineWidth = 6;
  ctx.strokeRect(20, 20, W - 40, H - 40);

  ctx.strokeStyle = palette.borderInner;
  ctx.lineWidth = 2;
  ctx.strokeRect(36, 36, W - 72, H - 72);

  const cornerLen = 36;
  const cOff = 48;
  ctx.strokeStyle = palette.borderOuter;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(cOff, cOff + cornerLen);
  ctx.lineTo(cOff, cOff);
  ctx.lineTo(cOff + cornerLen, cOff);
  ctx.moveTo(W - cOff - cornerLen, cOff);
  ctx.lineTo(W - cOff, cOff);
  ctx.lineTo(W - cOff, cOff + cornerLen);
  ctx.moveTo(cOff, H - cOff - cornerLen);
  ctx.lineTo(cOff, H - cOff);
  ctx.lineTo(cOff + cornerLen, H - cOff);
  ctx.moveTo(W - cOff - cornerLen, H - cOff);
  ctx.lineTo(W - cOff, H - cOff);
  ctx.lineTo(W - cOff, H - cOff - cornerLen);
  ctx.stroke();

  // 3. Header Crest, Brand Tag, Title, Subtitle
  const logoSrc = logoUrl || OFFICIAL_SALON_BOUMLIK_BRAND_ASSETS.officialLogoTransparentPng;
  const logoImg = await loadCanvasImage(logoSrc);

  const logoBoxSize = 112;
  const logoX = (W - logoBoxSize) / 2;
  const logoY = 74;
  drawRoundedBox(ctx, logoX, logoY, logoBoxSize, logoBoxSize, 22);
  ctx.fillStyle = palette.logoBg;
  ctx.fill();
  ctx.strokeStyle = palette.borderOuter;
  ctx.lineWidth = 2.5;
  ctx.stroke();

  if (logoImg) {
    const pad = 10;
    const maxS = logoBoxSize - pad * 2;
    const ratio = Math.min(maxS / (logoImg.width || 1), maxS / (logoImg.height || 1));
    const dw = (logoImg.width || maxS) * ratio;
    const dh = (logoImg.height || maxS) * ratio;
    ctx.drawImage(logoImg, logoX + (logoBoxSize - dw) / 2, logoY + (logoBoxSize - dh) / 2, dw, dh);
  }

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Brand tag
  setDir('ltr');
  ctx.fillStyle = palette.brandTag;
  ctx.font = '800 18px "Segoe UI", system-ui, sans-serif';
  const brandLineY = logoY + logoBoxSize + 34;
  ctx.fillText('SALON BOUMLIK  •  TAROUDANT', W / 2, brandLineY);
  ctx.strokeStyle = palette.borderInner;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(W / 2 - 260, brandLineY);
  ctx.lineTo(W / 2 - 175, brandLineY);
  ctx.moveTo(W / 2 + 175, brandLineY);
  ctx.lineTo(W / 2 + 260, brandLineY);
  ctx.stroke();

  // Main Poster Title
  setDir('rtl');
  const titleY = brandLineY + 60;
  const titleGrad = ctx.createLinearGradient(W / 2, titleY - 34, W / 2, titleY + 34);
  titleGrad.addColorStop(0, palette.titleFillStart);
  titleGrad.addColorStop(1, palette.titleFillEnd);
  ctx.fillStyle = titleGrad;
  ctx.font = '900 62px "Cairo", "Tajawal", "Segoe UI", Arial, sans-serif';
  ctx.fillText(
    truncateTextToWidth(ctx, config.posterTitleAr || 'قوانين المحل', W - 180),
    W / 2,
    titleY
  );

  // Subtitle
  let headerBottomY = titleY + 52;
  if (config.posterSubtitleAr?.trim()) {
    ctx.fillStyle = palette.subtitle;
    ctx.font = '600 22px "Cairo", "Tajawal", "Segoe UI", Arial, sans-serif';
    const subLines = wrapTextLines(ctx, config.posterSubtitleAr, W - 220, 2);
    subLines.forEach((line, idx) => {
      ctx.fillText(line, W / 2, titleY + 58 + idx * 30);
    });
    headerBottomY = titleY + 58 + subLines.length * 30 + 10;
  }

  // Divider line below header
  ctx.strokeStyle = palette.divider;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(76, headerBottomY);
  ctx.lineTo(W - 76, headerBottomY);
  ctx.stroke();

  // 4. Footer Height Calculation
  const visibleRules = config.rules.filter((r) => r.visible);
  const showSocialBlock = config.showSocialLinks && enabledSocials.length > 0;
  const showQrBlock = config.showQrCodes && Boolean(websiteFullUrl || mapsUrl);
  const showContactRow = config.showWebsiteAndMaps;

  let footerH = 44;
  if (config.footerNoteAr?.trim()) footerH += 44;
  if (showSocialBlock || showQrBlock) footerH += showQrBlock ? 168 : 68;
  if (showContactRow) footerH += 42;

  const footerTopY = H - 56 - footerH;
  const gridTopY = headerBottomY + 26;
  const gridBottomY = footerTopY - 24;
  const gridAvailH = Math.max(400, gridBottomY - gridTopY);
  const gridSidePad = 76;
  const gridW = W - gridSidePad * 2;

  // 5. Dynamic Visible Rules Grid (RTL reading order)
  if (visibleRules.length === 0) {
    setDir('rtl');
    ctx.fillStyle = palette.subtitle;
    ctx.font = '700 28px "Cairo", "Tajawal", "Segoe UI", Arial, sans-serif';
    ctx.fillText('لا توجد قواعد مفعّلة حالياً للعرض.', W / 2, gridTopY + gridAvailH / 2);
  } else {
    const count = visibleRules.length;
    const cols = count > 12 ? 4 : count <= 4 ? 2 : 3;
    const rows = Math.ceil(count / cols);
    const gapX = cols === 4 ? 18 : 22;
    const gapY = rows >= 5 ? 16 : 22;
    const tileW = (gridW - gapX * (cols - 1)) / cols;
    const tileH = (gridAvailH - gapY * (rows - 1)) / rows;

    const iconCircleR = Math.max(28, Math.min(44, tileH * 0.21));
    const titleFontSize = Math.max(18, Math.min(25, tileH * 0.115));
    const descFontSize = Math.max(14, Math.min(18, tileH * 0.082));

    visibleRules.forEach((rule, idx) => {
      const row = Math.floor(idx / cols);
      const colInRow = idx % cols;
      // Right-to-left column placement
      const visualCol = cols - 1 - colInRow;
      const x = gridSidePad + visualCol * (tileW + gapX);
      const y = gridTopY + row * (tileH + gapY);

      drawRoundedBox(ctx, x, y, tileW, tileH, 16);
      ctx.fillStyle = palette.cardBg;
      ctx.fill();
      ctx.strokeStyle = palette.cardBorder;
      ctx.lineWidth = 2;
      ctx.stroke();

      setDir('ltr');
      ctx.textAlign = 'left';
      ctx.fillStyle = palette.cardNumber;
      ctx.font = '800 15px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
      ctx.fillText(String(idx + 1).padStart(2, '0'), x + 14, y + 20);

      const iconCx = x + tileW / 2;
      const iconCy = y + Math.max(iconCircleR + 18, tileH * 0.3);
      ctx.beginPath();
      ctx.arc(iconCx, iconCy, iconCircleR, 0, Math.PI * 2);
      ctx.fillStyle = rule.isProhibition ? palette.iconBgProhibit : palette.iconBgNormal;
      ctx.fill();
      ctx.strokeStyle = rule.isProhibition ? palette.slashColor : palette.iconBorder;
      ctx.lineWidth = 3;
      ctx.stroke();

      drawRuleVectorIcon(
        ctx,
        rule.icon,
        iconCx,
        iconCy,
        iconCircleR * 1.05,
        palette.iconColor
      );

      if (rule.isProhibition) {
        const d = iconCircleR * 0.68;
        ctx.strokeStyle = palette.slashColor;
        ctx.lineWidth = 4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(iconCx - d, iconCy - d);
        ctx.lineTo(iconCx + d, iconCy + d);
        ctx.stroke();
      }

      setDir('rtl');
      ctx.textAlign = 'center';
      ctx.fillStyle = palette.cardTitle;
      ctx.font = `800 ${Math.round(titleFontSize)}px "Cairo", "Tajawal", "Segoe UI", Arial, sans-serif`;
      const titleTopY = iconCy + iconCircleR + 24;
      const titleLines = wrapTextLines(ctx, rule.titleAr, tileW - 26, 2);
      const titleLineH = titleFontSize * 1.28;
      titleLines.forEach((line, lIdx) => {
        ctx.fillText(line, iconCx, titleTopY + lIdx * titleLineH);
      });

      if (rule.descAr?.trim()) {
        const descTopY = titleTopY + titleLines.length * titleLineH + 6;
        const remainingH = y + tileH - 12 - descTopY;
        if (remainingH >= descFontSize * 1.1) {
          const maxDescLines = Math.min(
            3,
            Math.max(1, Math.floor(remainingH / (descFontSize * 1.32)))
          );
          ctx.fillStyle = palette.cardDesc;
          ctx.font = `600 ${Math.round(descFontSize)}px "Cairo", "Tajawal", "Segoe UI", Arial, sans-serif`;
          const descLines = wrapTextLines(ctx, rule.descAr, tileW - 28, maxDescLines);
          descLines.forEach((line, lIdx) => {
            ctx.fillText(line, iconCx, descTopY + lIdx * descFontSize * 1.32);
          });
        }
      }
    });
  }

  // 6. Footer Divider + Signature + Social Chips + QR Codes + Contact Row
  ctx.strokeStyle = palette.divider;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(76, footerTopY);
  ctx.lineTo(W - 76, footerTopY);
  ctx.stroke();

  let cursorY = footerTopY + 32;
  ctx.textAlign = 'center';

  if (config.footerNoteAr?.trim()) {
    setDir('rtl');
    ctx.fillStyle = palette.footerAccent;
    ctx.font = '800 22px "Cairo", "Tajawal", "Segoe UI", Arial, sans-serif';
    ctx.fillText(truncateTextToWidth(ctx, config.footerNoteAr, W - 180), W / 2, cursorY);
    cursorY += 42;
  }

  if (showSocialBlock || showQrBlock) {
    const qrItems: Array<{ label: string; payload: string; kind: 'review' | 'maps' }> = [];
    if (showQrBlock) {
      if (websiteFullUrl) {
        qrItems.push({ label: 'الموقع والحجز', payload: websiteFullUrl, kind: 'review' });
      }
      if (mapsUrl && /^https?:\/\//i.test(mapsUrl)) {
        qrItems.push({ label: 'Google Maps', payload: mapsUrl, kind: 'maps' });
      }
    }

    const qrSize = 104;
    const cardW = qrSize + 18;
    const cardGap = 24;
    const qrBlockW =
      qrItems.length > 0 ? qrItems.length * cardW + (qrItems.length - 1) * cardGap : 0;
    const rowMidY = cursorY + (qrItems.length > 0 ? 74 : 24);

    if (showSocialBlock) {
      const socialsToShow = enabledSocials.slice(0, 6);
      const chipAreaCenterX =
        qrItems.length > 0 ? 76 + (W - 152 - qrBlockW - 28) / 2 : W / 2;
      const chipAreaW = qrItems.length > 0 ? W - 152 - qrBlockW - 28 : W - 160;
      const chipCols = socialsToShow.length > 3 ? 3 : socialsToShow.length;
      const chipW = Math.min(250, (chipAreaW - (chipCols - 1) * 12) / Math.max(1, chipCols));
      const chipH = 38;
      const chipRows = Math.ceil(socialsToShow.length / Math.max(1, chipCols));
      const startY = rowMidY - (chipRows * chipH + (chipRows - 1) * 10) / 2;

      socialsToShow.forEach((soc, idx) => {
        const r = Math.floor(idx / chipCols);
        const c = idx % chipCols;
        const rowCount = Math.min(chipCols, socialsToShow.length - r * chipCols);
        const totalRowW = rowCount * chipW + (rowCount - 1) * 12;
        const chipX = chipAreaCenterX - totalRowW / 2 + c * (chipW + 12);
        const chipY = startY + r * (chipH + 10);

        drawRoundedBox(ctx, chipX, chipY, chipW, chipH, 10);
        ctx.fillStyle = palette.chipBg;
        ctx.fill();
        ctx.strokeStyle = palette.chipBorder;
        ctx.lineWidth = 1.5;
        ctx.stroke();

        setDir('ltr');
        ctx.textAlign = 'center';
        ctx.fillStyle = palette.chipHandle;
        ctx.font = '700 13.5px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
        ctx.fillText(
          truncateTextToWidth(ctx, `${soc.label}: ${soc.handle}`, chipW - 18),
          chipX + chipW / 2,
          chipY + chipH / 2
        );
      });
    }

    if (qrItems.length > 0) {
      const startQrX = showSocialBlock ? W - 76 - qrBlockW : (W - qrBlockW) / 2;
      qrItems.forEach((qr, idx) => {
        const cardX = startQrX + idx * (cardW + cardGap);
        const cardY = cursorY + 4;
        drawRoundedBox(ctx, cardX, cardY, cardW, cardW, 12);
        ctx.fillStyle = '#FFFFFF';
        ctx.fill();
        ctx.strokeStyle = palette.qrFrame;
        ctx.lineWidth = 2.5;
        ctx.stroke();

        drawBrandedQrOnCanvas({
          ctx,
          payload: qr.payload,
          kind: qr.kind,
          x: cardX + 9,
          y: cardY + 9,
          size: qrSize,
          quietModules: 1,
          darkColor: palette.qrDark,
          lightColor: '#FFFFFF',
        });

        setDir(qr.kind === 'maps' ? 'ltr' : 'rtl');
        ctx.textAlign = 'center';
        ctx.fillStyle = palette.footerAccent;
        ctx.font = '800 14px "Cairo", "Tajawal", "Segoe UI", Arial, sans-serif';
        ctx.fillText(qr.label, cardX + cardW / 2, cardY + cardW + 17);
      });
    }

    cursorY += qrItems.length > 0 ? 168 : 66;
  }

  if (showContactRow) {
    setDir('ltr');
    ctx.textAlign = 'center';
    ctx.fillStyle = palette.footerText;
    ctx.font = '700 18px "Cairo", "Tajawal", "Segoe UI", Arial, sans-serif';
    const contactLine = `شارع بئر أنزران، تارودانت  •  ${phoneDisplay}  •  ${displayUrl}`;
    ctx.fillText(truncateTextToWidth(ctx, contactLine, W - 160), W / 2, H - 72);
  }

  return canvas;
}

export async function downloadSalonRulesImage(
  params: SalonRulesExportParams,
  imageFormat: 'png' | 'jpg'
): Promise<string> {
  const canvas = await renderSalonRulesCanvas(params);
  const ext = imageFormat === 'jpg' ? 'jpg' : 'png';
  const mime = imageFormat === 'jpg' ? 'image/jpeg' : 'image/png';
  const filename = `${getSalonRulesFilenameBase(params.theme, params.pageSize)}.${ext}`;
  const dataUrl = imageFormat === 'jpg' ? canvas.toDataURL(mime, 0.94) : canvas.toDataURL(mime);

  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  return filename;
}

export async function downloadSalonRulesPdf(
  params: SalonRulesExportParams
): Promise<string> {
  const canvas = await renderSalonRulesCanvas(params);
  const jpegDataUrl = canvas.toDataURL('image/jpeg', 0.94);
  const pdfBlob = buildSinglePageRulesPdfBlob(
    jpegDataUrl,
    canvas.width,
    canvas.height,
    params.pageSize
  );
  const objectUrl = URL.createObjectURL(pdfBlob);
  const filename = `${getSalonRulesFilenameBase(params.theme, params.pageSize)}.pdf`;
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 4000);
  return filename;
}

export async function exportSalonRulesPoster(
  params: SalonRulesExportParams,
  format: SalonRulesExportFormat
): Promise<string> {
  if (format === 'pdf') {
    return downloadSalonRulesPdf(params);
  }
  return downloadSalonRulesImage(params, format);
}
