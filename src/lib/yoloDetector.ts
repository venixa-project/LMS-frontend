import { drawLetterboxedFrame, type LetterboxTransform } from './visionPreprocessing.ts';
import { YuNetFaceDetector } from './yunetFaceDetector.ts';
import { configureOnnxRuntime, ensureOnnxRuntimeWeb } from './onnxRuntimeConfig.ts';

export interface YOLOBoundingBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface FaceLandmark {
  x: number;
  y: number;
}

export interface YOLODetectionResult {
  classId: number;
  className: 'face' | 'cell phone';
  confidence: number;
  box: YOLOBoundingBox;
  normalizedBox: YOLOBoundingBox;
  orientation: 'portrait' | 'landscape' | 'tilted';
  isPartiallyVisible: boolean;
  landmarks?: FaceLandmark[];
}

export interface YOLODetectorConfig {
  confidenceThreshold: number;
  iouThreshold: number;
  inputWidth: number;
  inputHeight: number;
  modelPath?: string;
}

export type YOLODetectorStatus = 'uninitialized' | 'loading' | 'ready' | 'inferring' | 'error';

export class YOLOMobileDetector {
  private config: Required<YOLODetectorConfig>;
  private status: YOLODetectorStatus = 'uninitialized';
  private errorMessage: string | null = null;
  private inputCanvas: HTMLCanvasElement | null = null;
  private inputContext: CanvasRenderingContext2D | null = null;
  private ortSession: any = null;
  private initializationPromise: Promise<boolean> | null = null;
  private faceInitializationPromise: Promise<boolean> | null = null;
  private faceReady = false;
  private lastInferenceTimeMs = 0;
  private faceDetector = new YuNetFaceDetector();

  constructor(config?: Partial<YOLODetectorConfig>) {
    this.config = {
      confidenceThreshold: config?.confidenceThreshold ?? 0.5,
      iouThreshold: config?.iouThreshold ?? 0.45,
      inputWidth: config?.inputWidth ?? 640,
      inputHeight: config?.inputHeight ?? 640,
      modelPath: config?.modelPath ?? '/models/yolo11n.onnx',
    };

    if (typeof document !== 'undefined') {
      this.inputCanvas = document.createElement('canvas');
      this.inputCanvas.width = this.config.inputWidth;
      this.inputCanvas.height = this.config.inputHeight;
      this.inputContext = this.inputCanvas.getContext('2d', { willReadFrequently: true });
    }
  }

  public getStatus(): YOLODetectorStatus {
    return this.status;
  }

  public getErrorMessage(): string | null {
    return this.errorMessage;
  }

  public getLastInferenceTimeMs(): number {
    return this.lastInferenceTimeMs;
  }

  public setConfidenceThreshold(threshold: number): void {
    this.config.confidenceThreshold = Math.max(0.1, Math.min(0.99, threshold));
  }

  public getConfidenceThreshold(): number {
    return this.config.confidenceThreshold;
  }

  public async initialize(): Promise<boolean> {
    if (this.status === 'ready') return true;
    if (this.initializationPromise) return this.initializationPromise;

    this.status = 'loading';
    this.errorMessage = null;
    this.initializationPromise = this.loadModels();

    try {
      return await this.initializationPromise;
    } finally {
      this.initializationPromise = null;
    }
  }

  /**
   * Initializes only the lightweight YuNet face detector (233 KB) without
   * loading the heavier YOLO phone detection model.
   */
  public async initializeFaceDetector(): Promise<boolean> {
    if (this.faceReady) return true;
    if (this.faceInitializationPromise) return this.faceInitializationPromise;

    this.errorMessage = null;
    this.faceInitializationPromise = (async () => {
      try {
        if (typeof window === 'undefined') {
          throw new Error('ONNX Runtime Web is unavailable');
        }
        const hasOrt = await ensureOnnxRuntimeWeb();
        if (!hasOrt || !(window as any).ort) {
          throw new Error('ONNX Runtime Web is unavailable');
        }
        const ort = (window as any).ort;
        configureOnnxRuntime(ort);
        await this.faceDetector.initialize(ort);
        this.faceReady = true;
        return true;
      } catch (error) {
        this.faceReady = false;
        this.errorMessage = error instanceof Error ? error.message : 'Failed to initialize face detector';
        return false;
      } finally {
        this.faceInitializationPromise = null;
      }
    })();

    return this.faceInitializationPromise;
  }

