export interface LetterboxTransform {
  scaleX: number;
  scaleY: number;
  offsetX: number;
  offsetY: number;
}

export function drawLetterboxedFrame(
  context: CanvasRenderingContext2D,
  source: HTMLVideoElement | HTMLCanvasElement,
  targetWidth: number,
  targetHeight: number,
  fillColor: string
): LetterboxTransform {
  const sourceWidth = typeof HTMLVideoElement !== 'undefined' && source instanceof HTMLVideoElement
    ? source.videoWidth
    : source.width;
  const sourceHeight = typeof HTMLVideoElement !== 'undefined' && source instanceof HTMLVideoElement
    ? source.videoHeight
    : source.height;

  if (sourceWidth <= 0 || sourceHeight <= 0) {
    throw new Error('Cannot preprocess an image with zero width or height');
  }

  const scale = Math.min(targetWidth / sourceWidth, targetHeight / sourceHeight);
  const drawWidth = Math.round(sourceWidth * scale);
  const drawHeight = Math.round(sourceHeight * scale);
  const offsetX = Math.floor((targetWidth - drawWidth) / 2);
  const offsetY = Math.floor((targetHeight - drawHeight) / 2);

  context.fillStyle = fillColor;
  context.fillRect(0, 0, targetWidth, targetHeight);
  context.drawImage(
    source,
    0,
    0,
    sourceWidth,
    sourceHeight,
    offsetX,
    offsetY,
    drawWidth,
    drawHeight
  );

  return {
    scaleX: drawWidth / sourceWidth,
    scaleY: drawHeight / sourceHeight,
    offsetX,
    offsetY,
  };
}
