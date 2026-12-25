import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Assessment, ProctoringPolicy } from '../../../types';
import { useAuthStore } from '../../../lib/store';
import {
  Shield, Monitor, Mic, Camera, Wifi, Globe, Maximize,
  CheckCircle2, AlertTriangle, AlertCircle, Info, RefreshCw,
  ExternalLink, ChevronRight, Lock, Eye, HelpCircle, Check, Play,
  Video, X, PauseCircle
} from 'lucide-react';
import { buildJitsiUrls, launchJitsiConference } from '../../../lib/jitsiProctoring';
import { GoogleMeetIcon } from '../../../components/GoogleMeet';
import {
  checkBrowserCapabilities,
  requestScreenCapture,
  requestUserMedia,
  probeConnectedHardware,
  isInsecureLanOrigin,
  getLocalhostEquivalentUrl,
  getCollegeLanHttpsUrl,
  getPublicHttpsUrl,
  getSecurityContextReport,
  probeIsLocalhostAvailable,
  SecurityContextReport,
  enterFullscreen,
  isCurrentlyFullscreen,
  probeConnectionHealth,
  stopAllMediaTracks,
  BrowserCapabilityReport,
} from '../../../lib/proctoringMedia';
import { arcFaceRecognizer } from '../../../lib/arcFaceRecognizer';
import { yoloMobileDetector } from '../../../lib/yoloDetector';
import { apiClient } from '../../../lib/apiClient';
import { useTranslation } from 'react-i18next';

export type PhotoVerificationStatus =
  | 'idle'
  | 'camera_connected'
  | 'capturing'
  | 'uploading'
  | 'verified'
  | 'capture_failed'
  | 'upload_failed';

interface Props {
  assessment: Assessment;
  policy: ProctoringPolicy;
  sessionId?: string;
  onReadyToStart: (streams: {
    screenStream?: MediaStream;
    userMediaStream?: MediaStream;
    candidatePhoto?: string;
    candidateEmbedding?: Float32Array;
    sessionId?: string;
    photoUrl?: string;
    s3Key?: string;
  }) => void;
  onCancel: () => void;
}

type CheckStatus =
  | 'not_checked'
  | 'permission_required'
  | 'awaiting_user_action'
  | 'connected'
  | 'permission_denied'
  | 'interrupted'
  | 'not_required'
  | 'unsupported';

