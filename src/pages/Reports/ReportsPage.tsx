import React, { useState, useMemo, useEffect } from 'react';
import { useAuthStore } from '../../lib/store';
import {
  BarChart3, Download, Calendar, Filter, Clock, CheckCircle2,
  TrendingUp, Users, BookOpen, Award, RefreshCw, FileSpreadsheet,
  Search, RotateCcw, FileText, AlertCircle, GraduationCap, Building2,
  CheckCircle, ChevronDown, Trash2
} from 'lucide-react';
import {
  ReportType, DateRangePreset, ReportFilterState,
  getReportEntities, getCourseCompletionSummaryRecords,
  getLearnerProgressRecords, getAssessmentPerformanceRecords,
  getCourseEnrollmentRecords, getPendingSubmissionsRecords,
  calculateReportMetrics, exportReportToCsv, exportReportToExcel,
  CourseCompletionRow, LearnerProgressRow, AssessmentPerformanceRow,
  CourseEnrollmentRow, PendingSubmissionRow, ReportMetricsSummary,
  fetchFilterOptions, fetchReportKpis,
  fetchCourseEnrollmentReport, fetchCourseCompletionReport,
  fetchLearnerProgressReport, fetchAssessmentPerformanceReport,
  fetchPendingSubmissionsReport, fetchReportSchedules,
  createReportSchedule, deleteReportSchedule, downloadServerReport,
  FilterOptionsResponse, ReportScheduleItem
} from '../../lib/reportsService';
import { useTranslation } from 'react-i18next';

