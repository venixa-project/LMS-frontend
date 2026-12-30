import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useParams, Link, useNavigate, Navigate } from 'react-router-dom';
import { useAuthStore } from '../../lib/store';

import { useAssessmentStore } from '../../lib/assessmentStore';
import { StudentProctorWidget } from './components/StudentProctorWidget';
import { useProctoringStore, DEFAULT_PROCTORING_POLICIES } from '../../lib/proctoringStore';
import { getAssessmentApi, startAttemptApi, saveAnswerApi, submitAttemptApi } from '../../api/assessment.api';
import { apiClient, expireStoredSession } from '../../lib/apiClient';
import { proctoringSocket, getShortNumericId } from '../../lib/proctoringSocket';
import {
  Clock, Shield, AlertTriangle, CheckCircle2, Circle, Flag,
  ChevronLeft, ChevronRight, Save, Eye, EyeOff, ArrowLeft, Award, HelpCircle, X,
  FileText, Video, Mic, Download, Lock, Send, ExternalLink, Printer, Play
} from 'lucide-react';
import { GoogleMeetIcon } from '../../components/GoogleMeet';
import { VeniGuardSetup } from './components/VeniGuardSetup';
import { VeniGuardStatusPanel } from './components/VeniGuardStatusPanel';
import { VeniGuardAlertToast, AlertNotification } from './components/VeniGuardAlertToast';
import { VeniGuardPauseOverlay } from './components/VeniGuardPauseOverlay';
import { buildJitsiUrls, launchJitsiConference } from '../../lib/jitsiProctoring';
import {
  requestScreenCapture,
  enterFullscreen,
  exitFullscreen,
  isCurrentlyFullscreen,
  probeConnectionHealth,
  stopAllMediaTracks,
  lockKeyboard,
  unlockKeyboard,
} from '../../lib/proctoringMedia';
import { ProctoringPolicy, ProctoringSessionStatus } from '../../types';
import { useCertificateStore } from '../../lib/certificateStore';
import { useCourseStore } from '../../lib/courseStore';
import { useGamificationStore, QuizRewardResult } from '../../lib/gamificationStore';
import { RankBadge } from '../../components/Gamification/RankBadge';
import { getRankForPoints } from '../../lib/gamificationConfig';
import { Zap, Sparkles } from 'lucide-react';
import { useTranslation } from 'react-i18next';

