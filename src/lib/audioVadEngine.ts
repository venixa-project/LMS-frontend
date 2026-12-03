/**
 * Voice Activity Detection (VAD) & Acoustic Noise Rejection Engine
 * for Auto-Proctored Examinations.
 *
 * Distinguishes sustained human speech from stationary environmental noise
 * (fan, AC, room hum) and impulsive transients (keyboard typing, mouse clicks,
 * chair creaks, short background thuds), while deduplicating continuous incidents.
 */

export interface AudioVadConfig {
  /** Sample rate of the AudioContext in Hz (default 48000). */
  sampleRate: number;
  /** FFT size of the AnalyserNode (default 512). */
  fftSize: number;
  /** Lower bound of human speech fundamental + formants in Hz (default 280). */
  speechBandMinHz: number;
  /** Upper bound of primary human speech formants in Hz (default 3400). */
  speechBandMaxHz: number;
  /** Minimum normalized RMS energy to consider any vocal signal (default 0.022). */
  minRmsThreshold: number;
  /** Minimum SNR in dB above the adaptive background noise floor (default 9). */
  minSnrOverNoiseFloorDb: number;
  /** Minimum ratio of speech-band energy to low-frequency (<280Hz) rumble (default 1.35). */
  minVocalToLowRatio: number;
  /** Minimum fraction of total spectral energy inside the speech band (default 0.42). */
  minVocalEnergyRatio: number;
  /** Maximum fraction of total spectral energy above 3500Hz before treating as click/hiss (default 0.38). */
  maxHighFreqClickRatio: number;
  /** Maximum peak-to-RMS crest factor; sharp clicks/typing exceed this (default 5.8). */
  maxTransientCrestFactor: number;
  /** Maximum spectral flatness (0=harmonic tone, 1=white noise) for voiced speech (default 0.68). */
  maxSpectralFlatness: number;
  /** Weighted VAD confidence threshold [0..1] required for a frame to count as speech (default 0.62). */
  minSpeechConfidence: number;
  /** Sustained speech duration in ms required to raise a violation (default 2200). */
  minSpeechDurationMs: number;
  /** Allowed brief pause between spoken words before decaying faster (default 450). */
  speechHangoverMs: number;
  /** Minimum cooldown in ms between two audio/speech incidents to prevent duplicate warnings (default 15000). */
  incidentCooldownMs: number;
  /** Minimum SpeechRecognition transcript confidence [0..1] when provided by browser (default 0.65). */
  minRecognitionConfidence: number;
}

export const DEFAULT_AUDIO_VAD_CONFIG: AudioVadConfig = {
  sampleRate: 48000,
  fftSize: 512,
  speechBandMinHz: 280,
  speechBandMaxHz: 3400,
  minRmsThreshold: 0.022,
  minSnrOverNoiseFloorDb: 9,
  minVocalToLowRatio: 1.35,
  minVocalEnergyRatio: 0.42,
  maxHighFreqClickRatio: 0.38,
  maxTransientCrestFactor: 5.8,
  maxSpectralFlatness: 0.68,
  minSpeechConfidence: 0.62,
  minSpeechDurationMs: 2200,
  speechHangoverMs: 450,
  incidentCooldownMs: 15000,
  minRecognitionConfidence: 0.65,
};

export interface AudioFrameInput {
  /** Normalized time-domain samples in [-1, 1]. */
  timeDomain: Float32Array | number[];
  /** Magnitude spectrum bytes [0..255] from AnalyserNode.getByteFrequencyData. */
  freqBins: Uint8Array | number[];
  /** Milliseconds elapsed since previous frame. */
  elapsedMs: number;
  /** Monotonic timestamp in ms (e.g. Date.now() or performance.now()). */
  nowMs: number;
  /** Whether the exam is actively running. */
  isExamActive: boolean;
}

export interface AudioVadEvaluation {
  rms: number;
  normalizedLevel: number;
  snrDb: number;
  crestFactor: number;
  zeroCrossingRate: number;
  vocalRatio: number;
  lowRatio: number;
  highRatio: number;
  vocalToLowRatio: number;
  spectralFlatness: number;
  isImpulsive: boolean;
  confidence: number;
  isSpeechFrame: boolean;
  consecutiveVoiceMs: number;
  noiseFloorRms: number;
  shouldTriggerIncident: boolean;
  suppressedByCooldown: boolean;
}

export class AudioVadEngine {
  private readonly cfg: AudioVadConfig;
  private noiseFloorRms: number;
  private smoothedLevel = 0;
  private consecutiveVoiceMs = 0;
  private silenceSinceVoiceMs = 0;
  private lastIncidentTimestamp = -Infinity;
  private lastVoiceFrameTimestamp = 0;

  constructor(config: Partial<AudioVadConfig> = {}, initialNoiseFloorRms = 0.012) {
    this.cfg = { ...DEFAULT_AUDIO_VAD_CONFIG, ...config };
    this.noiseFloorRms = Math.max(0.005, Math.min(0.15, initialNoiseFloorRms));
  }

  public getConfig(): AudioVadConfig {
    return { ...this.cfg };
  }

