export type CropRotation = 0 | 90 | 180 | 270;

export interface CropTransformState {
  zoom: number;
  offsetX: number;
  offsetY: number;
  rotation: CropRotation;
}

export function getEffectiveDimensions(
  imgWidth: number,
  imgHeight: number,
  rotation: CropRotation
): { width: number; height: number } {
  if (rotation === 90 || rotation === 270) {
    return { width: imgHeight, height: imgWidth };
  }
  return { width: imgWidth, height: imgHeight };
}

export function computeCoverBaseScale(
  imgWidth: number,
  imgHeight: number,
  cropDiameter: number,
  rotation: CropRotation
): number {
  const { width, height } = getEffectiveDimensions(imgWidth, imgHeight, rotation);
  const minSide = Math.min(width, height);
  if (minSide <= 0 || cropDiameter <= 0) return 1;
  return cropDiameter / minSide;
}

export function clampCropOffsets(
  imgWidth: number,
  imgHeight: number,
  cropDiameter: number,
  state: CropTransformState
): { offsetX: number; offsetY: number } {
  const { width: effW, height: effH } = getEffectiveDimensions(imgWidth, imgHeight, state.rotation);
  const baseScale = computeCoverBaseScale(imgWidth, imgHeight, cropDiameter, state.rotation);
  const totalScale = baseScale * Math.max(1, state.zoom);
  const drawnW = effW * totalScale;
  const drawnH = effH * totalScale;
  const maxOffsetX = Math.max(0, (drawnW - cropDiameter) / 2);
  const maxOffsetY = Math.max(0, (drawnH - cropDiameter) / 2);

  return {
    offsetX: Math.min(maxOffsetX, Math.max(-maxOffsetX, state.offsetX)) || 0,
    offsetY: Math.min(maxOffsetY, Math.max(-maxOffsetY, state.offsetY)) || 0
  };
}

export function drawAvatarToCanvas(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  canvasSize: number,
  cropDiameter: number,
  state: CropTransformState,
  offsetScale = 1
): void {
  const imgW = img.naturalWidth || img.width;
  const imgH = img.naturalHeight || img.height;
  if (imgW <= 0 || imgH <= 0 || canvasSize <= 0 || cropDiameter <= 0) return;

  const clamped = clampCropOffsets(imgW, imgH, cropDiameter, state);
  const baseScale = computeCoverBaseScale(imgW, imgH, cropDiameter, state.rotation);
  const totalScale = baseScale * Math.max(1, state.zoom) * offsetScale;

  ctx.save();
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, canvasSize, canvasSize);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.translate(canvasSize / 2 + clamped.offsetX * offsetScale, canvasSize / 2 + clamped.offsetY * offsetScale);
  ctx.rotate((state.rotation * Math.PI) / 180);
  ctx.scale(totalScale, totalScale);
  ctx.drawImage(img, -imgW / 2, -imgH / 2, imgW, imgH);
  ctx.restore();
}

export function exportCroppedAvatarDataUrl(
  img: HTMLImageElement,
  cropDiameter: number,
  state: CropTransformState,
  maxChars = 28000
): string {
  const outSize = 160;
  const canvas = document.createElement('canvas');
  canvas.width = outSize;
  canvas.height = outSize;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('当前环境不支持头像裁剪');
  }

  drawAvatarToCanvas(ctx, img, outSize, cropDiameter, state, outSize / cropDiameter);

  const qualities = [0.82, 0.72, 0.6, 0.48];
  for (const q of qualities) {
    const dataUrl = canvas.toDataURL('image/jpeg', q);
    if (dataUrl.length <= maxChars) {
      return dataUrl;
    }
  }

  const fallbackSize = 128;
  canvas.width = fallbackSize;
  canvas.height = fallbackSize;
  const fallbackCtx = canvas.getContext('2d');
  if (!fallbackCtx) {
    return canvas.toDataURL('image/jpeg', 0.48);
  }
  drawAvatarToCanvas(fallbackCtx, img, fallbackSize, cropDiameter, state, fallbackSize / cropDiameter);
  return canvas.toDataURL('image/jpeg', 0.58);
}
