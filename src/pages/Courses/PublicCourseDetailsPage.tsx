import React, { useState } from 'react';
import { useParams, Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuthStore } from '../../lib/store';
import { useCourseStore, getDefaultCourseCover } from '../../lib/courseStore';
import { usePeopleStore } from '../../lib/peopleStore';
import { useDepartmentStore } from '../../lib/departmentStore';
import { ShareCourseModal } from '../../components/ShareCourseModal';
import { BackToCoursesButton } from '../../components/BackToCoursesButton';
import {
  BookOpen, HelpCircle, Clock, Users, ShieldCheck, CheckCircle2, Lock,
  Play, ArrowLeft, AlertCircle, Calendar, GraduationCap,
  Award, Check, ExternalLink, Sparkles, Share2, Layers,
  AlertTriangle, FileText, ChevronRight, UserPlus
} from 'lucide-react';
import { useTranslation } from 'react-i18next';

export const PublicCourseDetailsPage: React.FC = () => {
  const { t: _ts } = useTranslation('screens');
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const location = useLocation();

  const { user, isAuthenticated } = useAuthStore();
  const {
    getCourseById,
    isEnrolled,
    hasRequested,
    enrollInCourse,
    requestToJoinCourse,
    fetchCourses
  } = useCourseStore();

  const [enrollmentNotice, setEnrollmentNotice] = useState<string | null>(null);
  const [showSuccessModal, setShowSuccessModal] = useState(false);
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  const [loadingCourse, setLoadingCourse] = useState(true);

  React.useEffect(() => {
    fetchCourses().finally(() => setLoadingCourse(false));
  }, [fetchCourses]);

  // Normalize course id lookup
  const course = id ? getCourseById(id) : undefined;

  if (loadingCourse && !course) {
    return (
      <div style={{ minHeight: '60vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ textAlign: 'center' }}>
          <div className="pulse-indicator" style={{ width: '14px', height: '14px', margin: '0 auto 12px' }} />
          <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>{_ts('loading_course_curriculum_0e0050')}</div>
        </div>
      </div>
    );
  }

  if (!course) {
    return (
      <div style={{
        minHeight: '80vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '32px 20px',
        textAlign: 'center'
      }}>
        <div className="card" style={{ maxWidth: '520px', padding: '40px 32px' }}>
          <div style={{
            width: '64px',
            height: '64px',
            borderRadius: '50%',
            background: 'rgba(239, 68, 68, 0.15)',
            color: 'var(--danger)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            margin: '0 auto 16px auto'
          }}>
            <AlertCircle size={32} />
          </div>
          <h2 style={{ fontSize: '1.4rem', margin: '0 0 8px 0' }}>{_ts('course_not_found_b02676')}</h2>
          <p className="text-secondary text-sm" style={{ margin: '0 0 24px 0' }}>
            {_ts('the_course_identifier_7b2762')} <code>{id}</code> {_ts('does_not_exist_or_has_been_perma_6fbb89')}
          </p>
          <div style={{ display: 'flex', justifyContent: 'center', gap: '12px' }}>
            <Link to="/catalog" className="btn btn-primary">
              <BookOpen size={15} /> {_ts('browse_course_catalog_e59e35')}
            </Link>
            <Link to="/" className="btn btn-secondary">
              {_ts('go_to_home_d78de1')}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const isPublished = course.status === 'published';
  const isStudent = user?.activeRole === 'student' || user?.activeRole === 'learner';
  const isAdmin = user?.activeRole === 'platform_admin' ||
    user?.activeRole === 'org_admin' ||
    user?.activeRole === 'lms_admin' ||
    (user?.activeRole as string) === 'industrial_admin';
  const isFaculty = user?.activeRole === 'trainer' || user?.activeRole === 'instructor';
  const isTrainerOrAdmin = isAdmin || isFaculty;

    const isAuthorizedTrainer = Boolean(
    isAdmin ||
    course.createdBy === user?.id ||
    course.instructors?.includes(user?.id || '') ||
    (user?.id === 'u-004' && ['crs-001', 'crs-002', 'crs-004', 'crs-006'].includes(course.id)) ||
    (user?.id === 'u-003' && ['crs-003'].includes(course.id)) ||
    (user?.id === 'u-005' && ['crs-005'].includes(course.id))
  );

  // Guard against unauthorized access to unpublished or draft courses
  if (!isPublished && !isAdmin && !isAuthorizedTrainer) {
    return (
      <div style={{
        minHeight: '80vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '32px 20px',
        textAlign: 'center'
      }}>
        <div className="card" style={{ maxWidth: '520px', padding: '40px 32px' }}>
          <div style={{
            width: '64px',
            height: '64px',
            borderRadius: '50%',
            background: 'rgba(239, 68, 68, 0.15)',
            color: 'var(--danger)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            margin: '0 auto 16px auto'
          }}>
            <AlertCircle size={32} />
          </div>
          <h2 style={{ fontSize: '1.4rem', margin: '0 0 8px 0' }}>{_ts('course_unavailable_b0d189')}</h2>
          <p className="text-secondary text-sm" style={{ margin: '0 0 24px 0' }}>
            {_ts('this_course_is_currently_in_draf_ab70f3')}
          </p>
          <div style={{ display: 'flex', justifyContent: 'center', gap: '12px' }}>
            <Link to={isFaculty ? '/courses' : '/catalog'} className="btn btn-primary">
              <BookOpen size={15} /> {isFaculty ? _ts('back_to_my_courses_a04be6') : _ts('browse_course_catalog_e59e35')}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const alreadyEnrolled = isEnrolled(course.id);
  const pendingApproval = hasRequested(course.id);

  // Check enrollment deadlines & capacity
  const isLinkDeactivated = course.shareableLinkEnabled === false;
  const isDeadlinePassed = course.enrollmentDeadline
    ? new Date() > new Date(course.enrollmentDeadline)
    : false;
  const currentLearners = course.enrolledLearners ?? course.learnerCount ?? 0;
  const maxCapacity =
    course.enrollmentCapacity && course.enrollmentCapacity > 0
      ? course.enrollmentCapacity
      : Infinity;
  const isCapacityFull = currentLearners >= maxCapacity;

  const canJoin = isPublished && !isLinkDeactivated && !isDeadlinePassed && !isCapacityFull && !alreadyEnrolled;

  // Lead Trainer lookup
  const trainerId = course.instructors?.[0] || 'u-004';
  const leadTrainer = usePeopleStore.getState().users.find(u => u.id === trainerId);
  const trainerDept = useDepartmentStore.getState().departments.find(d => d.id === leadTrainer?.departmentId);

  const totalLessons = course.modules?.reduce((acc, m) => acc + (m.lessons?.length || 0), 0) || 0;

  // Handle Enrollment Action
  const handleEnrollClick = async () => {
    if (!isAuthenticated) {
      // Preserve intended course destination through redirect query
      navigate(`/login?redirect=${encodeURIComponent(location.pathname)}`);
      return;
    }

    if (course.enrollmentApprovalRequired) {
      const res = requestToJoinCourse(course.id, user?.id);
      setEnrollmentNotice(res.message);
      return;
    }

    const res = await enrollInCourse(course.id, user?.id);
    if (res.success) {
      setShowSuccessModal(true);
    } else {
      setEnrollmentNotice(res.message);
    }
  };

  return (
    <div style={{ maxWidth: '1180px', margin: '0 auto', paddingBottom: '40px' }}>
      {/* Top Breadcrumb Navigation */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '20px', flexWrap: 'wrap', gap: '12px' }}>
        <BackToCoursesButton />

        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
          {isTrainerOrAdmin && (
            <Link
              to={`/courses/${course.id}/share`}
              className="btn btn-secondary btn-sm"
              style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
            >
              <Share2 size={14} /> {_ts('share_course_recipients_5c6eeb')}
            </Link>
          )}

          {isAuthenticated ? (
            <span className="badge badge-draft" style={{ fontSize: '0.75rem' }}>
              {_ts('logged_in_6b05c4')} <strong>{user?.displayName}</strong> ({user?.activeRole})
            </span>
          ) : (
            <Link
              to={`/login?redirect=${encodeURIComponent(location.pathname)}`}
              className="btn btn-primary btn-sm"
            >
              {_ts('sign_in_to_your_account_9c6947')}
            </Link>
          )}
        </div>
      </div>

      {/* Unpublished Course Preview Notice */}
      {!isPublished && (
        <div
          style={{
            background: 'var(--warning-bg)',
            border: '1px solid var(--warning-border)',
            color: 'var(--warning)',
            padding: '14px 18px',
            borderRadius: 'var(--radius-md)',
            marginBottom: '20px',
            display: 'flex',
            alignItems: 'center',
            gap: '12px',
          }}
        >
          <AlertTriangle size={20} style={{ flexShrink: 0 }} />
          <div>
            <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>
              {_ts('course_status_9daeee')} {course.status.toUpperCase()} {_ts('bull_not_open_for_public_enrollm_c5cd8d')}
            </div>
            <p style={{ margin: '2px 0 0 0', fontSize: '0.8rem' }}>
              {isTrainerOrAdmin
                ? _ts('you_are_viewing_an_administrativ_8eceaf')
                : _ts('this_course_is_currently_in_auth_835858')}
            </p>
          </div>
        </div>
      )}

      {/* Main Grid: Left Details (65%), Right Sticky Enrollment Card (35%) */}
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.8fr) minmax(320px, 1.2fr)', gap: '28px', alignItems: 'start' }}>
        {/* Left Column: Full Course Curriculum Details */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
          {/* Header Card */}
          <div
            className="card"
            style={{
              padding: '28px',
              background: 'linear-gradient(135deg, var(--bg-card) 0%, rgba(99, 102, 241, 0.09) 100%)',
              border: '1px solid var(--border-light)'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px', flexWrap: 'wrap' }}>
              <span className="badge badge-primary">{course.category}</span>
              <span className="badge badge-draft">{course.level || 'Intermediate'} {_ts('level_a0db49')}</span>
              <span className="badge badge-secondary">{course.language || 'English'}</span>
              <span className="text-muted text-xs font-semibold">{_ts('track_id_ff2bed')} {course.id}</span>
            </div>

            <h1 style={{ fontSize: '2rem', margin: '0 0 12px 0', lineHeight: 1.25 }}>
              {course.title}
            </h1>

            <p style={{ fontSize: '1rem', color: 'var(--text-secondary)', lineHeight: 1.6, margin: '0 0 20px 0' }}>
              {course.shortDescription || course.description}
            </p>

            <div style={{
              display: 'flex',
              alignItems: 'center',
              gap: '24px',
              paddingTop: '16px',
              borderTop: '1px solid var(--border-subtle)',
              flexWrap: 'wrap',
              fontSize: '0.875rem'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Clock size={16} color="var(--primary)" />
                <span><strong>{course.durationHours || 40} {_ts('hours_6a7e73')}</strong> {_ts('curriculum_3b3590')}</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Layers size={16} color="var(--accent-purple)" />
                <span><strong>{course.modules?.length || 0} {_ts('modules_bf17ac')}</strong> {_ts('bull_8d0ebc')} {totalLessons} {_ts('lessons_454723')}</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Award size={16} color="var(--success)" />
                <span>{_ts('verified_certificate_of_completi_5fcadd')}</span>
              </div>
            </div>
          </div>

          {/* Lead Trainer / Faculty Card */}
          <div className="card" style={{ padding: '24px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '16px' }}>
              <ShieldCheck size={20} color="var(--primary)" />
              <h2 style={{ fontSize: '1.2rem', margin: 0 }}>{_ts('lead_course_instructor_a183ce')}</h2>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
              <div style={{
                width: '54px',
                height: '54px',
                borderRadius: '50%',
                background: 'linear-gradient(135deg, var(--primary) 0%, var(--accent-purple) 100%)',
                color: '#ffffff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '1.2rem',
                fontWeight: 700,
                boxShadow: '0 4px 12px var(--primary-light)',
                flexShrink: 0
              }}>
                {leadTrainer?.firstName?.[0] || 'D'}{leadTrainer?.lastName?.[0] || 'W'}
              </div>

              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <h3 style={{ fontSize: '1.1rem', margin: 0 }}>{leadTrainer?.displayName || 'Dr. James Wilson'}</h3>
                  <span className="badge badge-primary" style={{ fontSize: '0.7rem' }}>{_ts('faculty_lead_8489e7')}</span>
                </div>
                <div className="text-secondary text-sm" style={{ marginTop: '2px' }}>
                  {trainerDept?.name || 'Academic Faculty'} {_ts('bull_8d0ebc')} {leadTrainer?.specialization || 'Curriculum Architect'}
                </div>
                <p className="text-muted text-xs" style={{ margin: '6px 0 0 0' }}>
                  {_ts('institutional_course_supervisor__a9e260')}
                </p>
              </div>
            </div>
          </div>

          {/* What You Will Learn (Learning Outcomes) */}
          <div className="card" style={{ padding: '24px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '16px' }}>
              <Sparkles size={20} color="var(--primary)" />
              <h2 style={{ fontSize: '1.2rem', margin: 0 }}>{_ts('learning_outcomes_key_competenci_d68baa')}</h2>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '12px' }}>
              {(course.learningOutcomes && course.learningOutcomes.length > 0
                ? course.learningOutcomes
                : [
                    'Master foundational and advanced principles in ' + course.category,
                    'Apply hands-on skills through real-world labs and evaluated exercises',
                    'Structure enterprise-grade solutions following industry standards',
                    'Demonstrate competency required for academic credit and certificate issuance'
                  ]
              ).map((outcome, idx) => (
                <div
                  key={idx}
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: '10px',
                    padding: '12px 14px',
                    borderRadius: 'var(--radius-md)',
                    background: 'var(--bg-input)',
                    border: '1px solid var(--border-subtle)',
                    fontSize: '0.875rem'
                  }}
                >
                  <Check size={16} color="var(--success)" style={{ flexShrink: 0, marginTop: '2px' }} />
                  <span>{outcome}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Course Curriculum & Syllabus Structure Preview */}
          <div className="card" style={{ padding: '24px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px', flexWrap: 'wrap', gap: '8px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <BookOpen size={20} color="var(--primary)" />
                <h2 style={{ fontSize: '1.2rem', margin: 0 }}>{_ts('curriculum_syllabus_outline_3b5e17')}</h2>
              </div>
              <span className="text-muted text-xs">
                {course.modules?.length || 0} {_ts('modules_bull_14ca4b')} {totalLessons} {_ts('lessons_454723')}
              </span>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {course.modules?.map((mod, mIdx) => (
                <div
                  key={mod.id || mIdx}
                  style={{
                    borderRadius: 'var(--radius-md)',
                    border: '1px solid var(--border-subtle)',
                    background: 'var(--bg-input)',
                    overflow: 'hidden'
                  }}
                >
                  <div style={{
                    padding: '12px 16px',
                    background: 'var(--bg-surface)',
                    borderBottom: '1px solid var(--border-subtle)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between'
                  }}>
                    <span style={{ fontWeight: 700, fontSize: '0.9rem' }}>
                      {_ts('module_e55f75')} {mIdx + 1}: {mod.title}
                    </span>
                    <span className="text-muted text-xs">
                      {mod.lessons?.length || 0} {_ts('lessons_454723')}
                    </span>
                  </div>

                  <div style={{ padding: '8px 16px' }}>
                    {mod.lessons?.map((les, lIdx) => (
                      <div
                        key={les.id || lIdx}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          padding: '8px 0',
                          borderBottom: lIdx === mod.lessons.length - 1 ? 'none' : '1px dashed var(--border-subtle)',
                          fontSize: '0.825rem'
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <Play size={13} color="var(--text-muted)" />
                          <span>{les.title}</span>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <span className="text-muted text-xs">{les.duration || 15}m</span>
                          <span
                            className="badge badge-draft"
                            style={{ fontSize: '0.675rem', display: 'flex', alignItems: 'center', gap: '3px' }}
                            title={_ts('enroll_to_unlock_full_lesson_vid_5b809b')}
                          >
                            <Lock size={10} /> {_ts('enrolled_only_b97bd4')}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>

                    {/* Trainer / Admin Management: Course Assessments Overview */}
          {(isAuthorizedTrainer || isAdmin) && (
            <div className="card" style={{ padding: '24px' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px', flexWrap: 'wrap', gap: '8px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <HelpCircle size={20} color="var(--warning, #f59e0b)" />
                  <h2 style={{ fontSize: '1.2rem', margin: 0 }}>{_ts('course_assessments_evaluations_fc4d8c')}</h2>
                </div>
                <span className="badge badge-warning" style={{ fontSize: '0.75rem' }}>
                  {_ts('faculty_grading_scope_7b3dee')}
                </span>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '14px', marginBottom: '16px' }}>
                <div style={{ background: 'var(--bg-input)', padding: '14px', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-subtle)' }}>
                  <div style={{ fontWeight: 700, fontSize: '0.88rem', marginBottom: '4px' }}>{_ts('lesson_quizzes_practice_1843ed')}</div>
                  <div className="text-secondary text-xs">
                    {course.modules?.reduce((sum, m) => sum + (m.lessons?.filter(l => l.type === 'quiz').length || 0), 0) || 2} {_ts('interactive_formative_checkpoint_6b00b0')}
                  </div>
                </div>

                <div style={{ background: 'var(--bg-input)', padding: '14px', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-subtle)' }}>
                  <div style={{ fontWeight: 700, fontSize: '0.88rem', marginBottom: '4px' }}>{_ts('module_evaluations_31a81d')}</div>
                  <div className="text-secondary text-xs">
                    {course.modules?.filter(m => m.assessment).length || 1} {_ts('summative_module_examinations_ac_3cc582')}
                  </div>
                </div>

                <div style={{ background: 'var(--bg-input)', padding: '14px', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-subtle)' }}>
                  <div style={{ fontWeight: 700, fontSize: '0.88rem', marginBottom: '4px' }}>{_ts('final_course_capstone_6876ab')}</div>
                  <div className="text-secondary text-xs">
                    {course.finalAssessment ? _ts('configured_required_for_completi_76bd68') : _ts('standard_comprehensive_assessmen_c4a520')}
                  </div>
                </div>
              </div>

              <p className="text-muted text-xs" style={{ margin: 0 }}>
                {_ts('assessments_are_evaluated_automa_a63e39')}
              </p>
            </div>
          )}

          {/* Trainer / Admin Management: Assigned Students & Enrollment Roster */}
          {(isAuthorizedTrainer || isAdmin) && (
            <div className="card" style={{ padding: '24px' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px', flexWrap: 'wrap', gap: '8px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <Users size={20} color="var(--primary)" />
                  <h2 style={{ fontSize: '1.2rem', margin: 0 }}>{_ts('assigned_students_enrollment_pro_020e4e')}</h2>
                </div>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <Link
                    to={`/courses/${course.id}/assign-students`}
                    className="btn btn-secondary btn-sm"
                    style={{ fontSize: '0.78rem', display: 'flex', alignItems: 'center', gap: '5px' }}
                  >
                    <UserPlus size={13} /> {_ts('assign_students_28f35e')}
                  </Link>
                  <Link
                    to={`/enrollments?courseId=${course.id}`}
                    className="btn btn-primary btn-sm"
                    style={{ fontSize: '0.78rem', display: 'flex', alignItems: 'center', gap: '5px' }}
                  >
                    <Users size={13} /> {_ts('view_full_roster_e1c62c')}
                  </Link>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '16px', marginBottom: '16px', padding: '12px 16px', background: 'var(--bg-input)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-subtle)' }}>
                <div>
                  <div style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--primary)' }}>
                    {currentLearners}
                  </div>
                  <div className="text-muted text-xs">{_ts('total_active_learners_f40f35')}</div>
                </div>
                <div style={{ height: '32px', width: '1px', background: 'var(--border-subtle)' }} />
                <div>
                  <div style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--success)' }}>
                    {course.completionRate || 42}%
                  </div>
                  <div className="text-muted text-xs">{_ts('average_progress_4c33a8')}</div>
                </div>
                <div style={{ height: '32px', width: '1px', background: 'var(--border-subtle)' }} />
                <div>
                  <div style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--text-main)' }}>
                    {maxCapacity}
                  </div>
                  <div className="text-muted text-xs">{_ts('course_capacity_0e1bae')}</div>
                </div>
              </div>

              <div className="table-container" style={{ maxHeight: '240px', overflowY: 'auto' }}>
                <table className="table" style={{ fontSize: '0.82rem' }}>
                  <thead>
                    <tr>
                      <th>{_ts('learner_642eff')}</th>
                      <th>{_ts('class_cohort_cb0a83')}</th>
                      <th>{_ts('curriculum_progress_a768f1')}</th>
                      <th>{_ts('status_ec53a8')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[
                      { name: 'Alex Rivera', email: 'alex@lms.demo', cohort: 'Spring 2026 Engineering', progress: 68, status: 'Active' },
                      { name: 'Daniel Wu', email: 'daniel.wu@acmelearning.com', cohort: 'Spring 2026 Engineering', progress: 92, status: 'Active' },
                      { name: 'Sophia Patel', email: 'sophia.p@acmelearning.com', cohort: 'Spring 2026 Engineering', progress: 85, status: 'Active' },
                      { name: 'Kwame Mensah', email: 'kwame.m@acmelearning.com', cohort: 'Spring 2026 Engineering', progress: 54, status: 'Active' },
                    ].map((st, sIdx) => (
                      <tr key={sIdx}>
                        <td>
                          <div style={{ fontWeight: 600 }}>{st.name}</div>
                          <div className="text-muted text-xs">{st.email}</div>
                        </td>
                        <td>
                          <span className="badge badge-secondary">{st.cohort}</span>
                        </td>
                        <td style={{ minWidth: '140px' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.74rem', marginBottom: '3px' }}>
                            <span>{st.progress}%</span>
                          </div>
                          <div className="progress-bar-bg" style={{ height: '5px' }}>
                            <div className="progress-bar-fill" style={{ width: `${st.progress}%` }} />
                          </div>
                        </td>
                        <td>
                          <span className="badge badge-active">{st.status}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Prerequisites Card */}
          <div className="card" style={{ padding: '24px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '12px' }}>
              <GraduationCap size={20} color="var(--accent-purple)" />
              <h2 style={{ fontSize: '1.2rem', margin: 0 }}>{_ts('prerequisites_enrollment_require_ff9a16')}</h2>
            </div>
            <ul style={{ margin: 0, paddingLeft: '20px', color: 'var(--text-secondary)', fontSize: '0.875rem', lineHeight: 1.7 }}>
              {(course.prerequisites && course.prerequisites.length > 0
                ? course.prerequisites
                : ['Basic computer literacy and active institutional account', 'Completed high school algebra or equivalent fundamentals']
              ).map((prereq, pIdx) => (
                <li key={pIdx}>{prereq}</li>
              ))}
            </ul>
          </div>
        </div>

        {/* Right Column: Sticky Action & Enrollment Summary Card */}
        <div style={{ position: 'sticky', top: '80px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div
            className="card"
            style={{
              padding: '24px',
              background: 'var(--bg-surface)',
              border: '1px solid var(--border-light)',
              boxShadow: 'var(--shadow-lg)'
            }}
          >
            {/* Thumbnail Header in Sidebar */}
            <div
              style={{
                height: '160px',
                borderRadius: 'var(--radius-md)',
                background: 'linear-gradient(135deg, #1E1B4B 0%, #312E81 100%)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                marginBottom: '20px',
                position: 'relative',
                overflow: 'hidden'
              }}
            >
              <img
                src={course.thumbnail || getDefaultCourseCover(course.category, course.title)}
                alt={course.title}
                style={{
                  position: 'absolute',
                  inset: 0,
                  width: '100%',
                  height: '100%',
                  objectFit: 'contain',
                  objectPosition: 'center',
                  zIndex: 1,
                }}
                onError={(e) => {
                  const fallback = getDefaultCourseCover(course.category, course.title);
                  if (e.currentTarget.src !== fallback) {
                    e.currentTarget.src = fallback;
                  }
                }}
              />
              <div style={{
                position: 'absolute',
                bottom: '10px',
                right: '10px',
                background: 'rgba(0,0,0,0.6)',
                padding: '3px 8px',
                borderRadius: '4px',
                fontSize: '0.725rem',
                color: '#fff',
                fontWeight: 600
              }}>
                {course.durationHours || 40} {_ts('hours_6a7e73')}
              </div>
            </div>

            {/* Access Status & Availability */}
            <div style={{ marginBottom: '18px' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                <span className="text-muted text-xs font-semibold">{_ts('enrollment_status_4b5dcd')}</span>
                {alreadyEnrolled ? (
                  <span className="badge badge-active">{_ts('already_enrolled_135f52')}</span>
                ) : !isPublished ? (
                  <span className="badge badge-warning">{_ts('unpublished_0774e1')}</span>
                ) : isLinkDeactivated ? (
                  <span className="badge badge-danger">{_ts('link_deactivated_e05b0a')}</span>
                ) : isDeadlinePassed ? (
                  <span className="badge badge-danger">{_ts('deadline_expired_3c5894')}</span>
                ) : isCapacityFull ? (
                  <span className="badge badge-warning">{_ts('capacity_full_433340')}</span>
                ) : (
                  <span className="badge badge-active">{_ts('open_for_enrollment_88b1d7')}</span>
                )}
              </div>

              <div style={{ fontSize: '1.4rem', fontWeight: 800, color: 'var(--text-main)' }}>
                {_ts('institutional_access_d70947')}
              </div>
              <p className="text-muted text-xs" style={{ margin: '2px 0 0 0' }}>
                {_ts('covered_under_your_venilearn_aca_0efca3')}
              </p>
            </div>

            {/* Notice / Feedback Banner */}
            {enrollmentNotice && (
              <div
                style={{
                  background: 'var(--info-bg)',
                  border: '1px solid var(--info-border)',
                  color: 'var(--text-main)',
                  padding: '10px 12px',
                  borderRadius: 'var(--radius-sm)',
                  fontSize: '0.825rem',
                  marginBottom: '16px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px'
                }}
              >
                <AlertCircle size={15} color="var(--info)" />
                <span>{enrollmentNotice}</span>
              </div>
            )}

            {/* Key Enrollment Parameters */}
            <div style={{
              background: 'var(--bg-input)',
              borderRadius: 'var(--radius-md)',
              padding: '14px',
              display: 'flex',
              flexDirection: 'column',
              gap: '10px',
              marginBottom: '20px',
              fontSize: '0.825rem'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span className="text-muted">{_ts('enrolled_students_331df0')}</span>
                <strong>{currentLearners} / {maxCapacity}</strong>
              </div>

              {course.enrollmentDeadline && (
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span className="text-muted">{_ts('registration_deadline_139a30')}</span>
                  <strong style={{ color: isDeadlinePassed ? 'var(--danger)' : 'var(--text-main)' }}>
                    {new Date(course.enrollmentDeadline).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })}
                  </strong>
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span className="text-muted">{_ts('enrollment_type_6c70f5')}</span>
                <strong>{course.enrollmentApprovalRequired ? _ts('approval_required_f7cfb5') : _ts('instant_automatic_d04104')}</strong>
              </div>
            </div>

            {/* Main Action Buttons */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {alreadyEnrolled ? (
                <>
                  <Link
                    to={`/course-player/${course.id}`}
                    className="btn btn-primary"
                    style={{
                      justifyContent: 'center',
                      padding: '12px',
                      fontSize: '0.95rem',
                      fontWeight: 700,
                      gap: '8px'
                    }}
                  >
                    <Play size={16} /> {_ts('continue_learning_rarr_5b094f')}
                  </Link>
                  <Link
                    to="/my-learning"
                    className="btn btn-secondary"
                    style={{ justifyContent: 'center', fontSize: '0.85rem' }}
                  >
                    {_ts('view_in_my_enrolled_courses_86827a')}
                  </Link>
                </>
              ) : isStudent || !isAuthenticated ? (
                canJoin ? (
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={handleEnrollClick}
                    style={{
                      justifyContent: 'center',
                      padding: '14px',
                      fontSize: '1rem',
                      fontWeight: 700,
                      gap: '8px',
                      background: 'linear-gradient(135deg, var(--primary) 0%, var(--accent-purple) 100%)',
                      boxShadow: '0 4px 16px var(--primary-light)'
                    }}
                  >
                    {!isAuthenticated ? (
                      <>
                        <Lock size={16} /> {_ts('sign_in_to_join_course_f85c8f')}
                      </>
                    ) : course.enrollmentApprovalRequired ? (
                      pendingApproval ? (
                        <>
                          <Clock size={16} /> {_ts('request_pending_approval_5606c1')}
                        </>
                      ) : (
                        <>
                          <Sparkles size={16} /> {_ts('request_to_join_course_828750')}
                        </>
                      )
                    ) : (
                      <>
                        <CheckCircle2 size={16} /> {_ts('join_course_now_9e9233')}
                      </>
                    )}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled
                    className="btn btn-secondary"
                    style={{ justifyContent: 'center', padding: '12px', opacity: 0.7 }}
                  >
                    {isLinkDeactivated
                      ? _ts('enrollment_deactivated_70994f')
                      : isDeadlinePassed
                      ? 'Registration Deadline Expired'
                      : isCapacityFull
                      ? 'Section Limit Reached'
                      : 'Enrollment Unavailable'}
                  </button>
                )
              ) : isAdmin ? (
                /* Institution Admin Options */
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <Link
                    to={`/course-builder?id=${course.id}`}
                    className="btn btn-primary"
                    style={{ justifyContent: 'center', gap: '6px', fontWeight: 600 }}
                  >
                    <FileText size={15} /> {_ts('edit_in_course_builder_b1bf3d')}
                  </Link>
                  <Link
                    to={`/course-player/${course.id}`}
                    className="btn btn-secondary"
                    style={{ justifyContent: 'center', gap: '6px' }}
                  >
                    <Play size={15} /> {_ts('preview_course_as_student_831e37')}
                  </Link>
                  <Link
                    to={`/courses/${course.id}/assign-students`}
                    className="btn btn-secondary"
                    style={{ justifyContent: 'center', gap: '6px' }}
                  >
                    <UserPlus size={15} /> {_ts('assign_students_28f35e')}
                  </Link>
                </div>
              ) : (
                /* Trainer Options */
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {isAuthorizedTrainer ? (
                    <>
                      <Link
                        to={`/course-builder?id=${course.id}`}
                        className="btn btn-primary"
                        style={{ justifyContent: 'center', gap: '6px', fontWeight: 600 }}
                      >
                        <FileText size={15} /> {_ts('edit_course_lessons_033235')}
                      </Link>
                      <Link
                        to={`/courses/${course.id}/assign-students`}
                        className="btn btn-secondary"
                        style={{ justifyContent: 'center', gap: '6px' }}
                      >
                        <UserPlus size={15} /> {_ts('assign_students_28f35e')}
                      </Link>
                      <Link
                        to={`/enrollments?courseId=${course.id}`}
                        className="btn btn-secondary"
                        style={{ justifyContent: 'center', gap: '6px' }}
                      >
                        <Users size={15} /> {_ts('view_enrollments_f7cbb6')}
                      </Link>
                      <Link
                        to={`/course-player/${course.id}`}
                        className="btn btn-secondary"
                        style={{ justifyContent: 'center', gap: '6px' }}
                      >
                        <Play size={15} /> {_ts('preview_course_as_student_831e37')}
                      </Link>
                    </>
                  ) : (
                    <>
                      <div
                        style={{
                          padding: '8px 12px',
                          background: 'var(--bg-input)',
                          borderRadius: 'var(--radius-sm)',
                          fontSize: '0.78rem',
                          color: 'var(--text-muted)',
                          textAlign: 'center',
                          border: '1px solid var(--border-subtle)',
                          marginBottom: '4px'
                        }}
                      >
                        {_ts('course_created_by_4f0833')} {leadTrainer?.displayName || 'another faculty member'} {_ts('read_only_6dd645')}
                      </div>
                      <Link
                        to={`/course-player/${course.id}`}
                        className="btn btn-secondary"
                        style={{ justifyContent: 'center', gap: '6px' }}
                      >
                        <Play size={15} /> {_ts('preview_course_as_student_831e37')}
                      </Link>
                      <Link
                        to="/courses"
                        className="btn btn-secondary"
                        style={{ justifyContent: 'center', gap: '6px' }}
                      >
                        <BookOpen size={15} /> {_ts('back_to_course_catalog_a1788b')}
                      </Link>
                    </>
                  )}
                </div>
              )}
            </div>

            <p className="text-muted text-xs" style={{ textAlign: 'center', marginTop: '16px', margin: '16px 0 0 0' }}>
              {_ts('protected_enrollment_bull_offici_bb3ffd')}
            </p>
          </div>
        </div>
      </div>

      {/* SUCCESS CONFIRMATION MODAL */}
      {showSuccessModal && (
        <div className="modal-overlay" onClick={() => setShowSuccessModal(false)}>
          <div
            className="modal-card"
            style={{ maxWidth: '480px', padding: '32px', textAlign: 'center' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{
              width: '60px',
              height: '60px',
              borderRadius: '50%',
              background: 'var(--success-bg)',
              color: 'var(--success)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 16px auto'
            }}>
              <CheckCircle2 size={32} />
            </div>

            <h3 style={{ fontSize: '1.35rem', margin: '0 0 8px 0' }}>
              {_ts('enrollment_successful_ba974d')}
            </h3>
            <p className="text-secondary text-sm" style={{ margin: '0 0 24px 0' }}>
              {_ts('you_are_now_officially_enrolled__debbf2')} <strong>"{course.title}"</strong>{_ts('all_modules_and_lesson_materials_06b545')}
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <Link
                to={`/course-player/${course.id}`}
                className="btn btn-primary"
                style={{ justifyContent: 'center', padding: '12px', fontWeight: 700 }}
              >
                {_ts('start_learning_now_rarr_fefcd3')}
              </Link>
              <Link
                to="/my-learning"
                className="btn btn-secondary"
                style={{ justifyContent: 'center' }}
              >
                {_ts('go_to_my_enrolled_courses_cf4efd')}
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* SHARE SETTINGS MODAL */}
      {isShareModalOpen && (
        <ShareCourseModal
          course={course}
          isOpen={isShareModalOpen}
          onClose={() => setIsShareModalOpen(false)}
        />
      )}
    </div>
  );
};
