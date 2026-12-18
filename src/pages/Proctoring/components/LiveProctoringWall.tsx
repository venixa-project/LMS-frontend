import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useAuthStore } from '../../../lib/store';
import { useProctoringStore, ProctorParticipant } from '../../../lib/proctoringStore';
import { useAssessmentStore } from '../../../lib/assessmentStore';
import { proctoringSocket, getShortNumericId } from '../../../lib/proctoringSocket';
import { apiClient } from '../../../lib/apiClient';
import { ExamLifecycleToast, ExamLifecycleToastData } from '../../../components/Proctoring/ExamLifecycleToast';
import {
  Shield, Eye, AlertTriangle, CheckCircle2, Clock, X,
  Filter, ShieldAlert, FileText, Camera, Video, Monitor,
  Mic, MicOff, Volume2, Send, RefreshCw, AlertCircle, Check, Copy, ExternalLink,
  ChevronRight, Play, Lock, UserX, Maximize2, Minimize2, Grid, Layout, Users, MessageSquare, Radio, Search,
  Award, ShieldCheck, Square
} from 'lucide-react';
import { useTranslation } from 'react-i18next';

interface LiveProctoringWallProps {
  assessmentId: string;
  assessmentTitle?: string;
  onClose?: () => void;
}

// -------------------------------------------------------------
// Real-Time Video Player (WebRTC MediaStream + Seamless Live Frame Fallback)
// -------------------------------------------------------------
const CandidateLiveVideoTile: React.FC<{
  stream?: MediaStream | null;
  snapshotFallback?: string;
  videoUrl?: string;
  name: string;
  status?: string;
  cameraActive?: boolean;
}> = ({ stream, snapshotFallback, videoUrl, name, status, cameraActive = true }) => {
  const { t: _ts } = useTranslation('screens');
  const videoRef = useRef<HTMLVideoElement>(null);
  const [isPlayingWebRtc, setIsPlayingWebRtc] = useState(false);

  const hasLiveVideoTrack = useMemo(() => {
    if (!stream) return false;
    const tracks = stream.getVideoTracks();
    return tracks.length > 0 && tracks[0].readyState === 'live';
  }, [stream]);

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;

    if (stream && hasLiveVideoTrack) {
      v.muted = true;
      v.defaultMuted = true;
      (v as any).playsInline = true;
      if (v.srcObject !== stream) {
        if (v.hasAttribute('src')) v.removeAttribute('src');
        v.srcObject = stream;
      }
      v.play()
        .then(() => setIsPlayingWebRtc(true))
        .catch(() => {
          // Retry playback on user interaction or next microtask
          setTimeout(() => {
            if (v && v.srcObject) {
              v.play().then(() => setIsPlayingWebRtc(true)).catch(() => {});
            }
          }, 200);
        });
    } else if (videoUrl) {
      v.muted = true;
      v.defaultMuted = true;
      if (v.src !== videoUrl) {
        v.srcObject = null;
        v.src = videoUrl;
      }
      v.play()
        .then(() => setIsPlayingWebRtc(true))
        .catch(() => setIsPlayingWebRtc(false));
    } else {
      setIsPlayingWebRtc(false);
      v.srcObject = null;
      v.src = '';
    }
  }, [stream, hasLiveVideoTrack, videoUrl]);

  useEffect(() => {
    if (!stream) return;
    const handleTrack = () => {
      const v = videoRef.current;
      if (v && v.srcObject === stream) {
        v.muted = true;
        v.play().then(() => setIsPlayingWebRtc(true)).catch(() => {});
      }
    };
    stream.addEventListener('addtrack', handleTrack);
    stream.getVideoTracks().forEach((t) => {
      t.addEventListener('unmute', handleTrack);
    });
    return () => {
      stream.removeEventListener('addtrack', handleTrack);
    };
  }, [stream]);

  const isTerminated = status === 'terminated';

  // 1. Terminated state
  if (isTerminated) {
    return (
      <div
        style={{
          width: '100%',
          height: '100%',
          background: 'linear-gradient(135deg, #1f1215 0%, #0a0d14 100%)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '8px',
          color: '#ef4444',
          padding: '16px',
          textAlign: 'center',
        }}
      >
        <Lock size={32} />
        <span style={{ fontSize: '0.85rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.5px' }}>
          {_ts('exam_terminated_2ca8b8')}
        </span>
        <span style={{ fontSize: '0.72rem', color: '#94a3b8' }}>
          {_ts('candidate_examination_concluded__e490da')}
        </span>
      </div>
    );
  }

  // 2. Camera Disabled / Disconnected state
  if (!cameraActive && status !== 'in_progress' && status !== 'connected') {
    return (
      <div
        style={{
          width: '100%',
          height: '100%',
          background: '#0a0d14',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '8px',
          color: '#f59e0b',
        }}
      >
        <AlertCircle size={28} />
        <span style={{ fontSize: '0.8rem', fontWeight: 700 }}>
          {status === 'reconnecting' ? _ts('reconnecting_camera_4db0c8') : _ts('camera_disabled_71872d')}
        </span>
      </div>
    );
  }

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%', overflow: 'hidden', backgroundColor: '#0a0d14' }}>
      {/* Fast fallback frame underneath while WebRTC connects (prevents black-frame blinking) */}
      {snapshotFallback && (
        <img
          src={snapshotFallback}
          alt={`Live Frame: ${name}`}
          style={{
            position: 'absolute',
            inset: 0,
            zIndex: 1,
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            transform: 'scaleX(-1)',
            display: 'block',
            backgroundColor: '#0a0d14',
          }}
        />
      )}

      {/* Permanent Video Element for Smooth 30 FPS WebRTC Stream */}
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted
        style={{
          position: 'absolute',
          inset: 0,
          zIndex: 2,
          width: '100%',
          height: '100%',
          objectFit: 'cover',
          transform: 'scaleX(-1)',
          opacity: isPlayingWebRtc ? 1 : 0,
          transition: 'opacity 0.15s ease',
          pointerEvents: isPlayingWebRtc ? 'auto' : 'none',
          backgroundColor: 'transparent',
        }}
        title={`Live Webcam Stream: ${name}`}
      />

      {/* Connecting placeholder if neither WebRTC nor snapshot is ready */}
      {!isPlayingWebRtc && !snapshotFallback && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background: 'radial-gradient(circle at center, #151b28 0%, #090c15 100%)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '10px',
            color: '#94a3b8',
          }}
        >
          <RefreshCw size={26} className="animate-spin" color="#38bdf8" />
          <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#e2e8f0' }}>
            {_ts('connecting_live_stream_8a359b')}
          </span>
          <span style={{ fontSize: '0.68rem', color: '#64748b' }}>
            {_ts('waiting_for_candidate_camera_fee_45ea80')}
          </span>
        </div>
      )}
    </div>
  );
};

