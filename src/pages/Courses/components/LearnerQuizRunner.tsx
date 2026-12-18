import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  QuizAssessmentConfig,
  QuizQuestionItem,
  QuizOption
} from '../../../types';
import {
  getAssessmentApi,
  startAttemptApi,
  saveAnswerApi,
  submitAttemptApi,
  getAttemptResultApi,
  getMyAttemptsApi,
  mapBackendResponseToConfig
} from '../../../api/assessment.api';
import {
  HelpCircle, CheckCircle2, XCircle, AlertCircle, Clock,
  ChevronRight, ChevronLeft, RotateCcw, Award, CheckSquare,
  Square, Radio, Flag, ArrowRight, Sparkles, BookOpen
} from 'lucide-react';
import { useTranslation } from 'react-i18next';

export interface LearnerQuizRunnerProps {
  quizConfig?: QuizAssessmentConfig;
  assessmentId?: string;
  courseId: string;
  moduleId?: string;
  lessonId?: string;
  title: string;
  lessonTitle?: string;
  onQuizPassed: (score: number, totalMarks: number) => void;
  onNextLesson?: () => void;
  readOnly?: boolean;
}

interface AttemptResultData {
  score: number;
  totalMarks: number;
  percentage: number;
  passed: boolean;
  questionResults?: Array<{
    questionId: string;
    prompt: string;
    type: string;
    points: number;
    earnedPoints?: number;
    isCorrect?: boolean;
    studentAnswer?: string;
    correctAnswerText?: string;
    explanation?: string;
    options?: Array<{ id: string; text: string; isCorrect?: boolean }>;
  }>;
}