export const ExamPlayerPage: React.FC = () => {
  const { t: _ts } = useTranslation('screens');
  const { user, isAuthenticated } = useAuthStore();
  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  const { id } = useParams<{ id: string }>();
  const { getAssessmentById, getQuestionsForAssessment, fetchAssessments, myAttempts, fetchMyAttempts } = useAssessmentStore();
  const storeAssessment = id ? getAssessmentById(id) : undefined;
  const [pgAssessment, setPgAssessment] = useState<any | null>(null);
  const [pgQuestions, setPgQuestions] = useState<any[] | null>(null);
  const [pgAttemptId, setPgAttemptId] = useState<string | null>(null);
  const [serverSessionId, setServerSessionId] = useState<string | null>(null);
  const [startError, setStartError] = useState<string | null>(null);
  const hasSubmittedRef = useRef<boolean>(false);
  const [isLoadingApi, setIsLoadingApi] = useState<boolean>(Boolean(id && !storeAssessment));

  useEffect(() => {
    if (!storeAssessment) {
      fetchAssessments().catch(() => {});
    }
    fetchMyAttempts().catch(() => {});
  }, [storeAssessment, fetchAssessments, fetchMyAttempts]);

  useEffect(() => {
    if (id) {
      setIsLoadingApi(true);
      getAssessmentApi(id)
        .then((data) => {
          if (data) {
            setPgAssessment(data);
            if (data.questions && data.questions.length > 0) {
              setPgQuestions(
                data.questions.map((q: any) => ({
                  id: q.id,
                  assessmentId: data.id,
                  prompt: q.prompt,
                  type: q.type,
                  points: q.points || 1,
                  options: (q.options || []).map((o: any) => ({ id: o.id, text: o.text, isCorrect: o.isCorrect })),
                  explanation: q.explanation,
                }))
              );
            }
          }
        })
        .catch((err) => {
          console.warn('Notice: Could not load assessment from PostgreSQL API:', err);
        })
        .finally(() => {
          setIsLoadingApi(false);
        });
    } else {
      setIsLoadingApi(false);
    }
  }, [id]);

  const baseAssessment = storeAssessment;
  const assessment = pgAssessment
    ? {
        ...baseAssessment,
        ...pgAssessment,
        id: pgAssessment.id,
        title: pgAssessment.title,
        durationMinutes: pgAssessment.durationMinutes,
        passingMarks: pgAssessment.passingPercentage,
      }
    : baseAssessment;
  const navigate = useNavigate();

  const [quizReward, setQuizReward] = useState<QuizRewardResult | null>(null);

  // Proctoring store actions
  const {
    policies,
    initiateSession,
    setSessionStatus,
    updateChecklistState,
    logEvent,
    attachRecording,
  } = useProctoringStore();

  // Resolve monitoring policy based on assessment's configured proctoringSettings
  const policyLevel: any = assessment?.proctoringPolicyLevel || 'monitored';
  const basePolicy: ProctoringPolicy = (policies as Record<string, ProctoringPolicy>)[policyLevel] || DEFAULT_PROCTORING_POLICIES.monitored;
  const policy: ProctoringPolicy = {
    ...basePolicy,
    requireScreenShare: Boolean(assessment?.proctoringSettings?.screenShare),
    requireMicrophone: assessment?.proctoringSettings ? Boolean(assessment.proctoringSettings.mic) : true,
    requireWebcam: assessment?.proctoringSettings ? Boolean(assessment.proctoringSettings.camera) : true,
    requireFullscreen: true,
  };

  // Active proctoring session reference
  const [currentSessionId, setCurrentSessionId] = useState<string | null>(null);

  // Authenticated candidate details
  const candidateName = user?.displayName || (user ? `${user.firstName} ${user.lastName}`.trim() : 'Maria Garcia');
  const candidateEmail = user?.email || 'student@venilearn.org';
  const candidateUserId = user?.id || 'u-009';
  const candidateId = user?.rollNo || candidateUserId;

  const existingAttemptsForThisExam = useMemo(() => {
    if (!assessment?.id) return [];
    return (myAttempts || []).filter(
      (at: any) => at.assessmentId === assessment.id || at.assessment?.id === assessment.id
    );
  }, [myAttempts, assessment?.id]);

  const completedAttemptForExam = useMemo(() => {
    return existingAttemptsForThisExam.find((at: any) => at.status !== 'in_progress');
  }, [existingAttemptsForThisExam]);

  const isAssessmentLockedByCompletion = useMemo(() => {
    if (!assessment || existingAttemptsForThisExam.length === 0) return false;
    const completedList = existingAttemptsForThisExam.filter((at: any) => at.status !== 'in_progress');
    if (completedList.length === 0) return false;
    if (completedList.some((at: any) => at.passed || at.status === 'terminated')) return true;
    const maxAtt = Number(assessment.maxAttempts) || 1;
    const hasInProgress = existingAttemptsForThisExam.some((at: any) => at.status === 'in_progress');
    return !hasInProgress && completedList.length >= maxAtt;
  }, [assessment, existingAttemptsForThisExam]);

  // Google Meet endpoints and pre-configured proctoring room
  const jitsiEndpoints = useMemo(() => {
    return buildJitsiUrls({
      assessmentId: assessment?.id || "",
      assessmentTitle: assessment?.title || "Assessment",
      candidateId,
      candidateName,
      candidateEmail,
      role: 'candidate',
      customMeetUrl: (assessment as any)?.googleMeetUrl,
      jitsiRoomId: assessment?.jitsiRoomId,
    });
  }, [assessment?.id, assessment?.title, assessment?.jitsiRoomId, (assessment as any)?.googleMeetUrl, candidateId, candidateName, candidateEmail]);

  // Lifecycle stage: 'readiness' -> 'in_exam' -> 'results'
  const [stage, setStage] = useState<'readiness' | 'in_exam' | 'results'>('readiness');

  // Availability & Permission Rules (Safe optional-chaining protects initial render)
  const now = new Date();
  const startDate = assessment?.availabilityStart ? new Date(assessment.availabilityStart) : null;
  const endDate = assessment?.availabilityEnd ? new Date(assessment.availabilityEnd) : null;
  const isBeforeStart = Boolean(startDate && now < startDate);
  const isAfterEnd = Boolean(endDate && now > endDate);
  const isStudent = user?.activeRole === 'student' || user?.activeRole === 'learner' || user?.roles?.some((r) => r.name === 'student' || r.name === 'learner');
  const isPrivileged = !isStudent;
  const [adminSimulationMode, setAdminSimulationMode] = useState<boolean>(false);
  const [showAdminAnswerKeys, setShowAdminAnswerKeys] = useState<boolean>(true);

  // Check if learner already earned an assessment certificate
  const existingAssessmentCert = (user && assessment?.id)
    ? useCertificateStore.getState().getCertificatesByLearner(user.id).find((c) => c.assessmentId === assessment.id)
    : undefined;

  // Exam questions & answer state
  const loadedQuestions = (id && assessment?.id) ? getQuestionsForAssessment(assessment.id) : [];
  const questions = (pgQuestions && pgQuestions.length > 0)
    ? pgQuestions
    : loadedQuestions;
  const [currentQIndex, setCurrentQIndex] = useState(0);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<string, string>>({});
  const [flaggedQIds, setFlaggedQIds] = useState<string[]>([]);
  const [timeLeftSeconds, setTimeLeftSeconds] = useState((assessment?.durationMinutes || assessment?.duration || 45) * 60);
  const [saveStatus, setSaveStatus] = useState<'Saved' | 'Saving...'>('Saved');
  const [isSubmitModalOpen, setIsSubmitModalOpen] = useState(false);
  const [forcedSubmissionReason, setForcedSubmissionReason] = useState<string | null>(null);
  const [candidateBaselinePhoto, setCandidateBaselinePhoto] = useState<string | null>(null);
  const [candidateBaselineEmbedding, setCandidateBaselineEmbedding] = useState<Float32Array | null>(null);
  const textSaveTimeoutRef = useRef<any>(null);

  useEffect(() => {
    return () => {
      if (textSaveTimeoutRef.current) {
        clearTimeout(textSaveTimeoutRef.current);
      }
    };
  }, []);

  // Live media streams & exam video recorder
  const screenStreamRef = useRef<MediaStream | null>(null);
  const userMediaStreamRef = useRef<MediaStream | null>(null);
  const proctorRecorderRef = useRef<MediaRecorder | null>(null);
  const proctorRecordedChunksRef = useRef<Blob[]>([]);
  const proctorChunkQueueRef = useRef<Promise<void>>(Promise.resolve());
  const serverSessionIdRef = useRef<string | null>(null);
  const [activeUserMediaStream, setActiveUserMediaStream] = useState<MediaStream | null>(null);
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [isMicActive, setIsMicActive] = useState(false);
  const [isWebcamActive, setIsWebcamActive] = useState(false);
  const [isOnline, setIsOnline] = useState(typeof navigator !== 'undefined' ? navigator.onLine : true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);

  // Smart Pause & Recovery State
  const [isExamPaused, setIsExamPaused] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const transitionGracePeriodRef = useRef<number>(Date.now() + 800);
  const fullscreenExitArmedRef = useRef<boolean>(false);
  const handleSubmitExamRef = useRef<(reason?: any) => void>(() => {});
  const [pauseReason, setPauseReason] = useState<{ title: string; message: string }>({
    title: _ts('assessment_paused_e064c6'),
    message: _ts('a_required_monitoring_stream_was_370dab'),
  });

  // Explainable Alert Toast state
  const [currentAlert, setCurrentAlert] = useState<AlertNotification | null>(null);
  const alertTimeoutRef = useRef<any>(null);

  // Results calculation
  const [finalScore, setFinalScore] = useState(85);
  const [passed, setPassed] = useState(true);

  // Proctoring mode resolution
  const isProctored = Boolean(
    assessment?.proctoringRequired ||
    (assessment?.proctoringMode && assessment.proctoringMode !== 'none') ||
    ((assessment as any)?.certificateConfig?.proctoringMode && (assessment as any)?.certificateConfig?.proctoringMode !== 'none')
  );
  const proctorMode: 'combined' | 'manual' | 'automated' | 'none' = (() => {
    const cfgMode = (assessment as any)?.certificateConfig?.proctoringMode;
    if (cfgMode === 'combined' || cfgMode === 'automated_manual' || cfgMode === 'manual' || cfgMode === 'automated') {
      return cfgMode === 'automated_manual' ? 'combined' : cfgMode;
    }
    const directMode = assessment?.proctoringMode;
    if (directMode && directMode !== 'none') {
      return directMode === 'automated_manual' ? 'combined' : directMode;
    }
    const topMode = (assessment as any)?.mode;
    if (topMode === 'combined' || topMode === 'automated_manual') return 'combined';
    if (topMode === 'manual') return 'manual';
    if (assessment?.proctoringRequired || (assessment as any)?.invigilationLink) return 'combined';
    return topMode || 'combined';
  })();
  const proctorSettings = assessment?.proctoringSettings || {
    camera: true,
    mic: true,
    screenShare: false,
    faceDetection: true,
    noiseDetection: true,
    tabSwitchDetection: true,
  };

  const showAlert = (notification: Omit<AlertNotification, 'id'>) => {
    if (alertTimeoutRef.current) clearTimeout(alertTimeoutRef.current);
    const newAlert: AlertNotification = {
      ...notification,
      id: `alert-${Date.now()}`,
    };
    setCurrentAlert(newAlert);
    alertTimeoutRef.current = setTimeout(() => {
      setCurrentAlert(null);
    }, 7000);
  };

  // Timer Countdown (Pauses when exam is paused)
  useEffect(() => {
    if (stage !== 'in_exam' || isExamPaused) return;
    const timer = setInterval(() => {
      setTimeLeftSeconds((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          queueMicrotask(() => handleSubmitExamRef.current('TIME_EXPIRED'));
          return 0;
        }
        return prev - 1;
      });
      setRecordingSeconds((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [stage, isExamPaused]);

  // Clean up media streams & active recorder when unmounting or leaving
  useEffect(() => {
    return () => {
      if (proctorRecorderRef.current && proctorRecorderRef.current.state !== 'inactive') {
        try {
          proctorRecorderRef.current.stop();
        } catch {}
      }
      stopAllMediaTracks(screenStreamRef.current);
      stopAllMediaTracks(userMediaStreamRef.current);
      if (alertTimeoutRef.current) clearTimeout(alertTimeoutRef.current);
    };
  }, []);

  const uploadProctorVideoChunk = async (
    targetSessionId: string,
    blob: Blob,
    filename: string
  ): Promise<string | null> => {
    if (!targetSessionId || !blob || blob.size === 0) return null;
    try {
      const formData = new FormData();
      formData.append('video', blob, filename);
      const res = await apiClient.post<any>(`/proctoring/sessions/${targetSessionId}/video-chunk`, formData);
      return res?.data?.videoUrl || res?.data?.chunkUrl || null;
    } catch (err) {
      console.warn('[ExamPlayer] Proctoring video chunk upload failed:', err);
      return null;
    }
  };

  const startProctorRecording = (
    targetSessionId: string,
    screenStream?: MediaStream | null,
    userStream?: MediaStream | null
  ) => {
    if (!targetSessionId || typeof MediaRecorder === 'undefined') return;
    if (proctorRecorderRef.current && proctorRecorderRef.current.state !== 'inactive') return;

    const tracks: MediaStreamTrack[] = [];
    const screenVideo = screenStream?.getVideoTracks()?.[0];
    const webcamVideo = userStream?.getVideoTracks()?.[0];
    if (screenVideo && screenVideo.readyState === 'live') {
      tracks.push(screenVideo);
    } else if (webcamVideo && webcamVideo.readyState === 'live') {
      tracks.push(webcamVideo);
    }

    const micAudio = userStream?.getAudioTracks()?.[0];
    const screenAudio = screenStream?.getAudioTracks()?.[0];
    if (micAudio && micAudio.readyState === 'live') {
      tracks.push(micAudio);
    } else if (screenAudio && screenAudio.readyState === 'live') {
      tracks.push(screenAudio);
    }

    if (tracks.length === 0) return;

    const candidates = [
      'video/webm;codecs=vp9,opus',
      'video/webm;codecs=vp8,opus',
      'video/webm',
      'video/mp4',
    ];
    const mimeType = candidates.find((t) => MediaRecorder.isTypeSupported(t)) || '';
    const stream = new MediaStream(tracks);
    proctorRecordedChunksRef.current = [];

    try {
      const recorder = new MediaRecorder(
        stream,
        mimeType ? { mimeType, videoBitsPerSecond: 600_000 } : { videoBitsPerSecond: 600_000 }
      );
      proctorRecorderRef.current = recorder;

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          proctorRecordedChunksRef.current.push(event.data);
          const ext = mimeType.includes('mp4') ? '.mp4' : '.webm';
          const chunkBlob = event.data;
          proctorChunkQueueRef.current = proctorChunkQueueRef.current.then(async () => {
            await uploadProctorVideoChunk(targetSessionId, chunkBlob, `chunk_${Date.now()}${ext}`);
          });
        }
      };

      recorder.start(10000);
    } catch (err) {
      console.warn('[ExamPlayer] Could not start proctoring MediaRecorder:', err);
    }
  };

  const stopAndFinalizeProctorRecording = async (targetSessionId: string | null): Promise<string | null> => {
    const recorder = proctorRecorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      await new Promise<void>((resolve) => {
        const timeout = setTimeout(resolve, 4000);
        const prevOnStop = recorder.onstop;
        recorder.onstop = (ev) => {
          clearTimeout(timeout);
          if (typeof prevOnStop === 'function') prevOnStop.call(recorder, ev);
          resolve();
        };
        try {
          recorder.stop();
        } catch {
          clearTimeout(timeout);
          resolve();
        }
      });
    }
    proctorRecorderRef.current = null;

    try {
      await Promise.race([
        proctorChunkQueueRef.current,
        new Promise<void>((resolve) => setTimeout(resolve, 5000)),
      ]);
    } catch {}

    if (!targetSessionId || proctorRecordedChunksRef.current.length === 0) {
      return null;
    }

    const mimeType = proctorRecordedChunksRef.current[0]?.type || 'video/webm';
    const ext = mimeType.includes('mp4') ? '.mp4' : '.webm';
    const fullBlob = new Blob(proctorRecordedChunksRef.current, { type: mimeType });
    return await uploadProctorVideoChunk(targetSessionId, fullBlob, `final_session_${targetSessionId}${ext}`);
  };

  // -------------------------------------------------------------
  // REAL-TIME BROWSER EVENT MONITORING (FEATURE C)
  // -------------------------------------------------------------
  const recordTelemetryEvent = (category: string, severity: string, title: string, description: string) => {
    const activeSid = serverSessionId || (currentSessionId && currentSessionId.length === 36 ? currentSessionId : null);
    if (activeSid) {
      apiClient.post(`/proctoring/sessions/${activeSid}/telemetry`, {
        category,
        severity,
        title,
        description,
        clientTimestamp: Date.now(),
        relativeSeconds: recordingSeconds,
      }).catch(() => {});
    }
  };

  useEffect(() => {
    if (stage !== 'in_exam') return;

    // Synchronize fullscreen status right on entering in_exam so questions cannot be accessed outside fullscreen
    const initialFs = isCurrentlyFullscreen();
    setIsFullscreen(initialFs);
    if (initialFs) {
      fullscreenExitArmedRef.current = true;
      lockKeyboard().catch(() => {});
    } else if (isProctored && policy.requireFullscreen && !hasSubmittedRef.current) {
      setIsExamPaused(true);
      setPauseReason({
        title: _ts('full_screen_exam_lock_required_52f98c'),
        message:
          _ts('this_examination_strictly_requir_c10aac'),
      });
    }

    let blurSubmitTimer: ReturnType<typeof setTimeout> | null = null;

    // 1. Tab Visibility Change (Student switched tabs or minimized window) -> Immediate Auto-Submit on Proctored Exams
    const handleVisibilityChange = () => {
      if (document.hidden) {
        if (hasSubmittedRef.current || Date.now() < transitionGracePeriodRef.current) return;

        if (currentSessionId) {
          logEvent(currentSessionId, {
            category: 'tab_visibility',
            severity: 'critical',
            title: _ts('exam_window_focus_lost_tab_switc_88bfe4'),
            description: _ts('the_assessment_tab_became_hidden_6db85f'),
            technicalMetadata: { event: 'visibilitychange', hidden: true },
          });
        }
        recordTelemetryEvent(
          'tab_visibility',
          'critical',
          'Exam Window Focus Lost (Tab Switch)',
          'The assessment tab became hidden. Student switched to another tab or application.'
        );

        if (isProctored) {
          setForcedSubmissionReason('TAB_SWITCH_VIOLATION');
          showAlert({
            title: _ts('tab_switch_detected_auto_submitt_8d8e5d'),
            message: _ts('switching_browser_tabs_during_a__b02214'),
            severity: 'critical',
            timestamp: new Date().toLocaleTimeString(),
            recordedForReview: true,
          });
          handleSubmitExamRef.current('TAB_SWITCH_VIOLATION');
          return;
        }

        setIsExamPaused(true);
        setPauseReason({
          title: _ts('assessment_locked_tab_switch_det_d6bd08'),
          message:
            _ts('navigating_to_other_browser_tabs_e722c9'),
        });

        showAlert({
          title: _ts('tab_switch_prohibited_5eca1b'),
          message:
            _ts('you_switched_away_from_the_activ_040da3'),
          severity: 'critical',
          timestamp: new Date().toLocaleTimeString(),
          actionLabel: 'Return to Fullscreen',
          onAction: () => {
            enterFullscreen().then((ok) => setIsFullscreen(ok));
          },
          recordedForReview: true,
        });
      }
    };

    // 2. Window Blur (Lost OS Focus / Clicked external window or Alt+Tab) -> Debounced Confirm -> Auto-Submit on Proctored Exams
    const handleWindowFocus = () => {
      if (blurSubmitTimer) {
        clearTimeout(blurSubmitTimer);
        blurSubmitTimer = null;
      }
    };

    const handleWindowBlur = () => {
      if (stage !== 'in_exam' || hasSubmittedRef.current) return;
      if (Date.now() < transitionGracePeriodRef.current) return;

      if (blurSubmitTimer) clearTimeout(blurSubmitTimer);
      blurSubmitTimer = setTimeout(() => {
        if (hasSubmittedRef.current || Date.now() < transitionGracePeriodRef.current) return;
        const stillLost = document.hidden || !document.hasFocus();
        if (!stillLost) return;

        if (currentSessionId) {
          logEvent(currentSessionId, {
            category: 'window_focus',
            severity: 'critical',
            title: _ts('assessment_window_focus_lost_alt_752eb2'),
            description: _ts('the_browser_window_lost_primary__5c5521'),
            technicalMetadata: { event: 'window_blur' },
          });
        }
        recordTelemetryEvent(
          'window_focus',
          'critical',
          'Assessment Window Focus Lost (Alt+Tab / Blur)',
          'The browser window lost primary OS focus. An external application or monitor was clicked.'
        );

        if (isProctored) {
          setForcedSubmissionReason('WINDOW_FOCUS_LOST_VIOLATION');
          showAlert({
            title: _ts('window_focus_lost_auto_submittin_9db5d6'),
            message: _ts('leaving_the_exam_window_is_stric_206596'),
            severity: 'critical',
            timestamp: new Date().toLocaleTimeString(),
            recordedForReview: true,
          });
          handleSubmitExamRef.current('WINDOW_FOCUS_LOST_VIOLATION');
          return;
        }

        setIsExamPaused(true);
        setPauseReason({
          title: _ts('assessment_locked_window_focus_l_249189'),
          message:
            _ts('the_examination_window_lost_acti_617e7a'),
        });
      }, 250);
    };

    // 3. Fullscreen Exit (Student pressed ESC, F11, or exited fullscreen) -> Immediate Auto-Submit on Proctored Exams
    const handleFullscreenChange = () => {
      const nowFullscreen = isCurrentlyFullscreen();
      setIsFullscreen(nowFullscreen);
      if (currentSessionId) {
        updateChecklistState(currentSessionId, { isFullscreen: nowFullscreen });
      }

      if (nowFullscreen) {
        fullscreenExitArmedRef.current = true;
        lockKeyboard().catch(() => {});
        if (isExamPaused) {
          setIsExamPaused(false);
          if (currentSessionId) {
            setSessionStatus(currentSessionId, 'in_progress');
          }
        }
      } else {
        if (hasSubmittedRef.current || Date.now() < transitionGracePeriodRef.current) return;
        unlockKeyboard();

        if (currentSessionId) {
          logEvent(currentSessionId, {
            category: 'fullscreen_exit',
            severity: 'critical',
            title: _ts('full_screen_mode_exited_070315'),
            description: _ts('the_student_exited_full_screen_m_c837f9'),
            technicalMetadata: { event: 'fullscreenchange', isFullscreen: false },
          });
        }
        recordTelemetryEvent(
          'fullscreen_exit',
          'critical',
          'Full-Screen Mode Exited',
          'The student exited full-screen mode during the active assessment session.'
        );

        if (isProctored && policy.requireFullscreen) {
          setForcedSubmissionReason('FULLSCREEN_EXIT_VIOLATION');
          showAlert({
            title: _ts('full_screen_exited_auto_submitti_84ba06'),
            message: _ts('exiting_full_screen_mode_is_stri_94244f'),
            severity: 'critical',
            timestamp: new Date().toLocaleTimeString(),
            recordedForReview: true,
          });
          handleSubmitExamRef.current('FULLSCREEN_EXIT_VIOLATION');
          return;
        }

        // Immediately pause exam and lock questions behind overlay
        setIsExamPaused(true);
        setPauseReason({
          title: _ts('assessment_locked_full_screen_ex_dd3dd9'),
          message:
            _ts('to_maintain_academic_integrity_a_a0213d'),
        });

        showAlert({
          title: _ts('full_screen_mode_exited_070315'),
          message:
            _ts('you_exited_full_screen_mode_you__808454'),
          severity: 'critical',
          timestamp: new Date().toLocaleTimeString(),
          actionLabel: 'Re-enter Fullscreen',
          onAction: () => {
            enterFullscreen().then((ok) => setIsFullscreen(ok));
          },
          recordedForReview: true,
        });
      }
    };

    // 4. Keyboard Trap (Block Alt+Tab, Windows/Meta, Ctrl+Tab, Ctrl+W, DevTools, Copy-Paste)
    const handleKeyDown = (e: KeyboardEvent) => {
      const key = e.key;
      const code = e.code;
      const alt = e.altKey;
      const ctrl = e.ctrlKey;
      const meta = e.metaKey;

      // Detect Alt+Tab, Alt+Esc, Alt+Space, Alt+F4, Alt+Arrow keys
      const isAltTab = alt && (key === 'Tab' || code === 'Tab' || e.keyCode === 9);
      const isAltEsc = alt && (key === 'Escape' || code === 'Escape');
      const isAltF4 = alt && (key === 'F4' || code === 'F4');
      const isAltNav = alt && (key === 'ArrowLeft' || key === 'ArrowRight' || key === 'Home');
      const isAltSpace = alt && (key === ' ' || code === 'Space');
      const isWindowsKey = key === 'Meta' || code === 'MetaLeft' || code === 'MetaRight' || meta;

      // Detect in-browser tab switching: Ctrl+Tab, Ctrl+Shift+Tab, Ctrl+PageUp, Ctrl+PageDown, Ctrl+1..9
      const isCtrlTab = ctrl && (key === 'Tab' || code === 'Tab' || e.keyCode === 9);
      const isCtrlPageNav = ctrl && (code === 'PageUp' || code === 'PageDown');
      const isCtrlDigitTab = ctrl && code.startsWith('Digit') && code !== 'Digit0';

      // Detect tab creation / closing: Ctrl+T, Ctrl+N, Ctrl+W, Ctrl+Q
      const isTabAction = ctrl && ['t', 'n', 'w', 'q'].includes(key.toLowerCase());

      // Prevent Alt alone focusing browser menu bar
      const isAltAlone = key === 'Alt' || code === 'AltLeft' || code === 'AltRight';

      // Prevent browser F11 fullscreen toggle, F12 developer tools, and F5 refresh
      const isFunctionTrap = key === 'F11' || key === 'F12' || key === 'F5' || (ctrl && key.toLowerCase() === 'r');

      if (isAltTab || isAltEsc || isAltF4 || isAltNav || isAltSpace || isWindowsKey || isCtrlTab || isCtrlPageNav || isCtrlDigitTab || isTabAction || isAltAlone || isFunctionTrap) {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();

        // Lock exam overlay and pause timer
        setIsExamPaused(true);
        setPauseReason({
          title: isAltTab ? 'Alt+Tab Switched / Blocked' : 'Tab Switching Shortcut Blocked',
          message:
            _ts('alt_tab_and_tab_switching_shortc_c79a9f'),
        });

        if (currentSessionId) {
          logEvent(currentSessionId, {
            category: 'tab_visibility',
            severity: 'critical',
            title: isAltTab ? 'Alt+Tab Attempted' : 'Tab Switch Shortcut Attempted',
            description: `Student attempted shortcut: ${alt ? 'Alt+' : ''}${ctrl ? 'Ctrl+' : ''}${key}. Blocked.`,
            technicalMetadata: { event: 'shortcut_blocked', key, code, alt, ctrl, meta },
          });
        }
        recordTelemetryEvent(
          'tab_visibility',
          'critical',
          isAltTab ? 'Alt+Tab Attempted' : 'Tab Switch Shortcut Attempted',
          `Student attempted shortcut: ${alt ? 'Alt+' : ''}${ctrl ? 'Ctrl+' : ''}${key}. Navigation outside the assessment is strictly blocked.`
        );

        showAlert({
          title: isAltTab ? 'Alt+Tab Prohibited' : 'Tab Switching Prohibited',
          message: _ts('alt_tab_and_tab_switching_are_st_1f98d1'),
          severity: 'critical',
          timestamp: new Date().toLocaleTimeString(),
          actionLabel: 'Return to Exam',
          onAction: () => {
            enterFullscreen().then((ok) => setIsFullscreen(ok));
          },
          recordedForReview: true,
        });
        return false;
      }

      // Prevent Ctrl+C, Ctrl+V, Ctrl+X, Ctrl+A, Ctrl+P, Ctrl+S, Ctrl+U
      if ((ctrl || meta) && ['c', 'v', 'x', 'a', 'p', 's', 'u'].includes(key.toLowerCase())) {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        showAlert({
          title: _ts('action_disabled_e7001c'),
          message: _ts('copying_pasting_printing_or_view_2316b8'),
          severity: 'warning',
          timestamp: new Date().toLocaleTimeString(),
          recordedForReview: true,
        });
        return false;
      }

      // Prevent DevTools shortcuts (Ctrl+Shift+I, Ctrl+Shift+J, Ctrl+Shift+C)
      if ((ctrl || meta) && e.shiftKey && ['i', 'j', 'c'].includes(key.toLowerCase())) {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        setIsExamPaused(true);
        setPauseReason({
          title: _ts('developer_tools_blocked_7b5404'),
          message: _ts('opening_browser_developer_tools__dc04b2'),
        });
        return false;
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      const isAltTab = e.altKey && (e.key === 'Tab' || e.code === 'Tab' || e.keyCode === 9);
      const isAltOrTab = e.key === 'Alt' || e.key === 'Tab' || e.key === 'Meta';
      if (isAltTab || isAltOrTab) {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
      }
    };

    // 5. Context Menu (Right Click) Prevention
    const handleContextMenu = (e: MouseEvent) => {
      e.preventDefault();
      showAlert({
        title: _ts('right_click_disabled_02bbb1'),
        message: _ts('the_context_menu_is_disabled_dur_93dff4'),
        severity: 'warning',
        timestamp: new Date().toLocaleTimeString(),
        recordedForReview: true,
      });
    };

    // 6. Copy / Cut / Paste Prevention
    const handleClipboard = (e: ClipboardEvent) => {
      e.preventDefault();
      showAlert({
        title: _ts('clipboard_disabled_307501'),
        message: _ts('copying_or_pasting_content_is_di_245954'),
        severity: 'warning',
        timestamp: new Date().toLocaleTimeString(),
        recordedForReview: true,
      });
    };

    // 7. Network Offline / Online
    const handleOffline = () => {
      setIsOnline(false);
      if (currentSessionId) {
        updateChecklistState(currentSessionId, { isOnline: false });
        logEvent(currentSessionId, {
          category: 'network_interruption',
          severity: 'critical',
          title: _ts('internet_connection_interrupted_b2e2fa'),
          description: _ts('client_network_dropped_offline_s_1e81d6'),
          technicalMetadata: { event: 'offline' },
        });
      }
      recordTelemetryEvent(
        'network_interruption',
        'critical',
        'Internet Connection Interrupted',
        'Client network dropped offline. Smart pause activated to protect student answers.'
      );

      setIsExamPaused(true);
      setPauseReason({
        title: _ts('internet_connection_interrupted_b2e2fa'),
        message:
          _ts('your_connection_was_temporarily__45924e'),
      });
    };

    const handleOnline = () => {
      setIsOnline(true);
      if (currentSessionId) {
        updateChecklistState(currentSessionId, { isOnline: true });
        logEvent(currentSessionId, {
          category: 'network_interruption',
          severity: 'informational',
          title: _ts('internet_connection_restored_6fa506'),
          description: _ts('network_connectivity_re_establis_0ec029'),
          technicalMetadata: { event: 'online' },
        });
      }
      recordTelemetryEvent(
        'network_interruption',
        'informational',
        'Internet Connection Restored',
        'Network connectivity re-established successfully. Ready to resume.'
      );

      showAlert({
        title: _ts('connection_restored_56a937'),
        message: _ts('your_internet_connection_has_bee_853312'),
        severity: 'informational',
        timestamp: new Date().toLocaleTimeString(),
        recordedForReview: true,
      });
    };

    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = 'Examination in progress. Navigating away or closing this tab will forfeit your exam session.';
      return e.returnValue;
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('blur', handleWindowBlur);
    window.addEventListener('focus', handleWindowFocus);
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    window.addEventListener('keydown', handleKeyDown, { capture: true, passive: false });
    window.addEventListener('keyup', handleKeyUp, { capture: true, passive: false });
    document.addEventListener('keydown', handleKeyDown, { capture: true, passive: false });
    document.addEventListener('keyup', handleKeyUp, { capture: true, passive: false });
    document.addEventListener('contextmenu', handleContextMenu);
    document.addEventListener('copy', handleClipboard);
    document.addEventListener('cut', handleClipboard);
    document.addEventListener('paste', handleClipboard);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    window.addEventListener('beforeunload', handleBeforeUnload);

    return () => {
      if (blurSubmitTimer) clearTimeout(blurSubmitTimer);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('blur', handleWindowBlur);
      window.removeEventListener('focus', handleWindowFocus);
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      window.removeEventListener('keydown', handleKeyDown, { capture: true } as any);
      window.removeEventListener('keyup', handleKeyUp, { capture: true } as any);
      document.removeEventListener('keydown', handleKeyDown, { capture: true } as any);
      document.removeEventListener('keyup', handleKeyUp, { capture: true } as any);
      document.removeEventListener('contextmenu', handleContextMenu);
      document.removeEventListener('copy', handleClipboard);
      document.removeEventListener('cut', handleClipboard);
      document.removeEventListener('paste', handleClipboard);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [stage, currentSessionId, serverSessionId, policy, isProctored]);

  // Hook for Screen Sharing Track Ending (e.g. user clicked browser "Stop sharing")
  const attachScreenTrackEndedListener = (stream: MediaStream) => {
    const videoTrack = stream.getVideoTracks()[0];
    if (videoTrack) {
      videoTrack.onended = () => {
        setIsScreenSharing(false);
        if (currentSessionId) {
          updateChecklistState(currentSessionId, { activeScreenShare: false });
          logEvent(currentSessionId, {
            category: 'screen_share_interruption',
            severity: 'critical',
            title: _ts('screen_sharing_interrupted_2b914f'),
            description: _ts('screen_capture_track_ended_the_s_4d3902'),
            technicalMetadata: { trackState: 'ended' },
          });
        }
        recordTelemetryEvent(
          'screen_share_interruption',
          'critical',
          'Screen Sharing Interrupted',
          'Screen capture track ended. The student may have clicked "Stop Sharing" or the capture window was closed.'
        );

        showAlert({
          title: _ts('screen_sharing_interrupted_2b914f'),
          message:
            _ts('screen_sharing_stopped_or_became_68c0bb'),
          severity: 'critical',
          timestamp: new Date().toLocaleTimeString(),
          actionLabel: 'Restore Screen Sharing',
          onAction: handleRestoreScreenShare,
          recordedForReview: true,
        });

        if (policy.pauseOnScreenShareLoss) {
          setIsExamPaused(true);
          setPauseReason({
            title: _ts('screen_sharing_interrupted_2b914f'),
            message:
              _ts('continuous_screen_sharing_is_req_b2346d'),
          });
        }
      };
    }
  };

  // Re-enable Screen Sharing Action
  const handleRestoreScreenShare = async () => {
    try {
      const { stream } = await requestScreenCapture();
      screenStreamRef.current = stream;
      attachScreenTrackEndedListener(stream);
      setIsScreenSharing(true);
      if (currentSessionId) {
        updateChecklistState(currentSessionId, { activeScreenShare: true });
        logEvent(currentSessionId, {
          category: 'screen_share_interruption',
          severity: 'informational',
          title: _ts('screen_sharing_restored_2db778'),
          description: _ts('student_successfully_re_establis_6a13f2'),
        });
      }
      recordTelemetryEvent(
        'screen_share_interruption',
        'informational',
        'Screen Sharing Restored',
        'Student successfully re-established the required screen capture stream.'
      );
    } catch (err: any) {
      showAlert({
        title: _ts('screen_sharing_failed_c623a6'),
        message: err.message || 'Could not restore screen sharing. Please grant permission in the browser dialog.',
        severity: 'critical',
        timestamp: new Date().toLocaleTimeString(),
      });
    }
  };

  // Resume Exam Action from Pause Overlay
  const handleResumeExam = async () => {
    // If fullscreen is not active, enforce entering fullscreen first
    if (!isCurrentlyFullscreen()) {
      const ok = await enterFullscreen();
      setIsFullscreen(ok);
      if (!ok) {
        setPauseReason({
          title: _ts('full_screen_re_entry_required_d48297'),
          message: _ts('you_must_grant_full_screen_acces_bb0287'),
        });
        return;
      }
    }
    await lockKeyboard().catch(() => {});
    try {
      window.focus();
    } catch (e) {}
    setIsExamPaused(false);
    if (currentSessionId) {
      setSessionStatus(currentSessionId, 'in_progress');
      logEvent(currentSessionId, {
        category: 'timing_event',
        severity: 'informational',
        title: _ts('assessment_resumed_ec2fa8'),
        description: _ts('exam_was_resumed_after_verifying_0d7784'),
      });
    }
  };

  // Transition from Pre-Flight Setup to in_exam
  const handleReadyToStart = async (streams: {
    screenStream?: MediaStream;
    userMediaStream?: MediaStream;
    candidatePhoto?: string;
    candidateEmbedding?: Float32Array;
  }) => {
    setStartError(null);
    if (isStudent && isAssessmentLockedByCompletion) {
      setStartError('You have already completed this assessment and cannot start another attempt.');
      stopAllMediaTracks(streams.screenStream || null);
      stopAllMediaTracks(streams.userMediaStream || null);
      return;
    }

    // Initialize attempt in PostgreSQL BEFORE entering exam stage
    if (assessment.id && assessment.id.length === 36) {
      try {
        const res = await startAttemptApi(assessment.id);
        setPgAttemptId(res.attemptId);
        try {
          const procRes = await apiClient.post<any>(`/proctoring/sessions/${res.attemptId}/start`, {
            assessmentId: assessment.id,
          });
          if (procRes && procRes.data?.id) {
            const sid = procRes.data.id;
            serverSessionIdRef.current = sid;
            setServerSessionId(sid);
            startProctorRecording(sid, streams.screenStream, streams.userMediaStream);
            // Send pre-flight verification events to PostgreSQL in parallel without blocking exam entry
            void Promise.allSettled([
              apiClient.post(`/proctoring/sessions/${sid}/telemetry`, {
                category: 'camera_monitoring',
                severity: 'informational',
                title: _ts('webcam_presence_verified_ea4d27'),
                description: _ts('student_granted_camera_access_an_65438d'),
                clientTimestamp: Date.now(),
                relativeSeconds: 0,
              }),
              apiClient.post(`/proctoring/sessions/${sid}/telemetry`, {
                category: 'screen_share_monitoring',
                severity: 'informational',
                title: _ts('screen_capture_stream_active_775113'),
                description: _ts('continuous_screen_sharing_initia_cf5feb'),
                clientTimestamp: Date.now(),
                relativeSeconds: 0,
              }),
              apiClient.post(`/proctoring/sessions/${sid}/telemetry`, {
                category: 'fullscreen_monitoring',
                severity: 'informational',
                title: _ts('fullscreen_lockdown_engaged_46e781'),
                description: _ts('browser_window_entered_fullscree_a83eb0'),
                clientTimestamp: Date.now(),
                relativeSeconds: 0,
              }),
              apiClient.post(`/proctoring/sessions/${sid}/telemetry`, {
                category: 'jitsi_conference',
                severity: 'informational',
                title: _ts('google_meet_conference_bridge_co_6183e3'),
                description: `Live video proctoring session joined via Google Meet: ${jitsiEndpoints.webUrl}. Audio and video streams are transmitting.`,
                clientTimestamp: Date.now(),
                relativeSeconds: 0,
              }),
              apiClient.post(`/proctoring/sessions/${sid}/telemetry`, {
                category: 'timing_event',
                severity: 'informational',
                title: _ts('assessment_timer_started_6fe78d'),
                description: `Exam session launched with ${questions.length} questions under policy: ${policy.name}.`,
                clientTimestamp: Date.now(),
                relativeSeconds: 0,
              }),
            ]);
          }
        } catch (pErr) {
          console.warn('Notice: Backend start proctoring session error:', pErr);
        }
      } catch (err: any) {
        const errMsg = err?.message || 'Unable to start this assessment. You may have already completed all allowed attempts.';
        setStartError(errMsg);
        stopAllMediaTracks(streams.screenStream || null);
        stopAllMediaTracks(streams.userMediaStream || null);
        fetchMyAttempts().catch(() => {});
        return;
      }
    }

    hasSubmittedRef.current = false;
    transitionGracePeriodRef.current = Date.now() + 3000;
    // Save streams in ref
    if (streams.screenStream) {
      screenStreamRef.current = streams.screenStream;
      setIsScreenSharing(true);
      attachScreenTrackEndedListener(streams.screenStream);
    }
    if (streams.userMediaStream) {
      userMediaStreamRef.current = streams.userMediaStream;
      setActiveUserMediaStream(streams.userMediaStream);
      if (policy.requireMicrophone) setIsMicActive(true);
      if (policy.requireWebcam) setIsWebcamActive(true);
    }
    if (streams.candidatePhoto) {
      setCandidateBaselinePhoto(streams.candidatePhoto);
    }
    if (streams.candidateEmbedding) {
      setCandidateBaselineEmbedding(streams.candidateEmbedding);
    }

    // Initialize Session in Zustand store
    const session = initiateSession({
      assessmentId: assessment.id,
      assessmentTitle: assessment.title,
      learnerId: candidateId,
      learnerName: candidateName,
      policyLevel,
    });
    setCurrentSessionId(session.id);
    setSessionStatus(session.id, 'in_progress');

    // Register candidate baseline photo and ArcFace embedding with backend proctoring service
    if (streams.candidatePhoto) {
      apiClient
        .post(`/proctoring/sessions/${session.id}/baseline-photo`, {
          photo: streams.candidatePhoto,
          candidateName,
          studentId: candidateId,
          examId: assessment.id,
          sessionId: session.id,
        })
        .catch(() => {});
    }
    if (streams.candidateEmbedding) {
      apiClient
        .post(`/proctoring/sessions/${session.id}/reference-embedding`, {
          embedding: Array.from(streams.candidateEmbedding),
          candidateName,
        })
        .catch(() => {});
    }

    // Dispatch immediate proctoring notification to admin & assessment creator
    try {
      useAuthStore.getState().notifyStudentStartedProctoredExam({
        assessmentId: assessment.id,
        assessmentTitle: assessment.title,
        studentId: candidateId,
        studentName: candidateName,
        proctoringMode: (assessment as any).proctoringMode || assessment.mode || 'Manual / Monitored Live Proctor',
        creatorId: (assessment as any).createdBy || (assessment as any).instructorId || (assessment as any).trainerId,
      });
    } catch (notifErr) {
      console.warn('Notice: Failed to dispatch proctoring notification:', notifErr);
    }

    updateChecklistState(session.id, {
      activeScreenShare: !!streams.screenStream,
      activeMic: policy.requireMicrophone && !!streams.userMediaStream,
      activeWebcam: policy.requireWebcam && !!streams.userMediaStream,
      isFullscreen: isCurrentlyFullscreen(),
      isOnline: navigator.onLine,
      jitsiRoomName: jitsiEndpoints.roomName,
      jitsiRoomUrl: jitsiEndpoints.webUrl,
      jitsiStatus: 'connected',
    });

    logEvent(session.id, {
      category: 'jitsi_conference',
      severity: 'informational',
      title: _ts('google_meet_conference_bridge_co_6183e3'),
      description: `Live video proctoring session joined via Google Meet: ${jitsiEndpoints.webUrl}. Audio and video streams are transmitting.`,
      technicalMetadata: { roomName: jitsiEndpoints.roomName, provider: 'meet.google.com', role: 'Candidate' },
    });

    logEvent(session.id, {
      category: 'timing_event',
      severity: 'informational',
      title: _ts('assessment_timer_started_6fe78d'),
      description: `Exam session launched with ${questions.length} questions under policy: ${policy.name}.`,
    });

    // Notify real-time proctoring wall that candidate has officially started the exam
    try {
      proctoringSocket.emit('STUDENT_EXAM_STARTED', {
        studentId: candidateId,
        studentName: candidateName,
        rollNo: user?.rollNo || getShortNumericId(candidateId),
        assessmentId: assessment.id,
        sessionId: serverSessionId || currentSessionId || '',
        startedAt: new Date().toISOString(),
      });
    } catch (e) {}

    transitionGracePeriodRef.current = Date.now() + 800;
    const fsNow = isCurrentlyFullscreen();
    setIsFullscreen(fsNow);
    fullscreenExitArmedRef.current = fsNow;
    setStage('in_exam');
  };

  const currentQ = questions[currentQIndex];

  const isQuestionAnswered = (qId: string) => {
    const val = selectedAnswers[qId];
    if (val === undefined || val === null) return false;
    if (typeof val === 'string') {
      const trimmed = val.trim();
      if (!trimmed || trimmed === '[]') return false;
      return true;
    }
    return Boolean(val);
  };

  const answeredCount = questions.filter((q) => isQuestionAnswered(q.id)).length;
  const unansweredCount = questions.length - answeredCount;

  const handleSelectSingleAnswer = (optId: string) => {
    if (isAfterEnd && isStudent) return; // Read-only lockdown
    setSelectedAnswers((prev) => ({ ...prev, [currentQ.id]: optId }));
    setSaveStatus('Saving...');
    if (pgAttemptId) {
      saveAnswerApi(pgAttemptId, currentQ.id, optId)
        .then(() => setSaveStatus('Saved'))
        .catch(() => setSaveStatus('Saved'));
    } else {
      setTimeout(() => setSaveStatus('Saved'), 300);
    }
  };

  const handleToggleMultipleChoiceAnswer = (optId: string) => {
    if (isAfterEnd && isStudent) return;
    let existing: string[] = [];
    try {
      const val = selectedAnswers[currentQ.id];
      if (val) {
        const parsed = JSON.parse(val);
        existing = Array.isArray(parsed) ? parsed : [val];
      }
    } catch {
      existing = (selectedAnswers[currentQ.id] || '').split(',').map((s) => s.trim()).filter(Boolean);
    }

    const updated = existing.includes(optId)
      ? existing.filter((id) => id !== optId)
      : [...existing, optId];

    const serialized = JSON.stringify(updated);
    setSelectedAnswers((prev) => ({
      ...prev,
      [currentQ.id]: updated.length > 0 ? serialized : '',
    }));
    setSaveStatus('Saving...');
    if (pgAttemptId) {
      saveAnswerApi(pgAttemptId, currentQ.id, serialized)
        .then(() => setSaveStatus('Saved'))
        .catch(() => setSaveStatus('Saved'));
    } else {
      setTimeout(() => setSaveStatus('Saved'), 300);
    }
  };

  const handleTextAnswerChange = (text: string) => {
    if (isAfterEnd && isStudent) return;
    setSelectedAnswers((prev) => ({ ...prev, [currentQ.id]: text }));
    setSaveStatus('Saving...');
    if (textSaveTimeoutRef.current) {
      clearTimeout(textSaveTimeoutRef.current);
    }
    textSaveTimeoutRef.current = setTimeout(() => {
      if (pgAttemptId) {
        saveAnswerApi(pgAttemptId, currentQ.id, text)
          .then(() => setSaveStatus('Saved'))
          .catch(() => setSaveStatus('Saved'));
      } else {
        setSaveStatus('Saved');
      }
    }, 600);
  };

  const handleSelectAnswer = handleSelectSingleAnswer;

  const toggleFlag = (qId: string) => {
    if (flaggedQIds.includes(qId)) {
      setFlaggedQIds(flaggedQIds.filter((q) => q !== qId));
    } else {
      setFlaggedQIds([...flaggedQIds, qId]);
    }
  };

  const handleSubmitExam = async (submissionReason?: any) => {
    if (hasSubmittedRef.current) return;
    hasSubmittedRef.current = true;

    const cleanReason = typeof submissionReason === 'string' ? submissionReason : undefined;
    const effectiveReason = cleanReason || forcedSubmissionReason;
    if (effectiveReason) {
      setForcedSubmissionReason(effectiveReason);
    }

    if (isAfterEnd && isStudent && !effectiveReason) {
      hasSubmittedRef.current = false;
      alert('Assessment closed: Access period has ended and no further submissions are accepted.');
      setIsSubmitModalOpen(false);
      return;
    }

    setIsSubmitModalOpen(false);
    setIsSubmitting(true);

    try {
      // Flush pending text answer if any
      if (textSaveTimeoutRef.current && currentQ && pgAttemptId) {
        clearTimeout(textSaveTimeoutRef.current);
        const lastAns = selectedAnswers[currentQ.id];
        if (lastAns !== undefined) {
          await saveAnswerApi(pgAttemptId, currentQ.id, String(lastAns)).catch(() => {});
        }
      }

      // Stop & finalize proctoring video recording before stopping media tracks
      const targetUploadSessionId = serverSessionIdRef.current || serverSessionId || pgAttemptId;
      const uploadedRecordingUrl = await stopAndFinalizeProctorRecording(targetUploadSessionId).catch(() => null);

      // Stop streams cleanly
      stopAllMediaTracks(screenStreamRef.current);
      stopAllMediaTracks(userMediaStreamRef.current);
      setActiveUserMediaStream(null);
      setIsScreenSharing(false);
      setIsMicActive(false);
      setIsWebcamActive(false);

      // Finalize Proctoring Session in store
      if (currentSessionId) {
        setSessionStatus(currentSessionId, 'submitted');
        logEvent(currentSessionId, {
          category: 'timing_event',
          severity: 'informational',
          title: _ts('assessment_submitted_b0c419'),
          description: `Student finalized and submitted attempt (${answeredCount} answered of ${questions.length}).`,
        });

        if (uploadedRecordingUrl) {
          attachRecording(currentSessionId, {
            recordingUrl: uploadedRecordingUrl,
            duration: recordingSeconds,
            isSimulated: false,
          });
        }
      }

      // Persist attempt & answers in PostgreSQL if active
      let calculatedScore = Math.round((answeredCount / (questions.length || 1)) * 100);
      const passThreshold = assessment.passingMarks || assessment.passmark || 70;
      let isExamPassed = calculatedScore >= passThreshold;

      if (pgAttemptId) {
        // Submit attempt to backend with a fast network race (max 5s timeout)
        try {
          const submitPromise = submitAttemptApi(pgAttemptId);
          const timeoutPromise = new Promise<null>((resolve) => setTimeout(() => resolve(null), 5000));
          const submitRes = await Promise.race([submitPromise, timeoutPromise]);
          if (submitRes) {
            calculatedScore = submitRes.percentage ?? submitRes.score ?? calculatedScore;
            isExamPassed = Boolean(submitRes.passed);
          }
        } catch (err) {
          console.warn('Backend attempt submit warning:', err);
        }

        // Fire-and-forget background sync
        recordTelemetryEvent(
          'timing_event',
          'informational',
          'Assessment Submitted',
          `Student finalized and submitted attempt (${answeredCount} answered of ${questions.length}). Score: ${calculatedScore}%.`
        );
        useAssessmentStore.getState().fetchMyAttempts().catch(() => {});
        useProctoringStore.getState().fetchMySessions().catch(() => {});
      }

      setFinalScore(calculatedScore);
      setPassed(isExamPassed);

      // Automatic Certificate Generation if candidate passed
      if (isExamPassed) {
        // 1. Dedicated Assessment Certificate (always key by user UUID, never rollNo)
        if (assessment.certificateConfig?.enabled !== false) {
          useCertificateStore.getState().issueAssessmentCertificate({
            assessment,
            learner: {
              id: candidateUserId,
              name: candidateName,
              email: candidateEmail,
            },
            scoreAchieved: calculatedScore,
            completionPercentage: 100,
          });
        }

        // 2. Course Certificate if part of an enrolled course
        if (assessment.courseId) {
          const course = useCourseStore.getState().getCourseById(assessment.courseId);
          if (course && course.certificateConfig?.enabled !== false) {
            useCertificateStore.getState().issueCourseCertificate({
              course,
              learner: {
                id: candidateUserId,
                name: candidateName,
                email: candidateEmail,
              },
              scoreAchieved: calculatedScore,
              completionPercentage: 100,
            });
          }
        }
      }

      // Gamification Quiz Points calculation with deduplication
      try {
        const reward = useGamificationStore.getState().recordQuizSubmission(
          candidateUserId,
          assessment.id,
          assessment.title,
          calculatedScore
        );
        setQuizReward(reward);
      } catch (e) {
        console.warn('Gamification quiz award error:', e);
      }

      // Automatically release browser fullscreen upon completing examination
      exitFullscreen().catch(() => {});
      stopAllMediaTracks(screenStreamRef.current);
      stopAllMediaTracks(userMediaStreamRef.current);

      // Notify real-time proctoring wall that candidate has ended and submitted the exam
      try {
        proctoringSocket.emit('STUDENT_EXAM_SUBMITTED', {
          studentId: candidateId,
          studentName: candidateName,
          rollNo: user?.rollNo || getShortNumericId(candidateId),
          assessmentId: assessment.id,
          sessionId: serverSessionId || currentSessionId || '',
          reason: effectiveReason ? `Auto-submitted: ${effectiveReason}` : 'Completed and submitted examination',
          submittedAt: new Date().toISOString(),
        });
        useProctoringStore.getState().removeLiveCandidate(candidateId, assessment.id);
        proctoringSocket.disconnect();
      } catch (e) {}

      setStage('results');
    } catch (e) {
      console.error('Submission error fallback:', e);
      setStage('results');
    } finally {
      setIsSubmitting(false);
    }
  };
  handleSubmitExamRef.current = handleSubmitExam;

  // Immediate reaction when proctor/administrator force stops exam
  useEffect(() => {
    if (stage !== 'in_exam') return;

    const handleTerminatedSignal = (data: any) => {
      if (!data) return;
      const targetId = String(data.studentId || data.learnerId || data.targetStudentId || '').toLowerCase().trim();
      const myId = String(candidateId || user?.id || '').toLowerCase().trim();
      const myRoll = String(user?.rollNo || '').toLowerCase().trim();

      const isTarget =
        !targetId ||
        targetId === myId ||
        targetId === myRoll ||
        (targetId.length >= 3 && myId.includes(targetId)) ||
        (myId.length >= 3 && targetId.includes(myId)) ||
        (targetId.length >= 3 && myRoll.includes(targetId)) ||
        (myRoll.length >= 3 && targetId.includes(myRoll));

      if (isTarget) {
        console.warn('[ExamPlayer] Termination / Auto-submit signal received:', data);
        const reason = data.reason || 'PROCTORING_THIRD_WARNING';
        setForcedSubmissionReason(reason);
        handleSubmitExamRef.current(reason);
      }
    };

    const unsubTerm = proctoringSocket.on('EXAM_TERMINATED', handleTerminatedSignal);
    const unsubStop = proctoringSocket.on('ADMIN_FORCE_STOP', handleTerminatedSignal);
    const unsubAuto = proctoringSocket.on('EXAM_AUTO_SUBMITTED', (data: any) => {
      handleTerminatedSignal({
        ...data,
        reason: data?.reason || 'PROCTORING_THIRD_WARNING',
      });
    });
    const unsubSuspended = proctoringSocket.on('account:suspended', () => {
      expireStoredSession();
      window.location.assign('/login');
    });
    return () => {
      unsubTerm?.();
      unsubStop?.();
      unsubAuto?.();
      unsubSuspended?.();
    };
  }, [stage, candidateId, user?.id, user?.rollNo]);

  // Ensure fullscreen and media tracks are automatically released when leaving exam or arriving at results
  useEffect(() => {
    if (stage === 'results') {
      exitFullscreen().catch(() => {});
      stopAllMediaTracks(screenStreamRef.current);
      stopAllMediaTracks(userMediaStreamRef.current);
      proctoringSocket.disconnect();
    }
  }, [stage]);

  const unloadStateRef = useRef({
    stage,
    candidateId,
    candidateName,
    assessmentId: assessment?.id,
    sessionId: serverSessionId || currentSessionId || '',
    rollNo: user?.rollNo || getShortNumericId(candidateId),
  });
  unloadStateRef.current = {
    stage,
    candidateId,
    candidateName,
    assessmentId: assessment?.id,
    sessionId: serverSessionId || currentSessionId || '',
    rollNo: user?.rollNo || getShortNumericId(candidateId),
  };

  useEffect(() => {
    const handleBeforeUnload = () => {
      try {
        const cur = unloadStateRef.current;
        if (cur.stage === 'in_exam' && cur.assessmentId) {
          proctoringSocket.emit('STUDENT_EXAM_SUBMITTED', {
            studentId: cur.candidateId,
            studentName: cur.candidateName,
            rollNo: cur.rollNo,
            assessmentId: cur.assessmentId,
            sessionId: cur.sessionId,
            reason: 'Candidate navigated away or closed exam tab',
            submittedAt: new Date().toISOString(),
          });
        }
      } catch (e) {}
      proctoringSocket.disconnect();
    };

    window.addEventListener('beforeunload', handleBeforeUnload);

    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
      handleBeforeUnload();
      exitFullscreen().catch(() => {});
      stopAllMediaTracks(screenStreamRef.current);
      stopAllMediaTracks(userMediaStreamRef.current);
      proctoringSocket.disconnect();
    };
  }, []);

  const formatTimer = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  if (!assessment) {
    if (isLoadingApi) {
      return (
        <div style={{ maxWidth: '680px', margin: '80px auto', padding: '0 16px', textAlign: 'center' }}>
          <div className="card" style={{ padding: '48px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '16px' }}>
            <div className="spin-slow" style={{ width: '40px', height: '40px', border: '3px solid rgba(84, 71, 255, 0.2)', borderTopColor: '#5447FF', borderRadius: '50%' }} />
            <h2 style={{ fontSize: '1.25rem', fontWeight: 700, margin: 0 }}>{_ts('loading_assessment_session_2ec407')}</h2>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem', margin: 0 }}>
              {_ts('connecting_to_secure_environment_07b636')}
            </p>
          </div>
        </div>
      );
    }

    return (
      <div style={{ maxWidth: '680px', margin: '40px auto', padding: '0 16px', textAlign: 'center' }}>
        <div className="card" style={{ padding: '36px' }}>
          <h2 style={{ fontSize: '1.4rem', fontWeight: 700, marginBottom: '8px' }}>{_ts('assessment_not_found_6413d9')}</h2>
          <p style={{ color: 'var(--text-secondary)', marginBottom: '24px' }}>
            {_ts('the_assessment_you_are_trying_to_d30183')}
          </p>
          <button onClick={() => navigate('/assessments')} className="btn btn-primary">
            {_ts('return_to_assessments_f27b17')}
          </button>
        </div>
      </div>
    );
  }

  // -------------------------------------------------------------
  // ALREADY COMPLETED / MAX ATTEMPTS REACHED GUARD
  // -------------------------------------------------------------
  if (isStudent && stage === 'readiness' && (isAssessmentLockedByCompletion || startError)) {
    return (
      <div style={{ maxWidth: '680px', margin: '40px auto', padding: '0 16px' }}>
        <div className="card" style={{ padding: '36px', textAlign: 'center' }}>
          <div style={{
            width: '64px',
            height: '64px',
            borderRadius: '50%',
            background: startError ? 'rgba(239, 68, 68, 0.12)' : 'rgba(16, 185, 129, 0.12)',
            color: startError ? 'var(--danger)' : 'var(--success)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            margin: '0 auto 16px'
          }}>
            {startError ? <Lock size={30} /> : <CheckCircle2 size={32} />}
          </div>
          <span className={`badge ${startError ? 'badge-danger' : 'badge-success'}`} style={{ fontSize: '0.85rem', marginBottom: '10px' }}>
            {startError ? _ts('attempt_restricted_8aac9e') : _ts('assessment_completed_2b4630')}
          </span>
          <h1 style={{ fontSize: '1.6rem', fontWeight: 800, marginBottom: '8px' }}>
            {assessment.title}
          </h1>
          <p className="text-secondary" style={{ fontSize: '0.95rem', marginBottom: '20px' }}>
            {startError || 'You have already completed this assessment. Your submission and any earned certificate have been recorded.'}
          </p>
          {completedAttemptForExam && (
            <div style={{
              padding: '16px',
              background: 'var(--bg-input)',
              borderRadius: 'var(--radius-md)',
              border: '1px solid var(--border-subtle)',
              fontSize: '0.875rem',
              marginBottom: '24px',
              textAlign: 'left',
              display: 'grid',
              gap: '6px',
            }}>
              <div><strong>{_ts('status_24a23d')}</strong> {completedAttemptForExam.passed ? _ts('passed_a0d062') : _ts('submitted_5c835c')}</div>
              <div><strong>{_ts('recorded_score_13b451')}</strong> {completedAttemptForExam.percentage ?? 0}% ({completedAttemptForExam.score ?? 0} / {assessment.totalMarks || 100})</div>
            </div>
          )}
          <div style={{ display: 'flex', justifyContent: 'center', gap: '12px', flexWrap: 'wrap' }}>
            <Link to="/my-assessments" className="btn btn-primary">
              <ArrowLeft size={16} /> {_ts('back_to_my_assessments_990ca4')}
            </Link>
            <Link to="/my-certificates" className="btn btn-secondary">
              <Award size={16} /> {_ts('view_my_certificates_594cb4')}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // -------------------------------------------------------------
  // SCHEDULED OPENING (BEFORE START DATE) RESTRICTION
  // -------------------------------------------------------------
  if (isBeforeStart && isStudent) {
    return (
      <div style={{ maxWidth: '680px', margin: '40px auto', padding: '0 16px' }}>
        <div className="card" style={{ padding: '36px', textAlign: 'center' }}>
          <div style={{
            width: '64px',
            height: '64px',
            borderRadius: '50%',
            background: 'rgba(37, 99, 235, 0.12)',
            color: 'var(--primary)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            margin: '0 auto 16px'
          }}>
            <Clock size={32} />
          </div>
          <span className="badge badge-warning" style={{ fontSize: '0.85rem', marginBottom: '10px' }}>
            {_ts('scheduled_assessment_d8c92b')}
          </span>
          <h1 style={{ fontSize: '1.6rem', fontWeight: 800, marginBottom: '8px' }}>
            {assessment.title}
          </h1>
          <p className="text-secondary" style={{ fontSize: '0.95rem', marginBottom: '20px' }}>
            {_ts('this_assessment_will_be_availabl_246373')}{' '}
            <strong style={{ color: 'var(--text-main)' }}>
              {startDate?.toLocaleString(undefined, { dateStyle: 'full', timeStyle: 'short' })}
            </strong>.
          </p>
          <div style={{
            padding: '16px',
            background: 'var(--bg-input)',
            borderRadius: 'var(--radius-md)',
            border: '1px solid var(--border-subtle)',
            fontSize: '0.85rem',
            marginBottom: '24px',
            textAlign: 'left'
          }}>
            <div style={{ fontWeight: 600, marginBottom: '6px' }}>{_ts('assessment_information_1f2262')}</div>
            <div>{_ts('bull_total_duration_e299ce')} {assessment.durationMinutes || 45} {_ts('minutes_640fd0')}</div>
            <div>{_ts('bull_total_marks_a2de31')} {assessment.totalMarks || 100} {_ts('marks_pass_05da8b')} {assessment.passingMarks || 70} {_ts('marks_28cc41')}</div>
            <div>{_ts('bull_maximum_attempts_allowed_e6ef5f')} {assessment.maxAttempts || 2}</div>
            <div>{_ts('bull_institution_timezone_fb90e7')} {user?.timezone || 'Institution Local Time'}</div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'center', gap: '12px' }}>
            <Link to="/assessments" className="btn btn-primary">
              <ArrowLeft size={16} /> {_ts('return_to_assessments_f27b17')}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // -------------------------------------------------------------
  // POST-DEADLINE (AFTER END DATE) READ-ONLY ACCESS
  // -------------------------------------------------------------
  if (isAfterEnd && isStudent && stage === 'readiness') {
    return (
      <div style={{ maxWidth: '720px', margin: '40px auto', padding: '0 16px' }}>
        <div className="card" style={{ padding: '36px' }}>
          <div style={{
            background: 'rgba(239, 68, 68, 0.08)',
            border: '1px solid rgba(239, 68, 68, 0.25)',
            borderRadius: 'var(--radius-md)',
            padding: '14px 18px',
            marginBottom: '24px',
            display: 'flex',
            alignItems: 'center',
            gap: '12px',
            color: 'var(--danger)'
          }}>
            <Lock size={24} style={{ flexShrink: 0 }} />
            <div>
              <div style={{ fontWeight: 700, fontSize: '0.95rem' }}>{_ts('assessment_closed_mdash_view_onl_8bd42e')}</div>
              <div style={{ fontSize: '0.82rem', opacity: 0.9 }}>
                {_ts('the_access_period_for_this_asses_e9f71a')}{' '}
                <strong>{endDate?.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}</strong>{_ts('new_attempts_and_answer_submissi_ff223f')}
              </div>
            </div>
          </div>

          <h1 style={{ fontSize: '1.6rem', fontWeight: 800, marginBottom: '8px' }}>
            {assessment.title}
          </h1>
          <p className="text-secondary text-xs" style={{ marginBottom: '20px' }}>
            {_ts('course_a3ba97')} {assessment.courseId || 'General Assessment'} {_ts('bull_8d0ebc')} {assessment.durationMinutes || 45} {_ts('minutes_bull_1af425')} {assessment.totalMarks || 100} {_ts('total_marks_cda39a')}
          </p>

          <div style={{
            background: 'var(--bg-input)',
            borderRadius: 'var(--radius-md)',
            padding: '18px',
            marginBottom: '24px',
            fontSize: '0.875rem'
          }}>
            <h4 style={{ margin: '0 0 10px 0', fontSize: '0.95rem' }}>{_ts('instructions_rules_7fcfc2')}</h4>
            <p style={{ margin: 0, color: 'var(--text-secondary)', lineHeight: 1.6 }}>
              {assessment.instructions || 'Read all instructions carefully. Answer all questions within the allocated timeframe.'}
            </p>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
            <Link to="/assessments" className="btn btn-secondary">
              <ArrowLeft size={16} /> {_ts('all_assessments_add5de')}
            </Link>

            <div style={{ display: 'flex', gap: '10px' }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  const textContent = `VENILEARN ASSESSMENT QUESTION PAPER\nAssessment: ${assessment.title}\nCourse: ${assessment.courseId || 'General'}\nTotal Marks: ${assessment.totalMarks || 100}\nDuration: ${assessment.durationMinutes || 45} mins\n========================================\n\n` +
                    questions.map((q: any, idx: number) => `Q${idx + 1}. [${q.points || 1} mark(s)] ${q.prompt}\n${(q.options || []).map((o: any, oidx: number) => `   (${String.fromCharCode(65 + oidx)}) ${o.text}`).join('\n')}\n`).join('\n');
                  const blob = new Blob([textContent], { type: 'text/plain;charset=utf-8' });
                  const url = URL.createObjectURL(blob);
                  const link = document.createElement('a');
                  link.href = url;
                  link.download = `${assessment.title.toLowerCase().replace(/[^a-z0-9]/g, '_')}_question_paper.txt`;
                  link.click();
                  URL.revokeObjectURL(url);
                }}
              >
                <Download size={14} /> {_ts('download_question_paper_2c3898')}
              </button>

              {existingAssessmentCert && (
                <Link to="/my-certificates" className="btn btn-primary" style={{ gap: '6px' }}>
                  <Award size={14} /> {_ts('view_earned_certificate_c58df5')}
                </Link>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // -------------------------------------------------------------
  // ADMIN / TRAINER INSPECTION MODE (Admins/Trainers do not take exams)
  // -------------------------------------------------------------
  if (isPrivileged && !adminSimulationMode && stage === 'readiness') {
    return (
      <div style={{ maxWidth: '1000px', margin: '30px auto', padding: '0 20px' }}>
        <div className="card" style={{ padding: '0', overflow: 'hidden' }}>
          {/* Header Banner */}
          <div
            style={{
              padding: '24px',
              background: 'linear-gradient(135deg, rgba(99, 102, 241, 0.1) 0%, rgba(168, 85, 247, 0.05) 100%)',
              borderBottom: '1px solid var(--border-subtle)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap', marginBottom: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span className="badge badge-primary" style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', textTransform: 'uppercase', fontSize: '0.72rem', fontWeight: 700 }}>
                  <FileText size={12} /> {_ts('paper_inspection_mode_918918')}
                </span>
                <span className="badge badge-secondary" style={{ fontSize: '0.72rem' }}>
                  {_ts('admin_trainer_no_student_attempt_91e5fc')}
                </span>
              </div>
              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => navigate('/assessments')}
                  style={{ gap: '6px' }}
                >
                  <ArrowLeft size={14} /> {_ts('back_to_assessments_da2a44')}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => window.print()}
                  style={{ gap: '6px' }}
                >
                  <Printer size={14} /> {_ts('print_paper_3be4a0')}
                </button>
              </div>
            </div>

            <h1 style={{ fontSize: '1.6rem', fontWeight: 800, margin: '0 0 6px 0', color: 'var(--text-main)' }}>
              {assessment.title}
            </h1>
            <p className="text-secondary text-xs" style={{ margin: 0 }}>
              {_ts('course_a3ba97')} <strong style={{ color: 'var(--text-main)' }}>{assessment.courseId || 'General Assessment'}</strong> {_ts('bull_8d0ebc')}{' '}
              {assessment.durationMinutes || 45} {_ts('minutes_bull_1af425')} {assessment.totalMarks || 100} {_ts('total_marks_bull_passing_score_5c61d3')}{' '}
              {assessment.passingMarks || Math.round((assessment.totalMarks || 100) * 0.7)} {_ts('points_75dd5f')}
            </p>
          </div>

          {/* Quick Stats & Controls Bar */}
          <div
            style={{
              padding: '12px 24px',
              background: 'var(--bg-input)',
              borderBottom: '1px solid var(--border-subtle)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '12px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '16px', fontSize: '0.82rem' }}>
              <span>{_ts('total_questions_91e3b7')} <strong>{questions.length}</strong></span>
              <span>{_ts('proctoring_mode_61d726')} <strong>{assessment.proctoringMode === 'automated' ? _ts('ai_telemetry_auto_9404f8') : assessment.proctoringMode === 'manual' ? 'Google Meet Live' : assessment.proctoringMode === 'combined' ? 'AI + Google Meet' : 'Standard'}</strong></span>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setShowAdminAnswerKeys(!showAdminAnswerKeys)}
                style={{
                  gap: '6px',
                  borderColor: showAdminAnswerKeys ? 'var(--primary)' : 'var(--border-subtle)',
                  color: showAdminAnswerKeys ? 'var(--primary)' : 'var(--text-muted)'
                }}
              >
                {showAdminAnswerKeys ? <Eye size={13} /> : <EyeOff size={13} />}
                {showAdminAnswerKeys ? _ts('answer_keys_visible_1c3ee3') : _ts('answer_keys_hidden_780e21')}
              </button>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => setAdminSimulationMode(true)}
                style={{ gap: '6px' }}
                title={_ts('simulate_student_test_taking_exp_02c781')}
              >
                <Play size={13} /> {_ts('run_learner_simulation_a12b2b')}
              </button>
            </div>
          </div>

          {/* Paper Content */}
          <div style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
            {assessment.instructions && (
              <div
                style={{
                  background: 'rgba(99, 102, 241, 0.05)',
                  border: '1px solid rgba(99, 102, 241, 0.2)',
                  borderRadius: '10px',
                  padding: '14px 18px',
                  fontSize: '0.85rem',
                }}
              >
                <strong>{_ts('candidate_examination_instructio_4bfb11')}</strong>
                <p style={{ margin: '4px 0 0 0', color: 'var(--text-muted)' }}>{assessment.instructions}</p>
              </div>
            )}

            {questions.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '40px 20px', color: 'var(--text-muted)' }}>
                {_ts('no_questions_configured_in_this__c9759c')}
              </div>
            ) : (
              questions.map((q: any, idx: number) => {
                const qNum = idx + 1;
                const opts = q.options || [];

                return (
                  <div
                    key={q.id || `q-${idx}`}
                    style={{
                      padding: '18px 20px',
                      background: 'var(--bg-input)',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: '12px',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                      <span style={{ fontWeight: 700, fontSize: '0.95rem' }}>{_ts('question_a97ea5')} {qNum}</span>
                      <div style={{ display: 'flex', gap: '6px' }}>
                        <span className="badge badge-secondary text-xs" style={{ textTransform: 'capitalize' }}>
                          {q.type?.replace('_', ' ')}
                        </span>
                        <span className="badge badge-primary text-xs font-semibold">
                          {q.points || 1} {Number(q.points) === 1 ? _ts('point_2a3cd5') : _ts('points_75dd5f')}
                        </span>
                      </div>
                    </div>

                    <p style={{ margin: '0 0 14px 0', fontSize: '0.92rem', fontWeight: 600 }}>{q.prompt}</p>

                    {opts.length > 0 && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                        {opts.map((opt: any, optIdx: number) => {
                          const isCorrect = Boolean(opt.isCorrect);
                          const isHighlight = showAdminAnswerKeys && isCorrect;

                          return (
                            <div
                              key={opt.id || `opt-${optIdx}`}
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                padding: '9px 12px',
                                borderRadius: '8px',
                                background: isHighlight ? 'rgba(16, 185, 129, 0.08)' : 'var(--bg-card)',
                                border: isHighlight ? '1.5px solid #10B981' : '1px solid var(--border-subtle)',
                              }}
                            >
                              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                <span
                                  style={{
                                    width: '20px',
                                    height: '20px',
                                    borderRadius: '5px',
                                    background: isHighlight ? '#10B981' : 'var(--bg-input)',
                                    color: isHighlight ? '#FFFFFF' : 'var(--text-muted)',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    fontSize: '0.75rem',
                                    fontWeight: 700,
                                  }}
                                >
                                  {String.fromCharCode(65 + optIdx)}
                                </span>
                                <span style={{ fontSize: '0.86rem', color: isHighlight ? 'var(--text-main)' : 'var(--text-muted)' }}>
                                  {opt.text}
                                </span>
                              </div>

                              {isHighlight && (
                                <span
                                  style={{
                                    fontSize: '0.72rem',
                                    fontWeight: 700,
                                    color: '#10B981',
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '4px',
                                  }}
                                >
                                  <CheckCircle2 size={12} /> {_ts('correct_key_4d653c')}
                                </span>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {showAdminAnswerKeys && (q.explanation || q.rubric) && (
                      <div
                        style={{
                          marginTop: '12px',
                          padding: '10px 12px',
                          background: 'rgba(99, 102, 241, 0.05)',
                          borderLeft: '3px solid var(--primary)',
                          borderRadius: '4px',
                          fontSize: '0.82rem',
                          color: 'var(--text-muted)',
                        }}
                      >
                        <strong style={{ color: 'var(--primary)' }}>{_ts('grading_key_note_8d5617')} </strong>
                        {q.explanation || q.rubric}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    );
  }

  // -------------------------------------------------------------
  // STAGE 1: PRE-EXAM PROCTORING SETUP (FEATURE A)
  // -------------------------------------------------------------
  if (stage === 'readiness') {
    return (
      <VeniGuardSetup
        assessment={assessment}
        policy={policy}
        sessionId={serverSessionId || currentSessionId || undefined}
        onReadyToStart={handleReadyToStart}
        onCancel={() => navigate('/assessments')}
      />
    );
  }

  // -------------------------------------------------------------
  // STAGE 2: LIVE PROCTORED EXAM INTERFACE (FEATURE B, C, D, E)
  // -------------------------------------------------------------
  if (stage === 'in_exam') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', maxWidth: '1280px', margin: '0 auto', padding: '16px' }}>
        {/* VeniGuard Monitoring Status Header */}
        <VeniGuardStatusPanel
          policy={policy}
          candidateName={candidateName}
          candidateId={candidateId}
          isScreenSharing={isScreenSharing}
          isMicActive={isMicActive}
          isWebcamActive={isWebcamActive}
          isOnline={isOnline}
          recordingSeconds={recordingSeconds}
          meetUrl={(assessment as any)?.googleMeetUrl || assessment?.jitsiRoomId}
        />

        {/* Availability Status Banners */}
        {isBeforeStart && isPrivileged && (
          <div style={{
            background: 'rgba(37, 99, 235, 0.12)',
            border: '1px solid rgba(37, 99, 235, 0.35)',
            borderRadius: 'var(--radius-md)',
            padding: '12px 16px',
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            color: 'var(--primary)'
          }}>
            <Eye size={18} />
            <span style={{ fontSize: '0.85rem' }}>
              <strong>{_ts('admin_creator_preview_mode_1ae45b')}</strong> {_ts('this_assessment_is_scheduled_to__fa34db')}{' '}
              {startDate?.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}{_ts('unauthorized_students_cannot_acc_28de96')}
            </span>
          </div>
        )}

        {isAfterEnd && (
          <div style={{
            background: 'rgba(239, 68, 68, 0.1)',
            border: '1px solid rgba(239, 68, 68, 0.35)',
            borderRadius: 'var(--radius-md)',
            padding: '12px 16px',
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            color: 'var(--danger)'
          }}>
            <Lock size={18} />
            <span style={{ fontSize: '0.85rem' }}>
              <strong>{_ts('assessment_closed_mdash_view_onl_033922')}</strong> {_ts('the_assessment_deadline_was_7236a3')}{' '}
              {endDate?.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}{_ts('all_responses_are_read_only_and__ac6bbc')}
            </span>
          </div>
        )}

        {/* Top Sticky Question & Timer Bar */}
        <div
          style={{
            background: 'var(--bg-card)',
            border: '1px solid var(--border-subtle)',
            borderRadius: 'var(--radius-lg)',
            padding: '12px 20px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '12px',
          }}
        >
          <div>
            <div style={{ fontWeight: 800, fontSize: '1rem', color: 'var(--text-main)' }}>
              {assessment.title}
            </div>
            <div className="text-muted text-xs">
              {_ts('question_a97ea5')} {currentQIndex + 1} {_ts('of_8bf885')} {questions.length} {_ts('bull_8d0ebc')} {answeredCount} {_ts('answered_6fdb28')}{unansweredCount} {_ts('remaining_488efe')}
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
            {/* Autosave status indicator */}
            <span
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
                fontSize: '0.75rem',
                color: saveStatus === 'Saved' ? 'var(--success)' : 'var(--warning)',
                fontWeight: 600,
              }}
            >
              <Save size={13} /> {saveStatus}
            </span>

            {/* Countdown timer */}
            <div
              style={{
                background: timeLeftSeconds < 300 ? 'var(--danger-bg)' : 'var(--info-bg)',
                border: timeLeftSeconds < 300 ? '1px solid var(--danger-border)' : '1px solid var(--info-border)',
                color: timeLeftSeconds < 300 ? 'var(--danger-text, var(--danger))' : 'var(--info-text, var(--primary))',
                padding: '6px 14px',
                borderRadius: 'var(--radius-md)',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                fontWeight: 800,
                fontSize: '1.05rem',
                fontFamily: 'monospace',
              }}
            >
              <Clock size={16} />
              <span>{formatTimer(timeLeftSeconds)}</span>
            </div>

            <button
              className="btn btn-primary btn-sm"
              onClick={() => setIsSubmitModalOpen(true)}
              style={{ fontWeight: 700 }}
            >
              {_ts('submit_exam_3efd81')}
            </button>
          </div>
        </div>

        {/* Main Grid: Question Content on Left (75%), Navigator on Right (25%) */}
        <div className="exam-layout-grid">
          {/* Question Box */}
          <div className="card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', minHeight: '460px' }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
                <span className="badge badge-primary">{_ts('question_a97ea5')} {currentQIndex + 1} {_ts('bull_8d0ebc')} {currentQ.points} {_ts('points_75dd5f')}</span>
                <button
                  className={`btn btn-secondary btn-sm ${flaggedQIds.includes(currentQ.id) ? 'btn-outline' : ''}`}
                  onClick={() => toggleFlag(currentQ.id)}
                  style={{ gap: '4px', fontSize: '0.75rem' }}
                >
                  <Flag
                    size={13}
                    fill={flaggedQIds.includes(currentQ.id) ? _ts('var_warning_083e9b') : 'none'}
                    color={flaggedQIds.includes(currentQ.id) ? _ts('var_warning_083e9b') : _ts('currentcolor_be92d0')}
                  />
                  {flaggedQIds.includes(currentQ.id) ? _ts('flagged_for_review_36e836') : _ts('flag_question_f35546')}
                </button>
              </div>

              <h2 style={{ fontSize: '1.2rem', marginBottom: '20px', lineHeight: 1.5, fontWeight: 700 }}>
                {currentQ.prompt}
              </h2>

              {/* Answer options / text response area */}
              {(!currentQ.options || currentQ.options.length === 0 || currentQ.type === 'short_answer' || currentQ.type === 'essay') ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
                      {_ts('your_written_response_case_study_5d15ec')}
                    </span>
                    <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                      {(selectedAnswers[currentQ.id] || '').trim().length} {_ts('characters_bull_9bda16')} {(selectedAnswers[currentQ.id] || '').trim().split(/\s+/).filter(Boolean).length} {_ts('words_89759e')}
                    </span>
                  </div>
                  <textarea
                    rows={8}
                    value={selectedAnswers[currentQ.id] || ''}
                    onChange={(e) => handleTextAnswerChange(e.target.value)}
                    placeholder={_ts('type_your_comprehensive_answer_c_446611')}
                    disabled={isAfterEnd && isStudent}
                    style={{
                      width: '100%',
                      padding: '14px 16px',
                      borderRadius: 'var(--radius-md)',
                      background: 'var(--bg-input)',
                      border: '1px solid var(--border-subtle)',
                      color: 'var(--text-main)',
                      fontSize: '0.95rem',
                      fontFamily: 'inherit',
                      lineHeight: 1.6,
                      resize: 'vertical',
                      outline: 'none',
                      transition: 'border-color 0.2s ease',
                      boxSizing: 'border-box',
                    }}
                    onFocus={(e) => (e.target.style.borderColor = '#2563EB')}
                    onBlur={(e) => (e.target.style.borderColor = 'var(--border-subtle)')}
                  />
                  <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                    {_ts('your_response_is_automatically_s_74637c')}
                  </span>
                </div>
              ) : currentQ.type === 'multiple_choice' ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <span style={{ fontSize: '0.82rem', color: 'var(--primary)', fontWeight: 700, marginBottom: '2px' }}>
                    {_ts('select_all_options_that_apply_dfc2a1')}
                  </span>
                  {currentQ.options?.map((opt: any) => {
                    let isChecked = false;
                    try {
                      const val = selectedAnswers[currentQ.id];
                      if (val) {
                        const parsed = JSON.parse(val);
                        isChecked = Array.isArray(parsed) ? parsed.includes(opt.id) : parsed === opt.id;
                      }
                    } catch {
                      isChecked = (selectedAnswers[currentQ.id] || '').split(',').map((s) => s.trim()).includes(opt.id);
                    }

                    return (
                      <label
                        key={opt.id}
                        onClick={() => handleToggleMultipleChoiceAnswer(opt.id)}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '12px',
                          padding: '14px 18px',
                          borderRadius: 'var(--radius-md)',
                          background: isChecked ? 'var(--info-bg)' : 'var(--bg-input)',
                          border: isChecked ? '2px solid var(--primary)' : '1px solid var(--border-subtle)',
                          cursor: 'pointer',
                          transition: 'var(--transition)',
                        }}
                      >
                        <input
                          type="checkbox"
                          name={`question-${currentQ.id}`}
                          checked={isChecked}
                          onChange={() => {}}
                          style={{ accentColor: 'var(--primary)', width: '16px', height: '16px', cursor: 'pointer' }}
                        />
                        <span
                          style={{
                            fontSize: '0.92rem',
                            color: isChecked ? 'var(--primary)' : 'var(--text-main)',
                            fontWeight: isChecked ? 700 : 400,
                          }}
                        >
                          {opt.text}
                        </span>
                      </label>
                    );
                  })}
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {currentQ.options?.map((opt: any) => {
                    const isChecked = selectedAnswers[currentQ.id] === opt.id;

                    return (
                      <label
                        key={opt.id}
                        onClick={() => handleSelectSingleAnswer(opt.id)}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '12px',
                          padding: '14px 18px',
                          borderRadius: 'var(--radius-md)',
                          background: isChecked ? 'var(--info-bg)' : 'var(--bg-input)',
                          border: isChecked ? '2px solid var(--primary)' : '1px solid var(--border-subtle)',
                          cursor: 'pointer',
                          transition: 'var(--transition)',
                        }}
                      >
                        <input
                          type="radio"
                          name={`question-${currentQ.id}`}
                          checked={isChecked}
                          onChange={() => {}}
                          style={{ accentColor: 'var(--primary)', width: '16px', height: '16px' }}
                        />
                        <span
                          style={{
                            fontSize: '0.92rem',
                            color: isChecked ? 'var(--primary)' : 'var(--text-main)',
                            fontWeight: isChecked ? 700 : 400,
                          }}
                        >
                          {opt.text}
                        </span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>

            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginTop: '24px',
                paddingTop: '16px',
                borderTop: '1px solid var(--border-subtle)',
              }}
            >
              <button
                className="btn btn-secondary"
                onClick={() => setCurrentQIndex(currentQIndex - 1)}
                disabled={currentQIndex === 0}
              >
                <ChevronLeft size={16} /> {_ts('previous_dd1f77')}
              </button>

              {currentQIndex === questions.length - 1 ? (
                <button
                  className="btn btn-primary"
                  onClick={() => setIsSubmitModalOpen(true)}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    fontWeight: 700,
                    background: 'linear-gradient(135deg, #2563EB 0%, #1D4ED8 100%)',
                    boxShadow: '0 2px 10px rgba(37, 99, 235, 0.35)',
                  }}
                >
                  <Send size={16} /> {_ts('submit_exam_3efd81')}
                </button>
              ) : (
                <button
                  className="btn btn-secondary"
                  onClick={() => setCurrentQIndex(currentQIndex + 1)}
                >
                  {_ts('next_10ac3d')} <ChevronRight size={16} />
                </button>
              )}
            </div>
          </div>

          {/* Question Navigator Grid */}
          <div className="card" style={{ padding: '18px', height: 'fit-content' }}>
            <h3 style={{ fontSize: '0.95rem', marginBottom: '14px', fontWeight: 700 }}>{_ts('question_navigator_250b0c')}</h3>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(42px, 1fr))',
                gap: '8px',
                marginBottom: '16px',
              }}
            >
              {questions.map((q, idx) => {
                const isCurrent = idx === currentQIndex;
                const isAnswered = isQuestionAnswered(q.id);
                const isFlagged = flaggedQIds.includes(q.id);

                return (
                  <button
                    key={q.id}
                    onClick={() => setCurrentQIndex(idx)}
                    style={{
                      height: '38px',
                      borderRadius: 'var(--radius-sm)',
                      background: isCurrent ? '#2563EB' : isAnswered ? 'rgba(16, 185, 129, 0.15)' : 'var(--bg-input)',
                      border: isCurrent
                        ? '2px solid #fff'
                        : isFlagged
                        ? '2px solid var(--warning)'
                        : isAnswered
                        ? '1px solid rgba(16, 185, 129, 0.4)'
                        : '1px solid var(--border-subtle)',
                      color: isCurrent ? '#fff' : isAnswered ? 'var(--success)' : 'var(--text-secondary)',
                      fontWeight: 700,
                      fontSize: '0.85rem',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      position: 'relative',
                    }}
                  >
                    {idx + 1}
                    {isFlagged && (
                      <span
                        style={{
                          position: 'absolute',
                          top: '2px',
                          right: '2px',
                          width: '6px',
                          height: '6px',
                          borderRadius: '50%',
                          background: 'var(--warning)',
                        }}
                      />
                    )}
                  </button>
                );
              })}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span style={{ width: '10px', height: '10px', background: '#2563EB', borderRadius: '2px' }} />
                <span>{_ts('current_question_f4aea0')}</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span style={{ width: '10px', height: '10px', background: 'var(--success)', borderRadius: '2px' }} />
                <span>{_ts('answered_6fdb28')}{answeredCount})</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span style={{ width: '10px', height: '10px', background: 'var(--warning)', borderRadius: '2px' }} />
                <span>{_ts('flagged_d3aaf0')}{flaggedQIds.length})</span>
              </div>
            </div>
          </div>
        </div>

        {/* Explainable Real-Time Alert Toast */}
        <VeniGuardAlertToast alert={currentAlert} onDismiss={() => setCurrentAlert(null)} />

        {/* Smart Pause and Recovery Overlay */}
        {isExamPaused && (
          <VeniGuardPauseOverlay
            reasonTitle={pauseReason.title}
            reasonMessage={pauseReason.message}
            isScreenNeeded={policy.requireScreenShare}
            isScreenActive={isScreenSharing}
            isNetActive={isOnline}
            isFullscreenNeeded={policy.requireFullscreen}
            isFullscreenActive={isFullscreen}
            isRecovering={false}
            onRetryScreenShare={handleRestoreScreenShare}
            onRetryFullscreen={async () => {
              const ok = await enterFullscreen();
              setIsFullscreen(ok);
              if (ok) {
                await lockKeyboard().catch(() => {});
                try { window.focus(); } catch (e) {}
                setIsExamPaused(false);
                if (currentSessionId) {
                  setSessionStatus(currentSessionId, 'in_progress');
                }
              }
            }}
            onRetryConnection={() => probeConnectionHealth().then(({ online }) => setIsOnline(online))}
            onResumeExam={handleResumeExam}
            answeredCount={answeredCount}
            totalQuestions={questions.length}
          />
        )}

        {/* Dedicated Full-Screen Submission & Finalizing Overlay */}
        {isSubmitting && (
          <div
            style={{
              position: 'fixed',
              inset: 0,
              background: 'rgba(5, 8, 22, 0.92)',
              backdropFilter: 'blur(10px)',
              zIndex: 10002,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#fff',
              padding: '24px',
              textAlign: 'center',
            }}
          >
            <div
              style={{
                width: '52px',
                height: '52px',
                border: '4px solid rgba(99, 102, 241, 0.25)',
                borderTopColor: '#6366f1',
                borderRadius: '50%',
                animation: 'spin 1s linear infinite',
                marginBottom: '20px',
              }}
            />
            <h3 style={{ fontSize: '1.25rem', fontWeight: 800, margin: '0 0 8px', color: '#f8fafc' }}>
              {_ts('finalizing_submitting_assessment_4e31e8')}
            </h3>
            <p style={{ fontSize: '0.85rem', color: '#94a3b8', margin: 0, maxWidth: '420px', lineHeight: 1.5 }}>
              {_ts('securing_answers_in_postgresql_d_2eda52')}
            </p>
          </div>
        )}

        {/* Confirmation Modal */}
        {isSubmitModalOpen && (
          <div className="modal-overlay" onClick={() => setIsSubmitModalOpen(false)}>
            <div className="modal-card" style={{ maxWidth: '480px' }} onClick={(e) => e.stopPropagation()}>
              <div className="modal-header">
                <h3 style={{ fontSize: '1.1rem', margin: 0, fontWeight: 800 }}>{_ts('confirm_exam_submission_9ef296')}</h3>
                <button onClick={() => setIsSubmitModalOpen(false)} style={{ color: 'var(--text-muted)' }}>
                  <X size={20} />
                </button>
              </div>

              <div className="modal-body">
                <p className="text-secondary text-sm" style={{ marginBottom: '16px' }}>
                  {_ts('are_you_ready_to_submit_your_att_86b284')}
                </p>

                <div
                  style={{
                    background: 'var(--bg-input)',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: 'var(--radius-md)',
                    padding: '12px 16px',
                    display: 'flex',
                    justifyContent: 'space-between',
                    marginBottom: '16px',
                    fontSize: '0.85rem',
                  }}
                >
                  <div>
                    <span className="text-muted text-xs">{_ts('answered_731c93')}</span>
                    <div style={{ fontWeight: 700, color: 'var(--success)' }}>
                      {answeredCount} / {questions.length}
                    </div>
                  </div>
                  <div>
                    <span className="text-muted text-xs">{_ts('unanswered_c06d3f')}</span>
                    <div style={{ fontWeight: 700, color: unansweredCount > 0 ? 'var(--danger)' : 'var(--text-muted)' }}>
                      {unansweredCount}
                    </div>
                  </div>
                  <div>
                    <span className="text-muted text-xs">{_ts('flagged_db095b')}</span>
                    <div style={{ fontWeight: 700, color: 'var(--warning)' }}>{flaggedQIds.length}</div>
                  </div>
                </div>

                {unansweredCount > 0 && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--warning)', fontSize: '0.8rem' }}>
                    <AlertTriangle size={16} />
                    <span>{_ts('you_have_00db7a')} {unansweredCount} {_ts('unanswered_questions_remaining_b107af')}</span>
                  </div>
                )}
              </div>

              <div className="modal-footer">
                <button className="btn btn-secondary" onClick={() => setIsSubmitModalOpen(false)}>
                  {_ts('return_to_exam_e25866')}
                </button>
                <button className="btn btn-primary" onClick={handleSubmitExam} style={{ fontWeight: 700 }}>
                  {_ts('yes_submit_final_answers_48ba4f')}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Student-Facing Proctoring Telemetry & Warning Widget */}
        {isProctored && (
          <StudentProctorWidget
            assessmentId={assessment.id}
            attemptId={pgAttemptId || undefined}
            sessionId={serverSessionId || currentSessionId || undefined}
            proctoringMode={proctorMode || assessment.proctoringMode || (assessment.proctoringRequired ? 'combined' : 'none')}
            mediaStream={activeUserMediaStream || userMediaStreamRef.current}
            screenStream={screenStreamRef.current}
            isScreenSharing={isScreenSharing}
            candidatePhoto={candidateBaselinePhoto}
            candidateEmbedding={candidateBaselineEmbedding}
            learnerId={user?.id || 'u-007'}
            learnerName={user?.displayName || 'Alex Thompson'}
            isExamActive={stage === 'in_exam'}
            onStreamChange={(s) => {
              userMediaStreamRef.current = s;
              setActiveUserMediaStream(s);
            }}
            onForceSubmit={(reason) => {
              setForcedSubmissionReason(reason);
              handleSubmitExam(reason);
            }}
          />
        )}
      </div>
    );
  }

  // -------------------------------------------------------------
  // STAGE 3: RESULTS & EVALUATION WITHHOLDING
  // -------------------------------------------------------------
  // Scores, grades, and answer keys are withheld until verified and released by trainer/admin
  const shouldWithholdResults = isStudent || isProctored || assessment?.aiGradingEnabled || (assessment as any)?.resultReleasePolicy !== 'immediate';
  if (shouldWithholdResults) {
    return (
      <div style={{ maxWidth: '720px', margin: '40px auto', padding: '0 16px' }}>
        <div className="card" style={{ textAlign: 'center', padding: '40px', borderRadius: 'var(--radius-xl)' }}>
          {forcedSubmissionReason && (
            <div
              style={{
                background: forcedSubmissionReason.toLowerCase().includes('terminat') || forcedSubmissionReason.toLowerCase().includes('stopped')
                  ? 'rgba(239, 68, 68, 0.15)'
                  : 'rgba(245, 158, 11, 0.12)',
                border: forcedSubmissionReason.toLowerCase().includes('terminat') || forcedSubmissionReason.toLowerCase().includes('stopped')
                  ? '2px solid rgba(239, 68, 68, 0.4)'
                  : '1px solid rgba(245, 158, 11, 0.3)',
                borderRadius: 'var(--radius-md)',
                padding: '16px 20px',
                marginBottom: '24px',
                display: 'flex',
                alignItems: 'center',
                gap: '14px',
                color: forcedSubmissionReason.toLowerCase().includes('terminat') || forcedSubmissionReason.toLowerCase().includes('stopped')
                  ? 'var(--danger)'
                  : '#f59e0b',
                textAlign: 'left',
              }}
            >
              <AlertTriangle size={28} style={{ flexShrink: 0 }} />
              <div>
                <div style={{ fontWeight: 800, fontSize: '0.98rem' }}>
                  {forcedSubmissionReason.toLowerCase().includes('terminat') || forcedSubmissionReason.toLowerCase().includes('stopped')
                    ? _ts('examination_terminated_by_admini_3f702b')
                    : _ts('automated_proctor_session_conclu_6347a7')}
                </div>
                <div style={{ fontSize: '0.84rem', opacity: 0.95, marginTop: '3px' }}>
                  {forcedSubmissionReason} {_ts('all_completed_responses_up_to_th_d12d50')}
                </div>
              </div>
            </div>
          )}

          <div
            style={{
              width: '80px',
              height: '80px',
              borderRadius: '50%',
              background: forcedSubmissionReason?.toLowerCase().includes('terminat') || forcedSubmissionReason?.toLowerCase().includes('stopped')
                ? 'rgba(239, 68, 68, 0.12)'
                : 'rgba(16, 185, 129, 0.12)',
              color: forcedSubmissionReason?.toLowerCase().includes('terminat') || forcedSubmissionReason?.toLowerCase().includes('stopped')
                ? '#ef4444'
                : '#10b981',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 16px auto',
              border: forcedSubmissionReason?.toLowerCase().includes('terminat') || forcedSubmissionReason?.toLowerCase().includes('stopped')
                ? '2px solid rgba(239, 68, 68, 0.3)'
                : '2px solid rgba(16, 185, 129, 0.3)',
              boxShadow: forcedSubmissionReason?.toLowerCase().includes('terminat') || forcedSubmissionReason?.toLowerCase().includes('stopped')
                ? '0 8px 24px rgba(239, 68, 68, 0.2)'
                : '0 8px 24px rgba(16, 185, 129, 0.2)',
            }}
          >
            {forcedSubmissionReason?.toLowerCase().includes('terminat') || forcedSubmissionReason?.toLowerCase().includes('stopped') ? (
              <Lock size={42} />
            ) : (
              <CheckCircle2 size={46} />
            )}
          </div>

          <div
            className={`badge ${
              forcedSubmissionReason?.toLowerCase().includes('terminat') || forcedSubmissionReason?.toLowerCase().includes('stopped')
                ? 'badge-danger'
                : 'badge-success'
            }`}
            style={{ fontSize: '0.82rem', padding: '4px 14px', marginBottom: '12px', fontWeight: 800 }}
          >
            {forcedSubmissionReason?.toLowerCase().includes('terminat') || forcedSubmissionReason?.toLowerCase().includes('stopped')
              ? _ts('examination_session_terminated_6ad844')
              : _ts('examination_submitted_successful_2c900e')}
          </div>

          <h1 style={{ fontSize: '1.8rem', marginBottom: '8px', fontWeight: 800, color: 'var(--text-main)' }}>
            {assessment.title}
          </h1>
          <p className="text-secondary text-xs" style={{ marginBottom: '28px' }}>
            {_ts('attempt_completed_on_26d10d')} {new Date().toLocaleDateString()} {_ts('at_7d0db3')} {new Date().toLocaleTimeString()}
          </p>

          {/* Pending Trainer Review & Release Notice */}
          <div
            style={{
              background: 'linear-gradient(135deg, rgba(37, 99, 235, 0.08) 0%, rgba(99, 102, 241, 0.06) 100%)',
              border: '1px solid rgba(59, 130, 246, 0.3)',
              borderRadius: 'var(--radius-lg)',
              padding: '20px 22px',
              marginBottom: '28px',
              textAlign: 'left',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px', color: '#38bdf8', fontWeight: 800, fontSize: '0.94rem' }}>
              <Lock size={18} /> {_ts('results_pending_instructor_evalu_bbcc08')}
            </div>
            <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
              {_ts('in_accordance_with_academic_eval_75bc92')}
            </p>
          </div>

          {/* Candidate & Proctoring Summary Box */}
          <div
            style={{
              background: 'var(--bg-input)',
              border: '1px solid var(--border-subtle)',
              borderRadius: 'var(--radius-lg)',
              padding: '20px',
              marginBottom: '32px',
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
              gap: '16px',
            }}
          >
            {candidateBaselinePhoto && (
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px' }}>
                <img
                  src={candidateBaselinePhoto}
                  alt="Candidate Identity"
                  style={{ width: '48px', height: '48px', borderRadius: '50%', objectFit: 'cover', border: '2px solid #10b981' }}
                />
                <span className="text-muted text-xs font-semibold">{_ts('verified_candidate_877638')}</span>
              </div>
            )}
            <div>
              <div className="text-muted text-xs font-semibold">{_ts('questions_attempted_f14a18')}</div>
              <div style={{ fontSize: '1.35rem', fontWeight: 800, color: 'var(--text-main)', marginTop: '4px' }}>
                {answeredCount} {_ts('of_8bf885')} {questions.length}
              </div>
            </div>
            <div>
              <div className="text-muted text-xs font-semibold">{_ts('proctoring_telemetry_e49cea')}</div>
              <div style={{ fontSize: '1.05rem', fontWeight: 700, color: '#10b981', marginTop: '6px' }}>
                {_ts('attached_encrypted_bd8971')}
              </div>
            </div>
            <div>
              <div className="text-muted text-xs font-semibold">{_ts('result_status_84f1b1')}</div>
              <div style={{ fontSize: '1.05rem', fontWeight: 700, color: '#f59e0b', marginTop: '6px' }}>
                {_ts('under_evaluation_5a6f00')}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'center', gap: '14px', flexWrap: 'wrap' }}>
            <button className="btn btn-primary" onClick={() => navigate('/assessments')} style={{ fontWeight: 700, padding: '10px 22px' }}>
              {_ts('return_to_assessments_f27b17')}
            </button>
            <button className="btn btn-secondary" onClick={() => navigate('/student-dashboard')} style={{ fontWeight: 600, padding: '10px 20px' }}>
              {_ts('student_dashboard_c6cb71')}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div style={{ maxWidth: '740px', margin: '30px auto', padding: '0 16px' }}>
      <div className="card" style={{ textAlign: 'center', padding: '36px' }}>
        {forcedSubmissionReason && (
          <div style={{
            background: 'rgba(239, 68, 68, 0.1)',
            border: '1px solid rgba(239, 68, 68, 0.3)',
            borderRadius: 'var(--radius-md)',
            padding: '14px 18px',
            marginBottom: '20px',
            display: 'flex',
            alignItems: 'center',
            gap: '12px',
            color: 'var(--danger)',
            textAlign: 'left'
          }}>
            <AlertTriangle size={22} style={{ flexShrink: 0 }} />
            <div>
              <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>{_ts('proctor_session_concluded_b45ee8')}</div>
              <div style={{ fontSize: '0.8rem', opacity: 0.9 }}>
                {forcedSubmissionReason} {_ts('all_responses_completed_prior_to_17e1c2')}
              </div>
            </div>
          </div>
        )}

        <div style={{
          width: '72px',
          height: '72px',
          borderRadius: '50%',
          background: passed ? 'var(--success-bg)' : 'var(--danger-bg)',
          color: passed ? 'var(--success)' : 'var(--danger)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          margin: '0 auto 16px'
        }}>
          {passed ? <Award size={40} /> : <AlertTriangle size={40} />}
        </div>

        <span className={`badge ${passed ? 'badge-passed' : 'badge-failed'}`} style={{ fontSize: '0.85rem', marginBottom: '8px' }}>
          {passed ? _ts('passed_evaluation_2eca1b') : _ts('score_below_pass_threshold_3ee625')}
        </span>

        <h1 style={{ fontSize: '1.8rem', marginBottom: '8px', fontWeight: 800 }}>{assessment.title}</h1>
        <p className="text-secondary text-xs" style={{ marginBottom: '24px' }}>
          {_ts('attempt_completed_on_26d10d')} {new Date().toLocaleDateString()} {_ts('at_7d0db3')} {new Date().toLocaleTimeString()}
        </p>

        {/* Score & Telemetry Display */}
        <div
          style={{
            background: 'var(--bg-input)',
            border: '1px solid var(--border-subtle)',
            borderRadius: 'var(--radius-xl)',
            padding: '24px',
            marginBottom: '28px',
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))',
            gap: '16px',
          }}
        >
          <div>
            <div className="text-muted text-xs font-semibold">{_ts('your_score_1e8863')}</div>
            <div style={{ fontSize: '2rem', fontWeight: 800, color: passed ? 'var(--success)' : 'var(--danger)' }}>
              {finalScore}%
            </div>
          </div>
          <div>
            <div className="text-muted text-xs font-semibold">{_ts('pass_threshold_f0c7ff')}</div>
            <div style={{ fontSize: '2rem', fontWeight: 800 }}>
              {assessment.passingMarks || 70}%
            </div>
          </div>
          <div>
            <div className="text-muted text-xs font-semibold">{_ts('veniguard_session_status_396483')}</div>
            <div style={{ fontSize: '1rem', fontWeight: 700, color: '#3B82F6', marginTop: '6px' }}>
              {_ts('recorded_bull_pending_review_ffade0')}
            </div>
          </div>
        </div>

        {/* Gamification Learning Points & Rank Rewards */}
        {quizReward && (
          <div
            style={{
              background: 'linear-gradient(135deg, rgba(30, 27, 75, 0.9) 0%, rgba(15, 23, 42, 0.95) 100%)',
              border: quizReward.rankChanged
                ? '2px solid #ffd700'
                : '1.5px solid rgba(129, 140, 248, 0.35)',
              borderRadius: 'var(--radius-lg)',
              padding: '20px 24px',
              marginBottom: '28px',
              textAlign: 'left',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '16px',
              boxShadow: quizReward.rankChanged ? '0 0 25px rgba(255, 215, 0, 0.25)' : 'none',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
              <div
                style={{
                  width: '46px',
                  height: '46px',
                  borderRadius: '14px',
                  background: 'rgba(245, 158, 11, 0.15)',
                  border: '1px solid rgba(245, 158, 11, 0.35)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#ffd700',
                  flexShrink: 0,
                }}
              >
                <Zap size={24} />
              </div>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <h4 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800, color: '#fff' }}>
                    {_ts('gamification_learning_points_cf7ce8')}
                  </h4>
                  {quizReward.rankChanged && (
                    <span
                      style={{
                        fontSize: '0.68rem',
                        fontWeight: 900,
                        background: '#ffd700',
                        color: '#0f172a',
                        padding: '2px 8px',
                        borderRadius: '999px',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                      }}
                    >
                      <Sparkles size={11} /> {_ts('rank_promoted_edfe37')}
                    </span>
                  )}
                </div>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: '3px' }}>
                  {quizReward.totalAwarded > 0 ? (
                    <>
                      {_ts('earned_0c194b')} <strong>+{quizReward.totalAwarded} {_ts('xp_9b57db')}</strong>
                      {quizReward.completionAwarded && ' (+15 completion)'}
                      {quizReward.scoreBonusAwarded && ` (+${finalScore >= 95 ? 15 : 10} score bonus)`}
                      {' for this assessment submission.'}
                    </>
                  ) : (
                    'Submission verified. Eligible points for this assessment have already been claimed.'
                  )}
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                  {_ts('scholar_standing_7ed208')}
                </div>
                <div style={{ fontSize: '1.15rem', fontWeight: 900, color: '#ffd700' }}>
                  {quizReward.newPoints.toLocaleString()} {_ts('xp_9b57db')}
                </div>
              </div>
              <RankBadge tier={getRankForPoints(quizReward.newPoints)} size="sm" />
            </div>
          </div>
        )}

        {/* Explainable Fair Review Notice */}
        <div
          style={{
            background: 'rgba(37, 99, 235, 0.08)',
            border: '1px solid rgba(59, 130, 246, 0.25)',
            borderRadius: 'var(--radius-md)',
            padding: '14px 18px',
            marginBottom: '28px',
            textAlign: 'left',
            display: 'flex',
            alignItems: 'flex-start',
            gap: '12px',
          }}
        >
          <Shield size={20} color="#3B82F6" style={{ flexShrink: 0, marginTop: '2px' }} />
          <div style={{ fontSize: '0.82rem', lineHeight: 1.5, color: 'var(--text-secondary)' }}>
            <strong style={{ color: 'var(--text-main)' }}>{_ts('explainable_proctoring_transpare_623d8c')} </strong>
            {_ts('your_session_telemetry_timestamp_071a3c')}
          </div>
        </div>

        {/* Certificate & Points Unlocked Banner */}
        {passed && (assessment.certificateConfig?.enabled !== false || assessment.courseId) && (
          <div style={{
            background: 'linear-gradient(135deg, rgba(16, 185, 129, 0.12), rgba(6, 182, 212, 0.12))',
            border: '1px solid rgba(16, 185, 129, 0.35)',
            borderRadius: 'var(--radius-md)',
            padding: '16px 20px',
            marginBottom: '24px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
            textAlign: 'left'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <Award size={28} color="var(--success)" />
              <div>
                <div style={{ fontWeight: 700, fontSize: '0.95rem', color: 'var(--success)' }}>
                  {_ts('assessment_certificate_points_un_883e78')}
                </div>
                <div className="text-secondary text-xs">
                  {_ts('your_qualifying_score_9a44e0')}{finalScore}{_ts('met_all_passing_requirements_9f8a1e')}
                  {(assessment.completionPoints || assessment.certificateConfig?.completionPoints) ? (
                    <strong style={{ color: 'var(--primary)', marginLeft: '6px' }}>
                      +{assessment.completionPoints || assessment.certificateConfig?.completionPoints} {_ts('reward_points_awarded_3ad06a')}
                    </strong>
                  ) : null}
                </div>
              </div>
            </div>
            <Link to="/my-certificates" className="btn btn-primary btn-sm" style={{ flexShrink: 0, gap: '6px' }}>
              <Award size={14} /> {_ts('view_in_my_certificates_47cc06')}
            </Link>
          </div>
        )}

        {/* Action Buttons */}
        <div style={{ display: 'flex', justifyContent: 'center', gap: '14px', flexWrap: 'wrap' }}>
          <Link
            to={currentSessionId ? `/my-proctoring-report/${currentSessionId}` : '/my-proctoring-reports'}
            className="btn btn-primary"
            style={{ gap: '8px', fontWeight: 700 }}
          >
            <FileText size={16} /> {_ts('view_my_proctoring_report_a23723')}
          </Link>
          <Link to="/assessments" className="btn btn-secondary">
            {_ts('all_assessments_add5de')}
          </Link>
          <Link to="/dashboard" className="btn btn-secondary">
            {_ts('return_to_dashboard_e76bd3')}
          </Link>
        </div>
      </div>
    </div>
  );
};
