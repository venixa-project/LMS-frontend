import React, { useState, useMemo, useEffect } from 'react';
import { useSearchParams, useLocation, useNavigate } from 'react-router-dom';
import { useAuthStore } from '../../lib/store';
import { useLiveSessionStore } from '../../lib/liveSessionStore';
import { useCohortStore } from '../../lib/cohortStore';
import { useDepartmentStore } from '../../lib/departmentStore';
import { useCourseStore } from '../../lib/courseStore';
import { LiveSession } from '../../types';
import {
  Video, Plus, Calendar, Clock, Users, ExternalLink,
  Edit2, X, CheckCircle2, AlertTriangle, Play, Radio,
  ShieldCheck, FileText, Check, AlertCircle, Download,
  Filter, UserCheck, Shield, ChevronRight, ChevronLeft, Search, Share2,
  Trash2, PhoneCall, Sparkles, LayoutList, CalendarDays,
  Copy, BookOpen, GraduationCap, Building2, List, MapPin, Eye, Settings,
  Square, UploadCloud
} from 'lucide-react';

import { ScheduleLiveSessionModal } from './components/ScheduleLiveSessionModal';
import { CreateTimetablePeriodModal } from './components/CreateTimetablePeriodModal';
import { LiveClassroomDemoModal } from './components/LiveClassroomDemoModal';
import { LiveRecordingPlayerModal } from './components/LiveRecordingPlayerModal';
import { SessionRosterModal } from './components/SessionRosterModal';
import { WeeklyTimetableView } from './components/WeeklyTimetableView';
import { RecordedClassesView } from './components/RecordedClassesView';
import { MeetingRecorderWidget } from './components/MeetingRecorderWidget';
import { useScreenRecorder } from '../../lib/useScreenRecorder';
import { MeetingProviderBadge, GoogleMeetJoinButton, GoogleMeetIcon } from '../../components/GoogleMeet';
import { isValidGoogleMeetUrl } from '../../lib/googleMeet';
import { ConfirmationModal } from '../../components/ConfirmationModal';
import { apiClient } from '../../lib/apiClient';

// Dedicated Sub-Pages for Backward Compatibility & Direct Routing
import { TimetablePage } from './TimetablePage';
import { AttendanceLedgerPage } from './AttendanceLedgerPage';
import { useTranslation } from 'react-i18next';

export { TimetablePage, AttendanceLedgerPage };

interface Props {
  defaultTab?: 'live_sessions' | 'timetable' | 'recordings' | 'attendance' | 'upcoming' | 'past';
}

