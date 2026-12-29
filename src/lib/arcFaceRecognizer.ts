/**
 * SFace Deep Face Recognition Engine
 * 
 * Model: SFace MobileFaceNet
 * Pretrained Weights: /models/face_recognition_sface_2021dec.onnx
 * Input: aligned [1, 3, 112, 112] RGB float32 in the [0, 255] range
 * Embedding: 128-dimensional L2-normalized feature vector
 * Similarity Metric: Cosine Similarity on Unit Hypersphere
 * 
 * SFace's published LFW cosine threshold is 0.363. Lower scores remain inconclusive
 * until 0.25 to reduce false mismatch strikes across lighting and pose changes.
 * 
 * Architectural Integrity Rules:
 * - NO fake embeddings, mathematical feature vectors, random vectors, or synthetic fallbacks.
 * - If neural model is uninitialized or unavailable, throws explicit error or reports UNINITIALIZED state.
 * - Reference biometric embedding is locked write-once to prevent mid-exam identity tampering.
 */

import type { YOLOBoundingBox } from './yoloDetector.ts';
import type { FaceLandmark } from './yoloDetector.ts';
import { yoloMobileDetector } from './yoloDetector.ts';
import { configureOnnxRuntime } from './onnxRuntimeConfig.ts';

export type ArcFaceMatchStatus = 'MATCH' | 'MISMATCH' | 'UNCERTAIN' | 'INCONCLUSIVE';

export interface ArcFaceVerificationResult {
  similarity: number; // 0.00 to 1.00
  status: ArcFaceMatchStatus;
  quality: number; // 0.00 to 1.00 (lighting & contrast score)
  isQualitySufficient: boolean;
  message: string;
}

export interface ArcFaceConfig {
  matchThreshold: number; // default: 0.50 for 128-D MobileFaceNet, 0.65 for 512-D ArcFace
  mismatchThreshold: number; // default: 0.35 for 128-D MobileFaceNet, 0.45 for 512-D ArcFace
  minFaceResolution: number; // default: 40px width/height
  embeddingDimension: number; // default: 128 (MobileFaceNet) or 512 (ArcFace)
  modelPath?: string;
}

export type ModelLifecycleStatus = 'UNINITIALIZED' | 'LOADING' | 'READY' | 'ERROR';

export class ArcFaceRecognizer {
  private config: Required<ArcFaceConfig>;
  private referenceEmbedding: Float32Array | null = null;
  private isReferenceLocked = false;
  private ortSession: any = null;
  private offscreenCanvas: HTMLCanvasElement | null = null;
  private offscreenCtx: CanvasRenderingContext2D | null = null;
  private modelStatus: ModelLifecycleStatus = 'UNINITIALIZED';
  private modelErrorMessage: string | null = null;
  private mockInferenceSession: ((canvas: HTMLCanvasElement) => Promise<Float32Array>) | null = null;
  private initializationPromise: Promise<boolean> | null = null;

  constructor(config?: Partial<ArcFaceConfig>) {
    const dim = config?.embeddingDimension ?? 128;
    this.config = {
      matchThreshold: config?.matchThreshold ?? (dim === 512 ? 0.65 : 0.363),
      mismatchThreshold: config?.mismatchThreshold ?? (dim === 512 ? 0.45 : 0.25),
      minFaceResolution: config?.minFaceResolution ?? 40,
      embeddingDimension: dim,
      modelPath: config?.modelPath ?? '/models/face_recognition_sface_2021dec.onnx',
    };

    if (typeof document !== 'undefined') {
      this.offscreenCanvas = document.createElement('canvas');
      this.offscreenCanvas.width = 112; // Standard face input: 112x112
      this.offscreenCanvas.height = 112;
      this.offscreenCtx = this.offscreenCanvas.getContext('2d', { willReadFrequently: true });
    }
  }