  private async loadModels(): Promise<boolean> {
    try {
      if (typeof window === 'undefined') {
        throw new Error('ONNX Runtime Web is unavailable');
      }
      const hasOrt = await ensureOnnxRuntimeWeb();
      if (!hasOrt || !(window as any).ort) {
        throw new Error('ONNX Runtime Web is unavailable');
      }

      const ort = (window as any).ort;
      configureOnnxRuntime(ort);
      const [yoloSession] = await Promise.all([
        ort.InferenceSession.create(this.config.modelPath, {
          executionProviders: ['wasm'],
          graphOptimizationLevel: 'all',
        }),
        this.faceDetector.initialize(ort),
      ]);

      if (!yoloSession.inputNames?.length || !yoloSession.outputNames?.length) {
        throw new Error('YOLO ONNX model has an invalid input or output signature');
      }

      this.ortSession = yoloSession;
      this.faceReady = true;
      this.status = 'ready';
      return true;
    } catch (error) {
      this.ortSession = null;
      this.status = 'error';
      this.errorMessage = error instanceof Error ? error.message : 'Failed to initialize the proctoring vision models';
      return false;
    }
  }

  public async detect(source: HTMLVideoElement | HTMLCanvasElement): Promise<YOLODetectionResult[]> {
    if (!source) return [];
    if (
      typeof HTMLVideoElement !== 'undefined' &&
      source instanceof HTMLVideoElement &&
      (source.videoWidth === 0 || source.videoHeight === 0 || source.paused)
    ) {
      return [];
    }
    if (!this.inputCanvas || !this.inputContext) {
      this.status = 'error';
      this.errorMessage = 'Canvas 2D context is unavailable for vision inference';
      return [];
    }

    if (this.status === 'uninitialized' || this.status === 'loading') {
      if (!(await this.initialize())) return [];
    }
    if (this.status !== 'ready' || !this.ortSession) return [];

    const startTime = performance.now();
    const sourceWidth = typeof HTMLVideoElement !== 'undefined' && source instanceof HTMLVideoElement
      ? source.videoWidth
      : source.width;
    const sourceHeight = typeof HTMLVideoElement !== 'undefined' && source instanceof HTMLVideoElement
      ? source.videoHeight
      : source.height;

    try {
      const transform = drawLetterboxedFrame(
        this.inputContext,
        source,
        this.config.inputWidth,
        this.config.inputHeight,
        'rgb(114, 114, 114)'
      );
      const [phones, faces] = await Promise.all([
        this.runYoloInference(sourceWidth, sourceHeight, transform),
        this.faceDetector.detect(source),
      ]);

      this.lastInferenceTimeMs = Math.round(performance.now() - startTime);
      this.status = 'ready';
      return this.nonMaxSuppression([...phones, ...faces]);
    } catch (error) {
      this.status = 'error';
      this.errorMessage = error instanceof Error ? error.message : 'Vision inference failed';
      return [];
    }
  }

  public async detectFaces(source: HTMLVideoElement | HTMLCanvasElement): Promise<YOLODetectionResult[]> {
    if (!source) return [];
    if (
      typeof HTMLVideoElement !== 'undefined' &&
      source instanceof HTMLVideoElement &&
      (source.videoWidth === 0 || source.videoHeight === 0 || source.paused)
    ) {
      return [];
    }

    if (!this.faceReady) {
      if (!(await this.initializeFaceDetector())) return [];
    }

    try {
      const faces = await this.faceDetector.detect(source);
      return this.nonMaxSuppression(faces).filter((detection) => detection.classId === 0);
    } catch (error) {
      this.errorMessage = error instanceof Error ? error.message : 'Face detection failed';
      return [];
    }
  }

  public async detectPhones(source: HTMLVideoElement | HTMLCanvasElement): Promise<YOLODetectionResult[]> {
    return (await this.detect(source)).filter((detection) => detection.classId === 67);
  }

  private async runYoloInference(
    sourceWidth: number,
    sourceHeight: number,
    transform: LetterboxTransform
  ): Promise<YOLODetectionResult[]> {
    if (!this.ortSession || !this.inputContext) {
      throw new Error('YOLO object detector is not initialized');
    }

    const imageData = this.inputContext.getImageData(0, 0, this.config.inputWidth, this.config.inputHeight);
    const pixels = imageData.data;
    const channelSize = this.config.inputWidth * this.config.inputHeight;
    const inputData = new Float32Array(channelSize * 3);

    for (let i = 0; i < channelSize; i++) {
      inputData[i] = pixels[i * 4] / 255;
      inputData[channelSize + i] = pixels[i * 4 + 1] / 255;
      inputData[channelSize * 2 + i] = pixels[i * 4 + 2] / 255;
    }

    const ort = (window as any).ort;
    const input = new ort.Tensor('float32', inputData, [1, 3, this.config.inputHeight, this.config.inputWidth]);
    const outputs = await this.ortSession.run({
      [this.ortSession.inputNames[0]]: input,
    });
    const output = outputs[this.ortSession.outputNames[0]];
    if (!output?.data || !Array.isArray(output.dims) || output.dims.length !== 3) {
      throw new Error('YOLO inference returned an invalid output tensor');
    }

    return this.parseYoloOutput(output.data, output.dims, sourceWidth, sourceHeight, transform);
  }