export const LiveSessionsPage: React.FC<Props> = ({ defaultTab = 'live_sessions' }) => {
  const { t: _ts } = useTranslation('screens');
  const location = useLocation();
  const navigate = useNavigate();
  const currentPath = location.pathname;

  const { user } = useAuthStore();
  const isTrainer = user?.activeRole === 'trainer' || user?.activeRole === 'instructor';
  const isStudent = user?.activeRole === 'student' || user?.activeRole === 'learner';
  const isAdmin = user?.activeRole === 'org_admin' || user?.activeRole === 'platform_admin' || user?.activeRole === 'lms_admin';

  const [searchParams, setSearchParams] = useSearchParams();

  // Determine initial active tab from props or URL
  const determineInitialTab = (): 'live_sessions' | 'timetable' | 'recordings' => {
    const tabParam = searchParams.get('tab');
    if (tabParam === 'timetable' || tabParam === 'weekly-timetable') return 'timetable';
    if (tabParam === 'recordings' || tabParam === 'recorded-classes' || tabParam === 'recorded_classes') return 'recordings';
    if (tabParam === 'live' || tabParam === 'live-sessions') return 'live_sessions';
    if (defaultTab === 'timetable' || currentPath === '/timetable' || currentPath === '/weekly-timetable' || currentPath === '/classes-timetable') {
      return 'timetable';
    }
    if (defaultTab === 'recordings' || currentPath === '/recorded-classes' || currentPath === '/recorded_classes' || currentPath === '/recordings') {
      return 'recordings';
    }
    return 'live_sessions';
  };

  const [activeTab, setActiveTab] = useState<'live_sessions' | 'timetable' | 'recordings'>(determineInitialTab);

  useEffect(() => {
    setActiveTab(determineInitialTab());
  }, [currentPath, searchParams]);

  // Live Sessions from centralized store
  const {
    sessions,
    fetchSessions,
    startBroadcast,
    endSession,
    cancelSession,
    deleteSession,
    generateGoogleMeet,
    attachGoogleMeet,
    defaultMeetUrl,
    fetchDefaultMeetUrl,
    setDefaultMeetUrl,
  } = useLiveSessionStore();

  const { cohorts, fetchCohorts } = useCohortStore();
  const { courses, enrollments, fetchCourses } = useCourseStore();

  useEffect(() => {
    fetchSessions();
    fetchCohorts();
    fetchCourses();
    fetchDefaultMeetUrl();
    const interval = setInterval(() => {
      fetchSessions();
    }, 30000);
    const handleFocus = () => {
      fetchSessions();
      fetchCohorts();
      fetchCourses();
      fetchDefaultMeetUrl();
    };
    window.addEventListener('focus', handleFocus);
    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', handleFocus);
    };
  }, [fetchSessions, fetchCohorts, fetchCourses, fetchDefaultMeetUrl]);

  // Sub-filter for Live Sessions
  const [statusFilter, setStatusFilter] = useState<'all' | 'live' | 'upcoming' | 'ended' | 'cancelled'>('all');
  const [deptFilter, setDeptFilter] = useState('all');
  const [courseFilter, setCourseFilter] = useState('all');
  const [cohortFilter, setCohortFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<'list' | 'calendar'>('list');

  // Modals State
  const [isScheduleModalOpen, setIsScheduleModalOpen] = useState(false);
  const [isTimetablePeriodModalOpen, setIsTimetablePeriodModalOpen] = useState(false);
  const [editingTimetableSession, setEditingTimetableSession] = useState<LiveSession | null>(null);
  const [attachMeetSession, setAttachMeetSession] = useState<LiveSession | null>(null);
  const [attachMeetUrlInput, setAttachMeetUrlInput] = useState('');
  const [attachMeetError, setAttachMeetError] = useState<string | null>(null);
  const [isGeneratingMeet, setIsGeneratingMeet] = useState(false);
  const [sessionToEdit, setSessionToEdit] = useState<LiveSession | null>(null);
  const [selectedDetailSession, setSelectedDetailSession] = useState<LiveSession | null>(null);
  const [activeLiveRoomSession, setActiveLiveRoomSession] = useState<LiveSession | null>(null);
  const [recordingModalSession, setRecordingModalSession] = useState<LiveSession | null>(null);
  const [rosterModalSession, setRosterModalSession] = useState<LiveSession | null>(null);
  const [concludeModalSession, setConcludeModalSession] = useState<LiveSession | null>(null);
  const [meetLaunchedNotice, setMeetLaunchedNotice] = useState(false);

  // Institutional Default Google Meet State
  const [isDefaultMeetModalOpen, setIsDefaultMeetModalOpen] = useState(false);
  const [defaultMeetInput, setDefaultMeetInput] = useState('');
  const [defaultMeetError, setDefaultMeetError] = useState<string | null>(null);
  const [saveAsDefaultRoom, setSaveAsDefaultRoom] = useState(true);

  useEffect(() => {
    fetchDefaultMeetUrl();
  }, [fetchDefaultMeetUrl]);

  // Cancellation Modal
  const [cancelModalSession, setCancelModalSession] = useState<LiveSession | null>(null);
  const [cancelReason, setCancelReason] = useState('Faculty schedule conflict & curriculum rescheduling');
  const [deleteSessionModal, setDeleteSessionModal] = useState<{ id: string; title: string } | null>(null);

  // Screen & Google Meet In-Browser Recorder
  const {
    state: recorderState,
    startRecording,
    pauseRecording,
    resumeRecording,
    stopRecording,
    cancelRecording,
  } = useScreenRecorder();

  const [recordingGuideSession, setRecordingGuideSession] = useState<LiveSession | null>(null);
  const [recordingError, setRecordingError] = useState<string | null>(null);

  const confirmStartRecording = async (s: LiveSession) => {
    setRecordingError(null);
    const res = await startRecording({ id: s.id, title: s.title, withMic: true });
    if (res.success) {
      setRecordingGuideSession(null);
      showNotice(`Recording started! Switch back here or click "Stop Recording" when finished.`);
    } else if ((res as any).cancelled) {
      setRecordingGuideSession(null);
      showNotice('Screen selection was cancelled — recording did not start.');
    } else if (res.error) {
      setRecordingGuideSession(null);
      setRecordingError(res.error);
      showNotice(`Recording failed: ${res.error}`);
    }
  };

  const handleStartMeetingRecording = (s: LiveSession) => {
    setRecordingError(null);
    setRecordingGuideSession(s);
  };

  const handleStopAndSaveRecorder = async () => {
    if (recorderState.duration < 10) {
      const ok = window.confirm(
        `Notice: Your recording is only ${recorderState.duration} second(s) long.\n\nIf you were still in the Jitsi Meet lobby ("Getting ready..."), saving now will only record that preview screen.\n\nDo you want to save this short recording anyway? Click Cancel to keep recording.`
      );
      if (!ok) return;
    }
    const res = await stopRecording();
    if (res.success) {
      setRecordingError(null);
      await fetchSessions();
      showNotice(`Live class recording saved and uploaded successfully! Students can now replay it in Recorded Classes.`);
    } else if (res.error) {
      setRecordingError(res.error);
      showNotice(`Failed to upload recording: ${res.error}`);
    }
  };

  // Notification Banner
  const [noticeBanner, setNoticeBanner] = useState<string | null>(null);
  const [copiedSessionId, setCopiedSessionId] = useState<string | null>(null);

  // Check URL query param for sessionId
  useEffect(() => {
    const sessionIdParam = searchParams.get('sessionId');
    if (sessionIdParam) {
      const found = sessions.find((s) => s.id === sessionIdParam);
      if (found) {
        if (found.status === 'live') {
          setActiveLiveRoomSession(found);
        } else if (found.status === 'ended' && found.recordingUrl) {
          setRecordingModalSession(found);
        } else {
          setNoticeBanner(`Loaded session details for "${found.title}".`);
        }
      }
    }
  }, [searchParams, sessions]);

  const showNotice = (msg: string) => {
    setNoticeBanner(msg);
    setTimeout(() => setNoticeBanner(null), 6000);
  };

  // Student Cohorts & Courses (dynamically resolved)
  const studentCohorts = useMemo(() => {
    if (!isStudent || !user) return [];
    const uid = user.id;
    const uemail = user.email?.toLowerCase();
    const uroll = user.rollNo?.toLowerCase();
    const uname = user.displayName?.toLowerCase();

    return cohorts.filter((c) => {
      const studentList = c.studentIds || [];
      const inStudentList = studentList.some((sid) => {
        const sLower = sid.toLowerCase();
        return (
          sid === uid ||
          (uemail && sLower === uemail) ||
          (uroll && sLower === uroll) ||
          (uname && sLower === uname)
        );
      });
      const isDemoMatch = (uid === 'u-001' || uemail === 'student@lms.demo') && (c.id === 'coh-001' || studentList.includes('u-001'));
      return inStudentList || isDemoMatch;
    });
  }, [isStudent, cohorts, user]);

  const studentCohortIds = useMemo(() => {
    if (!isStudent) return [];
    const fromUser = user?.departmentId ? [user.departmentId] : [];
    const fromEnrollments = enrollments.map((e) => e.cohortId).filter(Boolean) as string[];
    const fromCohorts = studentCohorts.map((c) => c.id);
    return Array.from(new Set([...fromUser, ...fromEnrollments, ...fromCohorts]));
  }, [isStudent, user?.departmentId, enrollments, studentCohorts]);

  const studentCohortNames = useMemo(() => {
    if (!isStudent) return [];
    return studentCohorts.map((c) => c.name.toLowerCase());
  }, [isStudent, studentCohorts]);

  const studentCourseIds = useMemo(() => {
    if (!isStudent) return [];
    const fromUser = user?.eligibleCourseIds || [];
    const fromEnrollments = enrollments.map((e) => e.courseId).filter(Boolean);
    const fromCohorts = studentCohorts.map((c) => c.courseId).filter(Boolean) as string[];
    return Array.from(new Set([...fromUser, ...fromEnrollments, ...fromCohorts]));
  }, [isStudent, user?.eligibleCourseIds, enrollments, studentCohorts]);

  const studentCourseTitles = useMemo(() => {
    if (!isStudent) return [];
    return courses
      .filter((c) => studentCourseIds.includes(c.id) || studentCourseIds.includes(c.slug || ''))
      .map((c) => c.title.toLowerCase());
  }, [isStudent, studentCourseIds, courses]);

  // Filtered Sessions for the current role
  const roleFilteredSessions = useMemo(() => {
    if (isStudent) {
      const sId = user?.id || '';
      return sessions.filter((s) => {
        // Exclude faculty internal meetings
        if (
          s.audienceScope === 'faculty' ||
          s.targetAudienceType === 'faculty_only' ||
          s.targetAudienceType === 'faculty_all' ||
          s.targetAudienceType === 'faculty_selected'
        ) {
          return false;
        }

        // If explicitly assigned in targeted student IDs
        if (s.targetStudentIds && s.targetStudentIds.length > 0) {
          if (s.targetStudentIds.includes(sId)) return true;
          if (s.targetAudienceType === 'selected_students') return false;
        }

        // Match by Cohort ID or Cohort Name
        if (s.cohortId && studentCohortIds.includes(s.cohortId)) return true;
        if (s.cohortName && studentCohortNames.includes(s.cohortName.toLowerCase())) return true;

        // Match by Course ID or Course Title
        if (s.courseId && studentCourseIds.includes(s.courseId)) return true;
        if (
          s.courseTitle &&
          studentCourseTitles.some(
            (t) =>
              s.courseTitle?.toLowerCase().includes(t) ||
              t.includes(s.courseTitle?.toLowerCase() || '')
          )
        ) {
          return true;
        }

        // General student session (open to all students in institution / combined)
        if (
          s.targetAudienceType === 'all_cohort' ||
          s.targetAudienceType === 'all_enrolled' ||
          s.targetAudienceType === 'combined' ||
          !s.targetAudienceType ||
          s.audienceScope === 'students' ||
          s.audienceScope === 'both'
        ) {
          if (!s.courseId && !s.cohortId) return true;
          if (studentCourseIds.length === 0 && studentCohortIds.length === 0) return true;
          if (s.courseId && (studentCourseIds.length === 0 || studentCourseIds.includes(s.courseId))) return true;
          if (s.cohortId && (studentCohortIds.length === 0 || studentCohortIds.includes(s.cohortId))) return true;
          return true;
        }

        return false;
      });
    }

    if (isTrainer) {
      const tId = user?.id || 'u-004';
      return sessions.filter((s) => {
        const isAssignedTrainer = s.instructorId === tId;
        const isCreator = s.createdBy === tId;
        const isTargetedStaff = Boolean(s.targetStaffIds && s.targetStaffIds.includes(tId));
        const isFacultyWide = (s.targetAudienceType === 'all_faculty' || s.targetAudienceType === 'faculty_all');
        return isAssignedTrainer || isCreator || isTargetedStaff || isFacultyWide;
      });
    }

    // Admins see all sessions
    return sessions;
  }, [sessions, isStudent, isTrainer, user?.id, studentCohortIds, studentCohortNames, studentCourseIds, studentCourseTitles]);

  // Apply Search and Dropdown Filters
  const displayedSessions = useMemo(() => {
    return roleFilteredSessions.filter((s) => {
      if (statusFilter === 'live' && s.status !== 'live') return false;
      if (statusFilter === 'upcoming' && s.status !== 'scheduled') return false;
      if (statusFilter === 'ended' && s.status !== 'ended') return false;
      if (statusFilter === 'cancelled' && s.status !== 'cancelled') return false;

      if (deptFilter !== 'all' && s.departmentId !== deptFilter) return false;
      if (courseFilter !== 'all' && s.courseId !== courseFilter) return false;
      if (cohortFilter !== 'all' && s.cohortId !== cohortFilter) return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchTitle = s.title.toLowerCase().includes(q);
        const matchTrainer = s.instructorName?.toLowerCase().includes(q);
        const matchDesc = s.description?.toLowerCase().includes(q);
        if (!matchTitle && !matchTrainer && !matchDesc) return false;
      }

      return true;
    });
  }, [roleFilteredSessions, statusFilter, deptFilter, courseFilter, cohortFilter, searchQuery]);

  // Metric Stats
  const stats = useMemo(() => {
    const liveCount = roleFilteredSessions.filter((s) => s.status === 'live').length;
    const upcomingCount = roleFilteredSessions.filter((s) => s.status === 'scheduled').length;
    const endedCount = roleFilteredSessions.filter((s) => s.status === 'ended').length;
    const totalEnrolled = roleFilteredSessions.reduce((acc, curr) => acc + (curr.enrolledCount || 0), 0);
    return { liveCount, upcomingCount, endedCount, totalEnrolled };
  }, [roleFilteredSessions]);

  // Copy Meeting Link
  const handleCopyLink = (session: LiveSession) => {
    const link = session.meetingUrl || session.joinLink;
    if (!link) {
      showNotice('This session does not have a Jitsi Meet link configured yet.');
      return;
    }
    navigator.clipboard.writeText(link);
    setCopiedSessionId(session.id);
    showNotice(`Jitsi Meet link copied successfully.`);
    setTimeout(() => setCopiedSessionId(null), 3000);
  };

  // Share Meeting Link via Web Share API or Clipboard Fallback
  const handleShareLink = async (session: LiveSession) => {
    const link = session.meetingUrl || session.joinLink;
    if (!link) {
      showNotice('This session does not have a Jitsi Meet link configured yet.');
      return;
    }
    const shareData = {
      title: session.title,
      text: `Join the live class session "${session.title}" on Jitsi Meet:`,
      url: link,
    };
    if (navigator.share && navigator.canShare && navigator.canShare(shareData)) {
      try {
        await navigator.share(shareData);
        showNotice('Session link shared successfully.');
        return;
      } catch (err: any) {
        if (err.name === 'AbortError') return;
      }
    }
    navigator.clipboard.writeText(link);
    setCopiedSessionId(session.id);
    showNotice(`Jitsi Meet link copied to clipboard: ${link}`);
    setTimeout(() => setCopiedSessionId(null), 3000);
  };

  // Generate canonical Jitsi Meet link
  const handleGenerateMeet = async (sessionId: string) => {
    const res = await generateGoogleMeet(sessionId);
    if (res.success && res.meetingUrl) {
      showNotice(`Jitsi Meet room created and saved: ${res.meetingUrl}`);
    } else {
      showNotice(res.message || 'Failed to generate Jitsi Meet room.');
    }
  };

  // Check if session is within the permitted 15-minute join window (and not ended)
  const isJoinWindowOpen = (session: LiveSession) => {
    if (session.status === 'live') return true;
    if (session.status === 'ended' || session.status === 'cancelled') return false;
    if (!session.date || !session.startTime) return false;
    try {
      const datePart = typeof session.date === 'string'
        ? session.date.slice(0, 10)
        : new Date(session.date).toISOString().slice(0, 10);

      const [startH, startM] = (session.startTime || '10:00').split(':').map(Number);
      const sessionStart = new Date(`${datePart}T${String(startH || 0).padStart(2, '0')}:${String(startM || 0).padStart(2, '0')}:00`);

      let sessionEnd: Date;
      if (session.endTime) {
        const [endH, endM] = session.endTime.split(':').map(Number);
        sessionEnd = new Date(`${datePart}T${String(endH || 0).padStart(2, '0')}:${String(endM || 0).padStart(2, '0')}:00`);
      } else {
        sessionEnd = new Date(sessionStart.getTime() + 90 * 60 * 1000);
      }

      if (isNaN(sessionStart.getTime())) return true;

      const now = new Date();
      const windowStart = new Date(sessionStart.getTime() - 15 * 60 * 1000);

      // Permitted join window: 15 minutes before scheduled start time until scheduled end time
      return now >= windowStart && now <= sessionEnd;
    } catch {
      return true;
    }
  };

  // Confirm Cancellation
  const handleConfirmCancel = () => {
    if (!cancelModalSession) return;
    cancelSession(cancelModalSession.id, cancelReason, true);
    showNotice(`Session "${cancelModalSession.title}" has been cancelled and students notified.`);
    setCancelModalSession(null);
  };

  // Time until start formatter
  const getTimeUntilStart = (dateStr?: string, timeStr?: string) => {
    if (!dateStr || !timeStr) return 'Upcoming';
    try {
      const targetDate = new Date(`${dateStr}T${timeStr}:00`);
      const now = new Date();
      const diffMs = targetDate.getTime() - now.getTime();

      if (diffMs <= 0) return 'Starting imminently';
      const diffMins = Math.floor(diffMs / (1000 * 60));
      const diffHours = Math.floor(diffMins / 60);
      const diffDays = Math.floor(diffHours / 24);

      if (diffDays > 0) return `Starts in ${diffDays}d ${diffHours % 24}h`;
      if (diffHours > 0) return `Starts in ${diffHours}h ${diffMins % 60}m`;
      return `Starts in ${diffMins} minutes`;
    } catch {
      return 'Upcoming';
    }
  };

  if (defaultTab === 'attendance' || currentPath === '/attendance' || currentPath === '/attendance-ledger') {
    return <AttendanceLedgerPage />;
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', paddingBottom: '40px' }}>
      {/* Toast Notification Banner */}
      {noticeBanner && (
        <div
          style={{
            background: 'var(--bg-surface)',
            border: '1px solid var(--primary)',
            borderLeft: '4px solid var(--primary)',
            padding: '12px 18px',
            borderRadius: 'var(--radius-md)',
            boxShadow: 'var(--shadow-md)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
            animation: 'fadeIn 0.2s ease-out',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <Sparkles size={18} color="var(--primary)" />
            <span style={{ fontSize: '0.875rem', fontWeight: 600 }}>{noticeBanner}</span>
          </div>
          <button onClick={() => setNoticeBanner(null)} style={{ color: 'var(--text-muted)', cursor: 'pointer', background: 'transparent', border: 'none' }}>
            <X size={16} />
          </button>
        </div>
      )}

      {/* Header & Primary Actions */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '16px' }}>
        <div>
          <h1 style={{ fontSize: '1.85rem', margin: '0 0 4px 0', fontWeight: 800 }}>
            {activeTab === 'timetable'
              ? _ts('my_weekly_timetable_bbe5f2')
              : activeTab === 'recordings'
                ? 'Recorded Classes & Lectures'
                : 'Live Sessions & Broadcasts'}
          </h1>
          <p className="text-secondary text-sm" style={{ margin: 0 }}>
            {activeTab === 'timetable'
              ? _ts('personalized_weekly_schedule_tim_7b6957')
              : activeTab === 'recordings'
                ? 'On-demand video lecture library with AI transcripts, chapter bookmarks, and downloadable slide materials.'
                : 'Schedule and manage live classes, broadcasts, and interactive webinars.'}
          </p>
        </div>

        {/* Action Buttons */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          {(isAdmin || isTrainer) && (
            <button
              className="btn btn-primary"
              onClick={() => {
                if (activeTab === 'timetable') {
                  setIsTimetablePeriodModalOpen(true);
                } else {
                  setSessionToEdit(null);
                  setIsScheduleModalOpen(true);
                }
              }}
              style={{ gap: '8px', padding: '10px 20px', fontWeight: 700 }}
            >
              <Plus size={18} /> {activeTab === 'timetable' ? _ts('add_class_period_c09bfe') : _ts('schedule_live_session_c8f70f')}
            </button>
          )}
        </div>
      </div>


      {/* 1. MY WEEKLY TIMETABLE TAB CONTENT */}
      {activeTab === 'timetable' && (
        <WeeklyTimetableView
          sessions={sessions}
          onSelectSession={(session) => setSelectedDetailSession(session)}
          onEditSession={(session) => {
            setEditingTimetableSession(session);
            setIsTimetablePeriodModalOpen(true);
          }}
          onLaunchLiveRoom={(session) => setActiveLiveRoomSession(session)}
          onOpenScheduleModal={() => {
            setEditingTimetableSession(null);
            setIsTimetablePeriodModalOpen(true);
          }}
          showNotice={showNotice}
        />
      )}

      {/* 2. RECORDED CLASSES TAB CONTENT */}
      {activeTab === 'recordings' && (
        <RecordedClassesView
          sessions={roleFilteredSessions}
          onPlayRecording={(session) => setRecordingModalSession(session)}
          showNotice={showNotice}
        />
      )}

      {/* 3. LIVE SESSIONS HUB */}
      {activeTab === 'live_sessions' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>

          {/* Live Sessions Animations & Card Polish */}
          <style>{`
            @keyframes lsFadeSlideUp {
              from { opacity: 0; transform: translateY(10px); }
              to { opacity: 1; transform: translateY(0); }
            }
            @keyframes lsLivePulse {
              0%, 100% { transform: scale(1); opacity: 1; }
              50% { transform: scale(1.35); opacity: 0.6; }
            }
            .ls-stat-card {
              transition: transform 0.2s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.2s ease, border-color 0.2s ease;
              animation: lsFadeSlideUp 0.35s ease both;
            }
            .ls-stat-card:hover {
              transform: translateY(-3px);
              box-shadow: 0 10px 24px rgba(15, 23, 42, 0.08);
            }
            .ls-session-card {
              transition: transform 0.22s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.22s ease, border-color 0.22s ease;
              animation: lsFadeSlideUp 0.38s ease both;
            }
            .ls-session-card:hover {
              transform: translateY(-4px);
              box-shadow: 0 14px 30px rgba(15, 23, 42, 0.1);
              border-color: rgba(99, 102, 241, 0.45) !important;
            }
            .ls-live-dot {
              animation: lsLivePulse 1.4s ease-in-out infinite;
            }
          `}</style>

          {/* 4 Summary Metric Cards (Interactive Filter Buttons) */}
          <div className="grid-4" style={{ gap: '16px' }}>
            <button
              type="button"
              onClick={() => setStatusFilter((prev) => (prev === 'live' ? 'all' : 'live'))}
              aria-pressed={statusFilter === 'live'}
              className="ls-stat-card"
              style={{
                background: 'linear-gradient(135deg, rgba(239, 68, 68, 0.09) 0%, var(--bg-surface) 75%)',
                border: statusFilter === 'live' ? '1.5px solid #ef4444' : '1px solid rgba(239, 68, 68, 0.22)',
                borderRadius: '14px',
                boxShadow: statusFilter === 'live' ? '0 8px 20px rgba(239, 68, 68, 0.16)' : 'var(--shadow-sm)',
                padding: '18px 20px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '12px',
                width: '100%',
                textAlign: 'left',
                cursor: 'pointer',
                transition: 'transform 0.18s ease, box-shadow 0.18s ease, border-color 0.18s ease',
              }}
            >
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '4px' }}>
                  <span className="text-xs font-semibold" style={{ color: '#dc2626', textTransform: 'uppercase', letterSpacing: '0.04em' }}>{_ts('live_now_d7d30c')}</span>
                  {stats.liveCount > 0 && (
                    <span className="ls-live-dot" style={{ width: '7px', height: '7px', borderRadius: '50%', background: '#ef4444' }} />
                  )}
                </div>
                <div style={{ fontSize: '1.85rem', fontWeight: 800, lineHeight: 1.1, color: '#ef4444' }}>
                  {stats.liveCount}
                </div>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                  {stats.liveCount > 0 ? _ts('active_broadcasts_e189bd') : _ts('no_active_stream_f84e55')}
                </div>
              </div>
              <div style={{ width: '44px', height: '44px', borderRadius: '12px', background: 'linear-gradient(135deg, #ef4444 0%, #f43f5e 100%)', color: '#ffffff', boxShadow: '0 4px 12px rgba(239, 68, 68, 0.28)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <Radio size={20} />
              </div>
            </button>

            <button
              type="button"
              onClick={() => setStatusFilter((prev) => (prev === 'upcoming' ? 'all' : 'upcoming'))}
              aria-pressed={statusFilter === 'upcoming'}
              className="ls-stat-card"
              style={{
                background: 'linear-gradient(135deg, rgba(79, 70, 229, 0.09) 0%, var(--bg-surface) 75%)',
                border: statusFilter === 'upcoming' ? '1.5px solid #4f46e5' : '1px solid rgba(79, 70, 229, 0.22)',
                borderRadius: '14px',
                boxShadow: statusFilter === 'upcoming' ? '0 8px 20px rgba(79, 70, 229, 0.16)' : 'var(--shadow-sm)',
                padding: '18px 20px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '12px',
                animationDelay: '40ms',
                width: '100%',
                textAlign: 'left',
                cursor: 'pointer',
                transition: 'transform 0.18s ease, box-shadow 0.18s ease, border-color 0.18s ease',
              }}
            >
              <div>
                <span className="text-xs font-semibold" style={{ color: '#4f46e5', display: 'block', marginBottom: '4px', textTransform: 'uppercase', letterSpacing: '0.04em' }}>{_ts('upcoming_14ab5b')}</span>
                <div style={{ fontSize: '1.85rem', fontWeight: 800, lineHeight: 1.1, color: '#4f46e5' }}>
                  {stats.upcomingCount}
                </div>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                  {_ts('scheduled_ahead_2ef7e7')}
                </div>
              </div>
              <div style={{ width: '44px', height: '44px', borderRadius: '12px', background: 'linear-gradient(135deg, #4f46e5 0%, #3b82f6 100%)', color: '#ffffff', boxShadow: '0 4px 12px rgba(79, 70, 229, 0.28)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <Calendar size={20} />
              </div>
            </button>

            <button
              type="button"
              onClick={() => setStatusFilter((prev) => (prev === 'ended' ? 'all' : 'ended'))}
              aria-pressed={statusFilter === 'ended'}
              className="ls-stat-card"
              style={{
                background: 'linear-gradient(135deg, rgba(16, 185, 129, 0.09) 0%, var(--bg-surface) 75%)',
                border: statusFilter === 'ended' ? '1.5px solid #10b981' : '1px solid rgba(16, 185, 129, 0.22)',
                borderRadius: '14px',
                boxShadow: statusFilter === 'ended' ? '0 8px 20px rgba(16, 185, 129, 0.16)' : 'var(--shadow-sm)',
                padding: '18px 20px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '12px',
                animationDelay: '80ms',
                width: '100%',
                textAlign: 'left',
                cursor: 'pointer',
                transition: 'transform 0.18s ease, box-shadow 0.18s ease, border-color 0.18s ease',
              }}
            >
              <div>
                <span className="text-xs font-semibold" style={{ color: '#059669', display: 'block', marginBottom: '4px', textTransform: 'uppercase', letterSpacing: '0.04em' }}>{_ts('completed_07ca50')}</span>
                <div style={{ fontSize: '1.85rem', fontWeight: 800, lineHeight: 1.1, color: '#059669' }}>
                  {stats.endedCount}
                </div>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                  {_ts('finished_sessions_cb2dc5')}
                </div>
              </div>
              <div style={{ width: '44px', height: '44px', borderRadius: '12px', background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)', color: '#ffffff', boxShadow: '0 4px 12px rgba(16, 185, 129, 0.28)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <CheckCircle2 size={20} />
              </div>
            </button>

            <button
              type="button"
              onClick={() => setStatusFilter('all')}
              aria-pressed={statusFilter === 'all'}
              className="ls-stat-card"
              style={{
                background: 'linear-gradient(135deg, rgba(139, 92, 246, 0.09) 0%, var(--bg-surface) 75%)',
                border: statusFilter === 'all' ? '1.5px solid #8b5cf6' : '1px solid rgba(139, 92, 246, 0.22)',
                borderRadius: '14px',
                boxShadow: statusFilter === 'all' ? '0 8px 20px rgba(139, 92, 246, 0.16)' : 'var(--shadow-sm)',
                padding: '18px 20px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '12px',
                animationDelay: '120ms',
                width: '100%',
                textAlign: 'left',
                cursor: 'pointer',
                transition: 'transform 0.18s ease, box-shadow 0.18s ease, border-color 0.18s ease',
              }}
            >
              <div>
                <span className="text-xs font-semibold" style={{ color: '#7c3aed', display: 'block', marginBottom: '4px', textTransform: 'uppercase', letterSpacing: '0.04em' }}>{_ts('total_enrolled_49f2fd')}</span>
                <div style={{ fontSize: '1.85rem', fontWeight: 800, lineHeight: 1.1, color: '#7c3aed' }}>
                  {stats.totalEnrolled}
                </div>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                  {_ts('across_all_sessions_a66c0e')}
                </div>
              </div>
              <div style={{ width: '44px', height: '44px', borderRadius: '12px', background: 'linear-gradient(135deg, #8b5cf6 0%, #ec4899 100%)', color: '#ffffff', boxShadow: '0 4px 12px rgba(139, 92, 246, 0.28)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <Users size={20} />
              </div>
            </button>
          </div>

          {/* Filter Toolbar */}
          <div
            className="card"
            style={{
              padding: '16px',
              background: 'var(--bg-surface)',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
            }}
          >
            {/* Top Row: Search & Dropdowns */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
              <div style={{ position: 'relative', flex: '1 1 240px', maxWidth: '400px' }}>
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
                  placeholder={_ts('search_live_sessions_by_title_tr_9e069c')}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  style={{ paddingLeft: '38px', height: '40px' }}
                />
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                {/* Dept filter */}
                <select
                  className="input"
                  value={deptFilter}
                  onChange={(e) => setDeptFilter(e.target.value)}
                  style={{ width: 'auto', height: '40px', fontSize: '0.85rem' }}
                >
                  <option value="all">{_ts('all_departments_148940')}</option>
                  {useDepartmentStore.getState().departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>

                {/* Course filter */}
                <select
                  className="input"
                  value={courseFilter}
                  onChange={(e) => setCourseFilter(e.target.value)}
                  style={{ width: 'auto', height: '40px', fontSize: '0.85rem' }}
                >
                  <option value="all">{_ts('all_courses_96eb58')}</option>
                  {useCourseStore.getState().courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title}
                    </option>
                  ))}
                </select>

                {/* Cohort filter */}
                <select
                  className="input"
                  value={cohortFilter}
                  onChange={(e) => setCohortFilter(e.target.value)}
                  style={{ width: 'auto', height: '40px', fontSize: '0.85rem' }}
                >
                  <option value="all">{_ts('all_cohorts_batches_f2ea58')}</option>
                  {cohorts.map((coh) => (
                    <option key={coh.id} value={coh.id}>
                      {coh.name}
                    </option>
                  ))}
                </select>

                {/* View Switcher: List vs Calendar */}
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
                    className={`btn btn-sm ${viewMode === 'list' ? 'btn-primary' : 'btn-ghost'}`}
                    onClick={() => setViewMode('list')}
                    style={{
                      padding: '6px 12px',
                      gap: '6px',
                      color: viewMode === 'list' ? '#ffffff' : 'var(--text-secondary)',
                    }}
                  >
                    <List size={14} /> {_ts('list_4ee29c')}
                  </button>
                  <button
                    className={`btn btn-sm ${viewMode === 'calendar' ? 'btn-primary' : 'btn-ghost'}`}
                    onClick={() => setViewMode('calendar')}
                    style={{
                      padding: '6px 12px',
                      gap: '6px',
                      color: viewMode === 'calendar' ? '#ffffff' : 'var(--text-secondary)',
                    }}
                  >
                    <Calendar size={14} /> {_ts('calendar_8ff922')}
                  </button>
                </div>
              </div>
            </div>

            {/* Bottom Row: Status Filter Badges */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', paddingTop: '4px' }}>
              <span className="text-muted text-xs" style={{ fontWeight: 600 }}>{_ts('filter_by_status_f0d612')}</span>
              {(['all', 'live', 'upcoming', 'ended', 'cancelled'] as const).map((stat) => (
                <button
                  key={stat}
                  onClick={() => setStatusFilter(stat)}
                  className={`btn btn-sm ${statusFilter === stat ? 'btn-primary' : 'btn-secondary'}`}
                  style={{
                    textTransform: 'capitalize',
                    fontSize: '0.78rem',
                    padding: '4px 12px',
                    borderRadius: '20px',
                  }}
                >
                  {stat === 'all' ? _ts('all_sessions_6951ec') : stat === 'live' ? 'Live Now' : stat === 'upcoming' ? 'Upcoming' : stat === 'ended' ? 'Completed' : 'Cancelled'}
                </button>
              ))}
            </div>
          </div>

          {/* Live Sessions Content: Cards or Calendar View */}
          {displayedSessions.length === 0 ? (
            <div className="card" style={{ padding: '48px 24px', textAlign: 'center', background: 'var(--bg-surface)' }}>
              <Video size={48} color="var(--text-muted)" style={{ margin: '0 auto 16px' }} />
              <h3 style={{ margin: '0 0 8px 0', fontSize: '1.2rem', fontWeight: 700 }}>{_ts('no_live_sessions_found_412626')}</h3>
              <p className="text-secondary text-sm" style={{ maxWidth: '460px', margin: '0 auto 20px' }}>
                {_ts('there_are_no_live_or_scheduled_s_7c1a2f')}
              </p>
              {!isStudent && (
                <button
                  className="btn btn-primary"
                  onClick={() => {
                    setSessionToEdit(null);
                    setIsScheduleModalOpen(true);
                  }}
                >
                  <Plus size={16} /> {_ts('schedule_a_session_eef0d7')}
                </button>
              )}
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: '18px' }}>
              {displayedSessions.map((s, idx) => {
                const isLive = s.status === 'live';
                const isScheduled = s.status === 'scheduled';
                const isEnded = s.status === 'ended';
                const isCancelled = s.status === 'cancelled';
                const isSessionCreator = Boolean(user?.id) && s.createdBy === user?.id;
                const isCreatorOrAdmin = isAdmin || isSessionCreator;
                const isInPerson = s.provider === 'In-Person Class';

                return (
                  <div
                    key={s.id}
                    className="card session-card ls-session-card"
                    style={{
                      padding: '18px',
                      background: 'var(--bg-surface)',
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'space-between',
                      gap: '14px',
                      border: isLive ? '1.5px solid #ef4444' : '1px solid var(--border-subtle)',
                      boxShadow: isLive ? '0 0 18px rgba(239, 68, 68, 0.16)' : 'var(--shadow-sm)',
                      position: 'relative',
                      animationDelay: `${Math.min(idx * 35, 240)}ms`,
                    }}
                  >
                    {/* Top Bar: Clean single-line Status + Mode + Cohort */}
                    <div style={{ minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', marginBottom: '12px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                          {isLive && (
                            <span
                              className="badge"
                              style={{
                                background: '#ef4444',
                                color: '#fff',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '5px',
                                fontWeight: 800,
                                fontSize: '0.7rem',
                                padding: '3px 9px',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              <span className="ls-live-dot" style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#fff' }} />
                              {_ts('live_now_ef155c')}
                            </span>
                          )}
                          {isScheduled && (
                            <span className="badge badge-published" style={{ fontSize: '0.7rem', padding: '3px 9px', whiteSpace: 'nowrap' }}>
                              {_ts('upcoming_14ab5b')}
                            </span>
                          )}
                          {isEnded && (
                            <span className="badge badge-secondary" style={{ fontSize: '0.7rem', padding: '3px 9px', whiteSpace: 'nowrap' }}>
                              {_ts('completed_07ca50')}
                            </span>
                          )}
                          {isCancelled && (
                            <span className="badge badge-danger" style={{ fontSize: '0.7rem', padding: '3px 9px', whiteSpace: 'nowrap' }}>
                              {_ts('cancelled_a149e8')}
                            </span>
                          )}

                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              fontSize: '0.7rem',
                              fontWeight: 600,
                              padding: '3px 8px',
                              borderRadius: '999px',
                              background: isInPerson ? 'rgba(16, 185, 129, 0.1)' : 'rgba(59, 130, 246, 0.1)',
                              color: isInPerson ? '#10b981' : '#3b82f6',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {isInPerson ? <MapPin size={11} /> : <Video size={11} />}
                            {isInPerson ? 'In-Person' : 'Jitsi Meet'}
                          </span>
                        </div>

                        <span
                          title={s.audienceScope === 'faculty' ? _ts('faculty_internal_f016ae') : s.cohortName || 'All Enrolled'}
                          style={{
                            fontSize: '0.72rem',
                            color: 'var(--text-muted)',
                            fontWeight: 600,
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            maxWidth: '120px',
                            textAlign: 'right',
                          }}
                        >
                          {s.audienceScope === 'faculty' ? _ts('faculty_837b36') : s.cohortName || 'All Enrolled'}
                        </span>
                      </div>

                      {/* Session Title */}
                      <h3
                        title={s.title}
                        style={{
                          margin: '0 0 6px 0',
                          fontSize: '1.05rem',
                          fontWeight: 800,
                          lineHeight: 1.35,
                          color: 'var(--text-main)',
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                      >
                        {s.title}
                      </h3>

                      {/* Course Title */}
                      {s.courseTitle && (
                        <div
                          title={s.courseTitle}
                          style={{
                            fontSize: '0.78rem',
                            color: 'var(--primary)',
                            fontWeight: 600,
                            marginBottom: '6px',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '6px',
                            minWidth: 0,
                          }}
                        >
                          <BookOpen size={13} style={{ flexShrink: 0 }} />
                          <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {s.courseTitle}
                          </span>
                        </div>
                      )}

                      {/* Concise single-line room/summary */}
                      {(s.room || s.description) && (
                        <p
                          title={s.description || s.room}
                          className="text-secondary text-xs"
                          style={{
                            margin: '0 0 12px 0',
                            lineHeight: 1.4,
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                          }}
                        >
                          {s.room ? `${s.room}${s.description ? ` · ${s.description}` : ''}` : s.description}
                        </p>
                      )}

                      {/* Aligned 2x2 Metadata Grid */}
                      <div
                        style={{
                          background: 'var(--bg-card)',
                          border: '1px solid var(--border-subtle)',
                          padding: '10px 12px',
                          borderRadius: 'var(--radius-md)',
                          display: 'grid',
                          gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                          gap: '8px 12px',
                          fontSize: '0.76rem',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--text-secondary)', minWidth: 0 }}>
                          <Calendar size={13} color="var(--primary)" style={{ flexShrink: 0 }} />
                          <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {s.date || 'Weekly'}
                          </span>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--text-secondary)', minWidth: 0 }}>
                          <Clock size={13} color="var(--primary)" style={{ flexShrink: 0 }} />
                          <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {s.startTime} – {s.endTime}
                          </span>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--text-secondary)', minWidth: 0 }}>
                          <UserCheck size={13} color="var(--accent-green)" style={{ flexShrink: 0 }} />
                          <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {s.instructorName || 'Lead Trainer'}
                          </span>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--text-secondary)', minWidth: 0 }}>
                          <Users size={13} color="var(--accent-purple)" style={{ flexShrink: 0 }} />
                          <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {s.enrolledCount || 0} {_ts('enrolled_ff7af2')}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Actions Toolbar */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', paddingTop: '10px', borderTop: '1px solid var(--border-subtle)' }}>
                      {/* Primary Action Button */}
                      {isLive && (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                          {isCreatorOrAdmin && !isValidGoogleMeetUrl(s.meetingUrl || s.joinLink) && (
                            <button
                              type="button"
                              onClick={() => {
                                setAttachMeetSession(s);
                                setAttachMeetUrlInput('');
                                setAttachMeetError(null);
                              }}
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                gap: '8px',
                                padding: '6px 10px',
                                borderRadius: '6px',
                                background: 'rgba(245, 158, 11, 0.14)',
                                border: '1px solid rgba(245, 158, 11, 0.45)',
                                color: '#fbbf24',
                                fontSize: '0.73rem',
                                fontWeight: 700,
                                cursor: 'pointer',
                                textAlign: 'left',
                              }}
                            >
                              <span>{_ts('meet_link_not_synced_students_ca_56a792')}</span>
                              <span style={{ textDecoration: 'underline', whiteSpace: 'nowrap' }}>{_ts('paste_link_240f50')}</span>
                            </button>
                          )}
                          <div style={{ display: 'flex', gap: '8px' }}>
                            <GoogleMeetJoinButton
                              sessionId={s.id}
                              meetingUrl={s.meetingUrl || s.joinLink}
                              isHost={isSessionCreator}
                              label={isSessionCreator ? _ts('join_as_host_a5905b') : _ts('join_now_329183')}
                              size="md"
                              onLinkMissing={
                                isSessionCreator
                                  ? () => {
                                      setAttachMeetSession(s);
                                      setAttachMeetUrlInput(s.meetingUrl || '');
                                      setAttachMeetError(null);
                                    }
                                  : undefined
                              }
                              onJoined={() => fetchSessions()}
                              style={{ flex: 1, justifyContent: 'center' }}
                            />
                            {isCreatorOrAdmin && (
                              <button
                                className="btn btn-secondary"
                                onClick={() => setConcludeModalSession(s)}
                                title={_ts('conclude_live_broadcast_and_save_c59aad')}
                                style={{ padding: '8px 12px', color: 'var(--danger)', fontSize: '0.8rem', whiteSpace: 'nowrap' }}
                              >
                                {_ts('end_stream_59e0f2')}
                              </button>
                            )}
                          </div>

                          {/* Companion Screen & Video Recorder for Google Meet */}
                          {isCreatorOrAdmin && (() => {
                            const isThisRecording = recorderState.isRecording && recorderState.activeSessionId === s.id;
                            const isThisUploading = recorderState.isUploading && recorderState.activeSessionId === s.id;
                            const hasSavedVideo = Boolean(
                              s.recordingUrl &&
                              (/\.(mp4|webm|mov|mkv)(\?|$)/i.test(s.recordingUrl) || s.recordingUrl.includes('live-recordings'))
                            );
                            return (
                              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                                <div
                                  style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    gap: '8px',
                                    padding: '6px 10px',
                                    borderRadius: '8px',
                                    background: isThisRecording
                                      ? 'rgba(239, 68, 68, 0.14)'
                                      : isThisUploading
                                        ? 'rgba(99, 102, 241, 0.12)'
                                        : 'rgba(255, 255, 255, 0.03)',
                                    border: `1px solid ${
                                      isThisRecording
                                        ? 'rgba(239, 68, 68, 0.5)'
                                        : isThisUploading
                                          ? 'rgba(99, 102, 241, 0.4)'
                                          : 'var(--border-subtle)'
                                    }`,
                                  }}
                                >
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.75rem', fontWeight: 700 }}>
                                    <span
                                      style={{
                                        width: '8px',
                                        height: '8px',
                                        borderRadius: '50%',
                                        background: isThisRecording ? '#ef4444' : isThisUploading ? '#6366f1' : hasSavedVideo ? '#22c55e' : '#64748b',
                                        boxShadow: isThisRecording ? '0 0 8px #ef4444' : 'none',
                                        animation: isThisRecording && !recorderState.isPaused ? 'pulse 1.2s infinite' : 'none',
                                      }}
                                    />
                                    <span style={{ color: isThisRecording ? '#f87171' : isThisUploading ? '#a5b4fc' : hasSavedVideo ? '#4ade80' : 'var(--text-muted)' }}>
                                      {isThisRecording
                                        ? `${recorderState.isPaused ? 'Paused' : 'Recording'} (${Math.floor(recorderState.duration / 60).toString().padStart(2, '0')}:${(recorderState.duration % 60).toString().padStart(2, '0')})`
                                        : isThisUploading
                                          ? 'Uploading Video...'
                                          : hasSavedVideo
                                            ? 'Video Recorded'
                                            : 'Not Recording'}
                                    </span>
                                  </div>

                                  {isThisRecording ? (
                                    <button
                                      type="button"
                                      className="btn btn-sm"
                                      onClick={handleStopAndSaveRecorder}
                                      style={{
                                        background: '#ef4444',
                                        borderColor: '#ef4444',
                                        color: '#ffffff',
                                        fontWeight: 700,
                                        gap: '5px',
                                        fontSize: '0.75rem',
                                        padding: '4px 10px',
                                      }}
                                    >
                                      <Square size={12} fill="#ffffff" />
                                      <span>{_ts('stop_recording_182150')}</span>
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      className="btn btn-secondary btn-sm"
                                      disabled={isThisUploading}
                                      onClick={() => handleStartMeetingRecording(s)}
                                      style={{
                                        gap: '5px',
                                        color: '#ef4444',
                                        borderColor: 'rgba(239, 68, 68, 0.45)',
                                        fontWeight: 700,
                                        fontSize: '0.75rem',
                                        padding: '4px 10px',
                                      }}
                                      title={_ts('start_recording_google_meet_tab__41dc05')}
                                    >
                                      <Radio size={13} color="#ef4444" />
                                      <span>{_ts('start_recording_616441')}</span>
                                    </button>
                                  )}
                                </div>

                                {recordingError && (
                                  <div
                                    style={{
                                      display: 'flex',
                                      alignItems: 'center',
                                      justifyContent: 'space-between',
                                      gap: '8px',
                                      padding: '6px 10px',
                                      borderRadius: '6px',
                                      background: 'rgba(239, 68, 68, 0.12)',
                                      border: '1px solid rgba(239, 68, 68, 0.35)',
                                      color: '#fca5a5',
                                      fontSize: '0.72rem',
                                    }}
                                  >
                                    <span>{recordingError}</span>
                                    <button
                                      type="button"
                                      onClick={() => setRecordingError(null)}
                                      style={{ color: '#fca5a5', background: 'transparent', border: 'none', cursor: 'pointer', padding: 0 }}
                                    >
                                      <X size={13} />
                                    </button>
                                  </div>
                                )}
                              </div>
                            );
                          })()}
                        </div>
                      )}

                      {isScheduled && (
                        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                          {isSessionCreator ? (
                            <GoogleMeetJoinButton
                              sessionId={s.id}
                              meetingUrl={s.meetingUrl || s.joinLink}
                              isHost
                              label={_ts('join_as_host_a5905b')}
                              size="md"
                              onJoined={() => { void startBroadcast(s.id); }}
                              style={{ flex: 1, justifyContent: 'center' }}
                            />
                          ) : isJoinWindowOpen(s) ? (
                            <GoogleMeetJoinButton
                              sessionId={s.id}
                              meetingUrl={s.meetingUrl || s.joinLink}
                              label={_ts('join_now_329183')}
                              size="md"
                              style={{ flex: 1, justifyContent: 'center' }}
                            />
                          ) : (
                            <button
                              type="button"
                              disabled
                              className="btn btn-secondary"
                              style={{ flex: 1, justifyContent: 'center', opacity: 0.75, cursor: 'not-allowed', fontSize: '0.82rem' }}
                              title={_ts('meeting_room_opens_15_minutes_be_3001f8')}
                            >
                              {_ts('scheduled_bull_opens_83bc17')} {s.startTime}
                            </button>
                          )}
                          {isCreatorOrAdmin && (
                            <>
                              <button
                                className="btn btn-secondary"
                                onClick={() => {
                                  setAttachMeetSession(s);
                                  setAttachMeetUrlInput(s.meetingUrl || '');
                                  setAttachMeetError(null);
                                }}
                                title={_ts('google_meet_settings_room_link_053dc0')}
                                style={{ padding: '8px 10px' }}
                              >
                                <Settings size={15} />
                              </button>
                              <button
                                className="btn btn-secondary"
                                onClick={() => setConcludeModalSession(s)}
                                title={_ts('conclude_class_and_archive_recor_cc4299')}
                                style={{ padding: '8px 12px', fontSize: '0.78rem', whiteSpace: 'nowrap' }}
                              >
                                {_ts('conclude_class_eee528')}
                              </button>
                            </>
                          )}
                          {s.meetingUrl && (
                            <button
                              className="btn btn-secondary"
                              onClick={() => handleShareLink(s)}
                              title={_ts('share_meeting_link_fa75ee')}
                              style={{ padding: '8px 12px' }}
                            >
                              <Share2 size={15} />
                            </button>
                          )}
                          <button
                            className="btn btn-secondary"
                            onClick={() => handleCopyLink(s)}
                            title={_ts('copy_meeting_link_cf8c55')}
                            style={{ padding: '8px 12px' }}
                          >
                            {copiedSessionId === s.id ? <Check size={15} color="var(--success)" /> : <Copy size={15} />}
                          </button>
                        </div>
                      )}

                      {isEnded && s.recordingUrl && !s.recordingUrl.includes('/recording-stream') ? (
                        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                          <button
                            className="btn btn-primary"
                            onClick={() => setRecordingModalSession(s)}
                            style={{ flex: 1, justifyContent: 'center', gap: '6px', fontWeight: 700 }}
                          >
                            <Play size={15} /> {_ts('watch_recording_c7ffd5')}
                          </button>
                        </div>
                      ) : isEnded ? (
                        <div
                          style={{
                            padding: '7px 10px',
                            borderRadius: '8px',
                            background: 'rgba(100, 116, 139, 0.1)',
                            border: '1px solid var(--border-subtle)',
                            color: 'var(--text-muted)',
                            fontSize: '0.76rem',
                            fontWeight: 600,
                            textAlign: 'center',
                          }}
                        >
                          {_ts('no_recording_available_c9de91')}
                        </div>
                      ) : null}

                      {/* Secondary Action Toolbar */}
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                        <button
                          className="btn btn-ghost btn-sm"
                          onClick={() => setRosterModalSession(s)}
                          style={{ fontSize: '0.75rem', padding: '4px 8px', gap: '4px' }}
                        >
                          <Users size={13} /> {_ts('view_roster_4b5d4a')}
                        </button>

                        {isCreatorOrAdmin && !isEnded && !isCancelled && (
                          <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                            <button
                              className="btn btn-ghost btn-sm"
                              onClick={() => {
                                setSessionToEdit(s);
                                setIsScheduleModalOpen(true);
                              }}
                              title={_ts('edit_live_session_details_c57e9e')}
                              style={{ padding: '4px 8px' }}
                            >
                              <Edit2 size={13} />
                            </button>

                            <button
                              className="btn btn-ghost btn-sm"
                              onClick={() => setCancelModalSession(s)}
                              title={_ts('cancel_session_and_notify_schola_d1e751')}
                              style={{ padding: '4px 8px', color: 'var(--danger)' }}
                            >
                              <AlertTriangle size={13} />
                            </button>
                          </div>
                        )}

                        {isCreatorOrAdmin && (isEnded || isCancelled) && (
                          <button
                            className="btn btn-ghost btn-sm"
                            onClick={() => {
                              setDeleteSessionModal({ id: s.id, title: s.title });
                            }}
                            style={{ padding: '4px 8px', color: 'var(--danger)', gap: '4px' }}
                          >
                            <Trash2 size={13} /> {_ts('delete_record_e5e0f9')}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* MODAL 1: SCHEDULE / EDIT LIVE SESSION */}
      <ScheduleLiveSessionModal
        isOpen={isScheduleModalOpen}
        onClose={() => setIsScheduleModalOpen(false)}
        sessionToEdit={sessionToEdit}
        onSuccess={showNotice}
      />

      {/* MODAL 1.5: TIMETABLE PERIOD-WISE CLASS SCHEDULE MODAL */}
      <CreateTimetablePeriodModal
        isOpen={isTimetablePeriodModalOpen}
        sessionToEdit={editingTimetableSession}
        onClose={() => {
          setIsTimetablePeriodModalOpen(false);
          setEditingTimetableSession(null);
        }}
        onSuccess={showNotice}
      />

      {/* MODAL 2: INTERACTIVE LIVE CLASSROOM STREAM DEMO */}
      <LiveClassroomDemoModal
        session={activeLiveRoomSession}
        isOpen={Boolean(activeLiveRoomSession)}
        onClose={() => setActiveLiveRoomSession(null)}
        onSessionEnded={() => showNotice('Live broadcast concluded and video recorded.')}
      />

      {/* MODAL 3: RECORDED SESSION PLAYER */}
      {recordingModalSession && (
        <LiveRecordingPlayerModal
          session={recordingModalSession}
          isOpen={Boolean(recordingModalSession)}
          onClose={() => setRecordingModalSession(null)}
        />
      )}

      {/* MODAL: GOOGLE MEET RECORDING PRE-FLIGHT GUIDANCE */}
      {recordingGuideSession && (
        <div
          className="modal-overlay"
          onClick={() => setRecordingGuideSession(null)}
          style={{
            zIndex: 75,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            position: 'fixed',
            inset: 0,
            background: 'rgba(0, 0, 0, 0.75)',
            backdropFilter: 'blur(6px)',
          }}
        >
          <div
            className="modal-content"
            onClick={(e) => e.stopPropagation()}
            style={{
              maxWidth: '520px',
              width: '90%',
              borderRadius: '16px',
              padding: '24px',
              background: 'var(--bg-surface)',
              border: '1px solid var(--border-subtle)',
              boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.8)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div
                  style={{
                    width: '36px',
                    height: '36px',
                    borderRadius: '10px',
                    background: 'rgba(239, 68, 68, 0.15)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Radio size={20} color="#ef4444" />
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800, color: 'var(--text-main)' }}>
                    {_ts('start_live_class_recording_32f73d')}
                  </h3>
                  <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                    {_ts('up_to_720p_hd_mixed_microphone_t_d2a02e')}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setRecordingGuideSession(null)}
                className="btn btn-ghost btn-sm"
                style={{ padding: 4, borderRadius: '50%' }}
              >
                <X size={18} />
              </button>
            </div>

            {!window.isSecureContext && (
              <div
                style={{
                  background: 'rgba(239, 68, 68, 0.12)',
                  border: '1px solid rgba(239, 68, 68, 0.4)',
                  borderRadius: '10px',
                  padding: '10px 14px',
                  marginBottom: '14px',
                  fontSize: '0.8rem',
                  color: '#fca5a5',
                  lineHeight: 1.45,
                }}
              >
                <strong>{_ts('https_required_109407')}</strong> {_ts('you_are_currently_on_344970')} <code>{window.location.origin}</code>{_ts('browsers_block_screen_recording__a013e1')} <strong>{_ts('https_0e8433')}</strong> {_ts('or_e81c4e')} <strong>http://localhost</strong> {_ts('to_record_fc549f')}
              </div>
            )}

            <div
              style={{
                background: 'rgba(59, 130, 246, 0.08)',
                border: '1px solid rgba(59, 130, 246, 0.25)',
                borderRadius: '12px',
                padding: '14px 16px',
                marginBottom: '18px',
                fontSize: '0.85rem',
                lineHeight: 1.5,
              }}
            >
              <div style={{ fontWeight: 700, color: '#60a5fa', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <CheckCircle2 size={16} /> {_ts('important_checklist_before_start_0f4998')}
              </div>
              <ol style={{ margin: 0, paddingLeft: '20px', color: 'var(--text-main)', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <li>
                  {_ts('make_sure_you_have_clicked_f02aa1')} <strong>{_ts('join_now_d7a716')}</strong> {_ts('in_google_meet_and_are_inside_th_676cd4')}
                </li>
                <li>
                  {_ts('in_chrome_s_next_popup_select_th_83ad94')} <strong>{_ts('chrome_tab_2a89aa')}</strong> {_ts('containing_google_meet_c54da9')}
                </li>
                <li>
                  {_ts('ensure_d7ed16')} <strong>{_ts('also_share_tab_audio_1df2ed')}</strong> {_ts('is_checked_so_student_and_traine_18de88')}
                </li>
              </ol>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button
                type="button"
                onClick={() => setRecordingGuideSession(null)}
                className="btn btn-secondary btn-sm"
                style={{ padding: '8px 16px', fontSize: '0.82rem' }}
              >
                {_ts('cancel_ea4788')}
              </button>
              <button
                type="button"
                onClick={() => confirmStartRecording(recordingGuideSession)}
                className="btn btn-primary btn-sm"
                style={{
                  background: 'linear-gradient(135deg, #ef4444 0%, #dc2626 100%)',
                  borderColor: '#ef4444',
                  padding: '8px 18px',
                  fontSize: '0.82rem',
                  fontWeight: 700,
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                }}
              >
                <Radio size={14} /> {_ts('i_m_in_the_meeting_start_recordi_502eaf')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 4: SESSION TARGET AUDIENCE & ROSTER */}
      <SessionRosterModal
        session={rosterModalSession}
        isOpen={Boolean(rosterModalSession)}
        onClose={() => setRosterModalSession(null)}
      />

      {/* MODAL 5: CANCEL SESSION CONFIRMATION */}
      {cancelModalSession && (
        <div
          className="modal-overlay"
          onClick={() => setCancelModalSession(null)}
          style={{
            zIndex: 65,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px',
            background: 'rgba(0, 0, 0, 0.65)',
            backdropFilter: 'blur(4px)',
          }}
        >
          <div
            className="card"
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: '480px',
              padding: '24px',
              borderRadius: '14px',
              boxShadow: 'var(--shadow-xl)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '12px', color: 'var(--danger)' }}>
              <AlertTriangle size={24} />
              <h3 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 700 }}>
                {_ts('cancel_live_session_d47795')}
              </h3>
            </div>

            <p className="text-secondary text-sm" style={{ margin: '0 0 16px 0', lineHeight: 1.5 }}>
              {_ts('are_you_sure_you_want_to_cancel_2258c8')} <strong>"{cancelModalSession.title}"</strong> {_ts('scheduled_for_24fbb7')}{' '}
              {cancelModalSession.date} {_ts('at_7d0db3')} {cancelModalSession.startTime}?
            </p>

            <div style={{ marginBottom: '20px' }}>
              <label className="label" style={{ fontWeight: 600 }}>
                {_ts('reason_for_cancellation_included_b2190c')}
              </label>
              <textarea
                className="input"
                rows={2}
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button className="btn btn-secondary" onClick={() => setCancelModalSession(null)}>
                {_ts('keep_session_3107f0')}
              </button>
              <button className="btn btn-danger" onClick={handleConfirmCancel}>
                {_ts('confirm_cancellation_0b74c0')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 6: TIMETABLE CLASS DETAILS */}
      {selectedDetailSession && (
        <div
          className="modal-overlay"
          onClick={() => setSelectedDetailSession(null)}
          style={{
            zIndex: 65,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px',
            background: 'rgba(0, 0, 0, 0.65)',
            backdropFilter: 'blur(4px)',
          }}
        >
          <div
            className="card"
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: '520px',
              padding: '24px',
              borderRadius: '14px',
              boxShadow: 'var(--shadow-xl)',
              background: 'var(--bg-surface)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            {/* Header */}
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '12px', marginBottom: '16px' }}>
              <div>
                <span
                  style={{
                    display: 'inline-block',
                    width: '32px',
                    height: '4px',
                    borderRadius: '2px',
                    background: '#6366f1',
                    marginBottom: '8px',
                  }}
                />
                <h3 style={{ margin: '0 0 4px 0', fontSize: '1.25rem', fontWeight: 800 }}>
                  {selectedDetailSession.title}
                </h3>
                <p className="text-secondary text-xs" style={{ margin: 0 }}>
                  {selectedDetailSession.courseTitle ||
                    useCourseStore.getState().courses.find((c) => c.id === selectedDetailSession.courseId)?.title ||
                    'General Curriculum'}
                </p>
              </div>
              <button
                className="btn btn-icon btn-sm"
                onClick={() => setSelectedDetailSession(null)}
                style={{ color: 'var(--text-muted)' }}
              >
                <X size={18} />
              </button>
            </div>

            {/* Details Grid */}
            <div
              style={{
                background: 'var(--bg-card)',
                padding: '16px',
                borderRadius: '8px',
                display: 'grid',
                gridTemplateColumns: 'repeat(2, 1fr)',
                gap: '12px',
                marginBottom: '16px',
                fontSize: '0.82rem',
              }}
            >
              <div>
                <span style={{ color: 'var(--text-muted)', display: 'block', fontSize: '0.72rem', marginBottom: '2px' }}>
                  {_ts('date_day_72ea79')}
                </span>
                <span style={{ fontWeight: 700, color: 'var(--text-main)' }}>
                  {selectedDetailSession.dayOfWeek || 'Scheduled Day'}, {selectedDetailSession.date || 'Weekly'}
                </span>
              </div>

              <div>
                <span style={{ color: 'var(--text-muted)', display: 'block', fontSize: '0.72rem', marginBottom: '2px' }}>
                  {_ts('time_slot_c74537')}
                </span>
                <span style={{ fontWeight: 700, color: 'var(--primary)' }}>
                  {selectedDetailSession.startTime && selectedDetailSession.endTime
                    ? `${selectedDetailSession.startTime} - ${selectedDetailSession.endTime}`
                    : selectedDetailSession.startTime || 'TBA'}
                </span>
              </div>

              <div>
                <span style={{ color: 'var(--text-muted)', display: 'block', fontSize: '0.72rem', marginBottom: '2px' }}>
                  {_ts('assigned_instructor_c38854')}
                </span>
                <span style={{ fontWeight: 700, color: 'var(--text-main)' }}>
                  {selectedDetailSession.instructorName || 'Faculty Trainer'}
                </span>
              </div>

              <div>
                <span style={{ color: 'var(--text-muted)', display: 'block', fontSize: '0.72rem', marginBottom: '2px' }}>
                  {_ts('cohort_class_da3690')}
                </span>
                <span style={{ fontWeight: 700, color: 'var(--text-main)' }}>
                  {selectedDetailSession.cohortName || 'Spring 2026 Engineering'}
                </span>
              </div>

              <div>
                <span style={{ color: 'var(--text-muted)', display: 'block', fontSize: '0.72rem', marginBottom: '2px' }}>
                  {_ts('meeting_provider_c94216')}
                </span>
                <MeetingProviderBadge provider={selectedDetailSession.provider || 'Jitsi Meet'} hasLink={Boolean(selectedDetailSession.meetingUrl || selectedDetailSession.joinLink)} />
              </div>

              <div style={{ gridColumn: '1 / -1' }}>
                <span style={{ color: 'var(--text-muted)', display: 'block', fontSize: '0.72rem', marginBottom: '4px' }}>
                  Jitsi Meet Link
                </span>
                {selectedDetailSession.meetingUrl || selectedDetailSession.joinLink ? (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <a
                      href={selectedDetailSession.meetingUrl || selectedDetailSession.joinLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => {
                        apiClient.post(`/live-sessions/${selectedDetailSession.id}/join`).catch(() => {});
                      }}
                      style={{
                        color: '#38bdf8',
                        fontSize: '0.8rem',
                        fontFamily: 'monospace',
                        textDecoration: 'underline',
                        wordBreak: 'break-all'
                      }}
                    >
                      {selectedDetailSession.meetingUrl || selectedDetailSession.joinLink}
                    </a>
                    <button
                      className="btn btn-secondary btn-sm"
                      style={{ padding: '3px 8px', fontSize: '0.72rem' }}
                      onClick={() => handleCopyLink(selectedDetailSession)}
                    >
                      <Copy size={12} /> {_ts('copy_5fb635')}
                    </button>
                  </div>
                ) : (
                  <span style={{ fontSize: '0.78rem', color: '#f59e0b', fontStyle: 'italic' }}>
                    {_ts('this_session_does_not_have_a_goo_95d0c8')}
                  </span>
                )}
              </div>

              <div>
                <span style={{ color: 'var(--text-muted)', display: 'block', fontSize: '0.72rem', marginBottom: '2px' }}>
                  {_ts('status_ec53a8')}
                </span>
                <span>
                  {selectedDetailSession.status === 'live' ? (
                    <span className="badge badge-active" style={{ background: '#ef4444', color: '#fff', fontSize: '0.68rem' }}>
                      {_ts('live_now_e6f783')}
                    </span>
                  ) : selectedDetailSession.status === 'ended' ? (
                    <span className="badge badge-secondary" style={{ fontSize: '0.68rem' }}>{_ts('completed_07ca50')}</span>
                  ) : (
                    <span className="badge badge-published" style={{ fontSize: '0.68rem' }}>{_ts('scheduled_2b7dab')}</span>
                  )}
                </span>
              </div>
            </div>

            {selectedDetailSession.description && (
              <div style={{ marginBottom: '16px' }}>
                <span style={{ color: 'var(--text-muted)', display: 'block', fontSize: '0.72rem', marginBottom: '4px' }}>
                  {_ts('objectives_curriculum_agenda_93b075')}
                </span>
                <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--text-secondary)', lineHeight: 1.4 }}>
                  {selectedDetailSession.description}
                </p>
              </div>
            )}

            {/* Actions */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap', paddingTop: '12px', borderTop: '1px solid var(--border-subtle)' }}>
              <div>
                {selectedDetailSession.recordingUrl && (
                  <button
                    className="btn btn-secondary btn-sm"
                    onClick={() => {
                      const toPlay = selectedDetailSession;
                      setSelectedDetailSession(null);
                      setRecordingModalSession(toPlay);
                    }}
                    style={{ gap: '6px' }}
                  >
                    <Play size={13} /> {_ts('watch_replay_899e83')}
                  </button>
                )}
              </div>

              <div style={{ display: 'flex', gap: '8px' }}>
                {!isStudent && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => {
                      const toEdit = selectedDetailSession;
                      setSelectedDetailSession(null);
                      setEditingTimetableSession(toEdit);
                      setIsTimetablePeriodModalOpen(true);
                    }}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                  >
                    <Edit2 size={13} /> {_ts('reschedule_edit_30f5ef')}
                  </button>
                )}
                {(selectedDetailSession.status === 'live' || selectedDetailSession.status === 'scheduled') && (
                  <GoogleMeetJoinButton
                    sessionId={selectedDetailSession.id}
                    meetingUrl={selectedDetailSession.meetingUrl || selectedDetailSession.joinLink}
                    isHost={Boolean(user?.id) && selectedDetailSession.createdBy === user?.id}
                    label={user?.id && selectedDetailSession.createdBy === user.id ? _ts('join_as_host_a5905b') : _ts('join_now_329183')}
                    size="sm"
                  />
                )}
                <button
                  className="btn btn-secondary btn-sm"
                  onClick={() => setSelectedDetailSession(null)}
                >
                  {_ts('close_d3d2e6')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Configure / Attach Google Meet Modal */}
      {attachMeetSession && (
        <div className="modal-backdrop" style={{ zIndex: 1100, animation: 'fadeIn 0.2s ease-out' }}>
          <style>{`
            @keyframes meetModalPop {
              from { opacity: 0; transform: translateY(14px) scale(0.96); }
              to { opacity: 1; transform: translateY(0) scale(1); }
            }
            @keyframes meetNoticeSlide {
              from { opacity: 0; transform: translateY(-6px); }
              to { opacity: 1; transform: translateY(0); }
            }
            .meet-config-modal {
              animation: meetModalPop 0.26s cubic-bezier(0.22, 1, 0.36, 1) both;
            }
            .meet-launch-notice {
              animation: meetNoticeSlide 0.25s ease-out both;
            }
          `}</style>
          <div className="modal-content meet-config-modal" style={{ maxWidth: '540px', width: '92%', overflow: 'hidden' }}>
            <div className="modal-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '16px 24px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <GoogleMeetIcon size={20} />
                <h3 style={{ margin: 0, fontSize: '1.08rem', fontWeight: 700 }}>
                  {_ts('configure_google_meet_room_677985')}
                </h3>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => {
                  setAttachMeetSession(null);
                  setMeetLaunchedNotice(false);
                }}
                style={{ padding: '4px' }}
              >
                <X size={18} />
              </button>
            </div>

            <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '16px', padding: '20px 24px' }}>
              <div>
                <h4 style={{ margin: '0 0 4px', fontSize: '1rem', fontWeight: 700, color: 'var(--text-main)' }}>
                  {attachMeetSession.title}
                </h4>
                <p className="text-secondary text-xs" style={{ margin: 0 }}>
                  {attachMeetSession.date} {_ts('bull_8d0ebc')} {attachMeetSession.startTime} - {attachMeetSession.endTime} ({attachMeetSession.timezone || 'Asia/Kolkata'})
                </p>
              </div>

              {attachMeetError && (
                <div style={{
                  padding: '10px 14px',
                  borderRadius: '8px',
                  background: 'rgba(239, 68, 68, 0.1)',
                  border: '1px solid rgba(239, 68, 68, 0.3)',
                  color: 'var(--danger)',
                  fontSize: '0.8rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                }}>
                  <AlertCircle size={16} style={{ flexShrink: 0 }} />
                  <span>{attachMeetError}</span>
                </div>
              )}

              {/* Primary Action: Launch Genuine Google Meet in New Tab */}
              <div style={{
                padding: '14px 16px',
                borderRadius: '12px',
                background: 'linear-gradient(135deg, rgba(0, 172, 71, 0.1) 0%, rgba(0, 131, 45, 0.05) 100%)',
                border: '1.5px solid rgba(0, 172, 71, 0.35)',
                display: 'flex',
                flexDirection: 'column',
                gap: '10px',
              }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
                  <div>
                    <div style={{ fontWeight: 800, fontSize: '0.9rem', color: '#15803d', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <GoogleMeetIcon size={18} />
                      <span>{_ts('google_meet_virtual_classroom_08450d')}</span>
                    </div>
                    <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', marginTop: '3px', lineHeight: 1.45 }}>
                      {_ts('launch_a_new_google_meet_room_co_28def4')}
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    {defaultMeetUrl && (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => {
                          setAttachMeetUrlInput(defaultMeetUrl);
                          setAttachMeetError(null);
                          showNotice(`Loaded default room: ${defaultMeetUrl}`);
                        }}
                        style={{ gap: '6px', fontWeight: 700 }}
                      >
                        <Sparkles size={14} color="var(--primary)" />
                        <span>{_ts('use_default_room_54fe00')}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => {
                        window.open('https://meet.google.com/new', '_blank', 'noopener,noreferrer');
                        setMeetLaunchedNotice(true);
                        setAttachMeetError(null);
                      }}
                      style={{
                        background: 'linear-gradient(135deg, #00ac47 0%, #00832d 100%)',
                        borderColor: '#00ac47',
                        color: '#ffffff',
                        fontWeight: 700,
                        gap: '6px',
                        transition: 'transform 0.15s ease',
                      }}
                    >
                      <GoogleMeetIcon size={14} /> {_ts('launch_google_meet_f4612b')}
                    </button>
                  </div>
                </div>

                {meetLaunchedNotice && (
                  <div className="meet-launch-notice" style={{
                    padding: '9px 12px',
                    borderRadius: '8px',
                    background: 'rgba(22, 163, 74, 0.14)',
                    border: '1px solid rgba(22, 163, 74, 0.35)',
                    fontSize: '0.78rem',
                    fontWeight: 600,
                    color: '#15803d',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    lineHeight: 1.4,
                  }}>
                    <CheckCircle2 size={15} color="#16a34a" style={{ flexShrink: 0 }} />
                    <span>{_ts('google_meet_opened_in_your_new_t_6f4cb2')}</span>
                  </div>
                )}
              </div>

              {/* Paste & Confirm Real Meeting URL */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <label style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--text-main)' }}>
                  {_ts('google_meet_room_url_405d34')}
                </label>
                <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                  <input
                    type="url"
                    className="form-input"
                    placeholder="https://meet.google.com/abc-defg-hij"
                    value={attachMeetUrlInput}
                    onChange={(e) => {
                      setAttachMeetUrlInput(e.target.value);
                      setAttachMeetError(null);
                    }}
                    style={{ flex: 1, minWidth: 0, fontFamily: 'monospace', fontSize: '0.85rem', padding: '9px 12px' }}
                  />
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={async () => {
                      try {
                        const clipText = await navigator.clipboard.readText();
                        if (clipText) {
                          setAttachMeetUrlInput(clipText.trim());
                          setAttachMeetError(null);
                        }
                      } catch (e) {
                        // ignore
                      }
                    }}
                    title={_ts('paste_from_clipboard_d814e7')}
                    style={{ padding: '9px 14px', fontSize: '0.8rem', gap: '5px', whiteSpace: 'nowrap' }}
                  >
                    <Copy size={14} /> {_ts('paste_36bb65')}
                  </button>
                </div>

                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '0.82rem', marginTop: '4px', color: 'var(--text-main)' }}>
                  <input
                    type="checkbox"
                    checked={saveAsDefaultRoom}
                    onChange={(e) => setSaveAsDefaultRoom(e.target.checked)}
                  />
                  <span>{_ts('save_as_permanent_default_google_613887')}</span>
                </label>

                <span className="text-muted text-xs" style={{ lineHeight: 1.45 }}>
                  {_ts('this_room_link_is_saved_in_postg_46f75f')}
                </span>
              </div>
            </div>

            <div className="modal-footer" style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', padding: '14px 24px', borderTop: '1px solid var(--border-subtle)' }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  setAttachMeetSession(null);
                  setMeetLaunchedNotice(false);
                }}
              >
                {_ts('cancel_ea4788')}
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={!attachMeetUrlInput.trim()}
                onClick={async () => {
                  setAttachMeetError(null);
                  const res = await attachGoogleMeet(attachMeetSession.id, attachMeetUrlInput, saveAsDefaultRoom);
                  if (res.success) {
                    showNotice(`Jitsi Meet link saved & synced for students: ${res.meetingUrl}`);
                    setAttachMeetSession(null);
                    setMeetLaunchedNotice(false);
                  } else {
                    setAttachMeetError(res.message || 'Failed to save meeting link.');
                  }
                }}
                style={{ whiteSpace: 'nowrap', fontWeight: 700 }}
              >
                {_ts('save_sync_link_d5e635')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Set Default Google Meet Room Modal */}
      {isDefaultMeetModalOpen && (
        <div className="modal-backdrop" style={{ zIndex: 1200 }}>
          <div className="modal-content" style={{ maxWidth: '500px', width: '92%' }}>
            <div className="modal-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <GoogleMeetIcon size={20} />
                <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700 }}>
                  {_ts('legacy_default_google_meet_link_a128ba')}
                </h3>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setIsDefaultMeetModalOpen(false)}
                style={{ padding: '4px' }}
              >
                <X size={18} />
              </button>
            </div>

            <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '16px', padding: '20px 0' }}>
              <p className="text-secondary text-xs" style={{ margin: 0, lineHeight: 1.5 }}>
                {_ts('this_legacy_default_is_retained__ffe77f')}
              </p>

              {defaultMeetError && (
                <div style={{
                  padding: '10px 14px',
                  borderRadius: '8px',
                  background: 'rgba(239, 68, 68, 0.1)',
                  border: '1px solid rgba(239, 68, 68, 0.3)',
                  color: 'var(--danger)',
                  fontSize: '0.8rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                }}>
                  <AlertCircle size={16} style={{ flexShrink: 0 }} />
                  <span>{defaultMeetError}</span>
                </div>
              )}

              <div style={{
                padding: '12px 14px',
                borderRadius: '8px',
                background: 'rgba(0, 172, 71, 0.08)',
                border: '1px solid rgba(0, 172, 71, 0.25)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '10px',
              }}>
                <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                  {_ts('need_to_create_a_legacy_room_ope_034c90')}
                </span>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => window.open('https://meet.google.com/new', '_blank', 'noopener,noreferrer')}
                  style={{ gap: '6px', fontWeight: 700, fontSize: '0.78rem', whiteSpace: 'nowrap' }}
                >
                  <ExternalLink size={13} /> {_ts('launch_meet_new_44b147')}
                </button>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, marginBottom: '6px' }}>
                  {_ts('google_meet_room_url_405d34')}
                </label>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <input
                    type="url"
                    className="form-input"
                    placeholder="https://meet.google.com/abc-defg-hij"
                    value={defaultMeetInput}
                    onChange={(e) => {
                      setDefaultMeetInput(e.target.value);
                      setDefaultMeetError(null);
                    }}
                    style={{ flex: 1, fontFamily: 'monospace', fontSize: '0.85rem' }}
                  />
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={async () => {
                      try {
                        const clipText = await navigator.clipboard.readText();
                        if (clipText) {
                          setDefaultMeetInput(clipText.trim());
                          setDefaultMeetError(null);
                        }
                      } catch { }
                    }}
                    title={_ts('paste_from_clipboard_d814e7')}
                    style={{ padding: '8px 12px', fontSize: '0.78rem', gap: '4px' }}
                  >
                    <Copy size={13} /> {_ts('paste_36bb65')}
                  </button>
                </div>
              </div>
            </div>

            <div className="modal-footer" style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', paddingTop: '12px' }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setIsDefaultMeetModalOpen(false)}
              >
                {_ts('cancel_ea4788')}
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={!defaultMeetInput.trim()}
                onClick={async () => {
                  setDefaultMeetError(null);
                  const res = await setDefaultMeetUrl(defaultMeetInput.trim());
                  if (res.success) {
                    showNotice(res.message || 'Institutional Jitsi Meet room successfully saved and active!');
                    setIsDefaultMeetModalOpen(false);
                  } else {
                    setDefaultMeetError(res.message || 'Failed to save default room.');
                  }
                }}
                style={{ fontWeight: 700 }}
              >
                {_ts('save_legacy_default_3172c5')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 6: CONCLUDE LIVE CLASS & ARCHIVE TO RECORDED CLASSES */}
      {concludeModalSession && (
        <div
          className="modal-overlay"
          onClick={() => setConcludeModalSession(null)}
          style={{ zIndex: 1100, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg-overlay)' }}
        >
          <div
            className="card"
            onClick={(e) => e.stopPropagation()}
            style={{ width: '100%', maxWidth: '480px', padding: '24px', borderRadius: '16px', display: 'flex', flexDirection: 'column', gap: '16px', background: 'var(--bg-surface)' }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Square size={20} color="var(--danger)" />
                <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800 }}>{_ts('conclude_live_class_c71278')}</h3>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setConcludeModalSession(null)}
                style={{ padding: '4px' }}
              >
                <X size={18} />
              </button>
            </div>

            <p className="text-secondary text-sm" style={{ margin: 0, lineHeight: 1.5 }}>
              {_ts('are_you_sure_you_want_to_end_the_1f2ce3')} <strong>"{concludeModalSession.title}"</strong>{_ts('this_will_transition_the_session_472eda')} <em>{_ts('completed_07ca50')}</em> {_ts('and_publish_it_to_the_8c8f96')} <strong>{_ts('recorded_classes_a85cd6')}</strong> tab.
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <label style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-main)' }}>
                {_ts('cloud_recording_link_362773')} <span className="text-muted">{_ts('optional_d9e6f3')}</span>:
              </label>
              <input
                type="url"
                className="form-input"
                placeholder={_ts('google_drive_youtube_or_aws_s3_v_b0ff58')}
                defaultValue={concludeModalSession.recordingUrl || ''}
                id="conclude-recording-url-input"
                style={{ fontSize: '0.85rem' }}
              />
              <span className="text-muted text-xs">
                {_ts('leave_empty_to_automatically_use_f9a703')}
              </span>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', paddingTop: '10px' }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setConcludeModalSession(null)}
              >
                {_ts('keep_live_f081a7')}
              </button>
              <button
                type="button"
                className="btn btn-primary"
                style={{ background: '#ef4444', borderColor: '#ef4444', fontWeight: 700 }}
                onClick={async () => {
                  const inputEl = document.getElementById('conclude-recording-url-input') as HTMLInputElement | null;
                  let customUrl = inputEl ? inputEl.value.trim() : '';
                  if (recorderState.isRecording && recorderState.activeSessionId === concludeModalSession.id) {
                    const recRes = await stopRecording();
                    if (recRes.success && recRes.recordingUrl && !customUrl) {
                      customUrl = recRes.recordingUrl;
                    }
                  }
                  await endSession(concludeModalSession.id, customUrl || undefined);
                  showNotice(`Broadcast concluded for "${concludeModalSession.title}". Saved to Recorded Classes!`);
                  setConcludeModalSession(null);
                }}
              >
                {_ts('end_stream_save_7d2a67')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* FLOATING IN-APP MEETING RECORDER WIDGET */}
      <MeetingRecorderWidget
        state={recorderState}
        onPause={pauseRecording}
        onResume={resumeRecording}
        onStop={handleStopAndSaveRecorder}
        onCancel={cancelRecording}
      />

      {/* DELETE SESSION CONFIRMATION MODAL */}
      <ConfirmationModal
        isOpen={Boolean(deleteSessionModal)}
        title={_ts('delete_live_session_record_28e46a')}
        message={`Are you sure you want to permanently delete "${deleteSessionModal?.title}"? This action cannot be undone.`}
        confirmLabel="Delete Record"
        cancelLabel="Cancel"
        isDestructive={true}
        onConfirm={async () => {
          if (deleteSessionModal) {
            const target = deleteSessionModal;
            setDeleteSessionModal(null);
            await deleteSession(target.id);
            showNotice(`Deleted session record "${target.title}".`);
          }
        }}
        onCancel={() => setDeleteSessionModal(null)}
      />
    </div>
  );
};
