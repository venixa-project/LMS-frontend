import React, { useState, useMemo, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useAuthStore } from '../../lib/store';
import { useCourseStore } from '../../lib/courseStore';
import { usePeopleStore } from '../../lib/peopleStore';
import { useCohortStore } from '../../lib/cohortStore';
import { useDepartmentStore } from '../../lib/departmentStore';
import { Course, Department, User, Cohort } from '../../types';
import {
  Share2, ArrowLeft, Link2, Copy, Check, ExternalLink, ShieldCheck,
  AlertCircle, Calendar, Users, Sliders, ToggleLeft, ToggleRight,
  Search, Filter, CheckSquare, Square, X, Send, BookOpen, Clock,
  Sparkles, CheckCircle2, ChevronRight, UserCheck, Layers, Info,
  Building, GraduationCap, Eye, UserPlus, RefreshCw
} from 'lucide-react';
import { useTranslation } from 'react-i18next';

export const ShareCoursePage: React.FC = () => {
  const { t: _ts } = useTranslation('screens');
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const { user, sendCourseInvitations } = useAuthStore();
  const { courses, getCourseById, updateCourseShareSettings, updateCourseStatus, isEnrolled } = useCourseStore();
  const { getStudents } = usePeopleStore();
  const { cohorts } = useCohortStore();

  // Find course either by param id or default to first published course
  const courseId = id || courses[0]?.id;
  const course = getCourseById(courseId || '');

  // Role permissions check
  const isPlatformAdmin = user?.activeRole === 'platform_admin';
  const isOrgAdmin = user?.activeRole === 'org_admin' || user?.activeRole === 'lms_admin' || (user?.activeRole as string) === 'industrial_admin';
  const isTrainer = user?.activeRole === 'trainer' || user?.activeRole === 'instructor' || user?.activeRole === 'assessment_author' || user?.activeRole === 'grader';
  const isStudent = user?.activeRole === 'student' || user?.activeRole === 'learner' || user?.activeRole === 'guest';

  // Trainer course assignment check
  const isTrainerAssignedCourse = useMemo(() => {
    if (!course || !isTrainer) return true;
    const trainerId = user?.id || '';
    const assignedIds = course.instructors || [];
    // Demo trainer u-004 fallback
    const isTrainerWilson = trainerId === 'u-004' || user?.email === 'trainer@lms.demo';
    const wilsonCourses = ['crs-001', 'crs-002', 'crs-004'];
    if (isTrainerWilson && wilsonCourses.includes(course.id)) return true;

    return assignedIds.includes(trainerId) || course.createdBy === trainerId;
  }, [course, isTrainer, user]);

  // Lead trainer name for display
  const assignedTrainer = useMemo(() => {
    if (!course) return null;
    const instructorId = course.instructors?.[0] || course.createdBy;
    return usePeopleStore.getState().users.find(u => u.id === instructorId) || usePeopleStore.getState().users.find(u => u.activeRole === 'trainer');
  }, [course]);

  // All active students from people store
  const allStudents = useMemo(() => {
    return getStudents().filter(s => s.status === 'active');
  }, [getStudents]);

  // Link & Access Configuration State
  const [linkActive, setLinkActive] = useState<boolean>(course?.shareableLinkEnabled ?? true);
  const [deadline, setDeadline] = useState<string>(course?.enrollmentDeadline || '');
  const [capacity, setCapacity] = useState<number>(course?.enrollmentCapacity || 100);
  const [requiresApproval, setRequiresApproval] = useState<boolean>(course?.enrollmentApprovalRequired ?? false);
  const [copied, setCopied] = useState<boolean>(false);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);

  // Recipient Modes: 'department' | 'cohort' | 'individual' | 'all'
  type RecipientMode = 'department' | 'cohort' | 'individual' | 'all';
  const [recipientMode, setRecipientMode] = useState<RecipientMode>('department');

  // Selected students across all departments/modes: Set of student IDs
  const [selectedStudentIds, setSelectedStudentIds] = useState<Set<string>>(new Set());

  // Department Mode State
  const [selectedDeptId, setSelectedDeptId] = useState<string>(useDepartmentStore.getState().departments[0]?.id || 'dep-001');
  const [deptSearch, setDeptSearch] = useState<string>('');

  // Cohort Mode State
  const [selectedCohortId, setSelectedCohortId] = useState<string>(cohorts[0]?.id || 'coh-001');
  const [cohortSearch, setCohortSearch] = useState<string>('');

  // Individual Mode State
  const [individualSearch, setIndividualSearch] = useState<string>('');
  const [individualDeptFilter, setIndividualDeptFilter] = useState<string>('all');

  // Custom Invitation Note
  const [customNote, setCustomNote] = useState<string>('');

  // Dispatch Confirmation Modal & Delivery Status
  const [isConfirmModalOpen, setIsConfirmModalOpen] = useState<boolean>(false);
  const [dispatchStatus, setDispatchStatus] = useState<{
    sent: boolean;
    count: number;
    recipients: string[];
    timestamp: string;
  } | null>(null);

  // Synchronize link state if course changes
  useEffect(() => {
    if (course) {
      setLinkActive(course.shareableLinkEnabled ?? true);
      setDeadline(course.enrollmentDeadline || '');
      setCapacity(course.enrollmentCapacity || 100);
      setRequiresApproval(course.enrollmentApprovalRequired ?? false);
    }
  }, [course]);

  // Canonical shareable URL
  const shareableUrl = `${window.location.origin}/course/${course?.id || courseId}`;

  // Copy Link Handler
  const handleCopyLink = async () => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(shareableUrl);
      } else {
        const textarea = document.createElement('textarea');
        textarea.value = shareableUrl;
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 3000);
    } catch (err) {
      console.warn('Failed to copy', err);
    }
  };

  // Save Settings Handler
  const handleSaveSettings = () => {
    if (!course) return;
    updateCourseShareSettings(course.id, {
      shareableLinkEnabled: linkActive,
      enrollmentDeadline: deadline || undefined,
      enrollmentCapacity: capacity,
      enrollmentApprovalRequired: requiresApproval,
    });
    setSaveNotice('Link & enrollment rules updated successfully!');
    setTimeout(() => setSaveNotice(null), 3000);
  };

  // 1. Department Filtered Students
  const selectedDepartment = useMemo(() => {
    return useDepartmentStore.getState().departments.find(d => d.id === selectedDeptId) || useDepartmentStore.getState().departments[0];
  }, [selectedDeptId]);

  const departmentStudents = useMemo(() => {
    return allStudents.filter(s => s.departmentId === selectedDeptId);
  }, [allStudents, selectedDeptId]);

  const filteredDeptStudents = useMemo(() => {
    const q = deptSearch.trim().toLowerCase();
    if (!q) return departmentStudents;
    return departmentStudents.filter(s =>
      s.displayName.toLowerCase().includes(q) ||
      s.email.toLowerCase().includes(q) ||
      (s.rollNo && s.rollNo.toLowerCase().includes(q)) ||
      s.id.toLowerCase().includes(q)
    );
  }, [departmentStudents, deptSearch]);

  // 2. Cohort Filtered Students
  const selectedCohort = useMemo(() => {
    return cohorts.find(c => c.id === selectedCohortId) || cohorts[0];
  }, [cohorts, selectedCohortId]);

  const cohortStudents = useMemo(() => {
    if (!selectedCohort || !selectedCohort.studentIds) return [];
    return allStudents.filter(s => selectedCohort.studentIds?.includes(s.id));
  }, [allStudents, selectedCohort]);

  const filteredCohortStudents = useMemo(() => {
    const q = cohortSearch.trim().toLowerCase();
    if (!q) return cohortStudents;
    return cohortStudents.filter(s =>
      s.displayName.toLowerCase().includes(q) ||
      s.email.toLowerCase().includes(q) ||
      (s.rollNo && s.rollNo.toLowerCase().includes(q))
    );
  }, [cohortStudents, cohortSearch]);

  // 3. Individual Search Filtered Students
  const filteredIndividualStudents = useMemo(() => {
    const q = individualSearch.trim().toLowerCase();
    return allStudents.filter(s => {
      const matchesDept = individualDeptFilter === 'all' || s.departmentId === individualDeptFilter;
      const matchesQuery = !q ||
        s.displayName.toLowerCase().includes(q) ||
        s.email.toLowerCase().includes(q) ||
        (s.rollNo && s.rollNo.toLowerCase().includes(q)) ||
        s.id.toLowerCase().includes(q);
      return matchesDept && matchesQuery;
    });
  }, [allStudents, individualSearch, individualDeptFilter]);

  // Selection toggle handlers
  const handleToggleStudent = (studentId: string) => {
    setSelectedStudentIds(prev => {
      const next = new Set(prev);
      if (next.has(studentId)) {
        next.delete(studentId);
      } else {
        next.add(studentId);
      }
      return next;
    });
  };

  const handleSelectAllInList = (students: User[]) => {
    setSelectedStudentIds(prev => {
      const next = new Set(prev);
      students.forEach(s => next.add(s.id));
      return next;
    });
  };

  const handleDeselectAllInList = (students: User[]) => {
    setSelectedStudentIds(prev => {
      const next = new Set(prev);
      students.forEach(s => next.delete(s.id));
      return next;
    });
  };

  const handleClearAllSelections = () => {
    setSelectedStudentIds(new Set());
  };

  // Selected student user objects
  const selectedStudentsList = useMemo(() => {
    return allStudents.filter(s => selectedStudentIds.has(s.id));
  }, [allStudents, selectedStudentIds]);

  // Inviter metadata
  const inviterName = user?.displayName || 'Campus Administrator';
  const inviterRole = isTrainer ? 'Faculty Trainer' : isPlatformAdmin ? 'Platform Administrator' : 'Institution Administrator';

  // Handle Dispatch Invitations
  const handleConfirmSend = () => {
    if (!course || selectedStudentIds.size === 0) return;

    const recipientIds = Array.from(selectedStudentIds);
    const result = sendCourseInvitations({
      courseId: course.id,
      courseTitle: course.title,
      courseShortDesc: course.shortDescription,
      inviterName,
      inviterRole,
      recipientIds,
      customMessage: customNote.trim() || undefined,
    });

    setIsConfirmModalOpen(false);
    setDispatchStatus({
      sent: true,
      count: result.count,
      recipients: result.recipients,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
    });
  };

  // Unauthorized view for unauthorized roles (e.g. students)
  if (isStudent) {
    return (
      <div style={{ maxWidth: '800px', margin: '40px auto', textAlign: 'center', padding: '32px' }} className="card">
        <AlertCircle size={48} color="var(--danger)" style={{ margin: '0 auto 16px' }} />
        <h2 style={{ fontSize: '1.4rem', marginBottom: '8px' }}>{_ts('access_restricted_8c5c41')}</h2>
        <p className="text-secondary text-sm" style={{ marginBottom: '20px' }}>
          {_ts('course_sharing_and_student_invit_81f230')}
        </p>
        <Link to="/courses" className="btn btn-primary" style={{ width: 'fit-content', margin: '0 auto' }}>
          {_ts('return_to_course_catalog_c6b9a9')}
        </Link>
      </div>
    );
  }

  // Course not found fallback
  if (!course) {
    return (
      <div style={{ maxWidth: '800px', margin: '40px auto', textAlign: 'center', padding: '32px' }} className="card">
        <AlertCircle size={48} color="var(--warning)" style={{ margin: '0 auto 16px' }} />
        <h2 style={{ fontSize: '1.4rem', marginBottom: '8px' }}>{_ts('course_not_found_b02676')}</h2>
        <p className="text-secondary text-sm" style={{ marginBottom: '20px' }}>
          {_ts('the_requested_course_with_identi_13e45f')} <code>{courseId}</code> {_ts('could_not_be_located_in_your_ins_4af2d3')}
        </p>
        <Link to="/courses" className="btn btn-primary" style={{ width: 'fit-content', margin: '0 auto' }}>
          {_ts('back_to_courses_aebc0d')}
        </Link>
      </div>
    );
  }

  // Trainer access restriction if course is not assigned to them
  if (isTrainer && !isTrainerAssignedCourse) {
    return (
      <div style={{ maxWidth: '800px', margin: '40px auto', textAlign: 'center', padding: '32px' }} className="card">
        <ShieldCheck size={48} color="var(--warning)" style={{ margin: '0 auto 16px' }} />
        <h2 style={{ fontSize: '1.4rem', marginBottom: '8px' }}>{_ts('faculty_access_restriction_d8de6e')}</h2>
        <p className="text-secondary text-sm" style={{ marginBottom: '14px', lineHeight: 1.5 }}>
          {_ts('as_a_faculty_trainer_you_can_onl_1da32f')} <strong>"{course.title}"</strong> ({course.id}{_ts('is_assigned_to_c71454')}{' '}
          <strong>{assignedTrainer?.displayName || 'another instructor'}</strong>.
        </p>
        <p className="text-muted text-xs" style={{ marginBottom: '24px' }}>
          {_ts('please_select_a_course_assigned__b26b0c')}
        </p>
        <div style={{ display: 'flex', gap: '12px', justifyContent: 'center' }}>
          <Link to="/courses" className="btn btn-secondary">
            {_ts('back_to_course_builder_d47709')}
          </Link>
          <Link to="/my-learning" className="btn btn-primary">
            {_ts('view_my_assigned_courses_cebe77')}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div style={{ maxWidth: '1200px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '24px', paddingBottom: '60px' }}>
      {/* Top Header & Breadcrumb */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '14px' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
            <Link
              to="/courses"
              className="text-muted text-xs"
              style={{ display: 'flex', alignItems: 'center', gap: '4px', textDecoration: 'none' }}
            >
              <ArrowLeft size={13} /> {_ts('back_to_courses_fc7153')}
            </Link>
            <span className="text-muted text-xs">{_ts('bull_8d0ebc')}</span>
            <Link to={`/course/${course.id}`} className="text-muted text-xs" style={{ textDecoration: 'none' }}>
              {_ts('course_details_103a30')}{course.id})
            </Link>
            <span className="text-muted text-xs">{_ts('bull_8d0ebc')}</span>
            <span className="badge badge-primary" style={{ fontSize: '0.7rem' }}>
              {_ts('course_sharing_recipient_targeti_cf16e7')}
            </span>
          </div>

          <h1 style={{ fontSize: '1.75rem', margin: '0 0 6px 0', display: 'flex', alignItems: 'center', gap: '10px' }}>
            <Share2 size={24} color="var(--primary)" />
            {_ts('share_course_92791d')} {course.title}
          </h1>
          <p className="text-secondary text-sm" style={{ margin: 0 }}>
            {_ts('configure_official_access_links__97138b')}
          </p>
        </div>

        <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => navigate('/courses')}
            style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
          >
            <ArrowLeft size={14} /> {_ts('back_to_course_builder_c3f0ff')}
          </button>
          <a
            href={`/course/${course.id}`}
            target="_blank"
            rel="noreferrer"
            className="btn btn-secondary btn-sm"
            style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
          >
            <ExternalLink size={14} /> {_ts('preview_course_page_ffdbe8')}
          </a>
        </div>
      </div>

      {/* Course Context & Publication Status Banner */}
      <div
        className="card"
        style={{
          background: 'var(--bg-card)',
          border: '1px solid var(--border-subtle)',
          padding: '18px 22px',
          display: 'flex',
          flexDirection: 'column',
          gap: '14px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div
              style={{
                width: '42px',
                height: '42px',
                borderRadius: '10px',
                background: 'var(--primary-light)',
                color: 'var(--primary)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <BookOpen size={20} />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <span style={{ fontWeight: 700, fontSize: '1.05rem' }}>{course.title}</span>
                <code style={{ fontSize: '0.75rem', background: 'var(--bg-input)', padding: '2px 6px', borderRadius: '4px' }}>
                  {course.id}
                </code>
                <span
                  className={`badge badge-${course.status === 'published' ? 'active' : course.status === 'draft' ? 'draft' : 'warning'}`}
                  style={{ textTransform: 'capitalize' }}
                >
                  {course.status}
                </span>
                <span className="badge badge-primary">{course.category}</span>
              </div>
              <div className="text-muted text-xs" style={{ marginTop: '4px' }}>
                {_ts('assigned_faculty_dc7f26')} <strong>{assignedTrainer?.displayName || 'Assigned Instructor'}</strong> {_ts('bull_duration_355dc9')}{' '}
                {course.durationHours || 40} {_ts('hrs_bull_level_c1bf72')} {course.level || 'Intermediate'} {_ts('bull_enrolled_61c07b')}{' '}
                <strong>{course.enrolledLearners || course.learnerCount || 0}</strong> / {course.enrollmentCapacity || 100} {_ts('seats_9a5287')}
              </div>
            </div>
          </div>

          {/* Quick Publish Action if course is not published */}
          {course.status !== 'published' && (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => {
                updateCourseStatus(course.id, 'published');
                setSaveNotice('Course has been published and is now open for enrollment!');
                setTimeout(() => setSaveNotice(null), 3500);
              }}
              style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
            >
              <Sparkles size={14} /> {_ts('publish_course_now_c688a4')}
            </button>
          )}
        </div>

        {course.status !== 'published' && (
          <div
            style={{
              background: 'var(--warning-bg)',
              border: '1px solid var(--warning-border)',
              color: 'var(--warning)',
              padding: '10px 14px',
              borderRadius: 'var(--radius-md)',
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              fontSize: '0.825rem',
            }}
          >
            <AlertCircle size={16} style={{ flexShrink: 0 }} />
            <div>
              <strong>{_ts('course_is_currently_in_345b7a')} {course.status} status.</strong> {_ts('only_published_courses_permit_ac_287434')}
            </div>
          </div>
        )}
      </div>

      {/* Main Sharing Layout Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '24px' }}>
        {/* SECTION 1: COURSE LINK & ENROLLMENT RULES */}
        <div
          className="card"
          style={{
            padding: '24px',
            display: 'flex',
            flexDirection: 'column',
            gap: '18px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Link2 size={18} color="var(--primary)" />
              <h2 style={{ fontSize: '1.15rem', margin: 0 }}>{_ts('official_course_link_access_sett_ac814d')}</h2>
            </div>
            <span className="text-muted text-xs">{_ts('venilearn_canonical_enrollment_g_2e7886')}</span>
          </div>

          {/* Link URL Bar */}
          <div>
            <label className="form-label" style={{ fontSize: '0.8rem', marginBottom: '6px' }}>
              {_ts('canonical_shareable_course_url_266a71')}
            </label>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <input
                type="text"
                readOnly
                value={shareableUrl}
                className="form-input"
                style={{
                  fontFamily: 'var(--font-mono)',
                  fontSize: '0.85rem',
                  background: 'var(--bg-input)',
                  color: 'var(--primary)',
                  fontWeight: 600,
                  flex: 1,
                  minWidth: '280px',
                }}
                onClick={(e) => (e.target as HTMLInputElement).select()}
              />
              <button
                type="button"
                className={`btn ${copied ? 'btn-success' : 'btn-primary'}`}
                onClick={handleCopyLink}
                style={{
                  minWidth: '130px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                }}
              >
                {copied ? (
                  <>
                    <Check size={15} /> {_ts('copied_6d6db5')}
                  </>
                ) : (
                  <>
                    <Copy size={15} /> {_ts('copy_link_78fc13')}
                  </>
                )}
              </button>
              <a
                href={`/course/${course.id}`}
                target="_blank"
                rel="noreferrer"
                className="btn btn-secondary"
                style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
              >
                <ExternalLink size={14} /> {_ts('open_course_f17b4e')}
              </a>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '6px' }}>
              <span className="text-muted text-xs">
                {_ts('students_opening_this_official_u_bd9a35')}
              </span>
              <span className="text-muted text-xs" style={{ fontStyle: 'italic' }}>
                {_ts('copying_the_link_does_not_automa_652821')}
              </span>
            </div>
          </div>

          {/* Access Controls Grid */}
          <div
            style={{
              background: 'var(--bg-surface)',
              border: '1px solid var(--border-subtle)',
              borderRadius: 'var(--radius-md)',
              padding: '16px',
              display: 'flex',
              flexDirection: 'column',
              gap: '14px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
              <div>
                <div style={{ fontWeight: 600, fontSize: '0.875rem' }}>{_ts('link_sharing_active_state_a084a5')}</div>
                <div className="text-muted text-xs">
                  {linkActive
                    ? _ts('link_is_active_anyone_with_this__45aca5')
                    : _ts('link_is_deactivated_students_vis_8063a4')}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setLinkActive(!linkActive)}
                style={{
                  background: 'none',
                  border: 'none',
                  cursor: 'pointer',
                  color: linkActive ? 'var(--success)' : 'var(--text-muted)',
                  display: 'flex',
                  alignItems: 'center',
                }}
                title={linkActive ? _ts('deactivate_course_link_904bd1') : _ts('activate_course_link_2f17a7')}
              >
                {linkActive ? <ToggleRight size={34} /> : <ToggleLeft size={34} />}
              </button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '12px' }}>
              <div>
                <label className="form-label" style={{ fontSize: '0.75rem' }}>
                  <Calendar size={13} /> {_ts('enrollment_deadline_bfa5c8')}
                </label>
                <input
                  type="date"
                  className="form-input"
                  value={deadline}
                  onChange={(e) => setDeadline(e.target.value)}
                  style={{ fontSize: '0.825rem' }}
                />
              </div>

              <div>
                <label className="form-label" style={{ fontSize: '0.75rem' }}>
                  <Users size={13} /> {_ts('max_seat_capacity_6755da')}
                </label>
                <input
                  type="number"
                  min="1"
                  max="1000"
                  className="form-input"
                  value={capacity}
                  onChange={(e) => setCapacity(parseInt(e.target.value, 10) || 100)}
                  style={{ fontSize: '0.825rem' }}
                />
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <div>
                    <label className="form-label" style={{ fontSize: '0.75rem', margin: 0 }}>
                      {_ts('require_admin_approval_79428e')}
                    </label>
                    <span className="text-muted text-xs" style={{ display: 'block' }}>
                      {requiresApproval ? _ts('manual_approval_required_d3219b') : _ts('instant_automatic_join_ebfb1a')}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setRequiresApproval(!requiresApproval)}
                    style={{
                      background: 'none',
                      border: 'none',
                      cursor: 'pointer',
                      color: requiresApproval ? 'var(--primary)' : 'var(--text-muted)',
                    }}
                  >
                    {requiresApproval ? <ToggleRight size={28} /> : <ToggleLeft size={28} />}
                  </button>
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: '10px' }}>
              {saveNotice && (
                <span style={{ color: 'var(--success)', fontSize: '0.8rem', fontWeight: 600 }}>
                  ✓ {saveNotice}
                </span>
              )}
              <button type="button" className="btn btn-secondary btn-sm" onClick={handleSaveSettings}>
                {_ts('save_link_access_rules_24b88d')}
              </button>
            </div>
          </div>
        </div>

        {/* SECTION 2: CHOOSE RECIPIENTS (THE 4 MODES) */}
        <div
          className="card"
          style={{
            padding: '24px',
            display: 'flex',
            flexDirection: 'column',
            gap: '18px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Users size={18} color="var(--primary)" />
                <h2 style={{ fontSize: '1.15rem', margin: 0 }}>{_ts('choose_recipients_caa55d')}</h2>
              </div>
              <p className="text-muted text-xs" style={{ margin: '3px 0 0 0' }}>
                {_ts('target_institutional_learners_by_4db49b')}
              </p>
            </div>

            {/* Selected Count Indicator */}
            <div
              style={{
                background: selectedStudentIds.size > 0 ? 'var(--primary-light)' : 'var(--bg-input)',
                border: `1px solid ${selectedStudentIds.size > 0 ? 'var(--primary)' : 'var(--border-subtle)'}`,
                padding: '6px 14px',
                borderRadius: 'var(--radius-md)',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
              }}
            >
              <UserCheck size={16} color={selectedStudentIds.size > 0 ? _ts('var_primary_cb62ca') : _ts('var_text_muted_6ad669')} />
              <span style={{ fontSize: '0.85rem', fontWeight: 700, color: selectedStudentIds.size > 0 ? 'var(--primary)' : 'var(--text-main)' }}>
                {selectedStudentIds.size} {_ts('student_f5c0a1')}{selectedStudentIds.size === 1 ? '' : 's'} {_ts('selected_91b442')}
              </span>
              {selectedStudentIds.size > 0 && (
                <button
                  type="button"
                  onClick={handleClearAllSelections}
                  style={{
                    background: 'none',
                    border: 'none',
                    cursor: 'pointer',
                    color: 'var(--text-muted)',
                    padding: 0,
                    marginLeft: '4px',
                  }}
                  title={_ts('clear_all_selected_recipients_99fbec')}
                >
                  <X size={14} />
                </button>
              )}
            </div>
          </div>

          {/* Mode Selector Tabs */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
              gap: '10px',
            }}
          >
            {/* Mode 1: Department */}
            <button
              type="button"
              onClick={() => setRecipientMode('department')}
              style={{
                background: recipientMode === 'department' ? 'var(--bg-card)' : 'var(--bg-surface)',
                border: recipientMode === 'department' ? '2px solid var(--primary)' : '1px solid var(--border-subtle)',
                borderRadius: 'var(--radius-md)',
                padding: '12px 14px',
                textAlign: 'left',
                cursor: 'pointer',
                display: 'flex',
                flexDirection: 'column',
                gap: '4px',
                transition: 'var(--transition)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ fontWeight: 700, fontSize: '0.9rem', color: recipientMode === 'department' ? 'var(--primary)' : 'var(--text-main)' }}>
                  {_ts('by_department_553fa2')}
                </span>
                <Building size={16} color={recipientMode === 'department' ? _ts('var_primary_cb62ca') : _ts('var_text_muted_6ad669')} />
              </div>
              <span className="text-muted text-xs">
                {_ts('select_an_academic_department_an_3e678a')}
              </span>
            </button>

            {/* Mode 2: Cohort */}
            <button
              type="button"
              onClick={() => setRecipientMode('cohort')}
              style={{
                background: recipientMode === 'cohort' ? 'var(--bg-card)' : 'var(--bg-surface)',
                border: recipientMode === 'cohort' ? '2px solid var(--primary)' : '1px solid var(--border-subtle)',
                borderRadius: 'var(--radius-md)',
                padding: '12px 14px',
                textAlign: 'left',
                cursor: 'pointer',
                display: 'flex',
                flexDirection: 'column',
                gap: '4px',
                transition: 'var(--transition)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ fontWeight: 700, fontSize: '0.9rem', color: recipientMode === 'cohort' ? 'var(--primary)' : 'var(--text-main)' }}>
                  {_ts('by_cohort_batch_b9286a')}
                </span>
                <GraduationCap size={16} color={recipientMode === 'cohort' ? _ts('var_primary_cb62ca') : _ts('var_text_muted_6ad669')} />
              </div>
              <span className="text-muted text-xs">
                {_ts('target_learners_assigned_to_a_sp_715dd2')}
              </span>
            </button>

            {/* Mode 3: Individual */}
            <button
              type="button"
              onClick={() => setRecipientMode('individual')}
              style={{
                background: recipientMode === 'individual' ? 'var(--bg-card)' : 'var(--bg-surface)',
                border: recipientMode === 'individual' ? '2px solid var(--primary)' : '1px solid var(--border-subtle)',
                borderRadius: 'var(--radius-md)',
                padding: '12px 14px',
                textAlign: 'left',
                cursor: 'pointer',
                display: 'flex',
                flexDirection: 'column',
                gap: '4px',
                transition: 'var(--transition)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ fontWeight: 700, fontSize: '0.9rem', color: recipientMode === 'individual' ? 'var(--primary)' : 'var(--text-main)' }}>
                  {_ts('individual_students_769223')}
                </span>
                <Search size={16} color={recipientMode === 'individual' ? _ts('var_primary_cb62ca') : _ts('var_text_muted_6ad669')} />
              </div>
              <span className="text-muted text-xs">
                {_ts('search_across_all_students_by_na_9d937b')}
              </span>
            </button>

            {/* Mode 4: All Institution Students */}
            <button
              type="button"
              onClick={() => setRecipientMode('all')}
              style={{
                background: recipientMode === 'all' ? 'var(--bg-card)' : 'var(--bg-surface)',
                border: recipientMode === 'all' ? '2px solid var(--primary)' : '1px solid var(--border-subtle)',
                borderRadius: 'var(--radius-md)',
                padding: '12px 14px',
                textAlign: 'left',
                cursor: 'pointer',
                display: 'flex',
                flexDirection: 'column',
                gap: '4px',
                transition: 'var(--transition)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ fontWeight: 700, fontSize: '0.9rem', color: recipientMode === 'all' ? 'var(--primary)' : 'var(--text-main)' }}>
                  {_ts('all_institution_students_8e94eb')}
                </span>
                <Users size={16} color={recipientMode === 'all' ? _ts('var_primary_cb62ca') : _ts('var_text_muted_6ad669')} />
              </div>
              <span className="text-muted text-xs">
                {_ts('broad_campus_broadcast_to_all_re_4f9023')}
              </span>
            </button>
          </div>

          {/* ======================================================== */}
          {/* MODE 1: DEPARTMENT TARGETING CONTENT */}
          {/* ======================================================== */}
          {recipientMode === 'department' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              {/* Department Dropdown & Back / Switch Controls */}
              <div
                style={{
                  background: 'var(--bg-surface)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: 'var(--radius-md)',
                  padding: '16px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: '12px',
                }}
              >
                <div style={{ flex: 1, minWidth: '240px' }}>
                  <label className="form-label" style={{ fontSize: '0.8rem', marginBottom: '6px' }}>
                    <Building size={14} color="var(--primary)" /> {_ts('select_department_a384e3')}
                  </label>
                  <select
                    className="form-select"
                    value={selectedDeptId}
                    onChange={(e) => {
                      setSelectedDeptId(e.target.value);
                      setDeptSearch('');
                    }}
                    style={{ fontSize: '0.875rem', fontWeight: 600 }}
                  >
                    {useDepartmentStore.getState().departments.map((dept) => (
                      <option key={dept.id} value={dept.id}>
                        {dept.name} ({dept.id}{_ts('bull_8b949a')} {dept.memberCount || 50} {_ts('members_d2e308')}
                      </option>
                    ))}
                  </select>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', justifyContent: 'center' }}>
                  <span className="text-muted text-xs">{_ts('active_filtered_department_a43683')}</span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '2px' }}>
                    <span className="badge badge-primary" style={{ fontSize: '0.8rem', padding: '4px 10px' }}>
                      {selectedDepartment?.name}
                    </span>
                    <span className="text-muted text-xs">
                      ({departmentStudents.length} {_ts('students_found_c69c45')}
                    </span>
                  </div>
                </div>
              </div>

              {/* Department Student Filtering Bar */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
                <div style={{ position: 'relative', flex: 1, minWidth: '240px' }}>
                  <Search size={15} style={{ position: 'absolute', left: '12px', top: '10px', color: 'var(--text-muted)' }} />
                  <input
                    type="text"
                    placeholder={`Search students in ${selectedDepartment?.name} by name, roll no, or email...`}
                    value={deptSearch}
                    onChange={(e) => setDeptSearch(e.target.value)}
                    className="form-input"
                    style={{ paddingLeft: '34px', fontSize: '0.825rem' }}
                  />
                  {deptSearch && (
                    <button
                      type="button"
                      onClick={() => setDeptSearch('')}
                      style={{ position: 'absolute', right: '10px', top: '9px', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)' }}
                    >
                      <X size={14} />
                    </button>
                  )}
                </div>

                <div style={{ display: 'flex', gap: '8px' }}>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => handleSelectAllInList(filteredDeptStudents)}
                    style={{ fontSize: '0.75rem', display: 'flex', alignItems: 'center', gap: '4px' }}
                  >
                    <CheckSquare size={13} /> {_ts('select_all_filtered_d2b2e3')}{filteredDeptStudents.length})
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => handleDeselectAllInList(filteredDeptStudents)}
                    style={{ fontSize: '0.75rem', display: 'flex', alignItems: 'center', gap: '4px' }}
                  >
                    <Square size={13} /> {_ts('deselect_filtered_f517da')}
                  </button>
                </div>
              </div>

              {/* Multi-Department Accumulation Notice */}
              <div
                style={{
                  background: 'rgba(59, 130, 246, 0.08)',
                  border: '1px solid rgba(59, 130, 246, 0.25)',
                  borderRadius: 'var(--radius-md)',
                  padding: '8px 12px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  fontSize: '0.8rem',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Info size={14} color="var(--primary)" />
                  <span>
                    <strong>{_ts('multi_department_selection_219b3d')}</strong> {_ts('you_can_select_students_in_38b6ce')} <em>{selectedDepartment?.name}</em>{_ts('then_select_another_department_f_7060d3')}
                  </span>
                </div>
                <span className="badge badge-active" style={{ fontSize: '0.7rem' }}>
                  {_ts('duplicate_protected_27e9db')}
                </span>
              </div>

              {/* Student List Table */}
              <div className="table-container" style={{ maxHeight: '380px', overflowY: 'auto' }}>
                <table className="table" style={{ fontSize: '0.825rem' }}>
                  <thead>
                    <tr>
                      <th style={{ width: '40px', textAlign: 'center' }}>
                        <input
                          type="checkbox"
                          checked={filteredDeptStudents.length > 0 && filteredDeptStudents.every(s => selectedStudentIds.has(s.id))}
                          onChange={(e) => {
                            if (e.target.checked) {
                              handleSelectAllInList(filteredDeptStudents);
                            } else {
                              handleDeselectAllInList(filteredDeptStudents);
                            }
                          }}
                        />
                      </th>
                      <th>{_ts('student_name_1f517a')}</th>
                      <th>{_ts('student_id_roll_no_27a76f')}</th>
                      <th>{_ts('email_address_643a86')}</th>
                      <th>{_ts('course_enrollment_status_07235a')}</th>
                      <th style={{ textAlign: 'right' }}>{_ts('action_004bf6')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredDeptStudents.length === 0 ? (
                      <tr>
                        <td colSpan={6} style={{ textAlign: 'center', padding: '30px', color: 'var(--text-muted)' }}>
                          {_ts('no_students_found_matching_your__f81e8d')} {selectedDepartment?.name}.
                        </td>
                      </tr>
                    ) : (
                      filteredDeptStudents.map((st) => {
                        const isSelected = selectedStudentIds.has(st.id);
                        const alreadyEnrolled = isEnrolled(course.id) && st.id === user?.id; // check enrollment
                        return (
                          <tr
                            key={st.id}
                            onClick={() => handleToggleStudent(st.id)}
                            style={{
                              background: isSelected ? 'var(--primary-light)' : undefined,
                              cursor: 'pointer',
                            }}
                          >
                            <td style={{ textAlign: 'center' }} onClick={(e) => e.stopPropagation()}>
                              <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={() => handleToggleStudent(st.id)}
                              />
                            </td>
                            <td>
                              <div style={{ fontWeight: 600 }}>{st.displayName}</div>
                            </td>
                            <td>
                              <code>{st.rollNo || st.id}</code>
                            </td>
                            <td>
                              <span className="text-secondary">{st.email}</span>
                            </td>
                            <td>
                              {alreadyEnrolled ? (
                                <span className="badge badge-active" style={{ fontSize: '0.7rem' }}>
                                  {_ts('already_enrolled_b43fce')}
                                </span>
                              ) : (
                                <span className="badge badge-primary" style={{ fontSize: '0.7rem' }}>
                                  {_ts('eligible_for_invitation_d5fefd')}
                                </span>
                              )}
                            </td>
                            <td style={{ textAlign: 'right' }}>
                              <button
                                type="button"
                                className={`btn ${isSelected ? 'btn-danger' : 'btn-secondary'} btn-sm`}
                                style={{ padding: '3px 8px', fontSize: '0.75rem' }}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleToggleStudent(st.id);
                                }}
                              >
                                {isSelected ? _ts('remove_1063e3') : _ts('select_672ac3')}
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ======================================================== */}
          {/* MODE 2: COHORT / BATCH TARGETING CONTENT */}
          {/* ======================================================== */}
          {recipientMode === 'cohort' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div
                style={{
                  background: 'var(--bg-surface)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: 'var(--radius-md)',
                  padding: '16px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: '12px',
                }}
              >
                <div style={{ flex: 1, minWidth: '240px' }}>
                  <label className="form-label" style={{ fontSize: '0.8rem', marginBottom: '6px' }}>
                    <GraduationCap size={14} color="var(--primary)" /> {_ts('select_cohort_batch_973e1e')}
                  </label>
                  <select
                    className="form-select"
                    value={selectedCohortId}
                    onChange={(e) => {
                      setSelectedCohortId(e.target.value);
                      setCohortSearch('');
                    }}
                    style={{ fontSize: '0.875rem', fontWeight: 600 }}
                  >
                    {cohorts.map((coh) => (
                      <option key={coh.id} value={coh.id}>
                        {coh.code} {_ts('bull_8d0ebc')} {coh.name} ({coh.learnerCount || 0} {_ts('students_ecf2bb')}
                      </option>
                    ))}
                  </select>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', justifyContent: 'center' }}>
                  <span className="text-muted text-xs">{_ts('assigned_cohort_schedule_9552aa')}</span>
                  <div style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-main)', marginTop: '2px' }}>
                    {selectedCohort?.startDate} {_ts('rarr_2ee55a')} {selectedCohort?.endDate}
                  </div>
                  <span className="text-muted text-xs">
                    {_ts('capacity_842352')} {selectedCohort?.capacity || 30} {_ts('seats_9a5287')}
                  </span>
                </div>
              </div>

              {/* Cohort Student Filter Bar */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
                <div style={{ position: 'relative', flex: 1, minWidth: '240px' }}>
                  <Search size={15} style={{ position: 'absolute', left: '12px', top: '10px', color: 'var(--text-muted)' }} />
                  <input
                    type="text"
                    placeholder={`Search students in cohort ${selectedCohort?.code}...`}
                    value={cohortSearch}
                    onChange={(e) => setCohortSearch(e.target.value)}
                    className="form-input"
                    style={{ paddingLeft: '34px', fontSize: '0.825rem' }}
                  />
                </div>

                <div style={{ display: 'flex', gap: '8px' }}>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => handleSelectAllInList(filteredCohortStudents)}
                    style={{ fontSize: '0.75rem', display: 'flex', alignItems: 'center', gap: '4px' }}
                  >
                    <CheckSquare size={13} /> {_ts('select_all_cohort_students_9597dc')}{filteredCohortStudents.length})
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => handleDeselectAllInList(filteredCohortStudents)}
                    style={{ fontSize: '0.75rem', display: 'flex', alignItems: 'center', gap: '4px' }}
                  >
                    <Square size={13} /> {_ts('deselect_all_ddda55')}
                  </button>
                </div>
              </div>

              {/* Cohort Student Table */}
              <div className="table-container" style={{ maxHeight: '380px', overflowY: 'auto' }}>
                <table className="table" style={{ fontSize: '0.825rem' }}>
                  <thead>
                    <tr>
                      <th style={{ width: '40px', textAlign: 'center' }}>
                        <input
                          type="checkbox"
                          checked={filteredCohortStudents.length > 0 && filteredCohortStudents.every(s => selectedStudentIds.has(s.id))}
                          onChange={(e) => {
                            if (e.target.checked) {
                              handleSelectAllInList(filteredCohortStudents);
                            } else {
                              handleDeselectAllInList(filteredCohortStudents);
                            }
                          }}
                        />
                      </th>
                      <th>{_ts('student_name_1f517a')}</th>
                      <th>{_ts('roll_number_aeba82')}</th>
                      <th>{_ts('email_ce8ae9')}</th>
                      <th>{_ts('department_1d17cb')}</th>
                      <th style={{ textAlign: 'right' }}>{_ts('action_004bf6')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredCohortStudents.length === 0 ? (
                      <tr>
                        <td colSpan={6} style={{ textAlign: 'center', padding: '30px', color: 'var(--text-muted)' }}>
                          {_ts('no_students_currently_assigned_t_b04a2c')}
                        </td>
                      </tr>
                    ) : (
                      filteredCohortStudents.map((st) => {
                        const isSelected = selectedStudentIds.has(st.id);
                        const deptName = useDepartmentStore.getState().departments.find(d => d.id === st.departmentId)?.name || 'General';
                        return (
                          <tr
                            key={st.id}
                            onClick={() => handleToggleStudent(st.id)}
                            style={{
                              background: isSelected ? 'var(--primary-light)' : undefined,
                              cursor: 'pointer',
                            }}
                          >
                            <td style={{ textAlign: 'center' }} onClick={(e) => e.stopPropagation()}>
                              <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={() => handleToggleStudent(st.id)}
                              />
                            </td>
                            <td>
                              <div style={{ fontWeight: 600 }}>{st.displayName}</div>
                            </td>
                            <td>
                              <code>{st.rollNo || st.id}</code>
                            </td>
                            <td>
                              <span className="text-secondary">{st.email}</span>
                            </td>
                            <td>
                              <span className="badge badge-primary" style={{ fontSize: '0.7rem' }}>{deptName}</span>
                            </td>
                            <td style={{ textAlign: 'right' }}>
                              <button
                                type="button"
                                className={`btn ${isSelected ? 'btn-danger' : 'btn-secondary'} btn-sm`}
                                style={{ padding: '3px 8px', fontSize: '0.75rem' }}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleToggleStudent(st.id);
                                }}
                              >
                                {isSelected ? _ts('remove_1063e3') : _ts('select_672ac3')}
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ======================================================== */}
          {/* MODE 3: INDIVIDUAL STUDENTS TARGETING CONTENT */}
          {/* ======================================================== */}
          {recipientMode === 'individual' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
                <div style={{ position: 'relative', flex: 1, minWidth: '240px' }}>
                  <Search size={15} style={{ position: 'absolute', left: '12px', top: '10px', color: 'var(--text-muted)' }} />
                  <input
                    type="text"
                    placeholder={_ts('search_any_student_by_name_stude_03a9d1')}
                    value={individualSearch}
                    onChange={(e) => setIndividualSearch(e.target.value)}
                    className="form-input"
                    style={{ paddingLeft: '34px', fontSize: '0.825rem' }}
                  />
                </div>

                <div style={{ minWidth: '200px' }}>
                  <select
                    className="form-select"
                    value={individualDeptFilter}
                    onChange={(e) => setIndividualDeptFilter(e.target.value)}
                    style={{ fontSize: '0.825rem' }}
                  >
                    <option value="all">{_ts('all_departments_5d1f7c')}{useDepartmentStore.getState().departments.length})</option>
                    {useDepartmentStore.getState().departments.map(d => (
                      <option key={d.id} value={d.id}>{d.name}</option>
                    ))}
                  </select>
                </div>

                <div style={{ display: 'flex', gap: '8px' }}>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => handleSelectAllInList(filteredIndividualStudents)}
                    style={{ fontSize: '0.75rem' }}
                  >
                    {_ts('select_filtered_57155f')}{filteredIndividualStudents.length})
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => handleDeselectAllInList(filteredIndividualStudents)}
                    style={{ fontSize: '0.75rem' }}
                  >
                    {_ts('deselect_filtered_f517da')}
                  </button>
                </div>
              </div>

              {/* Individual Students Table */}
              <div className="table-container" style={{ maxHeight: '380px', overflowY: 'auto' }}>
                <table className="table" style={{ fontSize: '0.825rem' }}>
                  <thead>
                    <tr>
                      <th style={{ width: '40px', textAlign: 'center' }}>
                        <input
                          type="checkbox"
                          checked={filteredIndividualStudents.length > 0 && filteredIndividualStudents.every(s => selectedStudentIds.has(s.id))}
                          onChange={(e) => {
                            if (e.target.checked) {
                              handleSelectAllInList(filteredIndividualStudents);
                            } else {
                              handleDeselectAllInList(filteredIndividualStudents);
                            }
                          }}
                        />
                      </th>
                      <th>{_ts('student_name_1f517a')}</th>
                      <th>{_ts('roll_number_aeba82')}</th>
                      <th>{_ts('email_ce8ae9')}</th>
                      <th>{_ts('department_1d17cb')}</th>
                      <th style={{ textAlign: 'right' }}>{_ts('action_004bf6')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredIndividualStudents.length === 0 ? (
                      <tr>
                        <td colSpan={6} style={{ textAlign: 'center', padding: '30px', color: 'var(--text-muted)' }}>
                          {_ts('no_students_found_matching_your__b4b8af')}
                        </td>
                      </tr>
                    ) : (
                      filteredIndividualStudents.map((st) => {
                        const isSelected = selectedStudentIds.has(st.id);
                        const deptName = useDepartmentStore.getState().departments.find(d => d.id === st.departmentId)?.name || 'General';
                        return (
                          <tr
                            key={st.id}
                            onClick={() => handleToggleStudent(st.id)}
                            style={{
                              background: isSelected ? 'var(--primary-light)' : undefined,
                              cursor: 'pointer',
                            }}
                          >
                            <td style={{ textAlign: 'center' }} onClick={(e) => e.stopPropagation()}>
                              <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={() => handleToggleStudent(st.id)}
                              />
                            </td>
                            <td>
                              <div style={{ fontWeight: 600 }}>{st.displayName}</div>
                            </td>
                            <td>
                              <code>{st.rollNo || st.id}</code>
                            </td>
                            <td>
                              <span className="text-secondary">{st.email}</span>
                            </td>
                            <td>
                              <span className="badge badge-primary" style={{ fontSize: '0.7rem' }}>{deptName}</span>
                            </td>
                            <td style={{ textAlign: 'right' }}>
                              <button
                                type="button"
                                className={`btn ${isSelected ? 'btn-danger' : 'btn-secondary'} btn-sm`}
                                style={{ padding: '3px 8px', fontSize: '0.75rem' }}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleToggleStudent(st.id);
                                }}
                              >
                                {isSelected ? _ts('remove_1063e3') : _ts('select_672ac3')}
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ======================================================== */}
          {/* MODE 4: ALL INSTITUTION STUDENTS CONTENT */}
          {/* ======================================================== */}
          {recipientMode === 'all' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              {isTrainer ? (
                <div
                  style={{
                    background: 'var(--warning-bg)',
                    border: '1px solid var(--warning-border)',
                    color: 'var(--warning)',
                    padding: '16px',
                    borderRadius: 'var(--radius-md)',
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: '12px',
                    fontSize: '0.85rem',
                  }}
                >
                  <AlertCircle size={20} style={{ flexShrink: 0, marginTop: '2px' }} />
                  <div>
                    <strong>{_ts('institution_wide_broadcast_permi_f136b1')}</strong>
                    <p style={{ margin: '4px 0 10px 0', fontSize: '0.8rem' }}>
                      {_ts('broadcasting_course_invitations__f5bb0b')}
                    </p>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => setRecipientMode('department')}
                    >
                      {_ts('switch_to_department_targeting_5178d7')}
                    </button>
                  </div>
                </div>
              ) : (
                <div
                  style={{
                    background: 'var(--bg-surface)',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: 'var(--radius-md)',
                    padding: '20px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '14px',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
                    <div>
                      <div style={{ fontWeight: 700, fontSize: '1rem' }}>
                        {_ts('institution_wide_student_broadca_313e75')}
                      </div>
                      <div className="text-muted text-xs">
                        {_ts('target_all_3e27ff')} {allStudents.length} {_ts('active_registered_students_acros_55a2c5')}
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: '8px' }}>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => handleSelectAllInList(allStudents)}
                      >
                        <CheckSquare size={14} /> {_ts('select_all_45e96c')} {allStudents.length} {_ts('students_aba064')}
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => handleDeselectAllInList(allStudents)}
                      >
                        {_ts('deselect_all_ddda55')}
                      </button>
                    </div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '10px' }}>
                    {useDepartmentStore.getState().departments.map(d => {
                      const count = allStudents.filter(s => s.departmentId === d.id).length;
                      return (
                        <div
                          key={d.id}
                          style={{
                            background: 'var(--bg-card)',
                            border: '1px solid var(--border-subtle)',
                            padding: '10px 12px',
                            borderRadius: 'var(--radius-sm)',
                          }}
                        >
                          <div style={{ fontWeight: 600, fontSize: '0.8rem' }}>{d.name}</div>
                          <div className="text-muted text-xs">{count} {_ts('active_students_d87045')}</div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ======================================================== */}
          {/* ACCUMULATED RECIPIENTS SUMMARY PANEL */}
          {/* ======================================================== */}
          {selectedStudentIds.size > 0 && (
            <div
              style={{
                background: 'var(--bg-surface)',
                border: '1px solid var(--border-subtle)',
                borderRadius: 'var(--radius-md)',
                padding: '16px',
                display: 'flex',
                flexDirection: 'column',
                gap: '12px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <UserCheck size={16} color="var(--primary)" />
                  <span style={{ fontWeight: 700, fontSize: '0.9rem' }}>
                    {_ts('selected_recipients_breakdown_3b6c4e')}{selectedStudentIds.size})
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleClearAllSelections}
                  className="btn btn-secondary btn-sm"
                  style={{ fontSize: '0.75rem', padding: '3px 8px' }}
                >
                  {_ts('clear_all_e77fef')}
                </button>
              </div>

              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: '6px',
                  maxHeight: '140px',
                  overflowY: 'auto',
                  padding: '4px 0',
                }}
              >
                {selectedStudentsList.map((st) => {
                  const dept = useDepartmentStore.getState().departments.find(d => d.id === st.departmentId)?.name || 'General';
                  return (
                    <span
                      key={st.id}
                      style={{
                        background: 'var(--bg-card)',
                        border: '1px solid var(--border-subtle)',
                        borderRadius: 'var(--radius-sm)',
                        padding: '4px 8px',
                        fontSize: '0.75rem',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                      }}
                    >
                      <strong>{st.displayName}</strong>
                      <span className="text-muted text-xs">({st.rollNo || st.id}{_ts('bull_8b949a')} {dept}</span>
                      <button
                        type="button"
                        onClick={() => handleToggleStudent(st.id)}
                        style={{
                          background: 'none',
                          border: 'none',
                          cursor: 'pointer',
                          padding: 0,
                          color: 'var(--text-muted)',
                        }}
                        title={_ts('remove_student_a2a486')}
                      >
                        <X size={12} />
                      </button>
                    </span>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* SECTION 3: INVITATION MESSAGE & NOTIFICATION PREVIEW */}
        <div
          className="card"
          style={{
            padding: '24px',
            display: 'flex',
            flexDirection: 'column',
            gap: '18px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Send size={18} color="var(--primary)" />
            <h2 style={{ fontSize: '1.15rem', margin: 0 }}>{_ts('course_invitation_message_studen_bc3c79')}</h2>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '20px' }}>
            {/* Custom Note Input */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div>
                <label className="form-label" style={{ fontSize: '0.8rem', marginBottom: '6px' }}>
                  {_ts('inviting_authority_sender_identi_b32321')}
                </label>
                <div
                  style={{
                    background: 'var(--bg-input)',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: 'var(--radius-md)',
                    padding: '10px 14px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '0.875rem' }}>{inviterName}</div>
                    <div className="text-muted text-xs">{inviterRole} {_ts('bull_venilearn_lms_080218')}</div>
                  </div>
                  <span className="badge badge-primary">{user?.activeRole}</span>
                </div>
              </div>

              <div>
                <label className="form-label" style={{ fontSize: '0.8rem', marginBottom: '6px' }}>
                  {_ts('custom_invitation_note_optional_0bbfc3')}
                </label>
                <textarea
                  className="form-textarea"
                  rows={4}
                  placeholder={`e.g. You have been selected for enrollment in ${course.title}. Please review the course syllabus and confirm your registration before the deadline.`}
                  value={customNote}
                  onChange={(e) => setCustomNote(e.target.value)}
                  style={{ fontSize: '0.85rem' }}
                />
                <span className="form-helper" style={{ fontSize: '0.725rem' }}>
                  {_ts('appended_to_the_student_notifica_c95d63')}
                </span>
              </div>
            </div>

            {/* Live Student Notification Preview */}
            <div>
              <label className="form-label" style={{ fontSize: '0.8rem', marginBottom: '6px' }}>
                <Eye size={13} /> {_ts('live_student_notification_previe_ce757c')}
              </label>
              <div
                style={{
                  background: 'var(--bg-surface)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: 'var(--radius-md)',
                  padding: '16px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '12px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <div
                      style={{
                        width: '28px',
                        height: '28px',
                        borderRadius: '6px',
                        background: 'var(--primary-light)',
                        color: 'var(--primary)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <BookOpen size={14} />
                    </div>
                    <div>
                      <div style={{ fontWeight: 700, fontSize: '0.85rem' }}>
                        {_ts('course_invitation_e4d05e')} {course.title}
                      </div>
                      <div className="text-muted text-xs">
                        {_ts('from_1e6d57')} {inviterName} ({inviterRole}{_ts('bull_just_now_14e581')}
                      </div>
                    </div>
                  </div>
                  <span className="badge badge-active" style={{ fontSize: '0.65rem' }}>{_ts('new_03c2e7')}</span>
                </div>

                <div
                  style={{
                    background: 'var(--bg-card)',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: 'var(--radius-sm)',
                    padding: '10px 12px',
                    fontSize: '0.8rem',
                    color: 'var(--text-secondary)',
                    lineHeight: 1.5,
                  }}
                >
                  {inviterName} ({inviterRole}{_ts('invited_you_to_join_a9f130')}{course.title}".{' '}
                  {customNote.trim() ? `"${customNote.trim()}"` : course.shortDescription || 'Click below to review curriculum outcomes and join this course.'}
                </div>

                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span className="text-muted text-xs">{_ts('destination_course_c7394f')}{course.id}</span>
                  <span className="btn btn-primary btn-sm" style={{ fontSize: '0.75rem', padding: '4px 10px', pointerEvents: 'none' }}>
                    {_ts('view_course_join_rarr_5b7c1e')}
                  </span>
                </div>
              </div>

              {/* Prototype Notice */}
              <div
                style={{
                  marginTop: '10px',
                  background: 'rgba(99, 102, 241, 0.08)',
                  border: '1px solid rgba(99, 102, 241, 0.2)',
                  borderRadius: 'var(--radius-sm)',
                  padding: '8px 10px',
                  fontSize: '0.75rem',
                  color: 'var(--text-secondary)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                }}
              >
                <Info size={14} color="var(--primary)" style={{ flexShrink: 0 }} />
                <span>
                  <strong>{_ts('frontend_prototype_notice_dee268')}</strong> {_ts('invitations_are_stored_to_persis_e1f546')}
                </span>
              </div>
            </div>
          </div>

          {/* Action Footer */}
          <div
            style={{
              marginTop: '10px',
              paddingTop: '16px',
              borderTop: '1px solid var(--border-subtle)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '12px',
            }}
          >
            <div>
              <span className="text-muted text-xs">
                {selectedStudentIds.size === 0
                  ? _ts('select_at_least_one_recipient_ab_0b0660')
                  : `Ready to send official invitations to ${selectedStudentIds.size} student(s)`}
              </span>
            </div>

            <div style={{ display: 'flex', gap: '10px' }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => navigate('/courses')}
              >
                {_ts('cancel_ea4788')}
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={selectedStudentIds.size === 0 || !linkActive}
                onClick={() => setIsConfirmModalOpen(true)}
                style={{ display: 'flex', alignItems: 'center', gap: '8px' }}
              >
                <Send size={15} /> {_ts('send_course_invitation_5a7ac0')}{selectedStudentIds.size})
              </button>
            </div>
          </div>
        </div>

        {/* SECTION 4: DELIVERY SUCCESS REPORT BANNER */}
        {dispatchStatus && (
          <div
            className="card"
            style={{
              background: 'rgba(16, 185, 129, 0.08)',
              border: '1px solid var(--success-border)',
              padding: '24px',
              display: 'flex',
              flexDirection: 'column',
              gap: '14px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <CheckCircle2 size={24} color="var(--success)" />
                <div>
                  <h3 style={{ fontSize: '1.15rem', margin: 0, color: 'var(--success)' }}>
                    {_ts('course_invitations_sent_successf_8fdcd9')}
                  </h3>
                  <p className="text-muted text-xs" style={{ margin: '2px 0 0 0' }}>
                    {_ts('invitations_dispatched_to_189904')} {dispatchStatus.count} {_ts('student_s_at_156631')} {dispatchStatus.timestamp}.
                  </p>
                </div>
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setDispatchStatus(null)}
              >
                {_ts('dismiss_report_8555a1')}
              </button>
            </div>

            <div
              style={{
                background: 'var(--bg-card)',
                border: '1px solid var(--border-subtle)',
                borderRadius: 'var(--radius-md)',
                padding: '12px 16px',
                fontSize: '0.85rem',
              }}
            >
              <div style={{ fontWeight: 600, marginBottom: '6px' }}>{_ts('recipient_delivery_summary_d9b3b6')}</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                {dispatchStatus.recipients.map(rId => {
                  const student = allStudents.find(s => s.id === rId);
                  return (
                    <span key={rId} className="badge badge-active" style={{ fontSize: '0.75rem' }}>
                      ✓ {student?.displayName || rId} ({student?.rollNo || rId})
                    </span>
                  );
                })}
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
              <span className="text-muted text-xs">
                {_ts('to_test_the_student_experience_u_fa17aa')} <strong>{_ts('role_switcher_97f8e5')}</strong> {_ts('in_the_top_header_to_switch_to_s_238a12')}
              </span>
              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    setSelectedStudentIds(new Set());
                    setDispatchStatus(null);
                  }}
                >
                  {_ts('send_more_invitations_065dcf')}
                </button>
                <Link to="/courses" className="btn btn-primary btn-sm">
                  {_ts('return_to_course_builder_cccdf3')}
                </Link>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* CONFIRMATION MODAL */}
      {isConfirmModalOpen && (
        <div className="modal-overlay" onClick={() => setIsConfirmModalOpen(false)}>
          <div
            className="modal-card"
            style={{ maxWidth: '580px', width: '92%' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Send size={18} color="var(--primary)" />
                <h3 style={{ fontSize: '1.1rem', margin: 0 }}>{_ts('confirm_course_invitation_dispat_7daca8')}</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsConfirmModalOpen(false)}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)' }}
              >
                <X size={18} />
              </button>
            </div>

            <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <p className="text-secondary text-sm" style={{ margin: 0 }}>
                {_ts('you_are_about_to_dispatch_offici_5f863f')}
              </p>

              <div
                style={{
                  background: 'var(--bg-input)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: 'var(--radius-md)',
                  padding: '12px 16px',
                }}
              >
                <div style={{ fontWeight: 700, fontSize: '0.95rem' }}>{course.title}</div>
                <div className="text-muted text-xs" style={{ marginTop: '2px' }}>
                  {_ts('id_e0f0b0')} <code>{course.id}</code> {_ts('bull_sender_36099d')} <strong>{inviterName}</strong> ({inviterRole})
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontWeight: 600, fontSize: '0.85rem' }}>{_ts('target_recipients_85204b')}</span>
                <span className="badge badge-primary">{selectedStudentIds.size} {_ts('student_s_84e671')}</span>
              </div>

              <div
                style={{
                  background: 'var(--bg-card)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: 'var(--radius-sm)',
                  padding: '10px 12px',
                  maxHeight: '130px',
                  overflowY: 'auto',
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: '6px',
                }}
              >
                {selectedStudentsList.map(st => (
                  <span key={st.id} className="badge badge-draft" style={{ fontSize: '0.725rem' }}>
                    {st.displayName} ({st.rollNo || st.id})
                  </span>
                ))}
              </div>

              {customNote.trim() && (
                <div>
                  <span style={{ fontWeight: 600, fontSize: '0.8rem', display: 'block', marginBottom: '4px' }}>
                    {_ts('included_custom_message_e0fd2b')}
                  </span>
                  <div
                    style={{
                      background: 'var(--bg-surface)',
                      border: '1px solid var(--border-subtle)',
                      padding: '8px 12px',
                      borderRadius: 'var(--radius-sm)',
                      fontSize: '0.8rem',
                      fontStyle: 'italic',
                    }}
                  >
                    "{customNote.trim()}"
                  </div>
                </div>
              )}

              <div className="text-muted text-xs" style={{ lineHeight: 1.4 }}>
                {_ts('recipients_will_immediately_rece_5440fa')}
              </div>
            </div>

            <div className="modal-footer" style={{ justifyContent: 'space-between' }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setIsConfirmModalOpen(false)}
              >
                {_ts('review_edit_10562b')}
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleConfirmSend}
                style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
              >
                <Check size={16} /> {_ts('confirm_dispatch_7a916d')}{selectedStudentIds.size})
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
