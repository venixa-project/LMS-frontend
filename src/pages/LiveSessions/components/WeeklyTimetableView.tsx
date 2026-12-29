import React, { useState, useMemo } from 'react';
import { useAuthStore } from '../../../lib/store';
import { useCohortStore } from '../../../lib/cohortStore';
import { useCourseStore } from '../../../lib/courseStore';
import { LiveSession } from '../../../types';
import {
  Calendar, Clock, Users, Video, Search, ChevronLeft, ChevronRight,
  Download, Filter, Plus, Building2, UserCheck, CheckCircle2,
  CalendarDays, Layers, Sparkles, BookOpen, ExternalLink, Printer, Edit2
} from 'lucide-react';
import { GoogleMeetIcon, GoogleMeetJoinButton } from '../../../components/GoogleMeet';
import { useTranslation } from 'react-i18next';

interface Props {
  sessions: LiveSession[];
  onSelectSession: (session: LiveSession) => void;
  onEditSession?: (session: LiveSession) => void;
  onLaunchLiveRoom: (session: LiveSession) => void;
  onOpenScheduleModal?: () => void;
  showNotice?: (msg: string) => void;
}

export const WeeklyTimetableView: React.FC<Props> = ({
  sessions,
  onSelectSession,
  onEditSession,
  onLaunchLiveRoom,
  onOpenScheduleModal,
  showNotice = () => {},
}) => {
  const { t: _ts } = useTranslation('screens');
  const { user } = useAuthStore();
  const { cohorts } = useCohortStore();

  const isTrainer = user?.activeRole === 'trainer' || user?.activeRole === 'instructor';
  const isStudent = user?.activeRole === 'student' || user?.activeRole === 'learner';
  const isAdmin = user?.activeRole === 'org_admin' || user?.activeRole === 'platform_admin' || user?.activeRole === 'lms_admin';

  // Filters and Modes
  const [timetableMode, setTimetableMode] = useState<'week' | 'day' | 'list'>('week');
  const [currentWeekDate, setCurrentWeekDate] = useState<Date>(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return today;
  });
  const [selectedDayIndex, setSelectedDayIndex] = useState<number>(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCohort, setSelectedCohort] = useState('all');
  const [myClassesOnly, setMyClassesOnly] = useState(isStudent || isTrainer);

  const { enrollments: storeEnrollments } = useCourseStore();

  // Dynamic Student Cohort Resolution
  const studentCohortIds = useMemo(() => {
    if (!isStudent) return [];
    const sId = user?.id;
    const cohortSet = new Set<string>();

    cohorts.forEach((c) => {
      const isMember =
        (c.studentIds && (c.studentIds.includes(sId || '') || c.studentIds.includes(user?.rollNo || ''))) ||
        (Boolean((c as any).members) && (c as any).members.some((m: any) => m.id === sId || m.userId === sId || m.email === user?.email));
      if (isMember) {
        cohortSet.add(c.id);
        if (c.name) cohortSet.add(c.name);
      }
    });

    storeEnrollments.forEach((e) => {
      if (e.userId === sId) {
        if (e.cohortId) cohortSet.add(e.cohortId);
        cohorts.filter((c) => c.courseId === e.courseId).forEach((c) => cohortSet.add(c.id));
      }
    });

    return Array.from(cohortSet);
  }, [cohorts, isStudent, storeEnrollments, user?.email, user?.id, user?.rollNo]);

  // Determine weekday helper
  const getSessionWeekday = (s: LiveSession): string => {
    if (s.dayOfWeek) return s.dayOfWeek;
    if (s.date) {
      try {
        const parsed = new Date(`${s.date}T00:00:00`);
        if (!isNaN(parsed.getTime())) {
          return parsed.toLocaleDateString('en-US', { weekday: 'long' });
        }
      } catch {
        // fallback
      }
    }
    return 'Monday';
  };

  // Week calculation helpers
  const getWeekDates = (base: Date) => {
    const current = new Date(base);
    const day = current.getDay();
    const diffToMonday = day === 0 ? -6 : 1 - day;
    const monday = new Date(current);
    monday.setDate(current.getDate() + diffToMonday);
    monday.setHours(0, 0, 0, 0);

    const days: Date[] = [];
    for (let i = 0; i < 7; i++) {
      const nextDay = new Date(monday);
      nextDay.setDate(monday.getDate() + i);
      days.push(nextDay);
    }
    return days;
  };

  const weekDates = useMemo(() => getWeekDates(currentWeekDate), [currentWeekDate]);

  const weekRangeText = useMemo(() => {
    const start = weekDates[0];
    const end = weekDates[weekDates.length - 1];
    const startMonth = start.toLocaleDateString('en-US', { month: 'short' });
    const endMonth = end.toLocaleDateString('en-US', { month: 'short' });
    const startDay = start.getDate();
    const endDay = end.getDate();
    const year = end.getFullYear();

    if (startMonth === endMonth) {
      return `${startMonth} ${startDay} – ${endDay}, ${year}`;
    }
    return `${startMonth} ${startDay} – ${endMonth} ${endDay}, ${year}`;
  }, [weekDates]);

  const goToToday = () => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    setCurrentWeekDate(today);
  };

  const goToPrevWeek = () => {
    setCurrentWeekDate((prev) => {
      const next = new Date(prev);
      next.setDate(next.getDate() - 7);
      return next;
    });
  };

  const goToNextWeek = () => {
    setCurrentWeekDate((prev) => {
      const next = new Date(prev);
      next.setDate(next.getDate() + 7);
      return next;
    });
  };

  // Filter timetable sessions
  const filteredSessions = useMemo(() => {
    return sessions.filter((s) => {
      // Role & personalization filter
      if (myClassesOnly) {
        if (isStudent) {
          const sId = user?.id;
          const isTargeted = Boolean(sId && s.targetStudentIds && s.targetStudentIds.includes(sId));
          const currentCohortId = s.cohortId;
          const isInCohort = Boolean(
            currentCohortId &&
            (studentCohortIds.includes(currentCohortId) ||
              studentCohortIds.some((cid) => cid.toLowerCase() === currentCohortId.toLowerCase() || (s.cohortName && cid.toLowerCase() === s.cohortName.toLowerCase())))
          );
          const isEnrolledCourse = Boolean(s.courseId && storeEnrollments.some((e) => e.userId === sId && e.courseId === s.courseId));
          const matchesStudent = isTargeted || isInCohort || isEnrolledCourse || studentCohortIds.length === 0;
          if (!matchesStudent) return false;
        } else if (isTrainer) {
          const tId = user?.id || 'u-004';
          const isInstructor = s.instructorId === tId || s.createdBy === tId;
          const isTargetedStaff = s.targetStaffIds && s.targetStaffIds.includes(tId);
          if (!isInstructor && !isTargetedStaff) return false;
        }
      }

      // Cohort filter
      if (selectedCohort !== 'all') {
        const cohortObj = cohorts.find((c) => c.id === s.cohortId || c.name === s.cohortId);
        const matchesCohort =
          s.cohortId === selectedCohort ||
          s.cohortName?.toLowerCase() === selectedCohort.toLowerCase() ||
          cohortObj?.name.toLowerCase() === selectedCohort.toLowerCase() ||
          cohortObj?.id.toLowerCase() === selectedCohort.toLowerCase();
        if (!matchesCohort) return false;
      }

      // Search filter
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesTitle = s.title.toLowerCase().includes(q);
        const matchesFaculty = s.instructorName?.toLowerCase().includes(q);
        const matchesCourse = (s.courseTitle || '').toLowerCase().includes(q);
        const matchesRoom = (s.room || '').toLowerCase().includes(q);
        if (!matchesTitle && !matchesFaculty && !matchesCourse && !matchesRoom) return false;
      }

      return true;
    });
  }, [sessions, myClassesOnly, isStudent, isTrainer, user?.id, studentCohortIds, selectedCohort, cohorts, searchQuery]);

  // Unique deduplicated sessions
  const uniqueSessions = useMemo(() => {
    const seen = new Set<string>();
    return filteredSessions.filter((s) => {
      if (seen.has(s.id)) return false;
      seen.add(s.id);
      return true;
    });
  }, [filteredSessions]);

  const weekdaysList = useMemo(() => {
    const hasWeekend = uniqueSessions.some((s) => {
      const d = getSessionWeekday(s);
      return d === 'Saturday' || d === 'Sunday';
    });
    return hasWeekend
      ? ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
      : ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  }, [uniqueSessions]);

  const weeklySchedule = useMemo(() => {
    return weekdaysList.map((day) => {
      const slots = uniqueSessions
        .filter((s) => getSessionWeekday(s) === day)
        .sort((a, b) => (a.startTime || '').localeCompare(b.startTime || ''))
        .map((s) => {
          const cohortObj = cohorts.find((c) => c.id === s.cohortId);
          const cohortDisplayName = s.cohortName || cohortObj?.name || (s.cohortId ? s.cohortId : 'All Cohorts');
          return {
            id: s.id,
            time: s.startTime && s.endTime ? `${s.startTime} - ${s.endTime}` : s.startTime || 'TBA',
            title: s.title,
            cohort: cohortDisplayName,
            cohortId: s.cohortId,
            faculty: s.instructorName || 'Faculty Trainer',
            instructorId: s.instructorId,
            room: s.room || (s.meetingUrl ? 'Virtual Room' : 'Campus Hall'),
            status: s.status,
            rawSession: s,
          };
        });
      return { day, slots };
    });
  }, [weekdaysList, uniqueSessions, cohorts]);

  // Course Color Helper
  const getCourseColor = (courseId?: string, title?: string): string => {
    if (courseId === 'crs-001' || title?.toLowerCase().includes('javascript')) return '#6366f1';
    if (courseId === 'crs-002' || title?.toLowerCase().includes('react')) return '#06b6d4';
    if (courseId === 'crs-003' || title?.toLowerCase().includes('python')) return '#10b981';
    if (courseId === 'crs-004' || title?.toLowerCase().includes('typescript')) return '#8b5cf6';
    if (courseId === 'crs-005' || title?.toLowerCase().includes('cloud') || title?.toLowerCase().includes('aws')) return '#f59e0b';
    return '#3b82f6';
  };

  // Stats
  const totalClassesThisWeek = uniqueSessions.length;
  const totalMinutesThisWeek = uniqueSessions.reduce((acc, curr) => acc + (curr.durationMinutes || curr.duration || 60), 0);
  const totalHoursText = `${(totalMinutesThisWeek / 60).toFixed(1)} hrs`;
  const liveCount = uniqueSessions.filter((s) => s.status === 'live').length;

  // Export timetable as .ics calendar file
  const handleExportCalendar = () => {
    let icsContent = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//VeniLearn LMS//Weekly Timetable//EN',
      'CALSCALE:GREGORIAN',
    ];

    uniqueSessions.forEach((s) => {
      const dateStr = (s.date || '2026-10-19').replace(/-/g, '');
      const startClean = (s.startTime || '09:00').replace(':', '') + '00';
      const endClean = (s.endTime || '10:30').replace(':', '') + '00';

      icsContent.push('BEGIN:VEVENT');
      icsContent.push(`UID:session-${s.id}@venilearn.com`);
      icsContent.push(`DTSTAMP:${dateStr}T${startClean}Z`);
      icsContent.push(`DTSTART:${dateStr}T${startClean}`);
      icsContent.push(`DTEND:${dateStr}T${endClean}`);
      icsContent.push(`SUMMARY:${s.title}`);
      icsContent.push(`DESCRIPTION:${s.courseTitle || 'Course Lecture'} - Instructor: ${s.instructorName || 'Faculty'}`);
      icsContent.push(`LOCATION:${s.room || s.meetingUrl || 'Campus'}`);
      icsContent.push('END:VEVENT');
    });

    icsContent.push('END:VCALENDAR');

    const blob = new Blob([icsContent.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `VeniLearn_Weekly_Timetable_${weekRangeText.replace(/[^a-zA-Z0-9]/g, '_')}.ics`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showNotice('Weekly timetable exported (.ics file downloaded)! Import into Google Calendar, Apple Calendar or Outlook.');
  };

  // Print timetable
  const handlePrint = () => {
    window.print();
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Metric Highlights Strip */}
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
              {_ts('classes_this_week_cdb878')}
            </span>
            <div style={{ fontSize: '1.85rem', fontWeight: 800, lineHeight: 1.1, color: '#2563eb' }}>
              {totalClassesThisWeek}
            </div>
            <span className="text-xs text-secondary" style={{ display: 'block', marginTop: '4px' }}>
              {_ts('spread_across_5e2b77')} {weekdaysList.length} {_ts('weekdays_92b960')}
            </span>
          </div>
          <div className="kpi-icon-badge" style={{ width: '44px', height: '44px', borderRadius: '12px', background: 'linear-gradient(135deg, #2563eb 0%, #3b82f6 100%)', color: '#ffffff', boxShadow: '0 4px 12px rgba(37, 99, 235, 0.28)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
            <Calendar size={20} />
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
              {_ts('total_scheduled_time_af114d')}
            </span>
            <div style={{ fontSize: '1.85rem', fontWeight: 800, lineHeight: 1.1, color: '#059669' }}>
              {totalHoursText}
            </div>
            <span className="text-xs text-secondary" style={{ display: 'block', marginTop: '4px' }}>
              {_ts('weekly_dedicated_instructional_t_535b58')}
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
              {_ts('enrolled_cohort_02bfe8')}
            </span>
            <div style={{ fontSize: '1.25rem', fontWeight: 800, lineHeight: 1.2, color: '#db2777', marginTop: '2px' }}>
              {_ts('spring_2026_eng_cb710b')}
            </div>
            <span className="text-xs text-secondary" style={{ display: 'block', marginTop: '4px' }}>
              {_ts('batch_1_computer_science_20f181')}
            </span>
          </div>
          <div className="kpi-icon-badge" style={{ width: '44px', height: '44px', borderRadius: '12px', background: 'linear-gradient(135deg, #ec4899 0%, #db2777 100%)', color: '#ffffff', boxShadow: '0 4px 12px rgba(236, 72, 153, 0.28)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
            <Users size={20} />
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
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '4px' }}>
              <span className="text-xs font-semibold" style={{ color: '#5447ff', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                {_ts('live_broadcasting_cb8643')}
              </span>
              {liveCount > 0 && (
                <span className="ls-live-dot" style={{ width: '7px', height: '7px', borderRadius: '50%', background: '#ef4444' }} />
              )}
            </div>
            <div style={{ fontSize: '1.85rem', fontWeight: 800, lineHeight: 1.1, color: liveCount > 0 ? '#ef4444' : '#5447ff' }}>
              {liveCount}
            </div>
            <span className="text-xs text-secondary" style={{ display: 'block', marginTop: '4px' }}>
              {liveCount > 0 ? _ts('class_currently_in_session_32537b') : _ts('no_active_live_stream_bea807')}
            </span>
          </div>
          <div className="kpi-icon-badge" style={{ width: '44px', height: '44px', borderRadius: '12px', background: liveCount > 0 ? 'linear-gradient(135deg, #ef4444 0%, #f43f5e 100%)' : 'linear-gradient(135deg, #5447ff 0%, #8b5cf6 100%)', color: '#ffffff', boxShadow: liveCount > 0 ? '0 4px 12px rgba(239, 68, 68, 0.28)' : '0 4px 12px rgba(84, 71, 255, 0.28)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
            <Video size={20} />
          </div>
        </div>
      </div>

      {/* Control Toolbar */}
      <div
        className="card"
        style={{
          padding: '14px 18px',
          background: 'var(--bg-surface)',
          display: 'flex',
          flexDirection: 'column',
          gap: '12px',
          border: '1px solid var(--border-subtle)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
          {/* Week Date Navigator */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <button
              className="btn btn-secondary btn-sm"
              onClick={goToToday}
              style={{ fontWeight: 600, fontSize: '0.8rem', padding: '6px 14px' }}
            >
              {_ts('current_week_7a7b77')}
            </button>
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                background: 'var(--bg-card)',
                borderRadius: 'var(--radius-md)',
                border: '1px solid var(--border-subtle)',
                overflow: 'hidden',
              }}
            >
              <button
                className="btn btn-icon btn-sm"
                onClick={goToPrevWeek}
                title={_ts('previous_week_cb2c29')}
                style={{ border: 'none', background: 'transparent', padding: '6px 10px', borderRadius: 0 }}
              >
                <ChevronLeft size={16} />
              </button>
              <button
                className="btn btn-icon btn-sm"
                onClick={goToNextWeek}
                title={_ts('next_week_a6f718')}
                style={{ border: 'none', background: 'transparent', padding: '6px 10px', borderRadius: 0 }}
              >
                <ChevronRight size={16} />
              </button>
            </div>
            <span style={{ fontWeight: 800, fontSize: '0.92rem', color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <CalendarDays size={16} color="var(--primary)" />
              {weekRangeText}
            </span>
          </div>

          {/* Action Toolbar */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            {/* My Classes Only Toggle */}
            {(isStudent || isTrainer) && (
              <label
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '8px',
                  fontSize: '0.82rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                  padding: '6px 12px',
                  borderRadius: 'var(--radius-md)',
                  background: myClassesOnly ? 'rgba(99, 102, 241, 0.1)' : 'var(--bg-card)',
                  border: myClassesOnly ? '1px solid var(--primary)' : '1px solid var(--border-subtle)',
                  color: myClassesOnly ? 'var(--primary)' : 'var(--text-secondary)',
                }}
              >
                <input
                  type="checkbox"
                  checked={myClassesOnly}
                  onChange={(e) => setMyClassesOnly(e.target.checked)}
                  style={{ accentColor: 'var(--primary)', cursor: 'pointer' }}
                />
                <span>{_ts('my_classes_only_4ad40e')}</span>
              </label>
            )}

            {/* View Switcher: Week | Day | List */}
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
                className={`btn btn-sm ${timetableMode === 'week' ? 'btn-primary' : 'btn-ghost'}`}
                onClick={() => setTimetableMode('week')}
                style={{
                  padding: '5px 14px',
                  fontSize: '0.8rem',
                  fontWeight: 600,
                  color: timetableMode === 'week' ? '#ffffff' : 'var(--text-secondary)',
                }}
              >
                {_ts('week_view_d44552')}
              </button>
              <button
                className={`btn btn-sm ${timetableMode === 'day' ? 'btn-primary' : 'btn-ghost'}`}
                onClick={() => setTimetableMode('day')}
                style={{
                  padding: '5px 14px',
                  fontSize: '0.8rem',
                  fontWeight: 600,
                  color: timetableMode === 'day' ? '#ffffff' : 'var(--text-secondary)',
                }}
              >
                {_ts('day_03727a')}
              </button>
              <button
                className={`btn btn-sm ${timetableMode === 'list' ? 'btn-primary' : 'btn-ghost'}`}
                onClick={() => setTimetableMode('list')}
                style={{
                  padding: '5px 14px',
                  fontSize: '0.8rem',
                  fontWeight: 600,
                  color: timetableMode === 'list' ? '#ffffff' : 'var(--text-secondary)',
                }}
              >
                {_ts('agenda_list_0c75a4')}
              </button>
            </div>

            {/* Export & Print */}
            <button
              className="btn btn-secondary btn-sm"
              onClick={handleExportCalendar}
              title={_ts('export_calendar_file_to_sync_wit_16e9fc')}
              style={{ gap: '6px', fontSize: '0.8rem', color: 'var(--text-main)' }}
            >
              <Download size={14} /> {_ts('export_ics_b979a9')}
            </button>
            <button
              className="btn btn-secondary btn-sm"
              onClick={handlePrint}
              title={_ts('print_timetable_0c3f92')}
              style={{ padding: '6px 10px', color: 'var(--text-main)' }}
            >
              <Printer size={15} />
            </button>
          </div>
        </div>

        {/* Second Row: Search and Cohort Filter */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px', paddingTop: '4px', borderTop: '1px solid var(--border-subtle)' }}>
          <div style={{ position: 'relative', flex: '1 1 240px', maxWidth: '380px' }}>
            <Search
              size={14}
              style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }}
            />
            <input
              type="text"
              className="input"
              placeholder={_ts('search_by_class_name_course_or_i_0ead5b')}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{ paddingLeft: '32px', height: '36px', fontSize: '0.82rem', width: '100%' }}
            />
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <select
              className="input"
              value={selectedCohort}
              onChange={(e) => setSelectedCohort(e.target.value)}
              style={{ height: '36px', fontSize: '0.82rem', width: 'auto' }}
            >
              <option value="all">{_ts('all_cohorts_batches_f2ea58')}</option>
              {cohorts.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
              <option value="Spring 2026 Engineering">{_ts('spring_2026_engineering_3bf29c')}</option>
              <option value="Summer 2026 Cloud">{_ts('summer_2026_cloud_c3ad45')}</option>
              <option value="Fall 2026 Data Science">{_ts('fall_2026_data_science_e6b8ec')}</option>
            </select>

            {(searchQuery.trim() !== '' || selectedCohort !== 'all' || !myClassesOnly) && (
              <button
                className="btn btn-ghost btn-sm"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedCohort('all');
                  setMyClassesOnly(true);
                }}
                style={{ fontSize: '0.78rem' }}
              >
                {_ts('reset_filters_937d34')}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* TIMETABLE CONTENT */}
      {uniqueSessions.length === 0 ? (
        <div className="card" style={{ padding: '48px 24px', textAlign: 'center', background: 'var(--bg-surface)' }}>
          <Calendar size={48} color="var(--text-muted)" style={{ margin: '0 auto 16px' }} />
          <h3 style={{ margin: '0 0 8px 0', fontSize: '1.2rem', fontWeight: 700 }}>{_ts('no_timetable_classes_found_e5a70f')}</h3>
          <p className="text-secondary text-sm" style={{ maxWidth: '460px', margin: '0 auto 20px' }}>
            {_ts('no_scheduled_classes_match_your__4aaca6')}
          </p>
          <div style={{ display: 'flex', justifyContent: 'center', gap: '10px' }}>
            <button
              className="btn btn-secondary btn-sm"
              onClick={() => {
                setSearchQuery('');
                setSelectedCohort('all');
                setMyClassesOnly(false);
              }}
            >
              {_ts('show_all_cohort_classes_cfe700')}
            </button>
            {(isAdmin || isTrainer) && onOpenScheduleModal && (
              <button className="btn btn-primary btn-sm" onClick={onOpenScheduleModal}>
                <Plus size={14} /> {_ts('schedule_a_class_65678d')}
              </button>
            )}
          </div>
        </div>
      ) : (
        <>
          {/* WEEK GRID VIEW */}
          {timetableMode === 'week' && (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: `repeat(${weekdaysList.length}, minmax(210px, 1fr))`,
                gap: '14px',
                alignItems: 'stretch',
                overflowX: 'auto',
                paddingBottom: '12px',
              }}
            >
              {weeklySchedule.map((dayPlan, dayIdx) => {
                const dayDate = weekDates[dayIdx];
                const isToday = dayDate
                  ? dayDate.toDateString() === new Date().toDateString()
                  : false;

                return (
                  <div
                    key={dayPlan.day}
                    className="card"
                    style={{
                      padding: '14px',
                      background: 'var(--bg-surface)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '12px',
                      minHeight: '380px',
                      height: '520px',
                      minWidth: 0,
                      overflow: 'hidden',
                      border: isToday ? '1.5px solid var(--primary)' : '1px solid var(--border-subtle)',
                      boxShadow: isToday ? '0 0 16px var(--primary-glow)' : 'var(--shadow-sm)',
                      borderRadius: 'var(--radius-lg)',
                    }}
                  >
                    {/* Day Column Header */}
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        borderBottom: isToday ? '2px solid var(--primary)' : '1px solid var(--border-subtle)',
                        paddingBottom: '10px',
                      }}
                    >
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <span style={{ fontWeight: 800, fontSize: '1rem', color: isToday ? 'var(--primary)' : 'var(--text-main)' }}>
                            {dayPlan.day}
                          </span>
                          {isToday && (
                            <span
                              style={{
                                background: 'var(--primary)',
                                color: '#ffffff',
                                fontSize: '0.65rem',
                                fontWeight: 800,
                                padding: '1px 6px',
                                borderRadius: '10px',
                              }}
                            >
                              {_ts('today_03219b')}
                            </span>
                          )}
                        </div>
                        {dayDate && (
                          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '2px', fontWeight: 500 }}>
                            {dayDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                          </div>
                        )}
                      </div>
                      <span
                        className="badge badge-secondary"
                        style={{ fontSize: '0.7rem', fontWeight: 800 }}
                      >
                        {dayPlan.slots.length} {dayPlan.slots.length === 1 ? 'class' : 'classes'}
                      </span>
                    </div>

                    {/* Classes in Day */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', flex: 1, overflowY: 'auto', paddingRight: '4px', minHeight: 0 }}>
                      {dayPlan.slots.length === 0 ? (
                        <div
                          style={{
                            padding: '36px 12px',
                            textAlign: 'center',
                            color: 'var(--text-secondary)',
                            fontSize: '0.8rem',
                            border: '1px dashed var(--border-subtle)',
                            borderRadius: '8px',
                            background: 'var(--bg-card)',
                          }}
                        >
                          {_ts('no_classes_scheduled_fba357')}
                        </div>
                      ) : (
                        dayPlan.slots.map((slot) => {
                          const courseColor = getCourseColor(slot.rawSession.courseId, slot.title);
                          const isLive = slot.rawSession.status === 'live';

                          return (
                            <div
                              key={slot.id}
                              onClick={() => onSelectSession(slot.rawSession)}
                              style={{
                                padding: '12px',
                                background: 'var(--bg-card)',
                                border: isLive ? '1.5px solid #F232A9' : '1px solid var(--border-subtle)',
                                borderLeft: `5px solid ${courseColor}`,
                                borderRadius: '8px',
                                display: 'flex',
                                flexDirection: 'column',
                                gap: '8px',
                                cursor: 'pointer',
                                transition: 'transform 0.15s ease, box-shadow 0.15s ease',
                                position: 'relative',
                              }}
                              onMouseEnter={(e) => {
                                e.currentTarget.style.transform = 'translateY(-2px)';
                                e.currentTarget.style.boxShadow = 'var(--shadow-md)';
                              }}
                              onMouseLeave={(e) => {
                                e.currentTarget.style.transform = 'translateY(0)';
                                e.currentTarget.style.boxShadow = 'none';
                              }}
                            >
                              {/* Time & Status */}
                              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
                                <span
                                  style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '4px',
                                    fontSize: '0.74rem',
                                    fontWeight: 700,
                                    color: 'var(--sky-blue)',
                                  }}
                                >
                                  <Clock size={12} />
                                  {slot.time}
                                </span>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                                  {isLive && (
                                    <span
                                      className="badge badge-active"
                                      style={{ background: '#F232A9', color: '#fff', fontSize: '0.62rem', padding: '1px 5px', fontWeight: 800 }}
                                    >
                                      {_ts('live_now_ef155c')}
                                    </span>
                                  )}
                                  {!isStudent && onEditSession && (
                                    <button
                                      type="button"
                                      title={_ts('edit_reschedule_period_a410af')}
                                      aria-label={_ts('edit_reschedule_period_a410af')}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        onEditSession(slot.rawSession);
                                      }}
                                      style={{
                                        border: '1px solid var(--border-subtle)',
                                        background: 'var(--bg-surface)',
                                        color: 'var(--text-secondary)',
                                        borderRadius: '6px',
                                        padding: '3px 6px',
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '3px',
                                        fontSize: '0.68rem',
                                        fontWeight: 600,
                                        cursor: 'pointer',
                                      }}
                                    >
                                      <Edit2 size={11} /> {_ts('edit_7dce12')}
                                    </button>
                                  )}
                                </div>
                              </div>

                              {/* Title */}
                              <div
                                style={{
                                  fontWeight: 800,
                                  fontSize: '0.86rem',
                                  color: 'var(--text-main)',
                                  lineHeight: 1.35,
                                  overflowWrap: 'anywhere',
                                  wordBreak: 'break-word',
                                }}
                              >
                                {slot.title}
                              </div>

                              {/* Course */}
                              <div
                                style={{
                                  fontSize: '0.72rem',
                                  color: 'var(--text-secondary)',
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: '4px',
                                }}
                              >
                                <BookOpen size={11} color="var(--primary)" />
                                <span style={{ textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap' }}>
                                  {slot.rawSession.courseTitle || useCourseStore.getState().courses.find((c) => c.id === slot.rawSession.courseId)?.title || 'Core Subject'}
                                </span>
                              </div>

                              {/* Instructor & Location */}
                              <div
                                style={{
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'space-between',
                                  flexWrap: 'wrap',
                                  gap: '6px',
                                  paddingTop: '6px',
                                  borderTop: '1px solid var(--border-subtle)',
                                  fontSize: '0.72rem',
                                  color: 'var(--text-secondary)',
                                }}
                              >
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', minWidth: 0, maxWidth: '100%' }}>
                                  <UserCheck size={11} color="var(--sky-blue)" style={{ flexShrink: 0 }} />
                                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{slot.faculty}</span>
                                </span>
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontWeight: 600 }}>
                                  {slot.rawSession.meetingUrl ? (
                                    <span style={{ color: '#10b981', display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                                      <GoogleMeetIcon size={11} /> {_ts('google_meet_8ecf06', 'Jitsi Meet').replace(/Google Meet/gi, 'Jitsi Meet')}
                                    </span>
                                  ) : (
                                    <span>{slot.room}</span>
                                  )}
                                </span>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* DAY AGENDA VIEW */}
          {timetableMode === 'day' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              {/* Day Selector Tabs */}
              <div style={{ display: 'flex', gap: '8px', overflowX: 'auto', paddingBottom: '4px' }}>
                {weekdaysList.map((dayName, idx) => {
                  const dateObj = weekDates[idx] || weekDates[0];
                  const isSelected = selectedDayIndex === idx;
                  const dayClasses = uniqueSessions.filter((s) => getSessionWeekday(s) === dayName);

                  return (
                    <button
                      key={dayName}
                      onClick={() => setSelectedDayIndex(idx)}
                      className={`btn ${isSelected ? 'btn-primary' : 'btn-secondary'}`}
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        gap: '2px',
                        padding: '10px 18px',
                        borderRadius: 'var(--radius-md)',
                        minWidth: '130px',
                      }}
                    >
                      <span style={{ fontSize: '0.74rem', fontWeight: 600, opacity: isSelected ? 0.95 : 0.75 }}>
                        {dayName.slice(0, 3)}, {dateObj.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                      </span>
                      <span style={{ fontSize: '0.9rem', fontWeight: 800 }}>
                        {dayClasses.length} {dayClasses.length === 1 ? 'class' : 'classes'}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Day Agenda Slots */}
              {(() => {
                const activeDayName = weekdaysList[selectedDayIndex] || weekdaysList[0];
                const daySlots = uniqueSessions
                  .filter((s) => getSessionWeekday(s) === activeDayName)
                  .sort((a, b) => (a.startTime || '').localeCompare(b.startTime || ''));

                if (daySlots.length === 0) {
                  return (
                    <div className="card" style={{ padding: '40px', textAlign: 'center', background: 'var(--bg-surface)' }}>
                      <Clock size={36} color="var(--text-muted)" style={{ margin: '0 auto 12px' }} />
                      <h4 style={{ margin: '0 0 6px', fontSize: '1rem', fontWeight: 700 }}>
                        {_ts('no_classes_scheduled_for_cad086')} {activeDayName}
                      </h4>
                      <p className="text-secondary text-xs" style={{ margin: 0 }}>
                        {_ts('take_time_to_review_recorded_cla_a0803e')}
                      </p>
                    </div>
                  );
                }

                return (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    {daySlots.map((s) => {
                      const courseColor = getCourseColor(s.courseId, s.title);
                      const isLive = s.status === 'live';

                      return (
                        <div
                          key={s.id}
                          onClick={() => onSelectSession(s)}
                          className="card"
                          style={{
                            padding: '16px 20px',
                            background: 'var(--bg-surface)',
                            border: isLive ? '1.5px solid #ef4444' : '1px solid var(--border-subtle)',
                            borderLeft: `5px solid ${courseColor}`,
                            borderRadius: 'var(--radius-md)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            flexWrap: 'wrap',
                            gap: '16px',
                            cursor: 'pointer',
                            transition: 'var(--transition)',
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: '20px', flexWrap: 'wrap' }}>
                            {/* Time Block */}
                            <div style={{ minWidth: '130px' }}>
                              <span style={{ fontSize: '0.92rem', fontWeight: 800, color: 'var(--primary)', display: 'flex', alignItems: 'center', gap: '5px' }}>
                                <Clock size={15} />
                                {s.startTime && s.endTime ? `${s.startTime} - ${s.endTime}` : s.startTime || 'TBA'}
                              </span>
                              <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)', display: 'block', marginTop: '2px' }}>
                                {s.durationMinutes || s.duration || 60} {_ts('mins_lecture_f308f8')}
                              </span>
                            </div>

                            {/* Details */}
                            <div>
                              <div style={{ fontWeight: 800, fontSize: '1.05rem', color: 'var(--text-main)', marginBottom: '4px' }}>
                                {s.title}
                              </div>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap', fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                                <span>
                                  <strong>{_ts('course_a3ba97')}</strong> {s.courseTitle || useCourseStore.getState().courses.find((c) => c.id === s.courseId)?.title || 'General Curriculum'}
                                </span>
                                <span>•</span>
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                  <UserCheck size={12} color="var(--primary)" />
                                  {s.instructorName || 'Faculty Trainer'}
                                </span>
                                <span>•</span>
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                  {s.meetingUrl ? <GoogleMeetIcon size={12} /> : <Building2 size={12} />}
                                  {s.room || (s.meetingUrl ? 'Jitsi Meet' : 'Campus Hall')}
                                </span>
                              </div>
                            </div>
                          </div>

                          {/* Action Button */}
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }} onClick={(e) => e.stopPropagation()}>
                            {!isStudent && onEditSession && (
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onEditSession(s);
                                }}
                                style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                              >
                                <Edit2 size={12} /> {_ts('edit_7dce12')}
                              </button>
                            )}
                            {s.meetingUrl ? (
                              <GoogleMeetJoinButton
                                sessionId={s.id}
                                meetingUrl={s.meetingUrl || s.joinLink}
                                isHost={Boolean(user?.id) && s.createdBy === user?.id}
                                label={user?.id && s.createdBy === user.id ? _ts('join_as_host_a5905b') : isLive ? 'Join with Jitsi Meet' : 'Open Jitsi Meet'}
                                size="sm"
                              />
                            ) : (
                              <button
                                className="btn btn-secondary btn-sm"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onSelectSession(s);
                                }}
                              >
                                {_ts('class_details_530dcb')}
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })()}
            </div>
          )}

          {/* AGENDA LIST VIEW */}
          {timetableMode === 'list' && (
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
                      <th style={{ padding: '12px 16px', fontWeight: 700, color: 'var(--text-secondary)' }}>{_ts('day_time_7aa2bb')}</th>
                      <th style={{ padding: '12px 16px', fontWeight: 700, color: 'var(--text-secondary)' }}>{_ts('subject_class_title_4fb466')}</th>
                      <th style={{ padding: '12px 16px', fontWeight: 700, color: 'var(--text-secondary)' }}>{_ts('course_3730c9')}</th>
                      <th style={{ padding: '12px 16px', fontWeight: 700, color: 'var(--text-secondary)' }}>{_ts('instructor_07f8bc')}</th>
                      <th style={{ padding: '12px 16px', fontWeight: 700, color: 'var(--text-secondary)' }}>{_ts('room_virtual_297af4')}</th>
                      <th style={{ padding: '12px 16px', fontWeight: 700, color: 'var(--text-secondary)' }}>{_ts('status_ec53a8')}</th>
                      <th style={{ padding: '12px 16px', fontWeight: 700, color: 'var(--text-secondary)', textAlign: 'right' }}>{_ts('actions_06df33')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {uniqueSessions.map((s) => {
                      const dayName = getSessionWeekday(s);
                      const isLive = s.status === 'live';

                      return (
                        <tr
                          key={s.id}
                          onClick={() => onSelectSession(s)}
                          style={{
                            borderBottom: '1px solid var(--border-subtle)',
                            cursor: 'pointer',
                            transition: 'background 0.15s',
                          }}
                          onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--bg-card)')}
                          onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
                        >
                          <td style={{ padding: '14px 16px', fontWeight: 700, color: 'var(--primary)' }}>
                            <div>{dayName}</div>
                            <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', fontWeight: 500 }}>
                              {s.startTime && s.endTime ? `${s.startTime} - ${s.endTime}` : s.startTime || 'TBA'}
                            </div>
                          </td>
                          <td style={{ padding: '14px 16px', fontWeight: 800, color: 'var(--text-main)' }}>
                            {s.title}
                          </td>
                          <td style={{ padding: '14px 16px', color: 'var(--text-secondary)' }}>
                            {s.courseTitle || useCourseStore.getState().courses.find((c) => c.id === s.courseId)?.title || 'General Curriculum'}
                          </td>
                          <td style={{ padding: '14px 16px', color: 'var(--text-main)' }}>
                            {s.instructorName || 'Faculty Trainer'}
                          </td>
                          <td style={{ padding: '14px 16px' }}>
                            {s.meetingUrl ? (
                              <span style={{ color: '#10b981', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                                <GoogleMeetIcon size={13} /> {_ts('google_meet_8ecf06', 'Jitsi Meet').replace(/Google Meet/gi, 'Jitsi Meet')}
                              </span>
                            ) : (
                              <span>{s.room || 'Campus Hall'}</span>
                            )}
                          </td>
                          <td style={{ padding: '14px 16px' }}>
                            {isLive ? (
                              <span className="badge badge-active" style={{ background: '#ef4444', color: '#fff', fontSize: '0.7rem' }}>
                                {_ts('live_now_e6f783')}
                              </span>
                            ) : s.status === 'ended' ? (
                              <span className="badge badge-secondary" style={{ fontSize: '0.7rem' }}>{_ts('completed_07ca50')}</span>
                            ) : (
                              <span className="badge badge-published" style={{ fontSize: '0.7rem' }}>{_ts('scheduled_2b7dab')}</span>
                            )}
                          </td>
                          <td style={{ padding: '14px 16px', textAlign: 'right' }} onClick={(e) => e.stopPropagation()}>
                            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                              {!isStudent && onEditSession && (
                                <button
                                  type="button"
                                  className="btn btn-secondary btn-sm"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onEditSession(s);
                                  }}
                                  style={{ padding: '4px 9px', fontSize: '0.75rem', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                                >
                                  <Edit2 size={12} /> {_ts('edit_7dce12')}
                                </button>
                              )}
                              {s.meetingUrl ? (
                                <GoogleMeetJoinButton
                                  sessionId={s.id}
                                  meetingUrl={s.meetingUrl || s.joinLink}
                                  isHost={Boolean(user?.id) && s.createdBy === user?.id}
                                  label={user?.id && s.createdBy === user.id ? _ts('join_as_host_a5905b') : isLive ? 'Join' : 'Meet'}
                                  size="sm"
                                />
                              ) : (
                                <button
                                  className="btn btn-secondary btn-sm"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onSelectSession(s);
                                  }}
                                  style={{ padding: '4px 10px', fontSize: '0.75rem' }}
                                >
                                  {_ts('view_4351cf')}
                                </button>
                              )}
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
        </>
      )}
    </div>
  );
};
