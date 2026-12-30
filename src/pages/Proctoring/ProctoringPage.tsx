import React, { useState, useMemo } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { useAuthStore } from '../../lib/store';

import { ProctoringIncident, ProctoringEvent } from '../../types';
import {
  useProctoringStore,
  ProctoringSession,
  ProctoringPolicyLevel,
} from '../../lib/proctoringStore';
import { JitsiProctorDashboard } from './components/JitsiProctorDashboard';
import {
  Shield, Eye, AlertTriangle, CheckCircle2, Clock, X,
  Filter, UserCheck, ShieldAlert, FileText, Camera, Video, Monitor, Lock,
  Search, Check, Pause, Play, AlertCircle, RefreshCw
} from 'lucide-react';
import { proctoringSuites, PROCTORING_MODEL_SUITES, ProctoringSuiteType } from '../../lib/proctoringSuites';
import { apiClient, buildFullUrl } from '../../lib/apiClient';
import { useTranslation } from 'react-i18next';

const resolveProctoringMediaUrl = (rawUrl?: string | null): string => {
  if (!rawUrl) return '';
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  if (/amazonaws\.com/i.test(trimmed)) {
    const match = trimmed.match(/amazonaws\.com\/(?:[^/]+\/)?((?:exam-verification|proctoring)\/[^?#]+)/i);
    if (match?.[1]) {
      return buildFullUrl(`/api/v1/storage/s3/${match[1]}`);
    }
  }
  return buildFullUrl(trimmed);
};

export const ProctoringPage: React.FC = () => {
  const { t: _ts } = useTranslation('screens');
  const { user } = useAuthStore();
  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get('tab') as 'live_monitor' | 'queue' | 'policy' | 'appeals' | null;
  const assessmentIdParam = searchParams.get('assessmentId');

  const {
    sessions,
    participants,
    policies,
    submitInstructorDecision,
    updatePolicy,
    dashboardStats,
    isLoadingStats,
    isLoadingQueue,
    queueTotal,
    appeals,
    isLoadingAppeals,
    isSavingDecision,
    fetchStatistics,
    fetchQueueSessions,
    fetchPolicies,
    fetchAppeals,
    reviewAppeal,
  } = useProctoringStore();

  const [activeTab, setActiveTab] = useState<'live_monitor' | 'queue' | 'policy' | 'appeals'>(
    tabParam && ['live_monitor', 'queue', 'policy', 'appeals'].includes(tabParam) ? tabParam : 'queue'
  );
  const [selectedSession, setSelectedSession] = useState<ProctoringSession | null>(null);
  const [selectedOutcome, setSelectedOutcome] = useState<
    | 'no_violation'
    | 'warning_issued'
    | 'further_review'
    | 'violation_confirmed'
    | 'technical_incident_accepted'
  >('no_violation');
  const [instructorNotes, setInstructorNotes] = useState<string>('');
  const [formError, setFormError] = useState<string | null>(null);
  const [activeVideoTime, setActiveVideoTime] = useState<number>(0);
  const [isVideoPlaying, setIsVideoPlaying] = useState<boolean>(false);
  const [activeVideoSource, setActiveVideoSource] = useState<string | null>(null);
  const [activeVideoTitle, setActiveVideoTitle] = useState<string>('Exam Video Telemetry');
  const [videoLoadError, setVideoLoadError] = useState<boolean>(false);
  const [sessionRecordings, setSessionRecordings] = useState<any[]>([]);
  const videoPlayerRef = React.useRef<HTMLVideoElement | null>(null);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [severityFilter, setSeverityFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [assessmentFilter, setAssessmentFilter] = useState<string>(
    assessmentIdParam || 'all'
  );
  const [categoryFilter, setCategoryFilter] = useState<string>('all');

  // AI Proctoring Model Suites (Recommended vs Alternative)
  const [selectedSuite, setSelectedSuite] = useState<ProctoringSuiteType>(proctoringSuites.getActiveSuite());
  const [suiteTestStatus, setSuiteTestStatus] = useState<string | null>(null);
  const [isTestingSuite, setIsTestingSuite] = useState<boolean>(false);

  const handleTestEndpoint = async (suite: ProctoringSuiteType) => {
    setIsTestingSuite(true);
    setSuiteTestStatus(`Testing /api/v1/proctoring/analyze/${suite}...`);
    try {
      const res = suite === 'recommended' 
        ? await proctoringSuites.analyzeRecommended({ sessionId: 'health-check', timestamp: Date.now() })
        : await proctoringSuites.analyzeAlternative({ sessionId: 'health-check', timestamp: Date.now() });
      setSuiteTestStatus(`Success! Engine: ${res.runtime} (${res.pipeline}). Telemetry: ${res.telemetry?.faceCount ?? 0} faces, Violations: ${res.violations?.length ?? 0}`);
    } catch (err: any) {
      setSuiteTestStatus(`Endpoint test error: ${err.message || 'Failed'}`);
    } finally {
      setIsTestingSuite(false);
    }
  };

  React.useEffect(() => {
    if (tabParam && ['live_monitor', 'queue', 'policy', 'appeals'].includes(tabParam)) {
      setActiveTab(tabParam);
    }
  }, [tabParam]);

  React.useEffect(() => {
    if (assessmentIdParam) {
      setAssessmentFilter(assessmentIdParam);
    }
  }, [assessmentIdParam]);

  React.useEffect(() => {
    fetchStatistics(assessmentFilter !== 'all' ? assessmentFilter : undefined);
    fetchPolicies();
    fetchAppeals(assessmentFilter !== 'all' ? assessmentFilter : undefined);
  }, [assessmentFilter]);

  React.useEffect(() => {
    const timer = setTimeout(() => {
      fetchQueueSessions({
        search: searchQuery.trim() || undefined,
        assessmentId: assessmentFilter !== 'all' ? assessmentFilter : undefined,
        severity: severityFilter !== 'all' ? severityFilter : undefined,
        status: statusFilter !== 'all' ? statusFilter : undefined,
        category: categoryFilter !== 'all' ? categoryFilter : undefined,
      });
    }, 150);
    return () => clearTimeout(timer);
  }, [activeTab, searchQuery, assessmentFilter, severityFilter, statusFilter, categoryFilter]);

  const isLearner =
    user?.activeRole === 'student' ||
    user?.activeRole === 'learner' ||
    user?.roles?.some((r) => r.name === 'student' || r.name === 'learner');

  // Security Check: Students are not permitted to access proctor dashboard or other students' monitoring details
  if (isLearner) {
    return (
      <div style={{ maxWidth: '640px', margin: '60px auto', textAlign: 'center' }}>
        <div className="card" style={{ padding: '36px' }}>
          <div style={{
            width: '64px',
            height: '64px',
            borderRadius: '50%',
            background: 'var(--danger-bg)',
            color: 'var(--danger)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            margin: '0 auto 16px'
          }}>
            <Lock size={32} />
          </div>
          <h2 style={{ fontSize: '1.4rem', marginBottom: '8px' }}>{_ts('authorized_personnel_only_fdbf63')}</h2>
          <p className="text-secondary text-sm" style={{ marginBottom: '24px', lineHeight: 1.6 }}>
            {_ts('the_proctoring_center_and_live_g_a7f0b8')}
          </p>
          <div style={{ display: 'flex', justifyContent: 'center', gap: '12px' }}>
            <Link to="/my-assessments" className="btn btn-primary">
              {_ts('return_to_my_assessments_8c3f51')}
            </Link>
            <Link to="/dashboard" className="btn btn-secondary">
              {_ts('go_to_dashboard_d19e8a')}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // Unique assessments for dropdown
  const uniqueAssessments = useMemo(() => {
    const map = new Map<string, string>();
    sessions.forEach((s) => map.set(s.assessmentId, s.assessmentTitle));
    participants.forEach((p) => {
      if (p.assessmentId && !map.has(p.assessmentId)) {
        map.set(p.assessmentId, `Assessment (${p.assessmentId.slice(0, 8)}...)`);
      }
    });
    if (assessmentIdParam && !map.has(assessmentIdParam)) {
      map.set(assessmentIdParam, `Assessment (${assessmentIdParam.slice(0, 8)}...)`);
    }
    return Array.from(map.entries());
  }, [sessions, participants, assessmentIdParam]);

  // Filtered Sessions
  const filteredSessions = useMemo(() => {
    return sessions.filter((s) => {
      // Search
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesLearner = (s.learnerName || '').toLowerCase().includes(q);
        const matchesTitle = (s.assessmentTitle || '').toLowerCase().includes(q);
        const matchesId = (s.id || '').toLowerCase().includes(q);
        if (!matchesLearner && !matchesTitle && !matchesId) return false;
      }

      // Assessment
      if (assessmentFilter !== 'all' && s.assessmentId !== assessmentFilter) {
        return false;
      }

      // Severity
      if (severityFilter !== 'all') {
        const hasSeverity = s.events.some((e) => e.severity === severityFilter);
        if (!hasSeverity) return false;
      }

      // Category
      if (categoryFilter !== 'all') {
        const catLower = categoryFilter.toLowerCase();
        const hasCategory = s.events.some((e) => (e.category || '').toLowerCase().includes(catLower));
        if (!hasCategory) return false;
      }

      // Review Status
      if (statusFilter !== 'all') {
        if (statusFilter === 'pending') {
          if (s.status === 'reviewed' || s.reviewDecision?.outcome) return false;
        } else if (statusFilter === 'reviewed') {
          if (s.status !== 'reviewed' && !s.reviewDecision?.outcome) return false;
        } else if (statusFilter === 'appealed') {
          if (!s.studentAppeal) return false;
        }
      }

      return true;
    });
  }, [sessions, searchQuery, assessmentFilter, severityFilter, categoryFilter, statusFilter]);

  // Statistics from real PostgreSQL DB aggregation with reactive fallback
  const targetSessions = assessmentFilter !== 'all'
    ? sessions.filter((s) => s.assessmentId === assessmentFilter)
    : sessions;
  const assessmentParticipants = assessmentFilter !== 'all'
    ? participants.filter((p) => p.assessmentId === assessmentFilter)
    : participants;

  const localTotalSessions = Math.max(targetSessions.length, assessmentParticipants.length);
  const localSessionsWithEvents = targetSessions.filter((s) => s.events.some((e) => e.category !== 'timing_event')).length;
  const localPendingReviews = targetSessions.filter((s) => s.status !== 'reviewed' && s.events.some((e) => e.category !== 'timing_event')).length;
  const localClearedSessions = targetSessions.filter((s) => s.reviewDecision?.outcome === 'no_violation').length;
  const localAcceptedTechnical = targetSessions.filter((s) => s.reviewDecision?.outcome === 'technical_incident_accepted').length;
  const localPendingAppeals = targetSessions.filter((s) => s.studentAppeal && s.studentAppeal.status === 'pending').length;

  const totalSessions = (dashboardStats && dashboardStats.totalSessions > 0) ? dashboardStats.totalSessions : localTotalSessions;
  const sessionsWithEvents = (dashboardStats && dashboardStats.sessionsWithSignals > 0) ? dashboardStats.sessionsWithSignals : localSessionsWithEvents;
  const pendingReviews = (dashboardStats && dashboardStats.pendingReviews > 0) ? dashboardStats.pendingReviews : localPendingReviews;
  const clearedSessions = (dashboardStats && dashboardStats.clearedSessions > 0) ? dashboardStats.clearedSessions : localClearedSessions;
  const acceptedTechnical = (dashboardStats && dashboardStats.acceptedTechnical > 0) ? dashboardStats.acceptedTechnical : localAcceptedTechnical;
  const pendingAppeals = (dashboardStats && dashboardStats.pendingAppeals > 0) ? dashboardStats.pendingAppeals : (appeals.length > 0 ? appeals.filter((a: any) => a.appealStatus === 'pending').length : localPendingAppeals);

  const handleOpenInspection = (session: ProctoringSession) => {
    setSelectedSession(session);
    setSelectedOutcome(session.reviewDecision?.outcome || 'no_violation');
    setInstructorNotes(session.reviewDecision?.explanation || '');
    setFormError(null);
    setActiveVideoTime(0);
    setIsVideoPlaying(false);
    setVideoLoadError(false);
    setSessionRecordings([]);

    // Identify first available warning video (15s pre-warning incident proof) or recording
    const warningVideoEvent = session.events.find(
      (e) =>
        e.evidenceSnapshot &&
        (e.evidenceSnapshot.includes('.webm') ||
          e.evidenceSnapshot.includes('.mp4') ||
          e.evidenceSnapshot.includes('warning') ||
          e.category === 'warning_strike_video')
    );
    const initialUrl = warningVideoEvent?.evidenceSnapshot || session.recordingUrl || null;
    setActiveVideoSource(initialUrl ? resolveProctoringMediaUrl(initialUrl) : null);
    setActiveVideoTitle(warningVideoEvent ? `15s Pre-Warning Proof: ${warningVideoEvent.title}` : 'Exam Telemetry Stream');

    // Hydrate recordings from proctoring_recordings table for reliable playback
    apiClient
      .get<{ recordings: any[] }>(`/proctoring/recordings?sessionId=${encodeURIComponent(session.id)}&limit=50`)
      .then(async (res) => {
        let recs = res?.data?.recordings || [];
        if (recs.length === 0 && session.learnerId) {
          const fallbackParams = new URLSearchParams({ studentId: session.learnerId, limit: '50' });
          if (session.assessmentId) fallbackParams.set('assessmentId', session.assessmentId);
          const fallbackRes = await apiClient.get<{ recordings: any[] }>(`/proctoring/recordings?${fallbackParams.toString()}`).catch(() => null);
          recs = fallbackRes?.data?.recordings || [];
        }
        if (recs.length > 0) {
          setSessionRecordings(recs);
          const preferred = recs.find((r: any) => r.recordingType === 'strike_video') || recs[0];
          const preferredUrl = preferred?.videoUrl ? resolveProctoringMediaUrl(preferred.videoUrl) : '';
          const shouldSwitchToRecorded =
            !initialUrl ||
            (preferredUrl && initialUrl.startsWith('/storage/proctoring/') && preferredUrl.includes('/api/v1/storage/s3/'));
          if (preferredUrl && shouldSwitchToRecorded) {
            setActiveVideoSource(preferredUrl);
            setActiveVideoTitle(
              preferred.recordingType === 'strike_video'
                ? `15s Pre-Warning Proof: Strike ${preferred.strikeNumber || 1}`
                : 'Full Session Screen Recording'
            );
            setVideoLoadError(false);
          }
        }
      })
      .catch(() => {});
  };

  const handleSaveDecision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSession) return;

    // Require explanation for adverse decisions
    if (
      (selectedOutcome === 'warning_issued' || selectedOutcome === 'violation_confirmed') &&
      !instructorNotes.trim()
    ) {
      setFormError('An explanation is mandatory when confirming policy violations or issuing formal warnings.');
      return;
    }

    await submitInstructorDecision(selectedSession.id, {
      reviewerId: user?.id || 'u-004',
      reviewerName: user?.displayName || (user ? `${user.firstName} ${user.lastName}`.trim() : 'Dr. James Wilson (Instructor)'),
      outcome: selectedOutcome,
      explanation: instructorNotes.trim() || 'Reviewed in accordance with institutional proctoring guidelines.',
    });

    setSelectedSession(null);
    fetchStatistics(assessmentFilter !== 'all' ? assessmentFilter : undefined);
    fetchQueueSessions({
      search: searchQuery.trim() || undefined,
      assessmentId: assessmentFilter !== 'all' ? assessmentFilter : undefined,
      severity: severityFilter !== 'all' ? severityFilter : undefined,
      status: statusFilter !== 'all' ? statusFilter : undefined,
      category: categoryFilter !== 'all' ? categoryFilter : undefined,
    });
  };

  const getOutcomeBadge = (outcome?: string) => {
    switch (outcome) {
      case 'no_violation':
        return <span className="badge badge-active">{_ts('no_violation_established_cc9e17')}</span>;
      case 'warning_issued':
        return <span className="badge badge-warning">{_ts('advisory_warning_issued_e3a227')}</span>;
      case 'further_review':
        return <span className="badge badge-primary">{_ts('escalated_for_board_review_f79db3')}</span>;
      case 'violation_confirmed':
        return <span className="badge badge-failed">{_ts('exam_policy_violation_e8f6d2')}</span>;
      case 'technical_incident_accepted':
        return <span className="badge badge-active">{_ts('technical_incident_accepted_69d1bc')}</span>;
      default:
        return <span className="badge badge-warning">{_ts('awaiting_review_26fb3a')}</span>;
    }
  };

  const handleTabChange = (tab: 'live_monitor' | 'queue' | 'policy' | 'appeals') => {
    setActiveTab(tab);
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('tab', tab);
      return next;
    });
  };

  const getCategoryMeta = (category: string) => {
    const cat = category.toLowerCase();
    if (cat.includes('phone') || cat.includes('mobile')) {
      return { icon: '📱', label: _ts('phone_bcc254'), priority: 1, severity: 'critical' as const };
    }
    if (cat.includes('mismatch')) {
      return { icon: '👤', label: _ts('mismatch_5b0a86'), priority: 2, severity: 'critical' as const };
    }
    if (cat.includes('multiple_face') || cat.includes('multi_face')) {
      return { icon: '👥', label: 'Multi-Face', priority: 3, severity: 'critical' as const };
    }
    if (cat.includes('not_detected') || cat.includes('absent') || cat.includes('absence')) {
      return { icon: '👁️', label: _ts('absence_62151e'), priority: 4, severity: 'warning' as const };
    }
    if (cat.includes('warning') || cat.includes('strike')) {
      return { icon: '🚨', label: _ts('warning_0eaadb'), priority: 5, severity: 'warning' as const };
    }
    if (cat.includes('tab') || cat.includes('screen') || cat.includes('fullscreen')) {
      return { icon: '🔄', label: _ts('tab_switch_4030cb'), priority: 6, severity: 'warning' as const };
    }
    if (cat.includes('audio') || cat.includes('speech') || cat.includes('mic')) {
      return { icon: '🎙️', label: _ts('audio_b22f04'), priority: 7, severity: 'warning' as const };
    }
    return {
      icon: '⚠️',
      label: category.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
      priority: 10,
      severity: 'informational' as const,
    };
  };

  const renderCompactSignalEvents = (events: ProctoringEvent[], onInspect?: () => void) => {
    const nonTiming = events.filter((e) => e.category !== 'timing_event');
    if (nonTiming.length === 0) {
      return (
        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '5px',
            padding: '3px 9px',
            borderRadius: '12px',
            fontSize: '0.73rem',
            fontWeight: 600,
            background: 'rgba(34, 197, 94, 0.1)',
            color: '#22c55e',
            border: '1px solid rgba(34, 197, 94, 0.25)',
            whiteSpace: 'nowrap',
          }}
        >
          <CheckCircle2 size={12} /> {_ts('clean_0_signals_8f86bc')}
        </span>
      );
    }

    // Group events by category
    const groups = new Map<string, { count: number; meta: ReturnType<typeof getCategoryMeta>; descriptions: string[]; maxSeverity: string }>();

    nonTiming.forEach((evt) => {
      const meta = getCategoryMeta(evt.category);
      const existing = groups.get(meta.label);
      const currentSeverity = evt.severity || meta.severity;
      if (existing) {
        existing.count += 1;
        existing.descriptions.push(evt.description || evt.title);
        if (currentSeverity === 'critical' || (currentSeverity === 'warning' && existing.maxSeverity !== 'critical')) {
          existing.maxSeverity = currentSeverity;
        }
      } else {
        groups.set(meta.label, {
          count: 1,
          meta,
          descriptions: [evt.description || evt.title],
          maxSeverity: currentSeverity,
        });
      }
    });

    const sorted = Array.from(groups.values()).sort((a, b) => a.meta.priority - b.meta.priority);
    const displayLimit = 2;
    const visible = sorted.slice(0, displayLimit);
    const remainingCount = sorted.slice(displayLimit).reduce((sum, g) => sum + g.count, 0);

    return (
      <div
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '5px',
          flexWrap: 'wrap',
          maxWidth: '240px',
        }}
      >
        {visible.map((group, idx) => {
          const isCritical = group.maxSeverity === 'critical';
          const isWarning = group.maxSeverity === 'warning';

          return (
            <span
              key={idx}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                padding: '2px 8px',
                borderRadius: '12px',
                fontSize: '0.71rem',
                fontWeight: 600,
                whiteSpace: 'nowrap',
                background: isCritical
                  ? 'rgba(239, 68, 68, 0.12)'
                  : isWarning
                    ? 'rgba(245, 158, 11, 0.12)'
                    : 'rgba(99, 102, 241, 0.12)',
                color: isCritical
                  ? '#ef4444'
                  : isWarning
                    ? '#f59e0b'
                    : '#818cf8',
                border: `1px solid ${
                  isCritical
                    ? 'rgba(239, 68, 68, 0.3)'
                    : isWarning
                      ? 'rgba(245, 158, 11, 0.3)'
                      : 'rgba(99, 102, 241, 0.25)'
                }`,
              }}
            >
              <span>{group.meta.icon}</span>
              <span>{group.meta.label}</span>
              {group.count > 1 && (
                <span
                  style={{
                    background: isCritical
                      ? 'rgba(239, 68, 68, 0.25)'
                      : isWarning
                        ? 'rgba(245, 158, 11, 0.25)'
                        : 'rgba(99, 102, 241, 0.25)',
                    padding: '1px 5px',
                    borderRadius: '10px',
                    fontSize: '0.65rem',
                    fontWeight: 700,
                  }}
                >
                  {group.count}
                </span>
              )}
            </span>
          );
        })}

        {remainingCount > 0 && (
          <button
            type="button"
            onClick={onInspect}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              padding: '2px 6px',
              borderRadius: '12px',
              fontSize: '0.69rem',
              fontWeight: 700,
              background: 'var(--bg-input)',
              color: 'var(--text-muted)',
              border: '1px solid var(--border-subtle)',
              cursor: onInspect ? 'pointer' : 'default',
              whiteSpace: 'nowrap',
            }}
            title={`Click to inspect all ${nonTiming.length} signals`}
          >
            +{remainingCount} more
          </button>
        )}
      </div>
    );
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '16px' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '4px' }}>
            <h1 style={{ fontSize: '1.75rem', margin: 0, fontWeight: 800 }}>
              {_ts('proctoring_center_incident_revie_7cdd82')}
            </h1>
            <span className="badge badge-primary" style={{ textTransform: 'uppercase', fontSize: '0.72rem' }}>
              {_ts('veniguard_enterprise_594093')}
            </span>
          </div>
          <p className="text-secondary text-sm">
            {_ts('explainable_telemetry_verificati_82a870')}
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="tabs-nav" style={{ marginBottom: '24px' }}>
        <button
          className={`tab-btn ${activeTab === 'queue' ? 'active' : ''}`}
          onClick={() => handleTabChange('queue')}
        >
          <ShieldAlert size={16} />
          {_ts('flagged_incident_review_queue_39df41')}{pendingReviews})
        </button>
        <button
          className={`tab-btn ${activeTab === 'policy' ? 'active' : ''}`}
          onClick={() => handleTabChange('policy')}
        >
          <Shield size={16} />
          {_ts('proctoring_privacy_policies_9d41a0')}
        </button>
        <button
          className={`tab-btn ${activeTab === 'appeals' ? 'active' : ''}`}
          onClick={() => handleTabChange('appeals')}
        >
          <UserCheck size={16} />
          {_ts('learner_explanations_appeals_8d5ab1')}{pendingAppeals})
        </button>
      </div>

      {/* Live Proctoring & Google Meet Monitor (Launched via "Monitor Live" button in Assessments) */}
      {activeTab === 'live_monitor' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              background: 'var(--bg-surface)',
              padding: '12px 18px',
              borderRadius: 'var(--radius-lg)',
              border: '1px solid var(--border-subtle)',
              flexWrap: 'wrap',
              gap: '12px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <div
                style={{
                  width: '32px',
                  height: '32px',
                  borderRadius: '8px',
                  background: 'rgba(99, 102, 241, 0.15)',
                  color: '#6366f1',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Video size={17} />
              </div>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <h4 style={{ margin: 0, fontSize: '0.94rem', fontWeight: 800 }}>
                    {_ts('live_examination_proctoring_room_6e090f')}
                  </h4>
                  <span
                    style={{
                      background: 'rgba(34, 197, 94, 0.15)',
                      color: '#22c55e',
                      border: '1px solid rgba(34, 197, 94, 0.3)',
                      fontSize: '0.65rem',
                      fontWeight: 800,
                      padding: '2px 8px',
                      borderRadius: '12px',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                    }}
                  >
                    <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#22c55e' }} />
                    {_ts('live_streaming_ab9b47')}
                  </span>
                </div>
                <p style={{ margin: 0, fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                  {_ts('dedicated_multi_candidate_live_p_fcfff8')}
                </p>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => handleTabChange('queue')}
                style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
              >
                <ShieldAlert size={14} /> {_ts('incident_review_queue_d50fd8')}
              </button>
              <Link to="/assessments" className="btn btn-primary btn-sm" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                {_ts('back_to_assessments_da2a44')}
              </Link>
            </div>
          </div>

          <JitsiProctorDashboard
            initialAssessmentId={assessmentIdParam || (assessmentFilter !== 'all' ? assessmentFilter : undefined)}
          />
        </div>
      )}

      {/* Tab 1: Queue */}
      {
        activeTab === 'queue' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            {/* Multi-Dimensional Filter Bar */}
            <div
              className="card"
              style={{
                padding: '16px 20px',
                display: 'flex',
                flexDirection: 'column',
                gap: '14px',
              }}
            >
              <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center' }}>
                {/* Search Box */}
                <div style={{ position: 'relative', flex: '1 1 240px' }}>
                  <Search
                    size={16}
                    style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }}
                  />
                  <input
                    type="text"
                    placeholder={_ts('search_by_student_name_assessmen_f21283')}
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '8px 12px 8px 36px',
                      borderRadius: 'var(--radius-md)',
                      background: 'var(--bg-input)',
                      border: '1px solid var(--border-subtle)',
                      color: 'var(--text-main)',
                      fontSize: '0.85rem',
                    }}
                  />
                </div>

                {/* Assessment Filter */}
                <select
                  value={assessmentFilter}
                  onChange={(e) => setAssessmentFilter(e.target.value)}
                  style={{
                    padding: '8px 12px',
                    borderRadius: 'var(--radius-md)',
                    background: 'var(--bg-input)',
                    border: '1px solid var(--border-subtle)',
                    color: 'var(--text-main)',
                    fontSize: '0.85rem',
                  }}
                >
                  <option value="all">{_ts('all_assessments_add5de')}</option>
                  {uniqueAssessments.map(([aid, title]) => (
                    <option key={aid} value={aid}>{title}</option>
                  ))}
                </select>

                {/* Category Filter */}
                <select
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  style={{
                    padding: '8px 12px',
                    borderRadius: 'var(--radius-md)',
                    background: 'var(--bg-input)',
                    border: '1px solid var(--border-subtle)',
                    color: 'var(--text-main)',
                    fontSize: '0.85rem',
                  }}
                >
                  <option value="all">{_ts('all_signal_categories_cf2256')}</option>
                  <option value="tab_visibility">{_ts('tab_visibility_window_focus_9770e3')}</option>
                  <option value="fullscreen_exit">{_ts('full_screen_exit_30e6b7')}</option>
                  <option value="screen_share_interruption">{_ts('screen_sharing_interruption_c085b4')}</option>
                  <option value="network_interruption">{_ts('internet_network_drop_bb1047')}</option>
                  <option value="mic_interruption">{_ts('microphone_disconnection_3e71b0')}</option>
                  <option value="webcam_interruption">{_ts('webcam_disconnection_0f9e31')}</option>
                </select>

                {/* Status Filter */}
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  style={{
                    padding: '8px 12px',
                    borderRadius: 'var(--radius-md)',
                    background: 'var(--bg-input)',
                    border: '1px solid var(--border-subtle)',
                    color: 'var(--text-main)',
                    fontSize: '0.85rem',
                  }}
                >
                  <option value="all">{_ts('all_review_states_f50bf2')}</option>
                  <option value="pending">{_ts('awaiting_review_26fb3a')}</option>
                  <option value="reviewed">{_ts('review_completed_2b1b37')}</option>
                  <option value="appealed">{_ts('has_student_explanation_appeal_59eb11')}</option>
                </select>
              </div>

              {/* Severity Pills Bar */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
                <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                  <span className="text-muted text-xs font-semibold">{_ts('severity_a0c26f')}</span>
                  <button
                    className={`btn ${severityFilter === 'all' ? 'btn-primary' : 'btn-secondary'} btn-sm`}
                    onClick={() => setSeverityFilter('all')}
                    style={{ fontSize: '0.75rem', padding: '3px 10px' }}
                  >
                    {_ts('all_signals_416530')}
                  </button>
                  <button
                    className={`btn ${severityFilter === 'critical' ? 'btn-danger' : 'btn-secondary'} btn-sm`}
                    onClick={() => setSeverityFilter('critical')}
                    style={{ fontSize: '0.75rem', padding: '3px 10px' }}
                  >
                    {_ts('critical_drops_84db9a')}
                  </button>
                  <button
                    className={`btn ${severityFilter === 'warning' ? 'btn-primary' : 'btn-secondary'} btn-sm`}
                    onClick={() => setSeverityFilter('warning')}
                    style={{ fontSize: '0.75rem', padding: '3px 10px' }}
                  >
                    {_ts('warnings_e17fdb')}
                  </button>
                  <button
                    className={`btn ${severityFilter === 'informational' ? 'btn-secondary' : 'btn-secondary'} btn-sm`}
                    onClick={() => setSeverityFilter('informational')}
                    style={{ fontSize: '0.75rem', padding: '3px 10px' }}
                  >
                    {_ts('informational_5391f9')}
                  </button>
                </div>

                <span className="text-muted text-xs font-semibold" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                  {isLoadingQueue && (
                    <RefreshCw size={12} className="animate-spin text-primary" />
                  )}
                  {_ts('showing_b4e610')} {filteredSessions.length} {_ts('of_8bf885')} {sessions.length} {_ts('sessions_a9c4b6')}
                </span>
              </div>
            </div>

            {/* Sessions & Incidents Table */}
            <div className="card">
              <div className="table-container">
                <table className="table">
                  <thead>
                    <tr>
                      <th>{_ts('timestamp_a3d5de')}</th>
                      <th>{_ts('learner_642eff')}</th>
                      <th>{_ts('assessment_29a992')}</th>
                      <th>{_ts('policy_51359e')}</th>
                      <th style={{ minWidth: '180px', maxWidth: '240px' }}>{_ts('signal_events_52e1a1')}</th>
                      <th>{_ts('student_context_2b0b50')}</th>
                      <th>{_ts('review_outcome_04bd6b')}</th>
                      <th>{_ts('action_004bf6')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {isLoadingQueue && filteredSessions.length === 0 ? (
                      <tr>
                        <td colSpan={8} style={{ textAlign: 'center', padding: '36px', color: 'var(--text-muted)' }}>
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '10px' }}>
                            <div className="spinner-border spinner-border-sm" role="status" style={{ width: '1rem', height: '1rem', borderWidth: '2px' }} />
                            <span>{_ts('loading_live_recorded_proctoring_f851ad')}</span>
                          </div>
                        </td>
                      </tr>
                    ) : filteredSessions.length === 0 ? (
                      <tr>
                        <td colSpan={8} style={{ textAlign: 'center', padding: '32px', color: 'var(--text-muted)' }}>
                          {_ts('no_examination_sessions_match_yo_faa6df')}
                        </td>
                      </tr>
                    ) : (
                      filteredSessions.map((session) => {
                        const nonTimingEvents = session.events.filter((e) => e.category !== 'timing_event');
                        const latestEvent = session.events[session.events.length - 1];

                        return (
                          <tr key={session.id}>
                            <td className="text-muted text-xs" style={{ whiteSpace: 'nowrap' }}>
                              {new Date(session.startedAt).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}
                            </td>
                            <td>
                              <div style={{ fontWeight: 700, color: 'var(--text-main)' }} title={session.learnerId}>
                                {session.learnerName}
                              </div>
                            </td>
                            <td>
                              <div style={{ fontWeight: 600, fontSize: '0.88rem' }} title={`Session ID: ${session.id}`}>
                                {session.assessmentTitle}
                              </div>
                            </td>
                            <td>
                              <span
                                className={`badge ${session.policy.level === 'strict'
                                  ? 'badge-failed'
                                  : session.policy.level === 'monitored'
                                    ? 'badge-primary'
                                    : 'badge-secondary'
                                  }`}
                                style={{ textTransform: 'uppercase', fontSize: '0.65rem' }}
                              >
                                {session.policy.level}
                              </span>
                            </td>
                            <td style={{ minWidth: '180px', maxWidth: '240px' }}>
                              {renderCompactSignalEvents(session.events, () => handleOpenInspection(session))}
                            </td>
                            <td>
                              {session.studentAppeal ? (
                                <span className="badge badge-primary" style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                                  <FileText size={11} /> {_ts('appeal_registered_b58dfa')}
                                </span>
                              ) : session.events.some((e) => e.studentExplanation) ? (
                                <span className="badge badge-active" style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                                  <Check size={11} /> {_ts('note_attached_b26bff')}
                                </span>
                              ) : (
                                <span className="text-muted text-xs">{_ts('none_provided_593d54')}</span>
                              )}
                            </td>
                            <td>{getOutcomeBadge(session.reviewDecision?.outcome)}</td>
                            <td>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                <button
                                  className="btn btn-secondary btn-sm"
                                  onClick={() => handleOpenInspection(session)}
                                  style={{ gap: '5px', fontSize: '0.75rem', padding: '4px 8px' }}
                                >
                                  <Eye size={13} color="#3B82F6" />
                                  {_ts('inspect_35a9db')}
                                </button>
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
          </div>
        )
      }

      {/* Tab 2: Policy Management */}
      {
        activeTab === 'policy' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            <div className="card" style={{ padding: '24px' }}>
              <h2 style={{ fontSize: '1.25rem', marginBottom: '8px', fontWeight: 800 }}>
                {_ts('assessment_monitoring_policy_mat_389c18')}
              </h2>
              <p className="text-secondary text-sm" style={{ marginBottom: '20px' }}>
                {_ts('configure_institutional_proctori_e2167c')}
              </p>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '20px' }}>
                {(['basic', 'monitored', 'strict'] as ProctoringPolicyLevel[]).map((level) => {
                  const pol = policies[level];

                  return (
                    <div
                      key={level}
                      style={{
                        background: 'var(--bg-input)',
                        border: '1px solid var(--border-subtle)',
                        borderRadius: 'var(--radius-lg)',
                        padding: '20px',
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'space-between',
                      }}
                    >
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }}>
                          <span
                            className={`badge ${level === 'strict'
                              ? 'badge-failed'
                              : level === 'monitored'
                                ? 'badge-primary'
                                : 'badge-secondary'
                              }`}
                            style={{ textTransform: 'uppercase', fontSize: '0.72rem' }}
                          >
                            {pol.level} {_ts('level_a0db49')}
                          </span>
                          <span className="text-muted text-xs">{_ts('retention_cc8e90')} {pol.retentionDays} {_ts('days_e807d3')}</span>
                        </div>

                        <h3 style={{ fontSize: '1.1rem', margin: '0 0 6px 0', fontWeight: 700 }}>{pol.name}</h3>
                        <p style={{ margin: '0 0 16px 0', fontSize: '0.82rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                          {pol.description}
                        </p>

                        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '0.78rem' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                            <span className="text-muted">{_ts('screen_sharing_555c77')}</span>
                            <span style={{ fontWeight: 600, color: pol.requireScreenShare ? 'var(--success)' : 'var(--text-muted)' }}>
                              {pol.requireScreenShare ? _ts('required_b651ef') : _ts('disabled_b9f5c7')}
                            </span>
                          </div>
                          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                            <span className="text-muted">{_ts('full_screen_lock_47b199')}</span>
                            <span style={{ fontWeight: 600, color: pol.requireFullscreen ? 'var(--success)' : 'var(--text-muted)' }}>
                              {pol.requireFullscreen ? _ts('required_b651ef') : _ts('disabled_b9f5c7')}
                            </span>
                          </div>
                          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                            <span className="text-muted">{_ts('microphone_audio_e415f1')}</span>
                            <span style={{ fontWeight: 600, color: pol.requireMicrophone ? 'var(--success)' : 'var(--text-muted)' }}>
                              {pol.requireMicrophone ? _ts('required_b651ef') : _ts('disabled_b9f5c7')}
                            </span>
                          </div>
                          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                            <span className="text-muted">{_ts('webcam_video_feed_c960d9')}</span>
                            <span style={{ fontWeight: 600, color: pol.requireWebcam ? 'var(--success)' : 'var(--text-muted)' }}>
                              {pol.requireWebcam ? _ts('required_b651ef') : _ts('disabled_b9f5c7')}
                            </span>
                          </div>
                          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                            <span className="text-muted">{_ts('pause_on_screen_loss_fd9a8d')}</span>
                            <span style={{ fontWeight: 600, color: pol.pauseOnScreenShareLoss ? 'var(--warning)' : 'var(--text-muted)' }}>
                              {pol.pauseOnScreenShareLoss ? _ts('yes_smart_pause_b628ea') : 'No'}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div style={{ marginTop: '20px', paddingTop: '14px', borderTop: '1px solid var(--border-subtle)' }}>
                        <button
                          className="btn btn-secondary btn-sm"
                          style={{ width: '100%', justifyContent: 'center' }}
                          onClick={() => {
                            const newDays = pol.retentionDays === 30 ? 60 : 30;
                            updatePolicy(level, { retentionDays: newDays });
                          }}
                        >
                          {_ts('toggle_retention_window_522933')}{pol.retentionDays}d)
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* AI Proctoring Architecture & Dual Model Suite Console */}
            <div className="card" style={{ padding: '24px' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px', flexWrap: 'wrap', gap: '10px' }}>
                <div>
                  <h2 style={{ fontSize: '1.25rem', margin: '0 0 4px 0', fontWeight: 800 }}>
                    {_ts('ai_proctoring_architecture_dual__3b1d3a')}
                  </h2>
                  <p className="text-secondary text-sm" style={{ margin: 0 }}>
                    {_ts('enterprise_proctoring_computer_v_ecd3e3')} <strong>{_ts('recommended_suite_d25095')}</strong> {_ts('is_the_primary_active_engine_192c25')} <strong>{_ts('alternative_suite_2ef037')}</strong> {_ts('is_maintained_on_standby_for_ins_406c08')}
                  </p>
                </div>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <button
                    type="button"
                    className={`btn btn-sm ${selectedSuite === 'recommended' ? 'btn-primary' : 'btn-secondary'}`}
                    onClick={() => {
                      proctoringSuites.restorePrimarySuite();
                      setSelectedSuite('recommended');
                    }}
                  >
                    {_ts('recommended_primary_active_71c4ad')}
                  </button>
                  <button
                    type="button"
                    className={`btn btn-sm ${selectedSuite === 'alternative' ? 'btn-warning' : 'btn-secondary'}`}
                    onClick={() => {
                      proctoringSuites.triggerManualFailover('Faculty proctor manual failover switch');
                      setSelectedSuite('alternative');
                    }}
                  >
                    {_ts('alternative_standby_failover_ffd92b')}
                  </button>
                </div>
              </div>

              {/* Operational Strategy Indicator */}
              <div
                style={{
                  background: selectedSuite === 'recommended' ? 'rgba(37, 99, 235, 0.08)' : 'rgba(217, 119, 6, 0.08)',
                  border: `1px solid ${selectedSuite === 'recommended' ? 'rgba(37, 99, 235, 0.25)' : 'rgba(217, 119, 6, 0.25)'}`,
                  borderRadius: 'var(--radius-md)',
                  padding: '10px 14px',
                  marginBottom: '16px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  fontSize: '0.82rem',
                }}
              >
                <div>
                  <strong>{_ts('active_state_124b93')} </strong>
                  {selectedSuite === 'recommended' ? (
                    <span style={{ color: 'var(--primary)', fontWeight: 700 }}>
                      {_ts('primary_recommended_suite_active_9e79df')}
                    </span>
                  ) : (
                    <span style={{ color: '#d97706', fontWeight: 700 }}>
                      {_ts('standby_alternative_suite_engage_31d18f')}
                    </span>
                  )}
                  <div className="text-secondary text-xs" style={{ marginTop: '2px' }}>
                    {selectedSuite === 'recommended'
                      ? _ts('alternative_model_suite_is_kept__c313d5')
                      : _ts('proctoring_is_currently_routed_t_a6d49f')}
                  </div>
                </div>
                {selectedSuite === 'alternative' && (
                  <button
                    type="button"
                    className="btn btn-sm btn-primary"
                    onClick={() => {
                      proctoringSuites.restorePrimarySuite();
                      setSelectedSuite('recommended');
                    }}
                  >
                    {_ts('restore_primary_suite_6636a7')}
                  </button>
                )}
              </div>

              {/* Suite Component Comparison Grid */}
              <div style={{ overflowX: 'auto', marginBottom: '20px' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
                  <thead>
                    <tr style={{ borderBottom: '2px solid var(--border-subtle)', background: 'var(--bg-input)' }}>
                      <th style={{ textAlign: 'left', padding: '10px 14px' }}>{_ts('component_2cb05e')}</th>
                      <th style={{ textAlign: 'left', padding: '10px 14px', color: selectedSuite === 'recommended' ? 'var(--primary)' : 'var(--text-secondary)' }}>
                        {_ts('recommended_model_5fddbf')} {selectedSuite === 'recommended' ? _ts('primary_active_69cd28') : _ts('primary_1bbea4')}
                      </th>
                      <th style={{ textAlign: 'left', padding: '10px 14px', color: selectedSuite === 'alternative' ? '#d97706' : 'var(--text-secondary)' }}>
                        {_ts('alternative_a84d05')} {selectedSuite === 'alternative' ? _ts('standby_engaged_8d94c4') : _ts('standby_aside_d6557f')}
                      </th>
                      <th style={{ textAlign: 'left', padding: '10px 14px' }}>{_ts('api_endpoint_e8a058')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                      <td style={{ padding: '10px 14px', fontWeight: 600 }}>{_ts('face_detection_afb253')}</td>
                      <td style={{ padding: '10px 14px', fontWeight: selectedSuite === 'recommended' ? 700 : 400 }}>{_ts('yunet_f93e51')}</td>
                      <td style={{ padding: '10px 14px', fontWeight: selectedSuite === 'alternative' ? 700 : 400 }}>{_ts('scrfd_9941aa')}</td>
                      <td style={{ padding: '10px 14px', fontFamily: 'monospace', fontSize: '0.75rem', color: 'var(--text-muted)' }}>{_ts('post_proctoring_analyze_suite_f63f7e')}</td>
                    </tr>
                    <tr style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                      <td style={{ padding: '10px 14px', fontWeight: 600 }}>{_ts('face_recognition_dcea11')}</td>
                      <td style={{ padding: '10px 14px', fontWeight: selectedSuite === 'recommended' ? 700 : 400 }}>{_ts('adaface_5474e2')}</td>
                      <td style={{ padding: '10px 14px', fontWeight: selectedSuite === 'alternative' ? 700 : 400 }}>{_ts('arcface_bb6ba8')}</td>
                      <td style={{ padding: '10px 14px', fontFamily: 'monospace', fontSize: '0.75rem', color: 'var(--text-muted)' }}>{_ts('post_proctoring_analyze_suite_f63f7e')}</td>
                    </tr>
                    <tr style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                      <td style={{ padding: '10px 14px', fontWeight: 600 }}>{_ts('face_alignment_4a9773')}</td>
                      <td style={{ padding: '10px 14px', fontWeight: selectedSuite === 'recommended' ? 700 : 400 }}>5-point landmarks</td>
                      <td style={{ padding: '10px 14px', fontWeight: selectedSuite === 'alternative' ? 700 : 400 }}>{_ts('retinaface_landmarks_6831bb')}</td>
                      <td style={{ padding: '10px 14px', fontFamily: 'monospace', fontSize: '0.75rem', color: 'var(--text-muted)' }}>112x112 similarity transform</td>
                    </tr>
                    <tr style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                      <td style={{ padding: '10px 14px', fontWeight: 600 }}>{_ts('face_tracking_a6659a')}</td>
                      <td style={{ padding: '10px 14px', fontWeight: selectedSuite === 'recommended' ? 700 : 400 }}>{_ts('bytetrack_23cbd7')}</td>
                      <td style={{ padding: '10px 14px', fontWeight: selectedSuite === 'alternative' ? 700 : 400 }}>{_ts('sort_a7bdfb')}</td>
                      <td style={{ padding: '10px 14px', fontFamily: 'monospace', fontSize: '0.75rem', color: 'var(--text-muted)' }}>{_ts('two_stage_vs_kalman_hungarian_7a42b9')}</td>
                    </tr>
                    <tr style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                      <td style={{ padding: '10px 14px', fontWeight: 600 }}>{_ts('face_liveness_e0e485')}</td>
                      <td style={{ padding: '10px 14px', fontWeight: selectedSuite === 'recommended' ? 700 : 400 }}>{_ts('minifasnet_6217e2')}</td>
                      <td style={{ padding: '10px 14px', fontWeight: selectedSuite === 'alternative' ? 700 : 400 }}>{_ts('other_validated_anti_spoof_model_3c6c46')}</td>
                      <td style={{ padding: '10px 14px', fontFamily: 'monospace', fontSize: '0.75rem', color: 'var(--text-muted)' }}>{_ts('micro_texture_fourier_pad_160d75')}</td>
                    </tr>
                    <tr style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                      <td style={{ padding: '10px 14px', fontWeight: 600 }}>{_ts('head_pose_d08ea1')}</td>
                      <td style={{ padding: '10px 14px', fontWeight: selectedSuite === 'recommended' ? 700 : 400 }}>{_ts('mediapipe_face_landmarker_42695a')}</td>
                      <td style={{ padding: '10px 14px', fontWeight: selectedSuite === 'alternative' ? 700 : 400 }}>6DRepNet</td>
                      <td style={{ padding: '10px 14px', fontFamily: 'monospace', fontSize: '0.75rem', color: 'var(--text-muted)' }}>{_ts('yaw_pitch_roll_3d_vs_6d_rotation_de2f9a')}</td>
                    </tr>
                    <tr style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                      <td style={{ padding: '10px 14px', fontWeight: 600 }}>{_ts('object_detection_969ae4')}</td>
                      <td style={{ padding: '10px 14px', fontWeight: selectedSuite === 'recommended' ? 700 : 400 }}>{_ts('yolo_2d664f')}</td>
                      <td style={{ padding: '10px 14px', fontWeight: selectedSuite === 'alternative' ? 700 : 400 }}>{_ts('rt_detr_a0fc2a')}</td>
                      <td style={{ padding: '10px 14px', fontFamily: 'monospace', fontSize: '0.75rem', color: 'var(--text-muted)' }}>{_ts('mobile_phones_books_tablets_265d4f')}</td>
                    </tr>
                    <tr>
                      <td style={{ padding: '10px 14px', fontWeight: 600 }}>{_ts('inference_engine_9a18f0')}</td>
                      <td style={{ padding: '10px 14px', fontWeight: selectedSuite === 'recommended' ? 700 : 400 }}>{_ts('onnx_runtime_9c92fe')}</td>
                      <td style={{ padding: '10px 14px', fontWeight: selectedSuite === 'alternative' ? 700 : 400 }}>{_ts('openvino_7109a5')}</td>
                      <td style={{ padding: '10px 14px', fontFamily: 'monospace', fontSize: '0.75rem', color: 'var(--text-muted)' }}>{_ts('execution_provider_abstraction_530cc4')}</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Endpoint Live Test Bar */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px', background: 'var(--bg-input)', borderRadius: 'var(--radius-md)', flexWrap: 'wrap', gap: '10px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={isTestingSuite}
                    onClick={() => handleTestEndpoint('recommended')}
                  >
                    {_ts('test_recommended_api_yunet_adafa_7959df')}
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={isTestingSuite}
                    onClick={() => handleTestEndpoint('alternative')}
                  >
                    {_ts('test_alternative_api_scrfd_arcfa_ba0647')}
                  </button>
                </div>
                {suiteTestStatus && (
                  <span style={{ fontSize: '0.8rem', color: suiteTestStatus.includes('error') || suiteTestStatus.includes('Failed') ? 'var(--danger)' : 'var(--success)' }}>
                    {suiteTestStatus}
                  </span>
                )}
              </div>
            </div>
          </div>
        )
      }

      {/* Tab 3: Learner Appeals Docket */}
      {
        activeTab === 'appeals' && (
          <div className="card" style={{ padding: '24px' }}>
            <h2 style={{ fontSize: '1.25rem', marginBottom: '8px', fontWeight: 800 }}>
              {_ts('learner_proctoring_appeals_expla_9632da')}
            </h2>
            <p className="text-secondary text-sm" style={{ marginBottom: '20px' }}>
              {_ts('direct_access_to_student_explana_e9504f')}
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {isLoadingAppeals ? (
                <div style={{ textAlign: 'center', padding: '36px', color: 'var(--text-muted)' }}>
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: '10px' }}>
                    <div className="spinner-border spinner-border-sm" role="status" style={{ width: '1rem', height: '1rem', borderWidth: '2px' }} />
                    <span>{_ts('loading_student_appeals_from_dat_6c95b9')}</span>
                  </div>
                </div>
              ) : sessions.filter((s) => s.studentAppeal || s.events.some((e) => e.studentExplanation)).length === 0 ? (
                <div style={{ textAlign: 'center', padding: '36px', color: 'var(--text-muted)' }}>
                  {_ts('no_learner_appeals_or_explanatio_ee136e')}
                </div>
              ) : (
                sessions
                  .filter((s) => s.studentAppeal || s.events.some((e) => e.studentExplanation))
                  .map((sess) => {
                    const appeal = sess.studentAppeal;

                    return (
                      <div
                        key={sess.id}
                        style={{
                          background: 'var(--bg-input)',
                          border: '1px solid var(--border-subtle)',
                          borderRadius: 'var(--radius-md)',
                          padding: '18px 20px',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '10px',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
                          <div>
                            <strong style={{ fontSize: '0.95rem', color: 'var(--text-main)' }}>{sess.learnerName}</strong>
                            <span className="text-muted text-xs" style={{ marginLeft: '8px' }}>
                              {_ts('assessment_993fa3')} <strong>{sess.assessmentTitle}</strong> ({new Date(sess.startedAt).toLocaleDateString()})
                            </span>
                          </div>

                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <span className={`badge ${appeal?.status === 'reviewed' ? 'badge-active' : 'badge-warning'}`}>
                              {appeal?.status === 'reviewed' ? _ts('reviewed_by_grader_6360d9') : _ts('pending_review_00b38f')}
                            </span>
                            <button
                              className="btn btn-primary btn-sm"
                              onClick={() => handleOpenInspection(sess)}
                              style={{ fontSize: '0.75rem' }}
                            >
                              {_ts('review_decide_rarr_86b383')}
                            </button>
                          </div>
                        </div>

                        {appeal && (
                          <div
                            style={{
                              background: 'rgba(37, 99, 235, 0.08)',
                              border: '1px solid rgba(59, 130, 246, 0.25)',
                              borderRadius: 'var(--radius-sm)',
                              padding: '10px 14px',
                              fontSize: '0.84rem',
                              color: 'var(--text-main)',
                            }}
                          >
                            <strong style={{ color: '#3B82F6' }}>{_ts('student_appeal_statement_fa5b39')} </strong>
                            "{appeal.explanation}"
                          </div>
                        )}
                      </div>
                    );
                  })
              )}
            </div>
          </div>
        )
      }

      {/* Deep Evidence Inspection Modal */}
      {
        selectedSession && (
          <div className="modal-overlay" onClick={() => setSelectedSession(null)}>
            <div
              className="modal-card"
              style={{ maxWidth: '880px', width: '95%', maxHeight: '92vh', overflowY: 'auto' }}
              onClick={(e) => e.stopPropagation()}
            >
              {/* Modal Header */}
              <div className="modal-header">
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <h3 style={{ fontSize: '1.15rem', margin: 0, fontWeight: 800, color: '#ffffff' }}>
                      {_ts('evidence_moderation_e406f8')} {selectedSession.assessmentTitle}
                    </h3>
                  </div>
                  <p style={{ marginTop: '4px', display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', fontSize: '0.78rem', color: 'rgba(255, 255, 255, 0.92)' }}>
                    <span>
                      {_ts('student_d61a4b')} <strong>{selectedSession.learnerName}</strong> {_ts('bull_8d0ebc')} {selectedSession.policy.name}
                    </span>
                    {selectedSession.events.some(e => e.category === 'mobile_phone_detected' || e.title.includes('Mobile')) ? (
                      <span className="badge badge-failed" style={{ fontSize: '0.65rem', padding: '2px 7px' }}>
                        {_ts('mobile_phone_incident_detected_ab0db8')}
                      </span>
                    ) : (
                      <span className="badge badge-active" style={{ fontSize: '0.65rem', padding: '2px 7px' }}>
                        {_ts('clean_device_scan_244ec3')}
                      </span>
                    )}
                    {selectedSession.events.some(e => e.category === 'face_mismatch' || e.title.includes('Mismatch')) ? (
                      <span className="badge badge-failed" style={{ fontSize: '0.65rem', padding: '2px 7px' }}>
                        {_ts('arcface_identity_mismatch_0c985e')}
                      </span>
                    ) : selectedSession.events.some(e => e.category === 'multiple_faces_detected' || e.title.includes('Multiple Faces')) ? (
                      <span className="badge badge-failed" style={{ fontSize: '0.65rem', padding: '2px 7px' }}>
                        {_ts('multiple_faces_detected_f2a1f0')}
                      </span>
                    ) : selectedSession.events.some(e => e.category === 'face_not_detected' || e.title.includes('Absent')) ? (
                      <span className="badge badge-warning" style={{ fontSize: '0.65rem', padding: '2px 7px' }}>
                        {_ts('face_absent_gt_5s_f2c307')}
                      </span>
                    ) : (
                      <span className="badge badge-active" style={{ fontSize: '0.65rem', padding: '2px 7px' }}>
                        {_ts('arcface_verified_658531')}
                      </span>
                    )}
                  </p>
                </div>
                <button onClick={() => setSelectedSession(null)} style={{ color: '#ffffff', background: 'rgba(255,255,255,0.15)', borderRadius: '50%', width: '30px', height: '30px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <X size={18} />
                </button>
              </div>

              <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                {/* Media Recording & 15-Second Pre-Warning Video Player */}
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px', flexWrap: 'wrap', gap: '8px' }}>
                    <div style={{ fontSize: '0.85rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <Video size={16} color="#EC4899" />
                      <span>{activeVideoTitle || 'Session Telemetry Video Playback'}</span>
                      {selectedSession.isSimulatedRecording && (
                        <span className="badge badge-secondary" style={{ fontSize: '0.65rem' }}>
                          {_ts('simulated_archive_05e822')}
                        </span>
                      )}
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span className="text-muted text-xs">
                        {_ts('recorded_duration_569f4d')} {Math.round((selectedSession.recordingDuration || selectedSession.totalDurationSeconds || 2400) / 60)} {_ts('mins_64ec49')}
                      </span>
                    </div>
                  </div>

                  {/* 15-Second Pre-Warning Incident Quick Selector Bar */}
                  {(selectedSession.events.some(
                    (e) =>
                      e.evidenceSnapshot &&
                      (e.evidenceSnapshot.includes('.webm') ||
                        e.evidenceSnapshot.includes('.mp4') ||
                        e.evidenceSnapshot.includes('warning') ||
                        e.category === 'warning_strike_video')
                  ) || sessionRecordings.length > 0) && (
                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '10px' }}>
                      {selectedSession.events
                        .filter(
                          (e) =>
                            e.evidenceSnapshot &&
                            (e.evidenceSnapshot.includes('.webm') ||
                              e.evidenceSnapshot.includes('.mp4') ||
                              e.evidenceSnapshot.includes('warning') ||
                              e.category === 'warning_strike_video')
                        )
                        .map((vEvt, idx) => {
                          const resolved = resolveProctoringMediaUrl(vEvt.evidenceSnapshot);
                          const isActive = activeVideoSource === resolved;
                          return (
                            <button
                              key={vEvt.id || idx}
                              type="button"
                              className={`btn btn-sm ${isActive ? 'btn-primary' : 'btn-secondary'}`}
                              style={{ fontSize: '0.72rem', padding: '3px 10px', display: 'flex', alignItems: 'center', gap: '5px' }}
                              onClick={() => {
                                setVideoLoadError(false);
                                setActiveVideoSource(resolved);
                                setActiveVideoTitle(`15s Pre-Warning Proof: ${vEvt.title}`);
                                setIsVideoPlaying(true);
                              }}
                            >
                              <Video size={12} color={isActive ? '#fff' : '#EC4899'} />
                              <span>{vEvt.title.replace(/of 3:/g, '')} {_ts('15s_pre_roll_dc8c87', '(15s Pre-Roll)')}</span>
                            </button>
                          );
                        })}
                      {sessionRecordings.map((rec: any, idx: number) => {
                        const resolved = resolveProctoringMediaUrl(rec.videoUrl);
                        if (!resolved) return null;
                        const isActive = activeVideoSource === resolved;
                        const label =
                          rec.recordingType === 'strike_video'
                            ? `Strike ${rec.strikeNumber || idx + 1} Clip`
                            : 'Full Session Recording';
                        return (
                          <button
                            key={rec.id || idx}
                            type="button"
                            className={`btn btn-sm ${isActive ? 'btn-primary' : 'btn-secondary'}`}
                            style={{ fontSize: '0.72rem', padding: '3px 10px', display: 'flex', alignItems: 'center', gap: '5px' }}
                            onClick={() => {
                              setVideoLoadError(false);
                              setActiveVideoSource(resolved);
                              setActiveVideoTitle(label);
                              setIsVideoPlaying(true);
                            }}
                          >
                            <Video size={12} color={isActive ? '#fff' : '#38BDF8'} />
                            <span>{label}</span>
                          </button>
                        );
                      })}
                      {selectedSession.recordingUrl &&
                        !sessionRecordings.some(
                          (r: any) => r.recordingType === 'full_session' && resolveProctoringMediaUrl(r.videoUrl)
                        ) && (
                        <button
                          type="button"
                          className={`btn btn-sm ${activeVideoSource === resolveProctoringMediaUrl(selectedSession.recordingUrl) ? 'btn-primary' : 'btn-secondary'}`}
                          style={{ fontSize: '0.72rem', padding: '3px 10px' }}
                          onClick={() => {
                            setVideoLoadError(false);
                            setActiveVideoSource(resolveProctoringMediaUrl(selectedSession.recordingUrl));
                            setActiveVideoTitle('Full Session Screen Recording');
                            setIsVideoPlaying(true);
                          }}
                        >
                          {_ts('full_exam_stream_16e653', 'Full Exam Stream')}
                        </button>
                      )}
                    </div>
                  )}

                  <div
                    style={{
                      height: '280px',
                      borderRadius: 'var(--radius-md)',
                      background: '#040711',
                      border: '1px solid var(--border-subtle)',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'center',
                      position: 'relative',
                      overflow: 'hidden',
                    }}
                  >
                    {activeVideoSource && !videoLoadError ? (
                      <video
                        ref={videoPlayerRef}
                        key={activeVideoSource}
                        src={resolveProctoringMediaUrl(activeVideoSource)}
                        controls
                        playsInline
                        preload="metadata"
                        autoPlay={isVideoPlaying}
                        onError={() => {
                          const fallbackRec = sessionRecordings.find((r: any) => {
                            const url = resolveProctoringMediaUrl(r.videoUrl);
                            return url && url !== activeVideoSource;
                          });
                          if (fallbackRec?.videoUrl) {
                            setActiveVideoSource(resolveProctoringMediaUrl(fallbackRec.videoUrl));
                            setActiveVideoTitle(
                              fallbackRec.recordingType === 'strike_video'
                                ? `Strike ${fallbackRec.strikeNumber || 1} Clip`
                                : 'Full Session Recording'
                            );
                            return;
                          }
                          setVideoLoadError(true);
                        }}
                        style={{
                          width: '100%',
                          height: '100%',
                          objectFit: 'contain',
                          background: '#000',
                        }}
                      />
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '24px', textAlign: 'center' }}>
                        <Monitor size={48} color="#2563EB" style={{ opacity: 0.6, marginBottom: '12px' }} />
                        <div style={{ fontWeight: 700, fontSize: '0.92rem', color: '#fff' }}>
                          {videoLoadError ? _ts('recording_unavailable_for_playba_05e70c') : _ts('candidate_proctored_video_teleme_f03871')}
                        </div>
                        <p style={{ margin: '6px 0 0 0', fontSize: '0.78rem', color: 'var(--text-muted)', maxWidth: '420px', lineHeight: 1.5 }}>
                          {videoLoadError
                            ? _ts('no_playable_video_stream_was_fou_c8798a')
                            : _ts('when_a_candidate_incurs_a_procto_fa936f')}
                        </p>
                        <div className="text-muted text-xs" style={{ marginTop: '8px' }}>
                          {_ts('timestamp_bookmark_00f8ce')} {activeVideoTime}{_ts('s_into_exam_921e7e')}
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Event Timeline with Jump-to-Timestamp (Warnings & Violations Only) */}
                {(() => {
                  const warningEvents = selectedSession.events.filter(
                    (evt) => evt.severity === 'warning' || evt.severity === 'critical'
                  );
                  return (
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px', gap: '10px', flexWrap: 'wrap' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <AlertTriangle size={16} color="#F59E0B" />
                          <h4 style={{ fontSize: '0.95rem', margin: 0, fontWeight: 700 }}>
                            Proctoring Warnings &amp; Violations
                          </h4>
                          <span
                            className="badge"
                            style={{
                              fontSize: '0.72rem',
                              padding: '2px 8px',
                              borderRadius: '999px',
                              background: warningEvents.length > 0 ? 'rgba(245, 158, 11, 0.14)' : 'rgba(16, 185, 129, 0.12)',
                              color: warningEvents.length > 0 ? '#D97706' : '#059669',
                              border: `1px solid ${warningEvents.length > 0 ? 'rgba(245, 158, 11, 0.35)' : 'rgba(16, 185, 129, 0.3)'}`,
                              fontWeight: 700,
                            }}
                          >
                            {warningEvents.length} {warningEvents.length === 1 ? 'Warning' : 'Warnings'}
                          </span>
                        </div>
                      </div>

                      {warningEvents.length === 0 ? (
                        <div
                          style={{
                            padding: '18px 16px',
                            borderRadius: 'var(--radius-md)',
                            background: 'rgba(16, 185, 129, 0.06)',
                            border: '1px solid rgba(16, 185, 129, 0.22)',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '10px',
                            color: 'var(--text-secondary)',
                            fontSize: '0.84rem',
                          }}
                        >
                          <CheckCircle2 size={18} color="#10B981" />
                          <span>No proctoring warnings or violations were recorded during this session.</span>
                        </div>
                      ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                          {warningEvents.map((evt) => {
                            const isCritical = evt.severity === 'critical';
                            const accentColor = isCritical ? '#EF4444' : '#F59E0B';
                            const isVideoEvidence =
                              evt.evidenceSnapshot &&
                              (evt.evidenceSnapshot.includes('.webm') ||
                                evt.evidenceSnapshot.includes('.mp4') ||
                                evt.evidenceSnapshot.includes('warning-video') ||
                                evt.evidenceSnapshot.startsWith('data:video/') ||
                                evt.category === 'warning_strike_video');

                            const isAudioEvidence =
                              evt.evidenceSnapshot &&
                              (evt.evidenceSnapshot.includes('.mp3') ||
                                evt.evidenceSnapshot.includes('.wav') ||
                                evt.evidenceSnapshot.includes('audio-incident') ||
                                evt.evidenceSnapshot.startsWith('data:audio/'));

                            return (
                              <div
                                key={evt.id}
                                style={{
                                  background: isCritical ? 'rgba(239, 68, 68, 0.04)' : 'rgba(245, 158, 11, 0.04)',
                                  border: `1px solid ${isCritical ? 'rgba(239, 68, 68, 0.22)' : 'rgba(245, 158, 11, 0.24)'}`,
                                  borderLeft: `4px solid ${accentColor}`,
                                  borderRadius: 'var(--radius-md)',
                                  padding: '12px 16px',
                                  display: 'flex',
                                  flexDirection: 'column',
                                  gap: '8px',
                                }}
                              >
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                    <button
                                      type="button"
                                      className="btn btn-secondary btn-sm"
                                      style={{
                                        fontSize: '0.72rem',
                                        padding: '3px 9px',
                                        fontFamily: 'monospace',
                                        borderRadius: '999px',
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '4px',
                                      }}
                                      onClick={() => setActiveVideoTime(evt.relativeSeconds)}
                                    >
                                      <Play size={10} /> +{evt.relativeSeconds}s
                                    </button>
                                    <strong style={{ fontSize: '0.88rem', color: 'var(--text-main)' }}>{evt.title}</strong>
                                    <span
                                      className={`badge ${isCritical ? 'badge-failed' : 'badge-warning'}`}
                                      style={{ fontSize: '0.66rem', textTransform: 'capitalize' }}
                                    >
                                      {evt.severity}
                                    </span>
                                  </div>

                                  <div className="text-muted text-xs" style={{ fontVariantNumeric: 'tabular-nums' }}>
                                    {new Date(evt.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                                  </div>
                                </div>

                                <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                                  {evt.description}
                                </p>

                                {/* 15-Second Pre-Warning Video Evidence Player */}
                                {evt.evidenceSnapshot && isVideoEvidence && (
                                  <div style={{ marginTop: '4px', padding: '12px', background: 'rgba(0, 0, 0, 0.45)', borderRadius: 'var(--radius-md)', border: '1px solid rgba(239, 68, 68, 0.35)' }}>
                                    <div style={{ fontSize: '0.78rem', color: '#F87171', marginBottom: '8px', fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '6px' }}>
                                      <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                        <Video size={14} color="#EF4444" />
                                        15-Second Pre-Warning Incident Video Clip (15s pre-roll leading to violation)
                                      </span>
                                      <button
                                        type="button"
                                        className="btn btn-secondary btn-sm"
                                        style={{ fontSize: '0.7rem', padding: '2px 8px' }}
                                        onClick={() => {
                                          setVideoLoadError(false);
                                          setActiveVideoSource(resolveProctoringMediaUrl(evt.evidenceSnapshot));
                                          setActiveVideoTitle(`15s Pre-Warning Proof: ${evt.title}`);
                                          setIsVideoPlaying(true);
                                        }}
                                      >
                                        <Play size={10} /> {_ts('play_in_main_screen_0dc2f4')}
                                      </button>
                                    </div>
                                    <video
                                      src={resolveProctoringMediaUrl(evt.evidenceSnapshot)}
                                      controls
                                      preload="metadata"
                                      style={{
                                        width: '100%',
                                        maxHeight: '260px',
                                        borderRadius: '6px',
                                        background: '#000',
                                        display: 'block',
                                      }}
                                    />
                                  </div>
                                )}

                                {/* Audio Evidence Player */}
                                {evt.evidenceSnapshot && isAudioEvidence && (
                                  <div style={{ marginTop: '4px', padding: '10px', background: 'rgba(0, 0, 0, 0.25)', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-subtle)' }}>
                                    <div style={{ fontSize: '0.74rem', color: '#93C5FD', marginBottom: '6px', fontWeight: 600 }}>
                                      {_ts('sustained_audio_speech_incident__075246')}
                                    </div>
                                    <audio src={resolveProctoringMediaUrl(evt.evidenceSnapshot)} controls style={{ width: '100%' }} />
                                  </div>
                                )}

                                {/* Static Snapshot Evidence */}
                                {evt.evidenceSnapshot && !isVideoEvidence && !isAudioEvidence && (
                                  <div style={{ marginTop: '4px', padding: '8px', background: 'rgba(0, 0, 0, 0.25)', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-subtle)' }}>
                                    <div style={{ fontSize: '0.72rem', color: '#94A3B8', marginBottom: '6px', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '5px' }}>
                                      <Camera size={13} color="#F59E0B" />
                                      {_ts('captured_ai_video_frame_evidence_7e2c99')}
                                    </div>
                                    <img
                                      src={evt.evidenceSnapshot}
                                      alt="Proctoring Incident Snapshot"
                                      style={{
                                        maxWidth: '340px',
                                        maxHeight: '200px',
                                        borderRadius: '4px',
                                        border: '1px solid rgba(255, 255, 255, 0.1)',
                                        display: 'block',
                                        objectFit: 'contain',
                                        background: '#000',
                                      }}
                                    />
                                  </div>
                                )}

                                {evt.studentExplanation && (
                                  <div
                                    style={{
                                      background: 'rgba(84, 71, 255, 0.08)',
                                      border: '1px solid rgba(84, 71, 255, 0.25)',
                                      padding: '8px 12px',
                                      borderRadius: 'var(--radius-sm)',
                                      fontSize: '0.78rem',
                                      marginTop: '2px',
                                    }}
                                  >
                                    <strong style={{ color: '#818CF8' }}>{_ts('student_context_note_04f61b')} </strong>
                                    "{evt.studentExplanation}"
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })()}

                {/* Student Appeal if submitted */}
                {selectedSession.studentAppeal && (
                  <div
                    style={{
                      background: 'rgba(37, 99, 235, 0.08)',
                      border: '1px solid rgba(59, 130, 246, 0.3)',
                      borderRadius: 'var(--radius-md)',
                      padding: '14px 18px',
                    }}
                  >
                    <div style={{ fontWeight: 700, fontSize: '0.88rem', color: '#3B82F6', marginBottom: '4px' }}>
                      {_ts('student_formal_appeal_explanatio_662579')}
                    </div>
                    <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--text-main)', lineHeight: 1.5 }}>
                      "{selectedSession.studentAppeal.explanation}"
                    </p>
                  </div>
                )}

                {/* Instructor Decision Form */}
                <form onSubmit={handleSaveDecision} style={{ marginTop: '10px' }}>
                  <h4 style={{ fontSize: '1rem', marginBottom: '8px', fontWeight: 800 }}>
                    {_ts('instructor_review_decision_verdi_dfa682')}
                  </h4>
                  <p className="text-secondary text-xs" style={{ marginBottom: '14px' }}>
                    {_ts('decisions_must_be_based_strictly_6457cc')}
                  </p>

                  {formError && (
                    <div
                      style={{
                        background: 'rgba(239, 68, 68, 0.1)',
                        border: '1px solid rgba(239, 68, 68, 0.4)',
                        borderRadius: 'var(--radius-md)',
                        padding: '10px 14px',
                        color: 'var(--danger)',
                        fontSize: '0.82rem',
                        marginBottom: '14px',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                      }}
                    >
                      <AlertCircle size={16} />
                      <span>{formError}</span>
                    </div>
                  )}

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '10px', marginBottom: '16px' }}>
                    {[
                      {
                        id: 'no_violation',
                        label: _ts('no_violation_established_dismiss_52ca5c'),
                        desc: 'Benign telemetry signal, external alert, false positive detection, or accidental movement with immediate recovery.',
                      },
                      {
                        id: 'technical_incident_accepted',
                        label: _ts('technical_incident_accepted_69d1bc'),
                        desc: 'Legitimate ISP network disconnection, power reboot, or hardware drop accepted with fair consideration.',
                      },
                      {
                        id: 'warning_issued',
                        label: _ts('advisory_warning_issued_9d5169'),
                        desc: 'Minor non-compliance noted. Formative guidance issued to student without academic grade penalty.',
                      },
                      {
                        id: 'further_review',
                        label: _ts('mark_for_investigation_escalated_2897e7'),
                        desc: 'Flagged for formal department or academic integrity review board audit.',
                      },
                      {
                        id: 'violation_confirmed',
                        label: _ts('exam_policy_violation_confirmed_ba1dbd'),
                        desc: 'Clear, substantiated unauthorized assistance or intentional circumventing of monitoring.',
                      },
                    ].map((opt) => (
                      <label
                        key={opt.id}
                        onClick={() => setSelectedOutcome(opt.id as any)}
                        style={{
                          padding: '12px 16px',
                          borderRadius: 'var(--radius-md)',
                          background: selectedOutcome === opt.id ? 'rgba(37, 99, 235, 0.12)' : 'var(--bg-input)',
                          border: selectedOutcome === opt.id ? '2px solid #2563EB' : '1px solid var(--border-subtle)',
                          display: 'flex',
                          alignItems: 'flex-start',
                          gap: '12px',
                          cursor: 'pointer',
                        }}
                      >
                        <input
                          type="radio"
                          name="outcome"
                          checked={selectedOutcome === opt.id}
                          onChange={() => { }}
                          style={{ accentColor: '#2563EB', marginTop: '2px' }}
                        />
                        <div>
                          <div style={{ fontWeight: 700, fontSize: '0.88rem', color: 'var(--text-main)' }}>
                            {opt.label}
                          </div>
                          <div className="text-muted text-xs" style={{ marginTop: '2px' }}>
                            {opt.desc}
                          </div>
                        </div>
                      </label>
                    ))}
                  </div>

                  <div style={{ marginBottom: '16px' }}>
                    <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, marginBottom: '6px' }}>
                      {_ts('instructor_explanatory_notes_fee_9c55eb')}
                    </label>
                    <textarea
                      value={instructorNotes}
                      onChange={(e) => setInstructorNotes(e.target.value)}
                      placeholder={_ts('provide_specific_notes_and_justi_2d4aca')}
                      rows={3}
                      style={{
                        width: '100%',
                        padding: '12px',
                        background: 'var(--bg-input)',
                        border: '1px solid var(--border-subtle)',
                        borderRadius: 'var(--radius-md)',
                        color: 'var(--text-main)',
                        fontSize: '0.85rem',
                      }}
                    />
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px' }}>
                    <button type="button" className="btn btn-secondary" onClick={() => setSelectedSession(null)}>
                      {_ts('cancel_ea4788')}
                    </button>
                    <button type="submit" className="btn btn-primary" style={{ fontWeight: 700 }}>
                      {_ts('record_official_decision_1b5bf0')}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </div>
        )
      }
    </div >
  );
};