  public getNoiseFloorRms(): number {
    return this.noiseFloorRms;
  }

  public getConsecutiveVoiceMs(): number {
    return this.consecutiveVoiceMs;
  }

  public reset(): void {
    this.smoothedLevel = 0;
    this.consecutiveVoiceMs = 0;
    this.silenceSinceVoiceMs = 0;
    this.lastIncidentTimestamp = -Infinity;
    this.lastVoiceFrameTimestamp = 0;
  }

  /**
   * Evaluates a single audio frame and returns VAD classification + incident trigger state.
   */
  public processFrame(input: AudioFrameInput): AudioVadEvaluation {
    const { timeDomain, freqBins, nowMs, isExamActive } = input;
    const elapsedMs = Math.max(0, Math.min(250, input.elapsedMs));
    const n = timeDomain.length || 1;

    // 1. Time-domain RMS, Peak, Crest Factor, and Zero-Crossing Rate (ZCR)
    let sumSquares = 0;
    let peak = 0;
    let zeroCrossings = 0;
    let prevSample = timeDomain[0] || 0;

    for (let i = 0; i < n; i++) {
      const s = timeDomain[i];
      const abs = s < 0 ? -s : s;
      sumSquares += s * s;
      if (abs > peak) peak = abs;
      if (i > 0 && ((s >= 0 && prevSample < 0) || (s < 0 && prevSample >= 0))) {
        zeroCrossings++;
      }
      prevSample = s;
    }

    const rms = Math.sqrt(sumSquares / n);
    const crestFactor = peak / (rms + 1e-6);
    const zeroCrossingRate = n > 1 ? zeroCrossings / (n - 1) : 0;

    // Normalized meter level [0..1] for UI meter
    let targetLevel = 0;
    if (rms > 0.006) {
      const db = 20 * Math.log10(rms);
      targetLevel = Math.max(0, Math.min(1, (db - -45) / (-13 - -45)));
    }
    this.smoothedLevel =
      targetLevel > this.smoothedLevel
        ? this.smoothedLevel * 0.3 + targetLevel * 0.7
        : this.smoothedLevel * 0.85 + targetLevel * 0.15;
    if (this.smoothedLevel < 0.01) this.smoothedLevel = 0;

    // 2. Frequency-domain band energies & vocal spectral flatness
    const binHz = this.cfg.sampleRate / this.cfg.fftSize;
    const minSpeechBin = Math.max(1, Math.floor(this.cfg.speechBandMinHz / binHz));
    const maxSpeechBin = Math.min(freqBins.length - 1, Math.ceil(this.cfg.speechBandMaxHz / binHz));

    let lowEnergy = 0;
    let vocalEnergy = 0;
    let highEnergy = 0;
    let totalEnergy = 0;
    let logSum = 0;
    let speechBinCount = 0;

    for (let i = 0; i < freqBins.length; i++) {
      const mag = freqBins[i];
      totalEnergy += mag;
      if (i < minSpeechBin) {
        lowEnergy += mag;
      } else if (i <= maxSpeechBin) {
        vocalEnergy += mag;
        logSum += Math.log(mag + 1);
        speechBinCount++;
      } else {
        highEnergy += mag;
      }
    }

    const denom = totalEnergy + 1e-3;
    const vocalRatio = vocalEnergy / denom;
    const lowRatio = lowEnergy / denom;
    const highRatio = highEnergy / denom;
    const vocalToLowRatio = vocalEnergy / (lowEnergy + 1e-3);

    const arithmeticMean = speechBinCount > 0 ? vocalEnergy / speechBinCount : 0;
    const geometricMean = speechBinCount > 0 ? Math.exp(logSum / speechBinCount) - 1 : 0;
    const spectralFlatness =
      arithmeticMean > 1 ? Math.max(0, Math.min(1, geometricMean / arithmeticMean)) : 1;

    // 3. Signal-to-Noise Ratio (SNR) against adaptive background noise floor
    const snrDb = 20 * Math.log10((rms + 1e-6) / (this.noiseFloorRms + 1e-6));

    // 4. Impulsive transient detection (keyboard typing, mouse clicks, door knocks)
    const isHighCrest = crestFactor > this.cfg.maxTransientCrestFactor;
    const isClickSpectrum = highRatio > this.cfg.maxHighFreqClickRatio && vocalRatio < 0.55;
    const isImpulsive = isHighCrest || isClickSpectrum;

    // 5. Weighted speech confidence score [0..1]
    const snrScore = Math.max(0, Math.min(1, (snrDb - 3) / (this.cfg.minSnrOverNoiseFloorDb + 3)));
    const vocalRatioScore = Math.max(0, Math.min(1, vocalRatio / 0.65));
    const vocalToLowScore = Math.max(0, Math.min(1, vocalToLowRatio / 2.5));
    const harmonicScore = Math.max(0, Math.min(1, 1 - spectralFlatness / 0.9));
    // Human voiced speech ZCR at 48kHz is typically 0.015 .. 0.22; pure hiss/clicks > 0.32
    const zcrScore = zeroCrossingRate >= 0.01 && zeroCrossingRate <= 0.24 ? 1 : zeroCrossingRate <= 0.34 ? 0.5 : 0.1;

    let confidence =
      0.30 * snrScore +
      0.28 * vocalRatioScore +
      0.18 * vocalToLowScore +
      0.14 * harmonicScore +
      0.10 * zcrScore;

    if (isImpulsive) {
      confidence *= 0.35;
    }
    confidence = Math.max(0, Math.min(1, confidence));

    const isSpeechFrame =
      rms >= this.cfg.minRmsThreshold &&
      snrDb >= this.cfg.minSnrOverNoiseFloorDb &&
      vocalRatio >= this.cfg.minVocalEnergyRatio &&
      vocalToLowRatio >= this.cfg.minVocalToLowRatio &&
      spectralFlatness <= this.cfg.maxSpectralFlatness &&
      !isImpulsive &&
      confidence >= this.cfg.minSpeechConfidence;

    // 6. Adaptive background noise floor update (ONLY during non-speech frames)
    // Stationary fan/AC noise slowly updates noiseFloorRms so steady hum is ignored.
    if (!isSpeechFrame && !isImpulsive && rms < this.noiseFloorRms * 3.5) {
      const alpha = 0.02;
      this.noiseFloorRms = Math.max(
        0.005,
        Math.min(0.18, this.noiseFloorRms * (1 - alpha) + rms * alpha)
      );
    }

    // 7. Sustained speech accumulator with brief inter-word hangover
    let shouldTriggerIncident = false;
    let suppressedByCooldown = false;

    if (isSpeechFrame && isExamActive) {
      this.consecutiveVoiceMs += elapsedMs;
      this.silenceSinceVoiceMs = 0;
      this.lastVoiceFrameTimestamp = nowMs;

      if (this.consecutiveVoiceMs >= this.cfg.minSpeechDurationMs) {
        if (nowMs - this.lastIncidentTimestamp >= this.cfg.incidentCooldownMs) {
          shouldTriggerIncident = true;
          this.lastIncidentTimestamp = nowMs;
          this.consecutiveVoiceMs = 0;
        } else {
          suppressedByCooldown = true;
          // Hold near threshold without firing duplicate warnings for one continuous conversation
          this.consecutiveVoiceMs = this.cfg.minSpeechDurationMs * 0.5;
        }
      }
    } else {
      this.silenceSinceVoiceMs += elapsedMs;
      if (this.silenceSinceVoiceMs <= this.cfg.speechHangoverMs) {
        // Brief natural pause between words: gentle decay
        this.consecutiveVoiceMs = Math.max(0, this.consecutiveVoiceMs - elapsedMs * 0.35);
      } else {
        // Extended non-speech / silence / transient click: decay rapidly
        this.consecutiveVoiceMs = Math.max(0, this.consecutiveVoiceMs - elapsedMs * 2.0);
      }
    }

    return {
      rms,
      normalizedLevel: this.smoothedLevel,
      snrDb,
      crestFactor,
      zeroCrossingRate,
      vocalRatio,
      lowRatio,
      highRatio,
      vocalToLowRatio,
      spectralFlatness,
      isImpulsive,
      confidence,
      isSpeechFrame,
      consecutiveVoiceMs: this.consecutiveVoiceMs,
      noiseFloorRms: this.noiseFloorRms,
      shouldTriggerIncident,
      suppressedByCooldown,
    };
  }