export const LearnerQuizRunner: React.FC<LearnerQuizRunnerProps> = ({
  quizConfig,
  assessmentId,
  courseId,
  moduleId,
  lessonId,
  title,
  lessonTitle,
  onQuizPassed,
  onNextLesson,
  readOnly = false,
}) => {
  const { t: _ts } = useTranslation('screens');
  // Resolved config and questions
  const [activeConfig, setActiveConfig] = useState<QuizAssessmentConfig | null>(quizConfig || null);
  const [questions, setQuestions] = useState<QuizQuestionItem[]>(quizConfig?.questions || []);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Quiz state machine: 'intro' | 'active' | 'evaluating' | 'results'
  const [quizState, setQuizState] = useState<'intro' | 'active' | 'evaluating' | 'results'>('intro');

  // Attempt & Progress tracking
  const [currentAttemptId, setCurrentAttemptId] = useState<string | null>(null);
  const [activeQuestionIndex, setActiveQuestionIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string | string[]>>({});
  const [flaggedQuestionIds, setFlaggedQuestionIds] = useState<Set<string>>(new Set());
  const [secondsRemaining, setSecondsRemaining] = useState<number | null>(null);
  const [resultData, setResultData] = useState<AttemptResultData | null>(null);
  const [attemptsCount, setAttemptsCount] = useState(0);
  const [existingAttempts, setExistingAttempts] = useState<any[]>([]);
  const timerRef = useRef<any>(null);

  const resolvedAssessmentId = assessmentId || quizConfig?.id || activeConfig?.id;
  const localAttemptsStorageKey = useMemo(
    () => `lms_local_quiz_attempts_${courseId}_${lessonId || resolvedAssessmentId || title}`,
    [courseId, lessonId, resolvedAssessmentId, title]
  );

  // Sync / Fetch assessment and learner attempts from PostgreSQL if ID is present
  useEffect(() => {
    const targetId = assessmentId || quizConfig?.id;

    // Reset runner state when switching between lessons or assessments
    if (timerRef.current) clearInterval(timerRef.current);
    setQuizState('intro');
    setCurrentAttemptId(null);
    setActiveQuestionIndex(0);
    setAnswers({});
    setFlaggedQuestionIds(new Set());
    setSecondsRemaining(null);
    setResultData(null);
    setErrorMessage(null);

    if (targetId && targetId.length === 36) {
      setIsLoading(true);
      Promise.all([
        getAssessmentApi(targetId),
        getMyAttemptsApi(targetId).catch(() => []),
      ])
        .then(([resp, attempts]) => {
          const cfg = mapBackendResponseToConfig(resp);
          setActiveConfig(cfg);
          if (cfg.questions && cfg.questions.length > 0) {
            setQuestions(cfg.questions);
          }
          const attemptList = Array.isArray(attempts) ? attempts : [];
          setExistingAttempts(attemptList);
          setAttemptsCount(attemptList.length);
          setIsLoading(false);
        })
        .catch((err) => {
          console.warn('Notice: Could not load PostgreSQL assessment, using fallback config:', err);
          setIsLoading(false);
          if (quizConfig) {
            setActiveConfig(quizConfig);
            setQuestions(quizConfig.questions || []);
          }
        });
    } else {
      if (quizConfig) {
        setActiveConfig(quizConfig);
        setQuestions(quizConfig.questions || []);
      }
      setExistingAttempts([]);
      try {
        const storedCount = Number(localStorage.getItem(localAttemptsStorageKey) || '0');
        setAttemptsCount(Number.isFinite(storedCount) && storedCount > 0 ? storedCount : 0);
      } catch {
        setAttemptsCount(0);
      }
    }
  }, [assessmentId, quizConfig, localAttemptsStorageKey]);

  // Countdown timer when quiz is active
  useEffect(() => {
    if (quizState === 'active' && secondsRemaining !== null && secondsRemaining > 0) {
      timerRef.current = setInterval(() => {
        setSecondsRemaining((prev) => {
          if (prev === null || prev <= 1) {
            clearInterval(timerRef.current);
            handleAutoSubmitOnTimeOut();
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [quizState, secondsRemaining]);

  // Format seconds to mm:ss
  const formatTimer = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const allowedAttempts = activeConfig?.allowedAttempts ?? 0;
  const hasInProgressAttempt = existingAttempts.some((a) => a.status === 'in_progress');
  const completedAttempts = existingAttempts.filter((a) => a.status !== 'in_progress');
  const latestCompletedAttempt = completedAttempts[0] || null;
  const isTerminated = existingAttempts.some((a) => a.status === 'terminated');
  const hasPassedExisting = completedAttempts.some((a) => Boolean(a.passed));
  const isAttemptLimitExhausted =
    !hasInProgressAttempt &&
    allowedAttempts > 0 &&
    attemptsCount >= allowedAttempts;
  const isLockedByAttempts = isTerminated || hasPassedExisting || isAttemptLimitExhausted;

  // Start the quiz
  const handleStartQuiz = async () => {
    if (isLockedByAttempts) {
      setErrorMessage(
        isTerminated
          ? 'Your examination session was terminated by an administrator and cannot be resumed or restarted.'
          : hasPassedExisting
          ? 'You have already completed and passed this assessment.'
          : `Maximum attempts (${allowedAttempts}) reached for this assessment.`
      );
      return;
    }

    setErrorMessage(null);
    setIsLoading(true);

    const targetId = activeConfig?.id || assessmentId;

    if (targetId && targetId.length === 36) {
      try {
        // Start live attempt in PostgreSQL (backend enforces maxAttempts & completion rules)
        const startRes = await startAttemptApi(targetId);
        const resolvedAttempt = (startRes && typeof startRes === 'object' && 'data' in startRes && (startRes as any).data)
          ? (startRes as any).data
          : startRes;

        if (resolvedAttempt?.attemptId) {
          setCurrentAttemptId(resolvedAttempt.attemptId);
        }
        if (resolvedAttempt?.assessment?.questions?.length > 0) {
          setQuestions(
            resolvedAttempt.assessment.questions.map((q: any) => ({
              id: q.id,
              prompt: q.prompt,
              type: q.type as any,
              points: q.points || 1,
              difficulty: (q.difficulty as any) || 'medium',
              topic: q.topic,
              source: 'ai',
              options: (q.options || []).map((o: any) => ({ id: o.id, text: o.text, isCorrect: Boolean(o.isCorrect) })),
            }))
          );
        }
      } catch (err: any) {
        // Do NOT fall back to a local attempt when the backend rejects starting an attempt
        console.warn('Backend attempt start blocked:', err);
        setErrorMessage(err?.message || 'Unable to start assessment attempt.');
        getMyAttemptsApi(targetId)
          .then((attempts) => {
            setExistingAttempts(attempts);
            setAttemptsCount(attempts.length);
          })
          .catch(() => {});
        setIsLoading(false);
        return;
      }
    } else {
      // Local-only non-UUID quiz attempt
      setCurrentAttemptId('local-att-' + Date.now());
    }

    // Set time limit
    const limitMinutes = activeConfig?.timeLimitMinutes || 0;
    if (limitMinutes > 0) {
      setSecondsRemaining(limitMinutes * 60);
    } else {
      setSecondsRemaining(null);
    }

    setActiveQuestionIndex(0);
    setAnswers({});
    setFlaggedQuestionIds(new Set());
    setQuizState('active');
    setIsLoading(false);
  };

  // Select answer for current question
  const handleAnswerSelect = (questionId: string, value: string, isMultiSelect = false) => {
    if (readOnly) return;

    let updatedVal: string | string[];

    setAnswers((prev) => {
      if (isMultiSelect) {
        const currentVals = Array.isArray(prev[questionId]) ? (prev[questionId] as string[]) : [];
        const nextVals = currentVals.includes(value)
          ? currentVals.filter((v) => v !== value)
          : [...currentVals, value];
        updatedVal = nextVals;
        return { ...prev, [questionId]: nextVals };
      } else {
        updatedVal = value;
        return { ...prev, [questionId]: value };
      }
    });

    // Fire non-blocking background save to PostgreSQL attempt if active
    if (currentAttemptId && !currentAttemptId.startsWith('local-')) {
      const payloadAnswer = isMultiSelect
        ? JSON.stringify(updatedVal!)
        : value;
      saveAnswerApi(currentAttemptId, questionId, payloadAnswer).catch(() => {});
    }
  };

  // Toggle Flag
  const handleToggleFlag = (questionId: string) => {
    setFlaggedQuestionIds((prev) => {
      const next = new Set(prev);
      if (next.has(questionId)) next.delete(questionId);
      else next.add(questionId);
      return next;
    });
  };

  // Time-out auto submit
  const handleAutoSubmitOnTimeOut = () => {
    handleSubmitQuiz(true);
  };

  // Submit and grade quiz
  const handleSubmitQuiz = async (forcedByTimeOut = false) => {
    if (timerRef.current) clearInterval(timerRef.current);
    setQuizState('evaluating');
    setIsLoading(true);

    const passThreshold = activeConfig?.passingPercentage || 70;
    let finalScore = 0;
    let finalTotal = activeConfig?.totalMarks || questions.length || 10;
    let finalPercent = 0;
    let isPassed = false;
    let detailedReview: AttemptResultData['questionResults'] = [];

    try {
      if (currentAttemptId && !currentAttemptId.startsWith('local-')) {
        // 1. Submit answers to PostgreSQL
        const answerEntries = Object.entries(answers);
        if (answerEntries.length > 0) {
          await Promise.all(
            answerEntries.map(([qId, ansVal]) => {
              const stringVal = Array.isArray(ansVal) ? JSON.stringify(ansVal) : String(ansVal);
              return saveAnswerApi(currentAttemptId, qId, stringVal).catch(() => {});
            })
          );
        }

        // 2. Submit attempt in PostgreSQL
        const submitRes = await submitAttemptApi(currentAttemptId);
        const resolvedData = (submitRes && typeof submitRes === 'object' && 'data' in submitRes && (submitRes as any).data)
          ? (submitRes as any).data
          : submitRes;

        finalScore = resolvedData?.score ?? 0;
        finalTotal = resolvedData?.totalMarks ?? finalTotal;
        finalPercent = resolvedData?.percentage ?? Math.round((finalScore / (finalTotal || 1)) * 100);
        isPassed = Boolean(resolvedData?.passed);

        // 3. Fetch detailed review from PostgreSQL
        try {
          const resultReview = await getAttemptResultApi(currentAttemptId);
          const reviewData = (resultReview && (resultReview as any).data) ? (resultReview as any).data : resultReview;
          if (reviewData && reviewData.questions) {
            detailedReview = reviewData.questions.map((q: any) => ({
              questionId: q.id || q.questionId,
              prompt: q.prompt || '',
              type: q.type || 'single_choice',
              points: q.points || 1,
              earnedPoints: q.earnedPoints ?? (q.isCorrect ? q.points : 0),
              isCorrect: q.isCorrect,
              studentAnswer: q.studentAnswer,
              correctAnswerText: q.correctAnswerText,
              explanation: q.explanation,
              options: q.options || [],
            }));
          }
        } catch (revErr) {
          console.warn('Could not fetch full attempt review:', revErr);
        }
      } else {
        throw new Error('Local fallback evaluation');
      }
    } catch (err) {
      // Local evaluation fallback
      let pointsEarned = 0;
      let totalPts = 0;

      detailedReview = questions.map((q) => {
        const qPts = q.points || 1;
        totalPts += qPts;
        const studentAns = answers[q.id];
        let correct = false;

        if (q.type === 'single_choice' || q.type === 'true_false') {
          const correctOption = q.options?.find((o) => o.isCorrect);
          if (correctOption && studentAns === correctOption.id) {
            correct = true;
          } else if (q.correctAnswerText && String(studentAns).toLowerCase() === q.correctAnswerText.toLowerCase()) {
            correct = true;
          }
        } else if (q.type === 'multiple_choice') {
          const correctIds = (q.options?.filter((o) => o.isCorrect) || []).map((o) => o.id);
          const studentList = Array.isArray(studentAns) ? studentAns : [];
          if (
            correctIds.length === studentList.length &&
            correctIds.every((id) => studentList.includes(id))
          ) {
            correct = true;
          }
        } else if (q.type === 'short_answer') {
          if (
            q.correctAnswerText &&
            studentAns &&
            String(studentAns).trim().toLowerCase() === q.correctAnswerText.trim().toLowerCase()
          ) {
            correct = true;
          }
        }

        if (correct) pointsEarned += qPts;

        return {
          questionId: q.id,
          prompt: q.prompt,
          type: q.type,
          points: qPts,
          earnedPoints: correct ? qPts : 0,
          isCorrect: correct,
          studentAnswer: Array.isArray(studentAns) ? studentAns.join(', ') : String(studentAns || ''),
          correctAnswerText: q.correctAnswerText || q.options?.filter((o) => o.isCorrect).map((o) => o.text).join(', '),
          explanation: q.explanation || 'Reviewed against curriculum criteria.',
          options: q.options || [],
        };
      });

      finalScore = pointsEarned;
      finalTotal = totalPts || 10;
      finalPercent = Math.round((finalScore / finalTotal) * 100);
      isPassed = finalPercent >= passThreshold;
    }

    setResultData({
      score: finalScore,
      totalMarks: finalTotal,
      percentage: finalPercent,
      passed: isPassed,
      questionResults: detailedReview,
    });

    const targetId = activeConfig?.id || assessmentId;
    if (targetId && targetId.length === 36) {
      getMyAttemptsApi(targetId)
        .then((attempts) => {
          setExistingAttempts(attempts);
          setAttemptsCount(attempts.length);
        })
        .catch(() => {
          setAttemptsCount((c) => c + 1);
        });
    } else {
      setAttemptsCount((c) => {
        const nextCount = c + 1;
        try {
          localStorage.setItem(localAttemptsStorageKey, String(nextCount));
        } catch {}
        return nextCount;
      });
    }

    setQuizState('results');
    setIsLoading(false);

    if (isPassed) {
      onQuizPassed(finalScore, finalTotal);
    }
  };

  // Retake quiz
  const handleRetake = () => {
    const maxAttempts = activeConfig?.allowedAttempts ?? 0;
    if (maxAttempts > 0 && attemptsCount >= maxAttempts) {
      setErrorMessage(`Maximum allowed attempts (${maxAttempts}) reached for this assessment.`);
      return;
    }
    handleStartQuiz();
  };

  const currentQ = questions[activeQuestionIndex];
  const answeredCount = Object.keys(answers).length;

  // --------------------------------------------------------------------------
  // 1. INTRO VIEW
  // --------------------------------------------------------------------------
  if (quizState === 'intro') {
    return (
      <div
        style={{
          background: 'var(--bg-card)',
          borderRadius: 'var(--radius-xl)',
          border: '1px solid var(--border-subtle)',
          padding: '36px',
          boxShadow: 'var(--shadow-md)',
          maxWidth: '820px',
          margin: '0 auto',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '16px' }}>
          <div
            style={{
              width: '48px',
              height: '48px',
              borderRadius: '12px',
              background: 'rgba(37, 99, 235, 0.12)',
              color: 'var(--primary)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <HelpCircle size={28} />
          </div>
          <div>
            <span
              className="badge badge-primary"
              style={{ fontSize: '0.72rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}
            >
              {activeConfig?.scope === 'lesson_quiz'
                ? _ts('lesson_knowledge_check_73624a')
                : activeConfig?.scope === 'module_assessment'
                ? 'Module Assessment Checkpoint'
                : 'Course Assessment'}
            </span>
            <h2 style={{ fontSize: '1.5rem', fontWeight: 700, margin: '4px 0 0', color: 'var(--text-main)' }}>
              {activeConfig?.title || title}
            </h2>
          </div>
        </div>

        {activeConfig?.description && (
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.95rem', lineHeight: 1.6, marginBottom: '24px' }}>
            {activeConfig.description}
          </p>
        )}

        {/* Assessment Parameters Grid */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
            gap: '16px',
            marginBottom: '32px',
            background: 'var(--bg-input)',
            padding: '20px',
            borderRadius: 'var(--radius-lg)',
            border: '1px solid var(--border-subtle)',
          }}
        >
          <div>
            <div className="text-muted text-xs font-semibold" style={{ textTransform: 'uppercase' }}>
              {_ts('total_questions_473d2b')}
            </div>
            <div style={{ fontSize: '1.4rem', fontWeight: 800, color: 'var(--text-main)', marginTop: '4px' }}>
              {questions.length}
            </div>
          </div>

          <div>
            <div className="text-muted text-xs font-semibold" style={{ textTransform: 'uppercase' }}>
              {_ts('time_limit_396f75')}
            </div>
            <div style={{ fontSize: '1.4rem', fontWeight: 800, color: 'var(--text-main)', marginTop: '4px' }}>
              {activeConfig?.timeLimitMinutes ? `${activeConfig.timeLimitMinutes} Mins` : _ts('untimed_c8114c')}
            </div>
          </div>

          <div>
            <div className="text-muted text-xs font-semibold" style={{ textTransform: 'uppercase' }}>
              {_ts('passing_score_9d5b3f')}
            </div>
            <div style={{ fontSize: '1.4rem', fontWeight: 800, color: 'var(--success)', marginTop: '4px' }}>
              {activeConfig?.passingPercentage || 70}%
            </div>
          </div>

          <div>
            <div className="text-muted text-xs font-semibold" style={{ textTransform: 'uppercase' }}>
              {_ts('allowed_attempts_c95a44')}
            </div>
            <div style={{ fontSize: '1.4rem', fontWeight: 800, color: 'var(--text-main)', marginTop: '4px' }}>
              {!activeConfig?.allowedAttempts || activeConfig.allowedAttempts === 0
                ? _ts('unlimited_545f6c')
                : activeConfig.allowedAttempts}
            </div>
          </div>
        </div>

        {/* Previous Attempt / Lock Notice */}
        {isLockedByAttempts && (
          <div
            style={{
              padding: '16px 20px',
              borderRadius: 'var(--radius-md)',
              background: hasPassedExisting ? 'rgba(16, 185, 129, 0.1)' : 'rgba(239, 68, 68, 0.08)',
              border: `1px solid ${hasPassedExisting ? 'var(--success)' : 'var(--danger)'}`,
              marginBottom: '20px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '12px',
            }}
          >
            <div>
              <div style={{ fontWeight: 700, fontSize: '0.95rem', color: hasPassedExisting ? 'var(--success)' : 'var(--danger)' }}>
                {isTerminated
                  ? _ts('attempt_terminated_by_administra_e2bc43')
                  : hasPassedExisting
                  ? 'Assessment Completed & Passed'
                  : `Maximum Attempts Reached (${attemptsCount} / ${allowedAttempts})`}
              </div>
              {latestCompletedAttempt && (
                <div className="text-secondary text-xs" style={{ marginTop: '4px' }}>
                  {_ts('last_score_3b17df')} <strong>{Number(latestCompletedAttempt.score ?? 0)} / {latestCompletedAttempt.totalMarks ?? activeConfig?.totalMarks ?? 0}</strong> ({Number(latestCompletedAttempt.percentage ?? 0)}{_ts('bull_status_c3fe60')} <strong>{latestCompletedAttempt.passed ? _ts('passed_a0d062') : _ts('not_passed_452889')}</strong>
                </div>
              )}
            </div>
            <span className={`badge ${hasPassedExisting ? 'badge-success' : 'badge-danger'}`}>
              {hasPassedExisting ? _ts('completed_07ca50') : _ts('no_attempts_left_b0f891')}
            </span>
          </div>
        )}

        {errorMessage && (
          <div
            style={{
              padding: '12px 16px',
              borderRadius: 'var(--radius-md)',
              background: 'rgba(239, 68, 68, 0.1)',
              border: '1px solid var(--danger)',
              color: 'var(--danger)',
              fontSize: '0.9rem',
              marginBottom: '20px',
            }}
          >
            {errorMessage}
          </div>
        )}

        {/* Start Action */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
          <div className="text-muted text-xs">
            {allowedAttempts > 0
              ? `Attempts used: ${attemptsCount} of ${allowedAttempts}. Answers are auto-evaluated and saved.`
              : _ts('answers_are_auto_evaluated_and_s_f482a4')}
          </div>
          {!isLockedByAttempts && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={handleStartQuiz}
              disabled={isLoading || questions.length === 0}
              style={{ padding: '12px 28px', fontSize: '1rem', fontWeight: 600, gap: '8px' }}
            >
              {isLoading
                ? _ts('starting_assessment_79648f')
                : hasInProgressAttempt
                ? 'Resume Assessment'
                : 'Start Assessment'}
              <ArrowRight size={18} />
            </button>
          )}
        </div>
      </div>
    );
  }

  // --------------------------------------------------------------------------
  // 2. EVALUATING VIEW
  // --------------------------------------------------------------------------
  if (quizState === 'evaluating') {
    return (
      <div
        style={{
          background: 'var(--bg-card)',
          borderRadius: 'var(--radius-xl)',
          border: '1px solid var(--border-subtle)',
          padding: '60px 36px',
          textAlign: 'center',
          maxWidth: '680px',
          margin: '0 auto',
        }}
      >
        <div
          style={{
            width: '64px',
            height: '64px',
            borderRadius: '50%',
            background: 'rgba(37, 99, 235, 0.12)',
            color: 'var(--primary)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            margin: '0 auto 20px',
            animation: 'spin 2s linear infinite',
          }}
        >
          <Sparkles size={32} />
        </div>
        <h3 style={{ fontSize: '1.4rem', fontWeight: 700, marginBottom: '8px' }}>{_ts('evaluating_your_quiz_d85c6c')}</h3>
        <p className="text-muted" style={{ fontSize: '0.95rem' }}>
          {_ts('validating_submissions_against_p_f97f4d')}
        </p>
      </div>
    );
  }

  // --------------------------------------------------------------------------
  // 3. RESULTS VIEW
  // --------------------------------------------------------------------------
  if (quizState === 'results' && resultData) {
    const isPassed = resultData.passed;

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '24px', maxWidth: '880px', margin: '0 auto' }}>
        {/* Results Banner Card */}
        <div
          className="card"
          style={{
            padding: '36px',
            textAlign: 'center',
            borderTop: `6px solid ${isPassed ? 'var(--success)' : 'var(--danger)'}`,
            background: 'var(--bg-card)',
          }}
        >
          <div
            style={{
              width: '72px',
              height: '72px',
              borderRadius: '50%',
              background: isPassed ? 'rgba(16, 185, 129, 0.15)' : 'rgba(239, 68, 68, 0.15)',
              color: isPassed ? 'var(--success)' : 'var(--danger)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 16px',
            }}
          >
            {isPassed ? <Award size={40} /> : <AlertCircle size={40} />}
          </div>

          <span
            className={`badge ${isPassed ? 'badge-success' : 'badge-danger'}`}
            style={{ fontSize: '0.85rem', marginBottom: '8px' }}
          >
            {isPassed ? _ts('assessment_passed_ef6e3c') : _ts('assessment_not_passed_d665b9')}
          </span>

          <h2 style={{ fontSize: '1.8rem', fontWeight: 800, margin: '8px 0 6px' }}>
            {isPassed ? _ts('outstanding_work_641166') : _ts('keep_practicing_b0f117')}
          </h2>

          <p className="text-muted" style={{ fontSize: '0.95rem', maxWidth: '540px', margin: '0 auto 24px' }}>
            {isPassed
              ? `You scored ${resultData.percentage}%, exceeding the ${activeConfig?.passingPercentage || 70}% passing benchmark. Lesson progress has been updated!`
              : `You scored ${resultData.percentage}%. The passing benchmark is ${activeConfig?.passingPercentage || 70}%. Review the feedback below and try again.`}
          </p>

          {/* Metric Stats */}
          <div
            style={{
              display: 'flex',
              justifyContent: 'center',
              gap: '24px',
              flexWrap: 'wrap',
              marginBottom: '28px',
            }}
          >
            <div style={{ background: 'var(--bg-input)', padding: '12px 24px', borderRadius: 'var(--radius-md)' }}>
              <div className="text-muted text-xs">{_ts('total_score_7470dc')}</div>
              <div style={{ fontSize: '1.4rem', fontWeight: 800 }}>
                {resultData.score} / {resultData.totalMarks}
              </div>
            </div>

            <div style={{ background: 'var(--bg-input)', padding: '12px 24px', borderRadius: 'var(--radius-md)' }}>
              <div className="text-muted text-xs">{_ts('grade_4b3b9d')}</div>
              <div style={{ fontSize: '1.4rem', fontWeight: 800, color: isPassed ? 'var(--success)' : 'var(--danger)' }}>
                {resultData.percentage}%
              </div>
            </div>

            <div style={{ background: 'var(--bg-input)', padding: '12px 24px', borderRadius: 'var(--radius-md)' }}>
              <div className="text-muted text-xs">{_ts('requirement_9b97b7')}</div>
              <div style={{ fontSize: '1.4rem', fontWeight: 800 }}>
                {activeConfig?.passingPercentage || 70}{_ts('required_c63a9b')}
              </div>
            </div>
          </div>

          {/* Navigation Action Buttons */}
          <div style={{ display: 'flex', justifyContent: 'center', gap: '14px', flexWrap: 'wrap' }}>
            {!isPassed && (!activeConfig?.allowedAttempts || attemptsCount < activeConfig.allowedAttempts) && (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={handleRetake}
                style={{ gap: '8px', padding: '10px 22px' }}
              >
                <RotateCcw size={16} /> {_ts('retake_assessment_5a5fca')}
              </button>
            )}

            {isPassed && onNextLesson && (
              <button
                type="button"
                className="btn btn-primary"
                onClick={onNextLesson}
                style={{ gap: '8px', padding: '10px 24px', fontWeight: 600 }}
              >
                {_ts('proceed_to_next_lesson_a15d2f')} <ChevronRight size={18} />
              </button>
            )}
          </div>
        </div>

        {/* Detailed Question Review List (only shown after passing to prevent answer leakage on retakes) */}
        {isPassed && resultData.questionResults && resultData.questionResults.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <h3 style={{ fontSize: '1.15rem', fontWeight: 700, margin: '8px 0 0' }}>
              {_ts('curriculum_review_verified_solut_6ab42c')}
            </h3>

            {resultData.questionResults.map((qRes, idx) => (
              <div
                key={qRes.questionId || idx}
                className="card"
                style={{
                  padding: '20px',
                  borderLeft: `4px solid ${qRes.isCorrect ? 'var(--success)' : 'var(--danger)'}`,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    {qRes.isCorrect ? (
                      <CheckCircle2 size={18} color="var(--success)" />
                    ) : (
                      <XCircle size={18} color="var(--danger)" />
                    )}
                    <span style={{ fontWeight: 700, fontSize: '0.9rem' }}>{_ts('question_a97ea5')} {idx + 1}</span>
                    <span className="badge badge-secondary" style={{ fontSize: '0.7rem' }}>
                      {qRes.type.replace('_', ' ')}
                    </span>
                  </div>
                  <span className="text-muted text-xs font-semibold">
                    {qRes.earnedPoints ?? (qRes.isCorrect ? qRes.points : 0)} / {qRes.points} {_ts('pts_eadfe6')}
                  </span>
                </div>

                <p style={{ fontWeight: 600, fontSize: '0.95rem', margin: '4px 0 14px', color: 'var(--text-main)' }}>
                  {qRes.prompt}
                </p>

                {/* Question Options or Text Review */}
                {qRes.options && qRes.options.length > 0 ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginBottom: '14px' }}>
                    {qRes.options.map((opt) => {
                      const isStudentChoice =
                        qRes.studentAnswer === opt.id ||
                        qRes.studentAnswer === opt.text ||
                        (Array.isArray(answers[qRes.questionId]) && (answers[qRes.questionId] as string[]).includes(opt.id));
                      const isOptionCorrect = Boolean(opt.isCorrect);

                      let bg = 'var(--bg-input)';
                      let border = 'var(--border-subtle)';
                      if (isOptionCorrect) {
                        bg = 'rgba(16, 185, 129, 0.1)';
                        border = 'var(--success)';
                      } else if (isStudentChoice && !isOptionCorrect) {
                        bg = 'rgba(239, 68, 68, 0.1)';
                        border = 'var(--danger)';
                      }

                      return (
                        <div
                          key={opt.id}
                          style={{
                            padding: '8px 12px',
                            borderRadius: 'var(--radius-sm)',
                            background: bg,
                            border: `1px solid ${border}`,
                            fontSize: '0.85rem',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                          }}
                        >
                          <span style={{ fontWeight: isOptionCorrect || isStudentChoice ? 600 : 400 }}>
                            {opt.text}
                          </span>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                            {isStudentChoice && (
                              <span className="badge badge-secondary" style={{ fontSize: '0.65rem' }}>
                                {_ts('your_answer_72fe99')}
                              </span>
                            )}
                            {isOptionCorrect && (
                              <span className="badge badge-success" style={{ fontSize: '0.65rem' }}>
                                {_ts('correct_answer_e0c843')}
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div style={{ marginBottom: '14px', fontSize: '0.85rem' }}>
                    <div style={{ color: 'var(--text-muted)' }}>
                      {_ts('your_answer_bad432')} <strong>{qRes.studentAnswer || '(No answer provided)'}</strong>
                    </div>
                    {qRes.correctAnswerText && (
                      <div style={{ color: 'var(--success)', marginTop: '4px' }}>
                        {_ts('model_answer_d39e01')} <strong>{qRes.correctAnswerText}</strong>
                      </div>
                    )}
                  </div>
                )}

                {/* Explanation */}
                {qRes.explanation && (
                  <div
                    style={{
                      background: 'rgba(99, 102, 241, 0.06)',
                      border: '1px solid rgba(99, 102, 241, 0.2)',
                      borderRadius: 'var(--radius-sm)',
                      padding: '10px 14px',
                      fontSize: '0.825rem',
                      color: 'var(--text-secondary)',
                      lineHeight: 1.5,
                    }}
                  >
                    <strong>{_ts('explanation_0bf1d6')}</strong> {qRes.explanation}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  // --------------------------------------------------------------------------
  // 4. ACTIVE QUIZ RUNNER VIEW
  // --------------------------------------------------------------------------
  if (!currentQ) {
    return (
      <div className="card" style={{ padding: '36px', textAlign: 'center' }}>
        <p className="text-muted">{_ts('no_questions_available_in_this_a_b9ef61')}</p>
        <button type="button" className="btn btn-secondary" onClick={() => setQuizState('intro')}>
          {_ts('return_to_intro_478071')}
        </button>
      </div>
    );
  }

  const isMultiSelect = currentQ.type === 'multiple_choice';
  const currentAnswer = answers[currentQ.id];
  const isFlagged = flaggedQuestionIds.has(currentQ.id);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', maxWidth: '880px', margin: '0 auto' }}>
      {/* Quiz Top Action Bar: Timer, Question Count, Flag Toggle */}
      <div
        className="card"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '12px 20px',
          flexWrap: 'wrap',
          gap: '12px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <span className="badge badge-primary" style={{ fontSize: '0.75rem' }}>
            {_ts('question_a97ea5')} {activeQuestionIndex + 1} {_ts('of_8bf885')} {questions.length}
          </span>
          <span className="text-muted text-xs">
            {answeredCount} {_ts('of_8bf885')} {questions.length} {_ts('answered_bef43a')}
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          {secondsRemaining !== null && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                padding: '6px 12px',
                borderRadius: 'var(--radius-md)',
                background: secondsRemaining < 60 ? 'rgba(239, 68, 68, 0.15)' : 'var(--bg-input)',
                color: secondsRemaining < 60 ? 'var(--danger)' : 'var(--text-main)',
                fontWeight: 700,
                fontSize: '0.85rem',
              }}
            >
              <Clock size={16} />
              <span>{formatTimer(secondsRemaining)}</span>
            </div>
          )}

          <button
            type="button"
            className={`btn btn-sm ${isFlagged ? 'btn-warning' : 'btn-secondary'}`}
            onClick={() => handleToggleFlag(currentQ.id)}
            style={{ gap: '6px', fontSize: '0.78rem' }}
          >
            <Flag size={14} />
            {isFlagged ? _ts('flagged_72d68a') : _ts('flag_c58360')}
          </button>
        </div>
      </div>

      {/* Progress Track */}
      <div className="progress-bar-bg" style={{ height: '6px' }}>
        <div
          className="progress-bar-fill"
          style={{ width: `${Math.round(((activeQuestionIndex + 1) / questions.length) * 100)}%` }}
        />
      </div>

      {/* Main Question Card */}
      <div
        className="card"
        style={{
          padding: '32px',
          background: 'var(--bg-card)',
          borderRadius: 'var(--radius-xl)',
          minHeight: '340px',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
        }}
      >
        <div>
          {/* Question Type & Points Banner */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px' }}>
            <span
              className="badge badge-secondary"
              style={{ fontSize: '0.72rem', textTransform: 'capitalize' }}
            >
              {currentQ.type.replace('_', ' ')}
              {isMultiSelect ? _ts('select_all_that_apply_f546c5') : ''}
            </span>
            <span className="text-muted text-xs font-semibold">{currentQ.points || 1} {_ts('points_75dd5f')}</span>
          </div>

          {/* Question Prompt */}
          <h3
            style={{
              fontSize: '1.25rem',
              fontWeight: 700,
              lineHeight: 1.5,
              marginBottom: '24px',
              color: 'var(--text-main)',
            }}
          >
            {currentQ.prompt}
          </h3>

          {/* Options Renderer */}
          {currentQ.type === 'short_answer' ? (
            <div>
              <label style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '8px', display: 'block' }}>
                {_ts('your_answer_bad432')}
              </label>
              <textarea
                rows={4}
                className="form-textarea"
                style={{ width: '100%', fontSize: '0.95rem' }}
                placeholder={_ts('type_your_response_here_bb6d10')}
                value={typeof currentAnswer === 'string' ? currentAnswer : ''}
                onChange={(e) => handleAnswerSelect(currentQ.id, e.target.value)}
              />
            </div>
          ) : currentQ.type === 'true_false' ? (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
              {['True', 'False'].map((tfVal) => {
                const optId = currentQ.options?.find((o) => o.text.toLowerCase() === tfVal.toLowerCase())?.id || tfVal;
                const isSelected = currentAnswer === optId || currentAnswer === tfVal;

                return (
                  <button
                    key={tfVal}
                    type="button"
                    onClick={() => handleAnswerSelect(currentQ.id, optId)}
                    style={{
                      padding: '24px',
                      borderRadius: 'var(--radius-lg)',
                      background: isSelected ? 'var(--primary-light)' : 'var(--bg-input)',
                      border: isSelected ? '2px solid var(--primary)' : '1px solid var(--border-subtle)',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      gap: '8px',
                      cursor: 'pointer',
                      transition: 'all 0.15s ease',
                    }}
                  >
                    <div style={{ fontWeight: 700, fontSize: '1.1rem', color: isSelected ? 'var(--primary)' : 'var(--text-main)' }}>
                      {tfVal}
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {(currentQ.options || []).map((opt, optIndex) => {
                const optionKey = ['A', 'B', 'C', 'D', 'E', 'F'][optIndex] || `${optIndex + 1}`;
                const isSelected = isMultiSelect
                  ? Array.isArray(currentAnswer) && currentAnswer.includes(opt.id)
                  : currentAnswer === opt.id;

                return (
                  <div
                    key={opt.id}
                    onClick={() => handleAnswerSelect(currentQ.id, opt.id, isMultiSelect)}
                    style={{
                      padding: '14px 18px',
                      borderRadius: 'var(--radius-md)',
                      background: isSelected ? 'var(--primary-light)' : 'var(--bg-input)',
                      border: isSelected ? '2px solid var(--primary)' : '1px solid var(--border-subtle)',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '14px',
                      cursor: 'pointer',
                      transition: 'all 0.15s ease',
                    }}
                  >
                    <div
                      style={{
                        width: '28px',
                        height: '28px',
                        borderRadius: isMultiSelect ? '6px' : '50%',
                        border: isSelected ? '2px solid var(--primary)' : '2px solid var(--border-main)',
                        background: isSelected ? 'var(--primary)' : 'transparent',
                        color: isSelected ? '#fff' : 'var(--text-muted)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontWeight: 700,
                        fontSize: '0.78rem',
                        flexShrink: 0,
                      }}
                    >
                      {optionKey}
                    </div>
                    <div
                      style={{
                        fontSize: '0.925rem',
                        fontWeight: isSelected ? 600 : 400,
                        color: isSelected ? 'var(--primary)' : 'var(--text-main)',
                        flex: 1,
                      }}
                    >
                      {opt.text}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer Question Navigator Actions */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginTop: '32px',
            paddingTop: '20px',
            borderTop: '1px solid var(--border-subtle)',
            flexWrap: 'wrap',
            gap: '12px',
          }}
        >
          <button
            type="button"
            className="btn btn-secondary"
            disabled={activeQuestionIndex === 0}
            onClick={() => setActiveQuestionIndex((i) => Math.max(0, i - 1))}
            style={{ gap: '6px' }}
          >
            <ChevronLeft size={16} /> {_ts('previous_dd1f77')}
          </button>

          {/* Question Indicator Pills */}
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', maxWidth: '420px', justifyContent: 'center' }}>
            {questions.map((q, idx) => {
              const isCurrent = idx === activeQuestionIndex;
              const hasAnswer = Boolean(answers[q.id]);
              const flagged = flaggedQuestionIds.has(q.id);

              let pillBg = 'var(--bg-input)';
              let pillBorder = 'var(--border-subtle)';
              let pillColor = 'var(--text-muted)';

              if (isCurrent) {
                pillBorder = 'var(--primary)';
                pillBg = 'var(--primary-light)';
                pillColor = 'var(--primary)';
              } else if (flagged) {
                pillBorder = 'var(--warning)';
                pillBg = 'rgba(245, 158, 11, 0.15)';
                pillColor = 'var(--warning)';
              } else if (hasAnswer) {
                pillBg = 'rgba(16, 185, 129, 0.15)';
                pillBorder = 'var(--success)';
                pillColor = 'var(--success)';
              }

              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => setActiveQuestionIndex(idx)}
                  title={`Question ${idx + 1}${flagged ? ' (Flagged)' : hasAnswer ? ' (Answered)' : ''}`}
                  style={{
                    width: '28px',
                    height: '28px',
                    borderRadius: '6px',
                    border: `1px solid ${pillBorder}`,
                    background: pillBg,
                    color: pillColor,
                    fontSize: '0.75rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    padding: 0,
                  }}
                >
                  {idx + 1}
                </button>
              );
            })}
          </div>

          {activeQuestionIndex < questions.length - 1 ? (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setActiveQuestionIndex((i) => Math.min(questions.length - 1, i + 1))}
              style={{ gap: '6px' }}
            >
              {_ts('next_10ac3d')} <ChevronRight size={16} />
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-success"
              onClick={() => handleSubmitQuiz(false)}
              disabled={isLoading}
              style={{
                gap: '8px',
                background: 'var(--success)',
                color: '#fff',
                borderColor: 'var(--success)',
                fontWeight: 700,
                padding: '10px 20px',
              }}
            >
              {_ts('submit_assessment_7188f3')} <CheckCircle2 size={16} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
