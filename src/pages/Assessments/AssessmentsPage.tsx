import React, { useState, useEffect, useCallback } from 'react';
import { useAuthStore } from '../../lib/store';
import { useAssessmentStore } from '../../lib/assessmentStore';
import { useCourseStore } from '../../lib/courseStore';
import { useCohortStore } from '../../lib/cohortStore';
import { Assessment } from '../../types';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { isValidUrl } from '../../lib/validation';
import { CreateAssessmentModal } from './components/CreateAssessmentModal';
import { ExamPaperPreviewModal } from './components/ExamPaperPreviewModal';
import { ConfirmationModal } from '../../components/ConfirmationModal';
import { AssignmentGradingModal, CourseAssignment, StudentSubmissionRecord } from './components/AssignmentGradingModal';
import {
  fetchAssignmentsApi,
  createAssignmentApi,
  submitAssignmentDeliverableApi,
  gradeAssignmentSubmissionApi,
} from '../../api/assignment.api';
import {
  ClipboardCheck, Plus, Clock, Award, Shield, Eye,
  Play, CheckCircle2, X, AlertTriangle, Sparkles, HelpCircle,
  FileText, Upload, Calendar, PenTool, Check, Filter, Trash2, Edit3, ArrowUpRight, Video, Copy, Share2, RefreshCw
} from 'lucide-react';
import { useTranslation } from 'react-i18next';

interface Props {
  defaultTab?: 'assessments' | 'assignments' | 'results';
}