  /**
   * Validates browser SpeechRecognition transcripts and deduplicates against recent VAD incidents
   * so one spoken incident never generates both audio_voice_detected and speech_detected strikes.
   */
  public evaluateTranscript(
    transcript: string,
    confidence: number | undefined,
    nowMs: number
  ): { isValidViolation: boolean; reason?: string } {
    const clean = (transcript || '').trim();
    const words = clean.split(/\s+/).filter(Boolean);

    if (typeof confidence === 'number' && confidence > 0 && confidence < this.cfg.minRecognitionConfidence) {
      return { isValidViolation: false, reason: 'low_recognition_confidence' };
    }

    // Require meaningful spoken dialogue (>= 3 words or >= 12 characters)
    if (words.length < 3 && clean.length < 12) {
      return { isValidViolation: false, reason: 'too_short' };
    }

    // Require recent acoustic voice activity (within last 6 seconds) if VAD has processed frames
    if (this.lastVoiceFrameTimestamp > 0 && nowMs - this.lastVoiceFrameTimestamp > 6000) {
      return { isValidViolation: false, reason: 'no_matching_vocal_energy' };
    }

    // Continuous-incident deduplication shared with VAD
    if (nowMs - this.lastIncidentTimestamp < this.cfg.incidentCooldownMs) {
      return { isValidViolation: false, reason: 'incident_cooldown' };
    }

    this.lastIncidentTimestamp = nowMs;
    return { isValidViolation: true };
  }

  /**
   * Checks whether an external audio/speech strike should be allowed under continuous-incident cooldown.
   */
  public canEmitAudioIncident(nowMs: number): boolean {
    if (nowMs - this.lastIncidentTimestamp < this.cfg.incidentCooldownMs) {
      return false;
    }
    this.lastIncidentTimestamp = nowMs;
    return true;
  }
}