  private parseYoloOutput(
    data: Float32Array,
    dimensions: number[],
    sourceWidth: number,
    sourceHeight: number,
    transform: LetterboxTransform
  ): YOLODetectionResult[] {
    const [batchSize, dim1, dim2] = dimensions;
    if (batchSize !== 1) {
      throw new Error(`Unsupported YOLO output batch size: ${batchSize}`);
    }

    const attributesFirst = dim1 < dim2;
    const attributeCount = attributesFirst ? dim1 : dim2;
    const anchorCount = attributesFirst ? dim2 : dim1;
    if (attributeCount <= 71 || data.length !== attributeCount * anchorCount) {
      throw new Error(`Unsupported YOLO output shape: [${dimensions.join(', ')}]`);
    }

    const results: YOLODetectionResult[] = [];
    const phoneClassIndex = 67;
    const valueAt = (anchor: number, attribute: number) =>
      attributesFirst
        ? data[attribute * anchorCount + anchor]
        : data[anchor * attributeCount + attribute];

    for (let anchor = 0; anchor < anchorCount; anchor++) {
      const confidence = valueAt(anchor, phoneClassIndex + 4);
      if (!Number.isFinite(confidence) || confidence < this.config.confidenceThreshold) continue;

      const centerX = valueAt(anchor, 0);
      const centerY = valueAt(anchor, 1);
      const width = valueAt(anchor, 2);
      const height = valueAt(anchor, 3);
      if (![centerX, centerY, width, height].every(Number.isFinite) || width <= 0 || height <= 0) continue;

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

      results.push({
        classId: phoneClassIndex,
        className: 'cell phone',
        confidence: Number(confidence.toFixed(3)),
        box,
        normalizedBox: {
          x: Number((box.x / sourceWidth).toFixed(4)),
          y: Number((box.y / sourceHeight).toFixed(4)),
          width: Number((box.width / sourceWidth).toFixed(4)),
          height: Number((box.height / sourceHeight).toFixed(4)),
        },
        orientation: box.height > box.width ? 'portrait' : box.width > box.height ? 'landscape' : 'tilted',
        isPartiallyVisible:
          box.x <= 5 ||
          box.y <= 5 ||
          box.x + box.width >= sourceWidth - 5 ||
          box.y + box.height >= sourceHeight - 5,
      });
    }

    return results;
  }

  private nonMaxSuppression(candidates: YOLODetectionResult[]): YOLODetectionResult[] {
    const sorted = [...candidates].sort((a, b) => b.confidence - a.confidence);
    const selected: YOLODetectionResult[] = [];

    for (const candidate of sorted) {
      const overlapThreshold = candidate.classId === 0 ? 0.15 : this.config.iouThreshold;
      const existing = selected.find(
        (item) => item.classId === candidate.classId && this.calculateIoU(item.box, candidate.box) >= overlapThreshold
      );
      if (!existing) {
        selected.push(candidate);
        continue;
      }

      if (candidate.classId === 0) {
        const x1 = Math.min(existing.box.x, candidate.box.x);
        const y1 = Math.min(existing.box.y, candidate.box.y);
        const x2 = Math.max(existing.box.x + existing.box.width, candidate.box.x + candidate.box.width);
        const y2 = Math.max(existing.box.y + existing.box.height, candidate.box.y + candidate.box.height);
        existing.box = { x: x1, y: y1, width: x2 - x1, height: y2 - y1 };
        const normalizedX1 = Math.min(existing.normalizedBox.x, candidate.normalizedBox.x);
        const normalizedY1 = Math.min(existing.normalizedBox.y, candidate.normalizedBox.y);
        const normalizedX2 = Math.max(
          existing.normalizedBox.x + existing.normalizedBox.width,
          candidate.normalizedBox.x + candidate.normalizedBox.width
        );
        const normalizedY2 = Math.max(
          existing.normalizedBox.y + existing.normalizedBox.height,
          candidate.normalizedBox.y + candidate.normalizedBox.height
        );
        existing.normalizedBox = {
          x: normalizedX1,
          y: normalizedY1,
          width: normalizedX2 - normalizedX1,
          height: normalizedY2 - normalizedY1,
        };
        if (candidate.confidence > existing.confidence) {
          existing.confidence = candidate.confidence;
          existing.landmarks = candidate.landmarks;
        }
      }
    }

    return selected;
  }

  private calculateIoU(boxA: YOLOBoundingBox, boxB: YOLOBoundingBox): number {
    const xA = Math.max(boxA.x, boxB.x);
    const yA = Math.max(boxA.y, boxB.y);
    const xB = Math.min(boxA.x + boxA.width, boxB.x + boxB.width);
    const yB = Math.min(boxA.y + boxA.height, boxB.y + boxB.height);
    const intersectionArea = Math.max(0, xB - xA) * Math.max(0, yB - yA);
    const unionArea = boxA.width * boxA.height + boxB.width * boxB.height - intersectionArea;
    return unionArea > 0 ? intersectionArea / unionArea : 0;
  }
}

export const yoloMobileDetector = new YOLOMobileDetector();