export const LiveProctoringWall: React.FC<LiveProctoringWallProps> = ({
  assessmentId,
  assessmentTitle = 'Proctored Examination',
  onClose,
}) => {
  const { t: _ts } = useTranslation('screens');
  const { user } = useAuthStore();
  const rawAuth = typeof localStorage !== 'undefined' ? localStorage.getItem('venilearn_auth_session') : null;
  let token = '';
  if (rawAuth) {
    try {
      token = JSON.parse(rawAuth).token || '';
    } catch {}
  }
  const { assessments } = useAssessmentStore();
  const currentAssessment = assessments.find((a) => a.id === assessmentId);
  const isSupervisedAssessment =
    currentAssessment?.proctoringMode === 'combined' ||
    currentAssessment?.proctoringMode === 'manual' ||
    (currentAssessment && currentAssessment.proctoringMode !== 'automated');

  const {
    participants,
    sessions,
    incidents,
    setCandidateRemoteStream,
    upsertLiveCandidate,
    forceStopCandidateExam,
    sendManualCandidateWarning,
    fetchActiveCandidates,
  } = useProctoringStore();

  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState<
    'all' | 'live' | 'warnings' | 'critical' | 'manual' | 'automated' | 'pending' | 'terminated'
  >('all');
  const [enlargedCandidateId, setEnlargedCandidateId] = useState<string | null>(null);
  const [enlargedViewTab, setEnlargedViewTab] = useState<'camera' | 'screen'>('camera');
  const [cardViewModes, setCardViewModes] = useState<Record<string, 'camera' | 'screen'>>({});
  const [gridDensity, setGridDensity] = useState<'compact' | 'standard' | 'large'>('standard');
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Manual Warning Modal State
  const [warningModalTarget, setWarningModalTarget] = useState<ProctorParticipant | null>(null);
  const [customWarningReason, setCustomWarningReason] = useState('Please look directly at your screen.');
  const [isSubmittingWarning, setIsSubmittingWarning] = useState(false);

  // Force Stop Confirmation Modal State
  const [stopModalTarget, setStopModalTarget] = useState<ProctorParticipant | null>(null);
  const [stopReason, setStopReason] = useState('Unauthorized mobile phone usage during examination.');
  const [isSubmittingStop, setIsSubmittingStop] = useState(false);

  // Bottom-Right Real-Time Exam Lifecycle Popup Notifications
  const [lifecycleToasts, setLifecycleToasts] = useState<ExamLifecycleToastData[]>([]);

  // Dynamic heartbeat ticker that triggers automatic re-filtration of candidates when heartbeats expire
  const [heartbeatTick, setHeartbeatTick] = useState<number>(Date.now());
  useEffect(() => {
    const timer = setInterval(() => {
      setHeartbeatTick(Date.now());
    }, 2000);
    return () => clearInterval(timer);
  }, []);

  // Safe 2.5-second watchdog for smooth 30 FPS stream establishment
  // Skips re-requesting if peerConnection.iceConnectionState is 'checking' or 'connected'
  // and caps retries at 3 attempts per candidate so ongoing handshakes are not interrupted
  const watchdogRetriesRef = useRef<Map<string, number>>(new Map());
  const participantsRef = useRef(participants);
  participantsRef.current = participants;

  // Automatic Proctoring Wall Composite Recorder: starts when >=1 student is live, stops & saves when all exit
  const wallRecorderRef = useRef<MediaRecorder | null>(null);
  const wallChunksRef = useRef<Blob[]>([]);
  const wallDrawTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const wallSegmentTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wallCanvasStreamRef = useRef<MediaStream | null>(null);
  const wallRecordingEnabledRef = useRef(false);

  useEffect(() => {
    const activeCount = participants.filter((p) => p.status !== 'terminated' && p.status !== 'submitted').length;

    const stopAndUploadWall = () => {
      if (wallDrawTimerRef.current) {
        clearInterval(wallDrawTimerRef.current);
        wallDrawTimerRef.current = null;
      }
      if (wallSegmentTimerRef.current) {
        clearTimeout(wallSegmentTimerRef.current);
        wallSegmentTimerRef.current = null;
      }
      wallRecordingEnabledRef.current = false;
      const rec = wallRecorderRef.current;
      if (rec && rec.state !== 'inactive') {
        rec.stop();
      } else {
        wallCanvasStreamRef.current?.getTracks().forEach((track) => track.stop());
        wallCanvasStreamRef.current = null;
      }
      wallRecorderRef.current = null;
    };

    if (activeCount > 0 && !wallRecorderRef.current && typeof MediaRecorder !== 'undefined') {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = 1280;
        canvas.height = 720;
        const ctx = canvas.getContext('2d');
        const stream = canvas.captureStream(15);
        wallCanvasStreamRef.current = stream;
        const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp8')
          ? 'video/webm;codecs=vp8'
          : 'video/webm';
        wallRecordingEnabledRef.current = true;
        const startWallSegment = () => {
          if (!wallRecordingEnabledRef.current) return;
          const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 2000000 });
          const segmentStartedAt = Date.now();
          wallChunksRef.current = [];

          recorder.ondataavailable = (e) => {
            if (e.data && e.data.size > 0) wallChunksRef.current.push(e.data);
          };

          recorder.onstop = async () => {
            const blob = new Blob(wallChunksRef.current, { type: mimeType });
            wallChunksRef.current = [];
            if (wallRecordingEnabledRef.current) startWallSegment();
            else {
              wallCanvasStreamRef.current?.getTracks().forEach((track) => track.stop());
              wallCanvasStreamRef.current = null;
            }
            if (blob.size < 1024) return;

            const durationSeconds = Math.max(1, Math.round((Date.now() - segmentStartedAt) / 1000));
            const formData = new FormData();
            formData.append('video', blob, `proctoring-wall-${segmentStartedAt}.webm`);
            formData.append('recordingType', 'proctoring_wall');
            formData.append('durationSeconds', String(durationSeconds));
            if (assessmentId) formData.append('assessmentId', assessmentId);
            if (assessmentTitle) formData.append('assessmentTitle', assessmentTitle);
            try {
              await apiClient.upload('/proctoring/recordings', formData);
            } catch (err) {
              console.warn('[ProctoringWall] Failed to save wall recording segment:', err);
            }
          };

          recorder.start(1000);
          wallRecorderRef.current = recorder;
          wallSegmentTimerRef.current = setTimeout(() => {
            if (recorder.state === 'recording') recorder.stop();
          }, 60_000);
        };
        startWallSegment();

        wallDrawTimerRef.current = setInterval(() => {
          if (!ctx) return;
          const list = participantsRef.current.filter((p) => p.status !== 'terminated' && p.status !== 'submitted');
          ctx.fillStyle = '#0a0d14';
          ctx.fillRect(0, 0, canvas.width, canvas.height);

          // Header bar
          ctx.fillStyle = '#111827';
          ctx.fillRect(0, 0, canvas.width, 44);
          ctx.fillStyle = '#f8fafc';
          ctx.font = 'bold 16px sans-serif';
          ctx.fillText(`Proctoring Wall • ${assessmentTitle || 'Live Exam'} (${list.length} Live)`, 16, 28);
          ctx.fillStyle = '#94a3b8';
          ctx.font = '13px sans-serif';
          ctx.fillText(new Date().toLocaleTimeString(), canvas.width - 110, 28);

          const cols = list.length <= 1 ? 1 : list.length <= 4 ? 2 : 3;
          const rows = Math.max(1, Math.ceil(list.length / cols));
          const cellW = canvas.width / cols;
          const cellH = (canvas.height - 44) / rows;

          const videos = Array.from(document.querySelectorAll('video[title^="Live Webcam Stream:"]')) as HTMLVideoElement[];
          list.forEach((cand, idx) => {
            const c = idx % cols;
            const r = Math.floor(idx / cols);
            const x = c * cellW + 6;
            const y = 44 + r * cellH + 6;
            const w = cellW - 12;
            const h = cellH - 12;

            ctx.fillStyle = '#1e293b';
            ctx.fillRect(x, y, w, h);

            const vid = videos.find((v) => v.title.includes(cand.name));
            if (vid && vid.readyState >= 2) {
              try {
                ctx.drawImage(vid, x, y, w, h - 28);
              } catch {}
            }

            ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
            ctx.fillRect(x, y + h - 28, w, 28);
            const warnCount = (cand as any).warningCount ?? (cand as any).warnings ?? 0;
            ctx.fillStyle = warnCount > 0 ? '#fca5a5' : '#e2e8f0';
            ctx.font = 'bold 13px sans-serif';
            ctx.fillText(`${cand.name} • Warnings: ${warnCount}`, x + 10, y + h - 9);
          });
        }, 1000 / 15);
      } catch (err) {
        console.warn('[ProctoringWall] Auto-recorder initialization failed:', err);
      }
    } else if (activeCount === 0 && wallRecorderRef.current) {
      stopAndUploadWall();
    }

    return () => {
      if (participantsRef.current.filter((p) => p.status !== 'terminated' && p.status !== 'submitted').length === 0) {
        stopAndUploadWall();
      }
    };
  }, [participants, assessmentId, assessmentTitle]);

  useEffect(() => {
    return () => {
      wallRecordingEnabledRef.current = false;
      if (wallDrawTimerRef.current) clearInterval(wallDrawTimerRef.current);
      if (wallSegmentTimerRef.current) clearTimeout(wallSegmentTimerRef.current);
      const recorder = wallRecorderRef.current;
      wallRecorderRef.current = null;
      if (recorder && recorder.state !== 'inactive') {
        recorder.stop();
      } else {
        wallCanvasStreamRef.current?.getTracks().forEach((track) => track.stop());
        wallCanvasStreamRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!assessmentId) return;

    const watchdogTimer = setInterval(() => {
      participantsRef.current.forEach((candidate) => {
        // Skip terminated, submitted, or disconnected candidates
        if (candidate.status === 'terminated' || candidate.status === 'submitted') return;
        if (!candidate.cameraActive && candidate.status !== 'in_progress') return;

        // Check if candidate already has a live video track
        const hasLiveTrack = candidate.remoteStream && candidate.remoteStream.getVideoTracks().some((t) => t.readyState === 'live');
        if (hasLiveTrack) {
          watchdogRetriesRef.current.delete(candidate.id);
          return;
        }

        // Check ICE connection state on peer connection
        const iceState = proctoringSocket.getIceConnectionState(candidate.id);
        if (iceState === 'checking' || iceState === 'connected') {
          return;
        }

        // Cap retries at 3 attempts per candidate
        const attempts = watchdogRetriesRef.current.get(candidate.id) || 0;
        if (attempts < 3) {
          watchdogRetriesRef.current.set(candidate.id, attempts + 1);
          proctoringSocket.requestCandidateStreams(assessmentId);
        }
      });
    }, 2500);

    return () => clearInterval(watchdogTimer);
  }, [assessmentId]);

  const addLifecycleToast = (type: 'start' | 'end' | 'violation', data: Partial<ExamLifecycleToastData>) => {
    const newToast: ExamLifecycleToastData = {
      id: `toast-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      type,
      studentId: data.studentId || 'unknown',
      studentName: data.studentName || 'Student',
      rollNo: data.rollNo,
      assessmentTitle: data.assessmentTitle || assessmentTitle,
      assessmentId: data.assessmentId || assessmentId,
      timestamp: data.timestamp || new Date().toISOString(),
      reason: data.reason,
      violationType: data.violationType,
      severity: data.severity,
      evidenceSnapshot: data.evidenceSnapshot,
      onSendWarning: data.onSendWarning,
      onStopExam: data.onStopExam,
      onInspect: data.onInspect,
    };
    setLifecycleToasts((prev) => [...prev.slice(-1), newToast]);
  };

  const dismissLifecycleToast = (id: string) => {
    setLifecycleToasts((prev) => prev.filter((t) => t.id !== id));
  };

  // -------------------------------------------------------------
  // 1. CONNECT REAL-TIME SOCKET & WEBRTC FOR ADMIN VIDEO WALL
  // -------------------------------------------------------------
  useEffect(() => {
    if (!assessmentId) return;

    // Connect as Admin to receive all candidates for this assessment
    proctoringSocket.connect(token || '', assessmentId, 'admin');

    // Prompt active students to establish WebRTC connection and send frames
    proctoringSocket.requestCandidateStreams(assessmentId);

    // Fetch initial active candidates from backend
    fetchActiveCandidates(assessmentId);

    // Listen for WebRTC remote streams from candidates
    const unsubStream = proctoringSocket.onRemoteStream((studentId, remoteStream) => {
      setCandidateRemoteStream(studentId, remoteStream);
    });

    // Listen for high-speed live camera frame stream (Fast real-time visual fallback)
    const unsubVideoFrame = proctoringSocket.on('STUDENT_VIDEO_FRAME', (data: any) => {
      if (data && data.studentId && data.frame) {
        upsertLiveCandidate({
          id: data.studentId,
          name: data.studentName || 'Student',
          rollNo: data.rollNo,
          assessmentId: data.assessmentId || assessmentId,
          sessionId: data.sessionId,
          status: 'connected',
          cameraActive: true,
          latestSnapshot: data.frame,
          audioLevel: data.audioLevel ?? 0.15,
          lastPingAt: new Date().toISOString(),
        });
      }
    });

    // Listen for real-time live screen sharing frame stream
    const unsubScreenFrame = proctoringSocket.on('STUDENT_SCREEN_FRAME', (data: any) => {
      if (data && data.studentId && data.screenFrame) {
        upsertLiveCandidate({
          id: data.studentId,
          name: data.studentName || 'Student',
          assessmentId: data.assessmentId || assessmentId,
          sessionId: data.sessionId,
          screenShareActive: true,
          latestScreenSnapshot: data.screenFrame,
          lastPingAt: new Date().toISOString(),
        });
      }
    });

    // Listen for screen sharing status changes (connected / ended)
    const unsubScreenStatus = proctoringSocket.on('STUDENT_SCREEN_STATUS', (data: any) => {
      if (data && data.studentId) {
        upsertLiveCandidate({
          id: data.studentId,
          name: data.studentName || 'Student',
          assessmentId: data.assessmentId || assessmentId,
          screenShareActive: Boolean(data.active),
          lastPingAt: new Date().toISOString(),
        });
      }
    });

    // Listen for newly joined candidates in lobby / room (Attendance Feed)
    const unsubJoined = proctoringSocket.on('STUDENT_EXAM_JOINED', (data) => {
      if (data && data.studentId) {
        upsertLiveCandidate({
          id: data.studentId,
          name: data.studentName || 'Student',
          rollNo: data.rollNo,
          assessmentId: data.examId || assessmentId,
          sessionId: data.sessionId,
          status: 'connected', // In lobby/room, not yet writing exam
          cameraActive: false,
          micActive: false,
          joinedAt: data.joinedAt || new Date().toISOString(),
          lastPingAt: new Date().toISOString(),
        });
      }
    });

    // Listen for student exam started event (Displays bottom-right popup)
    const unsubStarted = proctoringSocket.on('STUDENT_EXAM_STARTED', (data) => {
      if (data && data.studentId) {
        addLifecycleToast('start', {
          studentId: data.studentId,
          studentName: data.studentName || 'Student',
          rollNo: data.rollNo,
          assessmentTitle,
          assessmentId: data.assessmentId || assessmentId,
          timestamp: data.startedAt || new Date().toISOString(),
        });
        upsertLiveCandidate({
          id: data.studentId,
          name: data.studentName || 'Student',
          rollNo: data.rollNo,
          assessmentId: data.examId || assessmentId,
          sessionId: data.sessionId,
          status: 'in_progress',
          cameraActive: true,
          micActive: true,
          joinedAt: data.startedAt || new Date().toISOString(),
          lastPingAt: new Date().toISOString(),
        });
      }
    });

    // Listen for student exam submitted event (Displays bottom-right popup & removes from live wall)
    const unsubSubmitted = proctoringSocket.on('STUDENT_EXAM_SUBMITTED', (data) => {
      if (data && data.studentId) {
        addLifecycleToast('end', {
          studentId: data.studentId,
          studentName: data.studentName || 'Student',
          rollNo: data.rollNo,
          assessmentTitle,
          assessmentId: data.assessmentId || assessmentId,
          timestamp: data.submittedAt || new Date().toISOString(),
          reason: data.reason || 'Candidate submitted examination',
        });
        // Immediately remove student from the live monitoring wall
        useProctoringStore.getState().removeLiveCandidate(data.studentId, assessmentId);
      }
    });

    // Alias EXAM_SUBMITTED
    const unsubExamSubmitted = proctoringSocket.on('EXAM_SUBMITTED', (data) => {
      if (data && data.studentId) {
        addLifecycleToast('end', {
          studentId: data.studentId,
          studentName: data.studentName || 'Student',
          rollNo: data.rollNo,
          assessmentTitle,
          assessmentId: data.assessmentId || assessmentId,
          timestamp: data.submittedAt || new Date().toISOString(),
          reason: data.reason || 'Candidate finalized examination',
        });
        useProctoringStore.getState().removeLiveCandidate(data.studentId, assessmentId);
      }
    });

    // Listen for candidates ready with video stream
    const unsubReady = proctoringSocket.on('STUDENT_VIDEO_STREAM_READY', (data) => {
      if (data && data.studentId) {
        const iceState = proctoringSocket.getIceConnectionState(data.studentId);
        if (iceState !== 'checking' && iceState !== 'connected') {
          proctoringSocket.requestCandidateStreams(assessmentId);
        }
        upsertLiveCandidate({
          id: data.studentId,
          name: data.studentName || 'Student',
          assessmentId: data.assessmentId || assessmentId,
          sessionId: data.sessionId,
          status: 'in_progress',
          cameraActive: true,
          latestSnapshot: data.latestSnapshot,
          lastPingAt: new Date().toISOString(),
        });
      }
    });

    // Listen for candidate video disconnected
    const unsubDisconnect = proctoringSocket.on('STUDENT_VIDEO_DISCONNECTED', (data) => {
      if (data && data.studentId) {
        upsertLiveCandidate({
          id: data.studentId,
          assessmentId: data.assessmentId || assessmentId,
          name: data.studentName || 'Student',
          cameraActive: false,
          status: 'reconnecting',
          lastPingAt: new Date().toISOString(),
        });
      }
    });

    // Listen for candidate video reconnected
    const unsubReconnect = proctoringSocket.on('STUDENT_VIDEO_RECONNECTED', (data) => {
      if (data && data.studentId) {
        upsertLiveCandidate({
          id: data.studentId,
          name: data.studentName || 'Student',
          assessmentId: data.assessmentId || assessmentId,
          status: 'in_progress',
          cameraActive: true,
          lastPingAt: new Date().toISOString(),
        });
      }
    });

    // Handler for notifying the Admin / Trainer about candidate AI integrity violations
    const handleAiViolationNotice = (data: any) => {
      if (!data || !data.studentId) return;

      const rawMessage = String(data.message || data.title || data.reason || '');
      const isInformationalMatch =
        data.severity === 'informational' ||
        /biometric similarity.*\(match\)/i.test(rawMessage) ||
        data.eventType === 'BIOMETRIC_MATCH';
      if (isInformationalMatch) return;

      // Discreet proctor audio chime
      try {
        const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(523.25, ctx.currentTime);
          osc.frequency.exponentialRampToValueAtTime(783.99, ctx.currentTime + 0.15);
          gain.gain.setValueAtTime(0.3, ctx.currentTime);
          gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.35);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start();
          osc.stop(ctx.currentTime + 0.35);
        }
      } catch {}

      const allParticipants = useProctoringStore.getState().participants;
      const targetCandidate: ProctorParticipant = allParticipants.find((p) => p.id === data.studentId) || {
        id: data.studentId,
        name: data.studentName || 'Student',
        rollNo: data.rollNo || getShortNumericId(data.studentId),
        assessmentId: data.assessmentId || assessmentId,
        sessionId: data.sessionId,
        status: 'connected',
        cameraActive: true,
        micActive: true,
        audioLevel: 0.15,
        screenShareActive: false,
        tabFocused: true,
        faceDetected: true,
        joinedAt: new Date().toISOString(),
        lastPingAt: new Date().toISOString(),
        activeWarningCount: data.warningCount || 1,
        remoteStream: null,
        faceVerificationStatus: 'SCANNING',
      };

      const formattedReason = data.message || data.title || data.reason || 'AI Integrity Violation Detected';

      addLifecycleToast('violation', {
        studentId: data.studentId,
        studentName: data.studentName || targetCandidate.name || 'Student',
        rollNo: data.rollNo || targetCandidate.rollNo,
        assessmentTitle,
        assessmentId,
        timestamp: data.timestamp || new Date().toISOString(),
        reason: formattedReason,
        violationType: data.eventType || 'AI_VIOLATION',
        severity: data.severity || 'warning',
        evidenceSnapshot: data.evidenceSnapshot,
        onSendWarning: () => {
          setCustomWarningReason(formattedReason);
          setWarningModalTarget(targetCandidate);
        },
        onStopExam: () => {
          setStopReason(`Exam stopped due to flagged proctoring violation: ${formattedReason}`);
          setStopModalTarget(targetCandidate);
        },
        onInspect: () => {
          setEnlargedCandidateId(data.studentId);
        },
      });
    };

    // Listen for AI violation alert notices for Admin / Trainer
    const unsubAiAlert = proctoringSocket.on('AI_VIOLATION_ALERT', (data: any) => {
      handleAiViolationNotice(data);
    });

    // Listen for incoming proctoring warnings (automated or manual)
    const unsubWarning = proctoringSocket.on('PROCTORING_WARNING', (data) => {
      if (data && data.studentId) {
        if (data.source !== 'manual') {
          handleAiViolationNotice(data);
        }
        upsertLiveCandidate({
          id: data.studentId,
          name: data.studentName || 'Student',
          assessmentId: data.assessmentId || assessmentId,
          sessionId: data.sessionId,
          activeWarningCount: data.warningCount || 1,
          latestSnapshot: data.evidenceSnapshot,
          latestEvent: {
            type: data.eventType || 'PROCTORING_WARNING',
            reason: data.message || data.title || data.reason || 'Proctoring violation',
            source: data.source || 'automated',
            timestamp: data.timestamp || new Date().toISOString(),
            severity: data.severity || 'warning',
          },
        });
      }
    });

    // Listen for warning acknowledged by student
    const unsubAck = proctoringSocket.on('WARNING_ACKNOWLEDGED', (data) => {
      if (data && data.studentId) {
        upsertLiveCandidate({
          id: data.studentId,
          name: data.studentName || 'Student',
          assessmentId: data.assessmentId || assessmentId,
          latestEvent: {
            type: 'WARNING_ACKNOWLEDGED',
            reason: 'Student acknowledged warning and returned to exam',
            source: 'automated',
            timestamp: new Date().toISOString(),
            severity: 'informational',
          },
        });
      }
    });

    // Listen for exam termination
    const unsubTerminated = proctoringSocket.on('EXAM_TERMINATED', (data) => {
      if (data && data.studentId) {
        addLifecycleToast('end', {
          studentId: data.studentId,
          studentName: data.studentName || 'Student',
          rollNo: data.rollNo,
          assessmentTitle,
          assessmentId: data.assessmentId || assessmentId,
          timestamp: data.terminatedAt || new Date().toISOString(),
          reason: data.reason || 'Examination terminated by Administrator',
        });
        upsertLiveCandidate({
          id: data.studentId,
          assessmentId: data.assessmentId || assessmentId,
          name: data.studentName || 'Student',
          status: 'terminated',
          cameraActive: false,
          micActive: false,
          latestEvent: {
            type: 'EXAM_TERMINATED',
            reason: data.reason || 'Terminated by Administrator',
            source: 'manual',
            timestamp: data.terminatedAt || new Date().toISOString(),
            severity: 'critical',
          },
        });
      }
    });

    // Listen for suppressed proctoring violation during cooldown
    const unsubSuppressed = proctoringSocket.on('PROCTORING_VIOLATION_SUPPRESSED', (data) => {
      if (data && data.studentId) {
        handleAiViolationNotice({
          ...data,
          message: `${data.violationType || 'Integrity violation'} detected by AI`,
        });
        upsertLiveCandidate({
          id: data.studentId,
          name: data.studentName || 'Student',
          assessmentId: data.assessmentId || assessmentId,
          latestEvent: {
            type: 'VIOLATION_SUPPRESSED',
            reason: `Violation suppressed: ${data.remainingCooldown || 0}s cooldown remaining (${data.violationType})`,
            source: 'automated',
            timestamp: data.timestamp || new Date().toISOString(),
            severity: 'informational',
          },
        });
      }
    });

    // Listen for three-strike auto-submitted examination
    const unsubAutoSubmit = proctoringSocket.on('EXAM_AUTO_SUBMITTED', (data) => {
      if (data && data.studentId) {
        addLifecycleToast('end', {
          studentId: data.studentId,
          studentName: data.studentName || 'Student',
          rollNo: data.rollNo,
          assessmentTitle,
          assessmentId: data.assessmentId || assessmentId,
          timestamp: data.submittedAt || new Date().toISOString(),
          reason: 'Auto-submitted after 3rd proctoring warning strike',
        });
        useProctoringStore.getState().removeLiveCandidate(data.studentId, assessmentId);
      }
    });

    // Periodic candidate list refresher
    const pollInterval = setInterval(() => {
      fetchActiveCandidates(assessmentId);
    }, 4000);

    return () => {
      unsubStream();
      unsubVideoFrame();
      unsubScreenFrame();
      unsubScreenStatus();
      unsubJoined();
      unsubStarted();
      unsubSubmitted();
      unsubExamSubmitted();
      unsubReady();
      unsubDisconnect();
      unsubReconnect();
      unsubAiAlert();
      unsubWarning();
      unsubAck();
      unsubTerminated();
      unsubSuppressed();
      unsubAutoSubmit();
      clearInterval(pollInterval);
    };
  }, [assessmentId, token]);

  // -------------------------------------------------------------
  // 2. CANDIDATES ROSTER & FILTERING
  // Strictly filters for candidates who are actively writing the exam
  // -------------------------------------------------------------
  const allExamCandidates = useMemo(() => {
    const list: ProctorParticipant[] = [];
    const seen = new Set<string>();
    const now = Date.now();

    // 1. From real participants state for this assessment (must be active with recent heartbeat)
    participants
      .filter((p) => {
        if (p.assessmentId !== assessmentId || p.id === user?.id) return false;
        if (
          p.status === 'submitted' ||
          p.status === 'completed' ||
          p.status === 'disconnected'
        ) {
          return false;
        }
        if (p.status === 'terminated') return true;
        const pingTime = new Date(p.lastPingAt || 0).getTime();
        const isFresh = !isNaN(pingTime) && pingTime > 0 && (now - pingTime) < 35000;
        return isFresh && (p.status === 'in_progress' || p.status === 'connected');
      })
      .forEach((p) => {
        if (!seen.has(p.id)) {
          seen.add(p.id);
          list.push(p);
        }
      });

    // 2. From sessions actively in progress (STRICT: Requires active fresh heartbeat < 35s)
    sessions
      .filter((s) => {
        if (s.assessmentId !== assessmentId || s.learnerId === user?.id) return false;
        if (s.status !== 'in_progress' || s.endedAt) return false;

        const latestEvTime = (s.events || []).reduce((max: number, ev: any) => {
          const t = (ev.createdAt || ev.timestamp) ? new Date(ev.createdAt || ev.timestamp).getTime() : (ev.clientTimestamp ? Number(ev.clientTimestamp) : 0);
          return t > max ? t : max;
        }, 0);
        const startedMs = s.startedAt ? new Date(s.startedAt).getTime() : 0;
        const pingTime = latestEvTime > 0 ? latestEvTime : startedMs;
        const isFresh = !isNaN(pingTime) && pingTime > 0 && (now - pingTime) < 35000;
        return isFresh;
      })
      .forEach((s) => {
        if (!seen.has(s.learnerId)) {
          seen.add(s.learnerId);
          const latestEvTime = (s.events || []).reduce((max: number, ev: any) => {
            const t = (ev.createdAt || ev.timestamp) ? new Date(ev.createdAt || ev.timestamp).getTime() : (ev.clientTimestamp ? Number(ev.clientTimestamp) : 0);
            return t > max ? t : max;
          }, 0);
          const lastPingIso = latestEvTime > 0 ? new Date(latestEvTime).toISOString() : (s.startedAt || new Date().toISOString());
          list.push({
            id: s.learnerId,
            name: s.learnerName,
            rollNo: (s as any).rollNo || getShortNumericId(s.learnerId),
            assessmentId: s.assessmentId,
            status: 'connected',
            cameraActive: s.activeWebcam ?? true,
            micActive: s.activeMic ?? true,
            audioLevel: 0.15,
            screenShareActive: s.activeScreenShare ?? false,
            tabFocused: s.isFullscreen ?? true,
            faceDetected: true,
            joinedAt: s.startedAt || new Date().toISOString(),
            lastPingAt: lastPingIso,
            activeWarningCount: s.warnings?.length || 0,
            sessionId: s.id,
          });
        }
      });

    return list;
  }, [participants, sessions, assessmentId, user?.id, heartbeatTick]);

  // Apply Search & Filters
  const filteredCandidates = useMemo(() => {
    return allExamCandidates.filter((c) => {
      // Search filter
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesName = c.name.toLowerCase().includes(q);
        const matchesId = c.id.toLowerCase().includes(q);
        const matchesRoll = c.rollNo?.toLowerCase().includes(q);
        if (!matchesName && !matchesId && !matchesRoll) return false;
      }

      // Mode filter
      switch (filterMode) {
        case 'live':
          return c.status === 'connected' && c.cameraActive;
        case 'warnings':
          return c.activeWarningCount > 0;
        case 'critical':
          return c.activeWarningCount >= 3 || c.latestEvent?.severity === 'critical';
        case 'manual':
          return c.latestEvent?.source === 'manual';
        case 'automated':
          return c.latestEvent?.source === 'automated';
        case 'terminated':
          return c.status === 'terminated';
        case 'pending':
          return c.status === 'reconnecting' || c.status === 'disconnected';
        default:
          return true;
      }
    });
  }, [allExamCandidates, searchQuery, filterMode]);

  // Selected Candidate for Enlarged / Zoom View
  const enlargedCandidate = useMemo(() => {
    if (!enlargedCandidateId) return null;
    return allExamCandidates.find((c) => c.id === enlargedCandidateId) || null;
  }, [allExamCandidates, enlargedCandidateId]);

  // -------------------------------------------------------------
  // 3. ADMIN ACTION HANDLERS
  // -------------------------------------------------------------
  const handleOpenManualWarning = (candidate: ProctorParticipant, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setWarningModalTarget(candidate);
    setCustomWarningReason('Suspicious eye gaze or movement detected. Please face the screen directly.');
  };

  const handleSendManualWarning = async () => {
    if (!warningModalTarget) return;
    setIsSubmittingWarning(true);
    try {
      const sessionId = warningModalTarget.sessionId || `session-${warningModalTarget.id}`;
      const restOk = await sendManualCandidateWarning(
        sessionId,
        warningModalTarget.id,
        assessmentId,
        customWarningReason,
        warningModalTarget.rollNo
      );

      // Only emit socket directly if REST dispatch failed (REST controller already calls socketServer.issueManualWarning)
      if (!restOk) {
        proctoringSocket.emit('MANUAL_WARNING', {
          assessmentId,
          studentId: warningModalTarget.id,
          rollNo: warningModalTarget.rollNo,
          sessionId,
          reason: customWarningReason,
        });
      }

      setWarningModalTarget(null);
    } catch (err: any) {
      console.warn('Failed to issue manual warning:', err);
    } finally {
      setIsSubmittingWarning(false);
    }
  };

  const handleOpenStopExam = (candidate: ProctorParticipant, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setStopModalTarget(candidate);
    setStopReason('Unauthorized mobile phone usage during examination.');
  };

  const handleConfirmStopExam = async () => {
    if (!stopModalTarget) return;
    setIsSubmittingStop(true);
    try {
      const sessionId = stopModalTarget.sessionId || `session-${stopModalTarget.id}`;
      const restOk = await forceStopCandidateExam(
        sessionId,
        stopModalTarget.id,
        assessmentId,
        stopReason,
        stopModalTarget.rollNo
      );

      // Emit via real-time proctoring socket if REST failed or to notify room immediately
      if (!restOk) {
        proctoringSocket.emit('ADMIN_FORCE_STOP', {
          assessmentId,
          studentId: stopModalTarget.id,
          rollNo: stopModalTarget.rollNo,
          studentName: stopModalTarget.name,
          sessionId,
          reason: stopReason,
        });
      }

      setStopModalTarget(null);
      if (enlargedCandidateId === stopModalTarget.id) {
        setEnlargedCandidateId(null);
      }
    } catch (err: any) {
      console.warn('Failed to stop exam:', err);
    } finally {
      setIsSubmittingStop(false);
    }
  };

  // Helper to calculate exam duration in minutes
  const getExamDuration = (joinedAt?: string) => {
    if (!joinedAt) return '0m';
    const joined = new Date(joinedAt).getTime();
    if (isNaN(joined)) return '0m';
    const mins = Math.max(0, Math.floor((Date.now() - joined) / 60000));
    return `${mins}m`;
  };

  // Grid style based on density
  const gridColumns = useMemo(() => {
    switch (gridDensity) {
      case 'compact':
        return 'repeat(auto-fill, minmax(240px, 1fr))';
      case 'large':
        return 'repeat(auto-fill, minmax(420px, 1fr))';
      default:
        return 'repeat(auto-fill, minmax(320px, 1fr))';
    }
  }, [gridDensity]);

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '18px',
        background: 'var(--bg-main)',
        minHeight: '600px',
      }}
    >
      {/* ------------------------------------------------------------- */}
      {/* HEADER CONTROLS & LIVE TELEMETRY BAR                          */}
      {/* ------------------------------------------------------------- */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '14px',
          background: 'var(--bg-card)',
          padding: '16px 20px',
          borderRadius: 'var(--radius-lg)',
          border: '1px solid var(--border-subtle)',
          boxShadow: '0 4px 20px rgba(0, 0, 0, 0.25)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div
            style={{
              width: '42px',
              height: '42px',
              borderRadius: '12px',
              background: 'linear-gradient(135deg, #2563EB 0%, #EC4899 100%)',
              color: '#fff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 4px 12px rgba(37, 99, 235, 0.35)',
            }}
          >
            <Video size={22} />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <h2 style={{ fontSize: '1.25rem', fontWeight: 800, margin: 0, color: 'var(--text-main)' }}>
                {_ts('live_admin_proctoring_wall_1bf7e8')}
              </h2>
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '3px 8px',
                  borderRadius: '12px',
                  background: 'rgba(16, 185, 129, 0.15)',
                  border: '1px solid rgba(16, 185, 129, 0.3)',
                  color: '#10b981',
                  fontSize: '0.72rem',
                  fontWeight: 700,
                  textTransform: 'uppercase',
                }}
              >
                <span
                  style={{
                    width: '7px',
                    height: '7px',
                    borderRadius: '50%',
                    background: '#10b981',
                    boxShadow: '0 0 8px #10b981',
                    display: 'inline-block',
                  }}
                />
                {_ts('live_webrtc_wall_ecf869')}
              </span>
            </div>
            <p className="text-secondary text-xs" style={{ margin: '2px 0 0 0' }}>
              {_ts('monitoring_candidate_video_strea_ab9b53')} <strong style={{ color: 'var(--text-main)' }}>{assessmentTitle}</strong>
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          {/* Policy Interval / Supervised Mode Badge */}
          <div
            style={{
              padding: '6px 12px',
              borderRadius: '8px',
              background: isSupervisedAssessment ? 'rgba(99, 102, 241, 0.1)' : 'rgba(245, 158, 11, 0.1)',
              border: `1px solid ${isSupervisedAssessment ? 'rgba(99, 102, 241, 0.3)' : 'rgba(245, 158, 11, 0.3)'}`,
              fontSize: '0.78rem',
              fontWeight: 700,
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              color: isSupervisedAssessment ? 'var(--primary)' : '#F59E0B',
            }}
          >
            {isSupervisedAssessment ? <Shield size={13} color="var(--primary)" /> : <AlertTriangle size={13} />}
            <span>
              {isSupervisedAssessment
                ? _ts('supervised_real_time_telemetry_p_bc5b99')
                : _ts('policy_3_strikes_auto_submit_c5414b')}
            </span>
          </div>

          {/* Candidates Count Pill */}
          <div
            style={{
              padding: '6px 14px',
              borderRadius: '8px',
              background: 'var(--bg-input)',
              border: '1px solid var(--border-subtle)',
              fontSize: '0.8rem',
              fontWeight: 700,
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              color: 'var(--text-main)',
            }}
          >
            <Users size={14} color="#3b82f6" />
            <span>{_ts('connected_candidates_8f533a')} <strong>{filteredCandidates.length}</strong></span>
          </div>

          {/* Density Toggles */}
          <div style={{ display: 'flex', background: 'var(--bg-input)', borderRadius: '6px', padding: '2px', border: '1px solid var(--border-subtle)' }}>
            <button
              type="button"
              className={`btn btn-xs ${gridDensity === 'compact' ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => setGridDensity('compact')}
              title={_ts('compact_view_e1dcdc')}
              style={{ fontSize: '0.72rem', padding: '4px 8px' }}
            >
              {_ts('compact_b1fe2c')}
            </button>
            <button
              type="button"
              className={`btn btn-xs ${gridDensity === 'standard' ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => setGridDensity('standard')}
              title={_ts('standard_view_94a59c')}
              style={{ fontSize: '0.72rem', padding: '4px 8px' }}
            >
              {_ts('standard_eb6d8a')}
            </button>
            <button
              type="button"
              className={`btn btn-xs ${gridDensity === 'large' ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => setGridDensity('large')}
              title={_ts('large_view_ca8848')}
              style={{ fontSize: '0.72rem', padding: '4px 8px' }}
            >
              {_ts('large_3a69b3')}
            </button>
          </div>

          {/* Refresh Candidates */}
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => fetchActiveCandidates(assessmentId)}
            title={_ts('refresh_candidate_feeds_ceecf3')}
            style={{ fontSize: '0.78rem', gap: '6px' }}
          >
            <RefreshCw size={13} />
            {_ts('refresh_63a6a8')}
          </button>

          {onClose && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={onClose}
              title={_ts('close_proctor_wall_233207')}
            >
              <X size={18} />
            </button>
          )}
        </div>
      </div>

      {/* ------------------------------------------------------------- */}
      {/* FILTER BAR & REAL-TIME SEARCH                                 */}
      {/* ------------------------------------------------------------- */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '12px',
          background: 'var(--bg-card)',
          padding: '12px 18px',
          borderRadius: 'var(--radius-md)',
          border: '1px solid var(--border-subtle)',
        }}
      >
        {/* Search */}
        <div style={{ position: 'relative', flex: '1 1 240px', maxWidth: '340px' }}>
          <Search size={15} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
          <input
            type="text"
            placeholder={_ts('search_candidate_name_or_id_b71ea9')}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            style={{
              width: '100%',
              paddingLeft: '32px',
              paddingRight: '12px',
              height: '34px',
              fontSize: '0.8rem',
              borderRadius: '6px',
              border: '1px solid var(--border-subtle)',
              background: 'var(--bg-input)',
              color: 'var(--text-main)',
            }}
          />
        </div>

        {/* Filter Pills */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
          <button
            type="button"
            className={`btn btn-xs ${filterMode === 'all' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setFilterMode('all')}
            style={{ fontSize: '0.75rem', fontWeight: 600 }}
          >
            {_ts('all_candidates_dbc335')}{allExamCandidates.length})
          </button>
          <button
            type="button"
            className={`btn btn-xs ${filterMode === 'live' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setFilterMode('live')}
            style={{ fontSize: '0.75rem', fontWeight: 600 }}
          >
            {_ts('live_video_f448cd')}{allExamCandidates.filter((c) => c.status === 'connected' && c.cameraActive).length})
          </button>
          <button
            type="button"
            className={`btn btn-xs ${filterMode === 'warnings' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setFilterMode('warnings')}
            style={{ fontSize: '0.75rem', fontWeight: 600, color: filterMode !== 'warnings' ? '#f59e0b' : undefined }}
          >
            {_ts('active_warnings_0479a1')}{allExamCandidates.filter((c) => c.activeWarningCount > 0).length})
          </button>
          <button
            type="button"
            className={`btn btn-xs ${filterMode === 'critical' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setFilterMode('critical')}
            style={{ fontSize: '0.75rem', fontWeight: 600, color: filterMode !== 'critical' ? '#ef4444' : undefined }}
          >
            {_ts('critical_flags_d8f61a')}{allExamCandidates.filter((c) => c.activeWarningCount >= 3 || c.latestEvent?.severity === 'critical').length})
          </button>
          <button
            type="button"
            className={`btn btn-xs ${filterMode === 'manual' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setFilterMode('manual')}
            style={{ fontSize: '0.75rem', fontWeight: 600 }}
          >
            {_ts('manual_flags_1268b5')}{allExamCandidates.filter((c) => c.latestEvent?.source === 'manual').length})
          </button>
          <button
            type="button"
            className={`btn btn-xs ${filterMode === 'automated' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setFilterMode('automated')}
            style={{ fontSize: '0.75rem', fontWeight: 600 }}
          >
            {_ts('automated_events_0d5c95')}{allExamCandidates.filter((c) => c.latestEvent?.source === 'automated').length})
          </button>
          <button
            type="button"
            className={`btn btn-xs ${filterMode === 'terminated' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setFilterMode('terminated')}
            style={{ fontSize: '0.75rem', fontWeight: 600, color: filterMode !== 'terminated' ? '#94a3b8' : undefined }}
          >
            {_ts('terminated_798ae8')}{allExamCandidates.filter((c) => c.status === 'terminated').length})
          </button>
        </div>
      </div>

      {/* ------------------------------------------------------------- */}
      {/* CANDIDATE VIDEO GRID                                          */}
      {/* ------------------------------------------------------------- */}
      {filteredCandidates.length === 0 ? (
        <div
          style={{
            padding: '60px 20px',
            textAlign: 'center',
            background: 'var(--bg-card)',
            borderRadius: 'var(--radius-lg)',
            border: '1px solid var(--border-subtle)',
          }}
        >
          <Camera size={44} color="#64748b" style={{ margin: '0 auto 14px', opacity: 0.7 }} />
          <h3 style={{ fontSize: '1.1rem', fontWeight: 800, margin: '0 0 6px 0', color: '#f8fafc' }}>
            {_ts('no_students_currently_writing_ex_beffa6')}
          </h3>
          <p className="text-secondary text-xs" style={{ maxWidth: '460px', margin: '0 auto', lineHeight: 1.5 }}>
            {_ts('candidates_will_automatically_re_13c791')} <strong>{_ts('start_assessment_a61255')}</strong>{_ts('and_will_disappear_immediately_u_8ebddc')}
          </p>
        </div>
      ) : (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: gridColumns,
            gap: '16px',
          }}
        >
          {filteredCandidates.map((candidate) => {
            const isLive = candidate.status === 'connected' && candidate.cameraActive;
            const isTerminated = candidate.status === 'terminated';
            const warningCount = candidate.activeWarningCount || 0;
            const isCritical = warningCount >= 3 || candidate.latestEvent?.severity === 'critical';
            const isSuspicious = warningCount > 0 && !isCritical;
            const duration = getExamDuration(candidate.joinedAt);

            // Border styling based on proctor status
            const borderColor = isTerminated
              ? '#6b7280'
              : isCritical
              ? '#ef4444'
              : isSuspicious
              ? '#f59e0b'
              : isLive
              ? 'rgba(16, 185, 129, 0.4)'
              : 'var(--border-subtle)';

            return (
              <div
                key={candidate.id}
                style={{
                  background: 'var(--bg-card)',
                  borderRadius: 'var(--radius-md)',
                  border: `2px solid ${borderColor}`,
                  overflow: 'hidden',
                  display: 'flex',
                  flexDirection: 'column',
                  boxShadow: isCritical
                    ? '0 0 16px rgba(239, 68, 68, 0.25)'
                    : isSuspicious
                    ? '0 0 12px rgba(245, 158, 11, 0.2)'
                    : '0 2px 10px rgba(0, 0, 0, 0.2)',
                  transition: 'all 0.2s ease',
                  position: 'relative',
                }}
              >
                {/* VIDEO CONTAINER */}
                <div
                  style={{
                    position: 'relative',
                    aspectRatio: '16/9',
                    background: '#090c15',
                    cursor: 'pointer',
                  }}
                  onClick={() => setEnlargedCandidateId(candidate.id)}
                >
                  {cardViewModes[candidate.id] === 'screen' ? (
                    candidate.latestScreenSnapshot ? (
                      <img
                        src={candidate.latestScreenSnapshot}
                        alt={`Screen Share: ${candidate.name}`}
                        style={{
                          width: '100%',
                          height: '100%',
                          objectFit: 'contain',
                          display: 'block',
                          backgroundColor: '#0a0d14',
                        }}
                      />
                    ) : (
                      <div
                        style={{
                          width: '100%',
                          height: '100%',
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '8px',
                          color: '#94a3b8',
                          background: '#0a0d14',
                        }}
                      >
                        <Monitor size={28} color="#38bdf8" />
                        <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#e2e8f0' }}>
                          {candidate.screenShareActive ? _ts('syncing_live_screen_923cb6') : _ts('screen_share_offline_687944')}
                        </span>
                        <span style={{ fontSize: '0.68rem', color: '#64748b' }}>
                          {_ts('continuous_screen_capture_active_97f98f')}
                        </span>
                      </div>
                    )
                  ) : (
                    <CandidateLiveVideoTile
                      stream={candidate.remoteStream}
                      snapshotFallback={candidate.latestSnapshot}
                      videoUrl={candidate.latestVideoUrl}
                      name={candidate.name}
                      status={candidate.status}
                      cameraActive={candidate.cameraActive}
                    />
                  )}

                  {/* TOP OVERLAYS: Connection status + Left-corner Warning/Activity Badge, Screen toggle & Enlarge button */}
                  <div
                    style={{
                      position: 'absolute',
                      top: '8px',
                      left: '8px',
                      right: '8px',
                      display: 'flex',
                      alignItems: 'flex-start',
                      justifyContent: 'space-between',
                      gap: '6px',
                      pointerEvents: 'none',
                    }}
                  >
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '4px', maxWidth: '64%' }}>
                      {/* Live connection badge */}
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '5px',
                          padding: '2px 7px',
                          borderRadius: '4px',
                          background: 'rgba(0, 0, 0, 0.75)',
                          fontSize: '0.68rem',
                          fontWeight: 700,
                          color: isTerminated
                            ? '#ef4444'
                            : cardViewModes[candidate.id] === 'screen'
                            ? candidate.screenShareActive ? '#10b981' : '#f59e0b'
                            : candidate.remoteStream && candidate.remoteStream.getVideoTracks().some((t) => t.readyState === 'live')
                            ? '#10b981'
                            : candidate.latestSnapshot
                            ? '#38bdf8'
                            : isLive
                            ? '#10b981'
                            : '#f59e0b',
                          backdropFilter: 'blur(4px)',
                        }}
                      >
                        <span
                          style={{
                            width: '6px',
                            height: '6px',
                            borderRadius: '50%',
                            background: isTerminated
                              ? '#ef4444'
                              : cardViewModes[candidate.id] === 'screen'
                              ? candidate.screenShareActive ? '#10b981' : '#f59e0b'
                              : candidate.remoteStream && candidate.remoteStream.getVideoTracks().some((t) => t.readyState === 'live')
                              ? '#10b981'
                              : candidate.latestSnapshot
                              ? '#38bdf8'
                              : isLive
                              ? '#10b981'
                              : '#f59e0b',
                            boxShadow: isTerminated ? 'none' : '0 0 6px currentColor',
                          }}
                        />
                        {isTerminated
                          ? _ts('terminated_fba9c4')
                          : cardViewModes[candidate.id] === 'screen'
                          ? candidate.screenShareActive ? 'Live Screen' : 'Screen Paused'
                          : candidate.remoteStream && candidate.remoteStream.getVideoTracks().some((t) => t.readyState === 'live')
                          ? 'Live WebRTC'
                          : candidate.latestSnapshot
                          ? 'Live Frame'
                          : isLive
                          ? 'Live Stream'
                          : 'Reconnecting'}
                      </span>

                      {/* Left-corner small warning symbol + live student activity indicator */}
                      {(() => {
                        const rawEvent = `${candidate.latestEvent?.type || ''} ${candidate.latestEvent?.reason || ''}`.toLowerCase();
                        const isPositiveMatch = /biometric similarity.*\(match\)/i.test(rawEvent);
                        let activityLabel = '';
                        if (candidate.tabFocused === false) {
                          activityLabel = 'Tab Switched';
                        } else if (candidate.faceVerificationStatus === 'MISMATCH') {
                          activityLabel = 'Face Mismatch';
                        } else if ((candidate.faceVerificationStatus as string) === 'ABSENT' || candidate.faceVerificationStatus === 'no_face') {
                          activityLabel = 'No Face';
                        } else if (candidate.latestEvent && !isPositiveMatch) {
                          if (rawEvent.includes('phone') || rawEvent.includes('mobile')) activityLabel = 'Phone Detected';
                          else if (rawEvent.includes('fullscreen')) activityLabel = 'Fullscreen Exit';
                          else if (rawEvent.includes('tab')) activityLabel = 'Tab Switched';
                          else if (rawEvent.includes('multiple') || rawEvent.includes('person')) activityLabel = 'Multiple Faces';
                          else if (rawEvent.includes('gaze') || rawEvent.includes('looking') || rawEvent.includes('head')) activityLabel = 'Looking Away';
                          else if (rawEvent.includes('audio') || rawEvent.includes('speech') || rawEvent.includes('voice')) activityLabel = 'Speech / Audio';
                          else {
                            const clean = candidate.latestEvent.reason.trim();
                            activityLabel = clean.length > 22 ? `${clean.slice(0, 20)}...` : clean;
                          }
                        }

                        if (!activityLabel && warningCount === 0) return null;
                        const labelText = activityLabel || 'Warning Flagged';
                        const badgeBg = isCritical ? 'rgba(220, 38, 38, 0.92)' : 'rgba(217, 119, 6, 0.92)';

                        return (
                          <span
                            title={`${warningCount} Warning(s) — ${candidate.latestEvent?.reason || labelText}`}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              padding: '2px 7px',
                              borderRadius: '4px',
                              background: badgeBg,
                              border: '1px solid rgba(255, 255, 255, 0.25)',
                              color: '#ffffff',
                              fontSize: '0.65rem',
                              fontWeight: 800,
                              lineHeight: 1.2,
                              boxShadow: '0 2px 8px rgba(0, 0, 0, 0.45)',
                              maxWidth: '100%',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            <AlertTriangle size={11} style={{ flexShrink: 0 }} />
                            <span>{warningCount > 0 ? `${warningCount}W · ` : ''}{labelText}</span>
                          </span>
                        );
                      })()}
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', pointerEvents: 'auto' }}>
                      {/* View mode switcher: Webcam vs Screen Share */}
                      {(candidate.latestScreenSnapshot || candidate.screenShareActive) && (
                        <div style={{ display: 'flex', gap: '2px', background: 'rgba(0,0,0,0.7)', padding: '2px', borderRadius: '4px', backdropFilter: 'blur(4px)' }}>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setCardViewModes((prev) => ({ ...prev, [candidate.id]: 'camera' }));
                            }}
                            style={{
                              background: (!cardViewModes[candidate.id] || cardViewModes[candidate.id] === 'camera') ? '#2563eb' : 'transparent',
                              border: 'none',
                              borderRadius: '3px',
                              color: '#fff',
                              padding: '2px 5px',
                              fontSize: '0.62rem',
                              fontWeight: 700,
                              display: 'flex',
                              alignItems: 'center',
                              gap: '3px',
                              cursor: 'pointer',
                            }}
                            title={_ts('switch_to_camera_view_4a6936')}
                          >
                            <Camera size={10} /> {_ts('cam_7c4fbc')}
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setCardViewModes((prev) => ({ ...prev, [candidate.id]: 'screen' }));
                            }}
                            style={{
                              background: cardViewModes[candidate.id] === 'screen' ? '#10b981' : 'transparent',
                              border: 'none',
                              borderRadius: '3px',
                              color: '#fff',
                              padding: '2px 5px',
                              fontSize: '0.62rem',
                              fontWeight: 700,
                              display: 'flex',
                              alignItems: 'center',
                              gap: '3px',
                              cursor: 'pointer',
                            }}
                            title={_ts('switch_to_screen_share_view_f41afe')}
                          >
                            <Monitor size={10} /> {_ts('screen_2fc335')}
                          </button>
                        </div>
                      )}

                      {/* Enlarge button */}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setEnlargedCandidateId(candidate.id);
                        }}
                        style={{
                          pointerEvents: 'auto',
                          background: 'rgba(0, 0, 0, 0.65)',
                          border: '1px solid rgba(255, 255, 255, 0.2)',
                          color: '#fff',
                          borderRadius: '4px',
                          padding: '3px 6px',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '4px',
                          fontSize: '0.68rem',
                          cursor: 'pointer',
                          backdropFilter: 'blur(4px)',
                        }}
                      >
                        <Maximize2 size={11} />
                        {_ts('enlarge_fe0475')}
                      </button>
                    </div>
                  </div>

                  {/* BOTTOM OVERLAYS: Mic & Duration */}
                  <div
                    style={{
                      position: 'absolute',
                      bottom: '6px',
                      left: '8px',
                      right: '8px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      pointerEvents: 'none',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      {/* Audio Level Indicator */}
                      <div
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                          background: 'rgba(0, 0, 0, 0.7)',
                          padding: '2px 6px',
                          borderRadius: '4px',
                          fontSize: '0.65rem',
                          color: candidate.micActive ? '#10b981' : '#ef4444',
                        }}
                      >
                        {candidate.micActive ? <Mic size={10} /> : <MicOff size={10} />}
                        {/* Audio VU meter level bar */}
                        <div
                          style={{
                            width: '24px',
                            height: '5px',
                            background: 'rgba(255, 255, 255, 0.2)',
                            borderRadius: '2px',
                            overflow: 'hidden',
                          }}
                        >
                          <div
                            style={{
                              width: `${Math.min(100, Math.round((candidate.audioLevel || 0.1) * 100))}%`,
                              height: '100%',
                              background: '#10b981',
                              transition: 'width 0.1s linear',
                            }}
                          />
                        </div>
                      </div>

                      {/* Face verification badge */}
                      <span
                        style={{
                          background: 'rgba(0, 0, 0, 0.7)',
                          padding: '2px 6px',
                          borderRadius: '4px',
                          fontSize: '0.62rem',
                          fontWeight: 700,
                          color:
                            candidate.faceVerificationStatus === 'MATCH'
                              ? '#10b981'
                              : candidate.faceVerificationStatus === 'MISMATCH'
                              ? '#ef4444'
                              : (candidate.faceVerificationStatus as string) === 'ABSENT' || candidate.faceVerificationStatus === 'no_face'
                              ? '#f59e0b'
                              : '#60a5fa',
                        }}
                      >
                        {candidate.faceVerificationStatus === 'MATCH'
                          ? `MATCH ${Math.round((candidate.similarityScore || 0.92) * 100)}%`
                          : candidate.faceVerificationStatus === 'MISMATCH'
                          ? `MISMATCH ${Math.round((candidate.similarityScore || 0.25) * 100)}%`
                          : candidate.faceVerificationStatus || 'SCANNING'}
                      </span>
                    </div>

                    <span
                      style={{
                        background: 'rgba(0, 0, 0, 0.7)',
                        padding: '2px 6px',
                        borderRadius: '4px',
                        fontSize: '0.65rem',
                        fontWeight: 600,
                        color: 'rgba(255, 255, 255, 0.85)',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '3px',
                      }}
                    >
                      <Clock size={9} />
                      {duration}
                    </span>
                  </div>
                </div>

                {/* TILE DETAILS & EVENT STATUS */}
                <div style={{ padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {/* Candidate Name & ID */}
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                    <div style={{ minWidth: 0 }}>
                      <div
                        style={{
                          fontWeight: 800,
                          fontSize: '0.92rem',
                          color: 'var(--text-main)',
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                      >
                        {candidate.name}
                      </div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                        {_ts('id_e0f0b0')} {getShortNumericId(candidate.rollNo || candidate.id)} • {assessmentTitle}
                      </div>
                    </div>

                    {/* Warning Count Badge */}
                    <div
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        padding: '3px 8px',
                        borderRadius: '12px',
                        fontSize: '0.72rem',
                        fontWeight: 800,
                        background: isCritical
                          ? 'rgba(239, 68, 68, 0.15)'
                          : isSuspicious
                          ? 'rgba(245, 158, 11, 0.15)'
                          : 'rgba(16, 185, 129, 0.12)',
                        color: isCritical
                          ? '#ef4444'
                          : isSuspicious
                          ? '#f59e0b'
                          : '#10b981',
                        border: `1px solid ${
                          isCritical
                            ? 'rgba(239, 68, 68, 0.35)'
                            : isSuspicious
                            ? 'rgba(245, 158, 11, 0.35)'
                            : 'rgba(16, 185, 129, 0.25)'
                        }`,
                        flexShrink: 0,
                      }}
                      title={_ts('proctoring_warning_strikes_inves_c1596f')}
                    >
                      <AlertTriangle size={11} />
                      {warningCount} {warningCount === 1 ? _ts('warning_0eaadb') : _ts('warnings_e17fdb')}
                    </div>
                  </div>

                  {/* Latest Proctoring Event / Indicator */}
                  {candidate.latestEvent ? (
                    <div
                      style={{
                        background:
                          candidate.latestEvent.severity === 'critical'
                            ? 'rgba(239, 68, 68, 0.08)'
                            : candidate.latestEvent.source === 'manual'
                            ? 'rgba(99, 102, 241, 0.08)'
                            : 'rgba(245, 158, 11, 0.08)',
                        border: `1px solid ${
                          candidate.latestEvent.severity === 'critical'
                            ? 'rgba(239, 68, 68, 0.3)'
                            : candidate.latestEvent.source === 'manual'
                            ? 'rgba(99, 102, 241, 0.3)'
                            : 'rgba(245, 158, 11, 0.3)'
                        }`,
                        borderRadius: '6px',
                        padding: '6px 8px',
                        fontSize: '0.72rem',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '2px',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <span
                          style={{
                            fontWeight: 700,
                            color:
                              candidate.latestEvent.severity === 'critical'
                                ? '#ef4444'
                                : candidate.latestEvent.source === 'manual'
                                ? '#818cf8'
                                : '#f59e0b',
                            textTransform: 'uppercase',
                            fontSize: '0.62rem',
                          }}
                        >
                          {candidate.latestEvent.source === 'manual' ? _ts('admin_manual_warning_fdca6c') : _ts('automated_ai_event_d7064d')}
                        </span>
                        <span style={{ fontSize: '0.62rem', color: 'var(--text-muted)' }}>
                          {new Date(candidate.latestEvent.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                        </span>
                      </div>
                      <div style={{ color: 'var(--text-main)', lineHeight: 1.3, fontWeight: 500 }}>
                        {candidate.latestEvent.reason}
                      </div>
                    </div>
                  ) : (
                    <div
                      style={{
                        padding: '6px 8px',
                        borderRadius: '6px',
                        background: 'var(--bg-input)',
                        fontSize: '0.72rem',
                        color: 'var(--text-muted)',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '6px',
                      }}
                    >
                      <ShieldCheck size={13} color="#10b981" />
                      {_ts('candidate_activity_normal_zero_a_9c6a60')}
                    </div>
                  )}

                  {/* ACTION CONTROLS: Issue Warning & Stop Exam */}
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: '1fr 1fr',
                      gap: '8px',
                      marginTop: '4px',
                      paddingTop: '8px',
                      borderTop: '1px solid var(--border-subtle)',
                    }}
                  >
                    <button
                      type="button"
                      className="btn btn-secondary btn-xs"
                      onClick={(e) => handleOpenManualWarning(candidate, e)}
                      disabled={isTerminated}
                      style={{
                        fontSize: '0.74rem',
                        fontWeight: 700,
                        gap: '4px',
                        justifyContent: 'center',
                        padding: '6px 0',
                      }}
                    >
                      <Send size={12} />
                      {_ts('send_warning_popup_dd70dc')}
                    </button>

                    <button
                      type="button"
                      className="btn btn-danger btn-xs"
                      onClick={(e) => handleOpenStopExam(candidate, e)}
                      disabled={isTerminated}
                      style={{
                        fontSize: '0.74rem',
                        fontWeight: 700,
                        gap: '4px',
                        justifyContent: 'center',
                        padding: '6px 0',
                        background: isTerminated ? '#6b7280' : undefined,
                      }}
                    >
                      <UserX size={12} />
                      {isTerminated ? _ts('exam_submitted_5abd19') : _ts('stop_submit_exam_f47de1')}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ------------------------------------------------------------- */}
      {/* MODAL 1: ENLARGED / ZOOM CANDIDATE INSPECTOR MODAL            */}
      {/* ------------------------------------------------------------- */}
      {enlargedCandidate && (
        <div className="modal-overlay" onClick={() => setEnlargedCandidateId(null)}>
          <div
            className="modal-card"
            style={{ maxWidth: '840px', width: '95%' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <Video size={20} color="#3b82f6" />
                <h3 style={{ fontSize: '1.15rem', margin: 0, fontWeight: 800 }}>
                  {_ts('candidate_live_stream_inspector_561d31')} {enlargedCandidate.name} {_ts('id_816c02')} {getShortNumericId(enlargedCandidate.rollNo || enlargedCandidate.id)})
                </h3>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setEnlargedCandidateId(null)}
              >
                <X size={18} />
              </button>
            </div>

            <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              {/* Stream Selector: Camera vs Screen Share */}
              <div style={{ display: 'flex', gap: '8px', borderBottom: '1px solid var(--border-subtle)', paddingBottom: '10px' }}>
                <button
                  type="button"
                  className={`btn btn-sm ${enlargedViewTab === 'camera' ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={() => setEnlargedViewTab('camera')}
                  style={{ gap: '6px' }}
                >
                  <Camera size={14} /> {_ts('live_camera_feed_8adcbd')}
                </button>
                <button
                  type="button"
                  className={`btn btn-sm ${enlargedViewTab === 'screen' ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={() => setEnlargedViewTab('screen')}
                  style={{ gap: '6px' }}
                >
                  <Monitor size={14} /> {_ts('live_screen_share_74c97e')}
                  <span
                    style={{
                      width: '8px',
                      height: '8px',
                      borderRadius: '50%',
                      background: enlargedCandidate.screenShareActive ? '#10b981' : '#f59e0b',
                      boxShadow: enlargedCandidate.screenShareActive ? '0 0 6px #10b981' : 'none',
                    }}
                  />
                </button>
              </div>

              {/* High-res Video Stream / Screen Stream */}
              <div
                style={{
                  position: 'relative',
                  aspectRatio: '16/9',
                  background: '#040711',
                  borderRadius: 'var(--radius-md)',
                  overflow: 'hidden',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                {enlargedViewTab === 'screen' ? (
                  enlargedCandidate.latestScreenSnapshot ? (
                    <img
                      src={enlargedCandidate.latestScreenSnapshot}
                      alt={`Live Screen: ${enlargedCandidate.name}`}
                      style={{
                        width: '100%',
                        height: '100%',
                        objectFit: 'contain',
                        display: 'block',
                        backgroundColor: '#040711',
                      }}
                    />
                  ) : (
                    <div
                      style={{
                        width: '100%',
                        height: '100%',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '12px',
                        color: '#94a3b8',
                      }}
                    >
                      <Monitor size={44} color="#38bdf8" />
                      <div style={{ fontSize: '1rem', fontWeight: 700, color: '#e2e8f0' }}>
                        {enlargedCandidate.screenShareActive ? _ts('establishing_live_screen_capture_361e63') : _ts('screen_sharing_is_currently_inac_4c408b')}
                      </div>
                      <div style={{ fontSize: '0.78rem', color: '#64748b', maxWidth: '380px', textAlign: 'center' }}>
                        {enlargedCandidate.screenShareActive
                          ? _ts('waiting_for_display_media_frames_00eaf4')
                          : _ts('student_has_not_enabled_screen_s_00d841')}
                      </div>
                    </div>
                  )
                ) : (
                  <CandidateLiveVideoTile
                    stream={enlargedCandidate.remoteStream}
                    snapshotFallback={enlargedCandidate.latestSnapshot}
                    videoUrl={enlargedCandidate.latestVideoUrl}
                    name={enlargedCandidate.name}
                    status={enlargedCandidate.status}
                    cameraActive={enlargedCandidate.cameraActive}
                  />
                )}

                <div
                  style={{
                    position: 'absolute',
                    bottom: '10px',
                    left: '12px',
                    background: 'rgba(0,0,0,0.75)',
                    padding: '4px 10px',
                    borderRadius: '6px',
                    fontSize: '0.78rem',
                    color: '#fff',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '12px',
                  }}
                >
                  <span style={{ color: '#10b981', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#10b981' }} />
                    {enlargedViewTab === 'screen' ? _ts('live_screen_stream_27c5f6') : _ts('live_camera_stream_ae7960')}
                  </span>
                  <span>{_ts('face_status_e71d79')} <strong>{enlargedCandidate.faceVerificationStatus || 'SCANNING'}</strong></span>
                  <span>{_ts('audio_level_80853c')} <strong>{Math.round((enlargedCandidate.audioLevel || 0.1) * 100)}%</strong></span>
                  <span>{_ts('screen_sharing_555c77')} <strong style={{ color: enlargedCandidate.screenShareActive ? '#10b981' : '#f59e0b' }}>{enlargedCandidate.screenShareActive ? _ts('active_4d3d76') : _ts('offline_8d9da4')}</strong></span>
                </div>
              </div>

              {/* Candidate Metadata Grid */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                  gap: '12px',
                  background: 'var(--bg-input)',
                  padding: '14px',
                  borderRadius: 'var(--radius-md)',
                  fontSize: '0.8rem',
                }}
              >
                <div>
                  <div className="text-muted text-xs font-semibold">{_ts('student_id_d40041')}</div>
                  <div style={{ fontWeight: 700, marginTop: '2px' }}>{getShortNumericId(enlargedCandidate.rollNo || enlargedCandidate.id)}</div>
                </div>
                <div>
                  <div className="text-muted text-xs font-semibold">{_ts('examination_duration_1514fe')}</div>
                  <div style={{ fontWeight: 700, marginTop: '2px' }}>{getExamDuration(enlargedCandidate.joinedAt)}</div>
                </div>
                <div>
                  <div className="text-muted text-xs font-semibold">{_ts('warning_strikes_cec7ba')}</div>
                  <div style={{ fontWeight: 700, marginTop: '2px', color: (enlargedCandidate.activeWarningCount || 0) >= 3 ? '#ef4444' : '#f59e0b' }}>
                    {enlargedCandidate.activeWarningCount || 0} {_ts('strikes_f2c192')}
                  </div>
                </div>
                <div>
                  <div className="text-muted text-xs font-semibold">{_ts('connection_status_f3ea22')}</div>
                  <div style={{ fontWeight: 700, marginTop: '2px', color: enlargedCandidate.status === 'connected' ? '#10b981' : '#ef4444' }}>
                    {enlargedCandidate.status.toUpperCase()}
                  </div>
                </div>
              </div>

              {/* Quick Moderator Action Bar */}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => handleOpenManualWarning(enlargedCandidate)}
                  disabled={enlargedCandidate.status === 'terminated'}
                  style={{ gap: '6px' }}
                >
                  <Send size={14} />
                  {_ts('issue_manual_warning_6bb1eb')}
                </button>
                <button
                  type="button"
                  className="btn btn-danger"
                  onClick={() => handleOpenStopExam(enlargedCandidate)}
                  disabled={enlargedCandidate.status === 'terminated'}
                  style={{ gap: '6px' }}
                >
                  <UserX size={14} />
                  {enlargedCandidate.status === 'terminated' ? _ts('exam_submitted_5abd19') : _ts('stop_submit_examination_cacdff')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ------------------------------------------------------------- */}
      {/* MODAL 2: ISSUE MANUAL PROCTOR WARNING MODAL                   */}
      {/* ------------------------------------------------------------- */}
      {warningModalTarget && (
        <div className="modal-overlay" onClick={() => setWarningModalTarget(null)}>
          <div
            className="modal-card"
            style={{ maxWidth: '480px' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <h3 style={{ fontSize: '1.15rem', margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
                <AlertTriangle size={20} color="#f59e0b" />
                {_ts('issue_manual_warning_6bb1eb')}
              </h3>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setWarningModalTarget(null)}
              >
                <X size={18} />
              </button>
            </div>

            <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <p className="text-secondary text-xs" style={{ margin: 0, lineHeight: 1.5 }}>
                {_ts('issue_an_immediate_proctor_warni_50b475')} <strong>{warningModalTarget.name}</strong> {_ts('id_816c02')} {getShortNumericId(warningModalTarget.rollNo || warningModalTarget.id)}{_ts('the_student_will_receive_a_real__a70f25')}
              </p>

              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '6px' }}>
                  {_ts('select_preset_or_type_custom_war_0e2564')}
                </label>
                <select
                  value={customWarningReason}
                  onChange={(e) => setCustomWarningReason(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '8px 10px',
                    borderRadius: '6px',
                    border: '1px solid var(--border-subtle)',
                    background: 'var(--bg-input)',
                    color: 'var(--text-main)',
                    fontSize: '0.82rem',
                    marginBottom: '10px',
                  }}
                >
                  <option value="Suspicious eye gaze or movement detected. Please face the screen directly.">
                    {_ts('suspicious_eye_gaze_turning_head_1e0e76')}
                  </option>
                  <option value="Unauthorized person detected nearby. Please ensure you are alone.">
                    {_ts('unauthorized_person_in_room_883dde')}
                  </option>
                  <option value="Excessive background noise or speaking detected.">
                    {_ts('excessive_noise_or_speaking_67842f')}
                  </option>
                  <option value="Please adjust your lighting to ensure your face is clearly visible.">
                    {_ts('face_unclear_inadequate_lighting_a413dc')}
                  </option>
                  <option value="Unauthorized devices or materials detected on your desk.">
                    {_ts('unauthorized_materials_on_desk_09ec26')}
                  </option>
                  <option value="Custom">{_ts('type_custom_reason_below_0a49c4')}</option>
                </select>

                <textarea
                  rows={3}
                  value={customWarningReason}
                  onChange={(e) => setCustomWarningReason(e.target.value)}
                  placeholder={_ts('enter_exact_warning_reason_displ_657def')}
                  style={{
                    width: '100%',
                    padding: '10px',
                    borderRadius: '6px',
                    border: '1px solid var(--border-subtle)',
                    background: 'var(--bg-input)',
                    color: 'var(--text-main)',
                    fontSize: '0.84rem',
                    resize: 'none',
                  }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '6px' }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setWarningModalTarget(null)}
                >
                  {_ts('cancel_ea4788')}
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={handleSendManualWarning}
                  disabled={isSubmittingWarning || !customWarningReason.trim()}
                  style={{ gap: '6px', fontWeight: 700 }}
                >
                  <Send size={14} />
                  {isSubmittingWarning ? 'Sending...' : _ts('dispatch_warning_5155e7')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ------------------------------------------------------------- */}
      {/* MODAL 3: FORCE STOP EXAMINATION CONFIRMATION MODAL            */}
      {/* ------------------------------------------------------------- */}
      {stopModalTarget && (
        <div className="modal-overlay" onClick={() => setStopModalTarget(null)}>
          <div
            className="modal-card"
            style={{ maxWidth: '500px', border: '1px solid rgba(239, 68, 68, 0.4)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <h3 style={{ fontSize: '1.15rem', margin: 0, display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--danger)' }}>
                <ShieldAlert size={20} color="var(--danger)" />
                {_ts('confirm_force_stop_submit_examin_5020f9')}
              </h3>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setStopModalTarget(null)}
              >
                <X size={18} />
              </button>
            </div>

            <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div
                style={{
                  background: 'rgba(239, 68, 68, 0.08)',
                  border: '1px solid rgba(239, 68, 68, 0.3)',
                  borderRadius: 'var(--radius-md)',
                  padding: '12px 14px',
                  fontSize: '0.84rem',
                  lineHeight: 1.5,
                  color: 'var(--text-main)',
                }}
              >
                <strong>{_ts('warning_3f3e33')}</strong> {_ts('you_are_about_to_permanently_ter_de6680')}{' '}
                <strong>{stopModalTarget.name}</strong> {_ts('id_816c02')} {getShortNumericId(stopModalTarget.rollNo || stopModalTarget.id)}).
                <p style={{ margin: '6px 0 0 0', fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                  {_ts('the_student_will_receive_an_imme_cb5ce7')}<br />
                  {_ts('all_answers_completed_prior_to_t_931ed0')}<br />
                  {_ts('other_candidates_writing_this_ex_dfd653')}
                </p>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '6px' }}>
                  {_ts('mandatory_termination_reason_931ca4')}
                </label>
                <textarea
                  rows={3}
                  value={stopReason}
                  onChange={(e) => setStopReason(e.target.value)}
                  placeholder={_ts('specify_violation_reason_e_g_una_2456f2')}
                  style={{
                    width: '100%',
                    padding: '10px',
                    borderRadius: '6px',
                    border: '1px solid var(--border-subtle)',
                    background: 'var(--bg-input)',
                    color: 'var(--text-main)',
                    fontSize: '0.84rem',
                    resize: 'none',
                  }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '6px' }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setStopModalTarget(null)}
                  disabled={isSubmittingStop}
                >
                  {_ts('cancel_ea4788')}
                </button>
                <button
                  type="button"
                  className="btn btn-danger"
                  onClick={handleConfirmStopExam}
                  disabled={isSubmittingStop || !stopReason.trim()}
                  style={{ gap: '6px', fontWeight: 800 }}
                >
                  <UserX size={15} />
                  {isSubmittingStop ? _ts('stopping_exam_a314f9') : _ts('confirm_force_stop_exam_5b763c')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Floating Real-Time Bottom-Right Exam Start & End Popup Notifications */}
      <ExamLifecycleToast
        toasts={lifecycleToasts}
        onDismiss={dismissLifecycleToast}
      />
    </div>
  );
};

