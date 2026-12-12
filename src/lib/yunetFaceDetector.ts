import type { YOLODetectionResult } from './yoloDetector.ts';
import { drawLetterboxedFrame, type LetterboxTransform } from './visionPreprocessing.ts';

const INPUT_SIZE = 640;
const STRIDES = [8, 16, 32];
const REQUIRED_OUTPUTS = STRIDES.flatMap((stride) => [
  `cls_${stride}`,
  `obj_${stride}`,
  `bbox_${stride}`,
  `kps_${stride}`,
]);

export class YuNetFaceDetector {
  private session: any = null;
  private canvas: HTMLCanvasElement | null = null;
  private context: CanvasRenderingContext2D | null = null;

  constructor() {
    if (typeof document !== 'undefined') {
      this.canvas = document.createElement('canvas');
      this.canvas.width = INPUT_SIZE;
      this.canvas.height = INPUT_SIZE;
      this.context = this.canvas.getContext('2d', { willReadFrequently: true });
    }
  }

  public async initialize(ort: any): Promise<void> {
    if (this.session) return;

    const session = await ort.InferenceSession.create('/models/face_detection_yunet_2023mar.onnx', {
      executionProviders: ['wasm'],
    });
    const outputNames: string[] = session.outputNames || [];
    const missingOutput = REQUIRED_OUTPUTS.find((name) => !outputNames.includes(name));
    if (!session.inputNames?.length || missingOutput) {
      throw new Error(`YuNet ONNX model has an unexpected output signature${missingOutput ? `: missing ${missingOutput}` : ''}`);
    }
    this.session = session;
  }

  public async detect(source: HTMLVideoElement | HTMLCanvasElement): Promise<YOLODetectionResult[]> {
    if (!this.session || !this.canvas || !this.context) {
      throw new Error('YuNet face detector is not initialized');
    }

    const sourceWidth = typeof HTMLVideoElement !== 'undefined' && source instanceof HTMLVideoElement
      ? source.videoWidth
      : source.width;
    const sourceHeight = typeof HTMLVideoElement !== 'undefined' && source instanceof HTMLVideoElement
      ? source.videoHeight
      : source.height;
    const transform = drawLetterboxedFrame(this.context, source, INPUT_SIZE, INPUT_SIZE, '#000');
    const imageData = this.context.getImageData(0, 0, INPUT_SIZE, INPUT_SIZE);
    const pixels = imageData.data;
    const channelSize = INPUT_SIZE * INPUT_SIZE;
    const inputData = new Float32Array(channelSize * 3);

    for (let i = 0; i < channelSize; i++) {
      inputData[i] = pixels[i * 4 + 2];
      inputData[channelSize + i] = pixels[i * 4 + 1];
      inputData[channelSize * 2 + i] = pixels[i * 4];
    }

    const ort = (window as any).ort;
    const input = new ort.Tensor('float32', inputData, [1, 3, INPUT_SIZE, INPUT_SIZE]);
    const outputs = await this.session.run({
      [this.session.inputNames[0]]: input,
    });

    return this.decode(outputs, transform, sourceWidth, sourceHeight);
  }

  private decode(
    outputs: Record<string, { data: Float32Array }>,
    transform: LetterboxTransform,
    sourceWidth: number,
    sourceHeight: number
  ): YOLODetectionResult[] {
    const detections: YOLODetectionResult[] = [];

    for (const stride of STRIDES) {
      const cols = INPUT_SIZE / stride;
      const rows = INPUT_SIZE / stride;
      const cls = outputs[`cls_${stride}`]?.data;
      const obj = outputs[`obj_${stride}`]?.data;
      const bbox = outputs[`bbox_${stride}`]?.data;
      const keypoints = outputs[`kps_${stride}`]?.data;

      if (!cls || !obj || !bbox || !keypoints ||
          cls.length !== rows * cols ||
          obj.length !== rows * cols ||
          bbox.length !== rows * cols * 4 ||
          keypoints.length !== rows * cols * 10) {
        throw new Error(`YuNet output dimensions are invalid for stride ${stride}`);
      }

      for (let row = 0; row < rows; row++) {
        for (let col = 0; col < cols; col++) {
          const index = row * cols + col;
          const confidence = Math.sqrt(
            Math.max(0, Math.min(1, cls[index])) *
            Math.max(0, Math.min(1, obj[index]))
          );
          if (confidence < 0.6) continue;

          const centerX = (col + bbox[index * 4]) * stride;
          const centerY = (row + bbox[index * 4 + 1]) * stride;
          const width = Math.exp(bbox[index * 4 + 2]) * stride;
          const height = Math.exp(bbox[index * 4 + 3]) * stride;
          const x1 = Math.max(0, Math.min(sourceWidth, (centerX - width / 2 - transform.offsetX) / transform.scaleX));
          const y1 = Math.max(0, Math.min(sourceHeight, (centerY - height / 2 - transform.offsetY) / transform.scaleY));
          const x2 = Math.max(0, Math.min(sourceWidth, (centerX + width / 2 - transform.offsetX) / transform.scaleX));
          const y2 = Math.max(0, Math.min(sourceHeight, (centerY + height / 2 - transform.offsetY) / transform.scaleY));
          const box = {
            x: Math.round(x1),
            y: Math.round(y1),
            width: Math.round(x2 - x1),
            height: Math.round(y2 - y1),
          };
          if (box.width <= 0 || box.height <= 0) continue;

          const landmarks = Array.from({ length: 5 }, (_, pointIndex) => ({
            x: (keypoints[index * 10 + pointIndex * 2] * stride + transform.offsetX) / transform.scaleX,
            y: (keypoints[index * 10 + pointIndex * 2 + 1] * stride + transform.offsetY) / transform.scaleY,
          }));
          const aspectRatio = box.width / box.height;

          detections.push({
            classId: 0,
            className: 'face',
            confidence: Number(confidence.toFixed(3)),
            box,
            normalizedBox: {
              x: Number((box.x / sourceWidth).toFixed(4)),
              y: Number((box.y / sourceHeight).toFixed(4)),
              width: Number((box.width / sourceWidth).toFixed(4)),
              height: Number((box.height / sourceHeight).toFixed(4)),
            },
            orientation: aspectRatio > 1.3 ? 'landscape' : aspectRatio < 0.75 ? 'portrait' : 'tilted',
            isPartiallyVisible:
              box.x <= 5 ||
              box.y <= 5 ||
              box.x + box.width >= sourceWidth - 5 ||
              box.y + box.height >= sourceHeight - 5,
            landmarks,
          });
        }
      }
    }

    return detections;
  }
}