  /**
   * Helper to ensure ONNX Runtime Web is loaded in browser runtime.
   */
  private async ensureOnnxRuntimeWeb(): Promise<boolean> {
    if (typeof window === 'undefined') return false;
    if ((window as any).ort) return true;

    return new Promise<boolean>((resolve) => {
      const scriptId = 'onnxruntime-web-script';
      const existingScript = document.getElementById(scriptId) as HTMLScriptElement | null;
      if (existingScript) {
        if ((window as any).ort) return resolve(true);
        let checks = 0;
        const interval = setInterval(() => {
          checks++;
          if ((window as any).ort) {
            clearInterval(interval);
            resolve(true);
          } else if (checks > 40) {
            clearInterval(interval);
            resolve(false);
          }
        }, 50);
        return;
      }

      const script = document.createElement('script');
      script.id = scriptId;
      script.src = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.21.0/dist/ort.min.js';
      script.async = true;
      script.onload = () => resolve(Boolean((window as any).ort));
      script.onerror = () => resolve(false);
      document.head.appendChild(script);
    });
  }

  /**
   * Initializes genuine pretrained neural network weights via ONNX Runtime.
   * Loads the verified SFace model or an explicit custom model path.
   */
  public async initialize(customModelPath?: string): Promise<boolean> {
    if (this.mockInferenceSession || this.ortSession) {
      this.modelStatus = 'READY';
      return true;
    }
    if (this.initializationPromise) return this.initializationPromise;

    const modelToLoad = customModelPath || this.config.modelPath;
    this.modelStatus = 'LOADING';
    this.modelErrorMessage = null;
    this.initializationPromise = this.loadModel(modelToLoad);

    try {
      return await this.initializationPromise;
    } finally {
      this.initializationPromise = null;
    }
  }

  private async loadModel(modelPath: string): Promise<boolean> {
    try {
      if (typeof window === 'undefined') {
        throw new Error('Face recognition requires a browser ONNX Runtime');
      }

      const hasOrt = await this.ensureOnnxRuntimeWeb();
      const ort = (window as any).ort;
      if (!hasOrt || !ort) {
        throw new Error('ONNX Runtime Web could not be loaded');
      }
      configureOnnxRuntime(ort);

      const session = await ort.InferenceSession.create(modelPath, {
        executionProviders: ['wasm'],
      });
      if (!session.inputNames?.length || !session.outputNames?.length) {
        throw new Error('SFace ONNX model has an invalid input or output signature');
      }

      this.ortSession = session;
      this.config.modelPath = modelPath;
      this.modelStatus = 'READY';
      return true;
    } catch (error) {
      this.ortSession = null;
      this.modelStatus = 'ERROR';
      this.modelErrorMessage = error instanceof Error ? error.message : 'Failed to load the SFace model';
      return false;
    }
  }

  public isModelReady(): boolean {
    return this.modelStatus === 'READY';
  }

  public getModelStatus(): ModelLifecycleStatus {
    return this.modelStatus;
  }

  public getModelErrorMessage(): string | null {
    return this.modelErrorMessage;
  }

  public getMatchThreshold(): number {
    return this.config.matchThreshold;
  }

  /**
   * Testing hook for mocking neural network inference in headless test environments.
   * In production runtime, this is null and real ONNX weights are required.
   */
  public setMockInferenceSession(fn: ((canvas: HTMLCanvasElement) => Promise<Float32Array>) | null): void {
    this.mockInferenceSession = fn;
    if (fn) {
      this.modelStatus = 'READY';
    } else if (!this.ortSession) {
      this.modelStatus = 'UNINITIALIZED';
    }
  }

  /**
   * L2-normalizes a valid SFace feature vector.
   */
  public normalizeEmbedding(vector: Float32Array): Float32Array {
    if (vector.length !== this.config.embeddingDimension) {
      throw new Error(`Unexpected face embedding dimension: expected ${this.config.embeddingDimension}, received ${vector.length}`);
    }

    let sumSq = 0;
    for (let i = 0; i < vector.length; i++) {
      if (!Number.isFinite(vector[i])) {
        throw new Error('Face embedding contains a non-finite value');
      }
      sumSq += vector[i] * vector[i];
    }
    const norm = Math.sqrt(sumSq);
    if (!Number.isFinite(norm) || norm <= 1e-12) {
      throw new Error('Face embedding has no usable signal');
    }

    const normalized = new Float32Array(vector.length);
    for (let i = 0; i < vector.length; i++) {
      normalized[i] = vector[i] / norm;
    }
    return normalized;
  }

