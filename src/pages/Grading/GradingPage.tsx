import React, { useState, useMemo, useEffect } from 'react';
import { useAuthStore } from '../../lib/store';
import { useGradingStore } from '../../lib/gradingStore';
import { GradingTask } from '../../types';
import { AiScoreSuggestionsDashboard } from './components/AiScoreSuggestionsDashboard';
import { StudentAssessmentDrawer } from './components/StudentAssessmentDrawer';
import { SubmissionEvaluationModal } from './components/SubmissionEvaluationModal';
import { ReleaseResultsDashboard } from './components/ReleaseResultsDashboard';
import { PenTool, Sparkles, CheckCircle2, Check, RefreshCw, AlertCircle, RotateCcw, Send, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';

export const GradingPage: React.FC = () => {
  const { t: _ts } = useTranslation('screens');
  const { user } = useAuthStore();
  const isFaculty = user?.activeRole === 'trainer' || user?.activeRole === 'instructor' || user?.activeRole === 'grader';
  const isAdmin = user?.activeRole === 'platform_admin' || user?.activeRole === 'org_admin' || user?.activeRole === 'lms_admin';

  const {
    tasks,
    attempts,
    releaseQueue,
    isLoading,
    error,
    selectedStudentId,
    setSelectedStudentId,
    activeSubmissionModalAttempt,
    openSubmissionModal,
    closeSubmissionModal,
    acceptAiScore,
    triggerEvaluation,
    fetchQueue,
    fetchSuggestions,
    fetchStatistics,
    fetchReleaseQueue,
  } = useGradingStore();

  const [activeTab, setActiveTab] = useState<'queue' | 'ai_review' | 'release'>('queue');
  const [notice, setNotice] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [reEvaluatingTaskId, setReEvaluatingTaskId] = useState<string | null>(null);

  const showNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 3500);
  };

  // Faculty course scope
  const authorizedCourseIds = useMemo(() => {
    if (isFaculty) {
      if (user?.eligibleCourseIds && user.eligibleCourseIds.length > 0) {
        return user.eligibleCourseIds;
      }
      return [];
    }
    return undefined;
  }, [isFaculty, user]);

  // Initial load from real PostgreSQL database
  useEffect(() => {
    const loadData = async () => {
      await Promise.all([
        fetchQueue(authorizedCourseIds ? { eligibleCourseIds: authorizedCourseIds } : {}),
        fetchSuggestions(authorizedCourseIds ? { eligibleCourseIds: authorizedCourseIds } : {}),
        fetchStatistics(authorizedCourseIds ? { eligibleCourseIds: authorizedCourseIds } : {}),
        fetchReleaseQueue(authorizedCourseIds ? { eligibleCourseIds: authorizedCourseIds } : {}),
      ]);
    };
    loadData();
  }, [authorizedCourseIds]);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    try {
      await Promise.all([
        fetchQueue(authorizedCourseIds ? { eligibleCourseIds: authorizedCourseIds } : {}),
        fetchSuggestions(authorizedCourseIds ? { eligibleCourseIds: authorizedCourseIds } : {}),
        fetchStatistics(authorizedCourseIds ? { eligibleCourseIds: authorizedCourseIds } : {}),
        fetchReleaseQueue(authorizedCourseIds ? { eligibleCourseIds: authorizedCourseIds } : {}),
      ]);
    } finally {
      setIsRefreshing(false);
    }
  };

  // Count unreleased submissions awaiting admin / creator release
  const unreleasedCount = useMemo(() => {
    return releaseQueue.filter((i) => i.status !== 'results_released' && i.evaluationStatus !== 'published').length;
  }, [releaseQueue]);

  // Scoped tasks for faculty
  const scopedTasks = useMemo(() => {
    if (isFaculty && authorizedCourseIds && authorizedCourseIds.length > 0) {
      return tasks.filter((t) => (t.courseId ? authorizedCourseIds.includes(t.courseId) : true));
    }
    return tasks;
  }, [tasks, isFaculty, authorizedCourseIds]);

  const handleOpenAttemptModalFromTask = (task: GradingTask) => {
    const matchingAttempt = attempts.find((a) => a.id === task.attemptId);
    if (matchingAttempt) {
      openSubmissionModal(matchingAttempt);
    } else {
      openSubmissionModal({
        id: task.attemptId || `att-${task.id}`,
        assessmentId: task.assessmentId,
        assessmentTitle: task.assessmentTitle,
        courseId: task.courseId,
        courseTitle: task.courseTitle,
        assessmentType: task.assessmentType || 'exam',
        attemptNumber: task.attemptNumber || 1,
        learnerId: task.learnerId,
        learnerName: task.learnerName,
        learnerRollNo: task.learnerRollNo || 'STU-ID',
        learnerEmail: task.learnerEmail || '',
        status: task.status === 'completed' ? 'results_released' : 'submitted',
        evaluationStatus: task.evaluationStatus || 'ai_review_required',
        score: task.score !== undefined ? task.score : task.aiPreliminaryScore,
        totalMarks: task.totalMarks || 100,
        percentage: Math.round(((task.score || task.aiPreliminaryScore || 0) / (task.totalMarks || 100)) * 100),
        feedback: task.feedback,
        aiSuggestion: task.aiSuggestion,
        submittedAt: task.submittedAt || task.createdAt,
        answers: [],
      });
    }
  };

  const handleQuickAcceptAi = async (task: GradingTask) => {
    try {
      await acceptAiScore(task.id, 'Verified and approved AI suggested score');
      showNotice(`AI suggested score for ${task.learnerName} approved and published to PostgreSQL!`);
    } catch (err: any) {
      showNotice(`Failed to approve score: ${err?.message || 'Server error'}`);
    }
  };

  const handleReEvaluate = async (task: GradingTask) => {
    setReEvaluatingTaskId(task.id);
    try {
      await triggerEvaluation(task.id);
      showNotice(`AI evaluation completed for ${task.learnerName}!`);
    } catch (err: any) {
      showNotice(`Evaluation failed: ${err?.message || 'AI service error'}`);
    } finally {
      setReEvaluatingTaskId(null);
    }
  };

  return (
    <div>
      {/* Page Title & Scope Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '24px', flexWrap: 'wrap', gap: '16px' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
            <span className="badge badge-primary">
              {isFaculty ? _ts('faculty_evaluation_scope_a05157') : _ts('academic_evaluation_grading_a0a33d')}
            </span>
            {isFaculty && (
              <span className="badge badge-draft">
                {user?.displayName || 'Faculty Member'}
              </span>
            )}
            {isAdmin && (
              <span className="badge badge-info">{_ts('institution_admin_access_e5b690')}</span>
            )}
          </div>
          <h1 style={{ fontSize: '1.75rem', margin: 0, fontWeight: 800 }}>
            {_ts('ai_evaluation_queue_score_sugges_29f786')}
          </h1>
          <p className="text-secondary text-sm" style={{ margin: '4px 0 0 0' }}>
            {isFaculty
              ? _ts('review_ai_generated_preliminary__6c6018')
              : _ts('institution_wide_student_assessm_f5810f')}
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <button
            onClick={handleRefresh}
            disabled={isRefreshing}
            className="btn btn-secondary btn-sm"
            style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
            title={_ts('refresh_grading_queue_from_postg_83ca91')}
          >
            <RefreshCw size={14} className={isRefreshing ? 'animate-spin' : ''} />
            {_ts('refresh_63a6a8')}
          </button>
          <span className="badge badge-primary">{_ts('ai_evaluation_active_04aa7a')}</span>
          <span className="badge badge-secondary">{_ts('human_approval_required_db8b60')}</span>
        </div>
      </div>

      {notice && (
        <div
          role="status"
          style={{
            position: 'fixed',
            top: '50%',
            left: '50%',
            transform: 'translate(-50%, -50%)',
            zIndex: 9999,
            background: 'var(--bg-card, #ffffff)',
            border: '1px solid var(--success-border, rgba(16, 185, 129, 0.35))',
            borderLeft: '4px solid var(--success, #10b981)',
            color: 'var(--text-main, #0f172a)',
            padding: '12px 14px',
            borderRadius: '12px',
            boxShadow: '0 12px 30px -6px rgba(15, 23, 42, 0.22)',
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            fontSize: '0.84rem',
            fontWeight: 600,
            maxWidth: '360px',
          }}
        >
          <CheckCircle2 size={18} color="var(--success, #10b981)" style={{ flexShrink: 0 }} />
          <span style={{ flex: 1 }}>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label="Dismiss"
            style={{
              background: 'transparent',
              border: 'none',
              color: 'var(--text-muted)',
              cursor: 'pointer',
              padding: '2px',
              display: 'flex',
              alignItems: 'center',
            }}
          >
            <X size={14} />
          </button>
        </div>
      )}

      {error && (
        <div style={{
          background: 'rgba(239, 68, 68, 0.08)',
          border: '1px solid rgba(239, 68, 68, 0.25)',
          color: '#ef4444',
          padding: '12px 16px',
          borderRadius: 'var(--radius-md)',
          marginBottom: '20px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          fontSize: '0.85rem'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <AlertCircle size={16} />
            <span>{error}</span>
          </div>
          <button onClick={handleRefresh} className="btn btn-secondary btn-sm" style={{ padding: '2px 8px', fontSize: '0.75rem' }}>
            {_ts('retry_6327b4')}
          </button>
        </div>
      )}

      {/* Tabs Navigation (AI Evaluation Queue, AI Score Suggestions, and Release Results) */}
      <div className="tabs-nav" style={{ marginBottom: '20px' }}>
        <button
          className={`tab-btn ${activeTab === 'queue' ? 'active' : ''}`}
          onClick={() => setActiveTab('queue')}
        >
          <PenTool size={16} />
          {_ts('ai_evaluation_queue_4fe650')}{scopedTasks.filter((t) => t.status !== 'completed').length})
        </button>

        <button
          className={`tab-btn ${activeTab === 'ai_review' ? 'active' : ''}`}
          onClick={() => setActiveTab('ai_review')}
        >
          <Sparkles size={16} />
          {_ts('ai_score_suggestions_e597a1')}{scopedTasks.filter((t) => t.evaluationStatus === 'ai_review_required' || t.aiPreliminaryScore !== undefined).length})
        </button>

        <button
          className={`tab-btn ${activeTab === 'release' ? 'active' : ''}`}
          onClick={() => setActiveTab('release')}
        >
          <Send size={16} />
          {_ts('release_results_scores_a86088')}{unreleasedCount})
        </button>
      </div>

      {/* Tab 1: AI Evaluation Queue */}
      {activeTab === 'queue' && (
        <div className="card" style={{ margin: 0, padding: 0, overflow: 'hidden' }}>
          <div className="table-container" style={{ overflowX: 'hidden' }}>
            <table className="table" style={{ fontSize: '0.82rem', width: '100%', tableLayout: 'fixed', margin: 0 }}>
              <thead>
                <tr>
                  <th style={{ width: '22%' }}>{_ts('student_name_1f517a')}</th>
                  <th style={{ width: '28%' }}>{_ts('assessment_course_b77ce7')}</th>
                  <th style={{ width: '12%' }}>{_ts('submitted_5c835c')}</th>
                  <th style={{ width: '18%' }}>{_ts('ai_evaluation_18dc08')}</th>
                  <th style={{ width: '10%' }}>{_ts('status_ec53a8')}</th>
                  <th style={{ width: '10%', textAlign: 'right' }}>{_ts('action_004bf6')}</th>
                </tr>
              </thead>
              <tbody>
                {isLoading && scopedTasks.length === 0 ? (
                  <tr>
                    <td colSpan={6} style={{ textAlign: 'center', padding: '36px' }}>
                      <RefreshCw size={24} className="animate-spin text-primary" style={{ margin: '0 auto 8px' }} />
                      <div className="text-muted text-xs">{_ts('loading_grading_queue_from_postg_7aff40')}</div>
                    </td>
                  </tr>
                ) : scopedTasks.length === 0 ? (
                  <tr>
                    <td colSpan={6} style={{ textAlign: 'center', padding: '48px 24px' }}>
                      <div style={{ width: '48px', height: '48px', borderRadius: '50%', background: 'rgba(99, 102, 241, 0.1)', color: 'var(--primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 12px' }}>
                        <Check size={24} />
                      </div>
                      <h4 style={{ fontSize: '1rem', marginBottom: '4px', fontWeight: 600 }}>{_ts('all_submissions_evaluated_abad32')}</h4>
                      <p className="text-secondary text-xs" style={{ maxWidth: '360px', margin: '0 auto', lineHeight: 1.5 }}>
                        {_ts('there_are_currently_no_student_a_2fe5ce')}
                      </p>
                    </td>
                  </tr>
                ) : (
                  scopedTasks.map((t) => (
                    <tr key={t.id}>
                      <td style={{ overflow: 'hidden' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <div
                            style={{
                              width: '26px',
                              height: '26px',
                              borderRadius: '50%',
                              background: 'linear-gradient(135deg, #6366f1 0%, #a855f7 100%)',
                              color: '#fff',
                              fontSize: '0.68rem',
                              fontWeight: 700,
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              flexShrink: 0,
                            }}
                          >
                            {(t.learnerName || 'S').slice(0, 2).toUpperCase()}
                          </div>
                          <div style={{ minWidth: 0, overflow: 'hidden' }}>
                            <div style={{ fontWeight: 600, color: 'var(--text-main)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {t.learnerName}
                            </div>
                            <div className="text-muted text-xs" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {_ts('id_e0f0b0')} {t.learnerRollNo || t.submissionId || 'STU-ID'}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td style={{ overflow: 'hidden' }}>
                        <div style={{ minWidth: 0, overflow: 'hidden' }}>
                          <div
                            style={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: 'var(--text-main)' }}
                            title={t.assessmentTitle}
                          >
                            {t.assessmentTitle}
                          </div>
                          <div className="text-muted text-xs" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={t.courseTitle || 'Enrolled Course'}>
                            {t.courseTitle || 'Enrolled Course'}
                          </div>
                        </div>
                      </td>
                      <td style={{ whiteSpace: 'nowrap', fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                        {t.submittedAt ? new Date(t.submittedAt).toLocaleDateString() : _ts('recent_dae52b')}
                      </td>
                      <td>
                        {t.aiPreliminaryScore !== undefined || t.aiSuggestion ? (() => {
                          const aiScore = t.aiPreliminaryScore !== undefined ? t.aiPreliminaryScore : (t.aiSuggestion?.score ?? 0);
                          const total = Number(t.totalMarks) || 0;
                          const pct = total > 0 ? Math.round((aiScore / total) * 100) : 0;
                          return (
                            <span className="badge badge-info" style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '2px 6px', fontSize: '0.75rem' }}>
                              <Sparkles size={11} /> {aiScore}/{t.totalMarks}{' '}
                              <span className="text-muted text-xs" style={{ opacity: 0.85 }}>
                                ({pct}%)
                              </span>
                            </span>
                          );
                        })() : (t.evaluationStatus as string) === 'unsupported_type' || (t.assessmentType as string) === 'unsupported_type' ? (
                          <span className="badge badge-secondary text-xs" style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', padding: '2px 5px' }}>
                            {_ts('manual_e1ba15')}
                          </span>
                        ) : (
                          <span className="badge badge-warning text-xs" style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', padding: '2px 5px' }}>
                            {_ts('ai_review_45cba6')}
                          </span>
                        )}
                      </td>
                      <td>
                        <span className={`badge ${t.status === 'completed' ? 'badge-completed' : 'badge-draft'} text-xs`} style={{ padding: '2px 6px' }}>
                          {t.status === 'completed' ? _ts('completed_07ca50') : t.status.replace('_', ' ')}
                        </span>
                      </td>
                      <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '6px' }}>
                          <button
                            className="btn btn-secondary btn-sm"
                            style={{ padding: '4px 7px', fontSize: '0.72rem', display: 'flex', alignItems: 'center', gap: '3px' }}
                            onClick={() => handleReEvaluate(t)}
                            disabled={reEvaluatingTaskId === t.id}
                            title={_ts('re_run_ai_evaluation_on_student__8909c8')}
                          >
                            <RotateCcw size={11} className={reEvaluatingTaskId === t.id ? 'animate-spin' : ''} />
                          </button>
                          <button
                            className="btn btn-primary btn-sm"
                            style={{ padding: '4px 10px', fontSize: '0.74rem', gap: '4px', fontWeight: 600, whiteSpace: 'nowrap' }}
                            onClick={() => handleOpenAttemptModalFromTask(t)}
                            title={t.status === 'completed' ? _ts('review_edit_grade_695dcd') : _ts('review_ai_evaluation_77c3bc')}
                          >
                            <Sparkles size={11} />
                            {_ts('review_457dd5')}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 2: AI Score Suggestions & Student Assessment Analytics Dashboard */}
      {activeTab === 'ai_review' && (
        <AiScoreSuggestionsDashboard
          onOpenStudentDrawer={(studentId) => setSelectedStudentId(studentId)}
          onOpenSubmissionModal={(attemptId) => {
            const att = attempts.find((a) => a.id === attemptId);
            if (att) openSubmissionModal(att);
          }}
        />
      )}

      {/* Tab 3: Score Release Center & Student Notification Gate */}
      {activeTab === 'release' && (
        <ReleaseResultsDashboard
          onOpenSubmissionModal={(attemptId) => {
            const att = attempts.find((a) => a.id === attemptId);
            if (att) {
              openSubmissionModal(att);
            } else {
              const rItem = releaseQueue.find((r) => r.id === attemptId);
              if (rItem) {
                openSubmissionModal({
                  id: rItem.id,
                  assessmentId: rItem.assessment.id,
                  assessmentTitle: rItem.assessment.title,
                  courseId: rItem.assessment.courseId,
                  courseTitle: rItem.assessment.course?.title || 'Enrolled Course',
                  assessmentType: 'exam',
                  attemptNumber: 1,
                  learnerId: rItem.learner.id,
                  learnerName: rItem.learner.displayName,
                  learnerRollNo: rItem.learner.rollNo || 'STU-ID',
                  learnerEmail: rItem.learner.email,
                  status: rItem.status as any,
                  evaluationStatus: rItem.evaluationStatus as any,
                  score: rItem.score ?? undefined,
                  totalMarks: rItem.totalMarks,
                  percentage: rItem.percentage ?? undefined,
                  feedback: rItem.feedback || undefined,
                  submittedAt: rItem.submittedAt,
                  answers: [],
                });
              }
            }
          }}
          authorizedCourseIds={authorizedCourseIds}
          isFaculty={isFaculty}
        />
      )}

      {/* Dedicated Student Assessment Drawer */}
      {selectedStudentId && (
        <StudentAssessmentDrawer
          studentId={selectedStudentId}
          onClose={() => setSelectedStudentId(null)}
          authorizedCourseIds={authorizedCourseIds}
          isFaculty={isFaculty}
        />
      )}

      {/* Individual Submission Evaluation & Scoring Modal */}
      {activeSubmissionModalAttempt && (
        <SubmissionEvaluationModal
          attempt={activeSubmissionModalAttempt}
          onClose={closeSubmissionModal}
          onCompleted={(msg) => showNotice(msg)}
          isFaculty={isFaculty}
        />
      )}
    </div>
  );
};
