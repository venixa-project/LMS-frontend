import React, { useState, useEffect, useMemo } from 'react';
import { useAuthStore } from '../../../lib/store';
import { useGradingStore, ReleaseQueueItem } from '../../../lib/gradingStore';
import {
  Send,
  CheckCircle2,
  AlertCircle,
  Clock,
  Sparkles,
  Search,
  Filter,
  RefreshCw,
  Award,
  UserCheck,
  ShieldAlert,
  ChevronRight,
  ExternalLink,
  Eye,
  StopCircle,
  PlayCircle,
  X,
  Users,
  Check,
  FileText,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';

interface ReleaseResultsDashboardProps {
  onOpenSubmissionModal: (attemptId: string) => void;
  authorizedCourseIds?: string[];
  isFaculty?: boolean;
}

export const ReleaseResultsDashboard: React.FC<ReleaseResultsDashboardProps> = ({
  onOpenSubmissionModal,
  authorizedCourseIds,
  isFaculty,
}) => {
  const { t: _ts } = useTranslation('screens');
  const { user } = useAuthStore();
  const isAdmin = user?.activeRole === 'platform_admin' || user?.activeRole === 'org_admin' || user?.activeRole === 'lms_admin';

  const {
    releaseQueue,
    isLoadingReleaseQueue,
    fetchReleaseQueue,
    releaseSingleResult,
    releaseAssessmentResults,
    toggleScoreHold,
  } = useGradingStore();

  const [viewMode, setViewMode] = useState<'assessments' | 'students'>('assessments');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedAssessmentId, setSelectedAssessmentId] = useState<string>('all');
  const [selectedStatus, setSelectedStatus] = useState<'all' | 'awaiting_release' | 'published' | 'withheld'>('all');
  const [isReleasingId, setIsReleasingId] = useState<string | null>(null);
  const [isTogglingHoldId, setIsTogglingHoldId] = useState<string | null>(null);
  const [isBatchReleasing, setIsBatchReleasing] = useState(false);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [batchConfirmAssessmentId, setBatchConfirmAssessmentId] = useState<string | null>(null);

  // Modal for Viewing Candidates of an Assessment
  const [viewModalAssessmentId, setViewModalAssessmentId] = useState<string | null>(null);
  const [modalSearch, setModalSearch] = useState('');
  const [modalFilter, setModalFilter] = useState<'all' | 'ready' | 'stopped' | 'published'>('all');

  const showNotice = (msg: string) => {
    setActionNotice(msg);
    setActionError(null);
    setTimeout(() => setActionNotice(null), 4500);
  };

  const showError = (msg: string) => {
    setActionError(msg);
    setActionNotice(null);
    setTimeout(() => setActionError(null), 5500);
  };

  useEffect(() => {
    fetchReleaseQueue();
  }, []);

  // Filter distinct assessments for the dropdown
  const assessmentsList = useMemo(() => {
    const map = new Map<string, { id: string; title: string; count: number; unreleasedCount: number; createdBy?: string }>();
    for (const item of releaseQueue) {
      const a = item.assessment;
      if (!map.has(a.id)) {
        map.set(a.id, { id: a.id, title: a.title, count: 0, unreleasedCount: 0, createdBy: a.createdBy });
      }
      const entry = map.get(a.id)!;
      entry.count += 1;
      const isUnreleased = item.status !== 'results_released' && item.evaluationStatus !== 'published';
      if (isUnreleased) {
        entry.unreleasedCount += 1;
      }
    }
    return Array.from(map.values());
  }, [releaseQueue]);

  // Grouped Assessments for total assessment results publishing
  const groupedAssessments = useMemo(() => {
    const map = new Map<
      string,
      {
        assessment: ReleaseQueueItem['assessment'];
        attempts: ReleaseQueueItem[];
        totalCount: number;
        awaitingCount: number;
        publishedCount: number;
        withheldCount: number;
        avgScore: number;
        passRate: number;
      }
    >();

    for (const item of releaseQueue) {
      if (isFaculty && authorizedCourseIds && authorizedCourseIds.length > 0 && item.assessment.courseId) {
        if (!authorizedCourseIds.includes(item.assessment.courseId)) continue;
      }

      const aId = item.assessment.id;
      if (!map.has(aId)) {
        map.set(aId, {
          assessment: item.assessment,
          attempts: [],
          totalCount: 0,
          awaitingCount: 0,
          publishedCount: 0,
          withheldCount: 0,
          avgScore: 0,
          passRate: 0,
        });
      }
      const group = map.get(aId)!;
      group.attempts.push(item);
      group.totalCount += 1;

      const isPublished = item.status === 'results_released' || item.evaluationStatus === 'published';
      const isWithheld = item.evaluationStatus === 'withheld' || item.submissionReason === 'SCORE_WITHHELD';

      if (isPublished) {
        group.publishedCount += 1;
      } else if (isWithheld) {
        group.withheldCount += 1;
      } else {
        group.awaitingCount += 1;
      }
    }

    // Calculate avgScore and passRate per assessment
    map.forEach((group) => {
      const scored = group.attempts.filter((i) => i.score !== null);
      if (scored.length > 0) {
        const totalPct = scored.reduce((acc, c) => acc + Number(c.percentage || 0), 0);
        group.avgScore = Math.round(totalPct / scored.length);
        const passed = scored.filter((i) => i.passed ?? (Number(i.percentage || 0) >= 60));
        group.passRate = Math.round((passed.length / scored.length) * 100);
      }
    });

    let list = Array.from(map.values());

    // Search filter for grouped view
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter(
        (g) =>
          g.assessment.title?.toLowerCase().includes(q) ||
          g.assessment.course?.title?.toLowerCase().includes(q)
      );
    }

    // Status filter for grouped view
    if (selectedStatus === 'awaiting_release') {
      list = list.filter((g) => g.awaitingCount > 0);
    } else if (selectedStatus === 'published') {
      list = list.filter((g) => g.awaitingCount === 0 && g.publishedCount > 0);
    } else if (selectedStatus === 'withheld') {
      list = list.filter((g) => g.withheldCount > 0);
    }

    return list;
  }, [releaseQueue, isFaculty, authorizedCourseIds, searchQuery, selectedStatus]);

  // Filtered queue items for all candidates view
  const filteredQueue = useMemo(() => {
    return releaseQueue.filter((item) => {
      // 1. Assessment filter
      if (selectedAssessmentId !== 'all' && item.assessment.id !== selectedAssessmentId) {
        return false;
      }

      // 2. Status filter
      const isPublished = item.status === 'results_released' || item.evaluationStatus === 'published';
      const isWithheld = item.evaluationStatus === 'withheld' || item.submissionReason === 'SCORE_WITHHELD';
      if (selectedStatus === 'awaiting_release' && (isPublished || isWithheld)) return false;
      if (selectedStatus === 'published' && !isPublished) return false;
      if (selectedStatus === 'withheld' && !isWithheld) return false;

      // 3. Search query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const studentMatch =
          item.learner.displayName?.toLowerCase().includes(q) ||
          item.learner.email?.toLowerCase().includes(q) ||
          item.learner.rollNo?.toLowerCase().includes(q);
        const assessmentMatch = item.assessment.title?.toLowerCase().includes(q);
        if (!studentMatch && !assessmentMatch) return false;
      }

      // 4. Faculty scope
      if (isFaculty && authorizedCourseIds && authorizedCourseIds.length > 0 && item.assessment.courseId) {
        if (!authorizedCourseIds.includes(item.assessment.courseId)) return false;
      }

      return true;
    });
  }, [releaseQueue, selectedAssessmentId, selectedStatus, searchQuery, isFaculty, authorizedCourseIds]);

  // Quick statistics with fixed Decimal-to-Number average calculation
  const stats = useMemo(() => {
    const total = releaseQueue.length;
    const published = releaseQueue.filter(
      (i) => i.status === 'results_released' || i.evaluationStatus === 'published'
    ).length;
    const withheld = releaseQueue.filter(
      (i) => i.evaluationStatus === 'withheld' || i.submissionReason === 'SCORE_WITHHELD'
    ).length;
    const awaiting = total - published - withheld;
    const scoredItems = releaseQueue.filter((i) => i.score !== null);
    const avgScore =
      scoredItems.length > 0
        ? Math.round(scoredItems.reduce((acc, c) => acc + Number(c.percentage || 0), 0) / scoredItems.length)
        : 0;
    return { total, awaiting, published, withheld, avgScore };
  }, [releaseQueue]);

  // Check if current user can release a specific item or assessment
  const canReleaseAssessment = (assessmentCreatedBy?: string) => {
    if (isAdmin) return true;
    if (!assessmentCreatedBy) return true;
    return assessmentCreatedBy === user?.id;
  };

  const handleToggleHold = async (item: ReleaseQueueItem, hold: boolean) => {
    setIsTogglingHoldId(item.id);
    try {
      const res = await toggleScoreHold(
        item.id,
        hold,
        hold ? 'Withheld by instructor review' : undefined
      );
      showNotice(res.message);
    } catch (err: any) {
      showError(err?.response?.data?.message || err?.message || 'Failed to update score hold status');
    } finally {
      setIsTogglingHoldId(null);
    }
  };

  const handleReleaseSingle = async (item: ReleaseQueueItem) => {
    setIsReleasingId(item.id);
    try {
      const res = await releaseSingleResult(item.id);
      showNotice(res.message || `Score released to ${item.learner.displayName}! Student received an in-app notification.`);
    } catch (err: any) {
      showError(err?.response?.data?.message || err?.message || 'Failed to release score');
    } finally {
      setIsReleasingId(null);
    }
  };

  const handleBatchRelease = async (assessmentId: string) => {
    setIsBatchReleasing(true);
    setBatchConfirmAssessmentId(null);
    try {
      const res = await releaseAssessmentResults(assessmentId);
      showNotice(
        res.message ||
          `Results released to ${res.releasedCount} candidates!${
            res.withheldCount ? ` (${res.withheldCount} scores withheld)` : ''
          } Notifications dispatched.`
      );
    } catch (err: any) {
      showError(err?.response?.data?.message || err?.message || 'Batch score release failed');
    } finally {
      setIsBatchReleasing(false);
    }
  };

  // Currently inspected assessment in modal
  const activeModalGroup = useMemo(() => {
    if (!viewModalAssessmentId) return null;
    return groupedAssessments.find((g) => g.assessment.id === viewModalAssessmentId) || null;
  }, [viewModalAssessmentId, groupedAssessments]);

  // Candidates in modal with filtering
  const modalCandidates = useMemo(() => {
    if (!activeModalGroup) return [];
    return activeModalGroup.attempts.filter((item) => {
      const isPublished = item.status === 'results_released' || item.evaluationStatus === 'published';
      const isWithheld = item.evaluationStatus === 'withheld' || item.submissionReason === 'SCORE_WITHHELD';

      if (modalFilter === 'ready' && (isPublished || isWithheld)) return false;
      if (modalFilter === 'stopped' && !isWithheld) return false;
      if (modalFilter === 'published' && !isPublished) return false;

      if (modalSearch.trim()) {
        const q = modalSearch.toLowerCase();
        const match =
          item.learner.displayName?.toLowerCase().includes(q) ||
          item.learner.email?.toLowerCase().includes(q) ||
          item.learner.rollNo?.toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [activeModalGroup, modalSearch, modalFilter]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Notifications / Alerts */}
      {actionNotice && (
        <div
          style={{
            background: 'var(--success-bg)',
            border: '1px solid var(--success-border)',
            color: 'var(--success)',
            padding: '12px 18px',
            borderRadius: 'var(--radius-md)',
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            fontSize: '0.88rem',
            fontWeight: 500,
          }}
        >
          <CheckCircle2 size={18} />
          <span>{actionNotice}</span>
        </div>
      )}

      {actionError && (
        <div
          style={{
            background: 'rgba(239, 68, 68, 0.08)',
            border: '1px solid rgba(239, 68, 68, 0.3)',
            color: '#ef4444',
            padding: '12px 18px',
            borderRadius: 'var(--radius-md)',
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            fontSize: '0.88rem',
          }}
        >
          <AlertCircle size={18} />
          <span>{actionError}</span>
        </div>
      )}

      {/* KPI Metric Summary Cards */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
          gap: '16px',
        }}
      >
        <div className="card" style={{ padding: '18px 20px', margin: 0 }}>
          <div className="text-secondary text-xs" style={{ fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.5px' }}>
            {_ts('total_assessed_896d96')}
          </div>
          <div style={{ fontSize: '1.75rem', fontWeight: 800, marginTop: '4px', color: 'var(--text-main)' }}>
            {stats.total}
          </div>
          <div className="text-muted text-xs" style={{ marginTop: '4px' }}>
            {_ts('submissions_evaluated_by_ai_huma_1c2964')}
          </div>
        </div>

        <div className="card" style={{ padding: '18px 20px', margin: 0, borderLeft: '4px solid #f59e0b' }}>
          <div className="text-secondary text-xs" style={{ fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.5px' }}>
            {_ts('awaiting_release_4f321b')}
          </div>
          <div style={{ fontSize: '1.75rem', fontWeight: 800, marginTop: '4px', color: '#f59e0b' }}>
            {stats.awaiting}
          </div>
          <div className="text-muted text-xs" style={{ marginTop: '4px' }}>
            {_ts('scores_ready_pending_batch_publi_e67842')}
          </div>
        </div>

        <div className="card" style={{ padding: '18px 20px', margin: 0, borderLeft: '4px solid #ef4444' }}>
          <div className="text-secondary text-xs" style={{ fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.5px' }}>
            {_ts('scores_stopped_a95761')}
          </div>
          <div style={{ fontSize: '1.75rem', fontWeight: 800, marginTop: '4px', color: '#ef4444' }}>
            {stats.withheld}
          </div>
          <div className="text-muted text-xs" style={{ marginTop: '4px' }}>
            {_ts('withheld_from_release_by_instruc_c63fc0')}
          </div>
        </div>

        <div className="card" style={{ padding: '18px 20px', margin: 0, borderLeft: '4px solid #10b981' }}>
          <div className="text-secondary text-xs" style={{ fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.5px' }}>
            {_ts('published_to_students_f42123')}
          </div>
          <div style={{ fontSize: '1.75rem', fontWeight: 800, marginTop: '4px', color: '#10b981' }}>
            {stats.published}
          </div>
          <div className="text-muted text-xs" style={{ marginTop: '4px' }}>
            {_ts('released_student_notified_9f54bd')}
          </div>
        </div>

        <div className="card" style={{ padding: '18px 20px', margin: 0, borderLeft: '4px solid #6366f1' }}>
          <div className="text-secondary text-xs" style={{ fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.5px' }}>
            {_ts('cohort_average_score_9a7c8c')}
          </div>
          <div style={{ fontSize: '1.75rem', fontWeight: 800, marginTop: '4px', color: '#6366f1' }}>
            {stats.avgScore}%
          </div>
          <div className="text-muted text-xs" style={{ marginTop: '4px' }}>
            {_ts('across_all_verified_submissions_294841')}
          </div>
        </div>
      </div>

      {/* Control Bar: View Toggle, Filters & Search */}
      <div
        className="card"
        style={{
          padding: '16px 20px',
          margin: 0,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '14px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap', flex: 1 }}>
          {/* View Mode Toggle */}
          <div
            style={{
              display: 'inline-flex',
              background: 'var(--bg-subtle, rgba(255,255,255,0.06))',
              borderRadius: 'var(--radius-md)',
              padding: '3px',
              border: '1px solid var(--border-color)',
            }}
          >
            <button
              onClick={() => setViewMode('assessments')}
              className={`btn btn-sm ${viewMode === 'assessments' ? 'btn-primary' : 'btn-ghost'}`}
              style={{
                fontSize: '0.78rem',
                padding: '5px 12px',
                borderRadius: 'var(--radius-sm)',
                fontWeight: viewMode === 'assessments' ? 700 : 500,
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
              }}
            >
              <FileText size={14} />
              {_ts('assessments_to_publish_36fb45')}{groupedAssessments.length})
            </button>
            <button
              onClick={() => setViewMode('students')}
              className={`btn btn-sm ${viewMode === 'students' ? 'btn-primary' : 'btn-ghost'}`}
              style={{
                fontSize: '0.78rem',
                padding: '5px 12px',
                borderRadius: 'var(--radius-sm)',
                fontWeight: viewMode === 'students' ? 700 : 500,
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
              }}
            >
              <Users size={14} />
              {_ts('all_submissions_6d874e')}{releaseQueue.length})
            </button>
          </div>

          {/* Search */}
          <div style={{ position: 'relative', minWidth: '220px', flex: 1, maxWidth: '300px' }}>
            <Search
              size={14}
              style={{
                position: 'absolute',
                left: '10px',
                top: '50%',
                transform: 'translateY(-50%)',
                color: 'var(--text-muted)',
              }}
            />
            <input
              type="text"
              placeholder={
                viewMode === 'assessments'
                  ? _ts('search_assessment_or_course_a605df')
                  : _ts('search_student_roll_no_assessmen_f37ca9')
              }
              className="form-control form-control-sm"
              style={{ paddingLeft: '32px', fontSize: '0.82rem' }}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>

          {/* Status Filter */}
          <select
            className="form-control form-control-sm"
            style={{ width: 'auto', minWidth: '160px', fontSize: '0.82rem' }}
            value={selectedStatus}
            onChange={(e) => setSelectedStatus(e.target.value as any)}
          >
            <option value="all">{_ts('all_release_states_d28323')}</option>
            <option value="awaiting_release">{_ts('awaiting_release_a2f4f4')}{stats.awaiting})</option>
            <option value="withheld">{_ts('scores_stopped_e4bcfe')}{stats.withheld})</option>
            <option value="published">{_ts('published_0b37c5')}{stats.published})</option>
          </select>

          {viewMode === 'students' && (
            <select
              className="form-control form-control-sm"
              style={{ width: 'auto', minWidth: '180px', fontSize: '0.82rem' }}
              value={selectedAssessmentId}
              onChange={(e) => setSelectedAssessmentId(e.target.value)}
            >
              <option value="all">{_ts('all_assessments_6456de')}{assessmentsList.length})</option>
              {assessmentsList.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.title} ({a.unreleasedCount} {_ts('unreleased_d22097')}
                </option>
              ))}
            </select>
          )}

          <button
            onClick={() => fetchReleaseQueue()}
            disabled={isLoadingReleaseQueue}
            className="btn btn-secondary btn-sm"
            title={_ts('reload_release_records_0b4dbc')}
            style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '0.8rem' }}
          >
            <RefreshCw size={13} className={isLoadingReleaseQueue ? 'animate-spin' : ''} />
            {_ts('refresh_63a6a8')}
          </button>
        </div>
      </div>

      {/* ASSESSMENT GROUPED VIEW (PRIMARY: Publish Total Assessment Result) */}
      {viewMode === 'assessments' && (
        <div className="card" style={{ margin: 0, padding: 0 }}>
          <div className="table-container">
            <table className="table" style={{ fontSize: '0.84rem' }}>
              <thead>
                <tr>
                  <th>{_ts('assessment_course_b77ce7')}</th>
                  <th>{_ts('total_candidates_f826e0')}</th>
                  <th>{_ts('publication_status_7a9e7c')}</th>
                  <th>{_ts('cohort_average_686697')}</th>
                  <th>{_ts('pass_rate_308ab2')}</th>
                  <th style={{ textAlign: 'right', minWidth: '220px' }}>{_ts('actions_06df33')}</th>
                </tr>
              </thead>
              <tbody>
                {isLoadingReleaseQueue && groupedAssessments.length === 0 ? (
                  <tr>
                    <td colSpan={6} style={{ textAlign: 'center', padding: '36px' }}>
                      <RefreshCw size={24} className="animate-spin text-primary" style={{ margin: '0 auto 8px' }} />
                      <div className="text-muted text-xs">{_ts('loading_assessment_results_from__3ac35f')}</div>
                    </td>
                  </tr>
                ) : groupedAssessments.length === 0 ? (
                  <tr>
                    <td colSpan={6} style={{ textAlign: 'center', padding: '48px 24px' }}>
                      <div
                        style={{
                          width: '48px',
                          height: '48px',
                          borderRadius: '50%',
                          background: 'rgba(16, 185, 129, 0.1)',
                          color: '#10b981',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          margin: '0 auto 12px',
                        }}
                      >
                        <CheckCircle2 size={24} />
                      </div>
                      <h4 style={{ fontSize: '1rem', marginBottom: '4px', fontWeight: 600 }}>{_ts('no_assessments_found_152b25')}</h4>
                      <p className="text-secondary text-xs" style={{ maxWidth: '360px', margin: '0 auto', lineHeight: 1.5 }}>
                        {_ts('no_assessments_currently_match_y_b7885d')}
                      </p>
                    </td>
                  </tr>
                ) : (
                  groupedAssessments.map((group) => {
                    const isAllPublished = group.awaitingCount === 0 && group.withheldCount === 0 && group.publishedCount > 0;
                    const canPublish = canReleaseAssessment(group.assessment.createdBy) && group.awaitingCount > 0;

                    return (
                      <tr key={group.assessment.id}>
                        {/* Assessment Info */}
                        <td>
                          <div style={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--text-main)' }}>
                            {group.assessment.title}
                          </div>
                          <div className="text-muted text-xs">
                            {group.assessment.course?.title || 'Enrolled Course'}
                          </div>
                          {group.assessment.createdBy === user?.id && (
                            <span
                              className="badge badge-info text-xs"
                              style={{ fontSize: '0.68rem', padding: '1px 6px', marginTop: '2px' }}
                            >
                              {_ts('created_by_you_b09428')}
                            </span>
                          )}
                        </td>

                        {/* Total Candidates & Breakdown */}
                        <td>
                          <div style={{ fontWeight: 700, fontSize: '0.92rem' }}>
                            {group.totalCount} {group.totalCount === 1 ? _ts('student_f5c0a1') : _ts('students_aba064')}
                          </div>
                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: '6px',
                              marginTop: '4px',
                              fontSize: '0.72rem',
                            }}
                          >
                            {group.awaitingCount > 0 && (
                              <span style={{ color: '#f59e0b', fontWeight: 600 }}>
                                {group.awaitingCount} {_ts('awaiting_c7bece')}
                              </span>
                            )}
                            {group.withheldCount > 0 && (
                              <span style={{ color: '#ef4444', fontWeight: 600 }}>
                                • {group.withheldCount} {_ts('stopped_c23e2b')}
                              </span>
                            )}
                            {group.publishedCount > 0 && (
                              <span style={{ color: '#10b981', fontWeight: 600 }}>
                                • {group.publishedCount} {_ts('published_9b9d8a')}
                              </span>
                            )}
                          </div>
                        </td>

                        {/* Publication Status Badge */}
                        <td>
                          {isAllPublished ? (
                            <span
                              className="badge badge-completed text-xs"
                              style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '3px 8px' }}
                            >
                              <CheckCircle2 size={12} /> {_ts('all_published_7c1fc4')}
                            </span>
                          ) : group.awaitingCount > 0 ? (
                            <span
                              className="badge badge-warning text-xs"
                              style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '3px 8px' }}
                            >
                              <Clock size={12} /> {group.awaitingCount} {_ts('ready_to_publish_aa1ffe')}
                            </span>
                          ) : group.withheldCount > 0 ? (
                            <span
                              className="badge badge-failed text-xs"
                              style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '3px 8px' }}
                            >
                              <StopCircle size={12} /> {_ts('all_remaining_stopped_52b41a')}
                            </span>
                          ) : (
                            <span className="badge badge-neutral text-xs">{_ts('no_submissions_2bd545')}</span>
                          )}
                        </td>

                        {/* Cohort Average */}
                        <td>
                          <div style={{ fontWeight: 700, fontSize: '0.9rem', color: '#6366f1' }}>
                            {group.avgScore}%
                          </div>
                          <div className="text-muted text-xs">{_ts('based_on_3e61af')} {group.attempts.length} {_ts('attempts_79845f')}</div>
                        </td>

                        {/* Pass Rate */}
                        <td>
                          <div
                            style={{
                              fontWeight: 700,
                              fontSize: '0.9rem',
                              color: group.passRate >= 60 ? '#10b981' : '#ef4444',
                            }}
                          >
                            {group.passRate}%
                          </div>
                          <div className="text-muted text-xs">{_ts('passing_score_ge_60_c45d12')}</div>
                        </td>

                        {/* Actions: View Students & Publish Results */}
                        <td style={{ textAlign: 'right' }}>
                          <div style={{ display: 'inline-flex', gap: '8px', alignItems: 'center' }}>
                            {/* VIEW BUTTON */}
                            <button
                              className="btn btn-secondary btn-sm"
                              style={{
                                padding: '5px 12px',
                                fontSize: '0.78rem',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '5px',
                                fontWeight: 600,
                              }}
                              onClick={() => {
                                setViewModalAssessmentId(group.assessment.id);
                                setModalSearch('');
                                setModalFilter('all');
                              }}
                              title={_ts('view_students_and_their_scores_s_4f64e2')}
                            >
                              <Eye size={13} />
                              {_ts('view_students_5109c3')}{group.totalCount})
                            </button>

                            {/* PUBLISH BUTTON */}
                            {group.awaitingCount > 0 ? (
                              <button
                                className="btn btn-primary btn-sm"
                                style={{
                                  padding: '5px 14px',
                                  fontSize: '0.78rem',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '6px',
                                  fontWeight: 700,
                                  boxShadow: '0 2px 6px rgba(99, 102, 241, 0.25)',
                                }}
                                disabled={!canPublish || isBatchReleasing}
                                onClick={() => setBatchConfirmAssessmentId(group.assessment.id)}
                                title={
                                  !canPublish
                                    ? _ts('only_the_creator_trainer_or_inst_f70c3b')
                                    : `Publish results for ${group.awaitingCount} students (excluding stopped scores)`
                                }
                              >
                                <Send size={13} />
                                {_ts('publish_results_5944c4')}
                              </button>
                            ) : isAllPublished ? (
                              <span
                                className="text-muted text-xs"
                                style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '0 6px' }}
                              >
                                <CheckCircle2 size={14} color="#10b981" /> {_ts('published_9b9d8a')}
                              </span>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* CANDIDATES TABLE VIEW (FLAT VIEW) */}
      {viewMode === 'students' && (
        <div className="card" style={{ margin: 0, padding: 0 }}>
          <div className="table-container">
            <table className="table" style={{ fontSize: '0.84rem' }}>
              <thead>
                <tr>
                  <th>{_ts('student_f5c0a1')}</th>
                  <th>{_ts('assessment_course_b77ce7')}</th>
                  <th>{_ts('submitted_date_0db01e')}</th>
                  <th>{_ts('verified_score_4a5d5f')}</th>
                  <th>{_ts('ai_evaluator_context_d83060')}</th>
                  <th>{_ts('release_status_ae9f93')}</th>
                  <th style={{ textAlign: 'right' }}>{_ts('action_004bf6')}</th>
                </tr>
              </thead>
              <tbody>
                {isLoadingReleaseQueue && filteredQueue.length === 0 ? (
                  <tr>
                    <td colSpan={7} style={{ textAlign: 'center', padding: '36px' }}>
                      <RefreshCw size={24} className="animate-spin text-primary" style={{ margin: '0 auto 8px' }} />
                      <div className="text-muted text-xs">{_ts('loading_release_records_from_pos_53c218')}</div>
                    </td>
                  </tr>
                ) : filteredQueue.length === 0 ? (
                  <tr>
                    <td colSpan={7} style={{ textAlign: 'center', padding: '48px 24px' }}>
                      <div
                        style={{
                          width: '48px',
                          height: '48px',
                          borderRadius: '50%',
                          background: 'rgba(16, 185, 129, 0.1)',
                          color: '#10b981',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          margin: '0 auto 12px',
                        }}
                      >
                        <CheckCircle2 size={24} />
                      </div>
                      <h4 style={{ fontSize: '1rem', marginBottom: '4px', fontWeight: 600 }}>{_ts('no_submissions_found_90fb50')}</h4>
                      <p className="text-secondary text-xs" style={{ maxWidth: '360px', margin: '0 auto', lineHeight: 1.5 }}>
                        {_ts('no_evaluation_records_match_your_d1ab06')}
                      </p>
                    </td>
                  </tr>
                ) : (
                  filteredQueue.map((item) => {
                    const isPublished = item.status === 'results_released' || item.evaluationStatus === 'published';
                    const isWithheld = item.evaluationStatus === 'withheld' || item.submissionReason === 'SCORE_WITHHELD';
                    const isReleasing = isReleasingId === item.id;
                    const isToggling = isTogglingHoldId === item.id;
                    const canRelease = canReleaseAssessment(item.assessment.createdBy);
                    const effectiveScore =
                      item.score !== null
                        ? Number(item.score)
                        : item.gradingTasks?.[0]?.score !== null && item.gradingTasks?.[0]?.score !== undefined
                        ? Number(item.gradingTasks[0].score)
                        : null;
                    const effectivePct =
                      item.percentage !== null
                        ? Number(item.percentage)
                        : effectiveScore !== null && item.totalMarks > 0
                        ? Math.round((effectiveScore / item.totalMarks) * 100)
                        : null;
                    const isPass = item.passed ?? (effectivePct !== null ? effectivePct >= 60 : false);

                    return (
                      <tr key={item.id}>
                        {/* Student Info */}
                        <td>
                          <div style={{ fontWeight: 600, color: 'var(--text-main)' }}>{item.learner.displayName}</div>
                          <div className="text-muted text-xs">{_ts('id_e0f0b0')} {item.learner.rollNo || `STU-${item.learner.id.slice(-4)}`}</div>
                          {item.learner.email && <div className="text-muted text-xs">{item.learner.email}</div>}
                        </td>

                        {/* Assessment Info */}
                        <td>
                          <div style={{ fontWeight: 600 }}>{item.assessment.title}</div>
                          <div className="text-muted text-xs">{item.assessment.course?.title || 'Enrolled Course'}</div>
                          {item.assessment.createdBy === user?.id && (
                            <span className="badge badge-info text-xs" style={{ fontSize: '0.68rem', padding: '1px 6px', marginTop: '2px' }}>
                              {_ts('created_by_you_b09428')}
                            </span>
                          )}
                        </td>

                        {/* Submitted Date */}
                        <td>
                          {item.submittedAt ? new Date(item.submittedAt).toLocaleDateString() : _ts('recent_dae52b')}
                          <div className="text-muted text-xs">
                            {item.submittedAt ? new Date(item.submittedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}
                          </div>
                        </td>

                        {/* Verified Score */}
                        <td>
                          {effectiveScore !== null ? (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                              <div style={{ fontWeight: 700, fontSize: '0.92rem', color: isPass ? '#10b981' : '#ef4444' }}>
                                {effectiveScore} / {item.totalMarks}{' '}
                                <span style={{ fontSize: '0.78rem', opacity: 0.85 }}>({effectivePct}%)</span>
                              </div>
                              <span
                                className={`badge ${isPass ? 'badge-passed' : 'badge-failed'} text-xs`}
                                style={{ width: 'fit-content', padding: '1px 7px', fontSize: '0.7rem' }}
                              >
                                {isPass ? _ts('pass_b9b57a') : _ts('retake_required_0840f7')}
                              </span>
                            </div>
                          ) : (
                            <span className="badge badge-warning text-xs">{_ts('pending_score_entry_81cd6c')}</span>
                          )}
                        </td>

                        {/* AI & Evaluator Context */}
                        <td>
                          <div style={{ fontSize: '0.78rem', color: 'var(--text-main)' }}>
                            {item.evaluatedBy ? (
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                <UserCheck size={12} color="#10b981" /> {item.evaluatedBy}
                              </span>
                            ) : (
                              <span className="text-muted">{_ts('awaiting_evaluator_sign_off_02990d')}</span>
                            )}
                          </div>
                          {item.aiSuggestion && (
                            <div className="text-muted text-xs" style={{ display: 'flex', alignItems: 'center', gap: '3px', marginTop: '3px' }}>
                              <Sparkles size={11} color="#6366f1" /> {_ts('ai_bbeb4d')} {item.aiSuggestion.score} ({Math.round(Number(item.aiSuggestion.confidence || 0.9) * 100)}%)
                            </div>
                          )}
                        </td>

                        {/* Release Status */}
                        <td>
                          {isPublished ? (
                            <div>
                              <span className="badge badge-completed text-xs" style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '3px 8px' }}>
                                <CheckCircle2 size={12} /> {_ts('published_to_student_f95987')}
                              </span>
                              {item.evaluatedAt && (
                                <div className="text-muted text-xs" style={{ marginTop: '3px' }}>
                                  {_ts('released_on_61ae1a')} {new Date(item.evaluatedAt).toLocaleDateString()}
                                </div>
                              )}
                            </div>
                          ) : isWithheld ? (
                            <span
                              className="badge badge-failed text-xs"
                              style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '3px 8px' }}
                            >
                              <StopCircle size={12} /> {_ts('score_stopped_b8fa63')}
                            </span>
                          ) : (
                            <span className="badge badge-warning text-xs" style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '3px 8px' }}>
                              <Clock size={12} /> {_ts('ready_to_release_99cbc9')}
                            </span>
                          )}
                        </td>

                        {/* Actions: Stop/Resume, Inspect, Release */}
                        <td style={{ textAlign: 'right' }}>
                          <div style={{ display: 'inline-flex', gap: '6px', alignItems: 'center' }}>
                            <button
                              className="btn btn-secondary btn-sm"
                              style={{ padding: '4px 8px', fontSize: '0.75rem' }}
                              onClick={() => onOpenSubmissionModal(item.id)}
                              title={_ts('inspect_detailed_answers_rubric__dcec3e')}
                            >
                              {_ts('inspect_35a9db')}
                            </button>

                            {/* STOP / RESUME BUTTON */}
                            {!isPublished && (
                              <button
                                className={`btn btn-sm ${isWithheld ? 'btn-outline-success' : 'btn-outline-danger'}`}
                                style={{
                                  padding: '4px 8px',
                                  fontSize: '0.75rem',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '4px',
                                  fontWeight: 600,
                                }}
                                disabled={isToggling}
                                onClick={() => handleToggleHold(item, !isWithheld)}
                                title={
                                  isWithheld
                                    ? _ts('resume_score_release_for_this_st_39ad04')
                                    : _ts('stop_withhold_this_student_score_742c98')
                                }
                              >
                                {isWithheld ? (
                                  <>
                                    <PlayCircle size={12} />
                                    {_ts('resume_f1cefe')}
                                  </>
                                ) : (
                                  <>
                                    <StopCircle size={12} />
                                    {_ts('stop_11a755')}
                                  </>
                                )}
                              </button>
                            )}

                            {!isPublished && !isWithheld ? (
                              <button
                                className="btn btn-primary btn-sm"
                                style={{
                                  padding: '4px 10px',
                                  fontSize: '0.75rem',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '4px',
                                  fontWeight: 700,
                                }}
                                disabled={isReleasing || !canRelease}
                                onClick={() => handleReleaseSingle(item)}
                                title={
                                  !canRelease
                                    ? _ts('only_the_creator_trainer_or_an_i_564df4')
                                    : _ts('release_score_and_send_real_time_5b1034')
                                }
                              >
                                <Send size={12} className={isReleasing ? 'animate-spin' : ''} />
                                {isReleasing ? 'Releasing...' : _ts('release_b8e7b4')}
                              </button>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* CANDIDATES INSPECTION & MODERATION MODAL (TRIGGERED BY "VIEW STUDENTS") */}
      {viewModalAssessmentId && activeModalGroup && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0, 0, 0, 0.75)',
            backdropFilter: 'blur(4px)',
            zIndex: 1100,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px',
          }}
        >
          <div
            className="card"
            style={{
              maxWidth: '920px',
              width: '100%',
              maxHeight: '85vh',
              display: 'flex',
              flexDirection: 'column',
              padding: 0,
              borderRadius: 'var(--radius-lg)',
              boxShadow: '0 25px 50px rgba(0,0,0,0.5)',
              overflow: 'hidden',
            }}
          >
            {/* Modal Header */}
            <div
              style={{
                padding: '20px 24px',
                borderBottom: '1px solid var(--border-color)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                background: 'var(--bg-card)',
              }}
            >
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800 }}>
                    {activeModalGroup.assessment.title}
                  </h3>
                  <span className="badge badge-info text-xs">
                    {activeModalGroup.totalCount} {activeModalGroup.totalCount === 1 ? _ts('student_f5c0a1') : _ts('students_aba064')}
                  </span>
                </div>
                <p className="text-secondary text-xs" style={{ margin: '4px 0 0 0' }}>
                  {_ts('course_a3ba97')} {activeModalGroup.assessment.course?.title || 'Enrolled Course'} {_ts('review_scores_and_stop_any_indiv_1f725e')}
                </p>
              </div>

              <button
                className="btn btn-ghost btn-sm"
                onClick={() => setViewModalAssessmentId(null)}
                style={{ padding: '6px', borderRadius: '50%' }}
              >
                <X size={18} />
              </button>
            </div>

            {/* Modal Toolbar: Search & Candidate Filter */}
            <div
              style={{
                padding: '12px 24px',
                background: 'var(--bg-subtle, rgba(255,255,255,0.03))',
                borderBottom: '1px solid var(--border-color)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '12px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flex: 1, minWidth: '220px' }}>
                <div style={{ position: 'relative', width: '100%', maxWidth: '280px' }}>
                  <Search
                    size={14}
                    style={{
                      position: 'absolute',
                      left: '10px',
                      top: '50%',
                      transform: 'translateY(-50%)',
                      color: 'var(--text-muted)',
                    }}
                  />
                  <input
                    type="text"
                    placeholder={_ts('search_candidate_name_or_id_b71ea9')}
                    className="form-control form-control-sm"
                    style={{ paddingLeft: '32px', fontSize: '0.8rem' }}
                    value={modalSearch}
                    onChange={(e) => setModalSearch(e.target.value)}
                  />
                </div>

                <div style={{ display: 'flex', gap: '6px' }}>
                  <button
                    onClick={() => setModalFilter('all')}
                    className={`btn btn-sm ${modalFilter === 'all' ? 'btn-secondary' : 'btn-ghost'}`}
                    style={{ fontSize: '0.74rem', padding: '3px 8px' }}
                  >
                    {_ts('all_c49d0d')}{activeModalGroup.totalCount})
                  </button>
                  <button
                    onClick={() => setModalFilter('ready')}
                    className={`btn btn-sm ${modalFilter === 'ready' ? 'btn-secondary' : 'btn-ghost'}`}
                    style={{ fontSize: '0.74rem', padding: '3px 8px', color: '#f59e0b' }}
                  >
                    {_ts('ready_c17158')}{activeModalGroup.awaitingCount})
                  </button>
                  <button
                    onClick={() => setModalFilter('stopped')}
                    className={`btn btn-sm ${modalFilter === 'stopped' ? 'btn-secondary' : 'btn-ghost'}`}
                    style={{ fontSize: '0.74rem', padding: '3px 8px', color: '#ef4444' }}
                  >
                    {_ts('stopped_a32460')}{activeModalGroup.withheldCount})
                  </button>
                  <button
                    onClick={() => setModalFilter('published')}
                    className={`btn btn-sm ${modalFilter === 'published' ? 'btn-secondary' : 'btn-ghost'}`}
                    style={{ fontSize: '0.74rem', padding: '3px 8px', color: '#10b981' }}
                  >
                    {_ts('published_0b37c5')}{activeModalGroup.publishedCount})
                  </button>
                </div>
              </div>

              {/* Status summary pill */}
              <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
                {_ts('avg_score_40b84f')} <strong style={{ color: '#6366f1' }}>{activeModalGroup.avgScore}%</strong> {_ts('pass_rate_98490f')}{' '}
                <strong style={{ color: activeModalGroup.passRate >= 60 ? '#10b981' : '#ef4444' }}>
                  {activeModalGroup.passRate}%
                </strong>
              </div>
            </div>

            {/* Modal Body / Candidates List */}
            <div style={{ overflowY: 'auto', flex: 1, padding: 0 }}>
              <table className="table" style={{ fontSize: '0.82rem', margin: 0 }}>
                <thead style={{ position: 'sticky', top: 0, zIndex: 1, background: 'var(--bg-card)' }}>
                  <tr>
                    <th>{_ts('candidate_25befe')}</th>
                    <th>{_ts('submitted_5c835c')}</th>
                    <th>{_ts('score_performance_3d8b0b')}</th>
                    <th>{_ts('release_state_b8063e')}</th>
                    <th style={{ textAlign: 'right' }}>{_ts('actions_06df33')}</th>
                  </tr>
                </thead>
                <tbody>
                  {modalCandidates.length === 0 ? (
                    <tr>
                      <td colSpan={5} style={{ textAlign: 'center', padding: '36px' }}>
                        <div className="text-muted text-xs">{_ts('no_candidates_match_your_search__623c52')}</div>
                      </td>
                    </tr>
                  ) : (
                    modalCandidates.map((c) => {
                      const isPublished = c.status === 'results_released' || c.evaluationStatus === 'published';
                      const isWithheld = c.evaluationStatus === 'withheld' || c.submissionReason === 'SCORE_WITHHELD';
                      const isToggling = isTogglingHoldId === c.id;
                      const scoreVal =
                        c.score !== null
                          ? Number(c.score)
                          : c.gradingTasks?.[0]?.score !== null && c.gradingTasks?.[0]?.score !== undefined
                          ? Number(c.gradingTasks[0].score)
                          : null;
                      const pctVal =
                        c.percentage !== null
                          ? Number(c.percentage)
                          : scoreVal !== null && c.totalMarks > 0
                          ? Math.round((scoreVal / c.totalMarks) * 100)
                          : null;
                      const isPass = c.passed ?? (pctVal !== null ? pctVal >= 60 : false);

                      return (
                        <tr
                          key={c.id}
                          style={{
                            background: isWithheld
                              ? 'rgba(239, 68, 68, 0.04)'
                              : isPublished
                              ? 'rgba(16, 185, 129, 0.02)'
                              : 'transparent',
                          }}
                        >
                          {/* Student */}
                          <td>
                            <div style={{ fontWeight: 600, color: 'var(--text-main)' }}>{c.learner.displayName}</div>
                            <div className="text-muted text-xs">
                              {c.learner.rollNo || `STU-${c.learner.id.slice(-4)}`} • {c.learner.email}
                            </div>
                          </td>

                          {/* Submitted */}
                          <td>
                            <div style={{ fontSize: '0.78rem' }}>
                              {c.submittedAt ? new Date(c.submittedAt).toLocaleDateString() : _ts('recent_dae52b')}
                            </div>
                            <div className="text-muted text-xs">
                              {c.submittedAt
                                ? new Date(c.submittedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                                : ''}
                            </div>
                          </td>

                          {/* Score & Performance */}
                          <td>
                            {scoreVal !== null ? (
                              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <div style={{ fontWeight: 700, fontSize: '0.9rem', color: isPass ? '#10b981' : '#ef4444' }}>
                                  {scoreVal} / {c.totalMarks} ({pctVal}%)
                                </div>
                                <span
                                  className={`badge ${isPass ? 'badge-passed' : 'badge-failed'} text-xs`}
                                  style={{ padding: '1px 6px', fontSize: '0.68rem' }}
                                >
                                  {isPass ? _ts('pass_b9b57a') : _ts('retake_84cf27')}
                                </span>
                              </div>
                            ) : (
                              <span className="badge badge-warning text-xs">{_ts('pending_score_db3816')}</span>
                            )}
                          </td>

                          {/* Release State */}
                          <td>
                            {isPublished ? (
                              <span
                                className="badge badge-completed text-xs"
                                style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '2px 8px' }}
                              >
                                <CheckCircle2 size={11} /> {_ts('published_9b9d8a')}
                              </span>
                            ) : isWithheld ? (
                              <span
                                className="badge badge-failed text-xs"
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '4px',
                                  padding: '2px 8px',
                                  background: 'rgba(239, 68, 68, 0.15)',
                                  color: '#ef4444',
                                  border: '1px solid rgba(239, 68, 68, 0.3)',
                                  fontWeight: 700,
                                }}
                              >
                                <StopCircle size={11} /> {_ts('score_stopped_b8fa63')}
                              </span>
                            ) : (
                              <span
                                className="badge badge-warning text-xs"
                                style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '2px 8px' }}
                              >
                                <Clock size={11} /> {_ts('ready_to_publish_aa1ffe')}
                              </span>
                            )}
                          </td>

                          {/* Actions: Stop/Resume & Inspect */}
                          <td style={{ textAlign: 'right' }}>
                            <div style={{ display: 'inline-flex', gap: '6px', alignItems: 'center' }}>
                              <button
                                className="btn btn-secondary btn-sm"
                                style={{ padding: '3px 8px', fontSize: '0.72rem' }}
                                onClick={() => onOpenSubmissionModal(c.id)}
                                title={_ts('inspect_submission_details_a90e91')}
                              >
                                {_ts('inspect_35a9db')}
                              </button>

                              {!isPublished && (
                                <button
                                  className={`btn btn-sm ${
                                    isWithheld ? 'btn-outline-success' : 'btn-outline-danger'
                                  }`}
                                  style={{
                                    padding: '3px 10px',
                                    fontSize: '0.72rem',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '4px',
                                    fontWeight: 700,
                                  }}
                                  disabled={isToggling}
                                  onClick={() => handleToggleHold(c, !isWithheld)}
                                  title={
                                    isWithheld
                                      ? _ts('allow_score_to_be_released_when__9d8057')
                                      : _ts('stop_score_from_being_released_t_efb394')
                                  }
                                >
                                  {isWithheld ? (
                                    <>
                                      <PlayCircle size={12} />
                                      {_ts('resume_f1cefe')}
                                    </>
                                  ) : (
                                    <>
                                      <StopCircle size={12} />
                                      {_ts('stop_11a755')}
                                    </>
                                  )}
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Modal Footer */}
            <div
              style={{
                padding: '16px 24px',
                borderTop: '1px solid var(--border-color)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                background: 'var(--bg-card)',
              }}
            >
              <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                <strong style={{ color: '#f59e0b' }}>{activeModalGroup.awaitingCount} {_ts('ready_b2fdab')}</strong> {_ts('to_publish_72bd60')}
                {activeModalGroup.withheldCount > 0 && (
                  <span>
                    {' '}
                    • <strong style={{ color: '#ef4444' }}>{activeModalGroup.withheldCount} {_ts('stopped_f0a0bf')}</strong> {_ts('will_not_be_published_86a77e')}
                  </span>
                )}
                {activeModalGroup.publishedCount > 0 && (
                  <span>
                    {' '}
                    • <strong style={{ color: '#10b981' }}>{activeModalGroup.publishedCount} {_ts('already_published_ba8009')}</strong>
                  </span>
                )}
              </div>

              <div style={{ display: 'flex', gap: '10px' }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setViewModalAssessmentId(null)}
                >
                  {_ts('close_d3d2e6')}
                </button>

                {activeModalGroup.awaitingCount > 0 && (
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px',
                      fontWeight: 700,
                      boxShadow: '0 2px 8px rgba(99, 102, 241, 0.3)',
                    }}
                    disabled={isBatchReleasing}
                    onClick={() => {
                      setViewModalAssessmentId(null);
                      setBatchConfirmAssessmentId(activeModalGroup.assessment.id);
                    }}
                  >
                    <Send size={13} />
                    {_ts('publish_now_9ed535')}{activeModalGroup.awaitingCount} {_ts('students_ba4567')}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* CONFIRMATION MODAL FOR BATCH PUBLISHING */}
      {batchConfirmAssessmentId && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0, 0, 0, 0.75)',
            backdropFilter: 'blur(3px)',
            zIndex: 1200,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px',
          }}
        >
          <div
            className="card"
            style={{
              maxWidth: '480px',
              width: '100%',
              padding: '24px',
              borderRadius: 'var(--radius-lg)',
              boxShadow: '0 20px 40px rgba(0,0,0,0.4)',
            }}
          >
            {(() => {
              const targetGroup = groupedAssessments.find((g) => g.assessment.id === batchConfirmAssessmentId);
              const awaitingCount = targetGroup ? targetGroup.awaitingCount : 0;
              const stoppedCount = targetGroup ? targetGroup.withheldCount : 0;

              return (
                <>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '14px' }}>
                    <div
                      style={{
                        width: '42px',
                        height: '42px',
                        borderRadius: '50%',
                        background: 'rgba(99, 102, 241, 0.12)',
                        color: 'var(--primary)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Send size={20} />
                    </div>
                    <div>
                      <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800 }}>{_ts('publish_assessment_results_475c02')}</h3>
                      <p className="text-secondary text-xs" style={{ margin: 0 }}>
                        {_ts('official_academic_grade_publicat_375d7f')}
                      </p>
                    </div>
                  </div>

                  <p style={{ fontSize: '0.86rem', color: 'var(--text-main)', lineHeight: 1.5, marginBottom: '16px' }}>
                    {_ts('you_are_publishing_official_veri_bd9412')}{' '}
                    <strong>{targetGroup?.assessment.title || 'this assessment'}</strong> {_ts('to_01b6e2')}{' '}
                    <strong>{awaitingCount} {_ts('students_75d37c')}</strong>.
                  </p>

                  {stoppedCount > 0 && (
                    <div
                      style={{
                        background: 'rgba(239, 68, 68, 0.08)',
                        border: '1px solid rgba(239, 68, 68, 0.25)',
                        padding: '10px 14px',
                        borderRadius: 'var(--radius-md)',
                        marginBottom: '16px',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                        fontSize: '0.8rem',
                        color: '#ef4444',
                      }}
                    >
                      <StopCircle size={16} />
                      <span>
                        <strong>{stoppedCount} {_ts('student_score_s_are_stopped_with_35a1ca')}</strong> {_ts('and_will_not_be_released_3387aa')}
                      </span>
                    </div>
                  )}

                  <p className="text-secondary text-xs" style={{ marginBottom: '20px', lineHeight: 1.5 }}>
                    {_ts('students_will_immediately_receiv_b00581')}
                  </p>

                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => setBatchConfirmAssessmentId(null)}
                      disabled={isBatchReleasing}
                    >
                      {_ts('cancel_ea4788')}
                    </button>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => handleBatchRelease(batchConfirmAssessmentId)}
                      disabled={isBatchReleasing || awaitingCount === 0}
                      style={{ fontWeight: 700 }}
                    >
                      {isBatchReleasing ? _ts('publishing_notifying_2fe736') : `Confirm & Publish (${awaitingCount} Students)`}
                    </button>
                  </div>
                </>
              );
            })()}
          </div>
        </div>
      )}
    </div>
  );
};
export default ReleaseResultsDashboard;
