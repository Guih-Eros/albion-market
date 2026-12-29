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

/**
 * Recorta a região selecionada do `<video>` compartilhado, amplia 1.5x e aplica
 * escala de cinza + aumento de contraste para melhorar a precisão do OCR no mercado do Albion.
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

  const scale = 1.5;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(sw * scale);
  canvas.height = Math.round(sh * scale);

  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;

  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(video, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);

  // Converte para escala de cinza com contraste reforçado para texto claro em fundo escuro
  const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const d = imgData.data;
  for (let i = 0; i < d.length; i += 4) {
    const gray = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    const boosted = Math.max(0, Math.min(255, (gray - 105) * 1.9 + 128));
    // Inverte para texto escuro em fundo claro (melhor para Tesseract)
    const inv = 255 - boosted;
    d[i] = inv;
    d[i + 1] = inv;
    d[i + 2] = inv;
  }
  ctx.putImageData(imgData, 0, 0);

  return canvas.toDataURL('image/png');
}
