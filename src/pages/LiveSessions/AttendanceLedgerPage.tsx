import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { useAuthStore } from '../../lib/store';
import { useLiveSessionStore } from '../../lib/liveSessionStore';
import { useCohortStore } from '../../lib/cohortStore';
import { useCourseStore } from '../../lib/courseStore';
import { usePeopleStore } from '../../lib/peopleStore';
import { LiveSession } from '../../types';
import { apiClient } from '../../lib/apiClient';
import {
  Download, Users, Clock, Search, Calendar as CalendarIcon,
  Video, CheckCircle2, X, RefreshCw, UserCheck, ShieldCheck, AlertCircle
} from 'lucide-react';
import { useTranslation } from 'react-i18next';

interface ParticipantParticipationRow {
  studentId: string;
  name: string;
  email: string;
  rollNo: string;
  department: string;
  avatar?: string;
  sessionTitle: string;
  sessionDate: string;
  courseTitle: string;
  cohortName: string;
  joinTime: string;
  leaveTime: string;
  durationMinutes: number;
  totalSessionDuration: number;
  participationStatus: 'present' | 'late' | 'left_early' | 'absent';
  rawJoinIso?: string;
  rawLeaveIso?: string;
}

export const AttendanceLedgerPage: React.FC = () => {
  const { t: _ts } = useTranslation('screens');
  const { user } = useAuthStore();
  const [searchParams, setSearchParams] = useSearchParams();
  const { sessions, fetchSessions } = useLiveSessionStore();
  const { cohorts } = useCohortStore();

  const isTrainer = user?.activeRole === 'trainer' || user?.activeRole === 'instructor';
  const isStudent = user?.activeRole === 'student' || user?.activeRole === 'learner';
  const isAdmin = user?.activeRole === 'org_admin' || user?.activeRole === 'platform_admin' || user?.activeRole === 'lms_admin';
  const canManage = isTrainer || isAdmin;

  // 1. Fetch live sessions on mount and keep polling every 15s
  useEffect(() => {
    fetchSessions();
    const interval = setInterval(() => {
      fetchSessions();
    }, 15000);
    return () => clearInterval(interval);
  }, [fetchSessions]);

  // 2. Scope sessions strictly by role permissions
  const authorizedSessions = useMemo(() => {
    if (isTrainer) {
      const trainerCourseIds = user?.eligibleCourseIds && user.eligibleCourseIds.length > 0
        ? user.eligibleCourseIds
        : ['crs-001', 'crs-002', 'crs-004'];

      return sessions.filter((s) => {
        const matchesInstructor = s.instructorId === user?.id || s.instructorName === user?.displayName;
        const matchesAssignedCourse = s.courseId ? trainerCourseIds.includes(s.courseId) : false;
        return matchesInstructor || matchesAssignedCourse || s.audienceScope === 'faculty';
      });
    }

    if (isStudent) {
      const studentId = user?.id;
      const userCohortId = (user as any)?.cohortId;
      return sessions.filter((s) => {
        if (studentId && s.targetStudentIds?.includes(studentId)) return true;
        if (studentId && s.attendance?.some((a) => a.userId === studentId)) return true;
        if (userCohortId && s.cohortId === userCohortId) return true;
        if (!s.cohortId || s.targetAudienceType === 'all_cohort' || s.audienceScope === 'students' || !s.audienceScope) return true;
        return false;
      });
    }

    // Admins have institution-wide scope
    return sessions;
  }, [sessions, isTrainer, isStudent, user]);

  // Session selection state
  const querySessionId = searchParams.get('sessionId');
  const [selectedSessionId, setSelectedSessionId] = useState<string>(() => {
    if (querySessionId && authorizedSessions.some((s) => s.id === querySessionId)) {
      return querySessionId;
    }
    const sessionWithAttendance = authorizedSessions.find(
      (s) => s.attendance && s.attendance.length > 0
    );
    return sessionWithAttendance?.id || authorizedSessions[0]?.id || '';
  });

  // Keep selectedSessionId synced when sessions list loads
  useEffect(() => {
    if (querySessionId && authorizedSessions.some((s) => s.id === querySessionId)) {
      setSelectedSessionId(querySessionId);
    } else if (!selectedSessionId && authorizedSessions.length > 0) {
      setSelectedSessionId(authorizedSessions[0].id);
    }
  }, [querySessionId, authorizedSessions, selectedSessionId]);

  // Filters state
  const [statusFilter, setStatusFilter] = useState<'all' | 'present' | 'late' | 'left_early' | 'absent'>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [exportNotice, setExportNotice] = useState<string | null>(null);
  const [dbRoster, setDbRoster] = useState<any[]>([]);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [isUpdating, setIsUpdating] = useState<boolean>(false);

  // The active session object
  const activeSession: LiveSession | undefined = useMemo(() => {
    return authorizedSessions.find((s) => s.id === selectedSessionId) || authorizedSessions[0];
  }, [authorizedSessions, selectedSessionId]);

  // Fetch actual attendance roster from database API and poll every 8 seconds
  const loadAttendanceRoster = useCallback(() => {
    if (!activeSession?.id) return;
    setIsRefreshing(true);
    apiClient
      .get(`/live-sessions/${activeSession.id}/attendance`)
      .then((res) => {
        if (res && res.data) {
          const data = Array.isArray(res.data) ? res.data : (res.data as any).roster || [];
          setDbRoster(data);
        }
      })
      .catch(() => {})
      .finally(() => setIsRefreshing(false));
  }, [activeSession?.id]);

  useEffect(() => {
    loadAttendanceRoster();
    const interval = setInterval(loadAttendanceRoster, 8000);
    return () => clearInterval(interval);
  }, [loadAttendanceRoster]);

  // Registered students roster for the active live session
  const activeRosterData = useMemo<ParticipantParticipationRow[]>(() => {
    if (!activeSession) return [];

    const sessionDuration = activeSession.durationMinutes || 60;
    const sessionStartTime = activeSession.startTime || '10:00';
    const sessionEndTime = activeSession.endTime || '11:00';
    const sessionDate = activeSession.date
      ? (typeof activeSession.date === 'string' ? activeSession.date.slice(0, 10) : new Date(activeSession.date).toISOString().slice(0, 10))
      : new Date().toISOString().slice(0, 10);
    const courseTitle = activeSession.courseTitle || 'Live Academic Course';
    const cohortName = activeSession.cohortName || 'Target Cohort';

    // If backend dbRoster returned records, prioritize them directly
    if (dbRoster && dbRoster.length > 0) {
      return dbRoster.map((item) => {
        let joinTime = 'Did Not Join';
        let leaveTime = 'Did Not Join';
        let durationMinutes = 0;
        let participationStatus: 'present' | 'late' | 'left_early' | 'absent' = (item.status as any) || 'absent';

        if (item.status && item.status !== 'absent') {
          if (item.joinedAt) {
            try {
              const jDate = new Date(item.joinedAt);
              joinTime = jDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
            } catch {
              joinTime = sessionStartTime;
            }
          } else {
            joinTime = sessionStartTime;
          }

          if (item.leftAt) {
            try {
              const lDate = new Date(item.leftAt);
              leaveTime = lDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
            } catch {
              leaveTime = sessionEndTime;
            }
          } else {
            leaveTime = activeSession.status === 'live'
              ? 'Active in Session'
              : (activeSession.status === 'ended' ? 'Session Concluded' : sessionEndTime);
          }

          if (item.joinedAt && item.leftAt) {
            try {
              const diffMs = new Date(item.leftAt).getTime() - new Date(item.joinedAt).getTime();
              durationMinutes = Math.max(1, Math.min(sessionDuration, Math.round(diffMs / (1000 * 60))));
            } catch {
              durationMinutes = sessionDuration;
            }
          } else if (item.joinedAt && activeSession.status === 'live') {
            const diffMs = Date.now() - new Date(item.joinedAt).getTime();
            durationMinutes = Math.max(1, Math.min(sessionDuration, Math.round(diffMs / (1000 * 60))));
          } else {
            durationMinutes = sessionDuration;
          }
        }

        return {
          studentId: item.userId,
          name: item.name || 'Scholar',
          email: item.email || '',
          rollNo: item.rollNo || 'STU-001',
          department: item.department || 'Computer Science & Engineering',
          avatar: item.avatarUrl,
          sessionTitle: activeSession.title,
          sessionDate,
          courseTitle,
          cohortName,
          joinTime,
          leaveTime,
          durationMinutes,
          totalSessionDuration: sessionDuration,
          participationStatus,
          rawJoinIso: item.joinedAt,
          rawLeaveIso: item.leftAt,
        };
      });
    }

    // Fallback if dbRoster is loading or empty
    const sessionAttendance = activeSession.attendance || [];
    if (sessionAttendance.length > 0) {
      return sessionAttendance.map((att) => {
        return {
          studentId: att.userId,
          name: (att as any).user?.displayName || 'Scholar',
          email: (att as any).user?.email || '',
          rollNo: (att as any).user?.rollNo || 'STU-001',
          department: 'Computer Science & Engineering',
          avatar: (att as any).user?.avatarUrl,
          sessionTitle: activeSession.title,
          sessionDate,
          courseTitle,
          cohortName,
          joinTime: att.joinedAt ? new Date(att.joinedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : sessionStartTime,
          leaveTime: activeSession.status === 'live' ? 'Active in Session' : (activeSession.status === 'ended' ? 'Session Concluded' : sessionEndTime),
          durationMinutes: sessionDuration,
          totalSessionDuration: sessionDuration,
          participationStatus: (att.status as any) || 'present',
          rawJoinIso: att.joinedAt,
          rawLeaveIso: att.leftAt,
        };
      });
    }

    // Fallback 2: Load registered student scholars from store
    const registeredStudents = usePeopleStore.getState().users.filter(
      (u) => u.activeRole === 'student' || u.activeRole === 'learner'
    );
    if (registeredStudents.length > 0) {
      return registeredStudents.map((u) => ({
        studentId: u.id,
        name: u.displayName || 'Scholar',
        email: u.email || '',
        rollNo: u.rollNo || 'STU-001',
        department: (u as any).department || 'Computer Science & Engineering',
        avatar: u.avatar || (u as any).avatarUrl,
        sessionTitle: activeSession.title,
        sessionDate,
        courseTitle,
        cohortName,
        joinTime: 'Did Not Join',
        leaveTime: 'Did Not Join',
        durationMinutes: 0,
        totalSessionDuration: sessionDuration,
        participationStatus: 'absent' as const,
      }));
    }

    return [];
  }, [activeSession, dbRoster]);

  // Handler for Trainers & Admins to update individual student attendance
  const handleUpdateStudentStatus = async (studentId: string, newStatus: 'present' | 'late' | 'left_early' | 'absent') => {
    if (!activeSession?.id) return;
    setIsUpdating(true);
    try {
      // Optimistic local state update
      setDbRoster((prev) => {
        const idx = prev.findIndex((p) => p.userId === studentId);
        if (idx >= 0) {
          const updated = [...prev];
          updated[idx] = {
            ...updated[idx],
            status: newStatus,
            joinedAt: newStatus === 'present' || newStatus === 'late' ? (updated[idx].joinedAt || new Date().toISOString()) : null,
          };
          return updated;
        }
        return [
          ...prev,
          {
            userId: studentId,
            status: newStatus,
            joinedAt: newStatus === 'present' || newStatus === 'late' ? new Date().toISOString() : null,
          },
        ];
      });

      await apiClient.put(`/live-sessions/${activeSession.id}/attendance`, {
        records: [{ userId: studentId, status: newStatus }],
      });
      await fetchSessions();
      setExportNotice('Student attendance record updated.');
      setTimeout(() => setExportNotice(null), 3500);
    } catch (err: any) {
      console.error('Failed to update attendance:', err);
      alert(err?.response?.data?.message || err?.message || 'Failed to update attendance record.');
    } finally {
      setIsUpdating(false);
    }
  };

  // Handler for Trainers & Admins to mark all scholars present with 1 click
  const handleMarkAllPresent = async () => {
    if (!activeSession?.id || activeRosterData.length === 0) return;
    if (!confirm(`Mark all ${activeRosterData.length} students as Present for "${activeSession.title}"?`)) return;
    setIsUpdating(true);
    try {
      const records = activeRosterData.map((r) => ({
        userId: r.studentId,
        status: 'present' as const,
      }));

      setDbRoster(
        activeRosterData.map((r) => ({
          userId: r.studentId,
          name: r.name,
          email: r.email,
          rollNo: r.rollNo,
          status: 'present',
          joinedAt: new Date().toISOString(),
        }))
      );

      await apiClient.put(`/live-sessions/${activeSession.id}/attendance`, { records });
      await fetchSessions();
      setExportNotice(`All ${records.length} students successfully marked Present.`);
      setTimeout(() => setExportNotice(null), 4000);
    } catch (err: any) {
      console.error('Failed to mark all present:', err);
      alert('Failed to mark all students present.');
    } finally {
      setIsUpdating(false);
    }
  };

  // Handler for Student self check-in to active class
  const handleStudentSelfCheckIn = async () => {
    if (!activeSession?.id) return;
    setIsUpdating(true);
    try {
      await apiClient.post(`/live-sessions/${activeSession.id}/join`);
      await fetchSessions();
      loadAttendanceRoster();
      setExportNotice('You are checked in! Attendance recorded for today\'s class.');
      setTimeout(() => setExportNotice(null), 4000);
    } catch (err: any) {
      console.error('Student check-in failed:', err);
      alert('Could not record attendance check-in.');
    } finally {
      setIsUpdating(false);
    }
  };

  // Filtered roster according to UI search and status filters
  const filteredRoster = useMemo(() => {
    return activeRosterData.filter((row) => {
      // Status filter
      if (statusFilter !== 'all' && row.participationStatus !== statusFilter) {
        return false;
      }

      // Search query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesName = row.name.toLowerCase().includes(q);
        const matchesRoll = row.rollNo.toLowerCase().includes(q);
        const matchesEmail = row.email.toLowerCase().includes(q);
        if (!matchesName && !matchesRoll && !matchesEmail) return false;
      }

      return true;
    });
  }, [activeRosterData, statusFilter, searchQuery]);

  // Summary Metrics for the Active Live Session
  const sessionStats = useMemo(() => {
    const totalRegistered = activeRosterData.length;
    const joinedParticipants = activeRosterData.filter((r) => r.participationStatus !== 'absent');
    const presentCount = activeRosterData.filter((r) => r.participationStatus === 'present').length;
    const lateCount = activeRosterData.filter((r) => r.participationStatus === 'late').length;
    const leftEarlyCount = activeRosterData.filter((r) => r.participationStatus === 'left_early').length;
    const absentCount = activeRosterData.filter((r) => r.participationStatus === 'absent').length;

    const participationRate = totalRegistered > 0
      ? Math.round((joinedParticipants.length / totalRegistered) * 100)
      : 0;

    const avgMinutes = joinedParticipants.length > 0
      ? Math.round(joinedParticipants.reduce((acc, curr) => acc + curr.durationMinutes, 0) / joinedParticipants.length)
      : 0;

    return {
      totalRegistered,
      joinedCount: joinedParticipants.length,
      presentCount,
      lateCount,
      leftEarlyCount,
      absentCount,
      participationRate,
      avgMinutes,
    };
  }, [activeRosterData]);

  // Overall Statistics across all authorized sessions for the top strip
  const overallStats = useMemo(() => {
    const totalSessions = authorizedSessions.length;
    let totalJoinedCount = 0;
    let totalCapacityCount = 0;

    authorizedSessions.forEach((s) => {
      const reg = (s.enrolledCount && s.enrolledCount > 0) ? s.enrolledCount : 2;
      const joined = s.attendance?.filter((a) => a.status === 'present' || a.status === 'late').length || ((s as any)._count?.attendance || 0);
      totalCapacityCount += reg;
      totalJoinedCount += joined;
    });

    const avgAttendance = totalCapacityCount > 0
      ? Math.round((totalJoinedCount / totalCapacityCount) * 100)
      : 0;

    return {
      totalSessions,
      totalCapacityCount,
      totalJoinedCount,
      avgAttendance,
    };
  }, [authorizedSessions]);

  // Export Live Session Attendance Records to CSV
  const handleExportCSV = () => {
    if (!activeSession) return;

    const headers = [
      'Session Title',
      'Session Date',
      'Course',
      'Cohort/Batch',
      'Student Roll No',
      'Student Name',
      'Student Email',
      'Join Time',
      'Leave Time',
      'Duration Attended (Minutes)',
      'Total Session Duration',
      'Live Participation Status',
    ];

    const rows = filteredRoster.map((r) => [
      `"${r.sessionTitle.replace(/"/g, '""')}"`,
      r.sessionDate,
      `"${r.courseTitle.replace(/"/g, '""')}"`,
      `"${r.cohortName.replace(/"/g, '""')}"`,
      r.rollNo,
      `"${r.name.replace(/"/g, '""')}"`,
      `"${r.email.replace(/"/g, '""')}"`,
      r.joinTime,
      r.leaveTime,
      r.durationMinutes,
      r.totalSessionDuration,
      r.participationStatus === 'present' ? 'Attended (Present)' :
      r.participationStatus === 'late' ? 'Joined Late' :
      r.participationStatus === 'left_early' ? 'Left Early' : 'Did Not Join (Absent)',
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((row) => row.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `LiveSession_Attendance_${activeSession.id}_${activeSession.date}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    setExportNotice(`Exported ${filteredRoster.length} attendance records for "${activeSession.title}" to CSV.`);
    setTimeout(() => setExportNotice(null), 4500);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', paddingBottom: '40px' }}>
      {/* Toast Notification Banner */}
      {exportNotice && (
        <div
          style={{
            background: 'var(--success-bg, rgba(16, 185, 129, 0.15))',
            border: '1px solid var(--success-border, rgba(16, 185, 129, 0.4))',
            color: 'var(--success)',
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
            <CheckCircle2 size={18} />
            <span style={{ fontSize: '0.875rem', fontWeight: 600 }}>{exportNotice}</span>
          </div>
          <button
            onClick={() => setExportNotice(null)}
            style={{ color: 'var(--text-muted)', cursor: 'pointer', background: 'transparent', border: 'none' }}
          >
            <X size={16} />
          </button>
        </div>
      )}

      {/* Page Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '16px' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
            <span className="badge badge-primary" style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
              <Video size={13} /> {_ts('live_attendance_ledger_be7678')}
            </span>
          </div>
          <h1 style={{ fontSize: '1.85rem', margin: '0 0 4px 0', fontWeight: 800 }}>
            {_ts('live_session_attendance_aaf3f6')}
          </h1>
          <p className="text-secondary text-sm" style={{ margin: 0, maxWidth: '780px' }}>
            {_ts('real_time_participation_tracking_80e397')}
          </p>
        </div>

        {/* Action Controls */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          {canManage && activeSession && (
            <button
              onClick={handleMarkAllPresent}
              disabled={isUpdating || activeRosterData.length === 0}
              className="btn btn-primary btn-sm"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontWeight: 700 }}
              title={_ts('mark_all_registered_scholars_as__7946ef')}
            >
              <CheckCircle2 size={14} /> {_ts('mark_all_present_f0b185')}
            </button>
          )}

          {isStudent && activeSession && (
            <button
              onClick={handleStudentSelfCheckIn}
              disabled={isUpdating}
              className="btn btn-primary btn-sm"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                fontWeight: 700,
                background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                borderColor: '#10b981',
              }}
              title={_ts('mark_your_attendance_check_in_fo_0cdb39')}
            >
              <CheckCircle2 size={14} /> {_ts('check_in_mark_present_61e195')}
            </button>
          )}

          <button
            onClick={loadAttendanceRoster}
            className="btn btn-secondary btn-sm"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontWeight: 600 }}
            title={_ts('refresh_attendance_records_bee68d')}
          >
            <RefreshCw size={14} className={isRefreshing ? 'animate-spin' : ''} /> {_ts('refresh_63a6a8')}
          </button>

          <button
            onClick={handleExportCSV}
            className="btn btn-secondary btn-sm"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontWeight: 600 }}
            title={_ts('download_csv_export_of_live_sess_db6a8f')}
          >
            <Download size={14} /> {_ts('export_csv_c04f1e')}
          </button>

          <Link
            to="/live_sessions"
            className="btn btn-primary btn-sm"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontWeight: 600 }}
          >
            <Video size={14} /> {_ts('live_sessions_rarr_1c4d62')}
          </Link>
        </div>
      </div>

      {/* Top 4 Overall Statistics Cards */}
      <div className="grid-4" style={{ gap: '16px' }}>
        <div className="card" style={{ padding: '16px 20px', borderLeft: '4px solid var(--primary)', margin: 0 }}>
          <div className="text-muted text-xs font-semibold" style={{ marginBottom: '4px', textTransform: 'uppercase' }}>
            {_ts('tracked_sessions_361c33')}
          </div>
          <div style={{ fontSize: '1.6rem', fontWeight: 800, color: 'var(--text-main)' }}>
            {overallStats.totalSessions}
          </div>
          <div className="text-muted text-xs" style={{ marginTop: '4px' }}>
            {_ts('scheduled_conducted_c092d9')}
          </div>
        </div>

        <div className="card" style={{ padding: '16px 20px', borderLeft: '4px solid #6366f1', margin: 0 }}>
          <div className="text-muted text-xs font-semibold" style={{ marginBottom: '4px', textTransform: 'uppercase' }}>
            {_ts('cohort_scholars_69a432')}
          </div>
          <div style={{ fontSize: '1.6rem', fontWeight: 800, color: 'var(--text-main)' }}>
            {sessionStats.totalRegistered}
          </div>
          <div className="text-muted text-xs" style={{ marginTop: '4px' }}>
            {_ts('target_audience_for_session_e62a40')}
          </div>
        </div>

        <div className="card" style={{ padding: '16px 20px', borderLeft: '4px solid var(--success)', margin: 0 }}>
          <div className="text-muted text-xs font-semibold" style={{ marginBottom: '4px', textTransform: 'uppercase' }}>
            {_ts('joined_live_session_44c256')}
          </div>
          <div style={{ fontSize: '1.6rem', fontWeight: 800, color: 'var(--success)' }}>
            {sessionStats.joinedCount} / {sessionStats.totalRegistered}
          </div>
          <div className="text-muted text-xs" style={{ marginTop: '4px' }}>
            {sessionStats.presentCount} {_ts('on_time_09dcc0')}{sessionStats.lateCount > 0 ? ` • ${sessionStats.lateCount} late` : ''}
          </div>
        </div>

        <div className="card" style={{ padding: '16px 20px', borderLeft: '4px solid #ec4899', margin: 0 }}>
          <div className="text-muted text-xs font-semibold" style={{ marginBottom: '4px', textTransform: 'uppercase' }}>
            {_ts('participation_rate_ee52e6')}
          </div>
          <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#ec4899' }}>
            {sessionStats.participationRate}%
          </div>
          <div className="text-muted text-xs" style={{ marginTop: '4px' }}>
            {sessionStats.avgMinutes > 0 ? `Avg ${sessionStats.avgMinutes} mins in room` : _ts('session_attendance_compliance_d80007')}
          </div>
        </div>
      </div>

      {/* Selected Live Session Snapshot Banner */}
      {activeSession && (
        <div
          className="card"
          style={{
            padding: '20px 24px',
            background: 'linear-gradient(135deg, var(--bg-surface) 0%, rgba(99, 102, 241, 0.06) 100%)',
            border: '1px solid var(--border-light)',
            margin: 0,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap', gap: '16px' }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px', flexWrap: 'wrap' }}>
                <span className={`badge ${
                  activeSession.status === 'live' ? 'badge-danger' :
                  activeSession.status === 'ended' ? 'badge-success' : 'badge-primary'
                }`} style={{ fontWeight: 800, fontSize: '0.72rem' }}>
                  {activeSession.status === 'live' ? _ts('live_now_e6f783') :
                   activeSession.status === 'ended' ? '✓ CONCLUDED' : 'UPCOMING'}
                </span>
                <span className="badge badge-secondary">{activeSession.provider || 'Google Meet'}</span>
                <span className="text-muted text-xs font-mono">{_ts('id_e0f0b0')} {activeSession.id.slice(0, 8)}...</span>
              </div>

              <h2 style={{ fontSize: '1.35rem', fontWeight: 800, margin: '0 0 6px 0' }}>
                {activeSession.title}
              </h2>

              <div style={{ display: 'flex', alignItems: 'center', gap: '14px', color: 'var(--text-secondary)', fontSize: '0.85rem', flexWrap: 'wrap' }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                  <CalendarIcon size={14} color="var(--primary)" />
                  <strong>{_ts('date_0d8d58')}</strong> {activeSession.date} ({activeSession.startTime} – {activeSession.endTime})
                </span>
                <span>{_ts('bull_8d0ebc')}</span>
                <span>
                  <strong>{_ts('course_a3ba97')}</strong> {activeSession.courseTitle || 'Enrolled Course'}
                </span>
                <span>{_ts('bull_8d0ebc')}</span>
                <span>
                  <strong>{_ts('cohort_742993')}</strong> {activeSession.cohortName || 'Cohort Alpha'}
                </span>
                <span>{_ts('bull_8d0ebc')}</span>
                <span>
                  <strong>{_ts('instructor_0fe086')}</strong> {activeSession.instructorName || 'Faculty'}
                </span>
              </div>
            </div>

            {/* Attendance Compliance Meter */}
            <div style={{ minWidth: '220px', background: 'var(--bg-input)', padding: '12px 16px', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-subtle)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                <span className="text-muted text-xs font-semibold">{_ts('attendance_compliance_6445e2')}</span>
                <span style={{ fontWeight: 800, color: 'var(--primary)', fontSize: '0.9rem' }}>
                  {sessionStats.participationRate}%
                </span>
              </div>
              <div className="progress-bar-bg" style={{ height: '7px' }}>
                <div
                  className="progress-bar-fill"
                  style={{
                    width: `${sessionStats.participationRate}%`,
                    background: sessionStats.participationRate >= 75 ? 'var(--success)' : 'var(--warning)',
                  }}
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '6px', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                <span>{sessionStats.joinedCount} {_ts('joined_7d50c0')}</span>
                <span>{sessionStats.absentCount} {_ts('absent_e384f0')}</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Control Filter Bar */}
      <div
        className="card"
        style={{
          padding: '16px 20px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '14px',
          margin: 0,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap', flex: 1 }}>
          {/* Select Live Session Dropdown */}
          <div style={{ minWidth: '280px', flex: '1 1 280px' }}>
            <label style={{ display: 'block', fontSize: '0.72rem', color: 'var(--text-muted)', marginBottom: '4px', fontWeight: 700 }}>
              {_ts('select_live_session_85c488')}
            </label>
            <select
              className="input"
              value={selectedSessionId}
              onChange={(e) => {
                setSelectedSessionId(e.target.value);
                setSearchParams({ sessionId: e.target.value });
              }}
              style={{ width: '100%', height: '38px', fontSize: '0.85rem' }}
            >
              {authorizedSessions.map((s) => (
                <option key={s.id} value={s.id}>
                  [{s.date}] {s.title} ({s.status.toUpperCase()})
                </option>
              ))}
            </select>
          </div>

          {/* Search Input */}
          <div style={{ width: '240px' }}>
            <label style={{ display: 'block', fontSize: '0.72rem', color: 'var(--text-muted)', marginBottom: '4px', fontWeight: 700 }}>
              {_ts('search_scholar_6d0683')}
            </label>
            <div style={{ position: 'relative' }}>
              <Search size={14} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
              <input
                type="text"
                className="input"
                placeholder={_ts('name_roll_number_email_ace39f')}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                style={{ paddingLeft: '32px', height: '38px', fontSize: '0.82rem', width: '100%' }}
              />
            </div>
          </div>

          {/* Status Filter Tabs */}
          <div>
            <label style={{ display: 'block', fontSize: '0.72rem', color: 'var(--text-muted)', marginBottom: '4px', fontWeight: 700 }}>
              {_ts('participation_status_8fcea7')}
            </label>
            <div
              style={{
                display: 'inline-flex',
                background: 'var(--bg-input)',
                padding: '3px',
                borderRadius: 'var(--radius-md)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              {[
                { id: 'all', label: `All Scholars (${activeRosterData.length})` },
                { id: 'present', label: `Attended (${sessionStats.presentCount})` },
                { id: 'late', label: `Late (${sessionStats.lateCount})` },
                { id: 'absent', label: `Did Not Join (${sessionStats.absentCount})` },
              ].map((st) => (
                <button
                  key={st.id}
                  onClick={() => setStatusFilter(st.id as any)}
                  className={`btn btn-sm ${statusFilter === st.id ? 'btn-primary' : 'btn-ghost'}`}
                  style={{
                    fontSize: '0.75rem',
                    padding: '4px 10px',
                    borderRadius: '4px',
                    fontWeight: statusFilter === st.id ? 700 : 500,
                  }}
                >
                  {st.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Live Session Participation Roster Table */}
      <div className="card" style={{ padding: 0, overflow: 'hidden', margin: 0 }}>
        <div
          style={{
            padding: '14px 20px',
            borderBottom: '1px solid var(--border-subtle)',
            background: 'var(--bg-card)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '8px',
          }}
        >
          <div>
            <h3 style={{ margin: 0, fontSize: '0.98rem', fontWeight: 700 }}>
              {activeSession?.title || 'Live Classroom Session'} {_ts('attendance_roster_5a192e')}
            </h3>
            <span className="text-secondary text-xs">
              {_ts('showing_b4e610')} {filteredRoster.length} {_ts('of_8bf885')} {activeRosterData.length} {_ts('registered_students_a99e6c')}
            </span>
          </div>
          <span className="badge badge-primary" style={{ fontSize: '0.72rem' }}>
            {_ts('live_attendance_6e6a9f')}
          </span>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.85rem' }}>
            <thead>
              <tr style={{ background: 'var(--bg-card)', borderBottom: '1px solid var(--border-subtle)', color: 'var(--text-secondary)' }}>
                <th style={{ padding: '12px 18px', fontWeight: 700 }}>{_ts('scholar_25f6d4')}</th>
                <th style={{ padding: '12px 18px', fontWeight: 700 }}>{_ts('roll_number_aeba82')}</th>
                <th style={{ padding: '12px 18px', fontWeight: 700 }}>{_ts('course_cohort_7d45c3')}</th>
                <th style={{ padding: '12px 18px', fontWeight: 700 }}>{_ts('join_time_e8514e')}</th>
                <th style={{ padding: '12px 18px', fontWeight: 700 }}>{_ts('leave_time_ea3275')}</th>
                <th style={{ padding: '12px 18px', fontWeight: 700 }}>{_ts('time_attended_ac1ac8')}</th>
                <th style={{ padding: '12px 18px', fontWeight: 700, textAlign: 'right' }}>{_ts('participation_status_9c6757')}</th>
              </tr>
            </thead>
            <tbody>
              {filteredRoster.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ padding: '36px', textAlign: 'center', color: 'var(--text-muted)' }}>
                    {_ts('no_participant_records_match_the_7007b7')}
                  </td>
                </tr>
              ) : (
                filteredRoster.map((row) => (
                  <tr
                    key={row.studentId}
                    style={{ borderBottom: '1px solid var(--border-subtle)' }}
                    className="table-row-hover"
                  >
                    <td style={{ padding: '12px 18px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <div
                          style={{
                            width: '32px',
                            height: '32px',
                            borderRadius: '50%',
                            background: 'linear-gradient(135deg, var(--primary), #818cf8)',
                            color: '#fff',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontWeight: 700,
                            fontSize: '0.78rem',
                            flexShrink: 0,
                          }}
                        >
                          {row.name.charAt(0)}
                        </div>
                        <div>
                          <div style={{ fontWeight: 600, color: 'var(--text-main)' }}>{row.name}</div>
                          <div className="text-secondary text-xs">{row.email}</div>
                        </div>
                      </div>
                    </td>

                    <td style={{ padding: '12px 18px', fontFamily: 'monospace', fontWeight: 600, color: 'var(--text-secondary)' }}>
                      {row.rollNo}
                    </td>

                    <td style={{ padding: '12px 18px' }}>
                      <div style={{ fontWeight: 600, fontSize: '0.82rem' }}>{row.courseTitle}</div>
                      <div className="text-muted text-xs">{row.cohortName}</div>
                    </td>

                    <td style={{ padding: '12px 18px', color: row.joinTime === 'Did Not Join' ? 'var(--text-muted)' : 'var(--text-main)', fontWeight: 500 }}>
                      {row.joinTime}
                    </td>

                    <td style={{ padding: '12px 18px', color: row.leaveTime === 'Did Not Join' ? 'var(--text-muted)' : 'var(--text-main)', fontWeight: 500 }}>
                      {row.leaveTime}
                    </td>

                    <td style={{ padding: '12px 18px' }}>
                      {row.durationMinutes > 0 ? (
                        <div>
                          <span style={{ fontWeight: 700, color: 'var(--text-main)' }}>
                            {row.durationMinutes} {_ts('mins_1442a7')}
                          </span>
                          <span className="text-muted text-xs"> / {row.totalSessionDuration}m</span>
                          <div className="progress-bar-bg" style={{ height: '4px', width: '90px', marginTop: '4px' }}>
                            <div
                              className="progress-bar-fill"
                              style={{
                                width: `${Math.round((row.durationMinutes / row.totalSessionDuration) * 100)}%`,
                                background: row.durationMinutes >= row.totalSessionDuration * 0.8
                                  ? 'var(--success)'
                                  : 'var(--warning)',
                              }}
                            />
                          </div>
                        </div>
                      ) : (
                        <span className="text-muted text-xs">0 mins</span>
                      )}
                    </td>

                    <td style={{ padding: '12px 18px', textAlign: 'right' }}>
                      <div style={{ display: 'inline-flex', flexDirection: 'column', alignItems: 'flex-end', gap: '6px' }}>
                        <div>
                          {row.participationStatus === 'present' ? (
                            <span className="badge badge-success" style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                              <CheckCircle2 size={12} /> {_ts('present_dd058d')}
                            </span>
                          ) : row.participationStatus === 'late' ? (
                            <span className="badge badge-warning" style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                              <Clock size={12} /> {_ts('joined_late_86f56b')}
                            </span>
                          ) : row.participationStatus === 'left_early' ? (
                            <span className="badge badge-info" style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                              {_ts('left_early_110b17')}
                            </span>
                          ) : (
                            <span className="badge badge-danger" style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                              {_ts('absent_e384f0')}
                            </span>
                          )}
                        </div>

                        {canManage && (
                          <div
                            style={{
                              display: 'inline-flex',
                              gap: '4px',
                              background: 'var(--bg-card)',
                              padding: '2px 4px',
                              borderRadius: '6px',
                              border: '1px solid var(--border-subtle)',
                            }}
                          >
                            <button
                              type="button"
                              onClick={() => handleUpdateStudentStatus(row.studentId, 'present')}
                              disabled={isUpdating}
                              className={`btn btn-xs ${row.participationStatus === 'present' ? 'btn-primary' : 'btn-ghost'}`}
                              style={{ padding: '2px 6px', fontSize: '0.68rem', borderRadius: '4px' }}
                              title={_ts('mark_present_0d5922')}
                            >
                              {_ts('present_dd058d')}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleUpdateStudentStatus(row.studentId, 'late')}
                              disabled={isUpdating}
                              className={`btn btn-xs ${row.participationStatus === 'late' ? 'btn-primary' : 'btn-ghost'}`}
                              style={{ padding: '2px 6px', fontSize: '0.68rem', borderRadius: '4px' }}
                              title={_ts('mark_late_b4d416')}
                            >
                              {_ts('late_d93597')}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleUpdateStudentStatus(row.studentId, 'absent')}
                              disabled={isUpdating}
                              className={`btn btn-xs ${row.participationStatus === 'absent' ? 'btn-danger' : 'btn-ghost'}`}
                              style={{ padding: '2px 6px', fontSize: '0.68rem', borderRadius: '4px' }}
                              title={_ts('mark_absent_b95cf4')}
                            >
                              {_ts('absent_e384f0')}
                            </button>
                          </div>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