export const AssessmentsPage: React.FC<Props> = ({ defaultTab = 'assessments' }) => {
  const { t: _ts } = useTranslation('screens');
  const { user } = useAuthStore();
  const isFaculty = user?.activeRole === 'trainer' || user?.activeRole === 'instructor';
  const isLearner = user?.activeRole === 'student' || user?.activeRole === 'learner';
  const navigate = useNavigate();
  const location = useLocation();

  const getTabFromPath = (path: string): 'assessments' | 'assignments' | 'results' => {
    if (path.includes('assignments')) return 'assignments';
    if (path.includes('results')) return 'results';
    if (path.includes('assessments')) return 'assessments';
    return defaultTab;
  };

  const [activeTab, setActiveTab] = useState<'assessments' | 'assignments' | 'results'>(() => getTabFromPath(location.pathname));

  useEffect(() => {
    const tabFromPath = getTabFromPath(location.pathname);
    setActiveTab(tabFromPath);
  }, [location.pathname, defaultTab]);

  const {
    assessments,
    drafts,
    addAssessment,
    saveDraft,
    deleteAssessment,
    deleteDraft,
    publishAssessment,
    myAttempts,
    fetchAssessments,
    fetchMyAttempts
  } = useAssessmentStore();

  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [editingDraft, setEditingDraft] = useState<Assessment | null>(null);
  const [previewAssessment, setPreviewAssessment] = useState<Assessment | null>(null);
  const [publishedPopupAssessment, setPublishedPopupAssessment] = useState<Assessment | null>(null);
  const [assessmentStatusFilter, setAssessmentStatusFilter] = useState<'published' | 'drafts'>('published');
  const [isAssignmentModalOpen, setIsAssignmentModalOpen] = useState(false);
  const [selectedCourseFilter, setSelectedCourseFilter] = useState('all');
  const [notice, setNotice] = useState<string | null>(null);

  // Custom Delete Confirmation Modal State
  const [deleteModalConfig, setDeleteModalConfig] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    onConfirm: () => void;
  }>({
    isOpen: false,
    title: '',
    message: '',
    onConfirm: () => {},
  });

  // Student assignment submission modal state
  const [submittingAssignment, setSubmittingAssignment] = useState<CourseAssignment | null>(null);
  const [viewingAssignment, setViewingAssignment] = useState<CourseAssignment | null>(null);
  const [gradingAssignment, setGradingAssignment] = useState<CourseAssignment | null>(null);
  const [submissionDeliverable, setSubmissionDeliverable] = useState('');
  const [submissionNotes, setSubmissionNotes] = useState('');
  const [submissionError, setSubmissionError] = useState<string | null>(null);
  const [honorCodeAgreed, setHonorCodeAgreed] = useState(false);
  const [assignmentFilter, setAssignmentFilter] = useState<'all' | 'pending' | 'submitted' | 'graded'>('all');
  const [breakdownAttempt, setBreakdownAttempt] = useState<any | null>(null);

  useEffect(() => {
    fetchAssessments();
    if (isLearner) {
      fetchMyAttempts();
    }
  }, [fetchAssessments, fetchMyAttempts, isLearner]);

  const showNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 4000);
  };

  // Faculty & Learner course reactive subscription
  const { courses, enrollments, fetchCourses: fetchAllCourses } = useCourseStore();
  const cohorts = useCohortStore((state) => state.cohorts);
  const fetchCohorts = useCohortStore((state) => state.fetchCohorts);
  useEffect(() => {
    if (isLearner) void fetchCohorts();
  }, [fetchCohorts, isLearner]);
  const accessibleCourseIds = new Set([
    ...enrollments
      .filter((enrollment) => enrollment.status === 'active' && enrollment.courseId)
      .map((enrollment) => enrollment.courseId as string),
    ...cohorts
      .filter((cohort) => cohort.courseId && cohort.studentIds?.includes(user?.id || ''))
      .map((cohort) => cohort.courseId as string),
  ]);
  const assignedCourses = isLearner
    ? courses.filter((course) => accessibleCourseIds.has(course.id))
    : courses;
  useEffect(() => {
    fetchAllCourses();
  }, [fetchAllCourses]);

  const [assignments, setAssignments] = useState<CourseAssignment[]>([]);
  const [isLoadingAssignments, setIsLoadingAssignments] = useState(false);

  const loadBackendAssignments = useCallback(async () => {
    try {
      setIsLoadingAssignments(true);
      const data = await fetchAssignmentsApi();
      if (Array.isArray(data)) {
        setAssignments(data);
      }
    } catch (err) {
      console.warn('Could not load assignments from backend API:', err);
    } finally {
      setIsLoadingAssignments(false);
    }
  }, []);

  useEffect(() => {
    try {
      localStorage.removeItem('venilearn_assignments');
    } catch {}
    loadBackendAssignments();
  }, [loadBackendAssignments]);

  const handleSubmitDeliverable = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmissionError(null);
    if (!submittingAssignment || !submissionDeliverable.trim()) return;

    if (submittingAssignment.submissionFormat === 'repo' && !isValidUrl(submissionDeliverable)) {
      setSubmissionError('Please enter a valid URL starting with http:// or https:// (e.g., https://github.com/username/repository).');
      return;
    }

    const nextAssignments = assignments.map((a) => {
      if (a.id === submittingAssignment.id) {
        const existingSubs: StudentSubmissionRecord[] = a.submissions ? [...a.submissions] : [];
        const studentSubIndex = existingSubs.findIndex(
          (s) => s.studentId === (user?.id || 'u-007') || s.studentName === (user?.displayName || 'Alex Thompson')
        );
        const newRecord: StudentSubmissionRecord = {
          id: studentSubIndex >= 0 ? existingSubs[studentSubIndex].id : `sub-${a.id}-${user?.id || 'alex'}`,
          studentId: user?.id || 'u-007',
          studentName: user?.displayName || 'Alex Thompson',
          studentEmail: user?.email || 'student@lms.demo',
          studentRollNo: user?.rollNo || 'STU-2026-007',
          submittedAt: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
          submissionUrl: submissionDeliverable.trim(),
          submissionNotes: submissionNotes.trim() || undefined,
          status: 'pending',
          maxScore: a.totalMarks,
        };

        if (studentSubIndex >= 0) {
          existingSubs[studentSubIndex] = newRecord;
        } else {
          existingSubs.unshift(newRecord);
        }

        return {
          ...a,
          learnerStatus: 'submitted' as const,
          learnerSubmissionUrl: submissionDeliverable.trim(),
          learnerSubmittedAt: new Date().toISOString().split('T')[0],
          submissionsCount: Math.max(a.submissionsCount + 1, existingSubs.length),
          submissions: existingSubs,
          learnerFeedback: 'Deliverable submitted successfully. Awaiting faculty review and scoring.',
        };
      }
      return a;
    });

    setAssignments(nextAssignments);

    // Persist to PostgreSQL backend database asynchronously
    submitAssignmentDeliverableApi(submittingAssignment.id, {
      submissionUrl: submissionDeliverable.trim(),
      submissionNotes: submissionNotes.trim() || undefined,
    })
      .then(() => {
        loadBackendAssignments();
      })
      .catch((err) => {
        console.warn('Failed to persist deliverable to PostgreSQL API:', err);
      });

    showNotice(`Deliverable for "${submittingAssignment.title}" submitted successfully!`);
    setSubmittingAssignment(null);
    setSubmissionDeliverable('');
    setSubmissionNotes('');
    setHonorCodeAgreed(false);
  };

  const handleSaveAssignmentGrade = (
    assignmentId: string,
    submissionId: string,
    score: number,
    letterGrade: string,
    feedback: string
  ) => {
    const nextAssignments = assignments.map((a) => {
      if (a.id === assignmentId) {
        const existingSubs: StudentSubmissionRecord[] = a.submissions ? [...a.submissions] : [];
        const subIndex = existingSubs.findIndex((s) => s.id === submissionId);
        const updatedRecord: StudentSubmissionRecord = subIndex >= 0
          ? {
              ...existingSubs[subIndex],
              status: 'graded' as const,
              score,
              letterGrade,
              feedback,
              gradedBy: user?.displayName || 'Faculty Grader',
              gradedAt: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
            }
          : {
              id: submissionId,
              studentId: 'u-007',
              studentName: 'Alex Thompson',
              studentEmail: 'student@lms.demo',
              studentRollNo: 'STU-2026-007',
              submittedAt: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
              submissionUrl: a.learnerSubmissionUrl || 'https://github.com/alex-thompson/hero-capstone-project',
              status: 'graded' as const,
              score,
              maxScore: a.totalMarks,
              letterGrade,
              feedback,
              gradedBy: user?.displayName || 'Faculty Grader',
              gradedAt: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
            };

        if (subIndex >= 0) {
          existingSubs[subIndex] = updatedRecord;
        } else {
          existingSubs.push(updatedRecord);
        }

        const totalGraded = existingSubs.filter((s) => s.status === 'graded').length;
        const newGradedCount = Math.max(a.gradedCount, totalGraded);

        // Check if this graded submission applies to the student view
        const isStudentSub = submissionId.includes('alex') || submissionId.includes(user?.id || '');

        return {
          ...a,
          gradedCount: newGradedCount,
          submissions: existingSubs,
          ...(isStudentSub
            ? {
                learnerStatus: 'graded' as const,
                learnerScore: score,
                learnerFeedback: feedback,
              }
            : {}),
        };
      }
      return a;
    });

    setAssignments(nextAssignments);

    // Persist published grade to PostgreSQL backend database asynchronously
    gradeAssignmentSubmissionApi(assignmentId, submissionId, {
      score,
      letterGrade,
      feedback,
    })
      .then(() => {
        loadBackendAssignments();
      })
      .catch((err) => {
        console.warn('Failed to publish grade to PostgreSQL API:', err);
      });

    const updatedCurrent = nextAssignments.find((a) => a.id === assignmentId);
    if (updatedCurrent) {
      setGradingAssignment(updatedCurrent);
    }
    showNotice(`Grade published successfully for deliverable!`);
  };

  // Form states for Assignment
  const [asgTitle, setAsgTitle] = useState('');
  const [asgDesc, setAsgDesc] = useState('');
  const [asgCourseId, setAsgCourseId] = useState(assignedCourses[0]?.id || '');
  const [asgCohortId, setAsgCohortId] = useState('');
  const [asgDueDate, setAsgDueDate] = useState(() => new Date(Date.now() + 14 * 86400000).toISOString().split('T')[0]);
  const [asgMarks, setAsgMarks] = useState(100);
  const [asgFormat, setAsgFormat] = useState<'file' | 'repo' | 'text'>('repo');

  const handleAssessmentSaved = async (newAss: Assessment, status: 'published' | 'draft'): Promise<{ success: boolean; error?: string }> => {
    if (status === 'published') {
      const res = await addAssessment(newAss, newAss.questionsData);
      if (res.success) {
        setAssessmentStatusFilter('published');
        setPublishedPopupAssessment({ ...newAss, id: res.id });
        await fetchAssessments();
        setIsCreateModalOpen(false);
        setEditingDraft(null);
        return { success: true };
      }
      return { success: false, error: res.error };
    } else {
      const res = await saveDraft(newAss, newAss.questionsData);
      if (res.success) {
        showNotice(`Draft "${newAss.title}" saved successfully to database!`);
        setAssessmentStatusFilter('drafts');
        await fetchAssessments();
        setIsCreateModalOpen(false);
        setEditingDraft(null);
        return { success: true };
      }
      return { success: false, error: res.error };
    }
  };

  const handleCreateAssignment = (e: React.FormEvent) => {
    e.preventDefault();
    const newAsg: CourseAssignment = {
      id: `asg-${Date.now()}`,
      title: asgTitle,
      description: asgDesc,
      courseId: asgCourseId,
      cohortId: asgCohortId,
      dueDate: asgDueDate,
      totalMarks: asgMarks,
      submissionFormat: asgFormat,
      submissionsCount: 0,
      gradedCount: 0,
      status: 'active'
    };
    setAssignments([newAsg, ...assignments]);
    createAssignmentApi({
      courseId: asgCourseId,
      cohortId: asgCohortId || undefined,
      title: asgTitle.trim(),
      description: asgDesc.trim(),
      dueDate: asgDueDate,
      totalMarks: asgMarks,
      submissionFormat: asgFormat,
    })
      .then(() => loadBackendAssignments())
      .catch((err) => {
        console.warn('Failed to persist created assignment to PostgreSQL API:', err);
      });

    setIsAssignmentModalOpen(false);
    showNotice(`Assignment "${asgTitle}" created and broadcast to cohort students!`);
    setAsgTitle('');
    setAsgDesc('');
  };

  const filteredAssessments = assessments.filter((a) => {
    const matchesCourse = selectedCourseFilter === 'all' || a.courseId === selectedCourseFilter || a.courseId === 'all';
    const matchesFaculty = !isFaculty || a.courseId === 'all' || assignedCourses.some((c) => c.id === a.courseId);
    const matchesEnrollment = !isLearner || !a.courseId || a.courseId === 'all' || accessibleCourseIds.has(a.courseId);
    return matchesCourse && matchesFaculty && matchesEnrollment;
  });

  const filteredDrafts = drafts.filter((d) => {
    const matchesCourse = selectedCourseFilter === 'all' || d.courseId === selectedCourseFilter || d.courseId === 'all';
    const matchesFaculty = !isFaculty || d.courseId === 'all' || assignedCourses.some((c) => c.id === d.courseId);
    return matchesCourse && matchesFaculty;
  });

  const filteredAssignments = assignments.filter((asg) => {
    const matchesCourse = selectedCourseFilter === 'all' || asg.courseId === selectedCourseFilter || asg.courseId === 'all';
    const matchesFaculty = !isFaculty || asg.courseId === 'all' || assignedCourses.some((c) => c.id === asg.courseId);
    const matchesLearnerStatus = !isLearner || assignmentFilter === 'all' || asg.learnerStatus === assignmentFilter;
    return matchesCourse && matchesFaculty && matchesLearnerStatus;
  });

  return (
    <div>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '24px', flexWrap: 'wrap', gap: '16px' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
            <span className="badge badge-primary">
              {isFaculty ? _ts('faculty_teaching_scope_16d5c7') : isLearner ? 'Student Academic Portal' : 'Academic Evaluations'}
            </span>
            {isFaculty && <span className="badge badge-draft">{user?.displayName || 'Faculty Member'}</span>}
            {isLearner && <span className="badge badge-active">{user?.displayName || 'Enrolled Student'}</span>}
          </div>
          <h1 style={{ fontSize: '1.75rem', margin: 0 }}>
            {activeTab === 'assignments'
              ? isLearner ? 'My Course Assignments & Capstone Projects' : 'Course Assignments & Deliverables'
              : activeTab === 'results'
                ? 'My Academic Results & Grades'
                : isLearner ? 'Quizzes & Scheduled Examinations' : 'Assessments & Timed Examinations'}
          </h1>
          <p className="text-secondary text-sm">
            {isFaculty
              ? _ts('create_course_assignments_schedu_f21347')
              : isLearner
                ? activeTab === 'assignments'
                  ? 'Review project requirements, submit GitHub repositories or project files, and view instructor feedback.'
                  : activeTab === 'results'
                    ? 'Verified transcript of completed quizzes, midterms, capstone evaluations, and faculty remarks.'
                    : 'Take timed course evaluations and proctored quizzes. Ensure your system meets proctoring criteria.'
                : 'Configured quizzes, high-stakes proctored exams, rubrics, and release policies'}
          </p>
        </div>

        {!isLearner ? (
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            {activeTab === 'assignments' ? (
              <button className="btn btn-primary" onClick={() => setIsAssignmentModalOpen(true)}>
                <Plus size={16} /> {_ts('create_assignment_88e71e')}
              </button>
            ) : (
              <button
                className="btn btn-primary"
                onClick={() => {
                  setEditingDraft(null);
                  setIsCreateModalOpen(true);
                }}
              >
                <Plus size={16} /> {_ts('create_quiz_exam_bea4b2')}
              </button>
            )}
            <Link to="/grading" className="btn btn-secondary">
              <PenTool size={16} /> {_ts('grading_queue_fbe925')}
            </Link>
          </div>
        ) : (
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                fetchAssessments();
                fetchMyAttempts();
                showNotice('Assessments refreshed from server.');
              }}
              style={{ gap: '6px' }}
            >
              <RefreshCw size={14} /> {_ts('refresh_list_7d88a2')}
            </button>
          </div>
        )}
      </div>

      {notice && (
        <div style={{
          background: 'var(--success-bg)',
          border: '1px solid var(--success-border)',
          color: 'var(--success)',
          padding: '12px 18px',
          borderRadius: 'var(--radius-md)',
          marginBottom: '20px',
          display: 'flex',
          alignItems: 'center',
          gap: '10px',
          fontSize: '0.85rem'
        }}>
          <CheckCircle2 size={18} />
          <span>{notice}</span>
        </div>
      )}

      {/* Filter Toolbar */}
      {activeTab !== 'results' && (
        <div className="card" style={{ padding: '14px 18px', marginBottom: '20px' }}>
          <div style={{ display: 'flex', gap: '16px', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Filter size={15} color="var(--primary)" />
                <span style={{ fontSize: '0.85rem', fontWeight: 600 }}>{_ts('filter_by_course_673a10')}</span>
              </div>

              <select
                className="form-select"
                value={selectedCourseFilter}
                onChange={(e) => setSelectedCourseFilter(e.target.value)}
                style={{ width: 'auto', minWidth: '220px' }}
              >
                <option value="all">
                  {isLearner ? `All Enrolled Courses (${assignedCourses.length})` : `All Assigned Courses (${assignedCourses.length})`}
                </option>
                {assignedCourses.map((c) => (
                  <option key={c.id} value={c.id}>{c.title}</option>
                ))}
              </select>
            </div>

            {isLearner && activeTab === 'assignments' && (
              <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                <button
                  className={`btn btn-sm ${assignmentFilter === 'all' ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={() => setAssignmentFilter('all')}
                >
                  {_ts('all_c49d0d')}{assignments.length})
                </button>
                <button
                  className={`btn btn-sm ${assignmentFilter === 'pending' ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={() => setAssignmentFilter('pending')}
                >
                  {_ts('pending_1554c7')}{assignments.filter((a) => a.learnerStatus === 'pending').length})
                </button>
                <button
                  className={`btn btn-sm ${assignmentFilter === 'submitted' ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={() => setAssignmentFilter('submitted')}
                >
                  {_ts('submitted_d40d61')}{assignments.filter((a) => a.learnerStatus === 'submitted').length})
                </button>
                <button
                  className={`btn btn-sm ${assignmentFilter === 'graded' ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={() => setAssignmentFilter('graded')}
                >
                  {_ts('graded_7f4493')}{assignments.filter((a) => a.learnerStatus === 'graded').length})
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 1: ASSIGNMENTS */}
      {activeTab === 'assignments' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {filteredAssignments.length === 0 ? (
            <div className="card" style={{ padding: '48px 24px', textAlign: 'center', background: 'var(--bg-surface)' }}>
              <div style={{ width: '56px', height: '56px', borderRadius: '50%', background: 'rgba(99, 102, 241, 0.1)', color: 'var(--primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px' }}>
                <ClipboardCheck size={28} />
              </div>
              <h3 style={{ fontSize: '1.2rem', marginBottom: '8px' }}>{_ts('no_deliverable_assignments_found_917a43')}</h3>
              <p className="text-secondary text-sm" style={{ maxWidth: '480px', margin: '0 auto 20px', lineHeight: 1.5 }}>
                {selectedCourseFilter !== 'all'
                  ? `There are no standalone assignments matching the selected filter. Interactive lessons, video lectures, and module checkpoints are ready inside your Course Player!`
                  : `You have completed all active assignments or no submissions have been assigned to your cohort yet.`}
              </p>
              <div style={{ display: 'flex', gap: '12px', justifyContent: 'center', flexWrap: 'wrap' }}>
                <Link to="/courses" className="btn btn-primary btn-sm" style={{ gap: '6px' }}>
                  <Play size={14} /> {_ts('resume_course_lessons_e8d48b')}
                </Link>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => navigate('/my-assessments')}
                  style={{ gap: '6px' }}
                >
                  <FileText size={14} /> {_ts('view_quizzes_exams_7f699c')}
                </button>
              </div>
            </div>
          ) : (
            <div className="grid-3">
              {filteredAssignments.map((asg) => {
                const course = useCourseStore.getState().courses.find((c) => c.id === asg.courseId);
                const cohort = useCohortStore.getState().cohorts.find((c) => c.id === asg.cohortId);

                return (
                <div key={asg.id} className="card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                      <span className="badge badge-primary">{asg.submissionFormat.toUpperCase()} {_ts('submission_84bbc0')}</span>
                      {isLearner ? (
                        asg.learnerStatus === 'graded' ? (
                          <span className="badge badge-success">
                            {_ts('graded_bull_f0b985')} {asg.learnerScore}/{asg.totalMarks} {_ts('pts_70c6db')}
                          </span>
                        ) : asg.learnerStatus === 'submitted' ? (
                          <span className="badge badge-info">{_ts('submitted_bull_under_review_2c5fc6')}</span>
                        ) : (
                          <span className="badge badge-warning">{_ts('pending_submission_934fce')}</span>
                        )
                      ) : (
                        <span className="badge badge-active">{asg.status.toUpperCase()}</span>
                      )}
                    </div>

                    <h3 style={{ fontSize: '1.05rem', marginBottom: '6px', lineHeight: 1.4 }}>
                      {asg.title}
                    </h3>
                    <p className="text-secondary text-sm" style={{ marginBottom: '16px', lineHeight: 1.5 }}>
                      {asg.description}
                    </p>

                    <div style={{
                      background: 'var(--bg-input)',
                      borderRadius: 'var(--radius-md)',
                      padding: '12px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '8px',
                      fontSize: '0.8rem',
                      marginBottom: '16px'
                    }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span className="text-muted">{_ts('target_course_a99bd3')}</span>
                        <span style={{ fontWeight: 600 }}>{course?.title || 'Course Deliverable'}</span>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span className="text-muted">{_ts('assigned_batch_9b483a')}</span>
                        <span style={{ fontWeight: 600 }}>{cohort?.name || 'Spring 2026'}</span>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span className="text-muted">{_ts('due_date_0abb84')}</span>
                        <span style={{ fontWeight: 700, color: 'var(--warning)' }}>{asg.dueDate}</span>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span className="text-muted">{_ts('total_marks_7f38ee')}</span>
                        <span style={{ fontWeight: 700, color: 'var(--success)' }}>{asg.totalMarks} {_ts('points_75dd5f')}</span>
                      </div>
                    </div>
                  </div>

                  <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '12px' }}>
                    {isLearner ? (
                      asg.learnerStatus === 'pending' ? (
                        <button
                          className="btn btn-primary btn-sm"
                          style={{ width: '100%', justifyContent: 'center', gap: '6px' }}
                          onClick={() => setSubmittingAssignment(asg)}
                        >
                          <Upload size={13} /> {_ts('submit_deliverable_9a904b')}
                        </button>
                      ) : (
                        <button
                          className="btn btn-secondary btn-sm"
                          style={{ width: '100%', justifyContent: 'center', gap: '6px' }}
                          onClick={() => setViewingAssignment(asg)}
                        >
                          <Eye size={13} /> {_ts('view_submission_feedback_ceeacd')}
                        </button>
                      )
                    ) : (
                      <>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', marginBottom: '10px' }}>
                          <span>{_ts('submissions_f49ac3')} <strong>{asg.submissionsCount} {_ts('students_aba064')}</strong></span>
                          <span className="text-muted">{_ts('graded_07506d')} {asg.gradedCount}/{asg.submissionsCount}</span>
                        </div>
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          style={{ width: '100%', justifyContent: 'center', gap: '6px' }}
                          onClick={() => setGradingAssignment(asg)}
                        >
                          <PenTool size={13} /> {_ts('grade_submissions_d336d8')}{Math.max(0, asg.submissionsCount - asg.gradedCount)} {_ts('pending_12dd63')}
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          )}
        </div>
      )}

      {/* TAB 2: QUIZZES & EXAMS */}
      {activeTab === 'assessments' && (
        <div>
          {/* Sub-status Switcher for Faculty & Admin (Published vs Drafts) */}
          {!isLearner && (
            <div style={{ display: 'flex', gap: '8px', marginBottom: '18px' }}>
              <button
                type="button"
                className={`btn btn-sm ${assessmentStatusFilter === 'published' ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => setAssessmentStatusFilter('published')}
              >
                <CheckCircle2 size={14} /> {_ts('published_assessments_edb119')}{filteredAssessments.length})
              </button>
              <button
                type="button"
                className={`btn btn-sm ${assessmentStatusFilter === 'drafts' ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => setAssessmentStatusFilter('drafts')}
              >
                <FileText size={14} /> {_ts('in_progress_drafts_9e02ea')}{filteredDrafts.length})
              </button>
            </div>
          )}

          {/* DRAFTS LIST */}
          {!isLearner && assessmentStatusFilter === 'drafts' ? (
            filteredDrafts.length === 0 ? (
              <div
                className="card"
                style={{
                  textAlign: 'center',
                  padding: '48px 24px',
                  background: 'var(--bg-card)'
                }}
              >
                <FileText size={44} color="var(--text-muted)" style={{ margin: '0 auto 12px auto' }} />
                <h3 style={{ fontSize: '1.1rem', margin: '0 0 6px 0' }}>{_ts('no_in_progress_assessment_drafts_93ae77')}</h3>
                <p className="text-muted text-sm" style={{ maxWidth: '420px', margin: '0 auto 16px auto' }}>
                  {_ts('when_you_save_an_incomplete_quiz_a4679a')}
                </p>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => {
                    setEditingDraft(null);
                    setIsCreateModalOpen(true);
                  }}
                >
                  <Plus size={16} /> {_ts('create_new_quiz_exam_6b113f')}
                </button>
              </div>
            ) : (
              <div className="grid-3">
                {filteredDrafts.map((d) => {
                  const course = d.courseId === 'all'
                    ? { title: _ts('all_courses_all_students_4d8b22') }
                    : (useCourseStore.getState().courses.find((c) => c.id === d.courseId || c.title?.toLowerCase() === d.courseId?.toLowerCase()) || (d as any).course || (d.courseId ? { title: d.courseId } : undefined));
                  const qCount = d.questionsData?.length || d.questionIds?.length || (Array.isArray(d.questions) ? d.questions.length : 0);

                  return (
                    <div
                      key={d.id}
                      className="card"
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'space-between',
                        borderTop: '3px solid var(--warning)'
                      }}
                    >
                      <div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                          <span className="badge badge-warning">{_ts('draft_bull_unpublished_2b2092')}</span>
                          <span className="text-muted text-xs">
                            {d.updatedAt ? new Date(d.updatedAt).toLocaleDateString() : _ts('recent_dae52b')}
                          </span>
                        </div>

                        <h3 style={{ fontSize: '1.15rem', marginBottom: '6px' }}>{d.title}</h3>
                        <p className="text-muted text-xs" style={{ marginBottom: '16px' }}>
                          {_ts('course_a3ba97')} <strong>{course?.title || 'General Curriculum'}</strong>
                        </p>

                        <div
                          style={{
                            background: 'var(--bg-input)',
                            borderRadius: 'var(--radius-md)',
                            padding: '12px',
                            display: 'grid',
                            gridTemplateColumns: 'repeat(2, 1fr)',
                            gap: '12px',
                            marginBottom: '20px',
                            fontSize: '0.85rem'
                          }}
                        >
                          <div>
                            <span className="text-muted text-xs">{_ts('questions_80280a')}</span>
                            <div style={{ fontWeight: 600 }}>{qCount} {_ts('items_9dea40')}</div>
                          </div>
                          <div>
                            <span className="text-muted text-xs">{_ts('total_marks_7f38ee')}</span>
                            <div style={{ fontWeight: 600 }}>{d.totalMarks} {_ts('points_75dd5f')}</div>
                          </div>
                          <div>
                            <span className="text-muted text-xs">{_ts('duration_683115')}</span>
                            <div style={{ fontWeight: 600 }}>{d.durationMinutes || d.duration || 45}m</div>
                          </div>
                          <div>
                            <span className="text-muted text-xs">{_ts('mode_1ee1c4')}</span>
                            <div style={{ fontWeight: 600, textTransform: 'capitalize' }}>
                              {d.creationMode === 'ai_generated' ? _ts('ai_generated_1a636d') : _ts('manual_e1ba15')}
                            </div>
                          </div>
                        </div>
                      </div>

                      <div style={{ display: 'flex', gap: '8px' }}>
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          style={{ flex: 1, gap: '6px', justifyContent: 'center' }}
                          onClick={() => {
                            setEditingDraft(d);
                            setIsCreateModalOpen(true);
                          }}
                        >
                          <Edit3 size={13} /> {_ts('resume_editing_0e63b0')}
                        </button>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          style={{ gap: '6px', justifyContent: 'center' }}
                          onClick={() => {
                            publishAssessment(d.id);
                            setAssessmentStatusFilter('published');
                            setPublishedPopupAssessment({ ...d, status: 'published' });
                          }}
                        >
                          <CheckCircle2 size={13} color="var(--success)" /> {_ts('publish_110a4b')}
                        </button>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => {
                            setDeleteModalConfig({
                              isOpen: true,
                              title: _ts('delete_assessment_draft_cd4617'),
                              message: `Are you sure you want to permanently remove the draft "${d.title}"? This action cannot be undone.`,
                              onConfirm: () => {
                                deleteDraft(d.id);
                                showNotice('Draft removed.');
                              },
                            });
                          }}
                          title={_ts('delete_draft_4cc4d6')}
                        >
                          <Trash2 size={13} color="var(--danger)" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          ) : (
            /* PUBLISHED ASSESSMENTS GRID */
            <div className="grid-3">
              {filteredAssessments.map((a) => {
                const course = a.courseId === 'all'
                  ? { title: _ts('all_courses_all_students_4d8b22') }
                  : (assignedCourses.find((c) => c.id === a.courseId || c.title?.toLowerCase() === a.courseId?.toLowerCase()) || (a as any).course || (a.courseId ? { title: a.courseId } : undefined));
                const matchingAttempts = myAttempts.filter((at) => at.assessmentId === a.id || at.assessment?.id === a.id);
                const learnerAttempt = matchingAttempts.find((at) => at.status !== 'in_progress') || matchingAttempts[0];
                const completedAttempts = matchingAttempts.filter((at) => at.status !== 'in_progress');
                const isCompletedByLearner =
                  completedAttempts.some((at) => at.passed || at.status === 'terminated') ||
                  (completedAttempts.length > 0 && completedAttempts.length >= (Number(a.maxAttempts) || 1));
                const qCount = a.questionsData?.length || a.questionIds?.length || (Array.isArray(a.questions) ? a.questions.length : 0);

                return (
                  <div
                    key={a.id}
                    className="card"
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'space-between',
                      borderTop: a.proctoringRequired ? '3px solid var(--danger)' : '3px solid var(--primary)'
                    }}
                  >
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                          {(a.proctoringRequired || (a.proctoringMode && a.proctoringMode !== 'none')) && (
                            <span className="badge badge-error" style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                              <Shield size={12} />
                              {a.proctoringMode === 'combined'
                                ? _ts('ai_google_meet_proctor_f4bdb2')
                                : a.proctoringMode === 'manual'
                                ? 'Manual Google Meet Proctor'
                                : a.proctoringMode === 'automated'
                                ? 'AI Telemetry Proctor'
                                : 'Proctored'}
                            </span>
                          )}
                          {a.aiGradingEnabled && (
                            <span className="badge badge-primary" style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                              <Sparkles size={12} /> {_ts('ai_assisted_a7d31a')}
                            </span>
                          )}
                          {a.creationMode === 'ai_generated' && (
                            <span className="badge badge-draft" style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                              <Sparkles size={12} color="var(--primary)" /> {_ts('ai_generated_1a636d')}
                            </span>
                          )}
                        </div>

                        {isLearner && isCompletedByLearner ? (
                          <span className={`badge ${learnerAttempt?.passed ? 'badge-success' : 'badge-warning'}`}>{learnerAttempt?.passed ? _ts('passed_269f3d') : _ts('completed_8f7afe')} {_ts('bull_8d0ebc')} {learnerAttempt?.score ?? 0}/{a.totalMarks} {_ts('pts_70c6db')}</span>
                        ) : (
                          <span className="badge badge-active">{a.status}</span>
                        )}
                      </div>

                      <h3 style={{ fontSize: '1.15rem', marginBottom: '6px' }}>{a.title}</h3>
                      <p className="text-muted text-xs" style={{ marginBottom: '16px' }}>
                        {_ts('course_a3ba97')} <strong>{course?.title || 'General Curriculum'}</strong>
                      </p>

                      <div style={{
                        background: 'var(--bg-input)',
                        borderRadius: 'var(--radius-md)',
                        padding: '12px',
                        display: 'grid',
                        gridTemplateColumns: 'repeat(2, 1fr)',
                        gap: '12px',
                        marginBottom: '20px',
                        fontSize: '0.85rem'
                      }}>
                        <div>
                          <span className="text-muted text-xs">{_ts('questions_80280a')}</span>
                          <div style={{ fontWeight: 600 }}>{qCount} {_ts('items_9dea40')}</div>
                        </div>
                        <div>
                          <span className="text-muted text-xs">{_ts('duration_683115')}</span>
                          <div style={{ fontWeight: 600 }}>{a.durationMinutes || a.duration || 45} {_ts('minutes_f670ea')}</div>
                        </div>
                        <div>
                          <span className="text-muted text-xs">{_ts('total_marks_7f38ee')}</span>
                          <div style={{ fontWeight: 600 }}>{a.totalMarks} {_ts('points_75dd5f')}</div>
                        </div>
                        <div>
                          <span className="text-muted text-xs">{_ts('passing_score_46ab8a')}</span>
                          <div style={{ fontWeight: 600, color: 'var(--success)' }}>
                            {a.passingMarks || a.passmark || 70} {_ts('pts_8c9a70')}
                          </div>
                        </div>
                      </div>
                    </div>

                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                      {isLearner ? (
                        isCompletedByLearner ? (
                          <div style={{ display: 'flex', gap: '6px', width: '100%' }}>
                            <button
                              className="btn btn-secondary btn-sm"
                              style={{ flex: 1, gap: '6px', justifyContent: 'center' }}
                              onClick={() => setActiveTab('results')}
                            >
                              <Award size={13} /> {_ts('view_result_86a992')}{learnerAttempt?.percentage ?? 0}%)
                            </button>
                            {a.proctoringRequired && (
                              <Link
                                to="/my-proctoring-reports"
                                className="btn btn-secondary btn-sm"
                                style={{ flex: 1, gap: '6px', justifyContent: 'center' }}
                              >
                                <Shield size={13} color="#3B82F6" /> {_ts('proctoring_report_fcc643')}
                              </Link>
                            )}
                          </div>
                        ) : (
                          <Link
                            to={`/exam/${a.id}`}
                            className="btn btn-primary btn-sm"
                            style={{ flex: 1, gap: '6px', justifyContent: 'center' }}
                          >
                            <Play size={13} /> {_ts('start_assessment_43f8cd')}
                          </Link>
                        )
                      ) : (
                        <>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            style={{ flex: 1, gap: '6px', justifyContent: 'center' }}
                            onClick={() => setPreviewAssessment(a)}
                            title={_ts('inspect_question_paper_answers_r_b28c12')}
                          >
                            <Eye size={13} /> {_ts('check_exam_paper_bc4c00')}
                          </button>
                          {(a.proctoringMode === 'manual' || a.proctoringMode === 'combined') && (
                            <Link
                              to={`/proctoring?tab=live_monitor&assessmentId=${a.id}`}
                              className="btn btn-secondary btn-sm"
                              style={{ gap: '6px', justifyContent: 'center' }}
                              title={_ts('monitor_live_google_meet_jitsi_e_4abf98')}
                            >
                              <Video size={13} color="var(--primary)" /> {_ts('monitor_live_2ba673')}
                            </Link>
                          )}
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            style={{ gap: '6px', justifyContent: 'center' }}
                            onClick={() => {
                              const examUrl = `${window.location.origin}/exam/${a.id}`;
                              navigator.clipboard.writeText(examUrl);
                              showNotice(`Direct exam link for "${a.title}" copied to clipboard!`);
                            }}
                            title={_ts('copy_direct_exam_link_to_share_w_1eaafc')}
                          >
                            <Copy size={13} color="var(--primary)" /> {_ts('copy_link_78fc13')}
                          </button>
                          <Link
                            to="/grading"
                            className="btn btn-primary btn-sm"
                            style={{ flex: 1, gap: '6px', justifyContent: 'center' }}
                          >
                            <PenTool size={13} /> {_ts('view_grades_a3f72d')}
                          </Link>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => {
                              setDeleteModalConfig({
                                isOpen: true,
                                title: _ts('delete_assessment_ca6bff'),
                                message: `Are you sure you want to permanently delete "${a.title}"? All associated questions, rubrics, and learner examination records will be removed. This action cannot be undone.`,
                                onConfirm: () => {
                                  deleteAssessment(a.id);
                                  showNotice(`Assessment "${a.title}" deleted.`);
                                },
                              });
                            }}
                            title={_ts('delete_assessment_122378')}
                          >
                            <Trash2 size={13} color="var(--danger)" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: STUDENT RESULTS */}
      {isLearner && activeTab === 'results' && (() => {
        const submittedAssignments = assignments.filter((a) => a.learnerStatus === 'submitted' || a.learnerStatus === 'graded');
        const gradedAssignments = assignments.filter((a) => a.learnerStatus === 'graded');
        const avgPercentage = myAttempts.length > 0
          ? Math.round(myAttempts.reduce((acc, a) => acc + (Number(a.percentage) || 0), 0) / myAttempts.length)
          : gradedAssignments.length > 0
            ? Math.round(gradedAssignments.reduce((acc, a) => acc + (((a.learnerScore || 0) / a.totalMarks) * 100), 0) / gradedAssignments.length)
            : 0;
        const passedAttemptsCount = myAttempts.filter((a) => a.passed).length;
        const totalEvaluationsCount = myAttempts.length + submittedAssignments.length;

        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            {/* Results KPI Summary */}
            <div className="grid-4">
              <div className="stat-card">
                <span className="text-muted text-xs font-semibold">{_ts('cumulative_average_7e31fb')}</span>
                <div style={{ fontSize: '1.75rem', fontWeight: 800, color: avgPercentage > 0 ? 'var(--success)' : 'var(--text-main)' }}>
                  {avgPercentage > 0 ? `${avgPercentage}%` : '0%'}
                </div>
                <p className="text-muted text-xs">
                  {avgPercentage > 0 ? _ts('official_evaluated_grade_transcr_ced541') : _ts('no_evaluations_graded_yet_1d7019')}
                </p>
              </div>
              <div className="stat-card">
                <span className="text-muted text-xs font-semibold">{_ts('quizzes_exams_passed_ab4ff7')}</span>
                <div style={{ fontSize: '1.75rem', fontWeight: 800, color: 'var(--primary)' }}>
                  {passedAttemptsCount} / {myAttempts.length}
                </div>
                <p className="text-muted text-xs">
                  {myAttempts.length > 0 ? `${Math.round((passedAttemptsCount / myAttempts.length) * 100)}% assessment clearance` : '0 evaluations cleared'}
                </p>
              </div>
              <div className="stat-card">
                <span className="text-muted text-xs font-semibold">{_ts('assignments_graded_4730fb')}</span>
                <div style={{ fontSize: '1.75rem', fontWeight: 800 }}>
                  {gradedAssignments.length} / {submittedAssignments.length}
                </div>
                <p className="text-muted text-xs">
                  {submittedAssignments.length - gradedAssignments.length} {_ts('pending_instructor_review_a142fe')}
                </p>
              </div>
              <div className="stat-card">
                <span className="text-muted text-xs font-semibold">{_ts('earned_certificates_45e047')}</span>
                <div style={{ fontSize: '1.75rem', fontWeight: 800, color: 'var(--accent-purple)' }}>
                  {myAttempts.filter((a) => a.passed && a.assessment?.scope === 'final_assessment').length} {_ts('active_4d3d76')}
                </div>
                <p className="text-muted text-xs">{_ts('verified_digital_credentials_ee9115')}</p>
              </div>
            </div>

            {/* Academic Evaluations Table */}
            <div className="card">
              <h3 style={{ fontSize: '1.1rem', marginBottom: '16px' }}>{_ts('published_examination_assignment_3cde36')}</h3>
              {totalEvaluationsCount === 0 ? (
                <div style={{ padding: '48px 24px', textAlign: 'center' }}>
                  <div style={{ width: '52px', height: '52px', borderRadius: '50%', background: 'rgba(99, 102, 241, 0.1)', color: 'var(--primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px' }}>
                    <Award size={26} />
                  </div>
                  <h4 style={{ fontSize: '1.15rem', marginBottom: '8px' }}>{_ts('no_evaluation_results_recorded_y_7a69e4')}</h4>
                  <p className="text-secondary text-sm" style={{ maxWidth: '460px', margin: '0 auto 20px', lineHeight: 1.5 }}>
                    {_ts('you_have_not_submitted_any_cours_989d61')}
                  </p>
                  {(() => {
                    const nextPending = assessments.find(
                      (a) =>
                        a.status === 'published' &&
                        !myAttempts.some(
                          (at) => (at.assessmentId === a.id || at.assessment?.id === a.id) && at.status !== 'in_progress'
                        )
                    );
                    if (!nextPending) return null;
                    return (
                      <div
                        style={{
                          maxWidth: '540px',
                          margin: '0 auto 24px',
                          background: 'rgba(99, 102, 241, 0.08)',
                          border: '1px solid rgba(99, 102, 241, 0.25)',
                          borderRadius: '12px',
                          padding: '14px 18px',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '12px',
                          textAlign: 'left',
                          flexWrap: 'wrap',
                        }}
                      >
                        <div>
                          <span className="badge badge-primary" style={{ fontSize: '0.65rem', marginBottom: '4px', textTransform: 'uppercase' }}>
                            {_ts('assessment_waiting_fc9865')}
                          </span>
                          <div style={{ fontWeight: 700, fontSize: '0.95rem', color: 'var(--text-main)' }}>
                            {nextPending.title}
                          </div>
                          <div className="text-muted text-xs">
                            {_ts('duration_683115')} {nextPending.durationMinutes}{_ts('m_bull_total_marks_12a9aa')} {nextPending.totalMarks}
                          </div>
                        </div>
                        <Link to={`/exam/${nextPending.id}`} className="btn btn-primary btn-sm" style={{ gap: '6px' }}>
                          <Play size={13} /> {_ts('start_assessment_43f8cd')}
                        </Link>
                      </div>
                    );
                  })()}
                  <div style={{ display: 'flex', gap: '12px', justifyContent: 'center' }}>
                    <Link to="/courses" className="btn btn-primary btn-sm" style={{ gap: '6px' }}>
                      <Play size={14} /> {_ts('resume_course_lessons_e8d48b')}
                    </Link>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => setActiveTab('assessments')}
                      style={{ gap: '6px' }}
                    >
                      <FileText size={14} /> {_ts('view_quizzes_exams_7f699c')}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="table-container">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>{_ts('evaluation_title_9c9d01')}</th>
                        <th>{_ts('course_3730c9')}</th>
                        <th>{_ts('type_a1fa27')}</th>
                        <th>{_ts('date_evaluated_48a29d')}</th>
                        <th>{_ts('score_total_3733b2')}</th>
                        <th>{_ts('percentage_37be07')}</th>
                        <th>{_ts('outcome_cf73bd')}</th>
                        <th>{_ts('actions_06df33')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {myAttempts.map((at) => {
                        const course = assignedCourses.find((c) => c.id === at.assessment?.courseId) || assignedCourses[0];
                        return (
                          <tr key={at.id}>
                            <td style={{ fontWeight: 600 }}>{at.assessment?.title || 'Course Assessment'}</td>
                            <td>{course?.title || 'Curriculum Course'}</td>
                            <td>
                              <span className="badge badge-primary">
                                {at.assessment?.scope === 'final_assessment' ? _ts('final_exam_b747f4') : _ts('knowledge_check_ee686f')}
                              </span>
                            </td>
                            <td className="text-muted text-xs">
                              {at.submittedAt ? new Date(at.submittedAt).toLocaleDateString() : _ts('recent_dae52b')}
                            </td>
                            <td>
                              <strong>{at.score ?? 0} / {at.assessment?.totalMarks || 100}</strong>
                            </td>
                            <td style={{ color: at.passed ? 'var(--success)' : 'var(--danger)', fontWeight: 700 }}>
                              {at.percentage ?? 0}%
                            </td>
                            <td>
                              <span className={`badge ${at.passed ? 'badge-success' : 'badge-danger'}`}>
                                {at.passed ? _ts('passed_269f3d') : _ts('retake_required_df1c2b')}
                              </span>
                            </td>
                            <td>
                              <button
                                className="btn btn-secondary btn-xs"
                                onClick={() => setBreakdownAttempt({ ...at, courseTitle: course?.title || 'Curriculum Course' })}
                              >
                                <Eye size={12} /> {_ts('view_breakdown_31c74d')}
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                      {submittedAssignments.map((asg) => {
                        const course = assignedCourses.find((c) => c.id === asg.courseId) || assignedCourses[0];
                        return (
                          <tr key={asg.id}>
                            <td style={{ fontWeight: 600 }}>{asg.title}</td>
                            <td>{course?.title || 'Curriculum Course'}</td>
                            <td>
                              <span className="badge badge-info">{_ts('project_deliverable_09a5a1')}</span>
                            </td>
                            <td className="text-muted text-xs">
                              {asg.learnerSubmittedAt || 'Recent'}
                            </td>
                            <td>
                              <strong>{asg.learnerStatus === 'graded' ? `${asg.learnerScore || 0} / ${asg.totalMarks}` : `Pending / ${asg.totalMarks}`}</strong>
                            </td>
                            <td style={{ color: asg.learnerStatus === 'graded' ? 'var(--success)' : 'var(--warning)', fontWeight: 700 }}>
                              {asg.learnerStatus === 'graded' ? `${Math.round(((asg.learnerScore || 0) / asg.totalMarks) * 100)}%` : _ts('under_review_e1521f')}
                            </td>
                            <td>
                              <span className={`badge ${asg.learnerStatus === 'graded' ? 'badge-success' : 'badge-warning'}`}>
                                {asg.learnerStatus === 'graded' ? _ts('graded_89c190') : _ts('submitted_68b343')}
                              </span>
                            </td>
                            <td>
                              <button
                                className="btn btn-secondary btn-xs"
                                onClick={() => setViewingAssignment(asg)}
                              >
                                <Eye size={12} /> {_ts('view_feedback_7d2d01')}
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
      })()}

      {/* Create Assessment Modal (Quiz & Exam Builder: AI or Manual) */}
      <CreateAssessmentModal
        isOpen={isCreateModalOpen}
        onClose={() => {
          setIsCreateModalOpen(false);
          setEditingDraft(null);
        }}
        onAssessmentSaved={handleAssessmentSaved}
        initialDraft={editingDraft}
        defaultCourseId={assignedCourses[0]?.id}
      />

      {/* Create Assignment Modal */}
      {breakdownAttempt && (
        <div className="modal-overlay" onClick={() => setBreakdownAttempt(null)}>
          <div className="modal-card" style={{ maxWidth: '680px', maxHeight: '85vh', display: 'flex', flexDirection: 'column' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h3 style={{ fontSize: '1.1rem', margin: 0 }}>
                  {breakdownAttempt.assessment?.title || 'Assessment Score Breakdown'}
                </h3>
                <p className="text-muted text-xs" style={{ margin: '4px 0 0 0' }}>
                  {breakdownAttempt.courseTitle} • {breakdownAttempt.submittedAt ? new Date(breakdownAttempt.submittedAt).toLocaleString() : _ts('recent_dae52b')}
                </p>
              </div>
              <button onClick={() => setBreakdownAttempt(null)} style={{ color: 'var(--text-muted)' }}>
                <X size={20} />
              </button>
            </div>
            <div className="modal-body" style={{ overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '12px' }}>
                <div style={{ padding: '12px', borderRadius: '10px', background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)' }}>
                  <div className="text-muted text-xs">{_ts('score_5dd135')}</div>
                  <div style={{ fontSize: '1.2rem', fontWeight: 800, color: 'var(--text-main)' }}>
                    {breakdownAttempt.score ?? 0} / {breakdownAttempt.assessment?.totalMarks || 100}
                  </div>
                </div>
                <div style={{ padding: '12px', borderRadius: '10px', background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)' }}>
                  <div className="text-muted text-xs">{_ts('percentage_37be07')}</div>
                  <div style={{ fontSize: '1.2rem', fontWeight: 800, color: breakdownAttempt.passed ? 'var(--success)' : 'var(--danger)' }}>
                    {breakdownAttempt.percentage ?? 0}%
                  </div>
                </div>
                <div style={{ padding: '12px', borderRadius: '10px', background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)' }}>
                  <div className="text-muted text-xs">{_ts('passing_threshold_c873a6')}</div>
                  <div style={{ fontSize: '1.2rem', fontWeight: 800, color: 'var(--text-main)' }}>
                    {breakdownAttempt.assessment?.passMarks ?? 70} {_ts('marks_84374e')}
                  </div>
                </div>
                <div style={{ padding: '12px', borderRadius: '10px', background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)' }}>
                  <div className="text-muted text-xs">{_ts('outcome_cf73bd')}</div>
                  <div style={{ marginTop: '4px' }}>
                    <span className={`badge ${breakdownAttempt.passed ? 'badge-success' : 'badge-danger'}`}>
                      {breakdownAttempt.passed ? _ts('passed_269f3d') : _ts('retake_required_df1c2b')}
                    </span>
                  </div>
                </div>
              </div>

              {Array.isArray(breakdownAttempt.answers) && breakdownAttempt.answers.length > 0 ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-main)' }}>
                    {_ts('question_by_question_breakdown_b86cb5')}{breakdownAttempt.answers.length})
                  </div>
                  {breakdownAttempt.answers.map((ans: any, idx: number) => {
                    const isCorrect = Boolean(ans.isCorrect || (ans.marksAwarded ?? 0) > 0);
                    return (
                      <div
                        key={ans.questionId || idx}
                        style={{
                          padding: '12px',
                          borderRadius: '10px',
                          border: `1px solid ${isCorrect ? 'rgba(16, 185, 129, 0.3)' : 'rgba(239, 68, 68, 0.3)'}`,
                          background: isCorrect ? 'rgba(16, 185, 129, 0.04)' : 'rgba(239, 68, 68, 0.04)',
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
                          <span style={{ fontWeight: 700, fontSize: '0.84rem', color: 'var(--text-main)' }}>
                            Q{idx + 1}. {ans.prompt || ans.questionText || 'Question'}
                          </span>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                            <span className={`badge ${isCorrect ? 'badge-success' : 'badge-danger'}`}>
                              {isCorrect ? 'Correct' : 'Wrong'}
                            </span>
                            <span className={`badge ${isCorrect ? 'badge-success' : 'badge-danger'}`}>
                              {ans.marksAwarded ?? 0} / {ans.maxMarks ?? ans.points ?? 1} {_ts('pts_8c9a70')}
                            </span>
                          </div>
                        </div>
                        <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                          {_ts('your_answer_bad432')} <strong>{String(ans.selectedAnswer ?? ans.answer ?? 'Not answered')}</strong>
                        </div>
                        {ans.correctAnswer !== undefined && (
                          <div className="text-xs" style={{ color: 'var(--success)', marginTop: '2px' }}>
                            {_ts('correct_answer_079532')} <strong>{String(ans.correctAnswer)}</strong>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div style={{ padding: '16px', borderRadius: '10px', background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                  {_ts('total_questions_91e3b7')} <strong>{breakdownAttempt.assessment?.questionsCount ?? breakdownAttempt.totalQuestions ?? 'N/A'}</strong> {_ts('evaluation_status_1c3df1')} <strong>{breakdownAttempt.evaluationStatus || breakdownAttempt.status || 'Evaluated'}</strong>
                  {breakdownAttempt.feedback && (
                    <div style={{ marginTop: '8px', color: 'var(--text-main)' }}>
                      <strong>{_ts('instructor_feedback_c4ce04')}</strong> {breakdownAttempt.feedback}
                    </div>
                  )}
                </div>
              )}
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-primary" onClick={() => setBreakdownAttempt(null)}>
                {_ts('close_d3d2e6')}
              </button>
            </div>
          </div>
        </div>
      )}

      {isAssignmentModalOpen && (
        <div className="modal-overlay" onClick={() => setIsAssignmentModalOpen(false)}>
          <div className="modal-card" style={{ maxWidth: '620px' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <ClipboardCheck size={20} color="var(--primary)" />
                <h3 style={{ fontSize: '1.15rem', margin: 0 }}>{_ts('create_course_assignment_project_3b055e')}</h3>
              </div>
              <button onClick={() => setIsAssignmentModalOpen(false)} style={{ color: 'var(--text-muted)' }}>
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleCreateAssignment}>
              <div className="modal-body">
                <div className="form-group">
                  <label className="form-label">{_ts('assignment_title_6521fb')} <span className="required">*</span></label>
                  <input
                    type="text"
                    required
                    placeholder={_ts('e_g_distributed_event_driven_arc_2317cb')}
                    className="form-input"
                    value={asgTitle}
                    onChange={(e) => setAsgTitle(e.target.value)}
                  />
                </div>

                <div className="grid-2">
                  <div className="form-group">
                    <label className="form-label">{_ts('course_3730c9')}</label>
                    <select
                      className="form-select"
                      value={asgCourseId}
                      onChange={(e) => setAsgCourseId(e.target.value)}
                    >
                      {assignedCourses.map((c) => (
                        <option key={c.id} value={c.id}>{c.title}</option>
                      ))}
                    </select>
                  </div>

                  <div className="form-group">
                    <label className="form-label">{_ts('target_cohort_batch_da8256')}</label>
                    <select
                      className="form-select"
                      value={asgCohortId}
                      onChange={(e) => setAsgCohortId(e.target.value)}
                    >
                      <option value="coh-001">{_ts('q4_2026_engineering_onboarding_e33c8c')}</option>
                      <option value="coh-002">{_ts('advanced_react_bootcamp_355b80')}</option>
                      <option value="coh-004">{_ts('leadership_development_2026_0ea23f')}</option>
                    </select>
                  </div>
                </div>

                <div className="form-group">
                  <label className="form-label">{_ts('problem_statement_rubric_guideli_9a0ce1')} <span className="required">*</span></label>
                  <textarea
                    rows={4}
                    required
                    placeholder={_ts('describe_deliverables_architectu_35d0eb')}
                    className="form-textarea"
                    value={asgDesc}
                    onChange={(e) => setAsgDesc(e.target.value)}
                  />
                </div>

                <div className="grid-2">
                  <div className="form-group">
                    <label className="form-label">{_ts('submission_due_date_523ab6')}</label>
                    <input
                      type="date"
                      required
                      className="form-input"
                      value={asgDueDate}
                      onChange={(e) => setAsgDueDate(e.target.value)}
                    />
                  </div>

                  <div className="form-group">
                    <label className="form-label">{_ts('total_points_marks_b2da35')}</label>
                    <input
                      type="number"
                      min="10"
                      max="1000"
                      className="form-input"
                      value={asgMarks}
                      onChange={(e) => setAsgMarks(parseInt(e.target.value) || 100)}
                    />
                  </div>
                </div>

                <div className="form-group">
                  <label className="form-label">{_ts('submission_format_b29cb3')}</label>
                  <select
                    className="form-select"
                    value={asgFormat}
                    onChange={(e) => setAsgFormat(e.target.value as any)}
                  >
                    <option value="repo">{_ts('github_gitlab_repository_url_8f6bd8')}</option>
                    <option value="file">{_ts('file_upload_zip_pdf_docx_1cf7a0')}</option>
                    <option value="text">{_ts('rich_text_essay_response_463b39')}</option>
                  </select>
                </div>
              </div>

              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setIsAssignmentModalOpen(false)}>
                  {_ts('cancel_ea4788')}
                </button>
                <button type="submit" className="btn btn-primary">
                  {_ts('broadcast_assignment_813fbe')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Student: Submit Deliverable Modal */}
      {submittingAssignment && (
        <div className="modal-overlay" onClick={() => setSubmittingAssignment(null)}>
          <div className="modal-card" style={{ maxWidth: '640px' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <Upload size={20} color="var(--primary)" />
                <h3 style={{ fontSize: '1.15rem', margin: 0 }}>{_ts('submit_assignment_deliverable_cd8c9d')}</h3>
              </div>
              <button onClick={() => setSubmittingAssignment(null)} style={{ color: 'var(--text-muted)' }}>
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSubmitDeliverable}>
              <div className="modal-body">
                <div style={{
                  background: 'var(--bg-input)',
                  padding: '14px',
                  borderRadius: 'var(--radius-md)',
                  marginBottom: '16px'
                }}>
                  <div style={{ fontWeight: 700, fontSize: '1rem', marginBottom: '4px' }}>
                    {submittingAssignment.title}
                  </div>
                  <div className="text-muted text-xs" style={{ marginBottom: '8px' }}>
                    {_ts('due_5c3ffc')} <strong>{submittingAssignment.dueDate}</strong> {_ts('bull_total_points_92c3d8')} <strong>{submittingAssignment.totalMarks}</strong>
                  </div>
                  <p className="text-secondary text-xs" style={{ margin: 0, lineHeight: 1.5 }}>
                    {submittingAssignment.description}
                  </p>
                </div>

                <div className="form-group">
                  <label className="form-label">
                    {submittingAssignment.submissionFormat === 'repo'
                      ? _ts('git_repository_url_github_gitlab_1434be')
                      : submittingAssignment.submissionFormat === 'file'
                        ? 'Attachment File (Archive or Document)'
                        : 'Response Content'}
                    <span className="required">*</span>
                  </label>
                  <input
                    type={submittingAssignment.submissionFormat === 'repo' ? 'url' : 'text'}
                    required
                    placeholder={
                      submittingAssignment.submissionFormat === 'repo'
                        ? 'https://github.com/username/project-repository'
                        : _ts('project_submission_zip_or_cloud__bebbc2')
                    }
                    className="form-input"
                    value={submissionDeliverable}
                    onChange={(e) => {
                      setSubmissionDeliverable(e.target.value);
                      if (submissionError) setSubmissionError(null);
                    }}
                  />
                  {submissionError && (
                    <span className="text-danger text-xs" style={{ marginTop: '4px', display: 'block', fontWeight: 600 }}>
                      {submissionError}
                    </span>
                  )}
                  <span className="text-muted text-xs" style={{ marginTop: '4px', display: 'block' }}>
                    {_ts('ensure_repository_is_public_or_a_c2436e')}
                  </span>
                </div>

                <div className="form-group">
                  <label className="form-label">{_ts('notes_for_grader_faculty_optiona_f2b2aa')}</label>
                  <textarea
                    rows={3}
                    placeholder={_ts('mention_test_accounts_environmen_1f528c')}
                    className="form-textarea"
                    value={submissionNotes}
                    onChange={(e) => setSubmissionNotes(e.target.value)}
                  />
                </div>

                <div style={{
                  background: 'rgba(59, 130, 246, 0.08)',
                  border: '1px solid rgba(59, 130, 246, 0.2)',
                  borderRadius: 'var(--radius-md)',
                  padding: '12px 14px',
                  marginTop: '12px'
                }}>
                  <label style={{ display: 'flex', alignItems: 'flex-start', gap: '10px', cursor: 'pointer', fontSize: '0.85rem' }}>
                    <input
                      type="checkbox"
                      required
                      checked={honorCodeAgreed}
                      onChange={(e) => setHonorCodeAgreed(e.target.checked)}
                      style={{ marginTop: '3px' }}
                    />
                    <span>
                      <strong>{_ts('academic_honor_pledge_2222aa')}</strong> {_ts('i_confirm_that_this_submission_i_3b5eaf')}
                    </span>
                  </label>
                </div>


              </div>

              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setSubmittingAssignment(null)}>
                  {_ts('cancel_ea4788')}
                </button>
                <button type="submit" className="btn btn-primary" disabled={!honorCodeAgreed || !submissionDeliverable.trim()}>
                  <Check size={16} /> {_ts('submit_for_grading_96de91')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Student: View Submission & Feedback Modal */}
      {viewingAssignment && (
        <div className="modal-overlay" onClick={() => setViewingAssignment(null)}>
          <div className="modal-card" style={{ maxWidth: '640px' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <Award size={20} color="var(--primary)" />
                <h3 style={{ fontSize: '1.15rem', margin: 0 }}>{_ts('submission_evaluation_feedback_a3286f')}</h3>
              </div>
              <button onClick={() => setViewingAssignment(null)} style={{ color: 'var(--text-muted)' }}>
                <X size={20} />
              </button>
            </div>

            <div className="modal-body">
              <div style={{ marginBottom: '16px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                  <h4 style={{ fontSize: '1.1rem', margin: 0 }}>{viewingAssignment.title}</h4>
                  {viewingAssignment.learnerStatus === 'graded' ? (
                    <span className="badge badge-success">
                      {_ts('score_7807e0')} {viewingAssignment.learnerScore} / {viewingAssignment.totalMarks}
                    </span>
                  ) : (
                    <span className="badge badge-info">{_ts('under_faculty_review_896108')}</span>
                  )}
                </div>
                <p className="text-muted text-xs">
                  {_ts('submitted_on_6e9d94')} <strong>{viewingAssignment.learnerSubmittedAt || 'Recently submitted'}</strong>
                </p>
              </div>

              <div style={{
                background: 'var(--bg-input)',
                padding: '14px',
                borderRadius: 'var(--radius-md)',
                marginBottom: '16px'
              }}>
                <div className="text-muted text-xs font-semibold" style={{ marginBottom: '4px' }}>
                  {_ts('submitted_deliverable_aa5100')}
                </div>
                <code style={{ fontSize: '0.85rem', color: 'var(--primary)', wordBreak: 'break-all' }}>
                  {viewingAssignment.learnerSubmissionUrl || 'No deliverable link specified'}
                </code>
              </div>

              {viewingAssignment.learnerStatus === 'graded' ? (
                <div style={{
                  background: 'rgba(16, 185, 129, 0.08)',
                  border: '1px solid var(--success-border)',
                  borderRadius: 'var(--radius-md)',
                  padding: '16px'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
                    <CheckCircle2 size={18} color="var(--success)" />
                    <span style={{ fontWeight: 700, fontSize: '0.95rem', color: 'var(--success)' }}>
                      {_ts('faculty_evaluation_rubric_feedba_d4df7f')}
                    </span>
                  </div>
                  <p style={{ fontSize: '0.88rem', lineHeight: 1.6, margin: 0 }}>
                    {viewingAssignment.learnerFeedback}
                  </p>
                  <div style={{ marginTop: '12px', paddingTop: '10px', borderTop: '1px solid rgba(16, 185, 129, 0.2)', display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem' }}>
                    <span className="text-muted">{_ts('graded_by_3e837a')} <strong>{viewingAssignment.submissions?.find((s) => s.status === 'graded')?.gradedBy || 'Faculty Lead'}</strong></span>
                    <span style={{ fontWeight: 700, color: 'var(--success)' }}>
                      {_ts('letter_grade_023d02')} {viewingAssignment.submissions?.find((s) => s.status === 'graded')?.letterGrade || (viewingAssignment.learnerScore && viewingAssignment.learnerScore >= 90 ? 'A (Outstanding)' : 'B (Proficient)')} ({viewingAssignment.learnerScore ? Math.round((viewingAssignment.learnerScore / viewingAssignment.totalMarks) * 100) : 92}%)
                    </span>
                  </div>
                </div>
              ) : (
                <div style={{
                  background: 'rgba(59, 130, 246, 0.08)',
                  border: '1px solid rgba(59, 130, 246, 0.2)',
                  borderRadius: 'var(--radius-md)',
                  padding: '14px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '10px'
                }}>
                  <Clock size={18} color="var(--primary)" />
                  <span style={{ fontSize: '0.85rem' }}>
                    {viewingAssignment.learnerFeedback || 'Your submission has been queued for faculty evaluation. Marks and feedback will appear here once published.'}
                  </span>
                </div>
              )}
            </div>

            <div className="modal-footer">
              <button type="button" className="btn btn-secondary" onClick={() => setViewingAssignment(null)}>
                {_ts('close_d3d2e6')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Question Paper Inspection Modal for Admin / Trainer */}
      <ExamPaperPreviewModal
        isOpen={Boolean(previewAssessment)}
        onClose={() => setPreviewAssessment(null)}
        assessment={previewAssessment}
        onEditAssessment={(asm) => {
          setEditingDraft(asm);
          setIsCreateModalOpen(true);
        }}
      />

      {/* Assessment / Quiz Published Success Popup Modal */}
      {publishedPopupAssessment && (
        <div
          className="modal-overlay"
          style={{
            zIndex: 9999,
            position: 'fixed',
            inset: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px',
            background: 'rgba(5, 8, 22, 0.8)',
            backdropFilter: 'blur(8px)',
            animation: 'fadeIn 0.15s ease-out',
          }}
          onClick={() => setPublishedPopupAssessment(null)}
        >
          <div
            className="modal-card"
            style={{
              maxWidth: '540px',
              width: '100%',
              background: 'var(--bg-card)',
              border: '1px solid rgba(16, 185, 129, 0.4)',
              borderRadius: '20px',
              overflow: 'hidden',
              boxShadow: '0 25px 60px rgba(0, 0, 0, 0.6), 0 0 35px rgba(16, 185, 129, 0.18)',
              textAlign: 'center',
              padding: '32px 28px',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Animated Green Check Badge */}
            <div
              style={{
                width: '72px',
                height: '72px',
                borderRadius: '50%',
                background: 'rgba(16, 185, 129, 0.12)',
                color: '#10B981',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                marginBottom: '16px',
                border: '2px solid rgba(16, 185, 129, 0.4)',
                boxShadow: '0 0 30px rgba(16, 185, 129, 0.25)',
              }}
            >
              <CheckCircle2 size={42} />
            </div>

            <div>
              <span
                className="badge badge-success"
                style={{
                  fontSize: '0.75rem',
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  letterSpacing: '0.5px',
                  marginBottom: '8px',
                  display: 'inline-block',
                }}
              >
                {_ts('live_bull_published_to_syllabus_129572')}
              </span>
            </div>

            <h3 style={{ fontSize: '1.4rem', fontWeight: 800, margin: '8px 0 6px 0', color: 'var(--text-main)' }}>
              {_ts('assessment_published_successfull_6676ed')}
            </h3>

            <p style={{ fontSize: '0.88rem', color: 'var(--text-muted)', marginBottom: '22px', lineHeight: 1.5 }}>
              <strong style={{ color: 'var(--text-main)' }}>{publishedPopupAssessment.title}</strong> {_ts('is_now_live_all_enrolled_learner_e3d9eb')}
            </p>

            {/* Assessment Key Parameters Grid */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(2, 1fr)',
                gap: '12px',
                background: 'var(--bg-input)',
                border: '1px solid var(--border-subtle)',
                borderRadius: '12px',
                padding: '16px',
                marginBottom: '24px',
                textAlign: 'left',
              }}
            >
              <div>
                <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', textTransform: 'uppercase', display: 'block' }}>
                  {_ts('total_questions_473d2b')}
                </span>
                <strong style={{ fontSize: '0.95rem', color: 'var(--text-main)' }}>
                  {publishedPopupAssessment.questionsData?.length || publishedPopupAssessment.questionIds?.length || (Array.isArray(publishedPopupAssessment.questions) ? publishedPopupAssessment.questions.length : 0)} {_ts('items_9dea40')}
                </strong>
              </div>

              <div>
                <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', textTransform: 'uppercase', display: 'block' }}>
                  {_ts('total_pass_marks_943479')}
                </span>
                <strong style={{ fontSize: '0.95rem', color: 'var(--success)' }}>
                  {publishedPopupAssessment.totalMarks} {_ts('pts_pass_02a3bb')} {publishedPopupAssessment.passingMarks || publishedPopupAssessment.passmark || 1} {_ts('pts_7c4cea')}
                </strong>
              </div>

              <div>
                <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', textTransform: 'uppercase', display: 'block' }}>
                  {_ts('duration_e02d2a')}
                </span>
                <strong style={{ fontSize: '0.95rem', color: 'var(--text-main)' }}>
                  {publishedPopupAssessment.durationMinutes || 45} {_ts('minutes_f670ea')}
                </strong>
              </div>

              <div>
                <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', textTransform: 'uppercase', display: 'block' }}>
                  {_ts('proctoring_mode_f40320')}
                </span>
                <strong style={{ fontSize: '0.95rem', color: 'var(--primary)' }}>
                  {publishedPopupAssessment.proctoringMode === 'automated'
                    ? _ts('ai_telemetry_auto_9404f8')
                    : publishedPopupAssessment.proctoringMode === 'manual'
                    ? 'Google Meet Live'
                    : publishedPopupAssessment.proctoringMode === 'combined'
                    ? 'AI + Google Meet'
                    : 'Unproctored'}
                </strong>
              </div>
            </div>

            {/* Direct Student Network Link */}
            <div
              style={{
                background: 'var(--bg-surface)',
                border: '1px solid var(--border-accent)',
                borderRadius: '12px',
                padding: '12px 14px',
                marginBottom: '20px',
                textAlign: 'left',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
                <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--primary)', textTransform: 'uppercase' }}>
                  {_ts('student_direct_exam_link_network_1c2a36')}
                </span>
                <span className="text-muted text-xs">{_ts('share_with_students_on_any_devic_d7051e')}</span>
              </div>
              <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                <input
                  readOnly
                  value={`${window.location.origin}/exam/${publishedPopupAssessment.id}`}
                  style={{
                    flex: 1,
                    padding: '8px 12px',
                    fontSize: '0.82rem',
                    borderRadius: '8px',
                    border: '1px solid var(--border-subtle)',
                    background: 'var(--bg-input)',
                    color: 'var(--text-main)',
                    fontFamily: 'monospace',
                  }}
                  onClick={(e) => (e.target as HTMLInputElement).select()}
                />
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  style={{ gap: '6px', whiteSpace: 'nowrap' }}
                  onClick={() => {
                    const examUrl = `${window.location.origin}/exam/${publishedPopupAssessment.id}`;
                    navigator.clipboard.writeText(examUrl);
                    showNotice('Exam link copied! Share this link with students on other devices.');
                  }}
                >
                  <Copy size={13} /> {_ts('copy_link_78fc13')}
                </button>
              </div>
            </div>

            {/* Action Buttons */}
            <div style={{ display: 'flex', gap: '10px', justifyContent: 'center', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  const targetAss = publishedPopupAssessment;
                  setPublishedPopupAssessment(null);
                  setPreviewAssessment(targetAss);
                }}
                style={{ gap: '6px' }}
              >
                <Eye size={15} /> {_ts('check_exam_paper_bc4c00')}
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setPublishedPopupAssessment(null)}
                style={{
                  background: 'linear-gradient(135deg, #10B981 0%, #059669 100%)',
                  border: 'none',
                  color: '#FFFFFF',
                  fontWeight: 700,
                  padding: '10px 24px',
                  boxShadow: '0 4px 16px rgba(16, 185, 129, 0.3)',
                }}
              >
                {_ts('close_amp_view_assessments_465bd1')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Faculty: Assignment Submissions & Grading Modal */}
      {gradingAssignment && (
        <AssignmentGradingModal
          assignment={gradingAssignment}
          onClose={() => setGradingAssignment(null)}
          onSaveGrade={handleSaveAssignmentGrade}
          currentGraderName={user?.displayName || 'Marcus Johnson (Org Admin)'}
        />
      )}

      {/* Styled Confirmation Popup Modal */}
      <ConfirmationModal
        isOpen={deleteModalConfig.isOpen}
        title={deleteModalConfig.title}
        message={deleteModalConfig.message}
        confirmLabel="Delete"
        cancelLabel="Cancel"
        isDestructive={true}
        icon="trash"
        onConfirm={deleteModalConfig.onConfirm}
        onCancel={() => setDeleteModalConfig((prev) => ({ ...prev, isOpen: false }))}
      />
    </div>
  );
};
