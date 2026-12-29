import React, { useState, useMemo } from 'react';
import { useAuthStore } from '../../../lib/store';
import { useLiveSessionStore } from '../../../lib/liveSessionStore';
import { useCourseStore } from '../../../lib/courseStore';
import { LiveSession } from '../../../types';
import {
  Play, Video, Search, Filter, BookOpen, Clock, Users,
  Bookmark, Share2, Download, CheckCircle2, Sparkles,
  FileText, Award, Eye, Calendar, ArrowUpDown, List, Grid,
  SlidersHorizontal, Check, RefreshCw, UploadCloud, Edit2, X, ExternalLink
} from 'lucide-react';
import { apiClient, buildFullUrl } from '../../../lib/apiClient';
import { useTranslation } from 'react-i18next';

function hasActualVideoRecording(s: LiveSession): boolean {
  const url = (s.recordingUrl || '').trim().toLowerCase();
  if (!url || url.includes('/recording-stream')) return false;
  if (url.includes('meet.google.com') || url.includes('meet.venilearn.com/recordings/')) return false;
  return (
    /\.(mp4|webm|mov|mkv|m3u8)(\?|$)/i.test(url) ||
    url.includes('live-recordings') ||
    url.includes('/storage/videos/') ||
    url.includes('/storage/s3/') ||
    url.startsWith('blob:')
  );
}

function getRecordingDurationSeconds(
  s: LiveSession,
  detectedDurations: Record<string, number> = {}
): number {
  const detected = detectedDurations[s.id];
  if (detected && isFinite(detected) && detected > 0) {
    return Math.round(detected);
  }
  if (s.durationSeconds && s.durationSeconds > 0) {
    return Math.round(s.durationSeconds);
  }
  if (Array.isArray(s.materials)) {
    const meta = s.materials.find((m: any) => m && m.type === 'recording_meta');
    if (meta && typeof meta.durationSeconds === 'number' && meta.durationSeconds > 0) {
      return Math.round(meta.durationSeconds);
    }
  }
  const mins = s.durationMinutes || s.duration || 0;
  return mins > 0 ? Math.round(mins * 60) : 0;
}

function formatDisplayDuration(
  s: LiveSession,
  detectedDurations: Record<string, number> = {}
): string {
  const totalSecs = getRecordingDurationSeconds(s, detectedDurations);
  if (totalSecs <= 0) return '0s';
  if (totalSecs < 60) return `${totalSecs}s`;
  const hrs = Math.floor(totalSecs / 3600);
  const mins = Math.floor((totalSecs % 3600) / 60);
  const secs = totalSecs % 60;
  if (hrs > 0) return secs > 0 ? `${hrs}h ${mins}m ${secs}s` : `${hrs}h ${mins}m`;
  return secs > 0 ? `${mins}m ${secs}s` : `${mins}m`;
}

interface Props {
  sessions: LiveSession[];
  onPlayRecording: (session: LiveSession) => void;
  showNotice?: (msg: string) => void;
}