export const ReportsPage: React.FC = () => {
  const { t: _ts } = useTranslation('screens');
  const { user } = useAuthStore();

  const isTrainer = user?.activeRole === 'trainer' || user?.activeRole === 'instructor';
  const isAdmin = user?.activeRole === 'org_admin' || user?.activeRole === 'platform_admin' || user?.activeRole === 'lms_admin';
  const isStudent = user?.activeRole === 'student' || user?.activeRole === 'learner';

  // Active Report Type selection
  const [activeReport, setActiveReport] = useState<ReportType>('enrollment');

  // Multi-dimensional filters
  const [dateRange, setDateRange] = useState<DateRangePreset>('30d');
  const [customStart, setCustomStart] = useState('2026-09-27');
  const [customEnd, setCustomEnd] = useState('2026-10-27');
  const [selectedDept, setSelectedDept] = useState('all');
  const [selectedCourse, setSelectedCourse] = useState('all');
  const [selectedTrainer, setSelectedTrainer] = useState('all');
  const [selectedCohort, setSelectedCohort] = useState('all');
  const [selectedAssessment, setSelectedAssessment] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  // UI States
  const [isExporting, setIsExporting] = useState(false);
  const [exportNotice, setExportNotice] = useState<string | null>(null);
  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [showExportMenu, setShowExportMenu] = useState(false);

  // Active Organization Resolution & Reactive Org Switching Listener
  const isPlatformAdmin = user?.activeRole === 'platform_admin';
  const [activeOrgId, setActiveOrgId] = useState<string>(() => {
    return (isPlatformAdmin && typeof window !== 'undefined' ? sessionStorage.getItem('venilearn_active_org_id') : null) || user?.organizationId || 'org-001';
  });

  useEffect(() => {
    const handleOrgSwitch = (e: Event) => {
      const customEvent = e as CustomEvent<{ orgId: string }>;
      if (customEvent.detail?.orgId) {
        setActiveOrgId(customEvent.detail.orgId);
      } else {
        const next = (isPlatformAdmin && typeof window !== 'undefined' ? sessionStorage.getItem('venilearn_active_org_id') : null) || user?.organizationId || 'org-001';
        setActiveOrgId(next);
      }
    };
    window.addEventListener('venilearn_org_switched', handleOrgSwitch);
    return () => window.removeEventListener('venilearn_org_switched', handleOrgSwitch);
  }, [isPlatformAdmin, user?.organizationId]);

  // Reset course & cohort filters when switching organizations to prevent cross-org filter conflicts
  useEffect(() => {
    setSelectedCourse('all');
    setSelectedCohort('all');
  }, [activeOrgId]);

  // Load available entities from stores scoped to active organization
  const { users, courses, cohorts, departments } = useMemo(() => getReportEntities(activeOrgId), [activeOrgId]);

  // Filter available options based on user role (Security & Scope enforcement)
  const trainerAssignedCourseIds = useMemo(() => {
    if (!isTrainer) return [];
    return courses
      .filter(c => c.instructors?.includes(user?.id || '') || user?.eligibleCourseIds?.includes(c.id))
      .map(c => c.id);
  }, [courses, isTrainer, user]);

  const availableCourses = useMemo(() => {
    if (isTrainer) {
      return courses.filter(c => trainerAssignedCourseIds.includes(c.id));
    }
    return courses;
  }, [courses, isTrainer, trainerAssignedCourseIds]);

  const availableCohorts = useMemo(() => {
    if (isTrainer) {
      return cohorts.filter(ch =>
        ch.instructors?.includes(user?.id || '') ||
        ch.instructorIds?.includes(user?.id || '') ||
        (ch.courseId && trainerAssignedCourseIds.includes(ch.courseId))
      );
    }
    return cohorts;
  }, [cohorts, isTrainer, user, trainerAssignedCourseIds]);

  const availableTrainers = useMemo(() => {
    return users.filter(u => u.activeRole === 'trainer' || u.activeRole === 'instructor');
  }, [users]);

  // Construct consolidated filter state
  const filterState: ReportFilterState = useMemo(() => ({
    dateRange,
    startDate: dateRange === 'custom' ? customStart : undefined,
    endDate: dateRange === 'custom' ? customEnd : undefined,
    departmentId: selectedDept,
    courseId: selectedCourse,
    trainerId: selectedTrainer,
    cohortId: selectedCohort,
    studentId: 'all',
    assessmentId: selectedAssessment,
    searchQuery,
  }), [dateRange, customStart, customEnd, selectedDept, selectedCourse, selectedTrainer, selectedCohort, selectedAssessment, searchQuery]);

  // Dynamic Filter Options loaded from Backend Database
  const [filterOptions, setFilterOptions] = useState<FilterOptionsResponse | null>(null);

  // Live PostgreSQL KPI Metrics
  const [kpiMetrics, setKpiMetrics] = useState<ReportMetricsSummary | null>(null);

  // Live Database Report Records
  const [dbCompletionRows, setDbCompletionRows] = useState<CourseCompletionRow[] | null>(null);
  const [dbProgressRows, setDbProgressRows] = useState<LearnerProgressRow[] | null>(null);
  const [dbAssessmentRows, setDbAssessmentRows] = useState<AssessmentPerformanceRow[] | null>(null);
  const [dbEnrollmentRows, setDbEnrollmentRows] = useState<CourseEnrollmentRow[] | null>(null);
  const [dbPendingRows, setDbPendingRows] = useState<PendingSubmissionRow[] | null>(null);

  // Automated Delivery Schedules List
  const [schedulesList, setSchedulesList] = useState<ReportScheduleItem[]>([]);
  const [newScheduleReportType, setNewScheduleReportType] = useState<string>('enrollment');
  const [newScheduleCadence, setNewScheduleCadence] = useState<'daily' | 'weekly' | 'monthly'>('weekly');
  const [newScheduleFormat, setNewScheduleFormat] = useState<'xlsx' | 'csv' | 'both'>('xlsx');
  const [newScheduleRecipients, setNewScheduleRecipients] = useState<string>(
    isAdmin ? 'leadership@acmelearning.com, admin@lms.demo' : user?.email || 'trainer@lms.demo'
  );
  const [isSavingSchedule, setIsSavingSchedule] = useState(false);

  const [isLoadingReports, setIsLoadingReports] = useState(false);
  const [reportsError, setReportsError] = useState<string | null>(null);

  // 1. Fetch dynamic filter options from backend
  useEffect(() => {
    fetchFilterOptions()
      .then((opts) => setFilterOptions(opts))
      .catch((err) => console.warn('Filter options fetch notice:', err));
  }, [activeOrgId]);

  // 2. Fetch live metrics and report rows from backend
  useEffect(() => {
    let active = true;
    setIsLoadingReports(true);
    setReportsError(null);

    Promise.all([
      fetchReportKpis(filterState),
      fetchCourseEnrollmentReport(filterState),
      fetchCourseCompletionReport(filterState),
      fetchLearnerProgressReport(filterState),
      fetchAssessmentPerformanceReport(filterState),
      fetchPendingSubmissionsReport(filterState),
    ])
      .then(([kpis, enrollments, completions, progress, assessments, pending]) => {
        if (!active) return;
        setKpiMetrics(kpis);
        setDbEnrollmentRows(enrollments);
        setDbCompletionRows(completions);
        setDbProgressRows(progress);
        setDbAssessmentRows(assessments);
        setDbPendingRows(pending);
        setIsLoadingReports(false);
      })
      .catch((err) => {
        if (!active) return;
        console.warn('Backend reporting fetch notice, falling back to sync data:', err);
        setReportsError(err?.message || 'Database reporting query failed');
        setIsLoadingReports(false);
      });

    return () => {
      active = false;
    };
  }, [filterState, activeOrgId]);

  // 3. Fetch scheduled reports when modal opens
  useEffect(() => {
    if (showScheduleModal) {
      fetchReportSchedules()
        .then((items) => setSchedulesList(items))
        .catch((e) => console.warn('Fetch schedules notice:', e));
    }
  }, [showScheduleModal]);

  // Compute fallback records from client cache if server data not yet resolved
  const fallbackCompletionRows = useMemo(() => getCourseCompletionSummaryRecords(user, filterState, activeOrgId), [user, filterState, activeOrgId]);
  const fallbackProgressRows = useMemo(() => getLearnerProgressRecords(user, filterState, activeOrgId), [user, filterState, activeOrgId]);
  const fallbackAssessmentRows = useMemo(() => getAssessmentPerformanceRecords(user, filterState, activeOrgId), [user, filterState, activeOrgId]);
  const fallbackEnrollmentRows = useMemo(() => getCourseEnrollmentRecords(user, filterState, activeOrgId), [user, filterState, activeOrgId]);
  const fallbackPendingRows = useMemo(() => getPendingSubmissionsRecords(user, filterState, activeOrgId), [user, filterState, activeOrgId]);
  const fallbackMetrics = useMemo(() => {
    return calculateReportMetrics(fallbackCompletionRows, fallbackAssessmentRows, fallbackEnrollmentRows, fallbackPendingRows);
  }, [fallbackCompletionRows, fallbackAssessmentRows, fallbackEnrollmentRows, fallbackPendingRows]);

  // Effective rows prioritizing PostgreSQL database
  const completionRows = dbCompletionRows !== null ? dbCompletionRows : fallbackCompletionRows;
  const progressRows = dbProgressRows !== null ? dbProgressRows : fallbackProgressRows;
  const assessmentRows = dbAssessmentRows !== null ? dbAssessmentRows : fallbackAssessmentRows;
  const enrollmentRows = dbEnrollmentRows !== null ? dbEnrollmentRows : fallbackEnrollmentRows;
  const pendingRows = dbPendingRows !== null ? dbPendingRows : fallbackPendingRows;

  // Effective KPI Metrics prioritizing direct PostgreSQL calculation
  const metrics = kpiMetrics || fallbackMetrics;

  // Options lists prioritizing PostgreSQL live records
  const departmentsList = useMemo(() => {
    if (filterOptions?.departments && filterOptions.departments.length > 0) {
      return filterOptions.departments;
    }
    return departments;
  }, [filterOptions, departments]);

  const coursesList = useMemo(() => {
    if (filterOptions?.courses && filterOptions.courses.length > 0) {
      return filterOptions.courses.map(c => ({ id: c.id, title: c.title }));
    }
    return availableCourses;
  }, [filterOptions, availableCourses]);

  const cohortsList = useMemo(() => {
    if (filterOptions?.cohorts && filterOptions.cohorts.length > 0) {
      return filterOptions.cohorts.map(ch => ({ id: ch.id, name: ch.name, code: '' }));
    }
    return availableCohorts;
  }, [filterOptions, availableCohorts]);

  const trainersList = useMemo(() => {
    if (filterOptions?.trainers && filterOptions.trainers.length > 0) {
      return filterOptions.trainers.map(tr => ({ id: tr.id, displayName: tr.name, firstName: tr.name }));
    }
    return availableTrainers;
  }, [filterOptions, availableTrainers]);

  // Reset Filters to default scope
  const handleResetFilters = () => {
    setDateRange('30d');
    setCustomStart('2026-09-27');
    setCustomEnd('2026-10-27');
    setSelectedDept('all');
    setSelectedCourse('all');
    setSelectedTrainer('all');
    setSelectedCohort('all');
    setSelectedAssessment('all');
    setSearchQuery('');
  };

  const isFilterActive =
    dateRange !== '30d' ||
    selectedDept !== 'all' ||
    selectedCourse !== 'all' ||
    selectedTrainer !== 'all' ||
    selectedCohort !== 'all' ||
    selectedAssessment !== 'all' ||
    searchQuery.trim().length > 0;

  const activeRecordsCount = useMemo(() => {
    switch (activeReport) {
      case 'completion': return completionRows.length;
      case 'progress': return progressRows.length;
      case 'assessment': return assessmentRows.length;
      case 'enrollment': return enrollmentRows.length;
      case 'submissions': return pendingRows.length;
    }
  }, [activeReport, completionRows, progressRows, assessmentRows, enrollmentRows, pendingRows]);

  const activeReportName = useMemo(() => {
    switch (activeReport) {
      case 'completion': return 'Course Completion Summary';
      case 'progress': return 'Learner Progress Report';
      case 'assessment': return 'Assessment Performance';
      case 'enrollment': return 'Course Enrollment Summary';
      case 'submissions': return 'Pending Submissions';
    }
  }, [activeReport]);

  const getExportMeta = () => {
    const scopeParts: string[] = [];
    if (selectedDept !== 'all') {
      const d = departments.find(dep => dep.id === selectedDept);
      scopeParts.push(`Department: ${d?.name || selectedDept}`);
    }
    if (selectedCourse !== 'all') {
      const c = courses.find(crs => crs.id === selectedCourse);
      scopeParts.push(`Course: ${c?.title || selectedCourse}`);
    }
    if (selectedCohort !== 'all') {
      const ch = cohorts.find(coh => coh.id === selectedCohort);
      scopeParts.push(`Cohort: ${ch?.name || selectedCohort}`);
    }
    if (isTrainer) {
      scopeParts.push(`Trainer: ${user?.displayName} (Assigned Courses)`);
    } else {
      scopeParts.push('Scope: Institution-Wide');
    }

    const dateLabels: Record<DateRangePreset, string> = {
      today: 'Today (2026-10-27)',
      '7d': 'Last 7 Days',
      '30d': 'Last 30 Days (Rolling)',
      this_month: 'This Month (October 2026)',
      prev_month: 'Previous Month (September 2026)',
      custom: `Custom: ${customStart} to ${customEnd}`,
    };

    return {
      reportName: activeReportName,
      generatedBy: user?.displayName || 'Authorized User',
      scopeDescription: scopeParts.join(' | '),
      dateRangeLabel: dateLabels[dateRange],
      totalRecords: activeRecordsCount,
    };
  };

  const handleExport = async (format: 'csv' | 'xlsx', targetReport = activeReport) => {
    setIsExporting(true);
    setShowExportMenu(false);

    try {
      await downloadServerReport(targetReport, format, filterState);
      setExportNotice(`Exported records directly from PostgreSQL database (${format.toUpperCase()}).`);
    } catch (err: any) {
      console.warn('Server export fallback to client-side:', err);
      let rows: unknown[] = [];
      switch (targetReport) {
        case 'completion': rows = completionRows; break;
        case 'progress': rows = progressRows; break;
        case 'assessment': rows = assessmentRows; break;
        case 'enrollment': rows = enrollmentRows; break;
        case 'submissions': rows = pendingRows; break;
      }
      const meta = getExportMeta();
      if (format === 'csv') {
        exportReportToCsv(targetReport, rows, meta);
        setExportNotice(`Exported ${rows.length} records to CSV format with UTF-8 BOM.`);
      } else {
        exportReportToExcel(targetReport, rows, meta);
        setExportNotice(`Generated Excel spreadsheet (.xlsx) with auto-filtered columns.`);
      }
    } finally {
      setIsExporting(false);
      setTimeout(() => setExportNotice(null), 4000);
    }
  };

  // Student Access Barrier (Data Security & Tenant Isolation)
  if (isStudent) {
    return (
      <div style={{ maxWidth: '640px', margin: '48px auto', textAlign: 'center', padding: '32px' }} className="card">
        <AlertCircle size={48} color="var(--warning)" style={{ margin: '0 auto 16px' }} />
        <h2 style={{ fontSize: '1.4rem', marginBottom: '8px' }}>{_ts('administrative_reporting_restric_3dcf41')}</h2>
        <p className="text-secondary text-sm" style={{ marginBottom: '24px' }}>
          {_ts('performance_metrics_institutiona_63d7ae')}
        </p>
        <a href="/my-learning" className="btn btn-primary">
          {_ts('return_to_my_enrolled_courses_4206ec')}
        </a>
      </div>
    );
  }

  return (
    <div style={{ paddingBottom: '40px' }}>
      {/* Top Banner Notice */}
      {exportNotice && (
        <div style={{
          position: 'fixed',
          top: '24px',
          right: '24px',
          zIndex: 9999,
          background: 'var(--bg-surface-elevated, #1a1738)',
          border: '1px solid var(--success)',
          color: 'var(--text-primary)',
          borderRadius: '8px',
          padding: '12px 18px',
          boxShadow: '0 8px 24px rgba(0,0,0,0.4)',
          display: 'flex',
          alignItems: 'center',
          gap: '10px',
          fontSize: '0.9rem',
          fontWeight: 600
        }}>
          <CheckCircle size={18} color="var(--success)" />
          {exportNotice}
        </div>
      )}

      {/* Header Section */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '24px', flexWrap: 'wrap', gap: '16px' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
            <span className={`badge ${isAdmin ? 'badge-primary' : 'badge-secondary'}`}>
              {isAdmin ? _ts('institution_wide_governance_9ecb00') : _ts('faculty_course_scoped_a125f6')}
            </span>
            <span className="text-muted text-xs">{_ts('simulated_anchor_oct_27_2026_948caf')}</span>
          </div>
          <h1 style={{ fontSize: '1.85rem', fontWeight: 800, marginBottom: '4px' }}>
            {isTrainer ? _ts('my_teaching_analytics_performanc_02f09d') : _ts('institution_reports_analytics_526127')}
          </h1>
          <p className="text-secondary text-sm">
            {isTrainer
              ? `Authorized student completion rates, assessment pass distribution, and enrollment records for your assigned courses (${availableCourses.length}) and cohorts (${availableCohorts.length}).`
              : _ts('enterprise_learning_progress_cou_11a301')}
          </p>
        </div>

        {/* Action Buttons */}
        <div style={{ display: 'flex', gap: '10px', alignItems: 'center', position: 'relative' }}>
          <button
            className="btn btn-secondary"
            onClick={() => setShowScheduleModal(true)}
          >
            <Clock size={16} /> {isTrainer ? _ts('class_digest_schedule_07c038') : _ts('schedule_delivery_0481be')}
          </button>

          {/* Export Dropdown */}
          <div style={{ position: 'relative' }}>
            <button
              className="btn btn-primary"
              disabled={isExporting}
              onClick={() => setShowExportMenu(!showExportMenu)}
              style={{ display: 'flex', alignItems: 'center', gap: '8px' }}
            >
              <Download size={16} />
              <span>{isExporting ? 'Exporting...' : _ts('export_report_9d3fbc')}</span>
              <ChevronDown size={14} />
            </button>

            {showExportMenu && (
              <div
                style={{
                  position: 'absolute',
                  top: '100%',
                  right: 0,
                  marginTop: '6px',
                  background: 'var(--bg-surface-elevated, #1e1b4b)',
                  border: '1px solid rgba(255,255,255,0.12)',
                  borderRadius: '8px',
                  boxShadow: '0 10px 25px rgba(0,0,0,0.5)',
                  minWidth: '220px',
                  zIndex: 100,
                  padding: '6px',
                }}
              >
                <button
                  onClick={() => handleExport('xlsx')}
                  className="btn btn-sm"
                  style={{
                    width: '100%',
                    justifyContent: 'flex-start',
                    gap: '10px',
                    padding: '10px 12px',
                    background: 'transparent',
                    border: 'none',
                    color: 'var(--text-primary)',
                    textAlign: 'left'
                  }}
                  onMouseEnter={(e) => (e.currentTarget.style.background = 'rgba(255,255,255,0.06)')}
                  onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
                >
                  <FileSpreadsheet size={16} color="var(--success)" />
                  <div>
                    <div style={{ fontWeight: 600 }}>{_ts('export_to_excel_xlsx_1c6b7f')}</div>
                    <div className="text-muted text-xs">{_ts('formatted_spreadsheet_with_filte_3a8211')}</div>
                  </div>
                </button>

                <button
                  onClick={() => handleExport('csv')}
                  className="btn btn-sm"
                  style={{
                    width: '100%',
                    justifyContent: 'flex-start',
                    gap: '10px',
                    padding: '10px 12px',
                    background: 'transparent',
                    border: 'none',
                    color: 'var(--text-primary)',
                    textAlign: 'left'
                  }}
                  onMouseEnter={(e) => (e.currentTarget.style.background = 'rgba(255,255,255,0.06)')}
                  onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
                >
                  <FileText size={16} color="var(--primary)" />
                  <div>
                    <div style={{ fontWeight: 600 }}>{_ts('export_to_csv_csv_809fe8')}</div>
                    <div className="text-muted text-xs">{_ts('utf_8_bom_comma_separated_values_7e6e4e')}</div>
                  </div>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="card" style={{ padding: '20px', marginBottom: '24px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px', flexWrap: 'wrap', gap: '10px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Filter size={18} color="var(--primary)" />
            <span style={{ fontWeight: 700, fontSize: '0.95rem' }}>
              {isTrainer ? _ts('trainer_scoped_filters_fc6c10') : _ts('multi_dimensional_institution_fi_d89c35')}
            </span>
            {isFilterActive && (
              <span className="badge badge-primary" style={{ fontSize: '0.75rem' }}>
                {_ts('filters_active_41eb56')}
              </span>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <button
              onClick={handleResetFilters}
              className="btn btn-secondary btn-sm"
              style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.8rem' }}
              title={_ts('reset_all_filters_to_default_rol_09f5d7')}
            >
              <RotateCcw size={13} /> {_ts('reset_filters_937d34')}
            </button>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
              <RefreshCw size={13} /> {_ts('live_synced_184cdf')}
            </div>
          </div>
        </div>

        {/* Filter Grid */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '14px', alignItems: 'flex-end' }}>
          {/* Date Range Preset */}
          <div>
            <label className="form-label" style={{ fontSize: '0.8rem', marginBottom: '4px' }}>
              <Calendar size={13} style={{ display: 'inline', marginRight: '4px' }} /> {_ts('date_period_9b3043')}
            </label>
            <select
              className="form-select"
              value={dateRange}
              onChange={(e) => setDateRange(e.target.value as DateRangePreset)}
            >
              <option value="today">{_ts('today_oct_27_2026_3b44bb')}</option>
              <option value="7d">{_ts('last_7_days_4b2994')}</option>
              <option value="30d">{_ts('last_30_days_rolling_8456a8')}</option>
              <option value="this_month">{_ts('this_month_october_2026_c50a9d')}</option>
              <option value="prev_month">{_ts('previous_month_september_2026_3e7628')}</option>
              <option value="custom">{_ts('custom_date_range_f25d2d')}</option>
            </select>
          </div>

          {/* Custom Date Pickers */}
          {dateRange === 'custom' && (
            <>
              <div>
                <label className="form-label" style={{ fontSize: '0.8rem', marginBottom: '4px' }}>{_ts('start_date_db3794')}</label>
                <input
                  type="date"
                  className="form-input"
                  value={customStart}
                  onChange={(e) => setCustomStart(e.target.value)}
                />
              </div>
              <div>
                <label className="form-label" style={{ fontSize: '0.8rem', marginBottom: '4px' }}>{_ts('end_date_3c1429')}</label>
                <input
                  type="date"
                  className="form-input"
                  value={customEnd}
                  onChange={(e) => setCustomEnd(e.target.value)}
                />
              </div>
            </>
          )}

          {/* Department Filter (Admin only) */}
          {isAdmin && (
            <div>
              <label className="form-label" style={{ fontSize: '0.8rem', marginBottom: '4px' }}>
                <Building2 size={13} style={{ display: 'inline', marginRight: '4px' }} /> {_ts('department_1d17cb')}
              </label>
              <select
                className="form-select"
                value={selectedDept}
                onChange={(e) => setSelectedDept(e.target.value)}
              >
                <option value="all">{_ts('all_departments_148940')}</option>
                {departmentsList.map((d) => (
                  <option key={d.id} value={d.id}>{d.name}</option>
                ))}
              </select>
            </div>
          )}

          {/* Course Filter */}
          <div>
            <label className="form-label" style={{ fontSize: '0.8rem', marginBottom: '4px' }}>
              <BookOpen size={13} style={{ display: 'inline', marginRight: '4px' }} /> {isTrainer ? _ts('assigned_course_c01918') : _ts('course_3730c9')}
            </label>
            <select
              className="form-select"
              value={selectedCourse}
              onChange={(e) => setSelectedCourse(e.target.value)}
            >
              <option value="all">{isTrainer ? _ts('all_my_assigned_courses_9fe328') : _ts('all_courses_96eb58')}</option>
              {coursesList.map((c) => (
                <option key={c.id} value={c.id}>{c.title}</option>
              ))}
            </select>
          </div>

          {/* Cohort / Batch Filter */}
          <div>
            <label className="form-label" style={{ fontSize: '0.8rem', marginBottom: '4px' }}>
              <Users size={13} style={{ display: 'inline', marginRight: '4px' }} /> {isTrainer ? _ts('assigned_cohort_batch_92e03b') : _ts('cohort_batch_3cf85e')}
            </label>
            <select
              className="form-select"
              value={selectedCohort}
              onChange={(e) => setSelectedCohort(e.target.value)}
            >
              <option value="all">{isTrainer ? _ts('all_my_assigned_cohorts_770e34') : _ts('all_cohorts_b4575d')}</option>
              {cohortsList.map((ch) => (
                <option key={ch.id} value={ch.id}>{ch.name} {ch.code ? `(${ch.code})` : ''}</option>
              ))}
            </select>
          </div>

          {/* Trainer Filter (Admin only) */}
          {isAdmin && (
            <div>
              <label className="form-label" style={{ fontSize: '0.8rem', marginBottom: '4px' }}>
                <GraduationCap size={13} style={{ display: 'inline', marginRight: '4px' }} /> {_ts('trainer_faculty_1c36ee')}
              </label>
              <select
                className="form-select"
                value={selectedTrainer}
                onChange={(e) => setSelectedTrainer(e.target.value)}
              >
                <option value="all">{_ts('all_trainers_faculty_248d83')}</option>
                {trainersList.map((tr) => (
                  <option key={tr.id} value={tr.id}>{tr.displayName || tr.firstName}</option>
                ))}
              </select>
            </div>
          )}

          {/* Quick Search */}
          <div>
            <label className="form-label" style={{ fontSize: '0.8rem', marginBottom: '4px' }}>
              <Search size={13} style={{ display: 'inline', marginRight: '4px' }} /> {_ts('search_filter_b5024b')}
            </label>
            <input
              type="text"
              className="form-input"
              placeholder={_ts('search_by_student_name_id_or_cou_14303a')}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
        </div>
      </div>

      {/* Key Metric Highlights (Calculated from Real Filtered Records) */}
      <div className="grid-4" style={{ marginBottom: '24px', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))' }}>
        <div className="stat-card">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
            <span className="text-muted text-xs font-semibold">{_ts('total_enrolled_students_822a72')}</span>
            <Users size={16} color="var(--primary)" />
          </div>
          <div style={{ fontSize: '1.9rem', fontWeight: 800 }}>{metrics.totalEnrolledStudents}</div>
          <span className="text-secondary text-xs">{_ts('in_filtered_scope_c1d8b6')}</span>
        </div>

        <div className="stat-card">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
            <span className="text-muted text-xs font-semibold">{_ts('course_completion_rate_f5eb08')}</span>
            <Award size={16} color="var(--success)" />
          </div>
          <div style={{ fontSize: '1.9rem', fontWeight: 800, color: 'var(--success)' }}>
            {metrics.courseCompletionRate}%
          </div>
          <span className="text-success text-xs">{_ts('uarr_based_on_100_syllabus_e0ecdd')}</span>
        </div>

        <div className="stat-card">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
            <span className="text-muted text-xs font-semibold">{_ts('assessment_pass_rate_077011')}</span>
            <CheckCircle2 size={16} color="var(--primary)" />
          </div>
          <div style={{ fontSize: '1.9rem', fontWeight: 800, color: 'var(--primary)' }}>
            {metrics.assessmentPassRate}%
          </div>
          <span className="text-muted text-xs">{_ts('threshold_ge_70_a3bbe9')}</span>
        </div>

        <div className="stat-card">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
            <span className="text-muted text-xs font-semibold">{_ts('average_assessment_score_6ed099')}</span>
            <TrendingUp size={16} color="var(--accent-cyan, #06b6d4)" />
          </div>
          <div style={{ fontSize: '1.9rem', fontWeight: 800, color: 'var(--accent-cyan, #06b6d4)' }}>
            {metrics.averageAssessmentScore}%
          </div>
          <span className="text-muted text-xs">{_ts('across_completed_attempts_3b99e7')}</span>
        </div>

        <div className="stat-card">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
            <span className="text-muted text-xs font-semibold">{_ts('pending_submissions_51ea09')}</span>
            <Clock size={16} color="var(--warning)" />
          </div>
          <div style={{ fontSize: '1.9rem', fontWeight: 800, color: metrics.pendingSubmissionsCount > 0 ? 'var(--warning)' : 'inherit' }}>
            {metrics.pendingSubmissionsCount}
          </div>
          <span className="text-muted text-xs">{_ts('awaiting_evaluation_59dd05')}</span>
        </div>

        <div className="stat-card">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
            <span className="text-muted text-xs font-semibold">{_ts('active_enrollments_26cac6')}</span>
            <BookOpen size={16} color="var(--primary)" />
          </div>
          <div style={{ fontSize: '1.9rem', fontWeight: 800, color: 'var(--primary)' }}>
            {metrics.activeEnrollmentsCount}
          </div>
          <span className="text-muted text-xs">{_ts('active_learning_pathways_a52a6e')}</span>
        </div>
      </div>

      {/* Report Types Tabs Navigation */}
      <div style={{ display: 'flex', gap: '8px', marginBottom: '16px', overflowX: 'auto', paddingBottom: '4px' }}>
        {[
          { id: 'enrollment' as ReportType, label: _ts('course_enrollment_summary_e44b55'), icon: GraduationCap, count: enrollmentRows.length },
          { id: 'completion' as ReportType, label: _ts('course_completion_summary_515a6e'), icon: Award, count: completionRows.length },
          { id: 'progress' as ReportType, label: _ts('learner_progress_report_4c6da1'), icon: TrendingUp, count: progressRows.length },
          { id: 'assessment' as ReportType, label: _ts('assessment_performance_d60199'), icon: CheckCircle2, count: assessmentRows.length },
          { id: 'submissions' as ReportType, label: _ts('pending_submissions_51ea09'), icon: Clock, count: pendingRows.length },
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeReport === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveReport(tab.id)}
              className={`btn ${isActive ? 'btn-primary' : 'btn-secondary'}`}
              style={{
                borderRadius: '8px',
                padding: '10px 16px',
                fontSize: '0.85rem',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                whiteSpace: 'nowrap',
              }}
            >
              <Icon size={15} />
              <span>{tab.label}</span>
              <span
                style={{
                  background: isActive ? 'rgba(255,255,255,0.2)' : 'rgba(255,255,255,0.08)',
                  padding: '2px 7px',
                  borderRadius: '10px',
                  fontSize: '0.75rem',
                  fontWeight: 700,
                }}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Active Report Table & Live Preview */}
      <div className="card" style={{ marginBottom: '32px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px', flexWrap: 'wrap', gap: '12px' }}>
          <div>
            <h3 style={{ fontSize: '1.15rem', fontWeight: 700, margin: 0 }}>
              {activeReportName}
            </h3>
            <p className="text-secondary text-xs" style={{ margin: '4px 0 0' }}>
              {_ts('showing_b4e610')} {activeRecordsCount} {_ts('matching_records_for_selected_da_b50308')}
            </p>
          </div>

          <div style={{ display: 'flex', gap: '8px' }}>
            <button
              className="btn btn-secondary btn-sm"
              onClick={() => handleExport('xlsx')}
              disabled={isExporting || activeRecordsCount === 0}
              style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
            >
              <FileSpreadsheet size={14} color="var(--success)" /> {_ts('export_excel_xlsx_9bffeb')}
            </button>
            <button
              className="btn btn-secondary btn-sm"
              onClick={() => handleExport('csv')}
              disabled={isExporting || activeRecordsCount === 0}
              style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
            >
              <Download size={14} color="var(--primary)" /> {_ts('export_csv_csv_970828')}
            </button>
          </div>
        </div>

        {/* Table Content */}
        <div className="table-container" style={{ overflowX: 'auto' }}>
          {activeRecordsCount === 0 ? (
            <div style={{ padding: '40px 20px', textAlign: 'center' }}>
              <AlertCircle size={36} color="var(--text-muted)" style={{ margin: '0 auto 12px' }} />
              <div style={{ fontWeight: 600, marginBottom: '4px' }}>{_ts('no_matching_records_found_d5f009')}</div>
              <p className="text-secondary text-sm" style={{ maxWidth: '400px', margin: '0 auto 16px' }}>
                {_ts('no_records_match_your_selected_d_0a2a74')}
              </p>
              <button onClick={handleResetFilters} className="btn btn-secondary btn-sm">
                <RotateCcw size={13} /> {_ts('reset_filters_937d34')}
              </button>
            </div>
          ) : activeReport === 'completion' ? (
            <table className="table">
              <thead>
                <tr>
                  <th>{_ts('student_name_1f517a')}</th>
                  <th>{_ts('student_id_d40041')}</th>
                  <th>{_ts('course_name_0eda67')}</th>
                  <th>{_ts('cohort_batch_3cf85e')}</th>
                  <th>{_ts('syllabus_progress_eb90dc')}</th>
                  <th>{_ts('avg_assessment_score_0a1da5')}</th>
                  <th>{_ts('pending_submissions_51ea09')}</th>
                  <th>{_ts('completion_status_a07710')}</th>
                  <th>{_ts('last_activity_date_f1cbed')}</th>
                </tr>
              </thead>
              <tbody>
                {(completionRows as CourseCompletionRow[]).map((r, i) => (
                  <tr key={`${r.studentId}-${r.courseId}-${i}`}>
                    <td style={{ fontWeight: 600 }}>{r.studentName}</td>
                    <td><span className="badge badge-secondary" style={{ fontSize: '0.75rem' }}>{r.studentId}</span></td>
                    <td style={{ maxWidth: '220px' }}>
                      <div style={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.courseName}</div>
                      <div className="text-muted text-xs">{r.departmentName}</div>
                    </td>
                    <td>{r.cohortName}</td>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <div style={{ width: '60px', height: '6px', background: 'rgba(255,255,255,0.1)', borderRadius: '3px', overflow: 'hidden' }}>
                          <div style={{ width: `${r.syllabusProgress}%`, height: '100%', background: r.syllabusProgress >= 100 ? 'var(--success)' : 'var(--primary)' }} />
                        </div>
                        <span style={{ fontSize: '0.8rem', fontWeight: 600 }}>{r.syllabusProgress}%</span>
                      </div>
                    </td>
                    <td>
                      {r.avgAssessmentScore !== null ? (
                        <span style={{ fontWeight: 600, color: r.avgAssessmentScore >= 70 ? 'var(--success)' : 'var(--warning)' }}>
                          {r.avgAssessmentScore}%
                        </span>
                      ) : (
                        <span className="text-muted text-xs">{_ts('no_attempts_d69329')}</span>
                      )}
                    </td>
                    <td>
                      {r.pendingSubmissionsCount > 0 ? (
                        <span className="badge badge-warning">{r.pendingSubmissionsCount} {_ts('pending_7c6c2e')}</span>
                      ) : (
                        <span className="text-muted text-xs">0</span>
                      )}
                    </td>
                    <td>
                      <span className={`badge ${
                        r.completionStatus === 'Completed' ? 'badge-success' :
                        r.completionStatus === 'At Risk' ? 'badge-danger' :
                        'badge-primary'
                      }`}>
                        {r.completionStatus}
                      </span>
                    </td>
                    <td className="text-muted text-xs">
                      {new Date(r.lastActivityDate).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : activeReport === 'progress' ? (
            <table className="table">
              <thead>
                <tr>
                  <th>{_ts('student_name_1f517a')}</th>
                  <th>{_ts('student_id_d40041')}</th>
                  <th>{_ts('department_1d17cb')}</th>
                  <th>{_ts('cohort_d9f82a')}</th>
                  <th>{_ts('enrolled_courses_f1f0a2')}</th>
                  <th>{_ts('completed_courses_96dc7b')}</th>
                  <th>{_ts('avg_progress_c5a6b6')}</th>
                  <th>{_ts('avg_score_24b362')}</th>
                  <th>{_ts('certificates_5a6c0d')}</th>
                  <th>{_ts('standing_a66b28')}</th>
                  <th>{_ts('last_active_b32a44')}</th>
                </tr>
              </thead>
              <tbody>
                {(progressRows as LearnerProgressRow[]).map((r, i) => (
                  <tr key={`${r.studentId}-${i}`}>
                    <td style={{ fontWeight: 600 }}>{r.studentName}</td>
                    <td><span className="badge badge-secondary" style={{ fontSize: '0.75rem' }}>{r.studentId}</span></td>
                    <td>{r.departmentName}</td>
                    <td>{r.cohortName}</td>
                    <td>{r.enrolledCoursesCount}</td>
                    <td>{r.completedCoursesCount}</td>
                    <td>
                      <span style={{ fontWeight: 600 }}>{r.avgSyllabusProgress}%</span>
                    </td>
                    <td>
                      <span style={{ fontWeight: 600, color: r.avgAssessmentScore >= 75 ? 'var(--success)' : 'inherit' }}>
                        {r.avgAssessmentScore}%
                      </span>
                    </td>
                    <td>
                      {r.certificatesEarnedCount > 0 ? (
                        <span className="badge badge-success"><Award size={11} style={{ marginRight: '3px' }} />{r.certificatesEarnedCount}</span>
                      ) : (
                        <span className="text-muted text-xs">0</span>
                      )}
                    </td>
                    <td>
                      <span className={`badge ${
                        r.overallStanding === 'Dean\'s List' ? 'badge-primary' :
                        r.overallStanding === 'Good Standing' ? 'badge-success' :
                        'badge-warning'
                      }`}>
                        {r.overallStanding}
                      </span>
                    </td>
                    <td className="text-muted text-xs">{new Date(r.lastActivityDate).toLocaleDateString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : activeReport === 'assessment' ? (
            <table className="table">
              <thead>
                <tr>
                  <th>{_ts('assessment_title_86e7b2')}</th>
                  <th>{_ts('course_3730c9')}</th>
                  <th>{_ts('student_name_1f517a')}</th>
                  <th>{_ts('student_id_d40041')}</th>
                  <th>{_ts('cohort_d9f82a')}</th>
                  <th>{_ts('score_total_3733b2')}</th>
                  <th>{_ts('percentage_37be07')}</th>
                  <th>{_ts('result_8eea62')}</th>
                  <th>{_ts('evaluation_status_8a1fab')}</th>
                  <th>{_ts('submitted_at_626a47')}</th>
                </tr>
              </thead>
              <tbody>
                {(assessmentRows as AssessmentPerformanceRow[]).map((r, i) => (
                  <tr key={`${r.attemptId}-${i}`}>
                    <td style={{ fontWeight: 600 }}>{r.assessmentTitle}</td>
                    <td>{r.courseTitle}</td>
                    <td>{r.studentName}</td>
                    <td><span className="badge badge-secondary" style={{ fontSize: '0.75rem' }}>{r.studentRollNo}</span></td>
                    <td>{r.cohortName}</td>
                    <td>{r.score} / {r.totalMarks}</td>
                    <td>
                      <span style={{ fontWeight: 700, color: r.percentage >= 70 ? 'var(--success)' : 'var(--danger)' }}>
                        {r.percentage}%
                      </span>
                    </td>
                    <td>
                      <span className={`badge ${r.passed ? 'badge-success' : 'badge-danger'}`}>
                        {r.passed ? _ts('passed_a0d062') : _ts('failed_d7c8c8')}
                      </span>
                    </td>
                    <td><span className="badge badge-secondary">{r.evaluationStatus}</span></td>
                    <td className="text-muted text-xs">{new Date(r.submittedAt).toLocaleDateString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : activeReport === 'enrollment' ? (
            <table className="table">
              <thead>
                <tr>
                  <th>{_ts('student_name_1f517a')}</th>
                  <th>{_ts('student_id_d40041')}</th>
                  <th>{_ts('course_name_0eda67')}</th>
                  <th>{_ts('cohort_batch_3cf85e')}</th>
                  <th>{_ts('department_1d17cb')}</th>
                  <th>{_ts('enrollment_date_2052bf')}</th>
                  <th>{_ts('status_ec53a8')}</th>
                  <th>{_ts('syllabus_progress_eb90dc')}</th>
                  <th>{_ts('target_due_date_ccd788')}</th>
                  <th>{_ts('assigned_faculty_974222')}</th>
                </tr>
              </thead>
              <tbody>
                {(enrollmentRows as CourseEnrollmentRow[]).map((r, i) => (
                  <tr key={`${r.enrollmentId}-${i}`}>
                    <td style={{ fontWeight: 600 }}>{r.studentName}</td>
                    <td><span className="badge badge-secondary" style={{ fontSize: '0.75rem' }}>{r.rollNo}</span></td>
                    <td style={{ fontWeight: 600 }}>{r.courseName}</td>
                    <td>{r.cohortName}</td>
                    <td>{r.departmentName}</td>
                    <td className="text-muted text-xs">{new Date(r.enrolledAt).toLocaleDateString()}</td>
                    <td>
                      <span className={`badge ${r.status === 'Completed' ? 'badge-success' : 'badge-primary'}`}>
                        {r.status}
                      </span>
                    </td>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <div style={{ width: '60px', height: '6px', background: 'rgba(255,255,255,0.1)', borderRadius: '3px', overflow: 'hidden' }}>
                          <div style={{ width: `${r.syllabusProgress}%`, height: '100%', background: r.syllabusProgress >= 100 ? 'var(--success)' : 'var(--primary)' }} />
                        </div>
                        <span style={{ fontSize: '0.8rem', fontWeight: 600 }}>{r.syllabusProgress}%</span>
                      </div>
                    </td>
                    <td className="text-muted text-xs">{r.dueDate}</td>
                    <td>{r.assignedFacultyName}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <table className="table">
              <thead>
                <tr>
                  <th>{_ts('assessment_title_86e7b2')}</th>
                  <th>{_ts('course_3730c9')}</th>
                  <th>{_ts('student_name_1f517a')}</th>
                  <th>{_ts('student_id_d40041')}</th>
                  <th>{_ts('cohort_d9f82a')}</th>
                  <th>{_ts('status_ec53a8')}</th>
                  <th>{_ts('due_date_14c841')}</th>
                  <th>{_ts('days_pending_5df91f')}</th>
                  <th>{_ts('assigned_grader_7d2cf4')}</th>
                </tr>
              </thead>
              <tbody>
                {(pendingRows as PendingSubmissionRow[]).map((r, i) => (
                  <tr key={`${r.taskId}-${i}`}>
                    <td style={{ fontWeight: 600 }}>{r.assessmentTitle}</td>
                    <td>{r.courseTitle}</td>
                    <td>{r.studentName}</td>
                    <td><span className="badge badge-secondary" style={{ fontSize: '0.75rem' }}>{r.studentRollNo}</span></td>
                    <td>{r.cohortName}</td>
                    <td>
                      <span className={`badge ${r.status === 'assigned' ? 'badge-primary' : 'badge-warning'}`}>
                        {r.status === 'assigned' ? _ts('assigned_b12715') : _ts('unassigned_in_queue_36f9f1')}
                      </span>
                    </td>
                    <td className="text-muted text-xs">{r.dueDate}</td>
                    <td>
                      <span className="badge badge-danger">{r.daysPending} {_ts('days_44fdec')}</span>
                    </td>
                    <td>{r.assignedGraderName}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Curated Operational Reports Directory (Existing LMS Data) */}
      <div className="card">
        <h3 style={{ fontSize: '1.15rem', fontWeight: 700, marginBottom: '6px' }}>{_ts('curated_operational_reports_dire_2a4c90')}</h3>
        <p className="text-secondary text-sm" style={{ marginBottom: '16px' }}>
          {_ts('standardized_institutional_repor_082933')}
        </p>

        <div className="table-container">
          <table className="table">
            <thead>
              <tr>
                <th>{_ts('report_title_f149f6')}</th>
                <th>{_ts('category_3adbdb')}</th>
                <th>{_ts('definition_scope_ca82b9')}</th>
                <th>{_ts('matching_records_5253ee')}</th>
                <th>{_ts('quick_actions_57aee3')}</th>
              </tr>
            </thead>
            <tbody>
              {[
                { id: 'completion' as ReportType, title: _ts('course_completion_summary_515a6e'), category: 'Academic Progress', desc: 'Student-level completion rates, syllabus progress, and course statuses across authorized cohorts.', count: completionRows.length },
                { id: 'progress' as ReportType, title: _ts('learner_progress_report_4c6da1'), category: 'Student Insights', desc: 'Consolidated learner performance across multiple courses, average grades, and standing.', count: progressRows.length },
                { id: 'assessment' as ReportType, title: _ts('assessment_performance_d60199'), category: 'Evaluations', desc: 'Exam and quiz attempt records, percentage distributions, and pass/fail statuses.', count: assessmentRows.length },
                { id: 'enrollment' as ReportType, title: _ts('course_enrollment_summary_e44b55'), category: 'Enrollments & Roster', desc: 'Active student enrollments, cohort assignments, target deadlines, and syllabus progress.', count: enrollmentRows.length },
                { id: 'submissions' as ReportType, title: _ts('pending_submissions_51ea09'), category: 'Grading Oversight', desc: 'Unmarked assignments and quiz submissions with SLA turnaround tracking.', count: pendingRows.length },
              ].map((r) => (
                <tr key={r.id}>
                  <td>
                    <div style={{ fontWeight: 600 }}>{r.title}</div>
                    <div className="text-muted text-xs">{_ts('type_e659b5')} {r.id}</div>
                  </td>
                  <td>
                    <span className="badge badge-primary">{r.category}</span>
                  </td>
                  <td>
                    <div style={{ fontSize: '0.85rem' }}>{r.desc}</div>
                  </td>
                  <td>
                    <span className="badge badge-secondary">{r.count} {_ts('records_6e52c4')}</span>
                  </td>
                  <td>
                    <div style={{ display: 'flex', gap: '6px' }}>
                      <button
                        className="btn btn-secondary btn-sm"
                        onClick={() => {
                          setActiveReport(r.id);
                          window.scrollTo({ top: 300, behavior: 'smooth' });
                        }}
                      >
                        {_ts('preview_31fde7')}
                      </button>
                      <button
                        className="btn btn-secondary btn-sm"
                        onClick={() => handleExport('xlsx', r.id)}
                        disabled={isExporting || r.count === 0}
                        title={_ts('download_formatted_excel_xlsx_49ff85')}
                      >
                        <FileSpreadsheet size={13} color="var(--success)" /> .xlsx
                      </button>
                      <button
                        className="btn btn-secondary btn-sm"
                        onClick={() => handleExport('csv', r.id)}
                        disabled={isExporting || r.count === 0}
                        title={_ts('download_csv_csv_5b61e5')}
                      >
                        <Download size={13} /> .csv
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Scheduled Reports Modal */}
      {showScheduleModal && (
        <div className="modal-overlay" onClick={() => setShowScheduleModal(false)}>
          <div className="modal-card" style={{ maxWidth: '580px', maxHeight: '90vh', overflowY: 'auto' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 style={{ fontSize: '1.1rem', margin: 0 }}>{_ts('configure_automated_report_deliv_91ed75')}</h3>
              <button onClick={() => setShowScheduleModal(false)} style={{ color: 'var(--text-muted)' }}>
                ✕
              </button>
            </div>
            <div className="modal-body">
              <p className="text-secondary text-sm" style={{ marginBottom: '16px' }}>
                {_ts('receive_automated_summaries_deli_fd7868')}
              </p>

              {/* Existing active schedules */}
              {schedulesList.length > 0 && (
                <div style={{ marginBottom: '20px' }}>
                  <div style={{ fontSize: '0.82rem', fontWeight: 700, marginBottom: '8px', color: 'var(--text-secondary)' }}>
                    {_ts('active_delivery_schedules_cdaed7')}{schedulesList.length})
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {schedulesList.map((sch) => (
                      <div
                        key={sch.id}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          padding: '8px 12px',
                          borderRadius: '6px',
                          background: 'rgba(255, 255, 255, 0.04)',
                          border: '1px solid var(--border-subtle)',
                          fontSize: '0.8rem',
                        }}
                      >
                        <div>
                          <div style={{ fontWeight: 600 }}>{sch.reportType} ({sch.cadence})</div>
                          <div className="text-muted text-xs">{sch.recipients?.join(', ')} • {sch.format.toUpperCase()}</div>
                        </div>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => {
                            deleteReportSchedule(sch.id).then(() => {
                              setSchedulesList((prev) => prev.filter((s) => s.id !== sch.id));
                            }).catch(() => {});
                          }}
                          style={{ padding: '4px 8px', color: 'var(--danger)' }}
                          title={_ts('delete_schedule_4ae472')}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="form-group">
                <label className="form-label">{_ts('report_type_f5a5db')}</label>
                <select
                  className="form-select"
                  value={newScheduleReportType}
                  onChange={(e) => setNewScheduleReportType(e.target.value)}
                >
                  <option value="enrollment">{_ts('course_enrollment_summary_e44b55')}</option>
                  <option value="completion">{_ts('course_completion_summary_515a6e')}</option>
                  <option value="progress">{_ts('learner_progress_report_4c6da1')}</option>
                  <option value="assessment">{_ts('assessment_performance_d60199')}</option>
                  <option value="submissions">{_ts('pending_submissions_digest_72feb3')}</option>
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">{_ts('delivery_cadence_c7e5d5')}</label>
                <select
                  className="form-select"
                  value={newScheduleCadence}
                  onChange={(e) => setNewScheduleCadence(e.target.value as any)}
                >
                  <option value="weekly">{_ts('every_monday_at_08_00_am_weekly__0b4cd9')}</option>
                  <option value="monthly">1st Day of Each Month (Monthly Governance Summary)</option>
                  <option value="daily">{_ts('daily_incident_proctoring_digest_ecca5a')}</option>
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">{_ts('export_format_fbbffb')}</label>
                <select
                  className="form-select"
                  value={newScheduleFormat}
                  onChange={(e) => setNewScheduleFormat(e.target.value as any)}
                >
                  <option value="xlsx">{_ts('excel_workbook_xlsx_dcc3c1')}</option>
                  <option value="csv">{_ts('comma_separated_values_csv_92da1c')}</option>
                  <option value="both">{_ts('both_formats_xlsx_csv_9c21d2')}</option>
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">{_ts('recipient_distribution_emails_co_ed1d46')}</label>
                <input
                  type="text"
                  value={newScheduleRecipients}
                  onChange={(e) => setNewScheduleRecipients(e.target.value)}
                  className="form-input"
                />
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={() => setShowScheduleModal(false)}>{_ts('cancel_ea4788')}</button>
              <button
                className="btn btn-primary"
                disabled={isSavingSchedule}
                onClick={async () => {
                  setIsSavingSchedule(true);
                  try {
                    const recipients = newScheduleRecipients.split(',').map((s) => s.trim()).filter(Boolean);
                    const created = await createReportSchedule({
                      reportType: newScheduleReportType,
                      cadence: newScheduleCadence,
                      format: newScheduleFormat,
                      recipients: recipients.length > 0 ? recipients : [user?.email || 'admin@lms.demo'],
                    });
                    setSchedulesList((prev) => [created, ...prev]);
                    setExportNotice('Automated scheduled delivery registered successfully in PostgreSQL database.');
                    setShowScheduleModal(false);
                    setTimeout(() => setExportNotice(null), 3500);
                  } catch (err: any) {
                    alert(err?.message || 'Failed to save delivery schedule');
                  } finally {
                    setIsSavingSchedule(false);
                  }
                }}
              >
                {isSavingSchedule ? 'Saving...' : _ts('save_schedule_1ad6ed')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
