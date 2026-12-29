export interface CropBoxPercent {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

export const DEFAULT_MARKET_CROP: CropBoxPercent = {
  top: 22,
  bottom: 84,
  left: 26,
  right: 78,
};

const MAX_OCR_WIDTH = 960;

/**
 * Recorta a região selecionada do `<video>` compartilhado, limita a largura em 960px
 * (para OCR rápido em ~0,5s) e aplica escala de cinza + contraste suave preservando
 * texto escuro sobre o fundo pergaminho claro do Mercado do Albion Online.
 */
export function captureCroppedCanvasDataUrl(
  video: HTMLVideoElement,
  crop: CropBoxPercent
): string | null {
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  if (!vw || !vh) return null;

  const sx = Math.round((crop.left / 100) * vw);
  const sy = Math.round((crop.top / 100) * vh);
  const sw = Math.max(40, Math.round(((crop.right - crop.left) / 100) * vw));
  const sh = Math.max(40, Math.round(((crop.bottom - crop.top) / 100) * vh));

  const scale = sw > MAX_OCR_WIDTH ? MAX_OCR_WIDTH / sw : Math.min(1.35, MAX_OCR_WIDTH / sw);
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(60, Math.round(sw * scale));
  canvas.height = Math.max(60, Math.round(sh * scale));

  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;

  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(video, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);

  // Escala de cinza com contraste limpo (sem inverter, mantendo texto escuro em fundo claro)
  const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const d = imgData.data;
  for (let i = 0; i < d.length; i += 4) {
    const gray = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    const boosted = Math.max(0, Math.min(255, (gray - 128) * 1.45 + 135));
    d[i] = boosted;
    d[i + 1] = boosted;
    d[i + 2] = boosted;
  }
  ctx.putImageData(imgData, 0, 0);

  return canvas.toDataURL('image/jpeg', 0.9);
}
