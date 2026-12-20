import QRCode from 'qrcode';
import { buildSalonWifiUri } from './wifiConnect';
import { CANONICAL_ORIGIN } from './routes';

export type QrPurposeKind =
  | 'wifi'
  | 'maps'
  | 'review'
  | 'instagram'
  | 'tiktok'
  | 'facebook'
  | 'whatsapp'
  | 'youtube'
  | 'snapchat'
  | 'x'
  | 'telegram'
  | 'linkedin'
  | 'threads'
  | 'website'
  | 'phone'
  | 'email'
  | 'custom'
  | 'booking';

const QR_DARK = '#0C0D12';
const QR_LIGHT = '#FFFFFF';

// Strict scan-reliability ceiling: center badge never exceeds 19% of QR matrix width (Level H = ~30% ECC)
const BADGE_MAX_RATIO = 0.19;

const BADGE_ACCENT: Record<QrPurposeKind, string> = {
  wifi: '#2563EB',
  maps: '#D97706',
  review: '#D97706',
  instagram: '#DB2777',
  tiktok: '#0F172A',
  facebook: '#1877F2',
  whatsapp: '#16A34A',
  youtube: '#DC2626',
  snapchat: '#CA8A04',
  x: '#0F172A',
  telegram: '#0284C7',
  linkedin: '#1D4ED8',
  threads: '#0F172A',
  website: '#B45309',
  phone: '#15803D',
  email: '#475569',
  custom: '#B45309',
  booking: '#B45309',
};

export function normalizeSafeHttpUrl(raw: string): string {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return '';
}

export function buildWhatsappQrUrl(rawDigits: string): string {
  const digits = String(rawDigits || '').replace(/\D/g, '');
  if (digits.length < 8) return '';
  return `https://wa.me/${digits}`;
}

export function resolveLiveWifiQrPayload(params: {
  ssid: string;
  password: string;
  security: 'WPA' | 'WEP' | 'nopass';
}): string {
  const ssid = String(params.ssid || '').trim();
  if (!ssid) return '';
  return buildSalonWifiUri(ssid, params.security === 'nopass' ? '' : params.password, params.security);
}