  /**
   * Calculates Cosine Similarity between two L2-normalized hypersphere embeddings:
   * sim(A, B) = A • B (dot product on unit sphere)
   */
  public calculateCosineSimilarity(embeddingA: Float32Array, embeddingB: Float32Array): number {
    if (!embeddingA || !embeddingB || embeddingA.length !== embeddingB.length) {
      return 0;
    }

    let dotProduct = 0;
    for (let i = 0; i < embeddingA.length; i++) {
      dotProduct += embeddingA[i] * embeddingB[i];
    }

    // Clamp between 0.0 and 1.0 for normalized facial features
    return Math.max(0, Math.min(1.0, Number(dotProduct.toFixed(4))));
  }

  /**
   * Checks lighting, contrast, and resolution quality of a face crop.
   */
  public assessFaceQuality(
    source: HTMLVideoElement | HTMLCanvasElement | ImageData,
    box?: YOLOBoundingBox
  ): { isSufficient: boolean; qualityScore: number; reason?: string } {
    let width = 0;
    let height = 0;

    if (box) {
      width = box.width;
      height = box.height;
    } else if (typeof ImageData !== 'undefined' && source instanceof ImageData) {
      width = source.width;
      height = source.height;
    } else if (typeof HTMLVideoElement !== 'undefined' && source instanceof HTMLVideoElement) {
      width = source.videoWidth;
      height = source.videoHeight;
    } else if (typeof HTMLCanvasElement !== 'undefined' && source instanceof HTMLCanvasElement) {
      width = source.width;
      height = source.height;
    }

    if (width < this.config.minFaceResolution || height < this.config.minFaceResolution) {
      return { isSufficient: false, qualityScore: 0.2, reason: 'Face resolution too low (< 40px)' };
    }

    const cropCanvas = this.offscreenCanvas;
    const ctx = this.offscreenCtx;
    if (!cropCanvas || !ctx) {
      return { isSufficient: true, qualityScore: 0.75 };
    }

    try {
      if (typeof ImageData !== 'undefined' && source instanceof ImageData) {
        ctx.putImageData(source, 0, 0);
      } else if (box) {
        const imageSource = source as CanvasImageSource;
        const sW = typeof HTMLVideoElement !== 'undefined' && source instanceof HTMLVideoElement ? source.videoWidth : (source as HTMLCanvasElement).width;
        const sH = typeof HTMLVideoElement !== 'undefined' && source instanceof HTMLVideoElement ? source.videoHeight : (source as HTMLCanvasElement).height;
        const marginX = box.width * 0.15;
        const marginY = box.height * 0.15;
        const cropX = Math.max(0, box.x - marginX);
        const cropY = Math.max(0, box.y - marginY);
        const cropW = Math.min(sW - cropX, box.width + 2 * marginX);
        const cropH = Math.min(sH - cropY, box.height + 2 * marginY);
        ctx.drawImage(imageSource, cropX, cropY, cropW, cropH, 0, 0, 112, 112);
      } else {
        const imageSource = source as CanvasImageSource;
        ctx.drawImage(imageSource, 0, 0, width, height, 0, 0, 112, 112);
      }

      const imgData = ctx.getImageData(0, 0, 112, 112);
      const data = imgData.data;

      let lumaSum = 0;
      for (let i = 0; i < data.length; i += 4) {
        lumaSum += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      }
      const meanLuma = lumaSum / (112 * 112);

      let varSum = 0;
      for (let i = 0; i < data.length; i += 4) {
        const luma = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
        const diff = luma - meanLuma;
        varSum += diff * diff;
      }
      const stdDev = Math.sqrt(varSum / (112 * 112));

      // Overexposed, pitch black, or flat/foggy frames are low quality
      if (meanLuma < 25) {
        return { isSufficient: false, qualityScore: 0.25, reason: 'Lighting too dark' };
      }
      if (meanLuma > 235) {
        return { isSufficient: false, qualityScore: 0.3, reason: 'Overexposed/harsh glare' };
      }
      if (stdDev < 8) {
        return { isSufficient: false, qualityScore: 0.35, reason: 'Contrast too low / blurred' };
      }

      const qualityScore = Math.min(1.0, 0.4 + (stdDev / 50) * 0.4 + (1 - Math.abs(meanLuma - 128) / 128) * 0.2);
      return { isSufficient: true, qualityScore: Number(qualityScore.toFixed(3)) };
    } catch {
      return { isSufficient: true, qualityScore: 0.7 };
    }
  }

