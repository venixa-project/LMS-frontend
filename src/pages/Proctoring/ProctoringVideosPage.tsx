import React, { useState, useEffect, useMemo } from 'react';
import {
  Video, AlertTriangle, Trash2, Download,
  RefreshCw, Clock, Eye, Play,
  Copy, Check, X, ChevronDown, ChevronRight,
  ClipboardCheck, Calendar, BookOpen, User
} from 'lucide-react';
import { apiClient, buildFullUrl } from '../../lib/apiClient';
import { LiveProctoringWall } from './components/LiveProctoringWall';
import { useTranslation } from 'react-i18next';

export interface ProctoringRecording {
  id: string;
  tenantId: string;
  sessionId: string;
  attemptId?: string | null;
  studentId: string | null;
  studentName?: string | null;
  studentRollNo?: string | null;
  studentEmail?: string | null;
  courseId?: string | null;
  courseTitle?: string | null;
  assessmentId: string;
  assessmentTitle?: string | null;
  recordingType: 'full_session' | 'strike_video' | 'incident_clip' | 'proctoring_wall';
  strikeNumber?: number | null;
  s3Key: string;
  s3Bucket: string;
  videoUrl: string;
  fileSizeBytes: number;
  durationSeconds: number;
  mimeType: string;
  status: 'active' | 'expired' | 'deleted';
  recordedAt: string;
  expiresAt: string;
  deletedAt?: string | null;
  metadata?: any;
}

