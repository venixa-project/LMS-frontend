import test from 'node:test';
import assert from 'node:assert/strict';
import { AudioVadEngine } from '../lib/audioVadEngine.ts';

function createFanAcFrame(fftSize = 512, rmsTarget = 0.035): { timeDomain: Float32Array; freqBins: Uint8Array } {
  const timeDomain = new Float32Array(fftSize);
  for (let i = 0; i < fftSize; i++) {
    // 120 Hz + 180 Hz steady motor hum + slight broadband air noise
    timeDomain[i] =
      rmsTarget * 1.1 * Math.sin((2 * Math.PI * 120 * i) / 48000) +
      rmsTarget * 0.6 * Math.sin((2 * Math.PI * 180 * i) / 48000);
  }
  const freqBins = new Uint8Array(fftSize / 2);
  // Bins 0-2 (<280 Hz) dominate; flat low-level air noise in upper bins
  freqBins[0] = 175;
  freqBins[1] = 210;
  freqBins[2] = 165;
  for (let i = 3; i <= 36; i++) freqBins[i] = 22;
  return { timeDomain, freqBins };
}

function createImpulsiveClickFrame(fftSize = 512, isMouse = false): { timeDomain: Float32Array; freqBins: Uint8Array } {
  const timeDomain = new Float32Array(fftSize);
  // Sharp impulse spike at start of frame (high crest factor > 6.5)
  timeDomain[4] = isMouse ? 0.42 : 0.36;
  timeDomain[5] = isMouse ? -0.31 : -0.25;
  timeDomain[6] = 0.14;
  for (let i = 7; i < 18; i++) timeDomain[i] = 0.02 * Math.sin(i * 1.9);

  const freqBins = new Uint8Array(fftSize / 2);
  // Broadband click with strong >3500 Hz (bin >= 37) energy
  for (let i = 1; i <= 36; i++) freqBins[i] = 48;
  for (let i = 37; i < 120; i++) freqBins[i] = 95;
  return { timeDomain, freqBins };
}

function createHumanSpeechFrame(fftSize = 512, amplitude = 0.095, pitchHz = 165): { timeDomain: Float32Array; freqBins: Uint8Array } {
  const timeDomain = new Float32Array(fftSize);
  // Fundamental + harmonics + vowel formants (F1 ~ 550Hz, F2 ~ 1500Hz)
  for (let i = 0; i < fftSize; i++) {
    const t = i / 48000;
    timeDomain[i] =
      amplitude * 0.45 * Math.sin(2 * Math.PI * pitchHz * t) +
      amplitude * 0.65 * Math.sin(2 * Math.PI * 560 * t) +
      amplitude * 0.40 * Math.sin(2 * Math.PI * 1450 * t) +
      amplitude * 0.20 * Math.sin(2 * Math.PI * 2350 * t);
  }
  const freqBins = new Uint8Array(fftSize / 2);
  // Strong harmonic peaks in speech band (bins 3..36 -> 280..3400Hz), low rumble minimal
  freqBins[0] = 10;
  freqBins[1] = 18;
  freqBins[2] = 24;
  // Formant peaks (non-flat harmonic structure)
  freqBins[5] = 175;
  freqBins[6] = 225;
  freqBins[7] = 180;
  freqBins[15] = 190;
  freqBins[16] = 210;
  freqBins[24] = 135;
  freqBins[25] = 145;
  for (let i = 3; i <= 36; i++) {
    if (freqBins[i] === 0) freqBins[i] = 18;
  }
  for (let i = 37; i < 80; i++) freqBins[i] = 8;
  return { timeDomain, freqBins };
}

test('Fan and AC continuous hum over 10 seconds produces 0 warnings', () => {
  const vad = new AudioVadEngine();
  const frame = createFanAcFrame(512, 0.035);
  let triggers = 0;
  let now = 1000;

  for (let step = 0; step < 200; step++) {
    now += 50;
    const res = vad.processFrame({
      timeDomain: frame.timeDomain,
      freqBins: frame.freqBins,
      elapsedMs: 50,
      nowMs: now,
      isExamActive: true,
    });
    assert.equal(res.isSpeechFrame, false);
    if (res.shouldTriggerIncident) triggers++;
  }
  assert.equal(triggers, 0);
});

test('Keyboard typing bursts over 10 seconds produce 0 warnings', () => {
  const vad = new AudioVadEngine();
  const click = createImpulsiveClickFrame(512, false);
  const quiet = createFanAcFrame(512, 0.012);
  let triggers = 0;
  let now = 1000;

  for (let step = 0; step < 200; step++) {
    now += 50;
    // Simulate rapid typing: key click every 150ms
    const f = step % 3 === 0 ? click : quiet;
    const res = vad.processFrame({
      timeDomain: f.timeDomain,
      freqBins: f.freqBins,
      elapsedMs: 50,
      nowMs: now,
      isExamActive: true,
    });
    if (res.shouldTriggerIncident) triggers++;
  }
  assert.equal(triggers, 0);
});

