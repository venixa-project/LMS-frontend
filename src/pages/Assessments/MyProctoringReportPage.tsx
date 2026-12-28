import React, { useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useAuthStore } from '../../lib/store';
import { useProctoringStore } from '../../lib/proctoringStore';
import { useAssessmentStore } from '../../lib/assessmentStore';
import { ProctoringEvent, ProctoringSeverity, ProctoringSession } from '../../types';
import { buildFullUrl } from '../../lib/apiClient';
import {
  Shield, Clock, Calendar, CheckCircle2, AlertTriangle, AlertCircle,
  Info, ArrowLeft, Send, FileText, Monitor, Check, ExternalLink,
  MessageSquare, User, Eye, Sparkles, Video
} from 'lucide-react';
import { useTranslation } from 'react-i18next';

const resolveVideoProofUrl = (rawUrl?: string | null): string => {
  if (!rawUrl) return '';
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  // Rewrite legacy expiring S3 presigned URLs to the permanent backend S3 proxy endpoint
  if (/amazonaws\.com/i.test(trimmed)) {
    const match = trimmed.match(/amazonaws\.com\/(?:[^/]+\/)?((?:exam-verification|proctoring)\/[^?#]+)/i);
    if (match?.[1]) {
      return buildFullUrl(`/api/v1/storage/s3/${match[1]}`);
    }
  }
  return buildFullUrl(trimmed);
};

export const MyProctoringReportPage: React.FC = () => {
  const { t: _ts } = useTranslation('screens');
  const { user } = useAuthStore();
  const { sessionId } = useParams<{ sessionId: string }>();
  const {
    sessions,
    getSessionsForLearner,
    submitStudentExplanation,
    submitStudentAppeal,
    fetchMySessions,
  } = useProctoringStore();
  const { assessments, fetchAssessments } = useAssessmentStore();

  React.useEffect(() => {
    fetchMySessions();
    fetchAssessments();
  }, [fetchMySessions, fetchAssessments]);

  // Filter sessions for currently authenticated student
  const studentSessions = user
    ? (getSessionsForLearner(user.id).length > 0 ? getSessionsForLearner(user.id) : sessions)
    : sessions;
  const currentSession = sessionId
    ? sessions.find((s) => s.id === sessionId)
    : studentSessions[0] || sessions[0];

  // Selected session in case learner has multiple attempts
  const [activeSession, setActiveSession] = useState<ProctoringSession | undefined>(currentSession);

  React.useEffect(() => {
    if (!activeSession && currentSession) {
      setActiveSession(currentSession);
    }
  }, [currentSession, activeSession]);

  // Explanation submission form state
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [explanationText, setExplanationText] = useState('');
  const [appealText, setAppealText] = useState('');
  const [submissionSuccess, setSubmissionSuccess] = useState<string | null>(null);
  const [failedVideos, setFailedVideos] = useState<Record<string, boolean>>({});

  const displaySession = activeSession || currentSession;

  const handleExplanationSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!displaySession || !selectedEventId || !explanationText.trim()) return;

    submitStudentExplanation(displaySession.id, selectedEventId, explanationText.trim());
    setSubmissionSuccess('Your context and explanation have been attached to this event for instructor review.');
    setExplanationText('');
    setSelectedEventId(null);
    setTimeout(() => setSubmissionSuccess(null), 5000);
  };

  const handleAppealSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!displaySession || !appealText.trim()) return;

    submitStudentAppeal(displaySession.id, appealText.trim());
    setSubmissionSuccess('Formal explanation and appeal registered. Your instructor will review the telemetry.');
    setAppealText('');
    setTimeout(() => setSubmissionSuccess(null), 5000);
  };

  const isViolationEvent = (e: ProctoringEvent): boolean =>
    e.severity === 'critical' ||
    e.severity === 'warning' ||
    e.severity === 'review_required' ||
    e.category === 'warning_strike_video';

  const getOverallStatusBadge = (session: ProctoringSession) => {
    if (session.status === 'reviewed' && session.reviewDecision) {
      const outcome = session.reviewDecision.outcome;
      if (outcome === 'no_violation' || outcome === 'technical_incident_accepted') {
        return <span className="badge badge-active">{_ts('review_completed_bull_cleared_38ae93')}</span>;
      }
      if (outcome === 'warning_issued') {
        return <span className="badge badge-warning">{_ts('review_completed_bull_advisory_i_dde8db')}</span>;
      }
      return <span className="badge badge-failed">{_ts('policy_review_completed_4ee68c')}</span>;
    }

    if (session.studentAppeal && session.studentAppeal.status === 'pending') {
      return <span className="badge badge-primary">{_ts('explanation_submitted_bull_await_5f5bee')}</span>;
    }

    const violationEvents = session.events.filter(isViolationEvent);
    if (violationEvents.length === 0) {
      return <span className="badge badge-active">{_ts('no_anomalies_recorded_bull_clean_17961c')}</span>;
    }

    return <span className="badge badge-warning">{_ts('events_logged_bull_awaiting_revi_486629')}</span>;
  };

  const getSeverityBadge = (severity: ProctoringSeverity) => {
    switch (severity) {
      case 'critical':
        return <span className="badge badge-failed">{_ts('critical_interruption_f56007')}</span>;
      case 'warning':
        return <span className="badge badge-warning">{_ts('advisory_notice_13ad16')}</span>;
      case 'review_required':
        return <span className="badge badge-primary">{_ts('requires_review_fc685e')}</span>;
      case 'informational':
      default:
        return <span className="badge badge-secondary">{_ts('telemetry_info_f45970')}</span>;
    }
  };

  if (!displaySession) {
    const upcomingAssessment = assessments.find((a) => a.status === 'published');
    return (
      <div style={{ maxWidth: '800px', margin: '40px auto', textAlign: 'center' }}>
        <div className="card" style={{ padding: '40px', borderRadius: '20px' }}>
          <div
            style={{
              width: '64px',
              height: '64px',
              borderRadius: '50%',
              background: 'rgba(59, 130, 246, 0.12)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 20px',
            }}
          >
            <Shield size={36} color="#3B82F6" />
          </div>
          <h2 style={{ fontSize: '1.5rem', marginBottom: '8px', fontWeight: 800 }}>{_ts('no_proctoring_reports_found_efe0dd')}</h2>
          <p className="text-secondary text-sm" style={{ maxWidth: '520px', margin: '0 auto 24px', lineHeight: 1.6 }}>
            {_ts('you_haven_t_completed_any_procto_96a11c')}
          </p>

          {upcomingAssessment ? (
            <div
              style={{
                background: 'rgba(59, 130, 246, 0.08)',
                border: '1px solid rgba(59, 130, 246, 0.25)',
                borderRadius: '14px',
                padding: '16px 20px',
                marginBottom: '24px',
                textAlign: 'left',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '16px',
                flexWrap: 'wrap',
              }}
            >
              <div>
                <span
                  className="badge badge-primary"
                  style={{ fontSize: '0.65rem', marginBottom: '4px', textTransform: 'uppercase' }}
                >
                  {_ts('available_assessment_c79744')}
                </span>
                <div style={{ fontWeight: 700, fontSize: '1rem', color: 'var(--text-main)' }}>
                  {upcomingAssessment.title}
                </div>
                <div className="text-muted text-xs">
                  {_ts('duration_683115')} {upcomingAssessment.durationMinutes} {_ts('mins_bull_total_marks_875563')} {upcomingAssessment.totalMarks}
                </div>
              </div>
              <Link to={`/exam/${upcomingAssessment.id}`} className="btn btn-primary" style={{ gap: '8px' }}>
                <Shield size={16} /> {_ts('start_proctored_exam_69c41c')}
              </Link>
            </div>
          ) : (
            <Link to="/my-assessments" className="btn btn-primary" style={{ gap: '8px' }}>
              {_ts('browse_assessments_bc2916')}
            </Link>
          )}
        </div>
      </div>
    );
  }

  const eventsList = displaySession.events || [];
  const caughtEvents = eventsList.filter(isViolationEvent);
  const nonTimingCount = caughtEvents.length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      {/* Top Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '16px' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
            <Link to="/assessments" className="btn btn-ghost btn-sm" style={{ padding: '4px 8px' }}>
              <ArrowLeft size={16} />
            </Link>
            <h1 style={{ fontSize: '1.75rem', margin: 0, fontWeight: 800 }}>{_ts('my_proctoring_report_202f41')}</h1>
            <span className="badge badge-primary" style={{ textTransform: 'uppercase', fontSize: '0.7rem' }}>
              {_ts('veniguard_3287ef')}
            </span>
          </div>
          <p className="text-secondary text-sm">
            {_ts('explainable_telemetry_timeline_r_4227e0')}
          </p>
        </div>

        {/* Attempt Switcher if multiple */}
        {studentSessions.length > 1 && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span className="text-muted text-xs font-semibold">{_ts('select_session_bc17cd')}</span>
            <select
              value={displaySession.id}
              onChange={(e) => {
                const s = studentSessions.find((sess) => sess.id === e.target.value);
                if (s) setActiveSession(s);
              }}
              style={{
                background: 'var(--bg-input)',
                border: '1px solid var(--border-subtle)',
                color: 'var(--text-main)',
                padding: '6px 12px',
                borderRadius: 'var(--radius-md)',
                fontSize: '0.85rem',
              }}
            >
              {studentSessions.map((sess) => (
                <option key={sess.id} value={sess.id}>
                  {sess.assessmentTitle} ({new Date(sess.startedAt).toLocaleDateString()})
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Fairness & Transparency Principle Banner */}
      <div
        style={{
          background: 'rgba(37, 99, 235, 0.08)',
          border: '1px solid rgba(59, 130, 246, 0.25)',
          borderRadius: 'var(--radius-lg)',
          padding: '16px 20px',
          display: 'flex',
          alignItems: 'flex-start',
          gap: '14px',
        }}
      >
        <Shield size={24} color="#3B82F6" style={{ marginTop: '2px', flexShrink: 0 }} />
        <div>
          <div style={{ fontWeight: 700, fontSize: '0.95rem', color: 'var(--text-main)', marginBottom: '4px' }}>
            {_ts('explainable_proctoring_fair_revi_8e31a4')}
          </div>
          <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
            {_ts('veniguard_never_labels_a_student_75bd9d')}
          </p>
        </div>
      </div>

      {/* Submission Success Toast */}
      {submissionSuccess && (
        <div
          style={{
            background: 'rgba(16, 185, 129, 0.15)',
            border: '1px solid rgba(16, 185, 129, 0.4)',
            borderRadius: 'var(--radius-md)',
            padding: '12px 16px',
            color: 'var(--success)',
            fontSize: '0.85rem',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            fontWeight: 600,
          }}
        >
          <CheckCircle2 size={18} />
          <span>{submissionSuccess}</span>
        </div>
      )}

      {/* Session Metadata Card */}
      <div className="card" style={{ padding: '24px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '16px', marginBottom: '20px' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <h2 style={{ fontSize: '1.3rem', margin: 0, fontWeight: 700 }}>{displaySession.assessmentTitle}</h2>
              {getOverallStatusBadge(displaySession)}
            </div>
            <div className="text-muted text-xs" style={{ marginTop: '4px' }}>
              {_ts('session_id_080021')} <code style={{ color: '#818CF8' }}>{displaySession.id}</code> {_ts('bull_policy_a8fd42')} {displaySession.policy.name} ({displaySession.policy.level})
            </div>
          </div>

          <div style={{ textAlign: 'right' }}>
            <div className="text-muted text-xs">{_ts('date_of_assessment_4ce4d7')}</div>
            <div style={{ fontWeight: 700, fontSize: '0.95rem' }}>
              {new Date(displaySession.startedAt).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })} {_ts('at_7d0db3')}{' '}
              {new Date(displaySession.startedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </div>
          </div>
        </div>

        {/* 4 Stat Boxes */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
            gap: '14px',
            background: 'var(--bg-input)',
            padding: '16px',
            borderRadius: 'var(--radius-md)',
            border: '1px solid var(--border-subtle)',
          }}
        >
          <div>
            <div className="text-muted text-xs font-semibold">{_ts('active_monitoring_03930b')}</div>
            <div style={{ fontWeight: 700, fontSize: '0.9rem', color: '#3B82F6', marginTop: '4px' }}>
              {displaySession.policy.requireScreenShare ? _ts('screen_stream_active_745101') : _ts('basic_timer_7040f6')}
            </div>
          </div>
          <div>
            <div className="text-muted text-xs font-semibold">{_ts('duration_logged_388cbf')}</div>
            <div style={{ fontWeight: 700, fontSize: '0.9rem', marginTop: '4px' }}>
              {displaySession.totalDurationSeconds
                ? `${Math.round(displaySession.totalDurationSeconds / 60)} Mins`
                : _ts('completed_07ca50')}
            </div>
          </div>
          <div>
            <div className="text-muted text-xs font-semibold">{_ts('telemetry_anomalies_bda1a2')}</div>
            <div
              style={{
                fontWeight: 700,
                fontSize: '0.9rem',
                color: nonTimingCount === 0 ? 'var(--success)' : 'var(--warning)',
                marginTop: '4px',
              }}
            >
              {nonTimingCount === 0 ? '0 (Clean Session)' : `${nonTimingCount} Event(s) Logged`}
            </div>
          </div>
          <div>
            <div className="text-muted text-xs font-semibold">{_ts('data_retention_fd8da5')}</div>
            <div style={{ fontWeight: 700, fontSize: '0.9rem', marginTop: '4px' }}>
              {_ts('purges_in_79e7a2')} {displaySession.policy.retentionDays} {_ts('days_e807d3')}
            </div>
          </div>
          <div>
            <div className="text-muted text-xs font-semibold">{_ts('video_conference_669d00')}</div>
            <div style={{ fontWeight: 700, fontSize: '0.85rem', color: '#10B981', marginTop: '4px' }}>
              {displaySession.jitsiRoomName ? _ts('google_meet_connected_d8321d') : _ts('google_meet_bridge_49f434')}
            </div>
          </div>
        </div>
      </div>

      {/* Instructor Decision Banner if Reviewed */}
      {displaySession.reviewDecision && (
        <div
          className="card"
          style={{
            padding: '20px 24px',
            border: '1px solid rgba(16, 185, 129, 0.4)',
            background: 'linear-gradient(135deg, rgba(16, 185, 129, 0.08) 0%, rgba(37, 99, 235, 0.05) 100%)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '8px' }}>
            <CheckCircle2 size={20} color="var(--success)" />
            <h3 style={{ fontSize: '1.05rem', margin: 0, fontWeight: 700 }}>
              {_ts('official_instructor_review_outco_3a2d1f')}
            </h3>
            <span className="badge badge-active" style={{ textTransform: 'capitalize' }}>
              {displaySession.reviewDecision.outcome.replace(/_/g, ' ')}
            </span>
          </div>

          <p style={{ margin: '0 0 10px 0', fontSize: '0.88rem', color: 'var(--text-main)', lineHeight: 1.5 }}>
            "{displaySession.reviewDecision.explanation}"
          </p>

          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
            {_ts('reviewed_by_99b400')} <strong>{displaySession.reviewDecision.reviewerName}</strong> {_ts('on_ed2b5c')}{' '}
            {new Date(displaySession.reviewDecision.timestamp).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}
          </div>
        </div>
      )}

      {/* 3-Warning Strikes & 10-Second Incident Video Evidence Section */}
      {(() => {
        const warningStrikeEvents = (displaySession.events || []).filter(
          (e) => e.category === 'warning_strike_video' || (e.title && e.title.includes('Warning Strike'))
        );

        const getStrikeData = (strikeNum: number) => {
          const matchingEvt = warningStrikeEvents.find(
            (e) => e.title?.includes(`Strike ${strikeNum}`) || e.title?.includes(`Warning ${strikeNum}`) || e.description?.includes(`strike #${strikeNum}`)
          );
          if (matchingEvt) {
            return {
              strikeNum,
              title: matchingEvt.title,
              reason: matchingEvt.title.replace(/^Warning Strike \d+ of \d+:\s*/, '').replace(/\(10s Video Proof\)/, '').trim(),
              description: matchingEvt.description,
              timestamp: matchingEvt.timestamp,
              videoUrl: matchingEvt.evidenceSnapshot
                ? resolveVideoProofUrl(matchingEvt.evidenceSnapshot)
                : buildFullUrl(`/storage/proctoring/${displaySession.id}/warning-videos/warning_strike_${strikeNum}.webm`),
              occurred: true,
            };
          }
          const matchingWarn = ((displaySession as any).warnings || []).find((w: any, idx: number) => idx + 1 === strikeNum);
          if (matchingWarn) {
            return {
              strikeNum,
              title: `Warning Strike ${strikeNum} of 3`,
              reason: matchingWarn.reason || matchingWarn.message,
              description: matchingWarn.message,
              timestamp: matchingWarn.sentAt,
              videoUrl: buildFullUrl(`/storage/proctoring/${displaySession.id}/warning-videos/warning_strike_${strikeNum}.webm`),
              occurred: true,
            };
          }
          return {
            strikeNum,
            title: `Strike ${strikeNum} of 3`,
            reason: 'No Violation Recorded',
            description: _ts('candidate_remained_in_full_compl_96ec73'),
            timestamp: null,
            videoUrl: null,
            occurred: false,
          };
        };

        const strike1 = getStrikeData(1);
        const strike2 = getStrikeData(2);
        const strike3 = getStrikeData(3);

        return (
          <div className="card" style={{ padding: '24px', marginBottom: '24px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px', marginBottom: '16px' }}>
              <div>
                <h3 style={{ fontSize: '1.15rem', fontWeight: 800, margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Video size={20} color="#F59E0B" /> {_ts('proctoring_warning_strikes_10_se_598b5c')}
                </h3>
                <p className="text-secondary text-xs" style={{ margin: '4px 0 0 0' }}>
                  {_ts('every_student_is_allowed_up_to_3_4e8f89')}
                </p>
              </div>
              <span className="badge badge-secondary" style={{ fontWeight: 700 }}>
                {_ts('strict_3_warning_rule_45fd86')}
              </span>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '16px' }}>
              {[strike1, strike2, strike3].map((strike) => (
                <div
                  key={strike.strikeNum}
                  style={{
                    background: strike.occurred ? 'rgba(239, 68, 68, 0.05)' : 'rgba(16, 185, 129, 0.05)',
                    border: strike.occurred ? '1px solid rgba(239, 68, 68, 0.35)' : '1px solid rgba(16, 185, 129, 0.25)',
                    borderRadius: '12px',
                    padding: '16px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '10px',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span
                      style={{
                        fontSize: '0.74rem',
                        fontWeight: 800,
                        padding: '3px 8px',
                        borderRadius: '6px',
                        background: strike.occurred ? (strike.strikeNum >= 3 ? '#ef4444' : '#f59e0b') : '#10b981',
                        color: '#fff',
                      }}
                    >
                      {strike.occurred ? `Warning Strike ${strike.strikeNum} of 3` : `Strike ${strike.strikeNum} of 3 • Clean`}
                    </span>
                    {strike.timestamp && (
                      <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                        {new Date(strike.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                      </span>
                    )}
                  </div>

                  <div>
                    <strong style={{ fontSize: '0.9rem', color: strike.occurred ? '#ef4444' : 'var(--success)' }}>
                      {strike.reason}
                    </strong>
                    <p style={{ margin: '4px 0 0 0', fontSize: '0.78rem', color: 'var(--text-secondary)', lineHeight: 1.4 }}>
                      {strike.description}
                    </p>
                  </div>

                  {/* 10-Second Video Player Proof */}
                  {strike.occurred && strike.videoUrl ? (
                    <div style={{ marginTop: 'auto' }}>
                      <div style={{ fontSize: '0.72rem', color: '#94a3b8', marginBottom: '6px', display: 'flex', alignItems: 'center', gap: '4px', fontWeight: 600 }}>
                        <Video size={13} color="#ef4444" /> 10-Second Incident Video Evidence:
                      </div>
                      {failedVideos[`strike-${strike.strikeNum}`] ? (
                        <div
                          style={{
                            padding: '20px 12px',
                            textAlign: 'center',
                            background: 'rgba(15, 23, 42, 0.5)',
                            borderRadius: '8px',
                            border: '1px dashed rgba(239, 68, 68, 0.35)',
                            color: 'var(--text-muted)',
                            fontSize: '0.78rem',
                          }}
                        >
                          {_ts('incident_video_clip_unavailable__0c48f2')}
                        </div>
                      ) : (
                        <video
                          controls
                          playsInline
                          preload="metadata"
                          style={{
                            width: '100%',
                            maxHeight: '190px',
                            background: '#000',
                            borderRadius: '8px',
                            border: '1px solid #334155',
                          }}
                          src={strike.videoUrl}
                          onError={() =>
                            setFailedVideos((prev) => ({
                              ...prev,
                              [`strike-${strike.strikeNum}`]: true,
                            }))
                          }
                        >
                          {_ts('your_browser_does_not_support_ht_ae2820')}
                        </video>
                      )}
                    </div>
                  ) : (
                    <div
                      style={{
                        marginTop: 'auto',
                        padding: '24px 12px',
                        textAlign: 'center',
                        background: 'rgba(255,255,255,0.02)',
                        borderRadius: '8px',
                        border: '1px dashed rgba(16, 185, 129, 0.2)',
                        color: 'var(--success)',
                        fontSize: '0.8rem',
                        fontWeight: 600,
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        gap: '6px',
                      }}
                    >
                      <CheckCircle2 size={24} />
                      {_ts('no_violation_recorded_bbaeb0')}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        );
      })()}

      {/* Event Timeline */}
      <div className="card" style={{ padding: '24px' }}>
        <h3 style={{ fontSize: '1.15rem', marginBottom: '16px', fontWeight: 700 }}>
          {_ts('detailed_telemetry_event_timelin_5d85de')}
        </h3>

        {caughtEvents.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '30px', color: 'var(--text-muted)' }}>
            No violations or suspicious events recorded — full compliance maintained.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {caughtEvents.map((evt, index) => {
              const isSelectedForExplanation = selectedEventId === evt.id;

              return (
                <div
                  key={evt.id}
                  style={{
                    background: 'var(--bg-input)',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: 'var(--radius-md)',
                    padding: '16px 20px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '10px',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <span className="badge badge-secondary" style={{ fontFamily: 'monospace', fontSize: '0.72rem' }}>
                        +{evt.relativeSeconds}s
                      </span>
                      <strong style={{ fontSize: '0.92rem', color: 'var(--text-main)' }}>{evt.title}</strong>
                      {getSeverityBadge(evt.severity)}
                    </div>

                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                      {new Date(evt.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                    </div>
                  </div>

                  <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                    {evt.description}
                  </p>

                  {/* Technical Metadata if present */}
                  {evt.technicalMetadata && Object.keys(evt.technicalMetadata).length > 0 && (
                    <div
                      style={{
                        background: 'rgba(0,0,0,0.2)',
                        padding: '6px 12px',
                        borderRadius: 'var(--radius-sm)',
                        fontSize: '0.72rem',
                        color: 'var(--text-muted)',
                        fontFamily: 'monospace',
                      }}
                    >
                      {_ts('metadata_98852c')} {JSON.stringify(evt.technicalMetadata)}
                    </div>
                  )}

                  {/* Evidence Media if present (Native Video or Audio Player - NO BLACK PHOTO) */}
                  {evt.evidenceSnapshot && (
                    <div style={{ marginTop: '8px' }}>
                      <div className="text-muted text-xs" style={{ marginBottom: '4px', fontWeight: 600 }}>
                        {evt.evidenceSnapshot.includes('.webm') || evt.evidenceSnapshot.includes('.mp4') ? '10-Second Recorded Video Evidence:' : _ts('recorded_media_evidence_6d925f')}
                      </div>
                      {evt.evidenceSnapshot.includes('.webm') || evt.evidenceSnapshot.includes('.mp4') ? (
                        <video
                          controls
                          playsInline
                          preload="metadata"
                          style={{
                            maxWidth: '440px',
                            width: '100%',
                            maxHeight: '220px',
                            background: '#000',
                            borderRadius: '8px',
                            border: '1px solid var(--border-subtle)',
                          }}
                          src={resolveVideoProofUrl(evt.evidenceSnapshot)}
                        />
                      ) : evt.evidenceSnapshot.includes('audio-incident') ? (
                        <audio
                          controls
                          style={{ width: '100%', maxWidth: '400px' }}
                          src={resolveVideoProofUrl(evt.evidenceSnapshot)}
                        />
                      ) : null}
                    </div>
                  )}

                  {/* Student Submitted Explanation */}
                  {evt.studentExplanation && (
                    <div
                      style={{
                        background: 'rgba(84, 71, 255, 0.08)',
                        border: '1px solid rgba(84, 71, 255, 0.25)',
                        padding: '10px 14px',
                        borderRadius: 'var(--radius-sm)',
                        fontSize: '0.8rem',
                      }}
                    >
                      <strong style={{ color: '#818CF8' }}>{_ts('your_context_note_fcac81')} </strong>
                      <span style={{ color: 'var(--text-main)' }}>{evt.studentExplanation}</span>
                      <div className="text-muted text-xs" style={{ marginTop: '4px' }}>
                        {_ts('submitted_5c835c')} {new Date(evt.studentExplanationSubmittedAt || evt.timestamp).toLocaleString()}
                      </div>
                    </div>
                  )}

                  {/* Provide Context Action for non-timing events */}
                  {evt.category !== 'timing_event' && !evt.studentExplanation && (
                    <div style={{ marginTop: '4px' }}>
                      {!isSelectedForExplanation ? (
                        <button
                          className="btn btn-secondary btn-sm"
                          onClick={() => {
                            setSelectedEventId(evt.id);
                            setExplanationText('');
                          }}
                          style={{ fontSize: '0.75rem', gap: '6px' }}
                        >
                          <MessageSquare size={13} /> {_ts('add_explanation_for_instructor_9a43fe')}
                        </button>
                      ) : (
                        <form onSubmit={handleExplanationSubmit} style={{ marginTop: '8px' }}>
                          <div style={{ fontSize: '0.78rem', fontWeight: 600, marginBottom: '6px', color: 'var(--text-main)' }}>
                            {_ts('explain_what_happened_during_thi_8b123d')}
                          </div>
                          <textarea
                            value={explanationText}
                            onChange={(e) => setExplanationText(e.target.value)}
                            placeholder={_ts('e_g_windows_update_notification__a8c994')}
                            rows={3}
                            style={{
                              width: '100%',
                              padding: '10px',
                              background: 'var(--bg-app)',
                              border: '1px solid var(--border-subtle)',
                              borderRadius: 'var(--radius-md)',
                              color: 'var(--text-main)',
                              fontSize: '0.82rem',
                              marginBottom: '8px',
                            }}
                            required
                          />
                          <div style={{ display: 'flex', gap: '8px' }}>
                            <button type="submit" className="btn btn-primary btn-sm" style={{ gap: '6px' }}>
                              <Send size={12} /> {_ts('submit_explanation_c38f20')}
                            </button>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => setSelectedEventId(null)}
                            >
                              {_ts('cancel_ea4788')}
                            </button>
                          </div>
                        </form>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* General Student Appeal / Review Request Form */}
      <div className="card" style={{ padding: '24px' }}>
        <h3 style={{ fontSize: '1.15rem', marginBottom: '8px', fontWeight: 700 }}>
          {_ts('overall_session_explanation_appe_021a60')}
        </h3>
        <p className="text-secondary text-sm" style={{ marginBottom: '16px' }}>
          {_ts('if_you_experienced_hardware_disr_cc8e64')}
        </p>

        {displaySession.studentAppeal ? (
          <div
            style={{
              background: 'rgba(84, 71, 255, 0.08)',
              border: '1px solid rgba(84, 71, 255, 0.25)',
              padding: '16px',
              borderRadius: 'var(--radius-md)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
              <strong style={{ color: '#818CF8', fontSize: '0.85rem' }}>{_ts('your_registered_appeal_928786')}</strong>
              <span className={`badge ${displaySession.studentAppeal.status === 'reviewed' ? 'badge-active' : 'badge-warning'}`}>
                {displaySession.studentAppeal.status === 'reviewed' ? _ts('reviewed_by_faculty_c24037') : _ts('under_review_e1521f')}
              </span>
            </div>
            <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--text-main)', lineHeight: 1.5 }}>
              "{displaySession.studentAppeal.explanation}"
            </p>
            <div className="text-muted text-xs" style={{ marginTop: '6px' }}>
              {_ts('submitted_on_08347d')} {new Date(displaySession.studentAppeal.submittedAt).toLocaleString()}
            </div>
          </div>
        ) : (
          <form onSubmit={handleAppealSubmit}>
            <textarea
              value={appealText}
              onChange={(e) => setAppealText(e.target.value)}
              placeholder={_ts('describe_any_technical_hardware__72e233')}
              rows={4}
              style={{
                width: '100%',
                padding: '12px',
                background: 'var(--bg-input)',
                border: '1px solid var(--border-subtle)',
                borderRadius: 'var(--radius-md)',
                color: 'var(--text-main)',
                fontSize: '0.85rem',
                marginBottom: '14px',
              }}
              required
            />
            <button type="submit" className="btn btn-primary" style={{ gap: '8px', fontWeight: 700 }}>
              <Send size={15} /> {_ts('submit_formal_explanation_to_fac_70da1c')}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
