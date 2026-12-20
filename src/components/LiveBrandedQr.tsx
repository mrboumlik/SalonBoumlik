import React, { useMemo } from 'react';
import { QrCode } from 'lucide-react';
import { QrPurposeKind, generateBrandedQrDataUrl } from '../utils/liveQrGenerator';

interface LiveBrandedQrProps {
  payload: string;
  kind: QrPurposeKind;
  alt: string;
  className?: string;
  pixelSize?: number;
  quietModules?: number;
  customLabel?: string;
}

/**
 * Lightweight live-generated QR preview with Error Correction H and a <= 19% purpose-matched center badge.
 * Never saves base64 to Firestore — renders instantaneously in the browser from the live field payload.
 */
export const LiveBrandedQr: React.FC<LiveBrandedQrProps> = ({
  payload,
  kind,
  alt,
  className = 'w-full h-full object-contain select-none',
  pixelSize = 420,
  quietModules = 2,
  customLabel,
}) => {
  const dataUrl = useMemo(() => {
    if (!payload || !payload.trim()) return '';
    return generateBrandedQrDataUrl({
      payload,
      kind,
      pixelSize,
      quietModules,
      customLabel,
    });
  }, [payload, kind, pixelSize, quietModules, customLabel]);

  if (!dataUrl) {
    return (
      <div className="w-full h-full flex items-center justify-center text-stone-400">
        <QrCode className="w-1/2 h-1/2 opacity-40" />
      </div>
    );
  }

  return (
    <img
      src={dataUrl}
      alt={alt}
      className={`${className} sb-qr-crisp`}
    />
  );
};
