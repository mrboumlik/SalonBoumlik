export const CIH_BANK_DETAILS = {
  accountHolder: 'HASSAN AIT BOUMLIK',
  accountNumber: '4698323211022800',
} as const;

export const CIH_QR_IMAGE_SRC = '/assets/aistudio/1797281318536_3571ed3b.png';

export interface ProcessedCihReceipt {
  cihReceiptName: string;
  cihReceiptPreview: string;
  cihReceiptUploadedAt: string;
}

/**
 * Compresses image CIH receipts on an HTML5 <canvas> so previews stay well below
 * the 200,000-char Firestore rule bound while remaining legible in Admin Dashboard.
 */
export function processCihReceiptFile(file: File): Promise<ProcessedCihReceipt> {
  const cihReceiptName = file.name.trim().slice(0, 160) || 'CIH_Receipt';
  const cihReceiptUploadedAt = new Date().toISOString();

  if (!file.type.startsWith('image/')) {
    return Promise.resolve({
      cihReceiptName,
      cihReceiptPreview: '',
      cihReceiptUploadedAt,
    });
  }

  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onerror = () => {
      resolve({ cihReceiptName, cihReceiptPreview: '', cihReceiptUploadedAt });
    };
    reader.onload = () => {
      const rawResult = typeof reader.result === 'string' ? reader.result : '';
      if (!rawResult) {
        resolve({ cihReceiptName, cihReceiptPreview: '', cihReceiptUploadedAt });
        return;
      }

      const img = new Image();
      img.onerror = () => {
        resolve({ cihReceiptName, cihReceiptPreview: '', cihReceiptUploadedAt });
      };
      img.onload = () => {
        const maxDim = 720;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve({ cihReceiptName, cihReceiptPreview: '', cihReceiptUploadedAt });
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

        let compressed = canvas.toDataURL('image/jpeg', 0.65);
        if (compressed.length > 180000) {
          compressed = canvas.toDataURL('image/jpeg', 0.45);
        }
        resolve({
          cihReceiptName,
          cihReceiptPreview: compressed.length <= 195000 ? compressed : '',
          cihReceiptUploadedAt,
        });
      };
      img.src = rawResult;
    };
    reader.readAsDataURL(file);
  });
}

/**
 * Compresses/resizes a QR code image picked from phone gallery/device so it stays
 * crisp, scannable (white backdrop, <= 380px), and small for Firestore storage.
 */
export function compressBankQrImageFile(file: File): Promise<string> {
  const isImageByType = file.type.startsWith('image/');
  const isImageByExt = /\.(png|jpe?g|webp|gif|bmp|svg)$/i.test(file.name || '');
  if (!isImageByType && !isImageByExt) {
    return Promise.reject(new Error('INVALID_IMAGE_TYPE'));
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('READ_FAILED'));
    reader.onload = () => {
      const rawResult = typeof reader.result === 'string' ? reader.result : '';
      if (!rawResult) {
        reject(new Error('EMPTY_IMAGE'));
        return;
      }

      const img = new Image();
      img.onerror = () => reject(new Error('INVALID_IMAGE_DATA'));
      img.onload = () => {
        const maxDim = 380;
        const srcW = Math.max(1, img.width || maxDim);
        const srcH = Math.max(1, img.height || maxDim);
        const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
        const width = Math.max(1, Math.round(srcW * scale));
        const height = Math.max(1, Math.round(srcH * scale));

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('CANVAS_UNAVAILABLE'));
          return;
        }

        // White background keeps transparent QR PNGs cleanly scannable
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);

        // Prefer crisp lossless PNG if compact enough; otherwise step down JPEG cleanly
        const pngDataUrl = canvas.toDataURL('image/png');
        if (pngDataUrl.length <= 75000) {
          resolve(pngDataUrl);
          return;
        }

        let quality = 0.84;
        let dataUrl = canvas.toDataURL('image/jpeg', quality);
        while (dataUrl.length > 95000 && quality > 0.42) {
          quality -= 0.1;
          dataUrl = canvas.toDataURL('image/jpeg', quality);
        }

        if (dataUrl.length > 140000) {
          // Final downscale fallback for very dense images
          const smallCanvas = document.createElement('canvas');
          const smallDim = 280;
          const smallScale = Math.min(1, smallDim / Math.max(width, height));
          smallCanvas.width = Math.max(1, Math.round(width * smallScale));
          smallCanvas.height = Math.max(1, Math.round(height * smallScale));
          const sCtx = smallCanvas.getContext('2d');
          if (sCtx) {
            sCtx.fillStyle = '#FFFFFF';
            sCtx.fillRect(0, 0, smallCanvas.width, smallCanvas.height);
            sCtx.drawImage(canvas, 0, 0, smallCanvas.width, smallCanvas.height);
            dataUrl = smallCanvas.toDataURL('image/jpeg', 0.72);
          }
        }

        resolve(dataUrl);
      };
      img.src = rawResult;
    };
    reader.readAsDataURL(file);
  });
}

