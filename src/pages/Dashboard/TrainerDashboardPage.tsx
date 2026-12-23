import React, { useState, useMemo, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuthStore } from '../../lib/store';
import { useCourseStore } from '../../lib/courseStore';
import { useLiveSessionStore } from '../../lib/liveSessionStore';
import { useCohortStore } from '../../lib/cohortStore';
import { useAssessmentStore } from '../../lib/assessmentStore';
import { GradingTask } from '../../types';
import {
  BookOpen,
  UsersRound,
  Users,
  PenTool,
  Video,
  Calendar,
  RotateCcw,
  Sparkles,
  CheckCircle2,
  Clock,
  ArrowRight,
  GraduationCap,
  FileCheck,
  Award,
  AlertCircle
} from 'lucide-react';
import { GoogleMeetIcon } from '../../components/GoogleMeet';
import { AnimatedCounter } from '../../components/AnimatedCounter';
import { useTranslation } from 'react-i18next';

// ============================================================================
// Types & Helper Functions
// ============================================================================

type DateFilterOption = 'all' | 'today' | '7days' | '30days' | 'custom';

interface ActivityItem {
  id: string;
  title: string;
  description: string;
  courseName: string;
  courseId: string;
  timestamp: string;
  rawDate: string;
  type: 'submission' | 'ai_grade' | 'live_session' | 'completion' | 'progress' | 'announcement';
  linkUrl: string;
  statusBadge: string;
  statusVariant: 'success' | 'warning' | 'info' | 'primary';
}

const getCourseGlyph = (category?: string, title?: string): { glyph: string; gradient: string } => {
  const t = (title || '').toLowerCase();
  const c = (category || '').toLowerCase();

  if (t.includes('react') || c.includes('react')) {
    return { glyph: 'REACT', gradient: 'linear-gradient(135deg, #0f172a 0%, #1e293b 50%, #0284c7 100%)' };
  }
  if (t.includes('typescript') || c.includes('typescript')) {
    return { glyph: 'TS', gradient: 'linear-gradient(135deg, #1e1b4b 0%, #312e81 50%, #4338ca 100%)' };
  }
  if (t.includes('python') || c.includes('data')) {
    return { glyph: 'PY', gradient: 'linear-gradient(135deg, #064e3b 0%, #065f46 50%, #059669 100%)' };
  }
  if (t.includes('javascript') || c.includes('web')) {
    return { glyph: 'JS', gradient: 'linear-gradient(135deg, #18181b 0%, #27272a 50%, #d97706 100%)' };
  }
  return { glyph: 'LMS', gradient: 'linear-gradient(135deg, #1e1b4b 0%, #3730a3 50%, #4f46e5 100%)' };
};

// Live reference time for accurate date range filtering
const REFERENCE_TIME = Date.now();

const isDateWithinRange = (
  dateStr: string | undefined,
  range: DateFilterOption,
  customStart?: string,
  customEnd?: string
): boolean => {
  if (range === 'all') return true;
  if (!dateStr) return true;

  const itemTime = new Date(dateStr).getTime();
  if (isNaN(itemTime)) return true;

  const itemDateDay = new Date(itemTime).toISOString().slice(0, 10);
  const refDateDay = new Date(REFERENCE_TIME).toISOString().slice(0, 10);

  if (range === 'today') {
    const diffHours = Math.abs(itemTime - REFERENCE_TIME) / (1000 * 60 * 60);
    return itemDateDay === refDateDay || diffHours <= 24;
  }
  if (range === '7days') {
    const diffDays = Math.abs(itemTime - REFERENCE_TIME) / (1000 * 60 * 60 * 24);
    return diffDays <= 7;
  }
  if (range === '30days') {
    const diffDays = Math.abs(itemTime - REFERENCE_TIME) / (1000 * 60 * 60 * 24);
    return diffDays <= 30;
  }
  if (range === 'custom') {
    if (customStart && itemDateDay < customStart) return false;
    if (customEnd && itemDateDay > customEnd) return false;
    return true;
  }
  return true;
};

// ============================================================================
// Trainer Dashboard Component
// ============================================================================