export const ProctoringVideosPage: React.FC = () => {
  const { t: _ts } = useTranslation('screens');
  const [recordings, setRecordings] = useState<ProctoringRecording[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 100, totalPages: 1 });
  const [selectedAssessmentId, setSelectedAssessmentId] = useState<string>('all');
  const [expandedAssessments, setExpandedAssessments] = useState<Record<string, boolean>>({});

  // Active Video Modal
  const [selectedVideo, setSelectedVideo] = useState<ProctoringRecording | null>(null);
  const [useProxyFallback, setUseProxyFallback] = useState<boolean>(false);
  const [videoPlaybackError, setVideoPlaybackError] = useState<string | null>(null);
  const [activeSectionTab, setActiveSectionTab] = useState<'assessments' | 'proctoring_wall'>('assessments');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    setUseProxyFallback(false);
    setVideoPlaybackError(null);
  }, [selectedVideo?.id]);

  // Delete Confirmation Modal
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);

  // Fetch recordings
  const fetchData = async (requestedPage: number) => {
    setLoading(true);
    setLoadError(null);
    try {
      const recRes = await apiClient.get<{
        recordings: ProctoringRecording[];
        pagination: { total: number; page: number; limit: number; totalPages: number };
      }>(`/proctoring/recordings?page=${requestedPage}&limit=100`);
      if (recRes.data) {
        setRecordings(recRes.data.recordings || []);
        setPagination(recRes.data.pagination || { total: 0, page: requestedPage, limit: 100, totalPages: 1 });
      }
    } catch (err: any) {
      console.error('Failed to load proctoring videos:', err);
      setLoadError(err?.message || 'Could not load proctoring recordings.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData(page);
  }, [page]);

  // Format bytes helper
  const formatBytes = (bytes: number) => {
    if (!bytes || bytes <= 0) return '0 MB';
    const mb = bytes / (1024 * 1024);
    if (mb >= 1024) {
      return `${(mb / 1024).toFixed(2)} GB`;
    }
    return `${mb.toFixed(2)} MB`;
  };

  // Format date and time
  const formatDateTime = (dateStr: string) => {
    if (!dateStr) return '';
    const date = new Date(dateStr);
    return date.toLocaleString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    });
  };

  // Group all recordings by Assessment / Quiz name
  const assessmentGroups = useMemo(() => {
    // Sort all recordings strictly date and time wise (newest first)
    const sorted = [...recordings].sort(
      (a, b) => new Date(b.recordedAt).getTime() - new Date(a.recordedAt).getTime()
    );

    const map = new Map<string, {
      assessmentId: string;
      assessmentTitle: string;
      courseTitle: string;
      recordings: ProctoringRecording[];
      latestDate: string;
    }>();

    for (const rec of sorted) {
      const key = rec.assessmentId || rec.assessmentTitle || 'unassigned';
      if (!map.has(key)) {
        map.set(key, {
          assessmentId: rec.assessmentId,
          assessmentTitle: rec.assessmentTitle || 'General Assessment / Quiz',
          courseTitle: rec.courseTitle || 'Curriculum Course',
          recordings: [],
          latestDate: rec.recordedAt,
        });
      }
      map.get(key)!.recordings.push(rec);
    }

    return Array.from(map.values());
  }, [recordings]);

  // Expand all by default when loaded
  useEffect(() => {
    if (assessmentGroups.length > 0) {
      const initial: Record<string, boolean> = {};
      assessmentGroups.forEach((group) => {
        initial[group.assessmentId] = true;
      });
      setExpandedAssessments(initial);
    }
  }, [assessmentGroups]);

  // Toggle single assessment accordion
  const toggleAssessment = (assessmentId: string) => {
    setExpandedAssessments((prev) => ({
      ...prev,
      [assessmentId]: !prev[assessmentId],
    }));
  };

  // Delete individual video
  const handleDeleteVideo = async () => {
    if (!deletingId) return;
    setIsDeleting(true);
    try {
      await apiClient.delete(`/proctoring/recordings/${deletingId}`);
      setRecordings((prev) => prev.filter((r) => r.id !== deletingId));
      const total = Math.max(0, pagination.total - 1);
      const totalPages = Math.max(1, Math.ceil(total / pagination.limit));
      const targetPage = Math.min(page, totalPages);
      setPagination((prev) => ({ ...prev, total, totalPages, page: targetPage }));
      if (selectedVideo?.id === deletingId) {
        setSelectedVideo(null);
      }
      setDeletingId(null);
      if (targetPage !== page) {
        setPage(targetPage);
      } else {
        await fetchData(targetPage);
      }
    } catch (err: any) {
      alert(`Could not delete recording: ${err?.message || 'Unknown error'}`);
    } finally {
      setIsDeleting(false);
    }
  };

  // Copy S3 URI
  const handleCopy = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(id);
    setTimeout(() => setCopiedKey(null), 2500);
  };

  // Filter groups if a specific assessment tab is clicked
  const visibleGroups = useMemo(() => {
    if (selectedAssessmentId === 'all') return assessmentGroups;
    return assessmentGroups.filter((g) => g.assessmentId === selectedAssessmentId);
  }, [assessmentGroups, selectedAssessmentId]);

  return (
    <div className="page-body" style={{ padding: '24px 32px' }}>
      {/* Page Header */}
      <div style={{ marginBottom: '24px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
          <span className="badge badge-primary">{_ts('assessments_evaluation_76c849')}</span>
          <span className="badge badge-info">{pagination.total} {_ts('total_recordings_206f92')}</span>
        </div>
        <h1 style={{ fontSize: '1.75rem', margin: 0, fontWeight: 800, color: 'var(--text-main)', letterSpacing: '-0.02em' }}>
          {_ts('proctoring_videos_6e2f14')}
        </h1>
        <p className="text-secondary text-sm" style={{ margin: '4px 0 0 0' }}>
          {_ts('all_exam_and_quiz_proctoring_rec_40a413')}
        </p>
      </div>

      {/* Top-Level Section Tabs: Assessment | Proctoring Wall */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '20px', borderBottom: '1px solid var(--border-subtle)', paddingBottom: '12px' }}>
        <button
          type="button"
          onClick={() => setActiveSectionTab('assessments')}
          className={`btn btn-sm ${activeSectionTab === 'assessments' ? 'btn-primary' : 'btn-secondary'}`}
          style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
        >
          <ClipboardCheck size={14} />
          {_ts('assessment_83f04b')}{recordings.filter((r) => r.recordingType !== 'proctoring_wall').length})
        </button>
        <button
          type="button"
          onClick={() => setActiveSectionTab('proctoring_wall')}
          className={`btn btn-sm ${activeSectionTab === 'proctoring_wall' ? 'btn-primary' : 'btn-secondary'}`}
          style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
        >
          <Video size={14} />
          {_ts('proctoring_wall_8b654f')}{recordings.filter((r) => r.recordingType === 'proctoring_wall').length})
        </button>
      </div>

      {activeSectionTab === 'proctoring_wall' ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
          <LiveProctoringWall assessmentId={selectedAssessmentId || 'all'} />

          <div className="card" style={{ padding: '20px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-main)' }}>
                  {_ts('saved_proctoring_wall_recordings_d4451a')}
                </h3>
                <p className="text-muted text-xs" style={{ margin: '2px 0 0 0' }}>
                  {_ts('automatically_recorded_whenever__efe841')}
                </p>
              </div>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => window.location.reload()}>
                <RefreshCw size={13} /> {_ts('refresh_63a6a8')}
              </button>
            </div>

            {recordings.filter((r) => r.recordingType === 'proctoring_wall').length === 0 ? (
              <div style={{ textAlign: 'center', padding: '28px', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                {_ts('no_proctoring_wall_recordings_sa_402e75')}
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                {Object.entries(
                  recordings
                    .filter((r) => r.recordingType === 'proctoring_wall')
                    .reduce<Record<string, { title: string; items: ProctoringRecording[] }>>((acc, rec) => {
                      const key = rec.assessmentId || rec.assessmentTitle || 'general';
                      if (!acc[key]) {
                        acc[key] = { title: rec.assessmentTitle || 'Live Proctoring Wall Session', items: [] };
                      }
                      acc[key].items.push(rec);
                      return acc;
                    }, {})
                ).map(([folderKey, folder]) => (
                  <div
                    key={folderKey}
                    style={{
                      borderRadius: '12px',
                      border: '1px solid var(--border-subtle)',
                      background: 'var(--bg-surface)',
                      overflow: 'hidden',
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '12px 16px',
                        background: 'var(--bg-card)',
                        borderBottom: '1px solid var(--border-subtle)',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <ClipboardCheck size={16} color="var(--primary)" />
                        <span style={{ fontWeight: 700, fontSize: '0.95rem', color: 'var(--text-main)' }}>
                          {folder.title}
                        </span>
                      </div>
                      <span className="badge badge-info">
                        {folder.items.length} {folder.items.length === 1 ? _ts('recording_c5564d') : _ts('recordings_14ecf0')}
                      </span>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', padding: '12px' }}>
                      {folder.items.map((rec) => (
                        <div
                          key={rec.id}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: '12px',
                            padding: '10px 14px',
                            borderRadius: '10px',
                            border: '1px solid var(--border-subtle)',
                            background: 'var(--bg-card)',
                            flexWrap: 'wrap',
                          }}
                        >
                          <div>
                            <div style={{ fontWeight: 600, fontSize: '0.88rem', color: 'var(--text-main)' }}>
                              {_ts('proctoring_wall_recording_bc835c')}
                            </div>
                            <div className="text-muted text-xs" style={{ marginTop: '2px' }}>
                              {formatDateTime(rec.recordedAt)} • {rec.durationSeconds ? `${rec.durationSeconds}s` : _ts('recorded_5b6352')}
                            </div>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              onClick={() => setSelectedVideo(rec)}
                            >
                              <Play size={13} /> {_ts('watch_recording_c7ffd5')}
                            </button>
                            <a
                              href={buildFullUrl(rec.videoUrl)}
                              download
                              target="_blank"
                              rel="noreferrer"
                              className="btn btn-secondary btn-sm"
                              title={_ts('download_recording_d25366')}
                            >
                              <Download size={13} />
                            </a>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => setDeletingId(rec.id)}
                              title={_ts('delete_recording_7633e9')}
                            >
                              <Trash2 size={13} color="var(--danger)" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : (
        <>
      {/* Assessments & Quizzes Selector Navigation */}
      {assessmentGroups.length > 0 && (
        <div style={{ marginBottom: '24px' }}>
          <div style={{ fontSize: '0.8rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: '10px', letterSpacing: '0.05em' }}>
            {_ts('select_assessment_quiz_6dbbc0')}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            {/* "All Assessments" Button */}
            <button
              onClick={() => setSelectedAssessmentId('all')}
              className={`btn btn-sm ${selectedAssessmentId === 'all' ? 'btn-primary' : 'btn-secondary'}`}
              style={{ display: 'flex', alignItems: 'center', gap: '6px', borderRadius: 'var(--radius-full)' }}
            >
              <ClipboardCheck size={14} />
              {_ts('all_assessments_6456de')}{pagination.total})
            </button>

            {/* Individual Assessment Buttons */}
            {assessmentGroups.map((group) => {
              const isSelected = selectedAssessmentId === group.assessmentId;
              return (
                <button
                  key={group.assessmentId}
                  onClick={() => setSelectedAssessmentId(group.assessmentId)}
                  className={`btn btn-sm ${isSelected ? 'btn-primary' : 'btn-secondary'}`}
                  style={{ display: 'flex', alignItems: 'center', gap: '6px', borderRadius: 'var(--radius-full)' }}
                >
                  <Video size={14} />
                  <span>{group.assessmentTitle}</span>
                  <span style={{
                    background: isSelected ? 'rgba(255,255,255,0.25)' : 'var(--bg-card-subtle)',
                    padding: '1px 6px',
                    borderRadius: '10px',
                    fontSize: '0.72rem',
                    fontWeight: 700
                  }}>
                    {group.recordings.length}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Content Area */}
      {loading ? (
        <div className="card" style={{ padding: '60px 20px', textAlign: 'center' }}>
          <RefreshCw size={28} className="animate-spin" style={{ color: 'var(--primary)', margin: '0 auto 12px' }} />
          <div className="text-secondary text-sm">{_ts('loading_proctoring_recordings_725cf1')}</div>
        </div>
      ) : loadError ? (
        <div className="card" role="alert" style={{ padding: '40px 24px', textAlign: 'center' }}>
          <div className="text-secondary text-sm" style={{ marginBottom: '12px' }}>{loadError}</div>
          <button className="btn btn-secondary btn-sm" onClick={() => fetchData(page)}>
            <RefreshCw size={14} /> {_ts('retry_6327b4')}
          </button>
        </div>
      ) : pagination.total === 0 ? (
        <div className="card" style={{ padding: '60px 24px', textAlign: 'center' }}>
          <div style={{ width: '56px', height: '56px', borderRadius: '50%', background: 'rgba(99, 102, 241, 0.1)', color: 'var(--primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px' }}>
            <Video size={28} />
          </div>
          <h3 style={{ fontSize: '1.15rem', fontWeight: 700, margin: '0 0 6px', color: 'var(--text-main)' }}>
            {_ts('no_proctoring_recordings_yet_40733a')}
          </h3>
          <p className="text-secondary text-sm" style={{ maxWidth: '440px', margin: '0 auto', lineHeight: 1.5 }}>
            {_ts('when_students_take_exams_and_war_b31379')}
          </p>
        </div>
      ) : recordings.length === 0 ? (
        <div className="card" style={{ padding: '40px 24px', textAlign: 'center' }}>
          <div className="text-secondary text-sm">{_ts('no_recordings_on_this_page_c80218')}</div>
        </div>
      ) : (
        /* Grouped Assessments & Quizzes */
        <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
          {visibleGroups.map((group) => {
            const isExpanded = expandedAssessments[group.assessmentId] !== false;

            return (
              <div
                key={group.assessmentId}
                className="card"
                style={{ padding: 0, overflow: 'hidden' }}
              >
                {/* Assessment Header Banner (Click to Expand / Collapse) */}
                <div
                  onClick={() => toggleAssessment(group.assessmentId)}
                  style={{
                    padding: '18px 24px',
                    background: 'var(--bg-card-subtle)',
                    borderBottom: isExpanded ? '1px solid var(--border-subtle)' : 'none',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: '12px',
                    userSelect: 'none',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <div style={{
                      width: '38px',
                      height: '38px',
                      borderRadius: '10px',
                      background: 'var(--gradient-primary)',
                      color: '#ffffff',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0
                    }}>
                      <ClipboardCheck size={20} />
                    </div>
                    <div>
                      <h3 style={{ fontSize: '1.05rem', fontWeight: 800, margin: 0, color: 'var(--text-main)' }}>
                        {group.assessmentTitle}
                      </h3>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginTop: '3px', fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                        <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                          <BookOpen size={13} style={{ color: 'var(--primary)' }} />
                          {group.courseTitle}
                        </span>
                        <span>•</span>
                        <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                          <Clock size={13} />
                          {_ts('latest_244f9d')} {formatDateTime(group.latestDate)}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <span className="badge badge-primary">
                      {group.recordings.length} {group.recordings.length === 1 ? _ts('recording_c5564d') : _ts('recordings_14ecf0')}
                    </span>
                    <div style={{ color: 'var(--text-muted)' }}>
                      {isExpanded ? <ChevronDown size={20} /> : <ChevronRight size={20} />}
                    </div>
                  </div>
                </div>

                {/* Recordings List (Date and Time Wise One by One) */}
                {isExpanded && (
                  <div style={{ padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
                    {group.recordings.map((recording, idx) => {
                      const isStrike = recording.recordingType === 'strike_video';
                      const isWall = recording.recordingType === 'proctoring_wall';
                      const strikeNum = recording.strikeNumber || 1;
                      const isCopied = copiedKey === recording.id;

                      return (
                        <div
                          key={recording.id}
                          className="card card-interactive"
                          style={{
                            padding: '16px 20px',
                            background: 'var(--bg-card)',
                            border: '1px solid var(--border-subtle)',
                            borderRadius: 'var(--radius-md)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            flexWrap: 'wrap',
                            gap: '16px',
                          }}
                        >
                          {/* Left: Video Preview & Student Info */}
                          <div style={{ display: 'flex', alignItems: 'center', gap: '16px', minWidth: '280px', flex: '1 1 340px' }}>
                            {/* Video Thumbnail with Play Button */}
                            <div
                              onClick={() => setSelectedVideo(recording)}
                              style={{
                                width: '130px',
                                height: '78px',
                                background: '#050816',
                                borderRadius: '8px',
                                position: 'relative',
                                cursor: 'pointer',
                                overflow: 'hidden',
                                flexShrink: 0,
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                border: '1px solid var(--border-subtle)'
                              }}
                            >
                              <video
                                src={buildFullUrl(recording.videoUrl)}
                                preload="metadata"
                                style={{ width: '100%', height: '100%', objectFit: 'cover', opacity: 0.7 }}
                              />
                              <div style={{
                                position: 'absolute',
                                width: '32px',
                                height: '32px',
                                borderRadius: '50%',
                                background: 'var(--gradient-primary)',
                                color: '#ffffff',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                boxShadow: '0 2px 8px rgba(0,0,0,0.4)'
                              }}>
                                <Play size={14} style={{ marginLeft: '2px', fill: 'currentColor' }} />
                              </div>
                            </div>

                            {/* Candidate & Strike Info */}
                            <div>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                                <div style={{
                                  width: '24px',
                                  height: '24px',
                                  borderRadius: '50%',
                                  background: 'linear-gradient(135deg, #2563EB 0%, #EC4899 100%)',
                                  color: '#fff',
                                  fontSize: '0.65rem',
                                  fontWeight: 700,
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center'
                                }}>
                                  {(recording.studentName || (isWall ? 'Wall' : 'Candidate')).slice(0, 2).toUpperCase()}
                                </div>
                                <span style={{ fontWeight: 700, color: 'var(--text-main)', fontSize: '0.95rem' }}>
                                  {recording.studentName || (isWall ? 'Proctoring Wall' : 'Candidate')}
                                </span>
                              </div>

                              <div className="text-secondary text-xs" style={{ marginBottom: '6px' }}>
                                {isWall
                                  ? _ts('composite_live_session_recording_d5051e')
                                  : recording.studentRollNo
                                  ? `Roll: ${recording.studentRollNo}`
                                  : recording.studentEmail || 'Registered Student'}
                              </div>

                              <div>
                                {isStrike ? (
                                  <span className={`badge ${strikeNum >= 3 ? 'badge-danger' : 'badge-warning'}`} style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                    <AlertTriangle size={12} />
                                    {_ts('warning_strike_b85884')} {strikeNum} {_ts('of_3_3f11f2')} {strikeNum >= 3 ? _ts('auto_submit_e79b33') : ''}
                                  </span>
                                ) : isWall ? (
                                  <span className="badge badge-info" style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                    <Video size={12} />
                                    {_ts('proctoring_wall_recording_bc835c')}
                                  </span>
                                ) : (
                                  <span className="badge badge-primary" style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                    <Video size={12} />
                                    {_ts('full_exam_session_video_3e3672')}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          {/* Middle: Date and Time One by One */}
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', minWidth: '180px' }}>
                            <div style={{ fontSize: '0.72rem', textTransform: 'uppercase', fontWeight: 700, color: 'var(--text-muted)' }}>
                              {_ts('date_time_recorded_acbee4')}
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-main)' }}>
                              <Calendar size={14} style={{ color: 'var(--primary)' }} />
                              {formatDateTime(recording.recordedAt)}
                            </div>
                            <div className="text-secondary text-xs">
                              {recording.durationSeconds > 0 ? `${recording.durationSeconds}s duration` : _ts('video_proof_92e0f7')} • {formatBytes(recording.fileSizeBytes)}
                            </div>
                          </div>

                          {/* Right: Actions */}
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <button
                              onClick={() => setSelectedVideo(recording)}
                              className="btn btn-primary btn-sm"
                              style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
                            >
                              <Play size={14} style={{ fill: 'currentColor' }} />
                              {_ts('watch_recording_c7ffd5')}
                            </button>

                            <a
                              href={buildFullUrl(recording.videoUrl)}
                              download={`recording-${recording.studentRollNo || 'proof'}-${recording.id}.webm`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="btn btn-secondary btn-sm"
                              title={_ts('download_video_file_506875')}
                              style={{ padding: '6px 10px' }}
                            >
                              <Download size={14} />
                            </a>

                            <button
                              onClick={() => setDeletingId(recording.id)}
                              className="btn btn-ghost btn-sm"
                              title={_ts('delete_recording_7633e9')}
                              style={{ padding: '6px 10px', color: 'var(--danger)' }}
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {pagination.totalPages > 1 && !loadError && (
        <div
          className="card"
          style={{ padding: '12px 16px', display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '12px' }}
        >
          <button
            className="btn btn-secondary btn-sm"
            disabled={page <= 1 || loading}
            onClick={() => setPage((current) => Math.max(1, current - 1))}
          >
            {_ts('previous_dd1f77')}
          </button>
          <span className="text-secondary text-sm">
            {_ts('page_193cfc')} {pagination.page} {_ts('of_8bf885')} {pagination.totalPages} · {pagination.total} {_ts('recordings_22f994')}
          </span>
          <button
            className="btn btn-secondary btn-sm"
            disabled={page >= pagination.totalPages || loading}
            onClick={() => setPage((current) => Math.min(pagination.totalPages, current + 1))}
          >
            {_ts('next_10ac3d')}
          </button>
        </div>
      )}

      {/* Video Player Modal */}
        </>
      )}

      {selectedVideo && (
        <div className="modal-backdrop" onClick={() => setSelectedVideo(null)}>
          <div
            className="modal-dialog"
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '96vw',
              maxWidth: '1440px',
              maxHeight: '96vh',
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden',
            }}
          >
            {/* Modal Header */}
            <div className="modal-header">
              <div>
                <h3 className="modal-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Video size={18} />
                  {selectedVideo.assessmentTitle || 'Assessment Recording'}
                </h3>
                <p>
                  {_ts('candidate_b710fd')} <strong>{selectedVideo.studentName || (selectedVideo.recordingType === 'proctoring_wall' ? 'Proctoring Wall' : 'Candidate')}</strong>
                  {selectedVideo.recordingType !== 'proctoring_wall' && (
                    <> ({selectedVideo.studentRollNo || selectedVideo.studentEmail || `ID: ${selectedVideo.studentId || 'unknown'}`})</>
                  )}
                </p>
              </div>
              <button onClick={() => setSelectedVideo(null)} className="close-btn">
                <X size={18} />
              </button>
            </div>

            {/* Video Player Box */}
            <div
              style={{
                position: 'relative',
                background: '#000',
                width: '100%',
                aspectRatio: '16 / 9',
                maxHeight: '72vh',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <video
                key={`${selectedVideo.id}-${useProxyFallback ? 'proxy' : 'primary'}`}
                src={buildFullUrl(
                  useProxyFallback && selectedVideo.s3Key
                    ? `/api/v1/storage/s3/${selectedVideo.s3Key}`
                    : selectedVideo.videoUrl
                )}
                controls
                playsInline
                preload="metadata"
                onCanPlay={() => setVideoPlaybackError(null)}
                onError={() => {
                  if (!useProxyFallback && selectedVideo.s3Key) {
                    const proxyPath = `/api/v1/storage/s3/${selectedVideo.s3Key}`;
                    if (selectedVideo.videoUrl !== proxyPath) {
                      setUseProxyFallback(true);
                      return;
                    }
                  }
                  setVideoPlaybackError('Video stream could not be decoded in-browser. You can download the WebM file below to inspect it.');
                }}
                style={{ width: '100%', height: '100%', objectFit: 'contain', background: '#000' }}
              >
                {_ts('your_browser_does_not_support_ht_139b21')}
              </video>
              {videoPlaybackError && (
                <div
                  style={{
                    position: 'absolute',
                    bottom: '54px',
                    left: '50%',
                    transform: 'translateX(-50%)',
                    background: 'rgba(15, 23, 42, 0.9)',
                    color: '#FCA5A5',
                    padding: '8px 14px',
                    borderRadius: '8px',
                    fontSize: '0.8rem',
                    border: '1px solid rgba(239, 68, 68, 0.4)',
                    maxWidth: '90%',
                    textAlign: 'center',
                  }}
                >
                  {videoPlaybackError}
                </div>
              )}
            </div>

            {/* Modal Body / Metadata Grid */}
            <div className="modal-body" style={{ padding: '20px 24px', overflowY: 'auto' }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '16px', marginBottom: '16px', fontSize: '0.8rem' }}>
                <div>
                  <span className="text-muted" style={{ fontSize: '0.72rem', textTransform: 'uppercase', fontWeight: 700 }}>{_ts('assessment_quiz_39b9b0')}</span>
                  <div style={{ fontWeight: 600, color: 'var(--text-main)', marginTop: '2px' }}>
                    {selectedVideo.assessmentTitle || 'Assessment Exam'}
                  </div>
                </div>

                <div>
                  <span className="text-muted" style={{ fontSize: '0.72rem', textTransform: 'uppercase', fontWeight: 700 }}>{_ts('course_3730c9')}</span>
                  <div style={{ fontWeight: 600, color: 'var(--text-main)', marginTop: '2px' }}>
                    {selectedVideo.courseTitle || 'Curriculum Course'}
                  </div>
                </div>

                <div>
                  <span className="text-muted" style={{ fontSize: '0.72rem', textTransform: 'uppercase', fontWeight: 700 }}>{_ts('date_time_recorded_acbee4')}</span>
                  <div style={{ fontWeight: 600, color: 'var(--text-main)', marginTop: '2px' }}>
                    {formatDateTime(selectedVideo.recordedAt)}
                  </div>
                </div>

                <div>
                  <span className="text-muted" style={{ fontSize: '0.72rem', textTransform: 'uppercase', fontWeight: 700 }}>{_ts('type_duration_d481d2')}</span>
                  <div style={{ fontWeight: 600, color: 'var(--text-main)', marginTop: '2px' }}>
                    {selectedVideo.recordingType === 'strike_video'
                      ? `Strike ${selectedVideo.strikeNumber || 1} Warning (15s)`
                      : selectedVideo.recordingType === 'proctoring_wall'
                      ? `${selectedVideo.durationSeconds}s Proctoring Wall Recording`
                      : 'Full Session Recording'}
                  </div>
                </div>
              </div>

              {/* S3 URI Display */}
              <div style={{
                background: 'var(--bg-card-subtle)',
                border: '1px solid var(--border-subtle)',
                borderRadius: 'var(--radius-md)',
                padding: '10px 14px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '12px',
                fontFamily: 'var(--font-mono)',
                fontSize: '0.75rem'
              }}>
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: 'var(--text-secondary)' }}>
                  s3://{selectedVideo.s3Bucket}/{selectedVideo.s3Key}
                </span>
                <button
                  onClick={() => handleCopy(`s3://${selectedVideo.s3Bucket}/${selectedVideo.s3Key}`, 'modal')}
                  className="btn btn-secondary btn-sm"
                  style={{ padding: '4px 10px', fontSize: '0.75rem' }}
                >
                  {copiedKey === 'modal' ? <Check size={14} style={{ color: 'var(--success)' }} /> : <Copy size={14} />}
                  {copiedKey === 'modal' ? _ts('copied_a588b1') : _ts('copy_uri_dac08a')}
                </button>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="modal-footer" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <button
                onClick={() => setDeletingId(selectedVideo.id)}
                className="btn btn-danger btn-sm"
                style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
              >
                <Trash2 size={14} />
                {_ts('delete_from_s3_b56532')}
              </button>

              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <a
                  href={buildFullUrl(selectedVideo.videoUrl)}
                  download={`recording-${selectedVideo.studentRollNo || 'proof'}.webm`}
                  className="btn btn-primary btn-sm"
                  style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
                >
                  <Download size={14} />
                  {_ts('download_webm_849d74')}
                </a>
                <button onClick={() => setSelectedVideo(null)} className="btn btn-secondary btn-sm">
                  {_ts('close_d3d2e6')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deletingId && (
        <div className="modal-backdrop" onClick={() => setDeletingId(null)}>
          <div
            className="modal-dialog"
            onClick={(e) => e.stopPropagation()}
            style={{ maxWidth: '440px', width: '90%' }}
          >
            <div className="modal-header" style={{ background: 'linear-gradient(135deg, #e11d48 0%, #db2777 100%)' }}>
              <h3 className="modal-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Trash2 size={18} />
                {_ts('confirm_video_deletion_1c1405')}
              </h3>
              <button onClick={() => setDeletingId(null)} className="close-btn">
                <X size={18} />
              </button>
            </div>
            <div className="modal-body" style={{ padding: '20px 24px' }}>
              <p className="text-secondary text-sm" style={{ margin: 0, lineHeight: 1.6 }}>
                {_ts('are_you_sure_you_want_to_permane_6366a4')}
              </p>
            </div>
            <div className="modal-footer" style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '10px' }}>
              <button
                onClick={() => setDeletingId(null)}
                disabled={isDeleting}
                className="btn btn-secondary btn-sm"
              >
                {_ts('cancel_ea4788')}
              </button>
              <button
                onClick={handleDeleteVideo}
                disabled={isDeleting}
                className="btn btn-danger btn-sm"
                style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
              >
                {isDeleting ? <RefreshCw size={14} className="animate-spin" /> : <Trash2 size={14} />}
                {isDeleting ? 'Deleting...' : _ts('delete_permanently_aa47bb')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ProctoringVideosPage;