  /**
   * Generates a genuine L2-normalized feature embedding using neural network inference.
   * Strictly enforces neural inference: NO fake/synthetic mathematical feature extractor fallback.
   */
  public async generateEmbedding(
    source: HTMLVideoElement | HTMLCanvasElement | ImageData | string,
    box?: YOLOBoundingBox,
    landmarks?: FaceLandmark[]
  ): Promise<Float32Array> {
    if (!this.ortSession && !this.mockInferenceSession) {
      throw new Error(
        `Face recognition neural network is uninitialized or unavailable (Status: ${this.modelStatus}). ` +
        `${this.modelErrorMessage || 'Biometric identity verification requires authentic neural model weights.'}`
      );
    }

    if (typeof source === 'string') {
      return new Promise<Float32Array>((resolve, reject) => {
        if (typeof Image === 'undefined') {
          reject(new Error('Cannot process base64 image in non-browser environment without Image constructor'));
          return;
        }
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
          const maxDim = 640;
          const rawW = img.naturalWidth || img.width || 112;
          const rawH = img.naturalHeight || img.height || 112;
          const scale = Math.min(1, maxDim / Math.max(rawW, rawH));
          const c = document.createElement('canvas');
          c.width = Math.max(112, Math.round(rawW * scale));
          c.height = Math.max(112, Math.round(rawH * scale));
          const ctx = c.getContext('2d');
          if (ctx) {
            ctx.drawImage(img, 0, 0, c.width, c.height);
            this.generateEmbedding(c, box, landmarks).then(resolve).catch(reject);
          } else {
            reject(new Error('Failed to create 2D canvas context for base64 image embedding'));
          }
        };
        img.onerror = () => {
          reject(new Error('Failed to load candidate baseline image source'));
        };
        img.src = source;
      });
    }

    let imageSource: HTMLVideoElement | HTMLCanvasElement;
    if (typeof ImageData !== 'undefined' && source instanceof ImageData) {
      imageSource = document.createElement('canvas');
      imageSource.width = source.width;
      imageSource.height = source.height;
      const imageContext = imageSource.getContext('2d');
      if (!imageContext) throw new Error('Canvas 2D context unavailable for face image preprocessing');
      imageContext.putImageData(source, 0, 0);
    } else {
      imageSource = source as HTMLVideoElement | HTMLCanvasElement;
    }

    if (!box) {
      if (!(await yoloMobileDetector.initialize())) {
        throw new Error(yoloMobileDetector.getErrorMessage() || 'Face detection model is unavailable');
      }
      const faces = await yoloMobileDetector.detectFaces(imageSource);
      if (faces.length !== 1) {
        throw new Error(faces.length === 0
          ? 'No face was detected in the image'
          : `Expected one face for identity enrollment, found ${faces.length}`);
      }
      box = faces[0].box;
      landmarks = faces[0].landmarks;
    }

    const cropCanvas = landmarks?.length === 5
      ? this.extractAlignedFaceCrop(imageSource, landmarks)
      : this.extractFaceCrop(imageSource, box);

    if (this.mockInferenceSession) {
      const mockResult = await this.mockInferenceSession(cropCanvas);
      return this.normalizeEmbedding(mockResult);
    }