test('Mouse clicks and short 400ms background sounds produce 0 warnings', () => {
  const vad = new AudioVadEngine();
  const mouse = createImpulsiveClickFrame(512, true);
  const shortSound = createHumanSpeechFrame(512, 0.08, 150);
  const quiet = createFanAcFrame(512, 0.01);
  let triggers = 0;
  let now = 1000;

  // 10 mouse clicks
  for (let i = 0; i < 10; i++) {
    now += 200;
    const res = vad.processFrame({
      timeDomain: mouse.timeDomain,
      freqBins: mouse.freqBins,
      elapsedMs: 50,
      nowMs: now,
      isExamActive: true,
    });
    assert.equal(res.isImpulsive, true);
    if (res.shouldTriggerIncident) triggers++;
  }

  // Short 400ms sound followed by 1s silence
  for (let i = 0; i < 8; i++) {
    now += 50;
    const res = vad.processFrame({
      timeDomain: shortSound.timeDomain,
      freqBins: shortSound.freqBins,
      elapsedMs: 50,
      nowMs: now,
      isExamActive: true,
    });
    if (res.shouldTriggerIncident) triggers++;
  }
  for (let i = 0; i < 20; i++) {
    now += 50;
    const res = vad.processFrame({
      timeDomain: quiet.timeDomain,
      freqBins: quiet.freqBins,
      elapsedMs: 50,
      nowMs: now,
      isExamActive: true,
    });
    if (res.shouldTriggerIncident) triggers++;
  }

  assert.equal(triggers, 0);
});

test('Sustained student or second-person speech triggers incident even with background fan', () => {
  const vad = new AudioVadEngine();
  const fan = createFanAcFrame(512, 0.025);
  const speech = createHumanSpeechFrame(512, 0.11, 175);
  let now = 1000;

  // 2 seconds of fan baseline adaptation
  for (let i = 0; i < 40; i++) {
    now += 50;
    vad.processFrame({ timeDomain: fan.timeDomain, freqBins: fan.freqBins, elapsedMs: 50, nowMs: now, isExamActive: true });
  }

  // 2.6 seconds of sustained speech
  let triggers = 0;
  for (let i = 0; i < 52; i++) {
    now += 50;
    const res = vad.processFrame({
      timeDomain: speech.timeDomain,
      freqBins: speech.freqBins,
      elapsedMs: 50,
      nowMs: now,
      isExamActive: true,
    });
    if (res.shouldTriggerIncident) triggers++;
  }
  assert.equal(triggers, 1);
});

test('Continuous 10-second background conversation triggers only 1 incident (no duplicate warnings)', () => {
  const vad = new AudioVadEngine({ incidentCooldownMs: 15000, minSpeechDurationMs: 2200 });
  const speech = createHumanSpeechFrame(512, 0.11, 150);
  let now = 20000;
  let triggers = 0;
  let suppressedCount = 0;

  for (let i = 0; i < 200; i++) {
    now += 50; // 10,000 ms total
    const res = vad.processFrame({
      timeDomain: speech.timeDomain,
      freqBins: speech.freqBins,
      elapsedMs: 50,
      nowMs: now,
      isExamActive: true,
    });
    if (res.shouldTriggerIncident) triggers++;
    if (res.suppressedByCooldown) suppressedCount++;
  }

  assert.equal(triggers, 1, 'Continuous 10s speech must emit only 1 incident');
  assert.ok(suppressedCount >= 1, 'Subsequent frames during continuous incident must be cooldown-suppressed');
});

test('SpeechRecognition transcript filter rejects low-confidence/short noise and deduplicates with VAD', () => {
  const vad = new AudioVadEngine({ incidentCooldownMs: 15000, minRecognitionConfidence: 0.65 });

  // Low confidence hallucination
  const lowConf = vad.evaluateTranscript('uh hello test', 0.35, 30000);
  assert.equal(lowConf.isValidViolation, false);
  assert.equal(lowConf.reason, 'low_recognition_confidence');

  // Too short
  const tooShort = vad.evaluateTranscript('okay yes', 0.92, 30500);
  assert.equal(tooShort.isValidViolation, false);
  assert.equal(tooShort.reason, 'too_short');

  // Valid spoken answer
  const valid = vad.evaluateTranscript('the correct answer is option beta', 0.91, 31000);
  assert.equal(valid.isValidViolation, true);

  // Immediate duplicate within 15s cooldown is suppressed
  const dup = vad.evaluateTranscript('choose option beta right now', 0.94, 34000);
  assert.equal(dup.isValidViolation, false);
  assert.equal(dup.reason, 'incident_cooldown');
});
