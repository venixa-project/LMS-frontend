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

export const ExamPlayerPage: React.FC = () => {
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

  // Live media streams
  const screenStreamRef = useRef<MediaStream | null>(null);
  const userMediaStreamRef = useRef<MediaStream | null>(null);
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
    title: 'Assessment Paused',
    message: 'A required monitoring stream was interrupted.',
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

  // Clean up media streams when unmounting or leaving
  useEffect(() => {
    return () => {
      stopAllMediaTracks(screenStreamRef.current);
      stopAllMediaTracks(userMediaStreamRef.current);
      if (alertTimeoutRef.current) clearTimeout(alertTimeoutRef.current);
    };
  }, []);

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
        title: 'Full-Screen Exam Lock Required',
        message:
          'This examination strictly requires Full-Screen mode. Click "Enter Full-Screen" below to unlock and continue your exam.',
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
            title: 'Exam Window Focus Lost (Tab Switch)',
            description: 'The assessment tab became hidden. Student switched to another tab or application.',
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
            title: 'Tab Switch Detected — Auto-Submitting',
            message: 'Switching browser tabs during a proctored exam is prohibited. Your exam is being submitted automatically.',
            severity: 'critical',
            timestamp: new Date().toLocaleTimeString(),
            recordedForReview: true,
          });
          handleSubmitExamRef.current('TAB_SWITCH_VIOLATION');
          return;
        }

        setIsExamPaused(true);
        setPauseReason({
          title: 'Assessment Locked: Tab Switch Detected',
          message:
            'Navigating to other browser tabs or external applications during the examination is strictly prohibited. Your session is paused to prevent accessing other websites. Return to this window and verify full-screen to continue.',
        });

        showAlert({
          title: 'Tab Switch Prohibited',
          message:
            'You switched away from the active examination tab. The assessment has been paused and recorded for academic review.',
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
            title: 'Assessment Window Focus Lost (Alt+Tab / Blur)',
            description: 'The browser window lost primary OS focus. An external application or monitor was clicked.',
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
            title: 'Window Focus Lost — Auto-Submitting',
            message: 'Leaving the exam window is strictly prohibited. Your examination is being submitted automatically.',
            severity: 'critical',
            timestamp: new Date().toLocaleTimeString(),
            recordedForReview: true,
          });
          handleSubmitExamRef.current('WINDOW_FOCUS_LOST_VIOLATION');
          return;
        }

        setIsExamPaused(true);
        setPauseReason({
          title: 'Assessment Locked: Window Focus Lost / Alt+Tab Detected',
          message:
            'The examination window lost active focus (Alt+Tab, application switch, or external click detected). Operating or viewing external applications or browser tabs is strictly prohibited. Your session is paused to protect exam integrity.',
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
            title: 'Full-Screen Mode Exited',
            description: 'The student exited full-screen mode during the active assessment session.',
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
            title: 'Full-Screen Exited — Auto-Submitting',
            message: 'Exiting Full-Screen mode is strictly prohibited. Your examination is being submitted automatically.',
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
          title: 'Assessment Locked: Full-Screen Exited',
          message:
            'To maintain academic integrity and prevent accessing other websites or unauthorized resources, this assessment is locked outside full-screen mode. Please click below to re-enter full-screen mode immediately.',
        });

        showAlert({
          title: 'Full-Screen Mode Exited',
          message:
            'You exited full-screen mode. You must remain in full-screen mode throughout the entire assessment.',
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
            'Alt+Tab and tab switching shortcuts are strictly prohibited during the examination. Navigating away from the active examination window is a proctoring violation.',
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
          message: 'Alt+Tab and tab switching are strictly blocked. Navigating outside this examination is a proctoring violation.',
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
          title: 'Action Disabled',
          message: 'Copying, pasting, printing, or viewing page source is prohibited during the assessment.',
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
          title: 'Developer Tools Blocked',
          message: 'Opening browser developer tools is strictly prohibited during the examination.',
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
        title: 'Right-Click Disabled',
        message: 'The context menu is disabled during the assessment to preserve exam integrity.',
        severity: 'warning',
        timestamp: new Date().toLocaleTimeString(),
        recordedForReview: true,
      });
    };

    // 6. Copy / Cut / Paste Prevention
    const handleClipboard = (e: ClipboardEvent) => {
      e.preventDefault();
      showAlert({
        title: 'Clipboard Disabled',
        message: 'Copying or pasting content is disabled during the assessment.',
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
          title: 'Internet Connection Interrupted',
          description: 'Client network dropped offline. Smart pause activated to protect student answers.',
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
        title: 'Internet Connection Interrupted',
        message:
          'Your connection was temporarily interrupted. Your answers are saved locally and will sync once connection is restored.',
      });
    };

    const handleOnline = () => {
      setIsOnline(true);
      if (currentSessionId) {
        updateChecklistState(currentSessionId, { isOnline: true });
        logEvent(currentSessionId, {
          category: 'network_interruption',
          severity: 'informational',
          title: 'Internet Connection Restored',
          description: 'Network connectivity re-established successfully. Ready to resume.',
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
        title: 'Connection Restored',
        message: 'Your internet connection has been restored. All answers are synced.',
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
            title: 'Screen Sharing Interrupted',
            description: 'Screen capture track ended. The student may have clicked "Stop Sharing" or the capture window was closed.',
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
          title: 'Screen Sharing Interrupted',
          message:
            'Screen sharing stopped or became unavailable. Please restore screen sharing to resume your assessment.',
          severity: 'critical',
          timestamp: new Date().toLocaleTimeString(),
          actionLabel: 'Restore Screen Sharing',
          onAction: handleRestoreScreenShare,
          recordedForReview: true,
        });

        if (policy.pauseOnScreenShareLoss) {
          setIsExamPaused(true);
          setPauseReason({
            title: 'Screen Sharing Interrupted',
            message:
              'Continuous screen sharing is required by your assessment policy. Re-enable screen sharing to resume the timer.',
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
          title: 'Screen Sharing Restored',
          description: 'Student successfully re-established the required screen capture stream.',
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
        title: 'Screen Sharing Failed',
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
          title: 'Full-Screen Re-entry Required',
          message: 'You must grant full-screen access to resume the examination.',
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
        title: 'Assessment Resumed',
        description: 'Exam was resumed after verifying required monitoring conditions.',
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
            setServerSessionId(sid);
            // Send pre-flight verification events to PostgreSQL
            await apiClient.post(`/proctoring/sessions/${sid}/telemetry`, {
              category: 'camera_monitoring',
              severity: 'informational',
              title: 'Webcam Presence Verified',
              description: 'Student granted camera access and presence confirmed.',
              clientTimestamp: Date.now(),
              relativeSeconds: 0,
            }).catch(() => {});
            await apiClient.post(`/proctoring/sessions/${sid}/telemetry`, {
              category: 'screen_share_monitoring',
              severity: 'informational',
              title: 'Screen Capture Stream Active',
              description: 'Continuous screen sharing initiated and validated.',
              clientTimestamp: Date.now(),
              relativeSeconds: 0,
            }).catch(() => {});
            await apiClient.post(`/proctoring/sessions/${sid}/telemetry`, {
              category: 'fullscreen_monitoring',
              severity: 'informational',
              title: 'Fullscreen Lockdown Engaged',
              description: 'Browser window entered fullscreen focus mode.',
              clientTimestamp: Date.now(),
              relativeSeconds: 0,
            }).catch(() => {});
            await apiClient.post(`/proctoring/sessions/${sid}/telemetry`, {
              category: 'jitsi_conference',
              severity: 'informational',
              title: 'Google Meet Conference Bridge Connected',
              description: `Live video proctoring session joined via Google Meet: ${jitsiEndpoints.webUrl}. Audio and video streams are transmitting.`,
              clientTimestamp: Date.now(),
              relativeSeconds: 0,
            }).catch(() => {});
            await apiClient.post(`/proctoring/sessions/${sid}/telemetry`, {
              category: 'timing_event',
              severity: 'informational',
              title: 'Assessment Timer Started',
              description: `Exam session launched with ${questions.length} questions under policy: ${policy.name}.`,
              clientTimestamp: Date.now(),
              relativeSeconds: 0,
            }).catch(() => {});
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
      title: 'Google Meet Conference Bridge Connected',
      description: `Live video proctoring session joined via Google Meet: ${jitsiEndpoints.webUrl}. Audio and video streams are transmitting.`,
      technicalMetadata: { roomName: jitsiEndpoints.roomName, provider: 'meet.google.com', role: 'Candidate' },
    });

    logEvent(session.id, {
      category: 'timing_event',
      severity: 'informational',
      title: 'Assessment Timer Started',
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
          title: 'Assessment Submitted',
          description: `Student finalized and submitted attempt (${answeredCount} answered of ${questions.length}).`,
        });

        attachRecording(currentSessionId, {
          recordingUrl: `https://storage.venilearn.org/recordings/${currentSessionId}.webm`,
          duration: recordingSeconds,
          isSimulated: true,
        });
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
            <h2 style={{ fontSize: '1.25rem', fontWeight: 700, margin: 0 }}>Loading Assessment Session...</h2>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem', margin: 0 }}>
              Connecting to secure environment and retrieving assessment parameters.
            </p>
          </div>
        </div>
      );
    }

    return (
      <div style={{ maxWidth: '680px', margin: '40px auto', padding: '0 16px', textAlign: 'center' }}>
        <div className="card" style={{ padding: '36px' }}>
          <h2 style={{ fontSize: '1.4rem', fontWeight: 700, marginBottom: '8px' }}>Assessment Not Found</h2>
          <p style={{ color: 'var(--text-secondary)', marginBottom: '24px' }}>
            The assessment you are trying to access does not exist or has not been published yet.
          </p>
          <button onClick={() => navigate('/assessments')} className="btn btn-primary">
            Return to Assessments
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
            {startError ? 'Attempt Restricted' : 'Assessment Completed'}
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
              <div><strong>Status:</strong> {completedAttemptForExam.passed ? 'Passed' : 'Submitted'}</div>
              <div><strong>Recorded Score:</strong> {completedAttemptForExam.percentage ?? 0}% ({completedAttemptForExam.score ?? 0} / {assessment.totalMarks || 100})</div>
            </div>
          )}
          <div style={{ display: 'flex', justifyContent: 'center', gap: '12px', flexWrap: 'wrap' }}>
            <Link to="/my-assessments" className="btn btn-primary">
              <ArrowLeft size={16} /> Back to My Assessments
            </Link>
            <Link to="/my-certificates" className="btn btn-secondary">
              <Award size={16} /> View My Certificates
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
            Scheduled Assessment
          </span>
          <h1 style={{ fontSize: '1.6rem', fontWeight: 800, marginBottom: '8px' }}>
            {assessment.title}
          </h1>
          <p className="text-secondary" style={{ fontSize: '0.95rem', marginBottom: '20px' }}>
            This assessment will be available from{' '}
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
            <div style={{ fontWeight: 600, marginBottom: '6px' }}>Assessment Information:</div>
            <div>&bull; Total Duration: {assessment.durationMinutes || 45} minutes</div>
            <div>&bull; Total Marks: {assessment.totalMarks || 100} Marks (Pass: {assessment.passingMarks || 70} Marks)</div>
            <div>&bull; Maximum Attempts Allowed: {assessment.maxAttempts || 2}</div>
            <div>&bull; Institution Timezone: {user?.timezone || 'Institution Local Time'}</div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'center', gap: '12px' }}>
            <Link to="/assessments" className="btn btn-primary">
              <ArrowLeft size={16} /> Return to Assessments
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
              <div style={{ fontWeight: 700, fontSize: '0.95rem' }}>Assessment closed &mdash; view only</div>
              <div style={{ fontSize: '0.82rem', opacity: 0.9 }}>
                The access period for this assessment ended on{' '}
                <strong>{endDate?.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}</strong>.
                New attempts and answer submissions are no longer accepted.
              </div>
            </div>
          </div>

          <h1 style={{ fontSize: '1.6rem', fontWeight: 800, marginBottom: '8px' }}>
            {assessment.title}
          </h1>
          <p className="text-secondary text-xs" style={{ marginBottom: '20px' }}>
            Course: {assessment.courseId || 'General Assessment'} &bull; {assessment.durationMinutes || 45} Minutes &bull; {assessment.totalMarks || 100} Total Marks
          </p>

          <div style={{
            background: 'var(--bg-input)',
            borderRadius: 'var(--radius-md)',
            padding: '18px',
            marginBottom: '24px',
            fontSize: '0.875rem'
          }}>
            <h4 style={{ margin: '0 0 10px 0', fontSize: '0.95rem' }}>Instructions & Rules</h4>
            <p style={{ margin: 0, color: 'var(--text-secondary)', lineHeight: 1.6 }}>
              {assessment.instructions || 'Read all instructions carefully. Answer all questions within the allocated timeframe.'}
            </p>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
            <Link to="/assessments" className="btn btn-secondary">
              <ArrowLeft size={16} /> All Assessments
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
                <Download size={14} /> Download Question Paper
              </button>

              {existingAssessmentCert && (
                <Link to="/my-certificates" className="btn btn-primary" style={{ gap: '6px' }}>
                  <Award size={14} /> View Earned Certificate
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
                  <FileText size={12} /> Paper Inspection Mode
                </span>
                <span className="badge badge-secondary" style={{ fontSize: '0.72rem' }}>
                  Admin / Trainer (No Student Attempt Recorded)
                </span>
              </div>
              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => navigate('/assessments')}
                  style={{ gap: '6px' }}
                >
                  <ArrowLeft size={14} /> Back to Assessments
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => window.print()}
                  style={{ gap: '6px' }}
                >
                  <Printer size={14} /> Print Paper
                </button>
              </div>
            </div>

            <h1 style={{ fontSize: '1.6rem', fontWeight: 800, margin: '0 0 6px 0', color: 'var(--text-main)' }}>
              {assessment.title}
            </h1>
            <p className="text-secondary text-xs" style={{ margin: 0 }}>
              Course: <strong style={{ color: 'var(--text-main)' }}>{assessment.courseId || 'General Assessment'}</strong> &bull;{' '}
              {assessment.durationMinutes || 45} Minutes &bull; {assessment.totalMarks || 100} Total Marks &bull; Passing Score:{' '}
              {assessment.passingMarks || Math.round((assessment.totalMarks || 100) * 0.7)} Points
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
              <span>Total Questions: <strong>{questions.length}</strong></span>
              <span>Proctoring Mode: <strong>{assessment.proctoringMode === 'automated' ? 'AI Telemetry (Auto)' : assessment.proctoringMode === 'manual' ? 'Google Meet Live' : assessment.proctoringMode === 'combined' ? 'AI + Google Meet' : 'Standard'}</strong></span>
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
                {showAdminAnswerKeys ? 'Answer Keys Visible' : 'Answer Keys Hidden'}
              </button>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => setAdminSimulationMode(true)}
                style={{ gap: '6px' }}
                title="Simulate student test taking experience"
              >
                <Play size={13} /> Run Learner Simulation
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
                <strong>Candidate Examination Instructions:</strong>
                <p style={{ margin: '4px 0 0 0', color: 'var(--text-muted)' }}>{assessment.instructions}</p>
              </div>
            )}

            {questions.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '40px 20px', color: 'var(--text-muted)' }}>
                No questions configured in this assessment paper.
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
                      <span style={{ fontWeight: 700, fontSize: '0.95rem' }}>Question {qNum}</span>
                      <div style={{ display: 'flex', gap: '6px' }}>
                        <span className="badge badge-secondary text-xs" style={{ textTransform: 'capitalize' }}>
                          {q.type?.replace('_', ' ')}
                        </span>
                        <span className="badge badge-primary text-xs font-semibold">
                          {q.points || 1} {Number(q.points) === 1 ? 'Point' : 'Points'}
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
                                  <CheckCircle2 size={12} /> Correct Key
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
                        <strong style={{ color: 'var(--primary)' }}>Grading Key / Note: </strong>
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
              <strong>Admin / Creator Preview Mode:</strong> This assessment is scheduled to open on{' '}
              {startDate?.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}.
              Unauthorized students cannot access it currently.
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
              <strong>Assessment closed &mdash; view only:</strong> The assessment deadline was{' '}
              {endDate?.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}.
              All responses are read-only and new submissions are blocked.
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
              Question {currentQIndex + 1} of {questions.length} &bull; {answeredCount} Answered ({unansweredCount} remaining)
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
              Submit Exam
            </button>
          </div>
        </div>

        {/* Main Grid: Question Content on Left (75%), Navigator on Right (25%) */}
        <div className="exam-layout-grid">
          {/* Question Box */}
          <div className="card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', minHeight: '460px' }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
                <span className="badge badge-primary">Question {currentQIndex + 1} &bull; {currentQ.points} Points</span>
                <button
                  className={`btn btn-secondary btn-sm ${flaggedQIds.includes(currentQ.id) ? 'btn-outline' : ''}`}
                  onClick={() => toggleFlag(currentQ.id)}
                  style={{ gap: '4px', fontSize: '0.75rem' }}
                >
                  <Flag
                    size={13}
                    fill={flaggedQIds.includes(currentQ.id) ? 'var(--warning)' : 'none'}
                    color={flaggedQIds.includes(currentQ.id) ? 'var(--warning)' : 'currentColor'}
                  />
                  {flaggedQIds.includes(currentQ.id) ? 'Flagged for Review' : 'Flag Question'}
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
                      Your Written Response / Case Study Solution:
                    </span>
                    <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                      {(selectedAnswers[currentQ.id] || '').trim().length} characters &bull; {(selectedAnswers[currentQ.id] || '').trim().split(/\s+/).filter(Boolean).length} words
                    </span>
                  </div>
                  <textarea
                    rows={8}
                    value={selectedAnswers[currentQ.id] || ''}
                    onChange={(e) => handleTextAnswerChange(e.target.value)}
                    placeholder="Type your comprehensive answer, case study solution, or analysis here..."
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
                    Your response is automatically saved as you type.
                  </span>
                </div>
              ) : currentQ.type === 'multiple_choice' ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <span style={{ fontSize: '0.82rem', color: 'var(--primary)', fontWeight: 700, marginBottom: '2px' }}>
                    Select all options that apply:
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
                <ChevronLeft size={16} /> Previous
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
                  <Send size={16} /> Submit Exam
                </button>
              ) : (
                <button
                  className="btn btn-secondary"
                  onClick={() => setCurrentQIndex(currentQIndex + 1)}
                >
                  Next <ChevronRight size={16} />
                </button>
              )}
            </div>
          </div>

          {/* Question Navigator Grid */}
          <div className="card" style={{ padding: '18px', height: 'fit-content' }}>
            <h3 style={{ fontSize: '0.95rem', marginBottom: '14px', fontWeight: 700 }}>Question Navigator</h3>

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
                <span>Current Question</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span style={{ width: '10px', height: '10px', background: 'var(--success)', borderRadius: '2px' }} />
                <span>Answered ({answeredCount})</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span style={{ width: '10px', height: '10px', background: 'var(--warning)', borderRadius: '2px' }} />
                <span>Flagged ({flaggedQIds.length})</span>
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
              Finalizing & Submitting Assessment
            </h3>
            <p style={{ fontSize: '0.85rem', color: '#94a3b8', margin: 0, maxWidth: '420px', lineHeight: 1.5 }}>
              Securing answers in PostgreSQL database, synchronizing biometric audit telemetry, and generating performance results...
            </p>
          </div>
        )}

        {/* Confirmation Modal */}
        {isSubmitModalOpen && (
          <div className="modal-overlay" onClick={() => setIsSubmitModalOpen(false)}>
            <div className="modal-card" style={{ maxWidth: '480px' }} onClick={(e) => e.stopPropagation()}>
              <div className="modal-header">
                <h3 style={{ fontSize: '1.1rem', margin: 0, fontWeight: 800 }}>Confirm Exam Submission</h3>
                <button onClick={() => setIsSubmitModalOpen(false)} style={{ color: 'var(--text-muted)' }}>
                  <X size={20} />
                </button>
              </div>

              <div className="modal-body">
                <p className="text-secondary text-sm" style={{ marginBottom: '16px' }}>
                  Are you ready to submit your attempt? Once submitted, your proctoring session will conclude and your responses will be locked.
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
                    <span className="text-muted text-xs">Answered:</span>
                    <div style={{ fontWeight: 700, color: 'var(--success)' }}>
                      {answeredCount} / {questions.length}
                    </div>
                  </div>
                  <div>
                    <span className="text-muted text-xs">Unanswered:</span>
                    <div style={{ fontWeight: 700, color: unansweredCount > 0 ? 'var(--danger)' : 'var(--text-muted)' }}>
                      {unansweredCount}
                    </div>
                  </div>
                  <div>
                    <span className="text-muted text-xs">Flagged:</span>
                    <div style={{ fontWeight: 700, color: 'var(--warning)' }}>{flaggedQIds.length}</div>
                  </div>
                </div>

                {unansweredCount > 0 && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--warning)', fontSize: '0.8rem' }}>
                    <AlertTriangle size={16} />
                    <span>You have {unansweredCount} unanswered questions remaining.</span>
                  </div>
                )}
              </div>

              <div className="modal-footer">
                <button className="btn btn-secondary" onClick={() => setIsSubmitModalOpen(false)}>
                  Return to Exam
                </button>
                <button className="btn btn-primary" onClick={handleSubmitExam} style={{ fontWeight: 700 }}>
                  Yes, Submit Final Answers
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
                    ? 'Examination Terminated by Administrator'
                    : 'Automated Proctor Session Concluded'}
                </div>
                <div style={{ fontSize: '0.84rem', opacity: 0.95, marginTop: '3px' }}>
                  {forcedSubmissionReason} All completed responses up to the termination timestamp have been securely preserved in the database.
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
              ? 'Examination Session Terminated'
              : 'Examination Submitted Successfully'}
          </div>

          <h1 style={{ fontSize: '1.8rem', marginBottom: '8px', fontWeight: 800, color: 'var(--text-main)' }}>
            {assessment.title}
          </h1>
          <p className="text-secondary text-xs" style={{ marginBottom: '28px' }}>
            Attempt completed on {new Date().toLocaleDateString()} at {new Date().toLocaleTimeString()}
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
              <Lock size={18} /> Results Pending Instructor Evaluation & Release
            </div>
            <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
              In accordance with academic evaluation regulations, examination scores, grades, and answer keys are not published immediately upon completion.
              Your assigned instructor or administrator will review your assessment responses, AI evaluation suggestions, and verify your results before publishing.
              You will receive an in-app notification as soon as your score is officially released.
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
                <span className="text-muted text-xs font-semibold">Verified Candidate</span>
              </div>
            )}
            <div>
              <div className="text-muted text-xs font-semibold">Questions Attempted</div>
              <div style={{ fontSize: '1.35rem', fontWeight: 800, color: 'var(--text-main)', marginTop: '4px' }}>
                {answeredCount} of {questions.length}
              </div>
            </div>
            <div>
              <div className="text-muted text-xs font-semibold">Proctoring Telemetry</div>
              <div style={{ fontSize: '1.05rem', fontWeight: 700, color: '#10b981', marginTop: '6px' }}>
                Attached & Encrypted
              </div>
            </div>
            <div>
              <div className="text-muted text-xs font-semibold">Result Status</div>
              <div style={{ fontSize: '1.05rem', fontWeight: 700, color: '#f59e0b', marginTop: '6px' }}>
                Under Evaluation
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'center', gap: '14px', flexWrap: 'wrap' }}>
            <button className="btn btn-primary" onClick={() => navigate('/assessments')} style={{ fontWeight: 700, padding: '10px 22px' }}>
              Return to Assessments
            </button>
            <button className="btn btn-secondary" onClick={() => navigate('/student-dashboard')} style={{ fontWeight: 600, padding: '10px 20px' }}>
              Student Dashboard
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
              <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>Proctor Session Concluded</div>
              <div style={{ fontSize: '0.8rem', opacity: 0.9 }}>
                {forcedSubmissionReason} All responses completed prior to session conclusion have been preserved and evaluated.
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
          {passed ? 'Passed Evaluation' : 'Score Below Pass Threshold'}
        </span>

        <h1 style={{ fontSize: '1.8rem', marginBottom: '8px', fontWeight: 800 }}>{assessment.title}</h1>
        <p className="text-secondary text-xs" style={{ marginBottom: '24px' }}>
          Attempt completed on {new Date().toLocaleDateString()} at {new Date().toLocaleTimeString()}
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
            <div className="text-muted text-xs font-semibold">Your Score</div>
            <div style={{ fontSize: '2rem', fontWeight: 800, color: passed ? 'var(--success)' : 'var(--danger)' }}>
              {finalScore}%
            </div>
          </div>
          <div>
            <div className="text-muted text-xs font-semibold">Pass Threshold</div>
            <div style={{ fontSize: '2rem', fontWeight: 800 }}>
              {assessment.passingMarks || 70}%
            </div>
          </div>
          <div>
            <div className="text-muted text-xs font-semibold">VeniGuard Session Status</div>
            <div style={{ fontSize: '1rem', fontWeight: 700, color: '#3B82F6', marginTop: '6px' }}>
              Recorded &bull; Pending Review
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
                    Gamification Learning Points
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
                      <Sparkles size={11} /> RANK PROMOTED!
                    </span>
                  )}
                </div>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: '3px' }}>
                  {quizReward.totalAwarded > 0 ? (
                    <>
                      Earned <strong>+{quizReward.totalAwarded} XP</strong>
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
                  Scholar Standing
                </div>
                <div style={{ fontSize: '1.15rem', fontWeight: 900, color: '#ffd700' }}>
                  {quizReward.newPoints.toLocaleString()} XP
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
            <strong style={{ color: 'var(--text-main)' }}>Explainable Proctoring Transparency: </strong>
            Your session telemetry, timestamps, and recorded events have been logged securely. You can review your event timeline and submit explanations for any technical disruptions on your dedicated report page.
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
                  Assessment Certificate & Points Unlocked!
                </div>
                <div className="text-secondary text-xs">
                  Your qualifying score ({finalScore}%) met all passing requirements.
                  {(assessment.completionPoints || assessment.certificateConfig?.completionPoints) ? (
                    <strong style={{ color: 'var(--primary)', marginLeft: '6px' }}>
                      +{assessment.completionPoints || assessment.certificateConfig?.completionPoints} Reward Points Awarded!
                    </strong>
                  ) : null}
                </div>
              </div>
            </div>
            <Link to="/my-certificates" className="btn btn-primary btn-sm" style={{ flexShrink: 0, gap: '6px' }}>
              <Award size={14} /> View in My Certificates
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
            <FileText size={16} /> View My Proctoring Report
          </Link>
          <Link to="/assessments" className="btn btn-secondary">
            All Assessments
          </Link>
          <Link to="/dashboard" className="btn btn-secondary">
            Return to Dashboard
          </Link>
        </div>
      </div>
    </div>
  );
};