export const RecordedClassesView: React.FC<Props> = ({
  sessions,
  onPlayRecording,
  showNotice = () => {},
}) => {
  const { t: _ts } = useTranslation('screens');
  const { user } = useAuthStore();
  const { toggleBookmark, updateRecordingUrl, fetchSessions } = useLiveSessionStore();
  const { courses, enrolledCourseIds } = useCourseStore();
  const [failedCoverIds, setFailedCoverIds] = useState<Record<string, boolean>>({});
  const [detectedDurations, setDetectedDurations] = useState<Record<string, number>>({});

  const isTrainer = user?.activeRole === 'trainer' || user?.activeRole === 'instructor';
  const isAdmin = user?.activeRole === 'org_admin' || user?.activeRole === 'platform_admin' || user?.activeRole === 'lms_admin';
  const canManage = isTrainer || isAdmin;

  // Attach / Upload Recording Modal State
  const [attachModalSession, setAttachModalSession] = useState<LiveSession | null>(null);
  const [attachTab, setAttachTab] = useState<'url' | 'upload'>('url');
  const [urlInput, setUrlInput] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const handleOpenAttachModal = (s: LiveSession) => {
    setAttachModalSession(s);
    setUrlInput(s.recordingUrl || '');
    setSelectedFile(null);
    setUploadProgress(null);
    setAttachTab('upload');
  };

  const handleSaveRecordingUrl = async () => {
    if (!attachModalSession || !urlInput.trim()) return;
    setIsSaving(true);
    try {
      await updateRecordingUrl(attachModalSession.id, urlInput.trim());
      await fetchSessions();
      showNotice(`Recording link successfully attached to "${attachModalSession.title}"!`);
      setAttachModalSession(null);
    } catch (e: any) {
      console.error(e);
      alert('Failed to save recording link.');
    } finally {
      setIsSaving(false);
    }
  };

  const getVideoDuration = (file: File): Promise<number> => {
    return new Promise((resolve) => {
      try {
        const video = document.createElement('video');
        video.preload = 'metadata';
        video.onloadedmetadata = () => {
          URL.revokeObjectURL(video.src);
          resolve(Math.round(video.duration));
        };
        video.onerror = () => resolve(0);
        video.src = URL.createObjectURL(file);
      } catch {
        resolve(0);
      }
    });
  };

  const handleUploadRecordingFile = async () => {
    if (!attachModalSession || !selectedFile) return;
    setIsSaving(true);
    setUploadProgress(10);
    try {
      const durSec = await getVideoDuration(selectedFile);
      const formData = new FormData();
      formData.append('video', selectedFile);
      if (durSec > 0) {
        formData.append('durationSeconds', String(durSec));
        formData.append('durationMinutes', String(Math.max(1, Math.round(durSec / 60))));
      }

      setUploadProgress(40);
      const res = await apiClient.upload<any>(
        `/live-sessions/${attachModalSession.id}/recording-upload`,
        formData
      );
      setUploadProgress(100);
      if (res && res.data) {
        await fetchSessions();
        showNotice(`Successfully uploaded recording to cloud storage for "${attachModalSession.title}"!`);
        setAttachModalSession(null);
      }
    } catch (err: any) {
      console.error('Failed to upload recording:', err);
      alert(err?.response?.data?.message || err?.message || 'Failed to upload video recording file.');
    } finally {
      setIsSaving(false);
      setUploadProgress(null);
    }
  };

  const [searchQuery, setSearchQuery] = useState('');
  const [courseFilter, setCourseFilter] = useState('all');
  const [instructorFilter, setInstructorFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'completed' | 'in_progress' | 'unwatched' | 'bookmarked'>('all');
  const [sortBy, setSortBy] = useState<'date_desc' | 'date_asc' | 'duration' | 'views'>('date_desc');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [copiedSessionId, setCopiedSessionId] = useState<string | null>(null);

  // Helper to determine if a session's scheduled date/time has passed
  const isPastSession = (s: LiveSession) => {
    if (!s.date) return false;
    try {
      const datePart = typeof s.date === 'string' ? s.date.slice(0, 10) : new Date(s.date).toISOString().slice(0, 10);
      const timePart = s.endTime || s.startTime || '23:59';
      const [h, m] = timePart.split(':').map(Number);
      const sessEnd = new Date(datePart);
      sessEnd.setHours(h || 23, m || 59, 0, 0);
      return sessEnd.getTime() < Date.now();
    } catch {
      return false;
    }
  };

  // Filter only sessions that have an actual recorded video (and for students, only enrolled courses)
  const recordedSessions = useMemo(() => {
    const enrolledSet = new Set(enrolledCourseIds || []);
    courses.forEach((c: any) => {
      if (c?.isEnrolled && c?.id) enrolledSet.add(c.id);
    });
    return sessions.filter((s) => {
      if (!hasActualVideoRecording(s)) return false;
      if (!canManage && s.courseId) {
        return enrolledSet.has(s.courseId);
      }
      return true;
    });
  }, [sessions, canManage, enrolledCourseIds, courses]);

  // Unique instructors list
  const instructorsList = useMemo(() => {
    const map = new Map<string, string>();
    recordedSessions.forEach((s) => {
      if (s.instructorId && s.instructorName) {
        map.set(s.instructorId, s.instructorName);
      }
    });
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [recordedSessions]);

  // Unique courses list
  const recordedCoursesList = useMemo(() => {
    const map = new Map<string, string>();
    recordedSessions.forEach((s) => {
      const courseId = s.courseId || 'general';
      const courseTitle = s.courseTitle || useCourseStore.getState().courses.find((c) => c.id === s.courseId)?.title || 'General Curriculum';
      map.set(courseId, courseTitle);
    });
    return Array.from(map.entries()).map(([id, title]) => ({ id, title }));
  }, [recordedSessions]);

  // Filtered & Sorted Sessions
  const displayedRecordings = useMemo(() => {
    return recordedSessions
      .filter((s) => {
        // Course filter
        if (courseFilter !== 'all' && s.courseId !== courseFilter) return false;

        // Instructor filter
        if (instructorFilter !== 'all' && s.instructorId !== instructorFilter) return false;

        // Watch status filter
        const progress = s.watchProgressPercentage ?? 0;
        if (statusFilter === 'completed' && progress < 100) return false;
        if (statusFilter === 'in_progress' && (progress <= 0 || progress >= 100)) return false;
        if (statusFilter === 'unwatched' && progress > 0) return false;
        if (statusFilter === 'bookmarked' && !s.isBookmarked) return false;

        // Search Query
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase();
          const matchTitle = s.title.toLowerCase().includes(q);
          const matchTrainer = (s.instructorName || '').toLowerCase().includes(q);
          const matchCourse = (s.courseTitle || '').toLowerCase().includes(q);
          const matchDesc = (s.description || '').toLowerCase().includes(q);
          if (!matchTitle && !matchTrainer && !matchCourse && !matchDesc) return false;
        }

        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'date_desc') {
          return new Date(b.date || b.createdAt).getTime() - new Date(a.date || a.createdAt).getTime();
        }
        if (sortBy === 'date_asc') {
          return new Date(a.date || a.createdAt).getTime() - new Date(b.date || b.createdAt).getTime();
        }
        if (sortBy === 'duration') {
          return (b.durationMinutes || b.duration || 60) - (a.durationMinutes || a.duration || 60);
        }
        if (sortBy === 'views') {
          return (b.recordingViews || 0) - (a.recordingViews || 0);
        }
        return 0;
      });
  }, [recordedSessions, courseFilter, instructorFilter, statusFilter, searchQuery, sortBy]);

  // Overall Stats
  const stats = useMemo(() => {
    const totalCount = recordedSessions.length;
    const totalSeconds = recordedSessions.reduce(
      (acc, curr) => acc + getRecordingDurationSeconds(curr, detectedDurations),
      0
    );
    const totalHours = totalSeconds >= 360 ? `${(totalSeconds / 3600).toFixed(1)} hrs` : totalSeconds >= 60 ? `${Math.floor(totalSeconds / 60)}m ${totalSeconds % 60}s` : `${totalSeconds}s`;
    const completedCount = recordedSessions.filter((s) => (s.watchProgressPercentage ?? 0) === 100).length;
    const inProgressCount = recordedSessions.filter((s) => {
      const p = s.watchProgressPercentage ?? 0;
      return p > 0 && p < 100;
    }).length;
    const bookmarkedCount = recordedSessions.filter((s) => Boolean(s.isBookmarked)).length;

    return { totalCount, totalHours, completedCount, inProgressCount, bookmarkedCount };
  }, [recordedSessions, detectedDurations]);

  // Share link handler
  const handleShare = (session: LiveSession) => {
    const link = session.recordingUrl || `https://meet.venilearn.com/recordings/${session.id}`;
    navigator.clipboard.writeText(link);
    setCopiedSessionId(session.id);
    showNotice(`Recorded class link copied: ${link}`);
    setTimeout(() => setCopiedSessionId(null), 3000);
  };

  // Course Color Helper
  const getCourseBadgeColor = (courseId?: string) => {
    if (courseId === 'crs-001') return { bg: 'rgba(99, 102, 241, 0.12)', text: '#6366f1', border: 'rgba(99, 102, 241, 0.3)' };
    if (courseId === 'crs-002') return { bg: 'rgba(6, 182, 212, 0.12)', text: '#06b6d4', border: 'rgba(6, 182, 212, 0.3)' };
    if (courseId === 'crs-003') return { bg: 'rgba(16, 185, 129, 0.12)', text: '#10b981', border: 'rgba(16, 185, 129, 0.3)' };
    if (courseId === 'crs-004') return { bg: 'rgba(139, 92, 246, 0.12)', text: '#8b5cf6', border: 'rgba(139, 92, 246, 0.3)' };
    if (courseId === 'crs-005') return { bg: 'rgba(245, 158, 11, 0.12)', text: '#f59e0b', border: 'rgba(245, 158, 11, 0.3)' };
    return { bg: 'rgba(59, 130, 246, 0.12)', text: '#3b82f6', border: 'rgba(59, 130, 246, 0.3)' };
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Metric Stat Cards */}
      <div className="grid-4" style={{ gap: '16px' }}>
        <div
          className="stat-card kpi-card-animated"
          style={{
            padding: '18px 20px',
            display: 'flex',
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
          }}
        >
          <div>
            <span className="text-xs font-semibold" style={{ color: '#2563eb', display: 'block', marginBottom: '4px', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              {_ts('available_recordings_635146')}
            </span>
            <div style={{ fontSize: '1.85rem', fontWeight: 800, lineHeight: 1.1, color: '#2563eb' }}>
              {stats.totalCount}
            </div>
            <span className="text-xs text-muted" style={{ display: 'block', marginTop: '4px' }}>
              {_ts('full_hd_on_demand_lecture_replay_fae261')}
            </span>
          </div>
          <div className="kpi-icon-badge" style={{ width: '44px', height: '44px', borderRadius: '12px', background: 'linear-gradient(135deg, #2563eb 0%, #3b82f6 100%)', color: '#ffffff', boxShadow: '0 4px 12px rgba(37, 99, 235, 0.28)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
            <Video size={20} />
          </div>
        </div>

        <div
          className="stat-card kpi-card-animated"
          style={{
            padding: '18px 20px',
            display: 'flex',
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
            animationDelay: '40ms',
          }}
        >
          <div>
            <span className="text-xs font-semibold" style={{ color: '#059669', display: 'block', marginBottom: '4px', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              {_ts('total_video_material_bb7993')}
            </span>
            <div style={{ fontSize: '1.85rem', fontWeight: 800, lineHeight: 1.1, color: '#059669' }}>
              {stats.totalHours}
            </div>
            <span className="text-xs text-muted" style={{ display: 'block', marginTop: '4px' }}>
              {_ts('with_timestamped_chapters_ai_not_502b4c')}
            </span>
          </div>
          <div className="kpi-icon-badge" style={{ width: '44px', height: '44px', borderRadius: '12px', background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)', color: '#ffffff', boxShadow: '0 4px 12px rgba(16, 185, 129, 0.28)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
            <Clock size={20} />
          </div>
        </div>

        <div
          className="stat-card kpi-card-animated"
          style={{
            padding: '18px 20px',
            display: 'flex',
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
            animationDelay: '80ms',
          }}
        >
          <div>
            <span className="text-xs font-semibold" style={{ color: '#db2777', display: 'block', marginBottom: '4px', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              {_ts('watched_completed_1bd562')}
            </span>
            <div style={{ fontSize: '1.85rem', fontWeight: 800, lineHeight: 1.1, color: '#db2777' }}>
              {stats.completedCount}
            </div>
            <span className="text-xs text-muted" style={{ display: 'block', marginTop: '4px' }}>
              {stats.inProgressCount} {_ts('classes_in_progress_3751b2')}
            </span>
          </div>
          <div className="kpi-icon-badge" style={{ width: '44px', height: '44px', borderRadius: '12px', background: 'linear-gradient(135deg, #ec4899 0%, #db2777 100%)', color: '#ffffff', boxShadow: '0 4px 12px rgba(236, 72, 153, 0.28)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
            <CheckCircle2 size={20} />
          </div>
        </div>

        <div
          className="stat-card kpi-card-animated"
          style={{
            padding: '18px 20px',
            display: 'flex',
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
            animationDelay: '120ms',
          }}
        >
          <div>
            <span className="text-xs font-semibold" style={{ color: '#5447ff', display: 'block', marginBottom: '4px', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              {_ts('saved_bookmarked_1d12f9')}
            </span>
            <div style={{ fontSize: '1.85rem', fontWeight: 800, lineHeight: 1.1, color: '#5447ff' }}>
              {stats.bookmarkedCount}
            </div>
            <span className="text-xs text-muted" style={{ display: 'block', marginTop: '4px' }}>
              {_ts('bookmarked_for_exam_revision_c4e814')}
            </span>
          </div>
          <div className="kpi-icon-badge" style={{ width: '44px', height: '44px', borderRadius: '12px', background: 'linear-gradient(135deg, #5447ff 0%, #8b5cf6 100%)', color: '#ffffff', boxShadow: '0 4px 12px rgba(84, 71, 255, 0.28)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
            <Bookmark size={20} />
          </div>
        </div>
      </div>

      {/* Control & Filter Toolbar */}
      <div
        className="card"
        style={{
          padding: '16px',
          background: 'var(--bg-surface)',
          display: 'flex',
          flexDirection: 'column',
          gap: '12px',
          border: '1px solid var(--border-subtle)',
        }}
      >
        {/* Top Row: Search & Filters */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
          <div style={{ position: 'relative', flex: '1 1 260px', maxWidth: '420px' }}>
            <Search
              size={16}
              style={{
                position: 'absolute',
                left: '12px',
                top: '50%',
                transform: 'translateY(-50%)',
                color: 'var(--text-muted)',
              }}
            />
            <input
              type="text"
              className="input"
              placeholder={_ts('search_recorded_lectures_by_topi_37a5c2')}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{ paddingLeft: '38px', height: '40px', fontSize: '0.84rem' }}
            />
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            {/* Course Filter */}
            <select
              className="input"
              value={courseFilter}
              onChange={(e) => setCourseFilter(e.target.value)}
              style={{ width: 'auto', height: '40px', fontSize: '0.84rem' }}
            >
              <option value="all">{_ts('all_courses_96eb58')}</option>
              {recordedCoursesList.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>

            {/* Instructor Filter */}
            <select
              className="input"
              value={instructorFilter}
              onChange={(e) => setInstructorFilter(e.target.value)}
              style={{ width: 'auto', height: '40px', fontSize: '0.84rem' }}
            >
              <option value="all">{_ts('all_instructors_4527ad')}</option>
              {instructorsList.map((inst) => (
                <option key={inst.id} value={inst.id}>
                  {inst.name}
                </option>
              ))}
            </select>

            {/* Sort Dropdown */}
            <select
              className="input"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as any)}
              style={{ width: 'auto', height: '40px', fontSize: '0.84rem' }}
            >
              <option value="date_desc">{_ts('latest_recorded_d99560')}</option>
              <option value="date_asc">{_ts('oldest_first_32e0af')}</option>
              <option value="duration">{_ts('longest_duration_989796')}</option>
              <option value="views">{_ts('most_viewed_be5006')}</option>
            </select>

            {/* Grid / List Switcher */}
            <div
              style={{
                display: 'inline-flex',
                background: 'var(--bg-card)',
                padding: '3px',
                borderRadius: 'var(--radius-md)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <button
                className={`btn btn-sm ${viewMode === 'grid' ? 'btn-primary' : 'btn-ghost'}`}
                onClick={() => setViewMode('grid')}
                title={_ts('grid_view_b3d7c3')}
                style={{ padding: '6px 12px' }}
              >
                <Grid size={15} />
              </button>
              <button
                className={`btn btn-sm ${viewMode === 'list' ? 'btn-primary' : 'btn-ghost'}`}
                onClick={() => setViewMode('list')}
                title={_ts('list_view_f13001')}
                style={{ padding: '6px 12px' }}
              >
                <List size={15} />
              </button>
            </div>
          </div>
        </div>

        {/* Bottom Row: Watch Status Badges */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', paddingTop: '4px', borderTop: '1px solid var(--border-subtle)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <span className="text-muted text-xs font-semibold">{_ts('filter_by_status_f0d612')}</span>
            {[
              { id: 'all', label: _ts('all_recordings_630a61') },
              { id: 'completed', label: _ts('watched_8a10e0') },
              { id: 'in_progress', label: _ts('in_progress_c9413d') },
              { id: 'bookmarked', label: _ts('bookmarked_d30462') },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setStatusFilter(tab.id as any)}
                className={`btn btn-sm ${statusFilter === tab.id ? 'btn-primary' : 'btn-secondary'}`}
                style={{
                  fontSize: '0.78rem',
                  padding: '4px 12px',
                  borderRadius: '20px',
                }}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {(searchQuery || courseFilter !== 'all' || instructorFilter !== 'all' || statusFilter !== 'all') && (
            <button
              className="btn btn-ghost btn-sm"
              onClick={() => {
                setSearchQuery('');
                setCourseFilter('all');
                setInstructorFilter('all');
                setStatusFilter('all');
              }}
              style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}
            >
              {_ts('reset_filters_937d34')}
            </button>
          )}
        </div>
      </div>

      {/* RECORDINGS GALLERY */}
      {displayedRecordings.length === 0 ? (
        <div className="card" style={{ padding: '48px 24px', textAlign: 'center', background: 'var(--bg-surface)' }}>
          <Video size={48} color="var(--text-muted)" style={{ margin: '0 auto 16px' }} />
          <h3 style={{ margin: '0 0 8px 0', fontSize: '1.2rem', fontWeight: 700 }}>{_ts('no_recorded_classes_found_9a6aec')}</h3>
          <p className="text-secondary text-sm" style={{ maxWidth: '460px', margin: '0 auto 20px' }}>
            {_ts('no_lecture_replays_match_your_se_96dedf')}
          </p>
          <button
            className="btn btn-secondary btn-sm"
            onClick={() => {
              setSearchQuery('');
              setCourseFilter('all');
              setInstructorFilter('all');
              setStatusFilter('all');
            }}
          >
            {_ts('clear_all_filters_f040e7')}
          </button>
        </div>
      ) : viewMode === 'grid' ? (
        /* GRID CARDS VIEW */
        <>
          <style>{`
            @keyframes recCardEnter {
              from { opacity: 0; transform: translateY(14px) scale(0.985); }
              to { opacity: 1; transform: translateY(0) scale(1); }
            }
            @keyframes recCoverFloat {
              0%, 100% { transform: translate(0px, 0px) scale(1); }
              50% { transform: translate(8px, -6px) scale(1.06); }
            }
            @keyframes recPlayPulse {
              0% { box-shadow: 0 0 0 0 rgba(99, 102, 241, 0.55), 0 8px 24px rgba(0, 0, 0, 0.45); }
              70% { box-shadow: 0 0 0 14px rgba(99, 102, 241, 0), 0 8px 24px rgba(0, 0, 0, 0.45); }
              100% { box-shadow: 0 0 0 0 rgba(99, 102, 241, 0), 0 8px 24px rgba(0, 0, 0, 0.45); }
            }
            @keyframes recEqBar {
              0%, 100% { transform: scaleY(0.45); }
              50% { transform: scaleY(1); }
            }
            .recorded-class-card {
              animation: recCardEnter 0.42s cubic-bezier(0.22, 1, 0.36, 1) both;
              transition: transform 0.25s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.25s ease, border-color 0.25s ease;
            }
            .recorded-class-card:hover {
              transform: translateY(-5px);
              box-shadow: 0 18px 36px -12px rgba(79, 70, 229, 0.28);
              border-color: rgba(99, 102, 241, 0.45) !important;
            }
            .recorded-class-card .rec-cover-media {
              transition: transform 0.45s cubic-bezier(0.22, 1, 0.36, 1);
            }
            .recorded-class-card:hover .rec-cover-media {
              transform: scale(1.07);
            }
            .recorded-class-card .rec-play-btn {
              animation: recPlayPulse 2.4s infinite;
              transition: transform 0.22s ease, background 0.22s ease;
            }
            .recorded-class-card:hover .rec-play-btn {
              transform: scale(1.12);
              background: linear-gradient(135deg, rgba(99, 102, 241, 0.92), rgba(236, 72, 153, 0.92)) !important;
            }
          `}</style>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(360px, 1fr))', gap: '20px' }}>
            {displayedRecordings.map((s, idx) => {
              const badgeStyle = getCourseBadgeColor(s.courseId);
              const progress = s.watchProgressPercentage ?? 0;
              const isCompleted = progress === 100;
              const isInProgress = progress > 0 && progress < 100;
              const rawRecUrl = (s.recordingUrl || '').trim();
              const isDirectVideoCover = Boolean(
                rawRecUrl &&
                !failedCoverIds[s.id] &&
                (/\.(mp4|webm|mov|mkv)(\?|$)/i.test(rawRecUrl) || rawRecUrl.includes('live-recordings') || rawRecUrl.includes('/storage/videos/'))
              );
              const linkedCourse = courses.find((c) => c.id === s.courseId);
              const courseThumb = !failedCoverIds[`course-${s.id}`] && linkedCourse?.thumbnail
                ? buildFullUrl(linkedCourse.thumbnail)
                : '';

              return (
                <div
                  key={s.id}
                  className="card recorded-class-card"
                  style={{
                    padding: 0,
                    background: 'var(--bg-surface)',
                    display: 'flex',
                    flexDirection: 'column',
                    overflow: 'hidden',
                    borderRadius: 'var(--radius-lg)',
                    border: '1px solid var(--border-subtle)',
                    boxShadow: 'var(--shadow-sm)',
                    position: 'relative',
                    animationDelay: `${Math.min(idx, 10) * 60}ms`,
                  }}
                >
                  {/* Video Cover Page Header */}
                  <div
                    style={{
                      position: 'relative',
                      height: '190px',
                      background: 'linear-gradient(135deg, #090d1f 0%, #1e1b4b 48%, #4c1d95 100%)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: 'pointer',
                      overflow: 'hidden',
                    }}
                    onClick={() => onPlayRecording(s)}
                    onTouchEnd={(e) => {
                      e.preventDefault();
                      onPlayRecording(s);
                    }}
                  >
                    {/* Live Video Frame Cover OR Course Thumbnail Cover */}
                    {isDirectVideoCover ? (
                      <video
                        className="rec-cover-media"
                        src={`${buildFullUrl(rawRecUrl)}#t=0.5`}
                        muted
                        playsInline
                        preload="metadata"
                        onLoadedMetadata={(e) => {
                          const vid = e.currentTarget;
                          if (vid.duration && isFinite(vid.duration) && vid.duration > 0) {
                            setDetectedDurations((prev) => ({ ...prev, [s.id]: Math.round(vid.duration) }));
                          } else {
                            const onProbe = () => {
                              vid.removeEventListener('timeupdate', onProbe);
                              if (vid.duration && isFinite(vid.duration) && vid.duration > 0) {
                                setDetectedDurations((prev) => ({ ...prev, [s.id]: Math.round(vid.duration) }));
                              }
                              vid.currentTime = 0.5;
                            };
                            vid.addEventListener('timeupdate', onProbe);
                            vid.currentTime = 1e101;
                          }
                        }}
                        onDurationChange={(e) => {
                          const d = e.currentTarget.duration;
                          if (d && isFinite(d) && d > 0) {
                            setDetectedDurations((prev) => ({ ...prev, [s.id]: Math.round(d) }));
                          }
                        }}
                        onError={() => setFailedCoverIds((prev) => ({ ...prev, [s.id]: true }))}
                        style={{
                          position: 'absolute',
                          inset: 0,
                          width: '100%',
                          height: '100%',
                          objectFit: 'cover',
                        }}
                      />
                    ) : courseThumb ? (
                      <img
                        className="rec-cover-media"
                        src={courseThumb}
                        alt={s.title}
                        onError={() => setFailedCoverIds((prev) => ({ ...prev, [`course-${s.id}`]: true }))}
                        style={{
                          position: 'absolute',
                          inset: 0,
                          width: '100%',
                          height: '100%',
                          objectFit: 'cover',
                        }}
                      />
                    ) : null}

                    {/* Animated Gradient Mesh & Grid Overlay */}
                    <div
                      style={{
                        position: 'absolute',
                        inset: '-10%',
                        opacity: isDirectVideoCover || courseThumb ? 0.35 : 0.65,
                        backgroundImage:
                          'radial-gradient(circle at 18% 32%, rgba(99, 102, 241, 0.55) 0%, transparent 52%), radial-gradient(circle at 82% 72%, rgba(236, 72, 153, 0.45) 0%, transparent 52%)',
                        animation: 'recCoverFloat 8s ease-in-out infinite',
                        pointerEvents: 'none',
                      }}
                    />
                    <div
                      style={{
                        position: 'absolute',
                        inset: 0,
                        opacity: 0.14,
                        backgroundImage:
                          'linear-gradient(rgba(255,255,255,0.12) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.12) 1px, transparent 1px)',
                        backgroundSize: '22px 22px',
                        pointerEvents: 'none',
                      }}
                    />
                    <div
                      style={{
                        position: 'absolute',
                        inset: 0,
                        background: 'linear-gradient(180deg, rgba(2,6,23,0.38) 0%, rgba(2,6,23,0.15) 45%, rgba(2,6,23,0.82) 100%)',
                        pointerEvents: 'none',
                      }}
                    />

                    {/* Play Button */}
                    <div
                      className="rec-play-btn"
                      style={{
                        width: '56px',
                        height: '56px',
                        borderRadius: '50%',
                        background: 'rgba(255, 255, 255, 0.2)',
                        backdropFilter: 'blur(8px)',
                        border: '1.5px solid rgba(255, 255, 255, 0.45)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: '#ffffff',
                        zIndex: 2,
                      }}
                    >
                      <Play size={24} style={{ marginLeft: '3px' }} />
                    </div>

                    {/* Cover Title (Bottom Left) */}
                    <div
                      style={{
                        position: 'absolute',
                        bottom: '12px',
                        left: '12px',
                        right: '82px',
                        zIndex: 2,
                        pointerEvents: 'none',
                      }}
                    >
                      <div style={{ fontSize: '0.88rem', fontWeight: 800, color: '#ffffff', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', textShadow: '0 1px 4px rgba(0,0,0,0.6)' }}>
                        {s.title}
                      </div>
                    </div>

                    {/* Duration Pill */}
                    <div
                      style={{
                        position: 'absolute',
                        bottom: '12px',
                        right: '12px',
                        background: 'rgba(15, 23, 42, 0.88)',
                        backdropFilter: 'blur(4px)',
                        color: '#ffffff',
                        fontSize: '0.74rem',
                        fontWeight: 700,
                        padding: '3px 8px',
                        borderRadius: '4px',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '4px',
                        zIndex: 2,
                      }}
                    >
                      <Clock size={12} />
                      <span>{formatDisplayDuration(s, detectedDurations)}</span>
                    </div>

                  {/* Bookmark Button */}
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleBookmark(s.id);
                      showNotice(s.isBookmarked ? `Removed "${s.title}" from saved bookmarks.` : `Saved "${s.title}" to bookmarks!`);
                    }}
                    title={s.isBookmarked ? _ts('remove_bookmark_4b5c4c') : _ts('bookmark_this_lecture_da7be5')}
                    style={{
                      position: 'absolute',
                      top: '12px',
                      right: '12px',
                      background: s.isBookmarked ? 'var(--accent-purple)' : 'rgba(15, 23, 42, 0.75)',
                      backdropFilter: 'blur(4px)',
                      border: 'none',
                      color: '#ffffff',
                      borderRadius: '50%',
                      width: '32px',
                      height: '32px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: 'pointer',
                      zIndex: 2,
                      transition: 'transform 0.15s ease',
                    }}
                  >
                    <Bookmark size={15} fill={s.isBookmarked ? '#ffffff' : 'none'} />
                  </button>

                  {/* Progress Line */}
                  {progress > 0 && (
                    <div
                      style={{
                        position: 'absolute',
                        bottom: 0,
                        left: 0,
                        right: 0,
                        height: '4px',
                        background: 'rgba(255, 255, 255, 0.2)',
                      }}
                    >
                      <div
                        style={{
                          height: '100%',
                          width: `${progress}%`,
                          background: isCompleted ? 'var(--success)' : 'var(--primary)',
                        }}
                      />
                    </div>
                  )}
                </div>

                {/* Content Body */}
                <div style={{ padding: '18px', display: 'flex', flexDirection: 'column', gap: '12px', flex: 1, justifyContent: 'space-between' }}>
                  <div>
                    {/* Course Category Badge & Date */}
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', marginBottom: '8px' }}>
                      <span
                        style={{
                          fontSize: '0.72rem',
                          fontWeight: 700,
                          padding: '3px 8px',
                          borderRadius: '4px',
                          background: badgeStyle.bg,
                          color: badgeStyle.text,
                          border: `1px solid ${badgeStyle.border}`,
                          textOverflow: 'ellipsis',
                          overflow: 'hidden',
                          whiteSpace: 'nowrap',
                          maxWidth: '220px',
                        }}
                      >
                        {s.courseTitle || useCourseStore.getState().courses.find((c) => c.id === s.courseId)?.title || 'General Curriculum'}
                      </span>

                      <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 600 }}>
                        {s.date || 'Recent Lecture'}
                      </span>
                    </div>

                    {/* Class Title */}
                    <h3
                      onClick={() => onPlayRecording(s)}
                  onTouchEnd={(e) => {
                    e.preventDefault();
                    onPlayRecording(s);
                  }}
                      style={{
                        margin: '0 0 6px 0',
                        fontSize: '1.05rem',
                        fontWeight: 800,
                        lineHeight: 1.35,
                        cursor: 'pointer',
                        color: 'var(--text-main)',
                      }}
                    >
                      {s.title}
                    </h3>

                    {/* Description preview */}
                    {s.description && (
                      <p
                        className="text-secondary text-xs"
                        style={{
                          margin: '0 0 12px 0',
                          lineHeight: 1.5,
                          display: '-webkit-box',
                          WebkitLineClamp: 2,
                          WebkitBoxOrient: 'vertical',
                          overflow: 'hidden',
                        }}
                      >
                        {s.description}
                      </p>
                    )}

                    {/* Faculty & View Metadata */}
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.76rem', color: 'var(--text-muted)', marginBottom: '8px' }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                        <span
                          style={{
                            width: '20px',
                            height: '20px',
                            borderRadius: '50%',
                            background: 'var(--primary)',
                            color: '#fff',
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontSize: '0.65rem',
                            fontWeight: 800,
                          }}
                        >
                          {s.instructorName ? s.instructorName.slice(0, 1) : 'F'}
                        </span>
                        <strong style={{ color: 'var(--text-main)' }}>{s.instructorName || 'Faculty Trainer'}</strong>
                      </span>

                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                        <Eye size={12} />
                        <span>{s.recordingViews ?? 0} {_ts('views_59a14a')}</span>
                      </span>
                    </div>

                    {/* Materials tags if any */}
                    {s.materials && s.materials.length > 0 && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', marginBottom: '8px' }}>
                        {s.materials.slice(0, 2).map((m, idx) => (
                          <span
                            key={idx}
                            style={{
                              fontSize: '0.68rem',
                              background: 'var(--bg-card)',
                              border: '1px solid var(--border-subtle)',
                              padding: '2px 6px',
                              borderRadius: '4px',
                              color: 'var(--text-secondary)',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                            }}
                          >
                            <FileText size={10} color="var(--primary)" />
                            {m}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Card Bottom: Progress Status & Actions */}
                  <div style={{ paddingTop: '10px', borderTop: '1px solid var(--border-subtle)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                    <div style={{ fontSize: '0.75rem', fontWeight: 600 }}>
                      {isCompleted ? (
                        <span style={{ color: 'var(--success)', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                          <CheckCircle2 size={13} /> {_ts('completed_07ca50')}
                        </span>
                      ) : isInProgress ? (
                        <span style={{ color: 'var(--primary)' }}>
                          {progress}{_ts('watched_b9537d')}
                        </span>
                      ) : null}
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <button
                        className="btn btn-ghost btn-sm"
                        onClick={() => handleShare(s)}
                        title={_ts('copy_recording_link_3703a3')}
                        style={{ padding: '6px 8px' }}
                      >
                        {copiedSessionId === s.id ? <Check size={14} color="var(--success)" /> : <Share2 size={14} />}
                      </button>

                      {canManage && (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleOpenAttachModal(s);
                          }}
                          title={_ts('upload_or_attach_an_mp4_webm_vid_b4ac89')}
                          style={{ padding: '6px 10px', fontSize: '0.76rem', gap: '4px' }}
                        >
                          <UploadCloud size={13} />
                          <span>{_ts('upload_video_dc2cb2')}</span>
                        </button>
                      )}

                      <button
                        className="btn btn-primary btn-sm"
                        onClick={() => onPlayRecording(s)}
                  onTouchEnd={(e) => {
                    e.preventDefault();
                    onPlayRecording(s);
                  }}
                        style={{ gap: '6px', fontWeight: 700, padding: '6px 14px' }}
                      >
                        <Play size={14} /> {_ts('watch_recording_c7ffd5')}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
        </>
      ) : (
        /* LIST VIEW */
        <div
          className="card"
          style={{
            padding: 0,
            overflow: 'hidden',
            background: 'var(--bg-surface)',
            border: '1px solid var(--border-subtle)',
          }}
        >
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.85rem' }}>
              <thead>
                <tr style={{ background: 'var(--bg-card)', borderBottom: '1px solid var(--border-subtle)' }}>
                  <th style={{ padding: '12px 16px', fontWeight: 700, color: 'var(--text-secondary)' }}>{_ts('lecture_recording_c69f0d')}</th>
                  <th style={{ padding: '12px 16px', fontWeight: 700, color: 'var(--text-secondary)' }}>{_ts('course_3730c9')}</th>
                  <th style={{ padding: '12px 16px', fontWeight: 700, color: 'var(--text-secondary)' }}>{_ts('instructor_07f8bc')}</th>
                  <th style={{ padding: '12px 16px', fontWeight: 700, color: 'var(--text-secondary)' }}>{_ts('duration_e02d2a')}</th>
                  <th style={{ padding: '12px 16px', fontWeight: 700, color: 'var(--text-secondary)' }}>{_ts('date_447497')}</th>
                  <th style={{ padding: '12px 16px', fontWeight: 700, color: 'var(--text-secondary)' }}>{_ts('progress_46b5f8')}</th>
                  <th style={{ padding: '12px 16px', fontWeight: 700, color: 'var(--text-secondary)', textAlign: 'right' }}>{_ts('action_004bf6')}</th>
                </tr>
              </thead>
              <tbody>
                {displayedRecordings.map((s) => {
                  const progress = s.watchProgressPercentage ?? 0;
                  const isCompleted = progress === 100;

                  return (
                    <tr
                      key={s.id}
                      onClick={() => onPlayRecording(s)}
                  onTouchEnd={(e) => {
                    e.preventDefault();
                    onPlayRecording(s);
                  }}
                      style={{
                        borderBottom: '1px solid var(--border-subtle)',
                        cursor: 'pointer',
                        transition: 'background 0.15s',
                      }}
                      onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--bg-card)')}
                      onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
                    >
                      <td style={{ padding: '14px 16px', fontWeight: 800, color: 'var(--text-main)', maxWidth: '300px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                          <div
                            style={{
                              width: '32px',
                              height: '32px',
                              borderRadius: '6px',
                              background: 'rgba(99, 102, 241, 0.15)',
                              color: 'var(--primary)',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              flexShrink: 0,
                            }}
                          >
                            <Play size={16} />
                          </div>
                          <div>
                            <div>{s.title}</div>
                            {s.agenda && (
                              <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 400 }}>
                                {s.agenda.split('\n')[0]}
                              </div>
                            )}
                          </div>
                        </div>
                      </td>
                      <td style={{ padding: '14px 16px', color: 'var(--text-secondary)' }}>
                        {s.courseTitle || useCourseStore.getState().courses.find((c) => c.id === s.courseId)?.title || 'General Curriculum'}
                      </td>
                      <td style={{ padding: '14px 16px', color: 'var(--text-main)', fontWeight: 600 }}>
                        {s.instructorName || 'Faculty Trainer'}
                      </td>
                      <td style={{ padding: '14px 16px', color: 'var(--text-muted)' }}>
                        {formatDisplayDuration(s, detectedDurations)}
                      </td>
                      <td style={{ padding: '14px 16px', color: 'var(--text-muted)', fontSize: '0.8rem' }}>
                        {s.date || 'Recent'}
                      </td>
                      <td style={{ padding: '14px 16px' }}>
                        {isCompleted ? (
                          <span className="badge badge-success" style={{ fontSize: '0.72rem' }}>{_ts('watched_8a10e0')}</span>
                        ) : progress > 0 ? (
                          <span className="badge badge-secondary" style={{ fontSize: '0.72rem' }}>{progress}%</span>
                        ) : null}
                      </td>
                      <td style={{ padding: '14px 16px', textAlign: 'right' }}>
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                          <button
                            className="btn btn-ghost btn-sm"
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleBookmark(s.id);
                              showNotice(s.isBookmarked ? 'Removed from bookmarks' : 'Added to bookmarks');
                            }}
                            title={_ts('bookmark_38afb4')}
                            style={{ padding: '4px 8px' }}
                          >
                            <Bookmark size={14} fill={s.isBookmarked ? _ts('var_accent_purple_b30a4f') : 'none'} color={s.isBookmarked ? _ts('var_accent_purple_b30a4f') : _ts('currentcolor_be92d0')} />
                          </button>
                          <button
                            className="btn btn-primary btn-sm"
                            onClick={(e) => {
                              e.stopPropagation();
                              onPlayRecording(s);
                            }}
                            style={{ padding: '4px 12px', fontSize: '0.78rem', fontWeight: 700 }}
                          >
                            {_ts('play_de3c73')}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Upload / Attach Recording Modal */}
      {attachModalSession && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'var(--bg-overlay)',
            backdropFilter: 'blur(5px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1100,
            padding: '20px',
          }}
          onClick={() => !isSaving && setAttachModalSession(null)}
        >
          <div
            className="card"
            style={{
              maxWidth: '540px',
              width: '100%',
              background: 'var(--bg-surface)',
              border: '1px solid var(--border-subtle)',
              borderRadius: '16px',
              padding: '24px',
              boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.5)',
              position: 'relative',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '16px' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 800, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <UploadCloud size={20} color="var(--primary)" />
                  {_ts('attach_class_video_recording_97578a')}
                </h3>
                <p style={{ margin: '4px 0 0', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                  {_ts('session_5a028e')} <span style={{ color: 'var(--text-main)', fontWeight: 600 }}>{attachModalSession.title}</span>
                </p>
              </div>
              <button
                className="btn btn-ghost btn-sm"
                onClick={() => !isSaving && setAttachModalSession(null)}
                disabled={isSaving}
                style={{ padding: '6px', borderRadius: '8px' }}
              >
                <X size={18} />
              </button>
            </div>

            {/* Tabs */}
            <div style={{ display: 'flex', gap: '8px', marginBottom: '18px', borderBottom: '1px solid var(--border-subtle)', paddingBottom: '10px' }}>
              <button
                type="button"
                onClick={() => setAttachTab('upload')}
                style={{
                  padding: '8px 14px',
                  borderRadius: '8px',
                  border: 'none',
                  fontSize: '0.85rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  background: attachTab === 'upload' ? 'rgba(99, 102, 241, 0.15)' : 'transparent',
                  color: attachTab === 'upload' ? 'var(--primary)' : 'var(--text-secondary)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                }}
              >
                <UploadCloud size={15} /> {_ts('upload_video_file_mp4_webm_adb711')}
              </button>
              <button
                type="button"
                onClick={() => setAttachTab('url')}
                style={{
                  padding: '8px 14px',
                  borderRadius: '8px',
                  border: 'none',
                  fontSize: '0.85rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  background: attachTab === 'url' ? 'rgba(99, 102, 241, 0.15)' : 'transparent',
                  color: attachTab === 'url' ? 'var(--primary)' : 'var(--text-secondary)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                }}
              >
                <ExternalLink size={15} /> {_ts('direct_video_url_7f06a1')}
              </button>
            </div>

            {/* Upload Tab */}
            {attachTab === 'upload' && (
              <div>
                <label
                  style={{
                    border: '2px dashed var(--border-subtle)',
                    borderRadius: '12px',
                    padding: '24px',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: isSaving ? 'not-allowed' : 'pointer',
                    background: 'var(--bg-card)',
                    textAlign: 'center',
                    marginBottom: '16px',
                  }}
                >
                  <input
                    type="file"
                    accept="video/mp4,video/webm,video/mkv,video/quicktime"
                    style={{ display: 'none' }}
                    disabled={isSaving}
                    onChange={(e) => {
                      if (e.target.files && e.target.files[0]) {
                        setSelectedFile(e.target.files[0]);
                      }
                    }}
                  />
                  <UploadCloud size={36} color="var(--primary)" style={{ marginBottom: '8px' }} />
                  {selectedFile ? (
                    <div>
                      <div style={{ fontWeight: 700, color: 'var(--text-main)', fontSize: '0.9rem' }}>
                        {selectedFile.name}
                      </div>
                      <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                        {(selectedFile.size / (1024 * 1024)).toFixed(2)} {_ts('mb_ready_to_upload_35bfb8')}
                      </div>
                    </div>
                  ) : (
                    <div>
                      <div style={{ fontWeight: 700, color: 'var(--text-main)', fontSize: '0.9rem' }}>
                        {_ts('click_or_drag_to_choose_lecture__0ff58d')}
                      </div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                        {_ts('supports_mp4_webm_mkv_up_to_500m_db3a71')}
                      </div>
                    </div>
                  )}
                </label>

                {uploadProgress !== null && (
                  <div style={{ marginBottom: '16px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: '4px' }}>
                      <span>{_ts('uploading_to_cloud_storage_43b6de')}</span>
                      <span>{uploadProgress}%</span>
                    </div>
                    <div style={{ width: '100%', height: '6px', background: 'var(--bg-card)', borderRadius: '3px', overflow: 'hidden' }}>
                      <div
                        style={{
                          width: `${uploadProgress}%`,
                          height: '100%',
                          background: 'linear-gradient(90deg, #6366f1, #10b981)',
                          transition: 'width 0.2s',
                        }}
                      />
                    </div>
                  </div>
                )}

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                  <button
                    className="btn btn-secondary btn-sm"
                    disabled={isSaving}
                    onClick={() => setAttachModalSession(null)}
                  >
                    {_ts('cancel_ea4788')}
                  </button>
                  <button
                    className="btn btn-primary btn-sm"
                    disabled={!selectedFile || isSaving}
                    onClick={handleUploadRecordingFile}
                    style={{ gap: '6px', fontWeight: 700 }}
                  >
                    {isSaving ? 'Uploading...' : _ts('save_publish_recording_4c0581')}
                  </button>
                </div>
              </div>
            )}

            {/* Direct URL Tab */}
            {attachTab === 'url' && (
              <div>
                <div style={{ marginBottom: '16px' }}>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '6px' }}>
                    {_ts('video_url_mp4_webm_or_s3_link_9218a8')}
                  </label>
                  <input
                    type="url"
                    value={urlInput}
                    onChange={(e) => setUrlInput(e.target.value)}
                    placeholder="https://.../video.mp4"
                    disabled={isSaving}
                    style={{
                      width: '100%',
                      padding: '10px 12px',
                      borderRadius: '8px',
                      border: '1px solid var(--border-subtle)',
                      background: 'var(--bg-card)',
                      color: 'var(--text-main)',
                      fontSize: '0.85rem',
                    }}
                  />
                  <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '4px', display: 'block' }}>
                    {_ts('provide_a_direct_video_link_or_s_a8cd37')}
                  </span>
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                  <button
                    className="btn btn-secondary btn-sm"
                    disabled={isSaving}
                    onClick={() => setAttachModalSession(null)}
                  >
                    {_ts('cancel_ea4788')}
                  </button>
                  <button
                    className="btn btn-primary btn-sm"
                    disabled={!urlInput.trim() || isSaving}
                    onClick={handleSaveRecordingUrl}
                    style={{ gap: '6px', fontWeight: 700 }}
                  >
                    {isSaving ? 'Saving...' : _ts('save_recording_url_82ac2d')}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
