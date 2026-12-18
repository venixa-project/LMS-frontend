import React, { useState, useMemo } from 'react';
import { useAuthStore } from '../../../lib/store';
import { useGradingStore, StudentAssessmentSummary } from '../../../lib/gradingStore';
import { useCourseStore } from '../../../lib/courseStore';
import { usePeopleStore } from '../../../lib/peopleStore';
import {
  Users, CheckCircle2, Clock, Sparkles, TrendingUp, Award,
  Search, Filter, X, ChevronRight, Eye, Calendar, RefreshCw, FileText
} from 'lucide-react';
import { useTranslation } from 'react-i18next';

interface AiScoreSuggestionsDashboardProps {
  onOpenStudentDrawer: (studentId: string) => void;
  onOpenSubmissionModal: (attemptId: string) => void;
}

export const AiScoreSuggestionsDashboard: React.FC<AiScoreSuggestionsDashboardProps> = ({
  onOpenStudentDrawer,
  onOpenSubmissionModal,
}) => {
  const { t: _ts } = useTranslation('screens');
  const { user } = useAuthStore();
  const { attempts, tasks, acceptAiScore } = useGradingStore();

  const isFaculty = user?.activeRole === 'trainer' || user?.activeRole === 'instructor' || user?.activeRole === 'grader';
  const isAdmin = user?.activeRole === 'platform_admin' || user?.activeRole === 'org_admin' || user?.activeRole === 'lms_admin';

  // Faculty course scope
  const authorizedCourseIds = useMemo(() => {
    if (isFaculty) {
      if (user?.eligibleCourseIds && user.eligibleCourseIds.length > 0) {
        return user.eligibleCourseIds;
      }
      return [];
    }
    return undefined; // Admin can view all
  }, [isFaculty, user]);

  // Filter state
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedCourse, setSelectedCourse] = useState<string>('all');
  const [selectedType, setSelectedType] = useState<string>('all');
  const [selectedStatus, setSelectedStatus] = useState<string>('all');
  const [selectedScoreRange, setSelectedScoreRange] = useState<string>('all');
  const [selectedDateRange, setSelectedDateRange] = useState<string>('all');
  const [selectedFaculty, setSelectedFaculty] = useState<string>('all');

  // Instructor list for Admin dropdown
  const facultyList = useMemo(() => {
    return usePeopleStore.getState().users.filter((u) => u.activeRole === 'trainer' || u.activeRole === 'instructor');
  }, []);

  // Filter courses available in dropdown
  const availableCourses = useMemo(() => {
    const storeCourses = useCourseStore.getState().courses || [];
    const attemptCourses = attempts
      .filter((a) => a.courseId && a.courseTitle)
      .map((a) => ({ id: a.courseId!, title: a.courseTitle! }));

    const mergedMap = new Map<string, { id: string; title: string }>();
    storeCourses.forEach((c) => mergedMap.set(c.id, { id: c.id, title: c.title }));
    attemptCourses.forEach((c) => {
      if (!mergedMap.has(c.id)) mergedMap.set(c.id, c);
    });

    const list = Array.from(mergedMap.values());
    if (isFaculty && authorizedCourseIds && authorizedCourseIds.length > 0) {
      return list.filter((c) => authorizedCourseIds.includes(c.id));
    }
    return list;
  }, [isFaculty, authorizedCourseIds, attempts]);

  // 1. First scope attempts by RBAC (Faculty vs Admin) and Admin faculty filter
  const scopedAttempts = useMemo(() => {
    return attempts.filter((att) => {
      // Faculty scope
      if (isFaculty && authorizedCourseIds && authorizedCourseIds.length > 0) {
        if (att.courseId && !authorizedCourseIds.includes(att.courseId)) {
          return false;
        }
      }

      // Admin faculty filter
      if (isAdmin && selectedFaculty !== 'all') {
        const targetFaculty = facultyList.find((f) => f.id === selectedFaculty);
        if (targetFaculty?.eligibleCourseIds && att.courseId) {
          if (!targetFaculty.eligibleCourseIds.includes(att.courseId)) {
            return false;
          }
        }
      }

      return true;
    });
  }, [attempts, isFaculty, authorizedCourseIds, isAdmin, selectedFaculty, facultyList]);

  // 2. Aggregate attempts per student to build unique student rows
  const studentSummaries = useMemo<StudentAssessmentSummary[]>(() => {
    const studentMap = new Map<string, typeof scopedAttempts>();

    scopedAttempts.forEach((att) => {
      if (!studentMap.has(att.learnerId)) {
        studentMap.set(att.learnerId, []);
      }
      studentMap.get(att.learnerId)!.push(att);
    });

    const summaries: StudentAssessmentSummary[] = [];

    studentMap.forEach((attList, studentId) => {
      const first = attList[0];
      const completedList = attList.filter(
        (a) => a.evaluationStatus === 'published' || a.status === 'results_released'
      );
      const pendingList = attList.filter(
        (a) => a.evaluationStatus !== 'published' && a.status !== 'results_released'
      );

      const hasAiReview = attList.some((a) => a.evaluationStatus === 'ai_review_required');
      const hasAwaitingApproval = attList.some((a) => a.evaluationStatus === 'awaiting_human_approval');
      const hasPendingEval = pendingList.length > 0 && !hasAiReview && !hasAwaitingApproval;

      // Determine overall status
      let overallStatus: StudentAssessmentSummary['overallStatus'] = 'Passed';
      if (hasAiReview) {
        overallStatus = 'AI Review Required';
      } else if (hasAwaitingApproval) {
        overallStatus = 'Awaiting Human Approval';
      } else if (hasPendingEval) {
        overallStatus = 'Pending Evaluation';
      } else if (completedList.some((a) => a.passed === false)) {
        overallStatus = 'Failed';
      } else {
        overallStatus = 'Passed';
      }

      // Average score among completed
      const avgScore =
        completedList.length > 0
          ? Math.round(
              completedList.reduce((acc, curr) => acc + (curr.percentage || 0), 0) /
                completedList.length
            )
          : attList.some((a) => a.percentage !== undefined)
          ? Math.round(
              attList.reduce((acc, curr) => acc + (curr.percentage || 0), 0) / attList.length
            )
          : 0;

      // Latest score & date
      const sortedByDate = [...attList].sort((a, b) => {
        const dateA = new Date(a.submittedAt || a.startedAt || 0).getTime();
        const dateB = new Date(b.submittedAt || b.startedAt || 0).getTime();
        return dateB - dateA;
      });

      const latestAtt = sortedByDate[0];
      const latestScore = latestAtt.percentage !== undefined ? latestAtt.percentage : latestAtt.score || 0;
      const latestDate = latestAtt.submittedAt || latestAtt.startedAt || '';

      const courseIds = Array.from(new Set(attList.map((a) => a.courseId).filter(Boolean))) as string[];
      const courseTitles = Array.from(new Set(attList.map((a) => a.courseTitle).filter(Boolean))) as string[];

      summaries.push({
        studentId,
        studentName: first.learnerName,
        studentEmail: first.learnerEmail || `${first.learnerId}@lms.demo`,
        studentRollNo: first.learnerRollNo || 'STU-ID',
        studentAvatar: first.learnerAvatar || '',
        department: first.learnerDepartment || 'Software Engineering',
        courseIds,
        courseTitles,
        totalAssigned: attList.length,
        completedCount: completedList.length,
        pendingCount: pendingList.length,
        averageScore: avgScore,
        latestScore,
        latestAssessmentDate: latestDate,
        overallStatus,
      });
    });

    return summaries;
  }, [scopedAttempts]);

  // 3. Apply Multi-Faceted Filters
  const filteredStudents = useMemo(() => {
    const now = new Date().getTime();

    return studentSummaries.filter((student) => {
      // Search: name, rollNo, email
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchName = student.studentName.toLowerCase().includes(q);
        const matchRoll = student.studentRollNo.toLowerCase().includes(q);
        const matchEmail = student.studentEmail.toLowerCase().includes(q);
        if (!matchName && !matchRoll && !matchEmail) return false;
      }

      // Course filter
      if (selectedCourse !== 'all') {
        if (!student.courseIds.includes(selectedCourse)) return false;
      }

      // Status filter
      if (selectedStatus !== 'all') {
        if (student.overallStatus !== selectedStatus) return false;
      }

      // Score range filter
      if (selectedScoreRange !== 'all') {
        const score = student.averageScore;
        if (selectedScoreRange === '90-100' && (score < 90 || score > 100)) return false;
        if (selectedScoreRange === '75-89' && (score < 75 || score > 89)) return false;
        if (selectedScoreRange === '60-74' && (score < 60 || score > 74)) return false;
        if (selectedScoreRange === 'lt-60' && score >= 60) return false;
      }

      // Assessment Type filter
      if (selectedType !== 'all') {
        const studentAtts = scopedAttempts.filter((a) => a.learnerId === student.studentId);
        const hasType = studentAtts.some((a) => a.assessmentType === selectedType);
        if (!hasType) return false;
      }

      // Date Range filter
      if (selectedDateRange !== 'all') {
        if (!student.latestAssessmentDate) return false;
        const itemDate = new Date(student.latestAssessmentDate).getTime();
        const diffDays = (now - itemDate) / (1000 * 3600 * 24);
        if (selectedDateRange === 'today' && diffDays > 1) return false;
        if (selectedDateRange === '7days' && diffDays > 7) return false;
        if (selectedDateRange === '30days' && diffDays > 30) return false;
      }

      return true;
    });
  }, [studentSummaries, searchQuery, selectedCourse, selectedStatus, selectedScoreRange, selectedType, selectedDateRange, scopedAttempts]);

  // 4. Calculate live summary metrics based on filtered records
  const metrics = useMemo(() => {
    const totalStudents = filteredStudents.length;

    // Filter scoped attempts for the filtered students
    const activeStudentIds = new Set(filteredStudents.map((s) => s.studentId));
    const relevantAttempts = scopedAttempts.filter((a) => activeStudentIds.has(a.learnerId));

    const completed = relevantAttempts.filter(
      (a) => a.evaluationStatus === 'published' || a.status === 'results_released'
    ).length;

    const pending = relevantAttempts.filter(
      (a) => a.evaluationStatus !== 'published' && a.status !== 'results_released'
    ).length;

    const aiSuggestionsAwaitingReview = relevantAttempts.filter(
      (a) => a.evaluationStatus === 'ai_review_required'
    ).length;

    const avgScore =
      filteredStudents.length > 0
        ? Math.round(
            filteredStudents.reduce((acc, curr) => acc + curr.averageScore, 0) /
              filteredStudents.length
          )
        : 0;

    const passedStudents = filteredStudents.filter((s) => s.overallStatus === 'Passed').length;
    const completedStudents = filteredStudents.filter(
      (s) => s.overallStatus === 'Passed' || s.overallStatus === 'Failed'
    ).length;

    const passRate =
      completedStudents > 0
        ? Math.round((passedStudents / completedStudents) * 100)
        : filteredStudents.length > 0
        ? Math.round((passedStudents / filteredStudents.length) * 100)
        : 0;

    return {
      totalStudents,
      completed,
      pending,
      aiSuggestionsAwaitingReview,
      avgScore,
      passRate,
    };
  }, [filteredStudents, scopedAttempts]);

  const handleClearFilters = () => {
    setSearchQuery('');
    setSelectedCourse('all');
    setSelectedType('all');
    setSelectedStatus('all');
    setSelectedScoreRange('all');
    setSelectedDateRange('all');
    setSelectedFaculty('all');
  };

  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    selectedCourse !== 'all' ||
    selectedType !== 'all' ||
    selectedStatus !== 'all' ||
    selectedScoreRange !== 'all' ||
    selectedDateRange !== 'all' ||
    selectedFaculty !== 'all';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* 1. Summary Cards (6 Compact Metric Cards) */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
          gap: '14px',
        }}
      >
        {/* Total Students Assessed */}
        <div
          className="card"
          style={{
            padding: '16px',
            margin: 0,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            borderLeft: '4px solid var(--primary)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
            <span className="text-muted text-xs" style={{ fontWeight: 600, textTransform: 'uppercase' }}>
              {_ts('students_assessed_2ab3a8')}
            </span>
            <Users size={16} color="var(--primary)" />
          </div>
          <div style={{ fontSize: '1.65rem', fontWeight: 800, color: 'var(--text-main)', lineHeight: 1 }}>
            {metrics.totalStudents}
          </div>
          <div className="text-muted text-xs" style={{ marginTop: '6px' }}>
            {_ts('in_current_filter_scope_9b8cd5')}
          </div>
        </div>

        {/* Assessments Completed */}
        <div
          className="card"
          style={{
            padding: '16px',
            margin: 0,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            borderLeft: '4px solid var(--success)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
            <span className="text-muted text-xs" style={{ fontWeight: 600, textTransform: 'uppercase' }}>
              {_ts('completed_07ca50')}
            </span>
            <CheckCircle2 size={16} color="var(--success)" />
          </div>
          <div style={{ fontSize: '1.65rem', fontWeight: 800, color: 'var(--success)', lineHeight: 1 }}>
            {metrics.completed}
          </div>
          <div className="text-muted text-xs" style={{ marginTop: '6px' }}>
            {_ts('graded_released_2dc359')}
          </div>
        </div>

        {/* Pending Evaluations */}
        <div
          className="card"
          style={{
            padding: '16px',
            margin: 0,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            borderLeft: '4px solid var(--warning)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
            <span className="text-muted text-xs" style={{ fontWeight: 600, textTransform: 'uppercase' }}>
              {_ts('pending_eval_514beb')}
            </span>
            <Clock size={16} color="var(--warning)" />
          </div>
          <div style={{ fontSize: '1.65rem', fontWeight: 800, color: 'var(--warning)', lineHeight: 1 }}>
            {metrics.pending}
          </div>
          <div className="text-muted text-xs" style={{ marginTop: '6px' }}>
            {_ts('awaiting_human_sign_off_241b28')}
          </div>
        </div>

        {/* AI Suggestions Awaiting Review */}
        <div
          className="card"
          style={{
            padding: '16px',
            margin: 0,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            borderLeft: '4px solid #8b5cf6',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
            <span className="text-muted text-xs" style={{ fontWeight: 600, textTransform: 'uppercase' }}>
              {_ts('ai_review_ready_865898')}
            </span>
            <Sparkles size={16} color="#8b5cf6" />
          </div>
          <div style={{ fontSize: '1.65rem', fontWeight: 800, color: '#8b5cf6', lineHeight: 1 }}>
            {metrics.aiSuggestionsAwaitingReview}
          </div>
          <div className="text-muted text-xs" style={{ marginTop: '6px' }}>
            {_ts('acuity_llm_v2_scored_ffa96d')}
          </div>
        </div>

        {/* Average Score */}
        <div
          className="card"
          style={{
            padding: '16px',
            margin: 0,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            borderLeft: '4px solid var(--info)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
            <span className="text-muted text-xs" style={{ fontWeight: 600, textTransform: 'uppercase' }}>
              {_ts('average_score_1a4f20')}
            </span>
            <TrendingUp size={16} color="var(--info)" />
          </div>
          <div style={{ fontSize: '1.65rem', fontWeight: 800, color: 'var(--text-main)', lineHeight: 1 }}>
            {metrics.avgScore}%
          </div>
          <div className="text-muted text-xs" style={{ marginTop: '6px' }}>
            {_ts('across_all_attempts_08bcc5')}
          </div>
        </div>

        {/* Pass Rate */}
        <div
          className="card"
          style={{
            padding: '16px',
            margin: 0,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            borderLeft: '4px solid #10b981',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
            <span className="text-muted text-xs" style={{ fontWeight: 600, textTransform: 'uppercase' }}>
              {_ts('pass_rate_308ab2')}
            </span>
            <Award size={16} color="#10b981" />
          </div>
          <div style={{ fontSize: '1.65rem', fontWeight: 800, color: '#10b981', lineHeight: 1 }}>
            {metrics.passRate}%
          </div>
          <div className="text-muted text-xs" style={{ marginTop: '6px' }}>
            {_ts('benchmark_60_4aa106')}
          </div>
        </div>
      </div>

      {/* 2. Compact Multi-Filter Bar */}
      <div
        className="card"
        style={{
          padding: '14px 18px',
          margin: 0,
          background: 'var(--bg-card)',
          display: 'flex',
          flexDirection: 'column',
          gap: '12px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Filter size={16} color="var(--primary)" />
            <span style={{ fontWeight: 700, fontSize: '0.875rem' }}>{_ts('assessment_analytics_filters_92dff3')}</span>
            <span className="badge badge-neutral text-xs">
              {_ts('showing_b4e610')} {filteredStudents.length} {_ts('of_8bf885')} {studentSummaries.length} {_ts('students_aba064')}
            </span>
          </div>

          {hasActiveFilters && (
            <button
              className="btn btn-secondary btn-sm"
              onClick={handleClearFilters}
              style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '0.75rem', padding: '4px 8px' }}
            >
              <X size={12} /> {_ts('clear_all_filters_f040e7')}
            </button>
          )}
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
            gap: '10px',
            alignItems: 'center',
          }}
        >
          {/* Search by student name, rollNo, email */}
          <div style={{ position: 'relative', minWidth: '180px' }}>
            <Search size={14} style={{ position: 'absolute', left: '10px', top: '10px', color: 'var(--text-muted)' }} />
            <input
              type="text"
              placeholder={_ts('search_name_id_email_2e6826')}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="form-input"
              style={{ paddingLeft: '32px', height: '34px', fontSize: '0.825rem' }}
            />
          </div>

          {/* Course filter */}
          <select
            value={selectedCourse}
            onChange={(e) => setSelectedCourse(e.target.value)}
            className="form-select"
            style={{ height: '34px', fontSize: '0.825rem' }}
          >
            <option value="all">{_ts('all_courses_96eb58')}</option>
            {availableCourses.map((c) => (
              <option key={c.id} value={c.id}>{c.title}</option>
            ))}
          </select>

          {/* Assessment Type */}
          <select
            value={selectedType}
            onChange={(e) => setSelectedType(e.target.value)}
            className="form-select"
            style={{ height: '34px', fontSize: '0.825rem' }}
          >
            <option value="all">{_ts('all_types_90b2f7')}</option>
            <option value="quiz">{_ts('quiz_ab458f')}</option>
            <option value="assignment">{_ts('assignment_f3b92f')}</option>
            <option value="exam">{_ts('exam_b66068')}</option>
            <option value="capstone">{_ts('capstone_c1d915')}</option>
          </select>

          {/* Assessment Status */}
          <select
            value={selectedStatus}
            onChange={(e) => setSelectedStatus(e.target.value)}
            className="form-select"
            style={{ height: '34px', fontSize: '0.825rem' }}
          >
            <option value="all">{_ts('all_statuses_a775fc')}</option>
            <option value="Passed">{_ts('passed_a0d062')}</option>
            <option value="Failed">{_ts('failed_d7c8c8')}</option>
            <option value="Pending Evaluation">{_ts('pending_evaluation_99dc3a')}</option>
            <option value="AI Review Required">{_ts('ai_review_required_17d191')}</option>
            <option value="Awaiting Human Approval">{_ts('awaiting_human_approval_ecd805')}</option>
          </select>

          {/* Score Range */}
          <select
            value={selectedScoreRange}
            onChange={(e) => setSelectedScoreRange(e.target.value)}
            className="form-select"
            style={{ height: '34px', fontSize: '0.825rem' }}
          >
            <option value="all">{_ts('all_score_ranges_f36167')}</option>
            <option value="90-100">90% – 100% (High)</option>
            <option value="75-89">75% – 89% (Good)</option>
            <option value="60-74">60% – 74% (Pass)</option>
            <option value="lt-60">{_ts('lt_60_below_pass_f7983d')}</option>
          </select>

          {/* Date Range */}
          <select
            value={selectedDateRange}
            onChange={(e) => setSelectedDateRange(e.target.value)}
            className="form-select"
            style={{ height: '34px', fontSize: '0.825rem' }}
          >
            <option value="all">{_ts('all_time_85fb1a')}</option>
            <option value="today">{_ts('today_1dd1c5')}</option>
            <option value="7days">{_ts('last_7_days_4b2994')}</option>
            <option value="30days">{_ts('last_30_days_015a82')}</option>
          </select>

          {/* Faculty / Instructor filter for Institution Admin */}
          {isAdmin && (
            <select
              value={selectedFaculty}
              onChange={(e) => setSelectedFaculty(e.target.value)}
              className="form-select"
              style={{ height: '34px', fontSize: '0.825rem', borderColor: 'var(--primary)' }}
            >
              <option value="all">{_ts('all_faculty_institution_scope_139d8d')}</option>
              {facultyList.map((f) => (
                <option key={f.id} value={f.id}>{f.displayName || `${f.firstName} ${f.lastName}`}</option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* 3. Student Assessment Table */}
      <div className="card" style={{ margin: 0, padding: 0, overflow: 'hidden' }}>
        {filteredStudents.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '48px 16px' }}>
            <FileText size={40} color="var(--text-muted)" style={{ margin: '0 auto 12px auto' }} />
            <h4 style={{ fontSize: '1.05rem', margin: '0 0 6px 0', fontWeight: 700 }}>
              {_ts('no_student_assessment_records_fo_b8ce75')}
            </h4>
            <p className="text-secondary text-sm" style={{ margin: '0 0 16px 0' }}>
              {_ts('no_students_match_the_current_se_aa61d8')}
            </p>
            <button className="btn btn-secondary btn-sm" onClick={handleClearFilters}>
              {_ts('clear_all_filters_f040e7')}
            </button>
          </div>
        ) : (
          <div className="table-container">
            <table className="table" style={{ fontSize: '0.85rem' }}>
              <thead>
                <tr>
                  <th>{_ts('student_name_profile_eed496')}</th>
                  <th>{_ts('student_id_d40041')}</th>
                  <th>{_ts('course_scope_f0bbea')}</th>
                  <th style={{ textAlign: 'center' }}>{_ts('completed_07ca50')}</th>
                  <th style={{ textAlign: 'center' }}>{_ts('pending_2d13df')}</th>
                  <th>{_ts('avg_score_24b362')}</th>
                  <th>{_ts('latest_score_96dbab')}</th>
                  <th>{_ts('last_assessment_date_85d2b0')}</th>
                  <th>{_ts('overall_status_58d4fc')}</th>
                  <th style={{ textAlign: 'right' }}>{_ts('action_004bf6')}</th>
                </tr>
              </thead>
              <tbody>
                {filteredStudents.map((st) => {
                  let statusBadgeClass = 'badge-primary';
                  if (st.overallStatus === 'Passed') statusBadgeClass = 'badge-completed';
                  else if (st.overallStatus === 'Failed') statusBadgeClass = 'badge-failed';
                  else if (st.overallStatus === 'AI Review Required') statusBadgeClass = 'badge-warning';
                  else if (st.overallStatus === 'Awaiting Human Approval') statusBadgeClass = 'badge-draft';
                  else if (st.overallStatus === 'Pending Evaluation') statusBadgeClass = 'badge-info';

                  return (
                    <tr
                      key={st.studentId}
                      style={{ cursor: 'pointer' }}
                      onClick={() => onOpenStudentDrawer(st.studentId)}
                    >
                      {/* Student Name & Profile */}
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                          <div
                            style={{
                              width: '34px',
                              height: '34px',
                              borderRadius: '50%',
                              background: 'linear-gradient(135deg, var(--primary), #818cf8)',
                              color: '#fff',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              fontWeight: 700,
                              fontSize: '0.85rem',
                              flexShrink: 0,
                            }}
                          >
                            {st.studentName.charAt(0)}
                          </div>
                          <div>
                            <div style={{ fontWeight: 600, color: 'var(--text-main)' }}>
                              {st.studentName}
                            </div>
                            <div className="text-muted text-xs">
                              {st.studentEmail}
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* Student ID */}
                      <td>
                        <span className="badge badge-neutral text-xs">
                          {st.studentRollNo}
                        </span>
                      </td>

                      {/* Course */}
                      <td>
                        <div style={{ maxWidth: '180px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {st.courseTitles.length > 0 ? (
                            <span title={st.courseTitles.join(', ')}>
                              {st.courseTitles[0]}
                              {st.courseTitles.length > 1 && (
                                <span className="text-muted text-xs" style={{ marginLeft: '4px' }}>
                                  (+{st.courseTitles.length - 1} {_ts('more_6054f0')}
                                </span>
                              )}
                            </span>
                          ) : (
                            <span className="text-muted text-xs">—</span>
                          )}
                        </div>
                      </td>

                      {/* Completed */}
                      <td style={{ textAlign: 'center', fontWeight: 600, color: 'var(--success)' }}>
                        {st.completedCount}
                      </td>

                      {/* Pending */}
                      <td style={{ textAlign: 'center', fontWeight: 600, color: st.pendingCount > 0 ? 'var(--warning)' : 'var(--text-muted)' }}>
                        {st.pendingCount}
                      </td>

                      {/* Average Score */}
                      <td>
                        <span style={{ fontWeight: 700, color: st.averageScore >= 75 ? 'var(--success)' : st.averageScore >= 60 ? 'var(--primary)' : 'var(--danger)' }}>
                          {st.averageScore}%
                        </span>
                      </td>

                      {/* Latest Score */}
                      <td>
                        <strong style={{ color: 'var(--text-main)' }}>
                          {st.latestScore}%
                        </strong>
                      </td>

                      {/* Last Assessment Date */}
                      <td>
                        {st.latestAssessmentDate ? (
                          new Date(st.latestAssessmentDate).toLocaleDateString('en-US', {
                            month: 'short',
                            day: 'numeric',
                            year: 'numeric',
                          })
                        ) : (
                          '—'
                        )}
                      </td>

                      {/* Overall Status */}
                      <td>
                        <span className={`badge ${statusBadgeClass} text-xs`}>
                          {st.overallStatus}
                        </span>
                      </td>

                      {/* Action */}
                      <td style={{ textAlign: 'right' }}>
                        <button
                          className="btn btn-secondary btn-sm"
                          style={{ padding: '4px 10px', fontSize: '0.75rem', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenStudentDrawer(st.studentId);
                          }}
                        >
                          <Eye size={12} /> {_ts('view_details_5d5cd2')}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