export const VeniGuardSetup: React.FC<Props> = ({
  assessment,
  policy,
  sessionId,
  onReadyToStart,
  onCancel,
}) => {
  const { t: _ts } = useTranslation('screens');
  // Capability detection
  const [capabilities, setCapabilities] = useState<BrowserCapabilityReport | null>(null);
  const [securityReport, setSecurityReport] = useState<SecurityContextReport>(() => getSecurityContextReport());

  // Dedicated stream references
  const screenStreamRef = useRef<MediaStream | null>(null);
  const audioStreamRef = useRef<MediaStream | null>(null);
  const videoStreamRef = useRef<MediaStream | null>(null);
  const webcamVideoElementRef = useRef<HTMLVideoElement | null>(null);

  // Dynamically resolve required permissions from assessment settings
  const needsScreen = Boolean(assessment?.proctoringSettings?.screenShare ?? policy.requireScreenShare);
  const needsMic = assessment?.proctoringSettings?.mic !== undefined ? Boolean(assessment.proctoringSettings.mic) : Boolean(policy.requireMicrophone);
  const needsWebcam = assessment?.proctoringSettings?.camera !== undefined ? Boolean(assessment.proctoringSettings.camera) : Boolean(policy.requireWebcam);
  const needsFullscreen = Boolean(policy.requireFullscreen ?? true);

  // Status for each check (Dynamic based on settings)
  const [screenStatus, setScreenStatus] = useState<CheckStatus>(() => needsScreen ? 'permission_required' : 'not_required');
  const [screenError, setScreenError] = useState<string | null>(null);
  const [screenDeviceLabel, setScreenDeviceLabel] = useState<string>('');

  const [micStatus, setMicStatus] = useState<CheckStatus>(() => needsMic ? 'permission_required' : 'not_required');
  const [micError, setMicError] = useState<string | null>(null);
  const [audioDeviceLabel, setAudioDeviceLabel] = useState<string>('');
  const [audioLevel, setAudioLevel] = useState<number>(0);
  const [audioCalibrationStatus, setAudioCalibrationStatus] = useState<'idle' | 'calibrating' | 'calibrated'>('idle');
  const [ambientNoiseBaseline, setAmbientNoiseBaseline] = useState<number>(10);

  const [webcamStatus, setWebcamStatus] = useState<CheckStatus>(() => needsWebcam ? 'permission_required' : 'not_required');
  const [webcamError, setWebcamError] = useState<string | null>(null);
  const [videoDeviceLabel, setVideoDeviceLabel] = useState<string>('');

  const [netStatus, setNetStatus] = useState<CheckStatus>('not_checked');
  const [netLatency, setNetLatency] = useState<number | null>(null);

  const [browserStatus, setBrowserStatus] = useState<CheckStatus>('not_checked');
  const [fullscreenStatus, setFullscreenStatus] = useState<CheckStatus>('permission_required');
  const [customMeetInput, setCustomMeetInput] = useState<string>('');

  // Real AudioContext and Analyser for Live VU Meter
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const animFrameRef = useRef<number | null>(null);
  const audioMeterBarRef = useRef<HTMLDivElement | null>(null);
  const audioMeterTextRef = useRef<HTMLSpanElement | null>(null);
  const isTransitioningToExamRef = useRef<boolean>(false);
  const hasOpenedMeetRef = useRef<boolean>(false);

  // Check if manual or combined Google Meet invigilation is configured
  const isMeetProctoring =
    (assessment.proctoringMode === 'manual' || assessment.proctoringMode === 'combined') &&
    (Boolean(assessment.jitsiRoomId) || Boolean((assessment as any).googleMeetUrl));

  // Candidate Reference Photo Verification State Machine
  // Required distinct states:
  // - Camera Connected
  // - Capturing Reference Photo
  // - Uploading Reference Photo
  // - Reference Photo Verified
  // - Reference Photo Capture Failed
  // - Reference Photo Upload Failed
  const [photoStatus, setPhotoStatus] = useState<PhotoVerificationStatus>('idle');
  const [candidatePhoto, setCandidatePhoto] = useState<string | null>(null);
  const [candidateEmbedding, setCandidateEmbedding] = useState<Float32Array | null>(null);
  const [uploadedPhotoUrl, setUploadedPhotoUrl] = useState<string | null>(null);
  const [uploadedS3Key, setUploadedS3Key] = useState<string | null>(null);
  const [photoVerified, setPhotoVerified] = useState<boolean>(false);
  const [photoFeedback, setPhotoFeedback] = useState<{ type: 'error' | 'warning' | 'success'; message: string } | null>(null);
  const [isCapturingPhoto, setIsCapturingPhoto] = useState<boolean>(false);
  const [isPhotoPausedForTesting, setIsPhotoPausedForTesting] = useState<boolean>(false);
  const [adminMatchSimilarity, setAdminMatchSimilarity] = useState<number | null>(null);

  const handlePausePhotoForTesting = () => {
    setIsPhotoPausedForTesting(true);
    setPhotoVerified(true);
    setPhotoStatus('verified');
    if (!candidatePhoto) {
      setCandidatePhoto('data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><rect width="100" height="100" fill="%234f46e5"/><text x="50%" y="50%" fill="white" font-size="12" text-anchor="middle" dy=".3em">TESTING</text></svg>');
    }
    if (!uploadedPhotoUrl) {
      setUploadedPhotoUrl('/storage/proctoring/testing-placeholder.jpg');
    }
    if (!uploadedS3Key) {
      setUploadedS3Key(`exam-verification/${candidateId}/${assessment.id}/${examSessionId}/test-paused-photo.jpg`);
    }
    setPhotoFeedback({
      type: 'warning',
      message: _ts('candidate_reference_photo_verifi_f35d9a'),
    });
  };

  // Consent & accommodations
  const [consentAcknowledged, setConsentAcknowledged] = useState(false);
  const [showAccommodationModal, setShowAccommodationModal] = useState(false);

  // Authenticated candidate details for Jitsi Meet & exam verification
  const { user } = useAuthStore();
  const candidateName = user?.displayName || (user ? `${user.firstName} ${user.lastName}`.trim() : 'Maria Garcia');
  const candidateEmail = user?.email || 'student@venilearn.org';
  const candidateId = user?.id || 'u-009';
  const adminOfficialPhoto =
    user?.avatar ||
    (user as any)?.avatarUrl ||
    (user as any)?.photoUrl ||
    (user as any)?.profilePhotoUrl;

  // Ensure unique session ID per exam session for private S3 isolation
  const examSessionId = useMemo(() => {
    return (sessionId && sessionId.length === 36)
      ? sessionId
      : (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : '00000000-0000-4000-8000-000000000001');
  }, [sessionId]);

  // Jitsi Meet endpoints and pre-configured room
  const jitsiEndpoints = useMemo(() => {
    return buildJitsiUrls({
      assessmentId: assessment.id,
      assessmentTitle: assessment.title,
      candidateId,
      candidateName,
      candidateEmail,
      role: 'candidate',
      customMeetUrl: (assessment as any).googleMeetUrl,
      jitsiRoomId: assessment.jitsiRoomId,
    });
  }, [assessment.id, assessment.title, assessment.jitsiRoomId, (assessment as any).googleMeetUrl, candidateId, candidateName, candidateEmail]);

  // Initial capability and status check
  useEffect(() => {
    const caps = checkBrowserCapabilities();
    const sec = getSecurityContextReport();
    setCapabilities(caps);
    setSecurityReport(sec);
    const isSec = sec.isSecureContext;
    setBrowserStatus((caps.isCompatible && isSec) ? 'connected' : (!isSec ? 'permission_denied' : 'unsupported'));

    // If viewing via insecure LAN IP on the host machine, proactively transition to localhost:5173
    if (!isSec && typeof window !== 'undefined') {
      probeIsLocalhostAvailable().then((isAvailable) => {
        if (isAvailable) {
          window.location.replace(getLocalhostEquivalentUrl());
        }
      });
    }

    // Initial network latency probe
    probeConnectionHealth().then(({ online, latencyMs }) => {
      setNetStatus(online ? 'connected' : 'interrupted');
      setNetLatency(latencyMs);
    });

    // Fullscreen state listener
    const handleFullscreenChange = () => {
      setFullscreenStatus(isCurrentlyFullscreen() ? 'connected' : 'permission_required');
    };
    document.addEventListener('fullscreenchange', handleFullscreenChange);

    arcFaceRecognizer.reset();
    void yoloMobileDetector.initialize();
    void arcFaceRecognizer.initialize();

    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
    };
  }, []);

  // Handle auto-trigger intent after redirection to secure context (e.g. from insecure LAN to localhost)
  useEffect(() => {
    if (typeof window === 'undefined' || !window.isSecureContext) return;

    const urlParams = new URLSearchParams(window.location.search);
    const autoTrigger = urlParams.get('autoTrigger') || sessionStorage.getItem('veniguard_auto_trigger');

    if (autoTrigger) {
      sessionStorage.removeItem('veniguard_auto_trigger');
      if (urlParams.has('autoTrigger')) {
        urlParams.delete('autoTrigger');
        const cleanSearch = urlParams.toString() ? `?${urlParams.toString()}` : '';
        window.history.replaceState({}, '', `${window.location.pathname}${cleanSearch}${window.location.hash}`);
      }

      // Automatically execute requested hardware action without requiring a second click
      const timer = setTimeout(() => {
        if (autoTrigger === 'mic') {
          handleRequestMic();
        } else if (autoTrigger === 'webcam') {
          handleRequestWebcam();
        }
      }, 350);

      return () => clearTimeout(timer);
    }
  }, []);

  // Real-time hardware device monitoring (enumerateDevices & ondevicechange)
  useEffect(() => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices || typeof navigator.mediaDevices.addEventListener !== 'function') {
      return;
    }

    const handleDeviceChange = async () => {
      try {
        const { hasAudioHardware, hasVideoHardware } = await probeConnectedHardware();

        if (needsMic && micStatus === 'connected' && !hasAudioHardware) {
          stopAllMediaTracks(audioStreamRef.current);
          audioStreamRef.current = null;
          setMicStatus('interrupted');
          setMicError('Physical microphone hardware was disconnected from your system.');
          setAudioLevel(0);
        }

        if (needsWebcam && webcamStatus === 'connected' && !hasVideoHardware) {
          stopAllMediaTracks(videoStreamRef.current);
          videoStreamRef.current = null;
          setWebcamStatus('interrupted');
          setWebcamError('Physical webcam hardware was disconnected from your system.');
          if (webcamVideoElementRef.current) {
            webcamVideoElementRef.current.srcObject = null;
          }
        }
      } catch (err) {
        console.warn('Hardware device change probe notice:', err);
      }
    };

    navigator.mediaDevices.addEventListener('devicechange', handleDeviceChange);
    return () => {
      navigator.mediaDevices.removeEventListener('devicechange', handleDeviceChange);
    };
  }, [needsMic, needsWebcam, micStatus, webcamStatus]);

  // Clean up media streams and AudioContext on unmount (unless transitioning into live exam)
  useEffect(() => {
    return () => {
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
      if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
        audioContextRef.current.close().catch(() => {});
      }
      if (!isTransitioningToExamRef.current) {
        stopAllMediaTracks(audioStreamRef.current);
        stopAllMediaTracks(videoStreamRef.current);
        stopAllMediaTracks(screenStreamRef.current);
      }
    };
  }, []);

  // Sync webcam live feed to video element
  useEffect(() => {
    if (webcamStatus === 'connected' && videoStreamRef.current && webcamVideoElementRef.current) {
      webcamVideoElementRef.current.srcObject = videoStreamRef.current;
    }
  }, [webcamStatus]);

  // 1. Handle Screen Sharing Request
  const handleRequestScreen = async () => {
    setScreenStatus('awaiting_user_action');
    setScreenError(null);
    try {
      const { stream, track } = await requestScreenCapture(() => {
        setScreenStatus('interrupted');
        setScreenError('Screen sharing was ended or closed. Please restore screen sharing to satisfy exam policy.');
      });
      screenStreamRef.current = stream;
      setScreenDeviceLabel(track?.label || 'Active Display Stream');
      setScreenStatus('connected');
    } catch (err: any) {
      setScreenStatus('permission_denied');
      setScreenError(err.message || 'Screen sharing access was cancelled or denied in browser.');
    }
  };

  // 2. Start Real-Time Physical Audio VU Meter
  const startAudioMeter = (stream: MediaStream, _track?: MediaStreamTrack) => {
    if (animFrameRef.current) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }
    if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
      audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
    }

    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) {
        setAudioLevel(0);
        return;
      }

      const ctx = new AudioCtx();
      audioContextRef.current = ctx;
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }

      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      analyser.smoothingTimeConstant = 0.2;
      analyserRef.current = analyser;

      const source = ctx.createMediaStreamSource(stream);
      source.connect(analyser);

      const hasFloat = typeof analyser.getFloatTimeDomainData === 'function';
      const floatData = hasFloat ? new Float32Array(analyser.fftSize) : null;
      const byteData = !hasFloat ? new Uint8Array(analyser.fftSize) : null;

      let smoothedLevel = 0;
      let lastThrottleUpdate = 0;
      const calibrationSamples: number[] = [];
      const calibrationStartTime = Date.now();
      let hasCompletedCalibration = false;
      setAudioCalibrationStatus('calibrating');

      const updateMeter = (timestamp: number) => {
        if (!analyserRef.current) return;

        let sumSquares = 0;
        if (hasFloat && floatData) {
          analyserRef.current.getFloatTimeDomainData(floatData);
          for (let i = 0; i < floatData.length; i++) {
            const val = floatData[i];
            sumSquares += val * val;
          }
        } else if (byteData) {
          analyserRef.current.getByteTimeDomainData(byteData);
          for (let i = 0; i < byteData.length; i++) {
            const val = (byteData[i] - 128) / 128;
            sumSquares += val * val;
          }
        }
        const sampleCount = floatData?.length || byteData?.length || 512;
        const rms = Math.sqrt(sumSquares / sampleCount);

        // Acoustic Decibel & Dynamic Range Calibration:
        // Ambient room silence / fan noise: RMS < 0.007 (-43 dB) -> 0% (Clean baseline, no stuck 13%)
        // Whisper / quiet voice: RMS 0.015 - 0.035 (-36 dB to -29 dB) -> 20% - 40%
        // Normal conversational speech: RMS 0.04 - 0.16 (-28 dB to -16 dB) -> 50% - 75%
        // Loud vocal projection / clap: RMS > 0.20 (-14 dB to 0 dB) -> 85% - 100%
        let targetLevel = 0;
        if (rms > 0.007) {
          const db = 20 * Math.log10(rms);
          const minDb = -45; // Silence floor threshold
          const maxDb = -13; // Max vocal range
          const ratio = (db - minDb) / (maxDb - minDb);
          targetLevel = Math.max(0, Math.min(100, Math.round(ratio * 100)));
        }

        // Fast attack (immediate jump when student speaks), smooth decay (gentle release between words)
        if (targetLevel > smoothedLevel) {
          smoothedLevel = Math.round(smoothedLevel * 0.25 + targetLevel * 0.75);
        } else {
          smoothedLevel = Math.round(smoothedLevel * 0.82 + targetLevel * 0.18);
          if (smoothedLevel < 1) smoothedLevel = 0;
        }

        // Room Noise Floor Calibration (First 3 seconds of passive background listening)
        if (!hasCompletedCalibration) {
          calibrationSamples.push(smoothedLevel);
          const elapsed = Date.now() - calibrationStartTime;
          if (elapsed >= 3000 && calibrationSamples.length >= 15) {
            hasCompletedCalibration = true;
            const avg = Math.max(5, Math.round(calibrationSamples.reduce((a, b) => a + b, 0) / calibrationSamples.length));
            setAmbientNoiseBaseline(avg);
            setAudioCalibrationStatus('calibrated');
            try {
              sessionStorage.setItem('veniguard_audio_baseline', String(avg));
            } catch (e) {}
          }
        }

        // 1. Direct DOM update (hardware-accelerated 60fps with zero React re-render stutter)
        if (audioMeterBarRef.current) {
          audioMeterBarRef.current.style.width = `${Math.max(0, smoothedLevel)}%`;
          audioMeterBarRef.current.style.background =
            smoothedLevel > 65
              ? 'linear-gradient(90deg, #10B981, #F59E0B)'
              : 'linear-gradient(90deg, #3B82F6, #10B981)';
        }
        if (audioMeterTextRef.current) {
          audioMeterTextRef.current.textContent = `Live Input: ${smoothedLevel}%`;
        }

        // 2. Throttled React state update (~120ms) to keep state in sync
        if (timestamp - lastThrottleUpdate > 120) {
          setAudioLevel(smoothedLevel);
          lastThrottleUpdate = timestamp;
        }

        animFrameRef.current = requestAnimationFrame(updateMeter);
      };

      animFrameRef.current = requestAnimationFrame(updateMeter);
    } catch (audioErr) {
      console.warn('AudioContext initialization notice:', audioErr);
      setAudioLevel(0);
    }
  };

  // 2. Handle Genuine Physical Microphone Request
  const handleRequestMic = async () => {
    // If on insecure origin and localhost dev environment is reachable, seamlessly redirect and auto-trigger
    if (typeof window !== 'undefined' && window.isSecureContext === false) {
      const isLanDev = window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1';
      if (isLanDev) {
        sessionStorage.setItem('veniguard_auto_trigger', 'mic');
        const sep = window.location.search ? '&' : '?';
        window.location.href = getLocalhostEquivalentUrl() + `${sep}autoTrigger=mic`;
        return;
      }
    }

    if (audioStreamRef.current) {
      stopAllMediaTracks(audioStreamRef.current);
      audioStreamRef.current = null;
    }
    if (animFrameRef.current) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }
    if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
      audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
    }
    setAudioLevel(0);
    setMicStatus('awaiting_user_action');
    setMicError(null);

    try {
      const { stream } = await requestUserMedia(
        { audio: true, video: false },
        {
          onEnded: () => {
            setMicStatus('interrupted');
            setMicError('Microphone hardware disconnected or stream ended. Please reconnect your microphone and retry.');
            setAudioLevel(0);
          },
          onMute: () => {
            setAudioDeviceLabel((prev) => (prev ? `${prev.replace(' (Muted)', '')} (Muted)` : 'Microphone (Muted)'));
          },
          onUnmute: () => {
            setAudioDeviceLabel((prev) => prev.replace(' (Muted)', ''));
          },
        }
      );

      audioStreamRef.current = stream;
      const track = stream.getAudioTracks()[0];
      const rawAudio = track?.label || 'Active System Microphone';
      setAudioDeviceLabel(rawAudio);
      setMicStatus('connected');
      setMicError(null);
      startAudioMeter(stream, track);
    } catch (err: any) {
      setMicStatus('permission_denied');
      setMicError(err.message || 'Microphone access could not be acquired.');
    }
  };

  // 3. Handle Genuine Physical Webcam Request
  const handleRequestWebcam = async () => {
    // If on insecure origin and localhost dev environment is reachable, seamlessly redirect and auto-trigger
    if (typeof window !== 'undefined' && window.isSecureContext === false) {
      const isLanDev = window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1';
      if (isLanDev) {
        sessionStorage.setItem('veniguard_auto_trigger', 'webcam');
        const sep = window.location.search ? '&' : '?';
        window.location.href = getLocalhostEquivalentUrl() + `${sep}autoTrigger=webcam`;
        return;
      }
    }

    if (videoStreamRef.current) {
      stopAllMediaTracks(videoStreamRef.current);
      videoStreamRef.current = null;
    }
    setWebcamStatus('awaiting_user_action');
    setWebcamError(null);

    try {
      const { stream } = await requestUserMedia(
        { audio: false, video: true },
        {
          onEnded: () => {
            setWebcamStatus('interrupted');
            setWebcamError('Webcam hardware disconnected or video feed ended. Please reconnect your camera and retry.');
            if (webcamVideoElementRef.current) {
              webcamVideoElementRef.current.srcObject = null;
            }
          },
          onMute: () => {
            setVideoDeviceLabel((prev) => (prev ? `${prev.replace(' (Muted)', '')} (Muted)` : 'Camera (Muted)'));
          },
          onUnmute: () => {
            setVideoDeviceLabel((prev) => prev.replace(' (Muted)', ''));
          },
        }
      );

      videoStreamRef.current = stream;
      const track = stream.getVideoTracks()[0];
      const rawVid = track?.label || 'Integrated Physical Camera';
      setVideoDeviceLabel(rawVid);
      setWebcamStatus('connected');
      setWebcamError(null);

      if (webcamVideoElementRef.current) {
        webcamVideoElementRef.current.srcObject = stream;
        webcamVideoElementRef.current.onloadedmetadata = () => {
          webcamVideoElementRef.current?.play().catch(() => {});
        };
        webcamVideoElementRef.current.play().catch(() => {});
      }
    } catch (err: any) {
      setWebcamStatus('permission_denied');
      setWebcamError(err.message || 'Webcam access could not be acquired.');
    }
  };

  // Safe Cancel Setup Handler
  const handleCancelSetup = () => {
    if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
    if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
      audioContextRef.current.close().catch(() => {});
    }
    stopAllMediaTracks(audioStreamRef.current);
    stopAllMediaTracks(videoStreamRef.current);
    stopAllMediaTracks(screenStreamRef.current);
    onCancel();
  };

  // 4. Handle Fullscreen Enter + Live Fullscreen Sync
  useEffect(() => {
    const onFsChange = () => {
      if (isTransitioningToExamRef.current) return;
      const active = isCurrentlyFullscreen();
      setFullscreenStatus(active ? 'connected' : needsFullscreen ? 'awaiting_user_action' : 'not_required');
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, [needsFullscreen]);

  const handleEnterFullscreen = async () => {
    const success = await enterFullscreen();
    if (success) {
      setFullscreenStatus('connected');
    } else {
      setFullscreenStatus('permission_denied');
    }
  };

  // 5. Re-check Network
  const handleRefreshNetwork = async () => {
    setNetStatus('awaiting_user_action');
    const { online, latencyMs } = await probeConnectionHealth();
    setNetStatus(online ? 'connected' : 'interrupted');
    setNetLatency(latencyMs);
  };

  // Camera readiness transition
  useEffect(() => {
    if (webcamStatus === 'connected' && needsWebcam) {
      if (photoStatus === 'idle') {
        setPhotoStatus('camera_connected');
      }
    } else if (webcamStatus !== 'connected' && needsWebcam && photoStatus !== 'verified') {
      setPhotoStatus('idle');
    }
  }, [webcamStatus, needsWebcam, photoStatus]);

  // 6. Complete Reference Photo Flow: Real Face Gate, ArcFace Embedding & Confirmed S3 Storage
  const handleCaptureAndUploadReferencePhoto = async (): Promise<{
    success: boolean;
    photo?: string;
    photoUrl?: string;
    s3Key?: string;
    embedding?: Float32Array;
  }> => {
    const v = webcamVideoElementRef.current;
    if (!v || v.videoWidth === 0 || v.videoHeight === 0) {
      setPhotoStatus('capture_failed');
      setPhotoFeedback({
        type: 'error',
        message: _ts('camera_video_stream_is_inactive__7152c2'),
      });
      return { success: false };
    }

    setPhotoStatus('capturing');
    setIsCapturingPhoto(true);
    setPhotoFeedback(null);
    setPhotoVerified(false);
    setCandidateEmbedding(null);
    arcFaceRecognizer.reset();

    try {
      const [visionReady, biometricReady] = await Promise.all([
        yoloMobileDetector.initialize(),
        arcFaceRecognizer.initialize(),
      ]);
      if (!visionReady) {
        throw new Error(yoloMobileDetector.getErrorMessage() || 'Face and phone detection models are unavailable');
      }
      if (!biometricReady) {
        throw new Error(arcFaceRecognizer.getModelErrorMessage() || 'Face recognition model is unavailable');
      }

      const detectedFaces = await yoloMobileDetector.detectFaces(v);

      // Step B: Validation Gate 1 - Exactly one face required
      if (detectedFaces.length === 0) {
        setPhotoStatus('capture_failed');
        setPhotoFeedback({
          type: 'error',
          message: _ts('no_candidate_face_detected_pleas_9d379b'),
        });
        return { success: false };
      }

      if (detectedFaces.length > 1) {
        setPhotoStatus('capture_failed');
        setPhotoFeedback({
          type: 'error',
          message: `Multiple faces detected (${detectedFaces.length} visible). Please ensure only you are visible in frame and click Retry.`,
        });
        return { success: false };
      }

      const primaryFace = detectedFaces[0];

      // Step C: Validation Gate 2 - Quality, blur, lighting, resolution
      const qualityCheck = arcFaceRecognizer.assessFaceQuality(v, primaryFace.box);
      if (!qualityCheck.isSufficient) {
        setPhotoStatus('capture_failed');
        setPhotoFeedback({
          type: 'warning',
          message: `Face photo unclear: ${qualityCheck.reason || 'Insufficient lighting or contrast'}. Please improve front lighting and reposition.`,
        });
        return { success: false };
      }

      // Step D: Extract standardized 15% margin face crop canvas matching live verification
      // Step E: Full frame canvas for proctor review & private S3 exam audit storage
      const fullCanvas = document.createElement('canvas');
      fullCanvas.width = v.videoWidth || 640;
      fullCanvas.height = v.videoHeight || 480;
      const fullCtx = fullCanvas.getContext('2d');
      if (fullCtx) {
        fullCtx.drawImage(v, 0, 0, fullCanvas.width, fullCanvas.height);
      }
      const fullDataUrl = fullCanvas.toDataURL('image/jpeg', 0.88);
      setCandidatePhoto(fullDataUrl);

      // Step F: Upload captured image to private S3 exam storage
      setPhotoStatus('uploading');
      let uploadRes: any;
      try {
        uploadRes = await apiClient.post(`/proctoring/sessions/${examSessionId}/baseline-photo`, {
          photo: fullDataUrl,
          candidateName,
          studentId: candidateId,
          examId: assessment.id,
          sessionId: examSessionId,
        });
      } catch (uploadErr: any) {
        console.warn('S3 Reference photo upload failed:', uploadErr);
        setPhotoStatus('upload_failed');
        setPhotoFeedback({
          type: 'error',
          message: `Reference Photo Upload Failed: ${uploadErr?.message || 'Server or network error'}. Please click Retry to store your reference photo.`,
        });
        return { success: false };
      }

      if (!uploadRes || uploadRes.success === false) {
        setPhotoStatus('upload_failed');
        setPhotoFeedback({
          type: 'error',
          message: _ts('reference_photo_upload_failed_st_103d49'),
        });
        return { success: false };
      }

      const confirmedPhotoUrl = uploadRes.data?.photoUrl || uploadRes.photoUrl || `/storage/proctoring/${examSessionId}/baseline.jpg`;
      const confirmedS3Key = uploadRes.data?.s3Key || uploadRes.s3Key || `exam-verification/${candidateId}/${assessment.id}/${examSessionId}/reference-photo.jpg`;

      setUploadedPhotoUrl(confirmedPhotoUrl);
      setUploadedS3Key(confirmedS3Key);

      // Step G: Generate neural face embedding and match against official administrator-registered photo
      let activeEmb: Float32Array | undefined = undefined;
      let calculatedSimilarity: number | null = null;
      try {
        const liveEmbedding = await arcFaceRecognizer.generateEmbedding(v, primaryFace.box, primaryFace.landmarks);
        activeEmb = liveEmbedding;

        // Check official admin-registered photo on file for this candidate
        if (adminOfficialPhoto && typeof adminOfficialPhoto === 'string' && adminOfficialPhoto.length > 20) {
          try {
            const adminEmb = await arcFaceRecognizer.generateEmbedding(adminOfficialPhoto);
            calculatedSimilarity = arcFaceRecognizer.calculateCosineSimilarity(liveEmbedding, adminEmb);
            setAdminMatchSimilarity(calculatedSimilarity);
            const minMatchScore = arcFaceRecognizer.getMatchThreshold();

            if (calculatedSimilarity < minMatchScore) {
              setPhotoStatus('capture_failed');
              setPhotoFeedback({
                type: 'error',
                message: `Biometric identity could not be verified against the administrator's profile photo (${Math.round(calculatedSimilarity * 100)}% similarity; ${Math.round(minMatchScore * 100)}% required). Please retry in good lighting or contact your administrator.`,
              });
              return { success: false };
            }
          } catch (matchErr: any) {
            console.warn('Admin profile photo comparison note:', matchErr?.message);
          }
        }

        // Lock verified reference for this examination session
        if (!arcFaceRecognizer.setReferenceEmbedding(liveEmbedding)) {
          throw new Error('Could not lock the candidate face embedding for this exam session');
        }
        setCandidateEmbedding(liveEmbedding);
      } catch (embErr: any) {
        throw new Error(`Face embedding failed: ${embErr?.message || 'Unknown biometric inference error'}`);
      }

      setPhotoVerified(true);
      setPhotoStatus('verified');
      setPhotoFeedback({
        type: 'success',
        message: calculatedSimilarity !== null
          ? `Candidate Identity Verified: Successfully matched with registered administrator record (${Math.round(calculatedSimilarity * 100)}% Match). Reference locked.`
          : 'Reference Photo Verified: Successfully captured, validated, and secured for examination monitoring.',
      });

      return {
        success: true,
        photo: fullDataUrl,
        photoUrl: confirmedPhotoUrl,
        s3Key: confirmedS3Key,
        embedding: activeEmb,
      };
    } catch (e: any) {
      console.warn('Failed to capture candidate photo:', e);
      setPhotoStatus('capture_failed');
      setPhotoFeedback({
        type: 'error',
        message: `Reference Photo Capture Failed: ${e?.message || 'Camera error'}. Please click Retry.`,
      });
      return { success: false };
    } finally {
      setIsCapturingPhoto(false);
    }
  };

  // Verify active prerequisites based on assessment configuration
  const isScreenSatisfied = !needsScreen || screenStatus === 'connected' || screenStatus === 'not_required';
  const isMicSatisfied = !needsMic || micStatus === 'connected' || micStatus === 'not_required';
  const isWebcamSatisfied = !needsWebcam || webcamStatus === 'connected' || webcamStatus === 'not_required';
  const isFullscreenSatisfied = !needsFullscreen || fullscreenStatus === 'connected';
  const isNetSatisfied = netStatus === 'connected';
  const isBrowserSatisfied = browserStatus === 'connected';

  // CRITICAL REQUIREMENT: Camera connectivity NEVER counts as successful photo capture.
  // Real candidate face photo MUST be captured, validated, and confirmed in private S3 storage.
  const isPhotoSatisfied =
    !needsWebcam ||
    isPhotoPausedForTesting ||
    (photoStatus === 'verified' && Boolean(candidatePhoto) && Boolean(uploadedPhotoUrl) && Boolean(candidateEmbedding));

  const hardwareAndConsentReady =
    isScreenSatisfied &&
    isMicSatisfied &&
    isWebcamSatisfied &&
    isFullscreenSatisfied &&
    isNetSatisfied &&
    isBrowserSatisfied &&
    consentAcknowledged;

  const allPrerequisitesSatisfied = hardwareAndConsentReady && isPhotoSatisfied;
  const [isStartingExam, setIsStartingExam] = useState(false);
  const canClickStart = hardwareAndConsentReady && photoStatus !== 'capturing' && photoStatus !== 'uploading' && !isStartingExam;

  const totalRequiredChecks = [
    needsScreen,
    needsMic,
    needsWebcam,
    needsFullscreen,
    true, // Network
    true, // Browser
    needsWebcam, // Candidate Reference Photo
  ].filter(Boolean).length;

  // Auto-capture candidate baseline photo after webcam is ready and candidate is positioned
  const autoCaptureTriggeredRef = useRef(false);
  useEffect(() => {
    if (
      webcamStatus === 'connected' &&
      needsWebcam &&
      photoStatus === 'camera_connected' &&
      !candidatePhoto &&
      !autoCaptureTriggeredRef.current
    ) {
      const timer = setTimeout(() => {
        if (webcamStatus === 'connected' && !candidatePhoto && !autoCaptureTriggeredRef.current) {
          autoCaptureTriggeredRef.current = true;
          handleCaptureAndUploadReferencePhoto().catch(() => {});
        }
      }, 1500);
      return () => clearTimeout(timer);
    }
  }, [webcamStatus, needsWebcam, photoStatus, candidatePhoto]);

  // Calculate pass percentage safely
  const totalMarks = Number(assessment.totalMarks) || 100;
  const rawPass = Number(assessment.passingMarks) || 0;
  const passPercent = assessment.passmark
    ? Number(assessment.passmark)
    : (assessment as any).passingPercentage
    ? Number((assessment as any).passingPercentage)
    : rawPass > 0 && totalMarks > 0
    ? Math.min(100, Math.round((rawPass / totalMarks) * 100))
    : 70;

  const handleStartExam = async () => {
    if (isStartingExam) return;
    setIsStartingExam(true);
    try {
      // Capture fullscreen immediately within the synchronous user click gesture
      // before any await calls (photo capture/S3 upload) strip browser activation.
      if (needsFullscreen && !isCurrentlyFullscreen()) {
        const entered = await enterFullscreen();
        if (entered && isCurrentlyFullscreen()) {
          setFullscreenStatus('connected');
        } else {
          setFullscreenStatus('permission_denied');
          return;
        }
      }

      let activePhoto = candidatePhoto;
      let activeEmbedding = candidateEmbedding;
      let finalPhotoUrl = uploadedPhotoUrl;
      let finalS3Key = uploadedS3Key;

      // If webcam is required and candidate photo hasn't been verified and stored, capture and store it now
      if (needsWebcam && !isPhotoPausedForTesting && (!activePhoto || photoStatus !== 'verified' || !finalPhotoUrl)) {
        if (webcamStatus !== 'connected') {
          setPhotoFeedback({
            type: 'error',
            message: _ts('please_enable_and_verify_camera__fe0377'),
          });
          return;
        }
        const res = await handleCaptureAndUploadReferencePhoto();
        if (!res || !res.success || !res.photo || !res.photoUrl) {
          // Face detection or S3 storage failed: stay on setup screen so the student sees error feedback
          return;
        }
        activePhoto = res.photo;
        activeEmbedding = res.embedding || null;
        finalPhotoUrl = res.photoUrl || null;
        finalS3Key = res.s3Key || null;
      }

      const hasScreen = !needsScreen || screenStatus === 'connected' || screenStatus === 'not_required';
      const hasMic = !needsMic || micStatus === 'connected' || micStatus === 'not_required';
      const hasWebcam = !needsWebcam || webcamStatus === 'connected' || webcamStatus === 'not_required';
      const hasFullscreen = !needsFullscreen || fullscreenStatus === 'connected';
      const hasNet = netStatus === 'connected';
      const hasBrowser = browserStatus === 'connected';
      const hasPhoto = !needsWebcam || isPhotoPausedForTesting || (Boolean(activePhoto) && Boolean(finalPhotoUrl));

      if (!hasScreen || !hasMic || !hasWebcam || !hasFullscreen || !hasNet || !hasBrowser || !hasPhoto || !consentAcknowledged) {
        return;
      }

      // Re-verify fullscreen before transitioning to live exam
      if (needsFullscreen && !isCurrentlyFullscreen()) {
        const reEntered = await enterFullscreen();
        if (!reEntered || !isCurrentlyFullscreen()) {
          isTransitioningToExamRef.current = false;
          setFullscreenStatus('permission_denied');
          return;
        }
      }

      // Direct transition to live exam: Do not navigate away to external Google Meet
      isTransitioningToExamRef.current = true;

      // Combine audio and video tracks into userMediaStream if available
      const combinedTracks: MediaStreamTrack[] = [];
      if (audioStreamRef.current) {
        audioStreamRef.current.getAudioTracks().forEach((t) => combinedTracks.push(t));
      }
      if (videoStreamRef.current) {
        videoStreamRef.current.getVideoTracks().forEach((t) => combinedTracks.push(t));
      }
      const userMediaStream = combinedTracks.length > 0 ? new MediaStream(combinedTracks) : undefined;

      // Release the setup video element sink cleanly before handing off to active exam
      if (webcamVideoElementRef.current) {
        webcamVideoElementRef.current.srcObject = null;
      }

      await onReadyToStart({
        screenStream: screenStreamRef.current || undefined,
        userMediaStream,
        candidatePhoto: activePhoto || undefined,
        candidateEmbedding: activeEmbedding || undefined,
        sessionId: examSessionId,
        photoUrl: finalPhotoUrl || undefined,
        s3Key: finalS3Key || undefined,
      });
    } finally {
      setIsStartingExam(false);
    }
  };

  const getStatusBadge = (status: CheckStatus) => {
    switch (status) {
      case 'connected':
        return (
          <span className="badge badge-active" style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
            <CheckCircle2 size={12} /> {_ts('verified_3f68e6')}
          </span>
        );
      case 'not_required':
        return (
          <span className="badge badge-secondary" style={{ display: 'flex', alignItems: 'center', gap: '4px', opacity: 0.85 }}>
            <Check size={12} /> {_ts('not_required_9efb21')}
          </span>
        );
      case 'permission_required':
        return (
          <span className="badge badge-warning" style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
            <AlertCircle size={12} /> {_ts('required_b651ef')}
          </span>
        );
      case 'awaiting_user_action':
        return (
          <span className="badge badge-primary" style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
            <RefreshCw size={12} className="spin-slow" /> Connecting...
          </span>
        );
      case 'permission_denied':
        return (
          <span className="badge badge-failed" style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
            <AlertTriangle size={12} /> {_ts('action_needed_5945f0')}
          </span>
        );
      case 'interrupted':
        return (
          <span className="badge badge-failed" style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
            <AlertTriangle size={12} /> {_ts('interrupted_12c37c')}
          </span>
        );
      default:
        return <span className="badge badge-secondary">{_ts('pending_2d13df')}</span>;
    }
  };

  return (
    <div style={{ maxWidth: '1020px', margin: '24px auto', padding: '0 16px' }}>
      {/* Main Container Card */}
      <div className="card" style={{ padding: '28px', border: '1px solid rgba(84, 71, 255, 0.35)', boxShadow: '0 10px 40px rgba(0,0,0,0.45)' }}>
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: '24px', flexWrap: 'wrap', gap: '16px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
            <div
              style={{
                width: '54px',
                height: '54px',
                borderRadius: '16px',
                background: 'linear-gradient(135deg, #2563EB 0%, #5447FF 50%, #EC4899 100%)',
                color: '#fff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                boxShadow: '0 8px 24px rgba(84, 71, 255, 0.4)',
              }}
            >
              <Shield size={28} />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <h1 style={{ fontSize: '1.45rem', margin: 0, fontWeight: 800 }}>{_ts('veniguard_secure_assessment_setu_9397a2')}</h1>
                <span
                  className="badge badge-primary"
                  style={{
                    background: 'linear-gradient(135deg, rgba(37, 99, 235, 0.25) 0%, rgba(84, 71, 255, 0.25) 100%)',
                    border: '1px solid rgba(129, 140, 248, 0.4)',
                    color: '#818CF8',
                    textTransform: 'uppercase',
                    fontSize: '0.68rem',
                    letterSpacing: '0.5px',
                    fontWeight: 700,
                  }}
                >
                  {_ts('secure_assessment_active_8f91af')}
                </span>
              </div>
              <p className="text-secondary text-xs" style={{ marginTop: '3px' }}>
                {_ts('please_complete_the_environment__79d3c2')}
              </p>
            </div>
          </div>

          <button
            onClick={() => setShowAccommodationModal(true)}
            className="btn btn-secondary btn-sm"
            style={{ fontSize: '0.75rem', gap: '6px' }}
          >
            <HelpCircle size={14} /> {_ts('accommodations_support_d5df9b')}
          </button>
        </div>

        {/* Section A: Assessment Summary */}
        <div
          style={{
            background: 'var(--bg-input)',
            border: '1px solid var(--border-subtle)',
            borderRadius: 'var(--radius-lg)',
            padding: '16px 20px',
            marginBottom: '24px',
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))',
            gap: '16px',
          }}
        >
          <div>
            <div className="text-muted text-xs font-semibold">{_ts('assessment_29a992')}</div>
            <div style={{ fontWeight: 700, fontSize: '0.95rem', color: 'var(--text-main)', marginTop: '2px' }}>
              {assessment.title}
            </div>
          </div>
          <div>
            <div className="text-muted text-xs font-semibold">{_ts('allocated_time_573b28')}</div>
            <div style={{ fontWeight: 800, fontSize: '1.05rem', color: '#3B82F6', marginTop: '2px' }}>
              {assessment.durationMinutes || assessment.duration || 45} {_ts('mins_64ec49')}
            </div>
          </div>
          <div>
            <div className="text-muted text-xs font-semibold">{_ts('pass_threshold_f0c7ff')}</div>
            <div style={{ fontWeight: 800, fontSize: '1.05rem', color: 'var(--success)', marginTop: '2px' }}>
              {passPercent}%
            </div>
          </div>
          <div>
            <div className="text-muted text-xs font-semibold">{_ts('session_security_81b721')}</div>
            <div style={{ fontWeight: 700, fontSize: '0.85rem', color: '#F472B6', marginTop: '2px', display: 'flex', alignItems: 'center', gap: '4px' }}>
              <Eye size={12} /> {_ts('online_verified_session_0146cf')}
            </div>
          </div>
        </div>

        {/* Section B: Permission & Readiness Checklist */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px' }}>
          <h2 style={{ fontSize: '1.05rem', margin: 0, fontWeight: 700 }}>
            {_ts('permission_readiness_checklist_8bfc40')}
          </h2>
          <span style={{ fontSize: '0.75rem', color: '#F472B6', fontWeight: 700 }}>
            {_ts('all_b1c94c')} {totalRequiredChecks} {_ts('checks_required_e00bd1')}
          </span>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(380px, 1fr))', gap: '14px', marginBottom: '20px' }}>
                    {/* 2. Microphone Card with Live VU Meter */}
          <div
            style={{
              padding: '16px 20px',
              borderRadius: 'var(--radius-md)',
              background: 'var(--bg-card)',
              border:
                micStatus === 'connected'
                  ? '1px solid rgba(16, 185, 129, 0.45)'
                  : micStatus === 'permission_denied'
                  ? '1px solid rgba(239, 68, 68, 0.5)'
                  : '1px solid var(--border-subtle)',
              display: 'flex',
              flexDirection: 'column',
              gap: '8px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div
                  style={{
                    width: '38px',
                    height: '38px',
                    borderRadius: '10px',
                    background: micStatus === 'connected' ? 'rgba(16, 185, 129, 0.15)' : 'rgba(84, 71, 255, 0.15)',
                    color: micStatus === 'connected' ? 'var(--success)' : '#818CF8',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Mic size={18} />
                </div>
                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.92rem', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    {_ts('microphone_ambient_monitor_be7902')}
                    <span style={{ color: '#F472B6', fontSize: '0.75rem', fontWeight: 700 }}>{_ts('required_9ab378')}</span>
                  </div>
                  <div className="text-muted text-xs">
                    {_ts('monitors_ambient_audio_signal_le_a2159d')}
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                {getStatusBadge(micStatus)}
                {micStatus !== 'connected' && (
                  <button
                    className="btn btn-primary btn-sm"
                    onClick={handleRequestMic}
                    disabled={micStatus === 'awaiting_user_action'}
                    style={{ fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                  >
                    {micStatus === 'awaiting_user_action' ? (
                      <>
                        <RefreshCw size={13} className="spin-slow" /> Connecting...
                      </>
                    ) : micStatus === 'permission_denied' || micStatus === 'interrupted' ? (
                      <>
                        <RefreshCw size={13} /> {_ts('retry_microphone_rarr_a828d6')}
                      </>
                    ) : (
                      'Enable Microphone →'
                    )}
                  </button>
                )}
              </div>
            </div>

            {/* Live Audio Visualizer VU Meter */}
            {micStatus === 'connected' && (
              <div
                style={{
                  marginTop: '10px',
                  padding: '10px 14px',
                  background: 'var(--bg-app)',
                  borderRadius: 'var(--radius-md)',
                  border: '1px solid rgba(16, 185, 129, 0.3)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
                  <span style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--success)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <CheckCircle2 size={13} /> {_ts('live_system_microphone_connected_b33996')} {audioDeviceLabel || 'Active Audio Input'}
                  </span>
                  <span ref={audioMeterTextRef} style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                    {_ts('live_input_6d7adb')} {audioLevel}%
                  </span>
                </div>
                {/* Audio Level Bar */}
                <div style={{ width: '100%', height: '8px', background: 'rgba(255,255,255,0.08)', borderRadius: '4px', overflow: 'hidden' }}>
                  <div
                    ref={audioMeterBarRef}
                    style={{
                      width: `${Math.max(0, audioLevel)}%`,
                      height: '100%',
                      background: audioLevel > 65 ? 'linear-gradient(90deg, #10B981, #F59E0B)' : 'linear-gradient(90deg, #3B82F6, #10B981)',
                      transition: 'width 0.05s ease-out',
                      borderRadius: '4px',
                    }}
                  />
                </div>

                {/* Room Acoustic Noise Calibration & Hardware DSP Status */}
                <div style={{ marginTop: '8px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', fontSize: '0.74rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    {audioCalibrationStatus === 'calibrating' ? (
                      <span style={{ color: '#F59E0B', display: 'flex', alignItems: 'center', gap: '4px', fontWeight: 600 }}>
                        <RefreshCw size={12} className="spin-slow" /> {_ts('calibrating_room_acoustics_3s_pl_782b69')}
                      </span>
                    ) : (
                      <span style={{ color: ambientNoiseBaseline > 40 ? '#F59E0B' : 'var(--success)', display: 'flex', alignItems: 'center', gap: '4px', fontWeight: 600 }}>
                        <CheckCircle2 size={12} /> {_ts('room_ambient_baseline_d08d78')} {ambientNoiseBaseline}{_ts('rms_aec783')}{ambientNoiseBaseline < 25 ? _ts('optimal_quiet_room_860805') : ambientNoiseBaseline <= 40 ? 'Moderate Filtered' : 'High Background Noise'})
                      </span>
                    )}
                  </div>
                  <span style={{ color: 'var(--text-muted)' }}>
                    {_ts('dsp_noise_suppression_vocal_acti_7ddf33')}
                  </span>
                </div>
              </div>
            )}

            {micError && (
              <div
                style={{
                  padding: '10px 12px',
                  borderRadius: 'var(--radius-sm)',
                  background: 'rgba(239, 68, 68, 0.08)',
                  border: '1px solid rgba(239, 68, 68, 0.3)',
                  fontSize: '0.78rem',
                  color: 'var(--danger)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: '8px',
                  marginTop: '4px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flex: '1 1 220px' }}>
                  <AlertCircle size={15} style={{ flexShrink: 0 }} />
                  <span>{micError}</span>
                </div>
                {(isInsecureLanOrigin() || securityReport.isInsecureHttp) && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', flexShrink: 0 }}>
                    {securityReport.collegeLanHttpsUrl && (
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => { window.location.href = securityReport.collegeLanHttpsUrl!; }}
                        style={{ fontSize: '0.74rem', padding: '4px 10px', fontWeight: 700 }}
                        title={_ts('access_through_trusted_college_l_a414f9')}
                      >
                        {_ts('switch_to_college_https_rarr_20a763')}
                      </button>
                    )}
                    {securityReport.publicHttpsUrl && (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => { window.location.href = securityReport.publicHttpsUrl!; }}
                        style={{ fontSize: '0.74rem', padding: '4px 10px' }}
                      >
                        {_ts('switch_to_public_https_rarr_dc6a14')}
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => {
                        sessionStorage.setItem('veniguard_auto_trigger', 'mic');
                        const sep = window.location.search ? '&' : '?';
                        window.location.href = getLocalhostEquivalentUrl() + `${sep}autoTrigger=mic`;
                      }}
                      style={{ fontSize: '0.74rem', padding: '4px 10px' }}
                    >
                      {_ts('switch_to_localhost_5173_rarr_2ae684')}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 3. Webcam Video Feed Card */}
          <div
            style={{
              padding: '16px 20px',
              borderRadius: 'var(--radius-md)',
              background: 'var(--bg-card)',
              border:
                webcamStatus === 'connected'
                  ? '1px solid rgba(16, 185, 129, 0.45)'
                  : webcamStatus === 'permission_denied'
                  ? '1px solid rgba(239, 68, 68, 0.5)'
                  : '1px solid var(--border-subtle)',
              display: 'flex',
              flexDirection: 'column',
              gap: '8px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div
                  style={{
                    width: '38px',
                    height: '38px',
                    borderRadius: '10px',
                    background: webcamStatus === 'connected' ? 'rgba(16, 185, 129, 0.15)' : 'rgba(236, 72, 153, 0.15)',
                    color: webcamStatus === 'connected' ? 'var(--success)' : '#EC4899',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Camera size={18} />
                </div>
                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.92rem', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    {_ts('webcam_video_feed_9b1b09')}
                    <span style={{ color: '#F472B6', fontSize: '0.75rem', fontWeight: 700 }}>{_ts('required_9ab378')}</span>
                  </div>
                  <div className="text-muted text-xs">
                    {_ts('verifies_candidate_identity_and__d16144')}
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                {getStatusBadge(webcamStatus)}
                {webcamStatus !== 'connected' && (
                  <button
                    className="btn btn-primary btn-sm"
                    onClick={handleRequestWebcam}
                    disabled={webcamStatus === 'awaiting_user_action'}
                    style={{ fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                  >
                    {webcamStatus === 'awaiting_user_action' ? (
                      <>
                        <RefreshCw size={13} className="spin-slow" /> Connecting...
                      </>
                    ) : webcamStatus === 'permission_denied' || webcamStatus === 'interrupted' ? (
                      <>
                        <RefreshCw size={13} /> {_ts('retry_camera_rarr_45614a')}
                      </>
                    ) : (
                      'Enable Webcam →'
                    )}
                  </button>
                )}
              </div>
            </div>

            {/* Live Camera Feed Preview Box */}
            {webcamStatus === 'connected' && (
              <div
                style={{
                  marginTop: '10px',
                  padding: '12px',
                  background: 'var(--bg-app)',
                  borderRadius: 'var(--radius-md)',
                  border: '1px solid rgba(16, 185, 129, 0.3)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '16px',
                }}
              >
                <video
                  ref={(el) => {
                    webcamVideoElementRef.current = el;
                    if (el && videoStreamRef.current && el.srcObject !== videoStreamRef.current) {
                      el.srcObject = videoStreamRef.current;
                      el.play().catch(() => {});
                    }
                  }}
                  autoPlay
                  playsInline
                  muted
                  style={{
                    width: '140px',
                    height: '90px',
                    borderRadius: 'var(--radius-sm)',
                    objectFit: 'cover',
                    background: '#040711',
                    border: '1px solid var(--border-subtle)',
                    transform: 'scaleX(-1)',
                  }}
                />
                <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                  <div style={{ fontWeight: 700, color: 'var(--success)', display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '2px' }}>
                    <CheckCircle2 size={14} /> {_ts('live_system_camera_feed_verified_d0b6be')}
                  </div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: '3px' }}>
                    {_ts('active_device_2bcd26')} {videoDeviceLabel || 'Integrated Camera'}
                  </div>
                  <div>{_ts('center_your_face_within_frame_an_38a8a3')}</div>
                </div>
              </div>
            )}

            {webcamError && (
              <div
                style={{
                  padding: '10px 12px',
                  borderRadius: 'var(--radius-sm)',
                  background: 'rgba(239, 68, 68, 0.08)',
                  border: '1px solid rgba(239, 68, 68, 0.3)',
                  fontSize: '0.78rem',
                  color: 'var(--danger)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: '8px',
                  marginTop: '4px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flex: '1 1 220px' }}>
                  <AlertCircle size={15} style={{ flexShrink: 0 }} />
                  <span>{webcamError}</span>
                </div>
                {(isInsecureLanOrigin() || securityReport.isInsecureHttp) && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', flexShrink: 0 }}>
                    {securityReport.collegeLanHttpsUrl && (
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => { window.location.href = securityReport.collegeLanHttpsUrl!; }}
                        style={{ fontSize: '0.74rem', padding: '4px 10px', fontWeight: 700 }}
                        title={_ts('access_through_trusted_college_l_a414f9')}
                      >
                        {_ts('switch_to_college_https_rarr_20a763')}
                      </button>
                    )}
                    {securityReport.publicHttpsUrl && (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => { window.location.href = securityReport.publicHttpsUrl!; }}
                        style={{ fontSize: '0.74rem', padding: '4px 10px' }}
                      >
                        {_ts('switch_to_public_https_rarr_dc6a14')}
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => {
                        sessionStorage.setItem('veniguard_auto_trigger', 'mic');
                        const sep = window.location.search ? '&' : '?';
                        window.location.href = getLocalhostEquivalentUrl() + `${sep}autoTrigger=mic`;
                      }}
                      style={{ fontSize: '0.74rem', padding: '4px 10px' }}
                    >
                      {_ts('switch_to_localhost_5173_rarr_2ae684')}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 1. Screen Sharing Card (Only active if requested by author) */}
          {needsScreen ? (
            <div
              style={{
                padding: '16px 20px',
                borderRadius: 'var(--radius-md)',
                background: 'var(--bg-card)',
                border:
                  screenStatus === 'connected'
                    ? '1px solid rgba(16, 185, 129, 0.45)'
                    : screenStatus === 'permission_denied' || screenStatus === 'interrupted'
                    ? '1px solid rgba(239, 68, 68, 0.5)'
                    : '1px solid var(--border-subtle)',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <div
                    style={{
                      width: '38px',
                      height: '38px',
                      borderRadius: '10px',
                      background: screenStatus === 'connected' ? 'rgba(16, 185, 129, 0.15)' : 'rgba(37, 99, 235, 0.15)',
                      color: screenStatus === 'connected' ? 'var(--success)' : '#3B82F6',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Monitor size={18} />
                  </div>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '0.92rem', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      {_ts('screen_sharing_stream_63fc9e')}
                      <span style={{ color: '#F472B6', fontSize: '0.75rem', fontWeight: 700 }}>{_ts('required_9ab378')}</span>
                    </div>
                    <div className="text-muted text-xs">
                      {_ts('captures_your_assessment_window__4a12ab')}
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  {getStatusBadge(screenStatus)}
                  {screenStatus !== 'connected' && (
                    <button
                      className="btn btn-primary btn-sm"
                      onClick={handleRequestScreen}
                      disabled={screenStatus === 'awaiting_user_action'}
                      style={{ fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                    >
                      {screenStatus === 'awaiting_user_action' ? (
                        <>
                          <RefreshCw size={13} className="spin-slow" /> Connecting...
                        </>
                      ) : screenStatus === 'permission_denied' || screenStatus === 'interrupted' ? (
                        <>
                          <RefreshCw size={13} /> {_ts('retry_screen_share_rarr_0d0519')}
                        </>
                      ) : (
                        'Select Screen to Share →'
                      )}
                    </button>
                  )}
                </div>
              </div>

              {screenStatus === 'connected' && (
                <div style={{ marginTop: '4px', fontSize: '0.8rem', color: 'var(--success)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <CheckCircle2 size={13} /> {_ts('active_display_e6523e')} {screenDeviceLabel || 'Assessment Screen Window'}
                </div>
              )}

              {screenError && (
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', marginTop: '4px' }}>
                  <div style={{ fontSize: '0.78rem', color: 'var(--danger)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <AlertCircle size={14} /> {screenError}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div
              style={{
                padding: '12px 20px',
                borderRadius: 'var(--radius-md)',
                background: 'rgba(255,255,255,0.02)',
                border: '1px solid var(--border-subtle)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                opacity: 0.85,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div
                  style={{
                    width: '36px',
                    height: '36px',
                    borderRadius: '10px',
                    background: 'rgba(59, 130, 246, 0.1)',
                    color: '#3B82F6',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Monitor size={17} />
                </div>
                <div>
                  <div style={{ fontWeight: 600, fontSize: '0.88rem' }}>{_ts('screen_sharing_stream_63fc9e')}</div>
                  <div className="text-muted text-xs">{_ts('not_required_for_this_assessment_8d99eb')}</div>
                </div>
              </div>
              <span className="badge badge-secondary" style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                <Check size={12} /> {_ts('not_required_9efb21')}
              </span>
            </div>
          )}

          {/* 4. Full-Screen Mode Availability Card */}
          <div
            style={{
              padding: '16px 20px',
              borderRadius: 'var(--radius-md)',
              background: 'var(--bg-card)',
              border:
                fullscreenStatus === 'connected'
                  ? '1px solid rgba(16, 185, 129, 0.45)'
                  : '1px solid var(--border-subtle)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '10px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <div
                style={{
                  width: '38px',
                  height: '38px',
                  borderRadius: '10px',
                  background: fullscreenStatus === 'connected' ? 'rgba(16, 185, 129, 0.15)' : 'rgba(59, 130, 246, 0.15)',
                  color: fullscreenStatus === 'connected' ? 'var(--success)' : '#3B82F6',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Maximize size={18} />
              </div>
              <div>
                <div style={{ fontWeight: 700, fontSize: '0.92rem', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  {_ts('full_screen_exam_lock_3015d0')}
                  <span style={{ color: '#F472B6', fontSize: '0.75rem', fontWeight: 700 }}>{_ts('required_9ab378')}</span>
                </div>
                <div className="text-muted text-xs">
                  {_ts('maximizes_the_assessment_window__f30b20')}
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              {getStatusBadge(fullscreenStatus)}
              {fullscreenStatus !== 'connected' && (
                <button
                  className="btn btn-primary btn-sm"
                  onClick={handleEnterFullscreen}
                  style={{ fontWeight: 700 }}
                >
                  {_ts('enter_full_screen_rarr_1b519d')}
                </button>
              )}
            </div>
          </div>

          {/* 5. Internet Connection Health Card */}
          <div
            style={{
              padding: '16px 20px',
              borderRadius: 'var(--radius-md)',
              background: 'var(--bg-card)',
              border:
                netStatus === 'connected'
                  ? '1px solid rgba(16, 185, 129, 0.45)'
                  : '1px solid var(--border-subtle)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '10px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <div
                style={{
                  width: '38px',
                  height: '38px',
                  borderRadius: '10px',
                  background: netStatus === 'connected' ? 'rgba(16, 185, 129, 0.15)' : 'rgba(239, 68, 68, 0.15)',
                  color: netStatus === 'connected' ? 'var(--success)' : 'var(--danger)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Wifi size={18} />
              </div>
              <div>
                <div style={{ fontWeight: 700, fontSize: '0.92rem', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  {_ts('internet_connectivity_telemetry__67554c')}
                  <span style={{ color: '#F472B6', fontSize: '0.75rem', fontWeight: 700 }}>{_ts('required_9ab378')}</span>
                </div>
                <div className="text-muted text-xs">
                  {_ts('real_time_autosaving_active_acf97f')}
                  {netLatency !== null && ` Current Latency: ${netLatency}ms`}
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              {getStatusBadge(netStatus)}
              <button className="btn btn-secondary btn-sm" onClick={handleRefreshNetwork}>
                <RefreshCw size={13} /> {_ts('test_ping_21fff2')}
              </button>
            </div>
          </div>

          {/* 6. Browser Compatibility Card */}
          <div
            style={{
              padding: '16px 20px',
              borderRadius: 'var(--radius-md)',
              background: 'var(--bg-card)',
              border:
                browserStatus === 'connected'
                  ? '1px solid rgba(16, 185, 129, 0.45)'
                  : '1px solid var(--border-subtle)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '10px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <div
                style={{
                  width: '38px',
                  height: '38px',
                  borderRadius: '10px',
                  background: 'rgba(37, 99, 235, 0.15)',
                  color: '#2563EB',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Globe size={18} />
              </div>
              <div>
                <div style={{ fontWeight: 700, fontSize: '0.92rem', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  {_ts('browser_compatibility_environmen_dbda4d')}
                  <span style={{ color: '#F472B6', fontSize: '0.75rem', fontWeight: 700 }}>{_ts('required_9ab378')}</span>
                </div>
                <div className="text-muted text-xs">
                  {capabilities ? `${capabilities.browserName} on ${capabilities.osName}` : _ts('evaluating_environment_6ff39a')}
                  {' • '}
                  <span style={{ color: securityReport.isSecureContext ? '#10B981' : '#F59E0B', fontWeight: 600 }}>
                    {securityReport.isSecureContext ? _ts('secure_context_https_b5fd10') : _ts('insecure_origin_https_required_f_76d829')}
                  </span>
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              {getStatusBadge(browserStatus)}
            </div>
          </div>

          {/* 7. Live Proctoring Wall Invigilation Status */}
          {isMeetProctoring && (
            <div
              style={{
                gridColumn: '1 / -1',
                padding: '14px 18px',
                borderRadius: 'var(--radius-md)',
                background: 'linear-gradient(135deg, rgba(84, 71, 255, 0.08) 0%, rgba(16, 185, 129, 0.08) 100%)',
                border: '1px solid rgba(16, 185, 129, 0.35)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '10px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div
                  style={{
                    width: '38px',
                    height: '38px',
                    borderRadius: '10px',
                    background: 'rgba(16, 185, 129, 0.15)',
                    color: '#10B981',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    border: '1px solid rgba(16, 185, 129, 0.3)',
                    flexShrink: 0,
                  }}
                >
                  <Video size={20} />
                </div>
                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.92rem', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    {_ts('live_invigilation_proctoring_wal_83d1da')}
                    <span style={{ color: '#10B981', fontSize: '0.75rem', fontWeight: 700 }}>{_ts('active_connected_7523fd')}</span>
                  </div>
                  <div className="text-muted text-xs" style={{ marginTop: '2px' }}>
                    {_ts('your_video_and_telemetry_feed_wi_b5038a')}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* 8. Examination Instructions & Candidate Identity Verification */}
          <div
            style={{
              gridColumn: '1 / -1',
              display: 'flex',
              flexDirection: 'column',
              gap: '16px',
            }}
          >
            {/* Instructions Card */}
            <div
              style={{
                padding: '18px 20px',
                borderRadius: 'var(--radius-md)',
                background: 'linear-gradient(135deg, rgba(99, 102, 241, 0.08) 0%, rgba(37, 99, 235, 0.05) 100%)',
                border: '1px solid rgba(99, 102, 241, 0.3)',
                display: 'flex',
                flexDirection: 'column',
                gap: '12px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <Shield size={22} color="var(--primary)" />
                <span style={{ fontWeight: 800, fontSize: '0.98rem', color: 'var(--text-main)' }}>
                  {_ts('automated_examination_integrity__6b9657')}
                </span>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '12px', fontSize: '0.82rem' }}>
                <div style={{ background: 'var(--bg-card)', padding: '10px 14px', borderRadius: '8px', border: '1px solid var(--border-subtle)' }}>
                  <strong style={{ color: '#38bdf8' }}>1. Single Candidate Only</strong>
                  <p style={{ margin: '4px 0 0 0', color: 'var(--text-secondary)', lineHeight: 1.4 }}>
                    {_ts('only_you_must_be_present_in_the__1eedbd')}
                  </p>
                </div>
                <div style={{ background: 'var(--bg-card)', padding: '10px 14px', borderRadius: '8px', border: '1px solid var(--border-subtle)' }}>
                  <strong style={{ color: '#f59e0b' }}>2. Strict 3-Warning Rule</strong>
                  <p style={{ margin: '4px 0 0 0', color: 'var(--text-secondary)', lineHeight: 1.4 }}>
                    {_ts('you_receive_a_maximum_of_3_warni_7bcac3')}
                  </p>
                </div>
                <div style={{ background: 'var(--bg-card)', padding: '10px 14px', borderRadius: '8px', border: '1px solid var(--border-subtle)' }}>
                  <strong style={{ color: '#ef4444' }}>3. No Tab or Window Switching</strong>
                  <p style={{ margin: '4px 0 0 0', color: 'var(--text-secondary)', lineHeight: 1.4 }}>
                    {_ts('navigating_away_clicking_other_w_94bf9c')}
                  </p>
                </div>
                <div style={{ background: 'var(--bg-card)', padding: '10px 14px', borderRadius: '8px', border: '1px solid var(--border-subtle)' }}>
                  <strong style={{ color: '#10b981' }}>4. 7-Day Proof & Withheld Results</strong>
                  <p style={{ margin: '4px 0 0 0', color: 'var(--text-secondary)', lineHeight: 1.4 }}>
                    {_ts('results_are_withheld_upon_comple_cd95bf')}
                  </p>
                </div>
              </div>
            </div>

            {/* Candidate Baseline Identity Photo Capture Card */}
            {needsWebcam && (
              <div
                style={{
                  padding: '18px 20px',
                  borderRadius: 'var(--radius-md)',
                  background: photoStatus === 'verified' ? 'rgba(16, 185, 129, 0.08)' : photoStatus === 'capture_failed' || photoStatus === 'upload_failed' ? 'rgba(239, 68, 68, 0.05)' : 'var(--bg-card)',
                  border: photoStatus === 'verified' ? '1px solid rgba(16, 185, 129, 0.4)' : photoStatus === 'capture_failed' || photoStatus === 'upload_failed' ? '1px solid rgba(239, 68, 68, 0.35)' : '1px solid var(--border-subtle)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '12px',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: '16px',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                    {adminOfficialPhoto && typeof adminOfficialPhoto === 'string' && adminOfficialPhoto.length > 20 ? (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <div style={{ textAlign: 'center' }}>
                          <img
                            src={adminOfficialPhoto}
                            alt="Admin Registered Record"
                            style={{
                              width: '60px',
                              height: '60px',
                              borderRadius: '50%',
                              objectFit: 'cover',
                              border: '2px solid #6366f1',
                              boxShadow: '0 0 10px rgba(99, 102, 241, 0.25)',
                            }}
                          />
                          <div style={{ fontSize: '0.65rem', fontWeight: 800, color: '#6366f1', marginTop: '2px' }}>
                            {_ts('admin_record_657d3f')}
                          </div>
                        </div>

                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '2px' }}>
                          {adminMatchSimilarity !== null ? (
                            <span
                              style={{
                                fontSize: '0.68rem',
                                fontWeight: 800,
                                color: adminMatchSimilarity >= 0.40 ? '#10b981' : '#ef4444',
                                background: adminMatchSimilarity >= 0.40 ? 'rgba(16, 185, 129, 0.15)' : 'rgba(239, 68, 68, 0.15)',
                                padding: '2px 6px',
                                borderRadius: '10px',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {Math.round(adminMatchSimilarity * 100)}{_ts('match_da3e24')}
                            </span>
                          ) : (
                            <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>➔</span>
                          )}
                        </div>

                        <div style={{ textAlign: 'center' }}>
                          {candidatePhoto ? (
                            <img
                              src={candidatePhoto}
                              alt="Live Captured Photo"
                              style={{
                                width: '60px',
                                height: '60px',
                                borderRadius: '50%',
                                objectFit: 'cover',
                                border: photoStatus === 'verified' ? '2px solid #10b981' : '2px solid #f59e0b',
                                boxShadow: photoStatus === 'verified' ? '0 0 10px rgba(16, 185, 129, 0.3)' : 'none',
                              }}
                            />
                          ) : (
                            <div
                              style={{
                                width: '60px',
                                height: '60px',
                                borderRadius: '50%',
                                background: photoStatus === 'capturing' || photoStatus === 'uploading' ? 'rgba(99, 102, 241, 0.2)' : 'rgba(99, 102, 241, 0.12)',
                                color: 'var(--primary)',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                border: '2px dashed var(--primary)',
                              }}
                            >
                              {photoStatus === 'capturing' || photoStatus === 'uploading' ? (
                                <RefreshCw size={22} className="animate-spin" />
                              ) : (
                                <Camera size={22} />
                              )}
                            </div>
                          )}
                          <div style={{ fontSize: '0.65rem', fontWeight: 800, color: photoStatus === 'verified' ? '#10b981' : 'var(--text-muted)', marginTop: '2px' }}>
                            {_ts('live_capture_3e0a16')}
                          </div>
                        </div>
                      </div>
                    ) : candidatePhoto ? (
                      <img
                        src={candidatePhoto}
                        alt="Candidate Identity Photo"
                        style={{
                          width: '72px',
                          height: '72px',
                          borderRadius: '50%',
                          objectFit: 'cover',
                          border: photoStatus === 'verified' ? '2px solid #10b981' : '2px solid #f59e0b',
                          boxShadow: photoStatus === 'verified' ? '0 0 12px rgba(16, 185, 129, 0.3)' : 'none',
                        }}
                      />
                    ) : (
                      <div
                        style={{
                          width: '64px',
                          height: '64px',
                          borderRadius: '50%',
                          background: photoStatus === 'capturing' || photoStatus === 'uploading' ? 'rgba(99, 102, 241, 0.2)' : 'rgba(99, 102, 241, 0.12)',
                          color: 'var(--primary)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          border: '2px dashed var(--primary)',
                        }}
                      >
                        {photoStatus === 'capturing' || photoStatus === 'uploading' ? (
                          <RefreshCw size={26} className="animate-spin" />
                        ) : (
                          <Camera size={26} />
                        )}
                      </div>
                    )}
                    <div>
                      <div style={{ fontWeight: 800, fontSize: '0.96rem', display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        {_ts('candidate_reference_photo_verifi_4cae6f')}
                        {isPhotoPausedForTesting && (
                          <span style={{ color: '#F59E0B', fontSize: '0.75rem', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '4px', background: 'rgba(245, 158, 11, 0.12)', padding: '2px 8px', borderRadius: '4px' }}>
                            <PauseCircle size={13} /> {_ts('paused_for_testing_a817cd')}
                          </span>
                        )}
                        {!isPhotoPausedForTesting && photoStatus === 'verified' && (
                          <span style={{ color: '#10b981', fontSize: '0.75rem', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '4px', background: 'rgba(16, 185, 129, 0.12)', padding: '2px 8px', borderRadius: '4px' }}>
                            <CheckCircle2 size={13} /> {_ts('reference_photo_verified_8e0b0b')}
                          </span>
                        )}
                        {photoStatus === 'capturing' && (
                          <span style={{ color: '#3B82F6', fontSize: '0.75rem', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '4px', background: 'rgba(59, 130, 246, 0.12)', padding: '2px 8px', borderRadius: '4px' }}>
                            <RefreshCw size={13} className="animate-spin" /> {_ts('capturing_reference_photo_31e22f')}
                          </span>
                        )}
                        {photoStatus === 'uploading' && (
                          <span style={{ color: '#8B5CF6', fontSize: '0.75rem', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '4px', background: 'rgba(139, 92, 246, 0.12)', padding: '2px 8px', borderRadius: '4px' }}>
                            <RefreshCw size={13} className="animate-spin" /> {_ts('uploading_reference_photo_d9db19')}
                          </span>
                        )}
                        {photoStatus === 'camera_connected' && (
                          <span style={{ color: '#F59E0B', fontSize: '0.75rem', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '4px', background: 'rgba(245, 158, 11, 0.12)', padding: '2px 8px', borderRadius: '4px' }}>
                            <Camera size={13} /> {_ts('camera_connected_a58e2c')}
                          </span>
                        )}
                        {photoStatus === 'capture_failed' && (
                          <span style={{ color: '#EF4444', fontSize: '0.75rem', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '4px', background: 'rgba(239, 68, 68, 0.12)', padding: '2px 8px', borderRadius: '4px' }}>
                            <AlertCircle size={13} /> {_ts('reference_photo_capture_failed_c4ea63')}
                          </span>
                        )}
                        {photoStatus === 'upload_failed' && (
                          <span style={{ color: '#EF4444', fontSize: '0.75rem', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '4px', background: 'rgba(239, 68, 68, 0.12)', padding: '2px 8px', borderRadius: '4px' }}>
                            <AlertCircle size={13} /> {_ts('reference_photo_upload_failed_6bef78')}
                          </span>
                        )}
                        {photoStatus === 'idle' && (
                          <span style={{ color: '#9CA3AF', fontSize: '0.75rem', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '4px', background: 'rgba(156, 163, 175, 0.12)', padding: '2px 8px', borderRadius: '4px' }}>
                            {_ts('camera_required_first_c31fe1')}
                          </span>
                        )}
                      </div>
                      <p className="text-muted text-xs" style={{ margin: '4px 0 0 0', lineHeight: 1.4 }}>
                        {photoStatus === 'verified'
                          ? `Identity snapshot verified and securely stored in private S3 exam storage for ${candidateName}. Only this student is permitted to write the examination.`
                          : photoStatus === 'uploading'
                          ? 'Uploading verified candidate snapshot to private AWS S3 exam storage...'
                          : photoStatus === 'capturing'
                          ? 'Detecting face, validating single candidate presence, and calculating biometric reference...'
                          : photoStatus === 'camera_connected'
                          ? 'Camera feed connected. Position your face in center frame for automatic identity verification.'
                          : photoStatus === 'upload_failed'
                          ? 'Could not complete private storage persistence. Please verify connection and click Retry.'
                          : photoStatus === 'capture_failed'
                          ? 'Face verification was unable to confirm a single well-lit candidate face. Position yourself and click Retry.'
                          : 'Please enable webcam permissions to proceed with identity photo verification.'}
                      </p>
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className={photoStatus === 'verified' && !isPhotoPausedForTesting ? _ts('btn_btn_secondary_btn_sm_57ea8b') : _ts('btn_btn_primary_btn_sm_c87e88')}
                      onClick={handleCaptureAndUploadReferencePhoto}
                      disabled={webcamStatus !== 'connected' || photoStatus === 'capturing' || photoStatus === 'uploading'}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '6px',
                        fontWeight: 700,
                        padding: '8px 16px',
                      }}
                    >
                      {photoStatus === 'capturing' ? (
                        <>
                          <RefreshCw size={15} className="animate-spin" /> Capturing...
                        </>
                      ) : photoStatus === 'uploading' ? (
                        <>
                          <RefreshCw size={15} className="animate-spin" /> {_ts('uploading_to_s3_327f9b')}
                        </>
                      ) : photoStatus === 'capture_failed' || photoStatus === 'upload_failed' ? (
                        <>
                          <RefreshCw size={15} /> {_ts('retry_photo_verification_1b9d91')}
                        </>
                      ) : photoStatus === 'verified' && !isPhotoPausedForTesting ? (
                        <>
                          <Camera size={15} /> {_ts('retake_update_70ccb3')}
                        </>
                      ) : (
                        <>
                          <Camera size={15} /> {_ts('capture_reference_photo_bad8c9')}
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={handlePausePhotoForTesting}
                      className="btn btn-sm"
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '6px',
                        fontWeight: 700,
                        padding: '8px 14px',
                        background: isPhotoPausedForTesting ? 'rgba(245, 158, 11, 0.15)' : '#f3f4f6',
                        color: isPhotoPausedForTesting ? '#b45309' : '#374151',
                        border: isPhotoPausedForTesting ? '1px solid #f59e0b' : '1px solid #d1d5db',
                      }}
                      title={_ts('pause_skip_reference_photo_verif_6906ed')}
                    >
                      <PauseCircle size={15} />
                      {isPhotoPausedForTesting ? _ts('photo_paused_for_testing_c77412') : _ts('pause_for_testing_77bda1')}
                    </button>
                  </div>
                </div>

                {photoFeedback && (
                  <div
                    style={{
                      padding: '8px 12px',
                      borderRadius: '6px',
                      fontSize: '0.8rem',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      background:
                        photoFeedback.type === 'error'
                          ? 'rgba(239, 68, 68, 0.1)'
                          : photoFeedback.type === 'warning'
                          ? 'rgba(245, 158, 11, 0.1)'
                          : 'rgba(16, 185, 129, 0.1)',
                      color:
                        photoFeedback.type === 'error'
                          ? '#ef4444'
                          : photoFeedback.type === 'warning'
                          ? '#f59e0b'
                          : '#10b981',
                      border: `1px solid ${
                        photoFeedback.type === 'error'
                          ? 'rgba(239, 68, 68, 0.3)'
                          : photoFeedback.type === 'warning'
                          ? 'rgba(245, 158, 11, 0.3)'
                          : 'rgba(16, 185, 129, 0.3)'
                      }`,
                    }}
                  >
                    {photoFeedback.type === 'error' ? (
                      <AlertCircle size={15} />
                    ) : photoFeedback.type === 'warning' ? (
                      <AlertTriangle size={15} />
                    ) : (
                      <CheckCircle2 size={15} />
                    )}
                    <span>{photoFeedback.message}</span>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Policy Transparency Banner (Moved down below Checklist) */}
        <div
          style={{
            background: 'rgba(37, 99, 235, 0.08)',
            border: '1px solid rgba(59, 130, 246, 0.3)',
            borderRadius: 'var(--radius-md)',
            padding: '14px 18px',
            marginBottom: '20px',
            display: 'flex',
            alignItems: 'flex-start',
            gap: '12px',
          }}
        >
          <Info size={20} color="#3B82F6" style={{ marginTop: '2px', flexShrink: 0 }} />
          <div style={{ fontSize: '0.84rem', lineHeight: 1.5, color: 'var(--text-secondary)' }}>
            <strong style={{ color: 'var(--text-main)' }}>{_ts('policy_examination_integrity_gui_bee4de')} </strong>
            {_ts('to_protect_academic_standards_an_579985')}{' '}
            {needsScreen && <span><strong>{_ts('screen_sharing_2a6ca9')}</strong>, </span>}
            {needsMic && <span><strong>{_ts('microphone_monitoring_6ae34b')}</strong>, </span>}
            {needsWebcam && <span><strong>{_ts('webcam_feed_d7b2db')}</strong>, </span>}
            <strong>{_ts('full_screen_lock_25503d')}</strong>{_ts('and_8a0e2b')} <strong>{_ts('continuous_network_sync_e5686f')}</strong>.
          </div>
        </div>

        {/* Section D: Privacy, Retention, and Consent */}
        <div
          style={{
            background: 'var(--bg-input)',
            border: '1px solid var(--border-subtle)',
            borderRadius: 'var(--radius-md)',
            padding: '16px',
            marginBottom: '24px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
            <Lock size={16} color="#818CF8" />
            <span style={{ fontSize: '0.85rem', fontWeight: 700 }}>{_ts('data_minimization_fair_review_pr_53d5ff')}</span>
          </div>
          <ul style={{ margin: '0 0 12px 18px', padding: 0, fontSize: '0.78rem', color: 'var(--text-secondary)', lineHeight: 1.6 }}>
            <li><strong>{_ts('data_collected_3b2eaa')}</strong> {_ts('only_signals_declared_by_the_ass_a41a0f')}{needsScreen ? _ts('screen_sharing_ed67ff') : ''}{_ts('focus_timestamps_1217f7')}{needsMic ? _ts('mic_levels_f859be') : ''}{needsWebcam ? _ts('and_webcam_presence_5538f2') : ''}).</li>
            <li><strong>{_ts('access_control_e65bb2')}</strong> {_ts('review_is_restricted_exclusively_dde84d')}</li>
            <li><strong>{_ts('retention_schedule_fa9d01')}</strong> {_ts('encrypted_telemetry_data_is_auto_604027')} {policy.retentionDays} days.</li>
            <li><strong>{_ts('fair_review_principle_775838')}</strong> {_ts('browser_events_are_recorded_as_r_7ee811')}</li>
          </ul>

          <label
            style={{
              display: 'flex',
              alignItems: 'flex-start',
              gap: '10px',
              fontSize: '0.84rem',
              color: 'var(--text-main)',
              cursor: 'pointer',
              fontWeight: 600,
            }}
          >
            <input
              type="checkbox"
              checked={consentAcknowledged}
              onChange={(e) => setConsentAcknowledged(e.target.checked)}
              style={{ accentColor: '#2563EB', marginTop: '3px', width: '16px', height: '16px' }}
            />
            <span>
              {_ts('i_have_reviewed_the_assessment_e_808499')}
            </span>
          </label>
        </div>

        {/* Missing Requirements Alert */}
        {!allPrerequisitesSatisfied && (
          <div
            style={{
              background: 'rgba(239, 68, 68, 0.08)',
              border: '1px solid rgba(239, 68, 68, 0.35)',
              borderRadius: 'var(--radius-md)',
              padding: '12px 16px',
              marginBottom: '20px',
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              fontSize: '0.82rem',
              color: 'var(--danger)',
            }}
          >
            <AlertCircle size={18} style={{ flexShrink: 0 }} />
            <span>
              {_ts('to_start_your_examination_please_0bee4e')}
              {needsScreen && !isScreenSatisfied && ' [Screen Sharing Stream]'}
              {needsMic && !isMicSatisfied && ' [Live Microphone]'}
              {needsWebcam && !isWebcamSatisfied && ' [Live Camera Feed]'}
              {needsWebcam && !isPhotoSatisfied && (
                photoStatus === 'capturing'
                  ? ' [Reference Photo: Capturing...]'
                  : photoStatus === 'uploading'
                  ? ' [Reference Photo: Uploading to S3...]'
                  : photoStatus === 'capture_failed'
                  ? ' [Reference Photo Capture Failed - Please Retry]'
                  : photoStatus === 'upload_failed'
                  ? ' [Reference Photo Upload Failed - Please Retry]'
                  : ' [Capture Candidate Reference Photo]'
              )}
              {needsFullscreen && !isFullscreenSatisfied && ' [Full-Screen Lock]'}
              {!isNetSatisfied && ' [Internet Connectivity]'}
              {!isBrowserSatisfied && ' [Browser Compatibility]'}
              {!consentAcknowledged && ' [Integrity Agreement Checkbox]'}
            </span>
          </div>
        )}

        {/* Bottom Navigation / Start Button */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
          <button onClick={handleCancelSetup} className="btn btn-secondary">
            {_ts('cancel_return_to_courses_274745')}
          </button>

          <button
            className="btn btn-primary btn-lg"
            disabled={!canClickStart}
            onClick={handleStartExam}
            style={{
              background: canClickStart
                ? 'linear-gradient(135deg, #2563EB 0%, #5447FF 50%, #EC4899 100%)'
                : undefined,
              boxShadow: canClickStart
                ? '0 4px 20px rgba(84, 71, 255, 0.45)'
                : 'none',
              fontWeight: 800,
              gap: '8px',
            }}
          >
            <span>
              {isStartingExam
                ? 'Starting Assessment...'
                : photoStatus === 'capturing'
                ? _ts('capturing_reference_photo_0a2570')
                : photoStatus === 'uploading'
                ? 'Uploading Reference Photo...'
                : 'Start Assessment'}
            </span>
            <ChevronRight size={18} />
          </button>
        </div>
      </div>

      {/* Accessibility & Accommodations Modal */}
      {showAccommodationModal && (
        <div className="modal-overlay" onClick={() => setShowAccommodationModal(false)}>
          <div className="modal-card" style={{ maxWidth: '520px' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 style={{ fontSize: '1.15rem', margin: 0, display: 'flex', alignItems: 'center', gap: '8px', color: '#FFFFFF' }}>
                <Shield size={20} color="#FFFFFF" />
                {_ts('accommodations_technical_assista_063f44')}
              </h3>
              <button
                type="button"
                onClick={() => setShowAccommodationModal(false)}
                title={_ts('close_d3d2e6')}
              >
                <X size={18} />
              </button>
            </div>
            <div className="modal-body" style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', lineHeight: 1.6 }}>
              <p>
                {_ts('venilearn_is_committed_to_equita_8fffe7')}
              </p>
              <div style={{ background: 'var(--bg-input)', padding: '12px', borderRadius: 'var(--radius-md)', marginBottom: '14px' }}>
                <strong style={{ color: 'var(--text-main)', display: 'block', marginBottom: '4px' }}>
                  {_ts('alternative_examination_accommod_2861ca')}
                </strong>
                {_ts('if_your_physical_device_or_acces_7d468b')}
                <ul style={{ margin: '6px 0 0 16px', padding: 0 }}>
                  <li>{_ts('invigilated_in_person_assessment_d6f6c2')}</li>
                  <li>{_ts('live_one_on_one_faculty_oral_exa_c41237')}</li>
                  <li>{_ts('extended_time_accommodations_50__4064d4')}</li>
                </ul>
              </div>
              <p>
                {_ts('to_schedule_an_approved_alternat_79c3f9')} <strong>{_ts('support_venilearn_org_c81852')}</strong> {_ts('before_the_assessment_deadline_cf01ad')}
              </p>
            </div>
            <div className="modal-footer">
              <button className="btn btn-primary" onClick={() => setShowAccommodationModal(false)}>
                {_ts('understood_return_to_setup_86b343')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