    if (this.ortSession) {
      const ort = (window as any).ort;
      const ctx = cropCanvas.getContext('2d');
      if (!ctx) {
        throw new Error('Canvas 2D context unavailable for face crop preprocessing');
      }

      const imgData = ctx.getImageData(0, 0, 112, 112);
      const data = imgData.data;

      const floatData = new Float32Array(3 * 112 * 112);
      for (let i = 0; i < 112 * 112; i++) {
        floatData[i] = data[i * 4];
        floatData[112 * 112 + i] = data[i * 4 + 1];
        floatData[2 * 112 * 112 + i] = data[i * 4 + 2];
      }

      const inputName = this.ortSession.inputNames?.[0] || 'data';
      const tensor = new ort.Tensor('float32', floatData, [1, 3, 112, 112]);
      const feeds: Record<string, any> = {};
      feeds[inputName] = tensor;

      const outputMap = await this.ortSession.run(feeds);
      const outputName = this.ortSession.outputNames?.[0] || 'fc1';
      const outputData = outputMap[outputName]?.data;

      if (!outputData) {
        throw new Error(`ONNX model inference produced empty output tensor for ${outputName}`);
      }

      return this.normalizeEmbedding(new Float32Array(outputData));
    }

    throw new Error('Face recognition model is unavailable; embedding was not generated');
  }

  /**
   * Sets and permanently locks the registered candidate reference embedding.
   * Write-once: once locked, it cannot be replaced or overwritten during the exam.
   */
  public setReferenceEmbedding(embedding: Float32Array): boolean {
    if (this.isReferenceLocked && this.referenceEmbedding) {
      return false; // Prevent tampering: reference identity cannot be replaced during exam
    }
    try {
      this.referenceEmbedding = this.normalizeEmbedding(embedding);
      this.isReferenceLocked = true;
      return true;
    } catch (error) {
      this.modelErrorMessage = error instanceof Error ? error.message : 'Invalid reference face embedding';
      return false;
    }
  }

  /**
   * Gets a defensive copy of the registered reference embedding if available.
   */
  public getReferenceEmbedding(): Float32Array | null {
    return this.referenceEmbedding ? new Float32Array(this.referenceEmbedding) : null;
  }

  /**
   * Extracts a standardized square face crop with standard 15% margin around the YOLO bounding box,
   * clamped to video frame boundaries, and drawn to standard 112x112 input resolution.
   */
  public extractFaceCrop(
    source: HTMLVideoElement | HTMLCanvasElement,
    box: YOLOBoundingBox,
    marginRatio: number = 0.15
  ): HTMLCanvasElement {
    const sWidth = typeof HTMLVideoElement !== 'undefined' && source instanceof HTMLVideoElement ? source.videoWidth : source.width;
    const sHeight = typeof HTMLVideoElement !== 'undefined' && source instanceof HTMLVideoElement ? source.videoHeight : source.height;

    const marginX = box.width * marginRatio;
    const marginY = box.height * marginRatio;

    const cropX = Math.max(0, box.x - marginX);
    const cropY = Math.max(0, box.y - marginY);
    const cropW = Math.min(sWidth - cropX, box.width + 2 * marginX);
    const cropH = Math.min(sHeight - cropY, box.height + 2 * marginY);

    const canvas = document.createElement('canvas');
    canvas.width = 112;
    canvas.height = 112;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(source, cropX, cropY, cropW, cropH, 0, 0, 112, 112);
    }
    return canvas;
  }

  public extractAlignedFaceCrop(
    source: HTMLVideoElement | HTMLCanvasElement,
    landmarks: FaceLandmark[]
  ): HTMLCanvasElement {
    if (landmarks.length !== 5) {
      throw new Error('SFace alignment requires five facial landmarks');
    }

    const sourceWidth = typeof HTMLVideoElement !== 'undefined' && source instanceof HTMLVideoElement
      ? source.videoWidth
      : source.width;
    const sourceHeight = typeof HTMLVideoElement !== 'undefined' && source instanceof HTMLVideoElement
      ? source.videoHeight
      : source.height;
    const target = [
      { x: 38.2946, y: 51.6963 },
      { x: 73.5318, y: 51.5014 },
      { x: 56.0252, y: 71.7366 },
      { x: 41.5493, y: 92.3655 },
      { x: 70.7299, y: 92.2041 },
    ];
    const sourceMean = landmarks.reduce(
      (mean, point) => ({ x: mean.x + point.x / 5, y: mean.y + point.y / 5 }),
      { x: 0, y: 0 }
    );
    const targetMean = target.reduce(
      (mean, point) => ({ x: mean.x + point.x / 5, y: mean.y + point.y / 5 }),
      { x: 0, y: 0 }
    );

    let denominator = 0;
    let realNumerator = 0;
    let imaginaryNumerator = 0;
    for (let i = 0; i < landmarks.length; i++) {
      const sourceX = landmarks[i].x - sourceMean.x;
      const sourceY = landmarks[i].y - sourceMean.y;
      const targetX = target[i].x - targetMean.x;
      const targetY = target[i].y - targetMean.y;
      denominator += sourceX * sourceX + sourceY * sourceY;
      realNumerator += sourceX * targetX + sourceY * targetY;
      imaginaryNumerator += sourceX * targetY - sourceY * targetX;
    }
    if (denominator <= 1e-8) {
      throw new Error('Face landmarks are too close together for SFace alignment');
    }

    const a = realNumerator / denominator;
    const b = imaginaryNumerator / denominator;
    const translateX = targetMean.x - a * sourceMean.x + b * sourceMean.y;
    const translateY = targetMean.y - b * sourceMean.x - a * sourceMean.y;
    const canvas = document.createElement('canvas');
    canvas.width = 112;
    canvas.height = 112;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas 2D context unavailable for SFace alignment');

    context.setTransform(a, b, -b, a, translateX, translateY);
    context.drawImage(source, 0, 0, sourceWidth, sourceHeight);
    context.setTransform(1, 0, 0, 1, 0, 0);
    return canvas;
  }

  /**
   * Clears reference identity when exam session ends.
   */
  public reset(): void {
    this.referenceEmbedding = null;
    this.isReferenceLocked = false;
  }

  /**
   * Checks whether the registered student reference embedding is locked.
   */
  public isLocked(): boolean {
    return this.isReferenceLocked;
  }

  /**
   * Compares a candidate face against the locked registered reference embedding.
   */
  public verifyAgainstReference(
    candidateEmbedding: Float32Array,
    qualityResult?: { isSufficient: boolean; qualityScore: number; reason?: string }
  ): ArcFaceVerificationResult {
    if (!this.referenceEmbedding) {
      return {
        similarity: 0,
        status: 'UNCERTAIN',
        quality: qualityResult?.qualityScore ?? 0.5,
        isQualitySufficient: false,
        message: 'No registered student reference embedding on file',
      };
    }

    if (
      candidateEmbedding.length !== this.referenceEmbedding.length ||
      candidateEmbedding.some((value) => !Number.isFinite(value))
    ) {
      return {
        similarity: 0,
        status: 'INCONCLUSIVE',
        quality: qualityResult?.qualityScore ?? 0,
        isQualitySufficient: false,
        message: 'Face embedding is invalid or incompatible with the registered reference',
      };
    }

    // If frame quality is poor, mark UNCERTAIN rather than declaring false mismatch
    if (qualityResult && !qualityResult.isSufficient) {
      return {
        similarity: 0.5,
        status: 'UNCERTAIN',
        quality: qualityResult.qualityScore,
        isQualitySufficient: false,
        message: `Uncertain frame quality: ${qualityResult.reason || 'Poor lighting / angle'}`,
      };
    }

    const similarity = this.calculateCosineSimilarity(candidateEmbedding, this.referenceEmbedding);

    let status: ArcFaceMatchStatus = 'UNCERTAIN';
    let message = '';

    if (similarity >= this.config.matchThreshold) {
      status = 'MATCH';
      message = `Candidate identity verified (Cosine Similarity: ${Math.round(similarity * 100)}%)`;
    } else if (similarity < this.config.mismatchThreshold) {
      status = 'MISMATCH';
      message = `Unauthorized person detected! Biometric mismatch (Cosine Similarity: ${Math.round(similarity * 100)}%)`;
    } else {
      status = 'UNCERTAIN';
      message = `Ambiguous biometric match (${Math.round(similarity * 100)}%). Awaiting additional frames.`;
    }

    return {
      similarity,
      status,
      quality: qualityResult?.qualityScore ?? 0.85,
      isQualitySufficient: true,
      message,
    };
  }
}

export const arcFaceRecognizer = new ArcFaceRecognizer();