export function resolveGeneralBookingQrUrl(): string {
  return CANONICAL_ORIGIN || 'https://www.salonboumlik.com';
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

/**
 * Draws a crisp, vector-sharp purpose-matched icon centered at (cx, cy) inside the QR badge.
 * Uses pure canvas vector paths so zero external images or base64 assets are needed.
 */
function drawCenterPurposeIcon(
  ctx: CanvasRenderingContext2D,
  kind: QrPurposeKind,
  cx: number,
  cy: number,
  iconSize: number,
  customLabel?: string
): void {
  const s = iconSize;
  const accent = BADGE_ACCENT[kind];

  ctx.save();
  ctx.translate(cx, cy);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (kind === 'wifi') {
    ctx.strokeStyle = accent;
    ctx.lineWidth = Math.max(1.5, s * 0.13);
    const radii = [s * 0.46, s * 0.30, s * 0.15];
    const originY = s * 0.28;
    radii.forEach((r) => {
      ctx.beginPath();
      ctx.arc(0, originY, r, Math.PI * 1.22, Math.PI * 1.78);
      ctx.stroke();
    });
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(0, originY, Math.max(1.6, s * 0.095), 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'maps') {
    // Location pin silhouette
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(0, -s * 0.12, s * 0.30, Math.PI * 0.82, Math.PI * 2.18);
    ctx.quadraticCurveTo(s * 0.26, s * 0.20, 0, s * 0.44);
    ctx.quadraticCurveTo(-s * 0.26, s * 0.20, -s * 0.25, s * 0.04);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(0, -s * 0.12, s * 0.12, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'review') {
    // 5-point star badge
    ctx.fillStyle = accent;
    ctx.beginPath();
    const spikes = 5;
    const outerR = s * 0.44;
    const innerR = s * 0.20;
    for (let i = 0; i < spikes * 2; i += 1) {
      const r = i % 2 === 0 ? outerR : innerR;
      const angle = (i * Math.PI) / spikes - Math.PI / 2;
      const px = Math.cos(angle) * r;
      const py = Math.sin(angle) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  } else if (kind === 'instagram') {
    const r = s * 0.36;
    ctx.strokeStyle = accent;
    ctx.lineWidth = Math.max(1.5, s * 0.11);
    drawRoundedRectPath(ctx, -r, -r, r * 2, r * 2, s * 0.20);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, s * 0.17, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(s * 0.21, -s * 0.21, Math.max(1.2, s * 0.06), 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'tiktok') {
    // Stylized music note
    ctx.strokeStyle = accent;
    ctx.fillStyle = accent;
    ctx.lineWidth = Math.max(1.6, s * 0.13);
    ctx.beginPath();
    ctx.moveTo(s * 0.04, s * 0.22);
    ctx.lineTo(s * 0.04, -s * 0.30);
    ctx.quadraticCurveTo(s * 0.14, -s * 0.14, s * 0.30, -s * 0.12);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(-s * 0.10, s * 0.22, s * 0.16, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'facebook') {
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(0, 0, s * 0.42, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `900 ${Math.round(s * 0.72)}px "Segoe UI", Arial, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('f', s * 0.02, s * 0.08);
  } else if (kind === 'whatsapp') {
    // Speech bubble with tail + phone glyph arc
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(0, -s * 0.04, s * 0.37, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-s * 0.18, s * 0.24);
    ctx.lineTo(-s * 0.36, s * 0.40);
    ctx.lineTo(-s * 0.04, s * 0.30);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = Math.max(1.6, s * 0.11);
    ctx.beginPath();
    ctx.arc(s * 0.04, -s * 0.09, s * 0.19, Math.PI * 0.45, Math.PI * 1.15);
    ctx.stroke();
  } else if (kind === 'youtube') {
    drawRoundedRectPath(ctx, -s * 0.44, -s * 0.30, s * 0.88, s * 0.60, s * 0.15);
    ctx.fillStyle = accent;
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.moveTo(-s * 0.11, -s * 0.15);
    ctx.lineTo(s * 0.19, 0);
    ctx.lineTo(-s * 0.11, s * 0.15);
    ctx.closePath();
    ctx.fill();
  } else if (kind === 'snapchat') {
    ctx.fillStyle = '#FACC15';
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = Math.max(1.2, s * 0.08);
    ctx.beginPath();
    ctx.arc(0, -s * 0.08, s * 0.28, Math.PI, 0);
    ctx.lineTo(s * 0.32, s * 0.26);
    ctx.lineTo(s * 0.14, s * 0.34);
    ctx.lineTo(0, s * 0.28);
    ctx.lineTo(-s * 0.14, s * 0.34);
    ctx.lineTo(-s * 0.32, s * 0.26);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (kind === 'x') {
    ctx.strokeStyle = accent;
    ctx.lineWidth = Math.max(1.7, s * 0.13);
    ctx.beginPath();
    ctx.moveTo(-s * 0.30, -s * 0.32);
    ctx.lineTo(s * 0.30, s * 0.32);
    ctx.moveTo(s * 0.30, -s * 0.32);
    ctx.lineTo(-s * 0.30, s * 0.32);
    ctx.stroke();
  } else if (kind === 'telegram') {
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.moveTo(-s * 0.38, s * 0.02);
    ctx.lineTo(s * 0.38, -s * 0.30);
    ctx.lineTo(s * 0.18, s * 0.34);
    ctx.lineTo(-s * 0.04, s * 0.14);
    ctx.closePath();
    ctx.fill();
  } else if (kind === 'linkedin') {
    drawRoundedRectPath(ctx, -s * 0.40, -s * 0.40, s * 0.80, s * 0.80, s * 0.16);
    ctx.fillStyle = accent;
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `900 ${Math.round(s * 0.50)}px "Segoe UI", Arial, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('in', 0, s * 0.04);
  } else if (kind === 'threads') {
    ctx.strokeStyle = accent;
    ctx.lineWidth = Math.max(1.4, s * 0.10);
    ctx.beginPath();
    ctx.arc(0, 0, s * 0.36, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = accent;
    ctx.font = `900 ${Math.round(s * 0.48)}px "Segoe UI", Arial, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('@', 0, s * 0.02);
  } else if (kind === 'website') {
    ctx.strokeStyle = accent;
    ctx.lineWidth = Math.max(1.4, s * 0.09);
    ctx.beginPath();
    ctx.arc(0, 0, s * 0.36, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(0, 0, s * 0.16, s * 0.36, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-s * 0.35, 0);
    ctx.lineTo(s * 0.35, 0);
    ctx.stroke();
  } else if (kind === 'phone') {
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(0, 0, s * 0.40, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = Math.max(1.6, s * 0.12);
    ctx.beginPath();
    ctx.arc(s * 0.06, -s * 0.04, s * 0.22, Math.PI * 0.48, Math.PI * 1.18);
    ctx.stroke();
  } else if (kind === 'email') {
    ctx.strokeStyle = accent;
    ctx.lineWidth = Math.max(1.4, s * 0.10);
    drawRoundedRectPath(ctx, -s * 0.40, -s * 0.28, s * 0.80, s * 0.56, s * 0.10);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-s * 0.36, -s * 0.22);
    ctx.lineTo(0, s * 0.06);
    ctx.lineTo(s * 0.36, -s * 0.22);
    ctx.stroke();
  } else if (kind === 'custom') {
    const mono = (customLabel || 'LK').trim().slice(0, 2).toUpperCase() || 'LK';
    drawRoundedRectPath(ctx, -s * 0.42, -s * 0.42, s * 0.84, s * 0.84, s * 0.20);
    ctx.fillStyle = '#0C0D12';
    ctx.fill();
    ctx.lineWidth = Math.max(1.2, s * 0.07);
    ctx.strokeStyle = accent;
    ctx.stroke();
    ctx.fillStyle = '#F5D77F';
    ctx.font = `900 ${Math.round(s * 0.44)}px "Segoe UI", Arial, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(mono, 0, s * 0.03);
  } else {
    // 'booking' — Salon Boumlik luxury emblem (monogram badge)
    drawRoundedRectPath(ctx, -s * 0.42, -s * 0.42, s * 0.84, s * 0.84, s * 0.20);
    ctx.fillStyle = '#0C0D12';
    ctx.fill();
    ctx.lineWidth = Math.max(1.2, s * 0.07);
    ctx.strokeStyle = '#D4AF37';
    ctx.stroke();
    ctx.fillStyle = '#F5D77F';
    ctx.font = `900 ${Math.round(s * 0.46)}px "Georgia", "Times New Roman", serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('SB', 0, s * 0.03);
  }

  ctx.restore();
}

/**
 * Draws a vector-sharp QR code (Error Correction H) with a purpose-matched center badge
 * capped strictly at <= 19% of the QR matrix width inside a solid white quiet zone.
 */
export function drawBrandedQrOnCanvas(params: {
  ctx: CanvasRenderingContext2D;
  payload: string;
  kind: QrPurposeKind;
  x: number;
  y: number;
  size: number;
  quietModules?: number;
  darkColor?: string;
  lightColor?: string;
  customLabel?: string;
}): boolean {
  const {
    ctx,
    payload,
    kind,
    x,
    y,
    size,
    quietModules = 1,
    darkColor = QR_DARK,
    lightColor = QR_LIGHT,
    customLabel,
  } = params;

  const cleanPayload = String(payload || '').trim();
  if (!cleanPayload) return false;

  const qrMatrix = QRCode.create(cleanPayload, { errorCorrectionLevel: 'H' });
  const moduleCount = qrMatrix.modules.size;
  const totalModules = moduleCount + quietModules * 2;
  const moduleSize = size / totalModules;

  // White background quiet zone
  ctx.save();
  ctx.fillStyle = lightColor;
  ctx.fillRect(x, y, size, size);

  // Vector-sharp dark modules
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = darkColor;
  for (let row = 0; row < moduleCount; row += 1) {
    for (let col = 0; col < moduleCount; col += 1) {
      if (qrMatrix.modules.get(row, col)) {
        ctx.fillRect(
          x + (col + quietModules) * moduleSize,
          y + (row + quietModules) * moduleSize,
          moduleSize + 0.06,
          moduleSize + 0.06
        );
      }
    }
  }
  ctx.restore();

  // Solid white quiet-zone badge capped at 19% of QR matrix width
  const matrixDrawWidth = moduleCount * moduleSize;
  const badgeOuterSize = Math.floor(matrixDrawWidth * BADGE_MAX_RATIO);
  if (badgeOuterSize >= 18) {
    const cx = x + size / 2;
    const cy = y + size / 2;
    const bx = cx - badgeOuterSize / 2;
    const by = cy - badgeOuterSize / 2;
    const pad = Math.max(2, badgeOuterSize * 0.14);
    const radius = Math.max(4, badgeOuterSize * 0.24);

    ctx.save();
    drawRoundedRectPath(ctx, bx, by, badgeOuterSize, badgeOuterSize, radius);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.lineWidth = Math.max(1.2, badgeOuterSize * 0.045);
    ctx.strokeStyle = BADGE_ACCENT[kind];
    ctx.stroke();

    drawCenterPurposeIcon(ctx, kind, cx, cy, badgeOuterSize - pad * 2, customLabel);
    ctx.restore();
  }

  return true;
}

const qrDataUrlCache = new Map<string, string>();
const MAX_QR_CACHE = 40;

/**
 * Generates a high-DPI PNG data URL of a branded QR code (Level H, center badge <= 19%).
 * Cached in-memory by (kind, size, payload) so rapid re-renders stay instant on older hardware.
 */
export function generateBrandedQrDataUrl(params: {
  payload: string;
  kind: QrPurposeKind;
  pixelSize?: number;
  quietModules?: number;
  customLabel?: string;
}): string {
  const payload = String(params.payload || '').trim();
  if (!payload || typeof document === 'undefined') return '';

  const pixelSize = Math.max(160, Math.min(1024, Math.round(params.pixelSize || 420)));
  const quietModules = params.quietModules ?? 2;
  const labelKey = params.customLabel ? String(params.customLabel).trim().slice(0, 4) : '';
  const cacheKey = `${params.kind}|${labelKey}|${pixelSize}|${quietModules}|${payload}`;
  const cached = qrDataUrlCache.get(cacheKey);
  if (cached) return cached;

  try {
    const canvas = document.createElement('canvas');
    canvas.width = pixelSize;
    canvas.height = pixelSize;
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';

    const ok = drawBrandedQrOnCanvas({
      ctx,
      payload,
      kind: params.kind,
      x: 0,
      y: 0,
      size: pixelSize,
      quietModules,
      customLabel: labelKey,
    });
    if (!ok) return '';

    const url = canvas.toDataURL('image/png');
    if (qrDataUrlCache.size >= MAX_QR_CACHE) {
      const oldestKey = qrDataUrlCache.keys().next().value;
      if (oldestKey) qrDataUrlCache.delete(oldestKey);
    }
    qrDataUrlCache.set(cacheKey, url);
    return url;
  } catch {
    return '';
  }
}