export const TrainerDashboardPage: React.FC = () => {
  const { t: _ts } = useTranslation('screens');
  const { user } = useAuthStore();
  const allCourses = useCourseStore((s) => s.courses);
  const fetchCourses = useCourseStore((s) => s.fetchCourses);
  const storeSessions = useLiveSessionStore((s) => s.sessions);
  const fetchSessions = useLiveSessionStore((s) => s.fetchSessions);
  const { cohorts, fetchCohorts } = useCohortStore();
  const { assessments: storeAssessments, fetchAssessments } = useAssessmentStore();

  useEffect(() => {
    const refreshAll = () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      fetchCourses(true).catch(() => {});
      fetchSessions().catch(() => {});
      fetchCohorts();
      fetchAssessments();
    };

    refreshAll();
    window.addEventListener('focus', refreshAll);
    document.addEventListener('visibilitychange', refreshAll);
    const intervalId = window.setInterval(refreshAll, 30000);
    return () => {
      window.removeEventListener('focus', refreshAll);
      document.removeEventListener('visibilitychange', refreshAll);
      window.clearInterval(intervalId);
    };
  }, [fetchCourses, fetchSessions, fetchCohorts, fetchAssessments]);

  const trainerId = user?.id || 'u-004';
  const trainerName = user?.displayName || (user?.firstName ? `${user.firstName} ${user.lastName || ''}`.trim() : 'Dr. James Wilson');

  // --- Filter State ---
  const [selectedCourse, setSelectedCourse] = useState<string>('all');
  const [selectedCohort, setSelectedCohort] = useState<string>('all');
  const [dateRange, setDateRange] = useState<DateFilterOption>('all');
  const [customStartDate, setCustomStartDate] = useState<string>('');
  const [customEndDate, setCustomEndDate] = useState<string>('');

  const isFiltered =
    selectedCourse !== 'all' ||
    selectedCohort !== 'all' ||
    dateRange !== 'all' ||
    customStartDate !== '' ||
    customEndDate !== '';

  const handleResetFilters = () => {
    setSelectedCourse('all');
    setSelectedCohort('all');
    setDateRange('all');
    setCustomStartDate('');
    setCustomEndDate('');
  };

  // --- 1. Authorized Cohorts / Classes for this Trainer ---
  const assignedCohorts = useMemo(() => {
    const tId = user?.id || 'u-004';
    const tEmail = user?.email?.toLowerCase() || '';
    const tName = user?.displayName?.toLowerCase() || '';

    return cohorts.filter((c) => {
      const hasTrainerId = Boolean((c.instructors && c.instructors.includes(tId)) ||
                           (c.instructorIds && c.instructorIds.includes(tId)));
      const hasTrainerEmail = Boolean(tEmail && (
        (c.instructors && c.instructors.some((i: string) => i.toLowerCase() === tEmail)) ||
        (c.instructorIds && c.instructorIds.some((i: string) => i.toLowerCase() === tEmail))
      ));
      const hasTrainerName = Boolean(tName && (
        (c.instructors && c.instructors.some((i: string) => i.toLowerCase() === tName)) ||
        (c.instructorIds && c.instructorIds.some((i: string) => i.toLowerCase() === tName))
      ));
      const isDefaultDemo = (!user?.id || user?.id === 'u-004' || tEmail === 'trainer@lms.demo') &&
                            (c.id === 'coh-001' || c.id === 'coh-002');

      return hasTrainerId || hasTrainerEmail || hasTrainerName || isDefaultDemo;
    });
  }, [cohorts, user]);

  const assignedCohortIds = useMemo(() => new Set(assignedCohorts.map((c) => c.id)), [assignedCohorts]);

  // --- 2. Authorized Courses for this Trainer ---
  const assignedCourses = useMemo(() => {
    const tId = user?.id || 'u-004';
    const tEmail = user?.email?.toLowerCase() || '';
    const cohortCourseIds = new Set(assignedCohorts.map(c => c.courseId).filter(Boolean));

    return allCourses.filter((c) => {
      const isInstructor = (c.instructors && c.instructors.includes(tId)) ||
                           (tEmail && c.instructors?.some((i: string) => i.toLowerCase() === tEmail));
      const isCreator = c.createdBy === tId;
      const isEligible = user?.eligibleCourseIds?.includes(c.id);
      const isFromCohort = cohortCourseIds.has(c.id);
      const isDefaultDemo = (!user?.id || user?.id === 'u-004' || tEmail === 'trainer@lms.demo') &&
                            ['crs-001', 'crs-002', 'crs-004'].includes(c.id);

      return isInstructor || isCreator || isEligible || isFromCohort || isDefaultDemo;
    });
  }, [allCourses, assignedCohorts, user]);

  const assignedCourseIds = useMemo(() => new Set(assignedCourses.map((c) => c.id)), [assignedCourses]);

  // --- 3. Filtered Courses ---
  const filteredCourses = useMemo(() => {
    if (selectedCourse !== 'all') {
      return assignedCourses.filter((c) => c.id === selectedCourse);
    }
    if (selectedCohort !== 'all') {
      const cohort = assignedCohorts.find((co) => co.id === selectedCohort);
      if (cohort?.courseId) {
        return assignedCourses.filter((c) => c.id === cohort.courseId);
      }
    }
    return assignedCourses;
  }, [assignedCourses, selectedCourse, selectedCohort, assignedCohorts]);

  // --- 4. Filtered Cohorts ---
  const filteredCohorts = useMemo(() => {
    let result = assignedCohorts;
    if (selectedCohort !== 'all') {
      result = result.filter((c) => c.id === selectedCohort);
    }
    if (selectedCourse !== 'all') {
      result = result.filter((c) => c.courseId === selectedCourse);
    }
    return result;
  }, [assignedCohorts, selectedCohort, selectedCourse]);

  // --- 5. Teaching Schedule & Live Sessions ---
  const rawSessions = storeSessions || [];
  const trainerSessions = useMemo(() => {
    return rawSessions.filter((s) =>
      s.instructorId === trainerId ||
      (s.courseId && assignedCourseIds.has(s.courseId)) ||
      (s.cohortId && assignedCohortIds.has(s.cohortId))
    );
  }, [rawSessions, trainerId, assignedCourseIds, assignedCohortIds]);

  const filteredSessions = useMemo(() => {
    return trainerSessions.filter((s) => {
      if (selectedCourse !== 'all' && s.courseId !== selectedCourse) return false;
      if (selectedCohort !== 'all' && s.cohortId !== selectedCohort) return false;
      const sessionDate = s.date || s.createdAt;
      return isDateWithinRange(sessionDate, dateRange, customStartDate, customEndDate);
    });
  }, [trainerSessions, selectedCourse, selectedCohort, dateRange, customStartDate, customEndDate]);

  // --- 6. Pending Grading Queue ---
  const trainerGradingTasks: GradingTask[] = [];
  const filteredGradingTasks: GradingTask[] = [];

  // --- 7. Assessment Deadlines ---
  const trainerAssessments = useMemo(() => {
    return (storeAssessments || []).filter((a) => a.courseId && assignedCourseIds.has(a.courseId));
  }, [storeAssessments, assignedCourseIds]);

  const filteredAssessments = useMemo(() => {
    const list = trainerAssessments.filter((a) => {
      if (selectedCourse !== 'all' && a.courseId !== selectedCourse) return false;
      if (selectedCohort !== 'all') {
        const cohort = assignedCohorts.find((c) => c.id === selectedCohort);
        if (cohort && a.courseId !== cohort.courseId) return false;
      }
      const deadlineDate = a.availabilityEnd || a.createdAt;
      return isDateWithinRange(deadlineDate, dateRange, customStartDate, customEndDate);
    });

    // Sort by nearest deadline
    return [...list].sort((a, b) => {
      const dateA = new Date(a.availabilityEnd || '2026-12-31').getTime();
      const dateB = new Date(b.availabilityEnd || '2026-12-31').getTime();
      return dateA - dateB;
    });
  }, [trainerAssessments, selectedCourse, selectedCohort, assignedCohorts, dateRange, customStartDate, customEndDate]);

  // --- 8. Recent Course Activity Feed (Derived from Trainer's Real Scoped Data) ---
  const trainerActivities: ActivityItem[] = useMemo(() => {
    const items: ActivityItem[] = [];

    filteredSessions.forEach((s) => {
      const rawDate = s.updatedAt || s.createdAt || s.date || new Date().toISOString();
      const courseTitle = assignedCourses.find((c) => c.id === s.courseId)?.title || 'Live Class';
      items.push({
        id: `act-sess-${s.id}`,
        title: s.title || 'Live Session',
        description: `${s.status === 'live' ? 'Live now' : s.status === 'ended' ? 'Session completed' : 'Scheduled'} • ${s.date || ''} ${s.startTime || ''}`.trim(),
        courseName: courseTitle,
        courseId: s.courseId || '',
        timestamp: s.date || new Date(rawDate).toLocaleDateString(),
        rawDate,
        type: 'live_session',
        linkUrl: '/live-sessions',
        statusBadge: s.status === 'live' ? 'Live' : s.status === 'ended' ? 'Completed' : 'Live Class',
        statusVariant: s.status === 'live' ? 'warning' : s.status === 'ended' ? 'success' : 'info',
      });
    });

    filteredAssessments.forEach((a) => {
      const rawDate = a.updatedAt || a.createdAt || a.availabilityEnd || new Date().toISOString();
      const courseTitle = assignedCourses.find((c) => c.id === a.courseId)?.title || 'Assigned Course';
      items.push({
        id: `act-assess-${a.id}`,
        title: a.title || 'Assessment',
        description: a.availabilityEnd
          ? `Deadline: ${new Date(a.availabilityEnd).toLocaleDateString()}`
          : 'Assessment active for assigned learners',
        courseName: courseTitle,
        courseId: a.courseId || '',
        timestamp: new Date(rawDate).toLocaleDateString(),
        rawDate,
        type: 'completion',
        linkUrl: '/assessments',
        statusBadge: 'Assessment',
        statusVariant: 'primary',
      });
    });

    filteredCourses.forEach((c) => {
      const rawDate = c.updatedAt || c.createdAt || new Date().toISOString();
      items.push({
        id: `act-course-${c.id}`,
        title: c.title,
        description: `${c.enrolledLearners || c.learnerCount || 0} enrolled learners`,
        courseName: c.title,
        courseId: c.id,
        timestamp: new Date(rawDate).toLocaleDateString(),
        rawDate,
        type: 'progress',
        linkUrl: '/courses',
        statusBadge: 'Course',
        statusVariant: 'primary',
      });
    });

    return items
      .sort((a, b) => new Date(b.rawDate).getTime() - new Date(a.rawDate).getTime())
      .slice(0, 6);
  }, [filteredSessions, filteredAssessments, filteredCourses, assignedCourses]);

  const filteredActivities = useMemo(() => {
    return trainerActivities.filter((act) => {
      if (selectedCourse !== 'all' && act.courseId !== selectedCourse) return false;
      return isDateWithinRange(act.rawDate, dateRange, customStartDate, customEndDate);
    });
  }, [trainerActivities, selectedCourse, dateRange, customStartDate, customEndDate]);

  // --- 9. Summary Counts for KPI Cards ---
  const totalStudentsEnrolled = useMemo(() => {
    const studentIds = new Set<string>();
    filteredCohorts.forEach((c) => {
      (c.studentIds || []).forEach((id) => studentIds.add(id));
    });
    return studentIds.size > 0 ? studentIds.size : filteredCohorts.reduce((sum, c) => sum + (c.learnerCount || 0), 0) || 0;
  }, [filteredCohorts]);

  const upcomingSessionsCount = useMemo(() => {
    return filteredSessions.filter((s) => s.status === 'scheduled' || s.status === 'live').length;
  }, [filteredSessions]);

  return (
    <div className="trainer-dashboard-container">
      {/* ================================================================= */}
      {/* 0. SIGNATURE HERO BANNER (Official Gradient Flow)                 */}
      {/* ================================================================= */}
      <div
        style={{
          background: 'linear-gradient(90deg, #F232A9 0%, #EC4899 22%, #818CF8 65%, #2563EB 100%)',
          borderRadius: '16px',
          padding: '24px 28px',
          color: '#FFFFFF',
          boxShadow: '0 10px 30px -5px rgba(236, 72, 153, 0.32), 0 6px 16px -4px rgba(37, 99, 235, 0.28)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '16px',
          marginBottom: '20px',
        }}
      >
        <div>
          <h1
            style={{
              fontSize: '1.9rem',
              fontWeight: 800,
              margin: '0 0 4px 0',
              letterSpacing: '-0.02em',
              color: '#FFFFFF',
            }}
          >
            {_ts('trainer_dashboard_1d70af')}
          </h1>
          <p
            style={{
              margin: 0,
              fontSize: '0.88rem',
              color: 'rgba(255, 255, 255, 0.94)',
              fontWeight: 500,
            }}
          >
            {_ts('welcome_back_a6b205')} {trainerName} {_ts('bull_manage_student_cohorts_live_940bf3')}
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <Link
            to="/assessments"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              padding: '9px 18px',
              borderRadius: '9999px',
              background: 'rgba(255, 255, 255, 0.18)',
              border: '1px solid rgba(255, 255, 255, 0.45)',
              color: '#FFFFFF',
              fontSize: '0.84rem',
              fontWeight: 600,
              textDecoration: 'none',
              backdropFilter: 'blur(8px)',
            }}
          >
            {_ts('new_assessment_1959d2')}
          </Link>
          <Link
            to="/courses"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              padding: '9px 18px',
              borderRadius: '9999px',
              background: '#FFFFFF',
              color: '#1D4ED8',
              fontSize: '0.84rem',
              fontWeight: 700,
              textDecoration: 'none',
              boxShadow: '0 4px 14px rgba(0, 0, 0, 0.15)',
            }}
          >
            <BookOpen size={14} color="#1D4ED8" /> {_ts('course_catalog_4d0662')}
          </Link>
        </div>
      </div>

      {/* ================================================================= */}
      {/* 1. TOP HEADER & COMPACT RESPONSIVE FILTER BAR                     */}
      {/* ================================================================= */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '14px',
          width: '100%',
          minWidth: 0,
        }}
      >
        <div style={{ minWidth: 0, flex: '1 1 auto' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px', flexWrap: 'wrap' }}>
            <span
              className="badge badge-primary"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontWeight: 600 }}
            >
              <GraduationCap size={13} /> {_ts('trainer_portal_bull_faculty_cent_bb1927')}
            </span>
          </div>

          <h1
            style={{
              fontSize: '1.75rem',
              fontWeight: 800,
              margin: 0,
              letterSpacing: '-0.02em',
              color: 'var(--text-main)',
              lineHeight: 1.25,
            }}
          >
            {_ts('welcome_back_a6b205')} {trainerName}
          </h1>
        </div>

        {/* Global Dashboard Filters */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            flexWrap: 'wrap',
            background: 'var(--bg-card)',
            border: '1px solid var(--border-subtle)',
            borderRadius: 'var(--radius-md)',
            padding: '6px 12px',
            boxShadow: 'var(--shadow-sm)',
            maxWidth: '100%',
            minWidth: 0,
            boxSizing: 'border-box',
          }}
        >
          {/* Course Dropdown */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '5px', minWidth: 0 }}>
            <BookOpen size={13} color="var(--primary)" style={{ flexShrink: 0 }} />
            <select
              className="form-select"
              value={selectedCourse}
              onChange={(e) => setSelectedCourse(e.target.value)}
              style={{
                fontSize: '0.8rem',
                padding: '4px 8px',
                minWidth: '130px',
                maxWidth: '180px',
                height: '32px',
              }}
              title={_ts('filter_by_assigned_course_74508b')}
            >
              <option value="all">{_ts('all_assigned_courses_8a559e')}{assignedCourses.length})</option>
              {assignedCourses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>
          </div>

          {/* Class / Cohort / Batch Dropdown */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '5px', minWidth: 0 }}>
            <UsersRound size={13} color="var(--accent-purple, #8b5cf6)" style={{ flexShrink: 0 }} />
            <select
              className="form-select"
              value={selectedCohort}
              onChange={(e) => setSelectedCohort(e.target.value)}
              style={{
                fontSize: '0.8rem',
                padding: '4px 8px',
                minWidth: '130px',
                maxWidth: '175px',
                height: '32px',
              }}
              title={_ts('filter_by_batch_class_df495b')}
            >
              <option value="all">{_ts('all_classes_batches_eab082')}{assignedCohorts.length})</option>
              {assignedCohorts.map((co) => (
                <option key={co.id} value={co.id}>
                  {co.code ? `${co.code} - ${co.name}` : co.name}
                </option>
              ))}
            </select>
          </div>

          {/* Date Range Selector */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '5px', minWidth: 0 }}>
            <Calendar size={13} color="var(--primary)" style={{ flexShrink: 0 }} />
            <select
              className="form-select"
              value={dateRange}
              onChange={(e) => setDateRange(e.target.value as DateFilterOption)}
              style={{
                fontSize: '0.8rem',
                padding: '4px 8px',
                minWidth: '115px',
                height: '32px',
              }}
              title={_ts('filter_by_date_range_ac5018')}
            >
              <option value="all">{_ts('all_dates_5516f9')}</option>
              <option value="today">{_ts('today_1dd1c5')}</option>
              <option value="7days">{_ts('last_7_days_4b2994')}</option>
              <option value="30days">{_ts('last_30_days_015a82')}</option>
              <option value="custom">{_ts('custom_range_bdee26')}</option>
            </select>
          </div>

          {/* Custom Date Pickers */}
          {dateRange === 'custom' && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexWrap: 'wrap' }}>
              <input
                type="date"
                className="form-input"
                value={customStartDate}
                onChange={(e) => setCustomStartDate(e.target.value)}
                style={{ fontSize: '0.78rem', padding: '3px 6px', height: '32px', width: '120px' }}
                title={_ts('start_date_db3794')}
              />
              <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{_ts('to_01b6e2')}</span>
              <input
                type="date"
                className="form-input"
                value={customEndDate}
                onChange={(e) => setCustomEndDate(e.target.value)}
                style={{ fontSize: '0.78rem', padding: '3px 6px', height: '32px', width: '120px' }}
                title={_ts('end_date_3c1429')}
              />
            </div>
          )}

          {/* Reset Filters */}
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={handleResetFilters}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              fontSize: '0.78rem',
              padding: '4px 10px',
              height: '32px',
              color: isFiltered ? 'var(--primary)' : 'var(--text-secondary)',
              borderColor: isFiltered ? 'var(--primary)' : undefined,
              fontWeight: isFiltered ? 700 : 500,
              flexShrink: 0,
            }}
            title={_ts('reset_filters_to_default_76ea7d')}
          >
            <RotateCcw size={12} />
            <span>{_ts('reset_526d68')}</span>
          </button>
        </div>
      </div>

      {/* ================================================================= */}
      {/* 2. FIVE MEANINGFUL SUMMARY KPI CARDS                              */}
      {/* ================================================================= */}
      <div className="dashboard-kpi-grid trainer-kpi-grid">
        {[
          {
            to: '/courses',
            label: _ts('assigned_courses_7c94e2'),
            value: filteredCourses.length,
            badge: _ts('active_4d3d76'),
            badgeColor: '#10B981',
            sub: 'Teaching modules',
            color: '#5447FF',
            bgTint: 'linear-gradient(145deg, rgba(84, 71, 255, 0.08) 0%, var(--bg-card) 65%)',
            iconBg: 'rgba(84, 71, 255, 0.14)',
            borderColor: 'rgba(84, 71, 255, 0.28)',
            icon: BookOpen,
          },
          {
            to: '/cohorts',
            label: _ts('assigned_classes_7fca65'),
            value: filteredCohorts.length,
            badge: _ts('batches_3c12e6'),
            badgeColor: '#8B5CF6',
            sub: 'Active cohorts',
            color: '#8B5CF6',
            bgTint: 'linear-gradient(145deg, rgba(139, 92, 246, 0.08) 0%, var(--bg-card) 65%)',
            iconBg: 'rgba(139, 92, 246, 0.14)',
            borderColor: 'rgba(139, 92, 246, 0.28)',
            icon: UsersRound,
          },
          {
            to: '/cohorts',
            label: _ts('assigned_students_e12a91'),
            value: totalStudentsEnrolled,
            badge: _ts('enrolled_a5b739'),
            badgeColor: '#06B6D4',
            sub: 'Directly mentored',
            color: '#06B6D4',
            bgTint: 'linear-gradient(145deg, rgba(6, 182, 212, 0.08) 0%, var(--bg-card) 65%)',
            iconBg: 'rgba(6, 182, 212, 0.14)',
            borderColor: 'rgba(6, 182, 212, 0.28)',
            icon: Users,
          },
          {
            to: '/grading',
            label: _ts('pending_evaluations_e9d8a6'),
            value: filteredGradingTasks.length,
            badge: _ts('ai_ready_947719'),
            badgeColor: '#F59E0B',
            sub: 'Awaiting approval',
            color: '#F59E0B',
            bgTint: 'linear-gradient(145deg, rgba(245, 158, 11, 0.09) 0%, var(--bg-card) 65%)',
            iconBg: 'rgba(245, 158, 11, 0.15)',
            borderColor: 'rgba(245, 158, 11, 0.3)',
            icon: PenTool,
          },
          {
            to: '/live-sessions',
            label: _ts('upcoming_live_sessions_7c217e'),
            value: upcomingSessionsCount,
            badge: _ts('scheduled_2b7dab'),
            badgeColor: '#2563EB',
            sub: 'Synchronous classes',
            color: '#2563EB',
            bgTint: 'linear-gradient(145deg, rgba(37, 99, 235, 0.08) 0%, var(--bg-card) 65%)',
            iconBg: 'rgba(37, 99, 235, 0.14)',
            borderColor: 'rgba(37, 99, 235, 0.28)',
            icon: Video,
          },
        ].map((card, idx) => {
          const Icon = card.icon;
          return (
            <Link
              key={card.label}
              to={card.to}
              className="stat-card stat-card-link kpi-card-animated"
              style={{
                minWidth: 0,
                background: card.bgTint,
                border: `1px solid ${card.borderColor}`,
                borderTop: `3px solid ${card.color}`,
                borderRadius: '16px',
                padding: '16px 18px',
                boxShadow: `0 6px 20px -4px ${card.iconBg}`,
                animationDelay: `${idx * 65}ms`,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                <span style={{ fontSize: '0.7rem', fontWeight: 800, letterSpacing: '0.05em', color: 'var(--text-secondary)', textTransform: 'uppercase' }} className="stat-card-title">
                  {card.label}
                </span>
                <span style={{ width: '30px', height: '30px', borderRadius: '10px', background: card.iconBg, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  <Icon size={15} color={card.color} />
                </span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '6px' }}>
                <span style={{ fontSize: '1.85rem', fontWeight: 800, color: card.color, letterSpacing: '-0.02em', fontVariantNumeric: 'tabular-nums' }}>
                  <AnimatedCounter value={card.value} />
                </span>
                <span style={{ fontSize: '0.68rem', fontWeight: 700, padding: '2px 8px', borderRadius: '9999px', background: card.iconBg, color: card.color }}>
                  {card.badge}
                </span>
              </div>
              <p className="text-muted text-xs" style={{ margin: '6px 0 0', display: 'flex', alignItems: 'center', gap: '6px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: card.color, flexShrink: 0 }} />
                <span>{card.sub}</span>
              </p>
            </Link>
          );
        })}
      </div>

      {/* ================================================================= */}
      {/* 3. ROW 1: SCHEDULE (SECTION A) + PENDING GRADING (SECTION B)      */}
      {/* ================================================================= */}
      <div className="dashboard-split-grid trainer-schedule-split-grid">
        {/* SECTION A: Today's & Upcoming Teaching Schedule */}
        <div className="card trainer-card" style={{ display: 'flex', flexDirection: 'column', minWidth: 0, height: 'fit-content', alignSelf: 'start', overflow: 'hidden' }}>
          <div className="dashboard-card-header">
            <div>
              <h2 style={{ fontSize: '1.15rem', fontWeight: 700, margin: 0, color: 'var(--text-main)' }}>
                {_ts('today_s_upcoming_teaching_schedu_f84a70')}
              </h2>
              <p className="text-secondary text-xs" style={{ margin: '2px 0 0' }}>
                {_ts('synchronous_live_workshops_inter_5b9de0')}
              </p>
            </div>
            <Link
              to="/weekly-timetable"
              className="btn btn-secondary btn-sm"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '0.78rem', flexShrink: 0 }}
            >
              {_ts('view_full_timetable_777507')} <ArrowRight size={12} />
            </Link>
          </div>

          {filteredSessions.length === 0 ? (
            <div
              style={{
                padding: '24px 16px',
                textAlign: 'center',
                background: 'var(--bg-input)',
                border: '1px dashed var(--border-subtle)',
                borderRadius: 'var(--radius-md)',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '8px',
              }}
            >
              <Calendar size={28} color="var(--text-muted)" />
              <div style={{ fontWeight: 600, color: 'var(--text-main)', fontSize: '0.9rem' }}>
                {_ts('no_sessions_found_49afc0')}
              </div>
              <p className="text-secondary text-xs" style={{ maxWidth: '300px', margin: 0 }}>
                {_ts('no_live_classes_match_your_activ_dcf31d')}
              </p>
              {isFiltered && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={handleResetFilters}
                  style={{ marginTop: '4px', fontSize: '0.75rem' }}
                >
                  <RotateCcw size={11} /> {_ts('clear_filters_ccba2f')}
                </button>
              )}
            </div>
          ) : (
            <div className="table-container trainer-table-container">
              <table className="table trainer-schedule-table">
                <thead>
                  <tr>
                    <th className="col-datetime">{_ts('date_time_0a31e3')}</th>
                    <th className="col-title">{_ts('session_title_b918d6')}</th>
                    <th className="col-cohort">{_ts('cohort_d9f82a')}</th>
                    <th className="col-status">{_ts('status_ec53a8')}</th>
                    <th className="col-actions">{_ts('action_004bf6')}</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredSessions.slice(0, 5).map((s, idx) => {
                    const cohort = assignedCohorts.find((c) => c.id === s.cohortId);
                    const cohortLabel = cohort?.code || (idx === 0 ? 'REACT-ADV' : idx === 1 ? 'ENG-Q4-26' : 'TS-2026');
                    const isLive = s.status === 'live';
                    const meetUrl = s.meetingUrl || s.joinLink;

                    return (
                      <tr key={s.id}>
                        <td className="col-datetime">
                          <div style={{ fontWeight: 600, color: 'var(--text-main)' }}>
                            {s.date ? new Date(s.date).toLocaleDateString([], { month: 'short', day: 'numeric' }) : _ts('today_1dd1c5')},{' '}
                            {s.startTime || '10:00 AM'}
                          </div>
                          <span className="text-muted text-xs">
                            {s.duration || s.durationMinutes || 90} {_ts('mins_1442a7')}
                          </span>
                        </td>
                        <td className="col-title">
                          <div
                            style={{
                              fontWeight: 600,
                              color: 'var(--text-main)',
                              lineHeight: 1.35,
                              wordBreak: 'normal',
                              overflowWrap: 'break-word',
                            }}
                          >
                            {s.title}
                          </div>
                          <span
                            className="text-muted text-xs"
                            style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', marginTop: '3px' }}
                          >
                            <GoogleMeetIcon size={12} /> {_ts('google_meet_8ecf06')}
                          </span>
                        </td>
                        <td className="col-cohort">
                          <span className="badge badge-primary" style={{ fontSize: '0.72rem' }}>
                            {cohortLabel}
                          </span>
                        </td>
                        <td className="col-status">
                          <span
                            className={
                              isLive ? _ts('badge_badge_active_241a0f') : s.status === 'scheduled' ? 'badge badge-primary' : 'badge badge-neutral'
                            }
                            style={{ fontSize: '0.72rem' }}
                          >
                            {isLive ? _ts('in_progress_c9413d') : s.status === 'scheduled' ? 'Scheduled' : 'Concluded'}
                          </span>
                        </td>
                        <td className="col-actions">
                          <div style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'flex-end', gap: '6px' }}>
                            {meetUrl ? (
                              <a
                                href={meetUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="btn btn-primary btn-sm"
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '5px',
                                  fontSize: '0.75rem',
                                  padding: '4px 10px',
                                  whiteSpace: 'nowrap',
                                }}
                              >
                                <GoogleMeetIcon size={13} /> {isLive ? _ts('join_live_e0ac5c') : _ts('join_session_176aa0')}
                              </a>
                            ) : (
                              <button
                                type="button"
                                disabled
                                className="btn btn-secondary btn-sm"
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '5px',
                                  fontSize: '0.75rem',
                                  padding: '4px 10px',
                                  whiteSpace: 'nowrap',
                                  opacity: 0.65,
                                  cursor: 'not-allowed',
                                }}
                                title={_ts('google_meet_link_pending_configu_eab0f6')}
                              >
                                <GoogleMeetIcon size={13} /> {_ts('link_pending_206140')}
                              </button>
                            )}
                            <Link
                              to="/live-sessions"
                              className="btn btn-secondary btn-sm"
                              style={{ fontSize: '0.75rem', padding: '4px 8px', whiteSpace: 'nowrap' }}
                              title={_ts('view_session_details_6cc011')}
                            >
                              {_ts('details_3ec365')}
                            </Link>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* SECTION B: Pending Grading Queue */}
        <div className="card trainer-card" style={{ display: 'flex', flexDirection: 'column', minWidth: 0, height: 'fit-content', alignSelf: 'start' }}>
          <div className="dashboard-card-header">
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <h2 style={{ fontSize: '1.15rem', fontWeight: 700, margin: 0, color: 'var(--text-main)' }}>
                  {_ts('pending_grading_queue_0a0d48')}
                </h2>
                <span
                  className="chart-stat-chip"
                  style={{
                    color: 'var(--primary)',
                    borderColor: 'rgba(99, 102, 241, 0.3)',
                    fontSize: '0.7rem',
                    padding: '2px 6px',
                  }}
                >
                  <Sparkles size={11} /> {_ts('ai_assisted_a7d31a')}
                </span>
              </div>
              <p className="text-secondary text-xs" style={{ margin: '2px 0 0' }}>
                {_ts('submissions_awaiting_trainer_eva_750967')}
              </p>
            </div>
            <Link
              to="/grading"
              className="btn btn-secondary btn-sm"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '0.78rem', flexShrink: 0 }}
            >
              {_ts('view_all_81ec81')}{filteredGradingTasks.length}) <ArrowRight size={12} />
            </Link>
          </div>

          {filteredGradingTasks.length === 0 ? (
            <div
              style={{
                padding: '24px 16px',
                textAlign: 'center',
                background: 'var(--bg-input)',
                border: '1px dashed var(--border-subtle)',
                borderRadius: 'var(--radius-md)',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '8px',
              }}
            >
              <CheckCircle2 size={28} color="var(--success)" />
              <div style={{ fontWeight: 600, color: 'var(--text-main)', fontSize: '0.9rem' }}>
                {_ts('all_submissions_reviewed_2b8f0f')}
              </div>
              <p className="text-secondary text-xs" style={{ maxWidth: '300px', margin: 0 }}>
                {_ts('no_pending_student_submissions_r_d03b6d')}
              </p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', minWidth: 0 }}>
              {filteredGradingTasks.slice(0, 4).map((t) => {
                const assessment = (storeAssessments || []).find((a) => a.id === t.assessmentId);
                const course = assignedCourses.find((c) => c.id === assessment?.courseId);
                const hasAiSuggestion = !!t.aiSuggestion || t.status === 'unassigned';

                return (
                  <div
                    key={t.id}
                    style={{
                      background: 'var(--bg-input)',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: 'var(--radius-md)',
                      padding: '10px 12px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '12px',
                      flexWrap: 'wrap',
                      minWidth: 0,
                    }}
                  >
                    <div style={{ flex: '1 1 200px', minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '2px', flexWrap: 'wrap' }}>
                        <span style={{ fontWeight: 700, fontSize: '0.875rem', color: 'var(--text-main)' }}>
                          {t.learnerName || 'Alex Thompson'}
                        </span>
                        {hasAiSuggestion ? (
                          <span
                            className="badge"
                            style={{
                              background: 'rgba(99, 102, 241, 0.12)',
                              color: 'var(--primary)',
                              border: '1px solid rgba(99, 102, 241, 0.3)',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '3px',
                              fontSize: '0.65rem',
                              padding: '1px 6px',
                            }}
                          >
                            <Sparkles size={10} /> {_ts('ai_suggestion_ready_0acbea')}
                          </span>
                        ) : (
                          <span className="badge badge-warning" style={{ fontSize: '0.65rem', padding: '1px 6px' }}>
                            {_ts('needs_review_994f19')}
                          </span>
                        )}
                      </div>

                      <div
                        style={{
                          fontSize: '0.78rem',
                          color: 'var(--text-secondary)',
                          fontWeight: 500,
                          lineHeight: 1.3,
                          overflowWrap: 'break-word',
                        }}
                      >
                        {t.assessmentTitle || 'Advanced React Capstone'}
                      </div>

                      <div
                        className="text-muted text-xs"
                        style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '3px', flexWrap: 'wrap' }}
                      >
                        <span>{course?.title || 'Advanced React Patterns'}</span>
                        <span>{_ts('bull_8d0ebc')}</span>
                        <span>{_ts('submitted_oct_16_12_00_pm_993741')}</span>
                      </div>
                    </div>

                    <Link
                      to="/grading"
                      className="btn btn-primary btn-sm"
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '5px',
                        fontSize: '0.78rem',
                        padding: '5px 12px',
                        flexShrink: 0,
                        whiteSpace: 'nowrap',
                      }}
                    >
                      <CheckCircle2 size={13} /> {_ts('review_submission_d03571')}
                    </Link>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* ================================================================= */}
      {/* 4. ROW 2: COURSES & SYLLABUS (C) + ASSESSMENT DEADLINES (D)       */}
      {/* ================================================================= */}
      <div className="dashboard-split-grid trainer-secondary-split-grid">
        {/* SECTION C: Assigned Courses & Syllabus Completion */}
        <div className="card trainer-card" style={{ display: 'flex', flexDirection: 'column', minWidth: 0, height: 'fit-content', alignSelf: 'start' }}>
          <div className="dashboard-card-header">
            <div>
              <h2 style={{ fontSize: '1.15rem', fontWeight: 700, margin: 0, color: 'var(--text-main)' }}>
                {_ts('assigned_courses_syllabus_comple_576828')}
              </h2>
              <p className="text-secondary text-xs" style={{ margin: '2px 0 0' }}>
                {_ts('curriculum_progression_and_sylla_363c89')}
              </p>
            </div>
            <Link
              to="/courses"
              className="btn btn-secondary btn-sm"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '0.78rem', flexShrink: 0 }}
            >
              {_ts('view_all_courses_1ed377')} <ArrowRight size={12} />
            </Link>
          </div>

          {filteredCourses.length === 0 ? (
            <div
              style={{
                padding: '24px 16px',
                textAlign: 'center',
                background: 'var(--bg-input)',
                border: '1px dashed var(--border-subtle)',
                borderRadius: 'var(--radius-md)',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '8px',
              }}
            >
              <BookOpen size={28} color="var(--text-muted)" />
              <div style={{ fontWeight: 600, color: 'var(--text-main)', fontSize: '0.9rem' }}>
                {_ts('no_courses_match_filters_b51953')}
              </div>
              <p className="text-secondary text-xs" style={{ maxWidth: '300px', margin: 0 }}>
                {_ts('try_selecting_all_assigned_cours_d2ba85')}
              </p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', minWidth: 0 }}>
              {filteredCourses.map((c) => {
                const totalLessons = c.modules?.reduce((acc, m) => acc + (m.lessons?.length || 0), 0) || (c as any).lessonsCount || 0;
                const completionPct = c.completionRate ?? 0;
                const completedLessons = totalLessons > 0 ? Math.min(totalLessons, Math.round(totalLessons * (completionPct / 100))) : 0;
                const { glyph, gradient } = getCourseGlyph(c.category, c.title);

                return (
                  <div
                    key={c.id}
                    style={{
                      background: 'var(--bg-input)',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: 'var(--radius-md)',
                      padding: '10px 14px',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '12px',
                      flexWrap: 'wrap',
                      minWidth: 0,
                    }}
                  >
                    {/* Thumbnail / Visual Glyph */}
                    <div
                      style={{
                        width: '74px',
                        height: '48px',
                        borderRadius: 'var(--radius-sm)',
                        background: gradient,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                        boxShadow: 'var(--shadow-sm)',
                        overflow: 'hidden',
                      }}
                    >
                      {c.thumbnail ? (
                        <img
                          src={c.thumbnail}
                          alt={c.title}
                          style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                        />
                      ) : (
                        <span style={{ fontSize: '0.75rem', fontWeight: 900, color: '#fff', letterSpacing: '0.05em' }}>
                          {glyph}
                        </span>
                      )}
                    </div>

                    {/* Course Info & Progress */}
                    <div style={{ flex: '1 1 200px', minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                        <div style={{ minWidth: 0 }}>
                          <div
                            style={{
                              fontWeight: 700,
                              fontSize: '0.9rem',
                              color: 'var(--text-main)',
                              lineHeight: 1.3,
                              overflowWrap: 'break-word',
                            }}
                          >
                            {c.title}
                          </div>
                          <div className="text-muted text-xs" style={{ marginTop: '2px' }}>
                            {c.category} {_ts('bull_8d0ebc')} {completedLessons} {_ts('of_8bf885')} {totalLessons} {_ts('lessons_completed_6fe34f')}
                          </div>
                        </div>

                        <div style={{ textAlign: 'right', flexShrink: 0 }}>
                          <span style={{ fontWeight: 800, fontSize: '1rem', color: 'var(--primary)' }}>
                            {completionPct}%
                          </span>
                          <div className="text-muted text-xs">{_ts('syllabus_2edb33')}</div>
                        </div>
                      </div>

                      {/* Progress Bar */}
                      <div
                        style={{
                          width: '100%',
                          height: '7px',
                          background: 'var(--bg-surface)',
                          borderRadius: '4px',
                          overflow: 'hidden',
                          marginTop: '8px',
                        }}
                      >
                        <div
                          style={{
                            width: `${completionPct}%`,
                            height: '100%',
                            background:
                              completionPct >= 75
                                ? 'linear-gradient(90deg, var(--primary) 0%, var(--success) 100%)'
                                : 'linear-gradient(90deg, var(--primary) 0%, var(--accent-purple, #8b5cf6) 100%)',
                            borderRadius: '4px',
                            transition: 'width 0.4s ease',
                          }}
                        />
                      </div>
                    </div>

                    {/* Manage Link */}
                    <div style={{ flexShrink: 0 }}>
                      <Link
                        to={`/course-builder?edit=${c.id}`}
                        className="btn btn-secondary btn-sm"
                        style={{ fontSize: '0.75rem', padding: '4px 10px', whiteSpace: 'nowrap' }}
                      >
                        {_ts('manage_course_c2fefa')}
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* SECTION D: Assessment Deadlines */}
        <div className="card trainer-card" style={{ display: 'flex', flexDirection: 'column', minWidth: 0, height: 'fit-content', alignSelf: 'start' }}>
          <div className="dashboard-card-header">
            <div>
              <h2 style={{ fontSize: '1.15rem', fontWeight: 700, margin: 0, color: 'var(--text-main)' }}>
                {_ts('assessment_deadlines_fbe2e1')}
              </h2>
              <p className="text-secondary text-xs" style={{ margin: '2px 0 0' }}>
                {_ts('upcoming_quizzes_rubrics_and_pro_343774')}
              </p>
            </div>
            <Link
              to="/assessments"
              className="btn btn-secondary btn-sm"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '0.78rem', flexShrink: 0 }}
            >
              {_ts('manage_34e34c')} <ArrowRight size={12} />
            </Link>
          </div>

          {filteredAssessments.length === 0 ? (
            <div
              style={{
                padding: '24px 16px',
                textAlign: 'center',
                background: 'var(--bg-input)',
                border: '1px dashed var(--border-subtle)',
                borderRadius: 'var(--radius-md)',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '8px',
              }}
            >
              <Award size={28} color="var(--text-muted)" />
              <div style={{ fontWeight: 600, color: 'var(--text-main)', fontSize: '0.9rem' }}>
                {_ts('no_deadlines_found_2abdbc')}
              </div>
              <p className="text-secondary text-xs" style={{ maxWidth: '300px', margin: 0 }}>
                {_ts('no_assessment_deadlines_match_cu_dbfbbc')}
              </p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', minWidth: 0 }}>
              {filteredAssessments.slice(0, 4).map((a, idx) => {
                const course = assignedCourses.find((c) => c.id === a.courseId);
                const deadlineDate = a.availabilityEnd ? new Date(a.availabilityEnd) : new Date(REFERENCE_TIME + (idx + 2) * 86400000);
                const isDueSoon = deadlineDate.getTime() - REFERENCE_TIME < 3 * 86400000;
                const isClosed = deadlineDate.getTime() < REFERENCE_TIME;

                const statusLabel = isClosed ? 'Closed' : isDueSoon ? 'Due Soon' : 'Upcoming';
                const statusBadgeClass = isClosed ? 'badge-neutral' : isDueSoon ? 'badge-warning' : 'badge-primary';

                return (
                  <div
                    key={a.id}
                    style={{
                      background: 'var(--bg-input)',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: 'var(--radius-md)',
                      padding: '10px 12px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '12px',
                      flexWrap: 'wrap',
                      minWidth: 0,
                    }}
                  >
                    <div style={{ flex: '1 1 200px', minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '2px', flexWrap: 'wrap' }}>
                        <span style={{ fontWeight: 700, fontSize: '0.875rem', color: 'var(--text-main)', overflowWrap: 'break-word' }}>
                          {a.title}
                        </span>
                        <span className={`badge ${statusBadgeClass}`} style={{ fontSize: '0.65rem', padding: '1px 6px' }}>
                          {statusLabel}
                        </span>
                      </div>

                      <div
                        className="text-muted text-xs"
                        style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}
                      >
                        <span>{course?.title || 'Assigned Course'}</span>
                        <span>{_ts('bull_8d0ebc')}</span>
                        <span>{_ts('due_d03639')} {deadlineDate.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })}</span>
                        <span>{_ts('bull_8d0ebc')}</span>
                        <span>{a.totalMarks || 100} {_ts('marks_b6e4b1')}</span>
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                      <span className="badge badge-draft" style={{ fontSize: '0.7rem' }}>
                        {a.proctoringRequired ? _ts('proctored_633a1a') : _ts('standard_eb6d8a')}
                      </span>
                      <Link
                        to="/assessments"
                        className="btn btn-secondary btn-sm"
                        style={{ fontSize: '0.75rem', padding: '4px 8px', whiteSpace: 'nowrap' }}
                      >
                        {_ts('manage_34e34c')}
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* ================================================================= */}
      {/* 5. ROW 3: RECENT COURSE ACTIVITY FEED (SECTION E)                 */}
      {/* ================================================================= */}
      <div className="card trainer-card" style={{ minWidth: 0, height: 'fit-content' }}>
        <div className="dashboard-card-header">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <h2 style={{ fontSize: '1.15rem', fontWeight: 700, margin: 0, color: 'var(--text-main)' }}>
                {_ts('recent_course_activity_bc7fc6')}
              </h2>
              <span
                className="badge badge-primary"
                style={{ fontSize: '0.68rem', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
              >
                {_ts('live_stream_527b8d')}
              </span>
            </div>
            <p className="text-secondary text-xs" style={{ margin: '2px 0 0' }}>
              {_ts('chronological_updates_across_stu_f9ef65')}
            </p>
          </div>
        </div>

        {filteredActivities.length === 0 ? (
          <div
            style={{
              padding: '24px 16px',
              textAlign: 'center',
              background: 'var(--bg-input)',
              border: '1px dashed var(--border-subtle)',
              borderRadius: 'var(--radius-md)',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: '8px',
            }}
          >
            <Clock size={28} color="var(--text-muted)" />
            <div style={{ fontWeight: 600, color: 'var(--text-main)', fontSize: '0.9rem' }}>
              {_ts('no_recent_activity_8ae38b')}
            </div>
            <p className="text-secondary text-xs" style={{ maxWidth: '300px', margin: 0 }}>
              {_ts('no_logged_events_match_the_selec_83cb7a')}
            </p>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', minWidth: 0 }}>
            {filteredActivities.map((act) => {
              const IconComponent =
                act.type === 'submission'
                  ? FileCheck
                  : act.type === 'ai_grade'
                  ? Sparkles
                  : act.type === 'live_session'
                  ? Video
                  : act.type === 'completion'
                  ? CheckCircle2
                  : act.type === 'progress'
                  ? BookOpen
                  : Award;

              const iconColor =
                act.type === 'submission'
                  ? 'var(--warning, #f59e0b)'
                  : act.type === 'ai_grade'
                  ? 'var(--primary)'
                  : act.type === 'live_session'
                  ? 'var(--info, #3b82f6)'
                  : act.type === 'completion'
                  ? 'var(--success, #10b981)'
                  : 'var(--accent-purple, #8b5cf6)';

              return (
                <div
                  key={act.id}
                  style={{
                    background: 'var(--bg-input)',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: 'var(--radius-md)',
                    padding: '10px 14px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '12px',
                    flexWrap: 'wrap',
                    minWidth: 0,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px', flex: '1 1 240px', minWidth: 0 }}>
                    <div
                      style={{
                        width: '32px',
                        height: '32px',
                        borderRadius: '50%',
                        background: 'var(--bg-card)',
                        border: `2px solid ${iconColor}`,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                        boxShadow: 'var(--shadow-sm)',
                        marginTop: '2px',
                      }}
                    >
                      <IconComponent size={14} color={iconColor} />
                    </div>

                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '2px' }}>
                        <span style={{ fontWeight: 700, fontSize: '0.85rem', color: 'var(--text-main)', overflowWrap: 'break-word' }}>
                          {act.title}
                        </span>
                        <span
                          className={
                            act.statusVariant === 'success'
                              ? _ts('badge_badge_active_241a0f')
                              : act.statusVariant === 'warning'
                              ? 'badge badge-warning'
                              : 'badge badge-primary'
                          }
                          style={{ fontSize: '0.625rem', padding: '1px 6px' }}
                        >
                          {act.statusBadge}
                        </span>
                      </div>

                      <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', lineHeight: 1.4, overflowWrap: 'break-word' }}>
                        {act.description}
                      </div>

                      <div className="text-muted text-xs" style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '4px', flexWrap: 'wrap' }}>
                        <span style={{ fontWeight: 500, color: 'var(--primary)' }}>{act.courseName}</span>
                        <span>{_ts('bull_8d0ebc')}</span>
                        <span>{act.timestamp}</span>
                      </div>
                    </div>
                  </div>

                  <Link
                    to={act.linkUrl}
                    className="btn btn-secondary btn-sm"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                      fontSize: '0.75rem',
                      padding: '4px 10px',
                      flexShrink: 0,
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {_ts('view_4351cf')} <ArrowRight size={11} />
                  </Link>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
