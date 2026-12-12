import React, { useState, useEffect, useMemo } from 'react';
import { useAuthStore } from '../../lib/store';
import { useCourseStore, getDefaultCourseCover, resolveCourseCoverUrl } from '../../lib/courseStore';
import { useCohortStore } from '../../lib/cohortStore';
import { usePeopleStore } from '../../lib/peopleStore';
import { useDepartmentStore } from '../../lib/departmentStore';
import { useDomainStore } from '../../lib/domainStore';

import { Course, EntityStatus } from '../../types';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import {
  BookOpen, Plus, Search, Filter, Eye, Edit2, Archive,
  Clock, Users, CheckCircle2, AlertCircle, Play, Layers,
  GraduationCap, Check, X, UserPlus, Award, Send, Share2,
  Link2, Compass, ShieldCheck, Sparkles, Building,
  MoreVertical, ChevronDown, Trash2, ArrowRight, RotateCcw,
  AlertTriangle, CheckCircle, Info, Loader2
} from 'lucide-react';
import { ShareCourseModal } from '../../components/ShareCourseModal';
import { ConfirmationModal } from './components/ConfirmationModal';

export interface RosterMember {
  id: string;
  name: string;
  email: string;
  cohort: string;
  progress: number;
  attendance: string;
  enrolledAt: string;
}

const CoursesManagementPage: React.FC = () => {
  const { departments, fetchDepartments } = useDepartmentStore();

  useEffect(() => {
    fetchDepartments();
  }, [fetchDepartments]);
  const { user } = useAuthStore();
  const location = useLocation();
  const navigate = useNavigate();

  const isAuth = !!user;
  const isPlatformAdmin = user?.activeRole === 'platform_admin';
  const isOrgAdmin =
    user?.activeRole === 'org_admin' ||
    user?.activeRole === 'lms_admin' ||
    (user?.activeRole as string) === 'industrial_admin';
  const isFaculty = user?.activeRole === 'trainer' || user?.activeRole === 'instructor';
  const isLearner = user?.activeRole === 'student' || user?.activeRole === 'learner';
  const isAdmin = isPlatformAdmin || isOrgAdmin || (isAuth && !isFaculty && !isLearner);
  const isCatalog = location.pathname === '/catalog';
  const isMyLearning = location.pathname === '/my-courses' || location.pathname === '/my-learning' || location.pathname === '/my_learning';

  const {
    courses,
    fetchCourses,
    isCoursesLoading,
    enrolledCourseIds,
    enrollments,
    updateCourseStatus,
    assignLeadFaculty,
    deleteCourse,
    enrollCourse
  } = useCourseStore();

  const { cohorts, fetchCohorts } = useCohortStore();
  const { getFaculty, getStudents } = usePeopleStore();
  const allFaculty = getFaculty();
  const allStudents = useMemo(() => getStudents(), [getStudents]);

  useEffect(() => {
    fetchCohorts();
    fetchCourses();
  }, [fetchCohorts, fetchCourses]);

  // Derive courses associated with the user's assigned cohorts (for both students and trainers)
  const cohortLinkedCourseIds = useMemo(() => {
    if (!user) return new Set<string>();
    const ids = new Set<string>();
    const uid = user.id;
    const uemail = user.email?.toLowerCase();
    const uroll = user.rollNo?.toLowerCase();

    cohorts.forEach((c) => {
      const isStudentInCohort = (c.studentIds && (
        c.studentIds.includes(uid) ||
        (uemail && c.studentIds.some(sid => sid.toLowerCase() === uemail)) ||
        (uroll && c.studentIds.includes(uroll)) ||
        ((uid === 'u-001' || uemail === 'student@lms.demo') && (c.studentIds.includes('u-001') || c.id === 'coh-001'))
      ));

      const isTrainerInCohort = (
        (c.instructors && (c.instructors.includes(uid) || (uemail && c.instructors.some(inst => inst.toLowerCase() === uemail)))) ||
        (c.instructorIds && (c.instructorIds.includes(uid) || (uemail && c.instructorIds.some(inst => inst.toLowerCase() === uemail)))) ||
        ((uid === 'u-004' || uemail === 'trainer@lms.demo') && (c.id === 'coh-001' || c.id === 'coh-002'))
      );

      if ((isStudentInCohort || isTrainerInCohort) && c.courseId) {
        ids.add(c.courseId);
      }
    });

    return ids;
  }, [cohorts, user]);

  const effectiveEnrolledIds = useMemo(() => {
    return new Set([...enrolledCourseIds, ...cohortLinkedCourseIds]);
  }, [enrolledCourseIds, cohortLinkedCourseIds]);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [courseScope, setCourseScope] = useState<'all' | 'mine'>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const { domains, fetchDomains, getAllCategoryNames } = useDomainStore();

  useEffect(() => {
    fetchDomains();
  }, [fetchDomains]);
  const [learnerTab, setLearnerTab] = useState<'all' | 'in_progress' | 'completed'>('all');

  // Active organization isolation state
  const [activeOrgId, setActiveOrgId] = useState<string>(() => {
    return (isPlatformAdmin && typeof window !== 'undefined' ? sessionStorage.getItem('venilearn_active_org_id') : null) || user?.organizationId || (typeof window !== 'undefined' ? localStorage.getItem('venilearn_active_tenant_id') : null) || 'org-001';
  });

  useEffect(() => {
    if (user?.organizationId && !isPlatformAdmin) {
      setActiveOrgId(user.organizationId);
    }
  }, [user?.organizationId, isPlatformAdmin]);

  useEffect(() => {
    const handleOrgSwitch = (e: Event) => {
      const customEvent = e as CustomEvent<{ orgId: string }>;
      if (customEvent.detail?.orgId) {
        setActiveOrgId(customEvent.detail.orgId);
      } else {
        const next = (isPlatformAdmin && typeof window !== 'undefined' ? sessionStorage.getItem('venilearn_active_org_id') : null) || user?.organizationId || (typeof window !== 'undefined' ? localStorage.getItem('venilearn_active_tenant_id') : null) || 'org-001';
        fetchCourses(true);
        setActiveOrgId(next);
      }
    };
    window.addEventListener('venilearn_org_switched', handleOrgSwitch);
    return () => window.removeEventListener('venilearn_org_switched', handleOrgSwitch);
  }, [isPlatformAdmin, user?.organizationId]);

  // Manage Dropdown Menu State
  const [activeManageMenuCourseId, setActiveManageMenuCourseId] = useState<string | null>(null);

  // Status Change Modal State
  const [statusModalCourse, setStatusModalCourse] = useState<Course | null>(null);
  const [targetStatus, setTargetStatus] = useState<EntityStatus>('draft');

  // Delete Course Confirmation Modal State
  const [deleteModalCourse, setDeleteModalCourse] = useState<Course | null>(null);

  // Close manage dropdown when clicking outside
  useEffect(() => {
    const handleGlobalClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (!target.closest('.course-manage-menu-container')) {
        setActiveManageMenuCourseId(null);
      }
    };

    document.addEventListener('mousedown', handleGlobalClick);
    return () => document.removeEventListener('mousedown', handleGlobalClick);
  }, []);

  const getCourseProgress = (c: Course | string) => {
    const courseId = typeof c === 'string' ? c : c.id;
    const courseObj = typeof c === 'string' ? courses.find((x) => x.id?.toLowerCase() === c.toLowerCase()) : c;
    const actualTotalLessons = (courseObj?.modules || []).reduce((acc, m) => acc + (m.lessons?.length || 0), 0) || (courseObj as any)?.lessonsCount || 10;

    let localCompletedIds: string[] = [];
    const enr = enrollments.find((e) => e.courseId?.toLowerCase() === courseId?.toLowerCase());
    if (enr?.completedLessonIds && enr.completedLessonIds.length > 0) {
      localCompletedIds = enr.completedLessonIds;
    } else if (!enr && user?.id) {
      try {
        if (typeof window !== 'undefined' && courseId) {
          const userScoped = localStorage.getItem(`venilearn_completed_lessons_${user.id}_${courseId}`);
          if (userScoped) {
            const parsed = JSON.parse(userScoped);
            if (Array.isArray(parsed)) localCompletedIds = parsed;
          }
        }
      } catch {}
    }
    let progress = enr?.progress ?? 0;
    let completedLessons = localCompletedIds.length;

    if (localCompletedIds.length > 0 && actualTotalLessons > 0) {
      progress = Math.min(100, Math.round((localCompletedIds.length / actualTotalLessons) * 100));
    } else if (progress > 0 && actualTotalLessons > 0) {
      completedLessons = Math.min(actualTotalLessons, Math.round((progress / 100) * actualTotalLessons));
    }

    const isCompleted =
      actualTotalLessons > 0
        ? completedLessons >= actualTotalLessons && progress >= 100
        : progress >= 100 || enr?.status === 'completed';
    return {
      progress,
      completedLessons,
      totalLessons: actualTotalLessons,
      status: isCompleted ? ('completed' as const) : ('in_progress' as const),
    };
  };

  // Modals
  const [assignFacultyCourse, setAssignFacultyCourse] = useState<Course | null>(null);
  const [facultySearchTerm, setFacultySearchTerm] = useState('');
  const [facultyDeptFilter, setFacultyDeptFilter] = useState('all');
  const [selectedFacultyId, setSelectedFacultyId] = useState('');
  const [rosterCourse, setRosterCourse] = useState<Course | null>(null);
  const [rosterSearchTerm, setRosterSearchTerm] = useState('');
  const [shareModalCourse, setShareModalCourse] = useState<Course | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Helper to resolve lead faculty details for a course
  const getLeadFacultyInfo = (c: Course) => {
    const instructorId = c.instructors?.[0] || 'u-004';
    const found =
      allFaculty.find((f) => f.id === instructorId) ||
      allFaculty.find((u) => u.id === instructorId);

    if (found) {
      const deptName =
        departments.find((d) => d.id === found.departmentId)?.name ||
        found.specialization ||
        'Engineering';
      return {
        id: found.id,
        name: found.displayName || `${found.firstName} ${found.lastName}`,
        email: found.email,
        facultyId: found.rollNo || `FAC-${found.id.toUpperCase()}`,
        department: deptName,
        departmentId: found.departmentId,
        specialization: found.specialization,
        status: found.status,
      };
    }
    return {
      id: instructorId || '',
      name: instructorId ? 'Lead Faculty' : 'Unassigned',
      email: '',
      facultyId: instructorId ? `FAC-${instructorId.slice(0, 8).toUpperCase()}` : 'N/A',
      department: 'General',
      departmentId: undefined,
      specialization: 'Curriculum Instructor',
      status: 'active',
    };
  };

  const openFacultyModal = (c: Course) => {
    setAssignFacultyCourse(c);
    setFacultySearchTerm('');
    setFacultyDeptFilter('all');
    setSelectedFacultyId(c.instructors?.[0] || 'u-004');
  };

  // Filtered & Prioritized Faculty list for the assignment modal
  const filteredFacultyForAssignment = React.useMemo(() => {
    if (!assignFacultyCourse) return [];

    return allFaculty.filter((f) => {
      // 1. Department filter
      if (facultyDeptFilter !== 'all') {
        if (f.departmentId !== facultyDeptFilter) {
          return false;
        }
      }

      // 2. Search term (Name, ID, Email)
      if (facultySearchTerm.trim()) {
        const q = facultySearchTerm.toLowerCase().trim();
        const nameMatches =
          (f.displayName && f.displayName.toLowerCase().includes(q)) ||
          `${f.firstName} ${f.lastName}`.toLowerCase().includes(q);
        const emailMatches = f.email && f.email.toLowerCase().includes(q);
        const idMatches =
          (f.rollNo && f.rollNo.toLowerCase().includes(q)) ||
          f.id.toLowerCase().includes(q);

        if (!nameMatches && !emailMatches && !idMatches) {
          return false;
        }
      }

      return true;
    }).sort((a, b) => {
      // Prioritize matching course department
      const courseDept = assignFacultyCourse.departmentId;
      if (courseDept) {
        if (a.departmentId === courseDept && b.departmentId !== courseDept) return -1;
        if (b.departmentId === courseDept && a.departmentId !== courseDept) return 1;
      }
      return (a.displayName || a.firstName).localeCompare(b.displayName || b.firstName);
    });
  }, [allFaculty, assignFacultyCourse, facultyDeptFilter, facultySearchTerm]);

  const handleConfirmFacultyAssignment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignFacultyCourse || !selectedFacultyId) return;

    const chosenFaculty =
      allFaculty.find((f) => f.id === selectedFacultyId) ||
      allFaculty.find((u) => u.id === selectedFacultyId);

    if (!chosenFaculty) return;

    if (chosenFaculty.status !== 'active') {
      showNotice(`Cannot appoint inactive faculty member "${chosenFaculty.displayName}".`);
      return;
    }

    assignLeadFaculty(assignFacultyCourse.id, selectedFacultyId);
    showNotice(
      `Assigned ${chosenFaculty.displayName || chosenFaculty.firstName} (${chosenFaculty.rollNo || chosenFaculty.id}) as Lead Faculty for "${assignFacultyCourse.title}".`
    );
    setAssignFacultyCourse(null);
  };

  const showNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 3500);
  };

  // Enrollment Popup Modals State
  const [enrollingCourse, setEnrollingCourse] = useState<Course | null>(null);
  const [enrolledSuccessCourse, setEnrolledSuccessCourse] = useState<Course | null>(null);
  const [isSubmittingEnrollment, setIsSubmittingEnrollment] = useState(false);
  const [enrollmentError, setEnrollmentError] = useState<string | null>(null);

  const handleOpenEnrollModal = (course: Course) => {
    setEnrollingCourse(course);
    setEnrollmentError(null);
  };

  const handleConfirmEnroll = async () => {
    if (!enrollingCourse) return;
    setIsSubmittingEnrollment(true);
    setEnrollmentError(null);
    try {
      const res = await enrollCourse(enrollingCourse.id, user?.id);
      if (res.success) {
        const newlyEnrolled = enrollingCourse;
        setEnrollingCourse(null);
        setEnrolledSuccessCourse(newlyEnrolled);
        showNotice(`Enrolled in "${newlyEnrolled.title}" successfully! Stored in database.`);
      } else {
        setEnrollmentError(res.message || 'Unable to complete enrollment. Please try again.');
      }
    } catch (err: any) {
      setEnrollmentError(err?.message || 'Database error occurred while enrolling. Please try again.');
    } finally {
      setIsSubmittingEnrollment(false);
    }
  };

  // Primary tenant equivalence helper: 'org-001' is the canonical mock/seed alias for tenant '871abf8a-e563-4d0f-afc7-416d8da3df14'
  const isMatchingOrg = (courseOrgId: string | undefined, currentOrgId: string) => {
    if (!courseOrgId) return true;
    if (courseOrgId === currentOrgId) return true;
    const isPrimaryTenant = (id?: string) => !id || id === 'org-001' || id === '871abf8a-e563-4d0f-afc7-416d8da3df14';
    if (isPrimaryTenant(courseOrgId) && isPrimaryTenant(currentOrgId)) return true;
    return false;
  };

  // Courses scoped to active organization
  const orgScopedCourses = useMemo(() => {
    return courses.filter((c) => {
      if (isMyLearning && effectiveEnrolledIds.has(c.id)) return true;
      return isMatchingOrg(c.organizationId, activeOrgId) || (user?.organizationId ? isMatchingOrg(c.organizationId, user.organizationId) : false);
    });
  }, [courses, activeOrgId, isMyLearning, effectiveEnrolledIds]);

  // Dynamic counts for learner tabs
  const nonArchivedCourses = orgScopedCourses.filter((c) => c.status !== 'archived');
  const enrolledCourses = nonArchivedCourses.filter((c) => effectiveEnrolledIds.has(c.id));
  const inProgressCourses = enrolledCourses.filter((c) => getCourseProgress(c.id).status === 'in_progress');
  const completedCourses = enrolledCourses.filter((c) => getCourseProgress(c.id).status === 'completed');

  const filteredCourses = orgScopedCourses.filter((c) => {
    const matchesSearch = c.title.toLowerCase().includes(search.toLowerCase()) ||
      c.description.toLowerCase().includes(search.toLowerCase());
    const matchesCategory = categoryFilter === 'all' || c.category === categoryFilter;

    // When student browses the catalog (/catalog), show all published courses
    if (isCatalog) {
      if (c.status !== 'published') return false;
      return matchesSearch && matchesCategory;
    }

    if (isLearner) {
      // In student portal: show all courses added by admin (exclude only archived)
      if (c.status === 'archived') return false;

      // On /my-learning: only show enrolled courses and respect learnerTab
      if (isMyLearning) {
        if (!effectiveEnrolledIds.has(c.id)) return false;
        const prog = getCourseProgress(c.id);
        if (learnerTab === 'in_progress' && prog.status !== 'in_progress') return false;
        if (learnerTab === 'completed' && prog.status !== 'completed') return false;
      }

      return matchesSearch && matchesCategory;
    }

    const matchesStatus = statusFilter === 'all' || c.status === statusFilter;
    if (isFaculty && !isAdmin && courseScope === 'mine') {
      const uid = user?.id || '';
      const isMine = Boolean(uid && c.createdBy === uid);
      if (!isMine) return false;
    }
    const matchesFaculty = !isFaculty || (
      c.status === 'published' ||
      c.createdBy === user?.id ||
      c.instructors?.includes(user?.id || '') ||
      (user?.email && c.instructors?.some((inst: string) => inst.toLowerCase() === user.email.toLowerCase())) ||
      cohortLinkedCourseIds.has(c.id) ||
      ((user?.id === 'u-004' || user?.email === 'trainer@lms.demo') && ['crs-001', 'crs-002', 'crs-004', 'crs-006'].includes(c.id)) ||
      (user?.id === 'u-003' && ['crs-003'].includes(c.id)) ||
      (user?.id === 'u-005' && ['crs-005'].includes(c.id))
    );
    return matchesSearch && matchesStatus && matchesCategory && matchesFaculty;
  });

  const getCoursePermissions = (course: Course) => {
    if (isAdmin) {
      return {
        canEdit: true,
        canManageContent: true,
        canAssignStudents: true,
        canViewEnrollments: true,
        canShare: true,
        canChangeStatus: true,
        canChangeFaculty: true,
        canDelete: true,
        isOwner: true,
        isAuthorizedTrainer: true,
      };
    }

    const userId = user?.id || '';
    const userEmail = user?.email?.toLowerCase();
    const isCreator = Boolean(userId && course.createdBy === userId);
    const isAssignedInstructor = Boolean(
      (userId && course.instructors && course.instructors.includes(userId)) ||
      (userEmail && course.instructors?.some((inst: string) => inst.toLowerCase() === userEmail))
    );
    const isCohortTrainer = isFaculty && cohortLinkedCourseIds.has(course.id);

    const isWilson = userId === 'u-004' || user?.email === 'trainer@lms.demo';
    const isSharma = userId === 'u-003' || user?.email === 'priya.sharma@lms.demo';
    const isRodriguez = userId === 'u-005' || user?.email === 'emily.rodriguez@lms.demo';

    const isDemoOwner =
      (isWilson && ['crs-001', 'crs-002', 'crs-004', 'crs-006'].includes(course.id)) ||
      (isSharma && ['crs-003'].includes(course.id)) ||
      (isRodriguez && ['crs-005'].includes(course.id));

    const isOwner = isCreator || isDemoOwner;
    const isAuthorizedTrainer = isOwner || isAssignedInstructor || isCohortTrainer;

    return {
      canEdit: isOwner,
      canManageContent: isOwner,
      canAssignStudents: isAuthorizedTrainer,
      canViewEnrollments: isAuthorizedTrainer,
      canShare: true,
      canChangeStatus: false,
      canChangeFaculty: false,
      canDelete: isOwner,
      isOwner,
      isAuthorizedTrainer,
    };
  };

  const availableCategories = useMemo(() => {
    const courseCats = orgScopedCourses.map((c) => c.category).filter(Boolean) as string[];
    return getAllCategoryNames(courseCats);
  }, [orgScopedCourses, domains, getAllCategoryNames]);

  const getPublishingValidationErrors = (course: Course): string[] => {
    const errors: string[] = [];
    if (!course.title || course.title.trim().length === 0) {
      errors.push('Course title cannot be empty.');
    }
    if (!course.modules || course.modules.length === 0) {
      errors.push('Course must contain at least 1 curriculum module before publication.');
    } else {
      const totalLessons = course.modules.reduce((sum, m) => sum + (m.lessons?.length || 0), 0);
      if (totalLessons === 0) {
        errors.push('Course curriculum must contain at least 1 lesson before publication.');
      }
    }
    if (!course.instructors || course.instructors.length === 0) {
      errors.push('Lead faculty instructor must be appointed before publication.');
    }
    return errors;
  };

  const getValidStatusTransitions = (currentStatus: EntityStatus): { status: EntityStatus; label: string; desc: string }[] => {
    switch (currentStatus) {
      case 'draft':
        return [
          { status: 'in_review', label: 'In Review', desc: 'Submit curriculum for administrative review' },
          { status: 'published', label: 'Published', desc: 'Publish immediately to active student catalog' },
          { status: 'archived', label: 'Archived', desc: 'Archive this draft course' },
        ];
      case 'in_review':
        return [
          { status: 'published', label: 'Published', desc: 'Approve and publish course to active catalog' },
          { status: 'draft', label: 'Draft', desc: 'Return curriculum to draft for author revisions' },
          { status: 'archived', label: 'Archived', desc: 'Archive without publishing' },
        ];
      case 'published':
        return [
          { status: 'draft', label: 'Draft', desc: 'Unpublish course and return to draft for maintenance' },
          { status: 'archived', label: 'Archived', desc: 'Archive course and hide from future student enrollments' },
        ];
      case 'archived':
        return [
          { status: 'draft', label: 'Draft', desc: 'Restore archived course as an editable draft' },
          { status: 'published', label: 'Published', desc: 'Republish course back to active student catalog' },
        ];
      default:
        return [
          { status: 'draft', label: 'Draft', desc: 'Move to draft' },
          { status: 'published', label: 'Published', desc: 'Move to published' },
        ];
    }
  };

  const openStatusModal = (c: Course) => {
    setStatusModalCourse(c);
    const valid = getValidStatusTransitions(c.status);
    setTargetStatus(valid[0]?.status || 'draft');
  };

  const handleConfirmStatusChange = () => {
    if (!statusModalCourse) return;
    if (targetStatus === 'published') {
      const errs = getPublishingValidationErrors(statusModalCourse);
      if (errs.length > 0) {
        showNotice(`Cannot publish: ${errs[0]}`);
        return;
      }
    }
    updateCourseStatus(statusModalCourse.id, targetStatus);
    showNotice(`Course "${statusModalCourse.title}" status updated to ${targetStatus.replace('_', ' ')}.`);
    setStatusModalCourse(null);
  };

  const openDeleteModal = (c: Course) => {
    setDeleteModalCourse(c);
  };

  const handleConfirmDelete = async () => {
    if (!deleteModalCourse) return;
    const title = deleteModalCourse.title;
    const ok = await deleteCourse(deleteModalCourse.id);
    if (ok) {
      showNotice(`Course "${title}" has been permanently deleted.`);
      setDeleteModalCourse(null);
    } else {
      showNotice(`Failed to delete course "${title}". Please verify admin permissions.`);
    }
  };

  const [archiveModalCourse, setArchiveModalCourse] = useState<{ id: string; title: string } | null>(null);

  const handleArchive = (id: string) => {
    const course = courses.find((c) => c.id === id);
    setArchiveModalCourse({ id, title: course?.title || 'Course' });
  };

  const handleStatusChange = (courseId: string, newStatus: EntityStatus) => {
    updateCourseStatus(courseId, newStatus);
    showNotice(`Course status updated to ${newStatus}.`);
  };

  // Dynamic course student enrollments for roster modal
  const dynamicRoster: RosterMember[] = useMemo(() => {
    if (!rosterCourse) return [];

    // 1. Check real enrollments in store for this course
    const courseEnrollments = enrollments.filter(
      (e) => e.courseId?.toLowerCase() === rosterCourse.id.toLowerCase()
    );

    if (courseEnrollments.length > 0) {
      return courseEnrollments.map((enr, idx) => {
        const student = allStudents.find((s) => s.id === enr.userId);
        const userCohort = useCohortStore.getState().cohorts.find((c) => c.studentIds?.includes(enr.userId));
        const cohortName = userCohort?.name || 'Spring 2026 Engineering';
        return {
          id: enr.id || `enr-${idx}`,
          name: student?.displayName || (student ? `${student.firstName} ${student.lastName}` : `Student ${enr.userId}`),
          email: student?.email || `${enr.userId}@venilearn.edu`,
          cohort: cohortName,
          progress: enr.progress ?? Math.floor(40 + (idx * 17) % 55),
          attendance: `${(92 + (idx * 2) % 7).toFixed(1)}%`,
          enrolledAt: enr.enrolledAt ? enr.enrolledAt.slice(0, 10) : '2026-03-01',
        };
      });
    }

    // No synthetic fallback entries
    return [];
  }, [rosterCourse, enrollments, allStudents]);

  const filteredCourseRoster: RosterMember[] = useMemo(() => {
    if (!rosterSearchTerm.trim()) return dynamicRoster;
    const q = rosterSearchTerm.toLowerCase().trim();
    return dynamicRoster.filter(
      (st) =>
        st.name.toLowerCase().includes(q) ||
        st.email.toLowerCase().includes(q) ||
        st.cohort.toLowerCase().includes(q)
    );
  }, [dynamicRoster, rosterSearchTerm]);

  return (
    <div className="courses-page-root">
      <style>{`
        @keyframes coursePageFadeIn {
          from { opacity: 0; transform: translateY(10px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes courseCardEnter {
          from { opacity: 0; transform: translateY(16px) scale(0.985); }
          to { opacity: 1; transform: translateY(0) scale(1); }
        }
        .courses-header-anim {
          animation: coursePageFadeIn 0.38s cubic-bezier(0.22, 1, 0.36, 1) both;
        }
        .courses-toolbar-anim {
          animation: coursePageFadeIn 0.44s cubic-bezier(0.22, 1, 0.36, 1) 0.06s both;
        }
        .course-card-animated {
          animation: courseCardEnter 0.42s cubic-bezier(0.22, 1, 0.36, 1) both;
          transition: transform 0.25s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.25s ease, border-color 0.25s ease;
        }
        .course-card-animated:hover {
          transform: translateY(-5px);
          box-shadow: 0 18px 34px -12px rgba(79, 70, 229, 0.26);
          border-color: rgba(99, 102, 241, 0.45);
        }
        .course-card-animated .course-cover-img {
          transition: transform 0.45s cubic-bezier(0.22, 1, 0.36, 1);
        }
        .course-card-animated:hover .course-cover-img {
          transform: scale(1.07);
        }
      `}</style>
      <div className="courses-header-anim" style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: '24px', gap: '16px', flexWrap: 'wrap' }}>
        <div style={{ flex: '1 1 480px', minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
            <span className="badge badge-primary">
              {isCatalog
                ? 'Curriculum Catalog'
                : isLearner
                  ? (isMyLearning ? 'My Enrolled Courses' : 'Course Catalog')
                  : isFaculty
                    ? 'Faculty Teaching Scope'
                    : 'Academic Offerings'}
            </span>
            {isFaculty && <span className="badge badge-draft">{user?.displayName || 'Faculty Member'}</span>}
            {isLearner && (
              <span className="badge badge-active">{user?.displayName || 'Enrolled Student'}</span>
            )}
          </div>
          <h1 style={{ fontSize: '1.75rem', margin: 0 }}>
            {isCatalog
              ? 'Course Catalog & Discovery'
              : isLearner
                ? (isMyLearning ? 'My Enrolled Courses & Learning History' : 'Course Catalog & Academic Programs')
                : isFaculty
                  ? 'My Courses'
                  : 'Course Management & Curriculum Catalog'}
          </h1>
          <p className="text-secondary text-sm" style={{ margin: '4px 0 0 0' }}>
            {isCatalog
              ? 'Explore open curriculum courses, preview syllabi, and enroll directly in academic programs.'
              : isLearner
                ? (isMyLearning ? 'Access your enrolled curriculum, track lesson completion, and resume learning.' : 'Explore available courses, search disciplines, preview syllabi, and enroll in new programs.')
                : isFaculty
                  ? 'View and manage your courses, author curriculum, schedule assessments, and assign students from your authorized cohorts.'
                  : 'Oversee institutional syllabus, assign appointed faculty, generate shareable links, and publish courses'}
          </p>
        </div>

        {isCatalog || isMyLearning ? (
          <div style={{ display: 'flex', gap: '10px', flexShrink: 0 }}>
            <Link to="/join-course" className="btn btn-primary">
              <Link2 size={16} /> Join with Link
            </Link>
          </div>
        ) : !isLearner ? (
          <div style={{ display: 'flex', gap: '10px', flexShrink: 0 }}>
            <Link to="/course-builder" className="btn btn-primary" style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', whiteSpace: 'nowrap' }}>
              <Plus size={16} /> Add New Course
            </Link>
          </div>
        ) : (
          <div style={{ display: 'flex', gap: '10px', flexShrink: 0 }}>
            <Link to="/join-course" className="btn btn-primary">
              <Link2 size={16} /> Join with Link
            </Link>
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

      {/* Sub-filters strictly when on My Enrolled Courses (/my-learning) */}
      {isLearner && isMyLearning && (
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', marginBottom: '20px' }}>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button
              className={`tab-btn ${learnerTab === 'all' ? 'active' : ''}`}
              onClick={() => setLearnerTab('all')}
            >
              <BookOpen size={14} /> All Enrolled Courses ({enrolledCourses.length})
            </button>
            <button
              className={`tab-btn ${learnerTab === 'in_progress' ? 'active' : ''}`}
              onClick={() => setLearnerTab('in_progress')}
            >
              <Play size={14} /> In Progress ({inProgressCourses.length})
            </button>
            <button
              className={`tab-btn ${learnerTab === 'completed' ? 'active' : ''}`}
              onClick={() => setLearnerTab('completed')}
            >
              <Award size={14} /> Completed ({completedCourses.length})
            </button>
          </div>
        </div>
      )}

      {/* Filter Toolbar */}
      <div className="card courses-toolbar-anim" style={{ padding: '16px', marginBottom: '20px' }}>
        <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center', flex: 1, minWidth: '280px' }}>
            <div style={{ position: 'relative', flex: 1, minWidth: '220px' }}>
              <Search size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
              <input
                type="text"
                placeholder={isLearner ? "Search enrolled courses or subjects..." : "Search courses by title or topic keywords..."}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="form-input"
                style={{ paddingLeft: '38px', width: '100%' }}
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  style={{
                    position: 'absolute',
                    right: '10px',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    background: 'none',
                    border: 'none',
                    color: 'var(--text-muted)',
                    cursor: 'pointer'
                  }}
                >
                  <X size={14} />
                </button>
              )}
            </div>

            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
              {isFaculty && !isAdmin && (
                <button
                  type="button"
                  onClick={() => setCourseScope((prev) => (prev === 'mine' ? 'all' : 'mine'))}
                  className={`btn btn-sm ${courseScope === 'mine' ? 'btn-primary' : 'btn-secondary'}`}
                  style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
                >
                  <BookOpen size={14} />
                  My Courses
                </button>
              )}
              {!isLearner && (
                <select
                  className="form-select"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  style={{ width: 'auto', minWidth: '130px' }}
                >
                  <option value="all">All Statuses</option>
                  <option value="published">Published</option>
                  <option value="draft">Draft</option>
                  <option value="in_review">In Review</option>
                  {isAdmin && <option value="archived">Archived</option>}
                </select>
              )}

              <select
                className="form-select"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                style={{ width: 'auto', minWidth: '150px' }}
              >
                <option value="all">All Disciplines</option>
                {availableCategories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>

              {(search || statusFilter !== 'all' || categoryFilter !== 'all') && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    setSearch('');
                    setStatusFilter('all');
                    setCategoryFilter('all');
                  }}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '6px 12px', fontSize: '0.78rem' }}
                  title="Reset all active search and filter criteria"
                >
                  <RotateCcw size={13} /> Reset Filters
                </button>
              )}
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span
              className="badge badge-neutral"
              style={{
                fontWeight: 700,
                fontSize: '0.75rem',
                padding: '5px 10px',
                border: '1px solid var(--border-subtle)'
              }}
            >
              {filteredCourses.length} of {orgScopedCourses.length} Courses
            </span>
          </div>
        </div>
      </div>

      {/* Courses Grid or Empty State */}
      {isCoursesLoading && courses.length === 0 ? (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '40vh' }}>
          <div style={{ textAlign: 'center' }}>
            <div className="pulse-indicator" style={{ width: '16px', height: '16px', margin: '0 auto 12px' }} />
            <div style={{ fontSize: '0.9rem', color: 'var(--text-muted)' }}>Loading course catalogue...</div>
          </div>
        </div>
      ) : filteredCourses.length === 0 ? (
        <div className="card" style={{ padding: '48px 24px', textAlign: 'center' }}>
          <div style={{
            width: '56px',
            height: '56px',
            borderRadius: '50%',
            background: 'var(--bg-subtle, rgba(255,255,255,0.05))',
            color: 'var(--text-muted)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            margin: '0 auto 16px',
            border: '1px solid var(--border-subtle)'
          }}>
            <Search size={26} />
          </div>
          <h3 style={{ fontSize: '1.2rem', fontWeight: 700, margin: '0 0 8px 0', color: 'var(--text-main)' }}>
            {isLearner && isMyLearning && enrolledCourses.length === 0
              ? 'No enrolled courses found'
              : 'No courses match your search or filters'}
          </h3>
          <p className="text-secondary text-sm" style={{ maxWidth: '440px', margin: '0 auto 20px', lineHeight: 1.5 }}>
            {isLearner && isMyLearning && enrolledCourses.length === 0
              ? 'You have not enrolled in any academic courses yet. Browse the curriculum catalog to discover and join courses.'
              : search
                ? `No curriculum offerings matched the search "${search}".`
                : 'No courses found matching the selected status or discipline filters. Try adjusting your keywords or clearing all filters.'}
          </p>
          {isLearner && isMyLearning && enrolledCourses.length === 0 ? (
            <Link to="/courses" className="btn btn-primary" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
              <Compass size={14} /> Browse Course Catalog &rarr;
            </Link>
          ) : (
            <button
              type="button"
              className="btn btn-secondary"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
              onClick={() => {
                setSearch('');
                setStatusFilter('all');
                setCategoryFilter('all');
              }}
            >
              <RotateCcw size={14} /> Reset Filters
            </button>
          )}
        </div>
      ) : (
        <div className="grid-3">
          {filteredCourses.map((c, idx) => {
            const leadFacultyInfo = getLeadFacultyInfo(c);
            const courseDeptName = departments.find((d) => d.id === c.departmentId)?.name || c.category;
            const totalLessons = c.modules.reduce((sum, m) => sum + (m.lessons?.length || 0), 0);
            const isManageMenuOpen = activeManageMenuCourseId === c.id;
            const coursePerms = getCoursePermissions(c);

            return (
              <div
                key={c.id}
                className="card card-interactive course-card-animated"
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  position: 'relative',
                  overflow: 'visible',
                  minHeight: '485px',
                  zIndex: isManageMenuOpen ? 60 : 1,
                  animationDelay: `${Math.min(idx, 12) * 55}ms`,
                }}
              >
                <div>
                  {/* 1. Thumbnail / Cover Image + Status Badge */}
                  <div
                    style={{
                      height: '140px',
                      borderRadius: 'var(--radius-md)',
                      background: 'linear-gradient(135deg, #1E1B4B 0%, #312E81 100%)',
                      marginBottom: '14px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      position: 'relative',
                      overflow: 'hidden'
                    }}
                  >
                    <img
                      className="course-cover-img"
                      src={resolveCourseCoverUrl(c.thumbnail) || getDefaultCourseCover(c.category, c.title)}
                      alt={c.title}
                      style={{
                        position: 'absolute',
                        inset: 0,
                        width: '100%',
                        height: '100%',
                        objectFit: 'cover',
                        zIndex: 1,
                      }}
                      onError={(e) => {
                        const fallback = getDefaultCourseCover(c.category, c.title);
                        if (e.currentTarget.src !== fallback) {
                          e.currentTarget.src = fallback;
                        }
                      }}
                    />

                    <div
                      style={{
                        position: 'absolute',
                        inset: 0,
                        background: 'linear-gradient(180deg, rgba(15,23,42,0.28) 0%, rgba(15,23,42,0.05) 55%, rgba(15,23,42,0.45) 100%)',
                        zIndex: 2,
                        pointerEvents: 'none',
                      }}
                    />

                    {/* Category pill */}
                    <div
                      style={{
                        position: 'absolute',
                        top: '10px',
                        left: '10px',
                        background: 'rgba(15, 23, 42, 0.75)',
                        backdropFilter: 'blur(4px)',
                        padding: '3px 8px',
                        borderRadius: '4px',
                        fontSize: '0.68rem',
                        color: '#ffffff',
                        fontWeight: 600,
                        zIndex: 3,
                      }}
                    >
                      {c.category}
                    </div>

                    {/* Compact Status Badge */}
                    <div style={{ position: 'absolute', top: '10px', right: '10px', zIndex: 3 }}>
                      <span
                        className={`badge badge-${c.status === 'published'
                          ? 'active'
                          : c.status === 'in_review'
                            ? 'warning'
                            : c.status === 'archived'
                              ? 'danger'
                              : 'draft'
                          }`}
                        style={{ fontWeight: 700, textTransform: 'capitalize' }}
                      >
                        {c.status.replace('_', ' ')}
                      </span>
                    </div>

                    {/* Version & Level pill */}
                    <div
                      style={{
                        position: 'absolute',
                        bottom: '8px',
                        left: '10px',
                        background: 'rgba(0, 0, 0, 0.65)',
                        backdropFilter: 'blur(4px)',
                        padding: '2px 8px',
                        borderRadius: '4px',
                        fontSize: '0.68rem',
                        color: '#e2e8f0'
                      }}
                    >
                      v{c.version} &bull; {c.level || 'Intermediate'}
                    </div>
                  </div>

                  {/* 2. Department / Discipline Meta */}
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
                    <span className="text-muted text-xs font-semibold" style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                      <Building size={12} /> {courseDeptName}
                    </span>
                    <span className="text-muted text-xs font-medium" style={{ display: 'flex', alignItems: 'center', gap: '3px' }}>
                      <Clock size={12} /> {c.durationHours || 40} hrs curriculum
                    </span>
                  </div>

                  {/* 3. Course Title */}
                  <h3
                    style={{
                      fontSize: '1.08rem',
                      fontWeight: 700,
                      marginBottom: '6px',
                      lineHeight: 1.35,
                      color: 'var(--text-main)'
                    }}
                    title={c.title}
                  >
                    {c.title}
                  </h3>

                  {/* 4. Short Description (Strictly Max 2 Lines) */}
                  <p
                    className="text-secondary text-sm"
                    style={{
                      marginBottom: '12px',
                      lineHeight: 1.45,
                      display: '-webkit-box',
                      WebkitLineClamp: 2,
                      WebkitBoxOrient: 'vertical',
                      overflow: 'hidden',
                      minHeight: '2.8em'
                    }}
                  >
                    {c.shortDescription || c.description}
                  </p>

                  {/* 5. Duration, Modules, and Lessons Row */}
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '6px 10px',
                      background: 'var(--bg-card-hover, rgba(0,0,0,0.02))',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: 'var(--radius-md)',
                      marginBottom: '10px',
                      fontSize: '0.74rem',
                      color: 'var(--text-secondary)'
                    }}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                      <Clock size={12} color="var(--primary)" /> {c.durationHours || 40}h
                    </span>
                    <span style={{ color: 'var(--border-subtle)' }}>&bull;</span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                      <Layers size={12} color="var(--primary)" /> {c.modules.length} Modules
                    </span>
                    <span style={{ color: 'var(--border-subtle)' }}>&bull;</span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                      <BookOpen size={12} color="var(--primary)" /> {totalLessons} Lessons
                    </span>
                  </div>

                  {/* 6. Lead Faculty & Small Change Action */}
                  <div
                    style={{
                      background: 'var(--bg-input)',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: 'var(--radius-md)',
                      padding: '6px 10px',
                      marginBottom: '10px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '6px'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0, flex: 1 }}>
                      <div
                        style={{
                          width: '26px',
                          height: '26px',
                          borderRadius: '50%',
                          background: 'var(--primary-light, #e0e7ff)',
                          color: 'var(--primary)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontWeight: 700,
                          fontSize: '0.72rem',
                          flexShrink: 0
                        }}
                      >
                        <GraduationCap size={14} />
                      </div>
                      <div style={{ minWidth: 0 }}>
                        <div
                          style={{
                            fontSize: '0.78rem',
                            fontWeight: 700,
                            color: 'var(--text-main)',
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis'
                          }}
                        >
                          Lead: {leadFacultyInfo.name}
                        </div>
                        <div style={{ fontSize: '0.67rem', color: 'var(--text-muted)', fontFamily: 'monospace' }}>
                          {leadFacultyInfo.facultyId} &bull; {leadFacultyInfo.department}
                        </div>
                      </div>
                    </div>
                    {isAdmin && (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        style={{ padding: '2px 8px', fontSize: '0.7rem', fontWeight: 600, flexShrink: 0 }}
                        onClick={(e) => {
                          e.stopPropagation();
                          openFacultyModal(c);
                        }}
                        title="Change appointed Lead Faculty"
                      >
                        Change
                      </button>
                    )}
                  </div>

                  {/* Learner Progress Bar for student mode */}
                  {isLearner && effectiveEnrolledIds.has(c.id) && (() => {
                    const prog = getCourseProgress(c);
                    return (
                      <div style={{ marginBottom: '12px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', marginBottom: '4px' }}>
                          <span className="text-muted">Curriculum Progress:</span>
                          <strong style={{ color: prog.status === 'completed' ? 'var(--success)' : 'var(--primary)' }}>
                            {prog.progress}% ({prog.completedLessons}/{prog.totalLessons} Lessons)
                          </strong>
                        </div>
                        <div className="progress-bar-bg" style={{ height: '6px' }}>
                          <div className="progress-bar-fill" style={{ width: `${prog.progress}%` }} />
                        </div>
                      </div>
                    );
                  })()}
                  {isLearner && !effectiveEnrolledIds.has(c.id) && (
                    <div style={{ marginBottom: '12px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.75rem', padding: '6px 10px', background: 'var(--bg-input)', borderRadius: 'var(--radius-md)', border: '1px dashed var(--border-subtle)' }}>
                      <span className="text-muted">Enrollment Status:</span>
                      <span className="badge badge-draft" style={{ fontSize: '0.7rem' }}>Open for Enrollment</span>
                    </div>
                  )}
                </div>

                {/* Card Bottom: Enrolled Students Count + Simplified Actions */}
                <div>
                  {/* 7. Enrolled Students Count */}
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      padding: '8px 0',
                      borderTop: '1px solid var(--border-subtle)',
                      marginBottom: '10px',
                      fontSize: '0.8rem'
                    }}
                  >
                    {!isLearner ? (
                      <Link
                        to={`/enrollments?courseId=${c.id}`}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '5px',
                          color: 'var(--primary)',
                          fontWeight: 600,
                          fontSize: '0.8rem',
                          textDecoration: 'none'
                        }}
                        title="View Student Enrollments for this course"
                      >
                        <Users size={14} />
                        <span>{c.enrolledLearners || c.learnerCount || 28} Enrolled Students</span>
                        <ArrowRight size={12} />
                      </Link>
                    ) : (
                      <span className="text-muted text-xs">
                        Enrollment: <strong style={{ color: !effectiveEnrolledIds.has(c.id) ? 'var(--text-muted)' : getCourseProgress(c).status === 'completed' ? 'var(--success)' : 'var(--accent-cyan)' }}>
                          {!effectiveEnrolledIds.has(c.id) ? 'Not Enrolled' : getCourseProgress(c).status === 'completed' ? 'Completed' : 'Active Student'}
                        </strong>
                      </span>
                    )}
                    <span className="text-muted text-xs">
                      {c.completionRate ? `${c.completionRate}% completion` : 'Standard Track'}
                    </span>
                  </div>

                  {/* 8. Reduced & Clean Action Buttons */}
                  {/* 8. Role-Based Action Buttons */}
                  <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                    {isLearner || !isAuth ? (
                      // Student or Public Guest Experience
                      !effectiveEnrolledIds.has(c.id) ? (
                        <div style={{ display: 'flex', gap: '8px', width: '100%' }}>
                          <button
                            type="button"
                            onClick={() => handleOpenEnrollModal(c)}
                            className="btn btn-primary btn-sm"
                            style={{ flex: 1.2, justifyContent: 'center', gap: '6px', fontWeight: 600 }}
                          >
                            <Plus size={13} /> Enroll in Course
                          </button>
                          <Link
                            to={`/course/${c.id}`}
                            className="btn btn-secondary btn-sm"
                            style={{ flex: 0.8, justifyContent: 'center', gap: '5px' }}
                            title="View Course Syllabus & Details"
                          >
                            <Eye size={13} /> Syllabus
                          </Link>
                        </div>
                      ) : getCourseProgress(c).status === 'completed' ? (
                        <div style={{ display: 'flex', gap: '8px', width: '100%' }}>
                          <Link
                            to={`/course-player/${c.id}`}
                            className="btn btn-secondary btn-sm"
                            style={{ flex: 1, justifyContent: 'center', gap: '5px' }}
                          >
                            <Play size={13} /> Review Lessons
                          </Link>
                          <Link
                            to="/my-certificates"
                            className="btn btn-primary btn-sm"
                            style={{ flex: 1, justifyContent: 'center', gap: '5px', fontWeight: 600 }}
                          >
                            <Award size={13} /> View Certificate
                          </Link>
                        </div>
                      ) : (
                        <div style={{ display: 'flex', gap: '8px', width: '100%' }}>
                          <Link
                            to={`/course-player/${c.id}`}
                            className="btn btn-primary btn-sm"
                            style={{ flex: 1.2, justifyContent: 'center', gap: '6px', fontWeight: 600 }}
                          >
                            <Play size={13} /> Continue Learning &rarr;
                          </Link>
                          <Link
                            to={`/course/${c.id}`}
                            className="btn btn-secondary btn-sm"
                            style={{ flex: 0.8, justifyContent: 'center', gap: '5px' }}
                            title="View Course Syllabus & Details"
                          >
                            <Eye size={13} /> Details
                          </Link>
                        </div>
                      )
                    ) : isAdmin ? (
                      // Institution Admin Action Layout: View Details, Edit, and Manage Dropdown
                      <>
                        <Link
                          to={`/course/${c.id}`}
                          className="btn btn-secondary btn-sm"
                          style={{ flex: 1, justifyContent: 'center', gap: '5px', fontSize: '0.8rem', padding: '6px 10px', fontWeight: 600, whiteSpace: 'nowrap' }}
                          title="View course information and full curriculum syllabus"
                        >
                          <Eye size={13} /> View Details
                        </Link>

                        <Link
                          to={`/course-builder?id=${c.id}`}
                          className="btn btn-secondary btn-sm"
                          style={{ flex: 0.9, justifyContent: 'center', gap: '5px', fontSize: '0.8rem', padding: '6px 10px', fontWeight: 600, whiteSpace: 'nowrap' }}
                          title="Edit course configuration and syllabus in Course Builder"
                        >
                          <Edit2 size={13} /> Edit
                        </Link>

                        <div className="course-manage-menu-container" style={{ position: 'relative' }}>
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={(e) => {
                              e.stopPropagation();
                              setActiveManageMenuCourseId(isManageMenuOpen ? null : c.id);
                            }}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              padding: '6px 12px',
                              fontWeight: 600,
                              fontSize: '0.8rem',
                              whiteSpace: 'nowrap',
                              background: isManageMenuOpen ? 'var(--primary-dark, #4338ca)' : undefined
                            }}
                            title="Administrative course management actions"
                            aria-expanded={isManageMenuOpen}
                          >
                            <span>Manage</span>
                            <ChevronDown
                              size={13}
                              style={{
                                transform: isManageMenuOpen ? 'rotate(180deg)' : 'none',
                                transition: 'transform 0.15s ease'
                              }}
                            />
                          </button>

                          {isManageMenuOpen && (
                            <div
                              className="course-manage-dropdown"
                              style={{
                                position: 'absolute',
                                right: 0,
                                bottom: 'calc(100% + 8px)',
                                minWidth: '220px',
                                maxWidth: '280px',
                                background: 'var(--bg-card)',
                                border: '1px solid var(--border-subtle)',
                                borderRadius: 'var(--radius-md)',
                                boxShadow: '0 12px 28px rgba(0, 0, 0, 0.28), 0 4px 10px rgba(0, 0, 0, 0.15)',
                                zIndex: 100,
                                padding: '6px',
                                display: 'flex',
                                flexDirection: 'column',
                                gap: '2px',
                                backdropFilter: 'blur(8px)'
                              }}
                              onClick={(e) => e.stopPropagation()}
                            >
                              <Link
                                to={`/courses/${c.id}/assign-students`}
                                onClick={() => setActiveManageMenuCourseId(null)}
                              >
                                <UserPlus size={14} color="var(--primary)" /> Assign Students
                              </Link>

                              <Link
                                to={`/enrollments?courseId=${c.id}`}
                                onClick={() => setActiveManageMenuCourseId(null)}
                              >
                                <Users size={14} color="var(--primary)" /> View Enrollments
                              </Link>

                              <button
                                type="button"
                                onClick={() => {
                                  setActiveManageMenuCourseId(null);
                                  setShareModalCourse(c);
                                }}
                              >
                                <Share2 size={14} color="var(--primary)" /> Share Course
                              </button>

                              <Link
                                to={`/course-player/${c.id}`}
                                onClick={() => setActiveManageMenuCourseId(null)}
                              >
                                <Play size={14} color="var(--primary)" /> Preview as Student
                              </Link>

                              <div style={{ height: '1px', background: 'var(--border-subtle)', margin: '4px 0' }} />

                              <button
                                type="button"
                                onClick={() => {
                                  setActiveManageMenuCourseId(null);
                                  openFacultyModal(c);
                                }}
                              >
                                <GraduationCap size={14} color="var(--primary)" /> Change Lead Faculty
                              </button>

                              <button
                                type="button"
                                onClick={() => {
                                  setActiveManageMenuCourseId(null);
                                  openStatusModal(c);
                                }}
                              >
                                <CheckCircle2 size={14} color="var(--primary)" /> Change Course Status
                              </button>

                              <div style={{ height: '1px', background: 'var(--border-subtle)', margin: '4px 0' }} />

                              <button
                                type="button"
                                className="dropdown-danger"
                                style={{ color: 'var(--danger)' }}
                                onClick={() => {
                                  setActiveManageMenuCourseId(null);
                                  openDeleteModal(c);
                                }}
                              >
                                <Trash2 size={14} color="var(--danger)" /> Delete Course
                              </button>
                            </div>
                          )}
                        </div>
                      </>
                    ) : (
                      // Trainer / Faculty Action Layout: View Course, Edit Course (if authorized), and Manage Dropdown
                      <>
                        <Link
                          to={`/course/${c.id}`}
                          className="btn btn-secondary btn-sm"
                          style={{ flex: 1, justifyContent: 'center', gap: '5px', fontSize: '0.8rem', padding: '6px 10px', fontWeight: 600, whiteSpace: 'nowrap' }}
                          title="View course details and syllabus"
                        >
                          <Eye size={13} /> View Course
                        </Link>

                        {coursePerms.canEdit ? (
                          <Link
                            to={`/course-builder?id=${c.id}`}
                            className="btn btn-secondary btn-sm"
                            style={{ flex: 1, justifyContent: 'center', gap: '5px', fontSize: '0.8rem', padding: '6px 10px', fontWeight: 600, whiteSpace: 'nowrap' }}
                            title="Edit course lessons and author content"
                          >
                            <Edit2 size={13} /> Edit Course
                          </Link>
                        ) : (
                          <Link
                            to={`/course-player/${c.id}`}
                            className="btn btn-secondary btn-sm"
                            style={{ flex: 1, justifyContent: 'center', gap: '5px', fontSize: '0.8rem', padding: '6px 10px', fontWeight: 600, whiteSpace: 'nowrap' }}
                            title="Preview course from a student's perspective"
                          >
                            <Play size={13} /> Preview as Student
                          </Link>
                        )}

                        {coursePerms.isAuthorizedTrainer && (
                          <div className="course-manage-menu-container" style={{ position: 'relative' }}>
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              onClick={(e) => {
                                e.stopPropagation();
                                setActiveManageMenuCourseId(isManageMenuOpen ? null : c.id);
                              }}
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px',
                                padding: '6px 12px',
                                fontWeight: 600,
                                fontSize: '0.8rem',
                                whiteSpace: 'nowrap',
                                background: isManageMenuOpen ? 'var(--primary-dark, #4338ca)' : undefined
                              }}
                              title="Trainer management options"
                              aria-expanded={isManageMenuOpen}
                            >
                              <span>Manage</span>
                              <ChevronDown
                                size={13}
                                style={{
                                  transform: isManageMenuOpen ? 'rotate(180deg)' : 'none',
                                  transition: 'transform 0.15s ease'
                                }}
                              />
                            </button>

                            {isManageMenuOpen && (
                              <div
                                className="course-manage-dropdown"
                                style={{
                                  position: 'absolute',
                                  right: 0,
                                  bottom: 'calc(100% + 8px)',
                                  minWidth: '220px',
                                  maxWidth: '280px',
                                  background: 'var(--bg-card)',
                                  border: '1px solid var(--border-subtle)',
                                  borderRadius: 'var(--radius-md)',
                                  boxShadow: '0 12px 28px rgba(0, 0, 0, 0.28), 0 4px 10px rgba(0, 0, 0, 0.15)',
                                  zIndex: 100,
                                  padding: '6px',
                                  display: 'flex',
                                  flexDirection: 'column',
                                  gap: '2px',
                                  backdropFilter: 'blur(8px)'
                                }}
                                onClick={(e) => e.stopPropagation()}
                              >
                                {coursePerms.canAssignStudents && (
                                  <Link
                                    to={`/courses/${c.id}/assign-students`}
                                    onClick={() => setActiveManageMenuCourseId(null)}
                                  >
                                    <UserPlus size={14} color="var(--primary)" /> Assign Students
                                  </Link>
                                )}

                                {coursePerms.canManageContent && (
                                  <Link
                                    to={`/course-builder?id=${c.id}&step=modules`}
                                    onClick={() => setActiveManageMenuCourseId(null)}
                                  >
                                    <Layers size={14} color="var(--primary)" /> Manage Lessons / Content
                                  </Link>
                                )}

                                {coursePerms.canViewEnrollments && (
                                  <Link
                                    to={`/enrollments?courseId=${c.id}`}
                                    onClick={() => setActiveManageMenuCourseId(null)}
                                  >
                                    <Users size={14} color="var(--primary)" /> View Enrollments
                                  </Link>
                                )}

                                {coursePerms.canShare && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setActiveManageMenuCourseId(null);
                                      setShareModalCourse(c);
                                    }}
                                  >
                                    <Share2 size={14} color="var(--primary)" /> Share Course
                                  </button>
                                )}

                                <Link
                                  to={`/course-player/${c.id}`}
                                  onClick={() => setActiveManageMenuCourseId(null)}
                                >
                                  <Play size={14} color="var(--primary)" /> Preview as Student
                                </Link>

                                {coursePerms.canDelete && (
                                  <>
                                    <div style={{ height: '1px', background: 'var(--border-subtle)', margin: '4px 0' }} />
                                    <button
                                      type="button"
                                      className="dropdown-danger"
                                      style={{ color: 'var(--danger)' }}
                                      onClick={() => {
                                        setActiveManageMenuCourseId(null);
                                        openDeleteModal(c);
                                      }}
                                    >
                                      <Trash2 size={14} color="var(--danger)" /> Delete Course
                                    </button>
                                  </>
                                )}
                              </div>
                            )}
                          </div>
                        )}
                      </>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Searchable Lead Faculty Assignment Modal */}
      {assignFacultyCourse && (() => {
        const currentLead = getLeadFacultyInfo(assignFacultyCourse);
        const courseDept = departments.find((d) => d.id === assignFacultyCourse.departmentId);
        const isSelectedSameAsCurrent = selectedFacultyId === (assignFacultyCourse.instructors?.[0] || 'u-004');
        const selectedFacultyObj = allFaculty.find((f) => f.id === selectedFacultyId) || allFaculty.find((u) => u.id === selectedFacultyId);
        const isSelectedInactive = selectedFacultyObj?.status !== 'active';

        return (
          <div className="modal-overlay" onClick={() => setAssignFacultyCourse(null)}>
            <div
              className="modal-card"
              style={{ maxWidth: '640px', width: '100%', maxHeight: '90vh', overflowY: 'auto' }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="modal-header">
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <div
                    style={{
                      width: '38px',
                      height: '38px',
                      borderRadius: '10px',
                      background: 'var(--primary-light, #e0e7ff)',
                      color: 'var(--primary, #4338ca)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <GraduationCap size={20} />
                  </div>
                  <div>
                    <h3 style={{ fontSize: '1.15rem', fontWeight: 800, margin: 0, color: 'var(--text-primary)' }}>
                      Assign Lead Faculty
                    </h3>
                    <p className="text-muted text-xs" style={{ margin: '0.15rem 0 0 0' }}>
                      {assignFacultyCourse.title} &bull; {assignFacultyCourse.category}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setAssignFacultyCourse(null)}
                  style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}
                >
                  <X size={20} />
                </button>
              </div>

              <form onSubmit={handleConfirmFacultyAssignment}>
                <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '14px', padding: '1.25rem 1.5rem' }}>
                  {/* Current Lead Faculty Banner */}
                  <div
                    style={{
                      background: 'var(--bg-subtle, rgba(0,0,0,0.03))',
                      border: '1px solid var(--border-color)',
                      borderRadius: '10px',
                      padding: '0.75rem 1rem',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      flexWrap: 'wrap',
                      gap: '0.5rem',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                      <div
                        style={{
                          width: '32px',
                          height: '32px',
                          borderRadius: '50%',
                          background: 'linear-gradient(135deg, #4338ca, #6366f1)',
                          color: '#fff',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontWeight: 700,
                          fontSize: '0.8rem',
                        }}
                      >
                        {currentLead.name.charAt(0)}
                      </div>
                      <div>
                        <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontWeight: 600, textTransform: 'uppercase' }}>
                          CURRENT APPOINTED FACULTY
                        </div>
                        <div style={{ fontWeight: 700, fontSize: '0.875rem', color: 'var(--text-primary)' }}>
                          {currentLead.name}{' '}
                          <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontFamily: 'monospace' }}>
                            ({currentLead.facultyId})
                          </span>
                        </div>
                        <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
                          {currentLead.email} &bull; {currentLead.department}
                        </div>
                      </div>
                    </div>
                    <span
                      style={{
                        fontSize: '0.7rem',
                        fontWeight: 700,
                        padding: '0.2rem 0.5rem',
                        borderRadius: '999px',
                        background: '#ecfdf5',
                        color: '#059669',
                        border: '1px solid #a7f3d0',
                      }}
                    >
                      Currently Active
                    </span>
                  </div>

                  {/* Search and Department Filter Toolbar */}
                  <div style={{ display: 'grid', gridTemplateColumns: '1.8fr 1.2fr', gap: '0.6rem' }}>
                    <div style={{ position: 'relative' }}>
                      <Search
                        size={14}
                        style={{
                          position: 'absolute',
                          left: '10px',
                          top: '50%',
                          transform: 'translateY(-50%)',
                          color: 'var(--text-muted)',
                        }}
                      />
                      <input
                        type="text"
                        placeholder="Search by faculty name, ID (e.g. FAC-2026-004), or email..."
                        value={facultySearchTerm}
                        onChange={(e) => setFacultySearchTerm(e.target.value)}
                        className="form-input"
                        style={{ width: '100%', paddingLeft: '32px', fontSize: '0.8rem' }}
                      />
                      {facultySearchTerm && (
                        <button
                          type="button"
                          onClick={() => setFacultySearchTerm('')}
                          style={{
                            position: 'absolute',
                            right: '8px',
                            top: '50%',
                            transform: 'translateY(-50%)',
                            background: 'none',
                            border: 'none',
                            color: 'var(--text-muted)',
                            cursor: 'pointer',
                          }}
                        >
                          <X size={13} />
                        </button>
                      )}
                    </div>

                    <select
                      className="form-select"
                      value={facultyDeptFilter}
                      onChange={(e) => setFacultyDeptFilter(e.target.value)}
                      style={{ fontSize: '0.8rem' }}
                    >
                      <option value="all">All Departments ({allFaculty.length} Faculty)</option>
                      {departments.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Department Alignment Helper Badge */}
                  {courseDept && (
                    <div
                      style={{
                        fontSize: '0.75rem',
                        color: '#047857',
                        background: '#ecfdf5',
                        padding: '0.35rem 0.65rem',
                        borderRadius: '6px',
                        border: '1px solid #a7f3d0',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.4rem',
                      }}
                    >
                      <Building size={13} />
                      <span>
                        Course Discipline: <strong>{courseDept.name}</strong> &bull; Eligible faculty from this department are prioritized.
                      </span>
                    </div>
                  )}

                  {/* Searchable Faculty List */}
                  <div>
                    <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.4rem' }}>
                      Select Faculty Member ({filteredFacultyForAssignment.length} Available):
                    </label>

                    <div
                      style={{
                        maxHeight: '260px',
                        overflowY: 'auto',
                        border: '1px solid var(--border-color)',
                        borderRadius: '10px',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '0.4rem',
                        padding: '0.4rem',
                        background: 'var(--bg-subtle, rgba(0,0,0,0.02))',
                      }}
                    >
                      {filteredFacultyForAssignment.length === 0 ? (
                        <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)' }}>
                          <Users size={28} color="var(--border-color)" style={{ marginBottom: '0.4rem' }} />
                          <div style={{ fontWeight: 600, fontSize: '0.85rem' }}>
                            No faculty members found matching "{facultySearchTerm}"
                          </div>
                          <p style={{ fontSize: '0.75rem', margin: '0.2rem 0 0 0' }}>
                            Try adjusting your search keywords or switching to "All Departments".
                          </p>
                        </div>
                      ) : (
                        filteredFacultyForAssignment.map((fac) => {
                          const isSelected = selectedFacultyId === fac.id;
                          const isCurrent = (assignFacultyCourse.instructors?.[0] || 'u-004') === fac.id;
                          const isDeptMatch = assignFacultyCourse.departmentId === fac.departmentId;
                          const isInactive = fac.status !== 'active';
                          const facCode = fac.rollNo || `FAC-${fac.id.toUpperCase()}`;
                          const deptName = departments.find((d) => d.id === fac.departmentId)?.name || 'Academic Division';

                          return (
                            <div
                              key={fac.id}
                              onClick={() => {
                                if (!isInactive) {
                                  setSelectedFacultyId(fac.id);
                                }
                              }}
                              style={{
                                padding: '0.65rem 0.85rem',
                                borderRadius: '8px',
                                border: isSelected
                                  ? '2px solid var(--primary)'
                                  : '1px solid var(--border-color)',
                                background: isSelected
                                  ? 'rgba(99, 102, 241, 0.08)'
                                  : isInactive
                                    ? 'rgba(0, 0, 0, 0.02)'
                                    : 'var(--card-bg)',
                                cursor: isInactive ? 'not-allowed' : 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                transition: 'all 0.15s ease',
                              }}
                            >
                              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                                <input
                                  type="radio"
                                  name="selectedFaculty"
                                  checked={isSelected}
                                  disabled={isInactive}
                                  onChange={() => setSelectedFacultyId(fac.id)}
                                  style={{ cursor: isInactive ? 'not-allowed' : 'pointer' }}
                                />

                                <div
                                  style={{
                                    width: '32px',
                                    height: '32px',
                                    borderRadius: '50%',
                                    background: isSelected ? 'var(--primary)' : 'var(--primary-light, #e0e7ff)',
                                    color: isSelected ? '#ffffff' : 'var(--primary)',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    fontWeight: 700,
                                    fontSize: '0.8rem',
                                    flexShrink: 0,
                                  }}
                                >
                                  {fac.firstName?.charAt(0) || fac.displayName?.charAt(0) || 'F'}
                                </div>

                                <div>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                                    <span style={{ fontWeight: 700, fontSize: '0.85rem', color: 'var(--text-primary)' }}>
                                      {fac.displayName || `${fac.firstName} ${fac.lastName}`}
                                    </span>
                                    <span
                                      style={{
                                        fontFamily: 'monospace',
                                        fontSize: '0.68rem',
                                        fontWeight: 700,
                                        padding: '0.1rem 0.35rem',
                                        borderRadius: '4px',
                                        background: 'var(--bg-subtle, rgba(0,0,0,0.06))',
                                        color: 'var(--text-secondary)',
                                      }}
                                    >
                                      {facCode}
                                    </span>
                                  </div>

                                  <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', marginTop: '0.1rem' }}>
                                    <span>{fac.email}</span>
                                    <span style={{ margin: '0 0.3rem', color: 'var(--text-muted)' }}>&bull;</span>
                                    <strong>{deptName}</strong>
                                  </div>

                                  {fac.specialization && (
                                    <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', marginTop: '0.1rem' }}>
                                      {fac.specialization}
                                    </div>
                                  )}
                                </div>
                              </div>

                              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '0.25rem' }}>
                                {isCurrent && (
                                  <span
                                    style={{
                                      fontSize: '0.68rem',
                                      fontWeight: 700,
                                      padding: '0.15rem 0.45rem',
                                      borderRadius: '4px',
                                      background: '#dbeafe',
                                      color: '#1d4ed8',
                                    }}
                                  >
                                    Appointed
                                  </span>
                                )}

                                {isDeptMatch && (
                                  <span
                                    style={{
                                      fontSize: '0.68rem',
                                      fontWeight: 700,
                                      padding: '0.15rem 0.45rem',
                                      borderRadius: '4px',
                                      background: '#ecfdf5',
                                      color: '#059669',
                                    }}
                                  >
                                    Dept Match
                                  </span>
                                )}

                                {isInactive && (
                                  <span
                                    style={{
                                      fontSize: '0.68rem',
                                      fontWeight: 700,
                                      padding: '0.15rem 0.45rem',
                                      borderRadius: '4px',
                                      background: '#fef2f2',
                                      color: '#dc2626',
                                    }}
                                  >
                                    Suspended
                                  </span>
                                )}
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>

                  <div
                    style={{
                      background: 'var(--bg-input)',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: 'var(--radius-md)',
                      padding: '10px 12px',
                      fontSize: '0.75rem',
                      color: 'var(--text-muted)',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.5rem',
                    }}
                  >
                    <ShieldCheck size={16} color="var(--primary)" />
                    <span>
                      <strong>Governance Policy:</strong> Appointed Lead Faculty hold primary academic responsibility for course syllabus authoring, live lectures, student assessment, and final grading.
                    </span>
                  </div>
                </div>

                <div className="modal-footer" style={{ padding: '1rem 1.5rem', borderTop: '1px solid var(--border-color)', display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => setAssignFacultyCourse(null)}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="btn btn-primary"
                    disabled={isSelectedSameAsCurrent || isSelectedInactive || !selectedFacultyId}
                  >
                    Confirm Lead Faculty Assignment
                  </button>
                </div>
              </form>
            </div>
          </div>
        );
      })()}

      {/* Enrolled Students Roster Modal */}
      {rosterCourse && (
        <div className="modal-overlay" onClick={() => setRosterCourse(null)}>
          <div className="modal-card" style={{ maxWidth: '640px' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h3 style={{ fontSize: '1.15rem', margin: 0 }}>Enrolled Students &bull; {rosterCourse.title}</h3>
                <p className="text-muted text-xs">{dynamicRoster.length} Total Enrolled Learners &bull; Authorized Class Roster</p>
              </div>
              <button onClick={() => setRosterCourse(null)} style={{ color: 'var(--text-muted)' }}>
                <X size={20} />
              </button>
            </div>

            <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {dynamicRoster.length > 0 && (
                <div style={{ position: 'relative' }}>
                  <Search size={14} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                  <input
                    type="text"
                    placeholder="Search enrolled students by name, email, or cohort..."
                    value={rosterSearchTerm}
                    onChange={(e) => setRosterSearchTerm(e.target.value)}
                    className="form-input"
                    style={{ paddingLeft: '32px', fontSize: '0.82rem', padding: '6px 32px' }}
                  />
                  {rosterSearchTerm && (
                    <button
                      type="button"
                      onClick={() => setRosterSearchTerm('')}
                      style={{
                        position: 'absolute',
                        right: '10px',
                        top: '50%',
                        transform: 'translateY(-50%)',
                        background: 'none',
                        border: 'none',
                        color: 'var(--text-muted)',
                        cursor: 'pointer'
                      }}
                    >
                      <X size={13} />
                    </button>
                  )}
                </div>
              )}

              {dynamicRoster.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '28px 16px' }}>
                  <Users size={36} style={{ color: 'var(--text-muted)', margin: '0 auto 10px', opacity: 0.7 }} />
                  <h4 style={{ fontSize: '1rem', margin: '0 0 6px', fontWeight: 700 }}>No Enrolled Students Yet</h4>
                  <p className="text-secondary text-xs" style={{ maxWidth: '380px', margin: '0 auto 16px', lineHeight: 1.5 }}>
                    This course currently has no active student enrollments. Use the student assignment tool to assign learners from your authorized cohorts.
                  </p>
                  <Link
                    to={`/courses/${rosterCourse.id}/assign-students`}
                    className="btn btn-primary btn-sm"
                    onClick={() => setRosterCourse(null)}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                  >
                    <UserPlus size={14} /> Assign Students to Course
                  </Link>
                </div>
              ) : filteredCourseRoster.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '24px 16px' }}>
                  <p className="text-secondary text-sm" style={{ margin: 0 }}>
                    No enrolled students matched "{rosterSearchTerm}".
                  </p>
                </div>
              ) : (
                <div className="table-container" style={{ maxHeight: '280px', overflowY: 'auto' }}>
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Student</th>
                        <th>Class / Cohort</th>
                        <th>Progress</th>
                        <th>Attendance</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredCourseRoster.map((st: RosterMember) => (
                        <tr key={st.id}>
                          <td>
                            <div style={{ fontWeight: 600 }}>{st.name}</div>
                            <div className="text-muted text-xs">{st.email}</div>
                          </td>
                          <td>
                            <span className="badge badge-secondary">{st.cohort}</span>
                          </td>
                          <td>
                            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', marginBottom: '2px' }}>
                              <span>{st.progress}%</span>
                            </div>
                            <div className="progress-bar-bg" style={{ height: '5px' }}>
                              <div className="progress-bar-fill" style={{ width: `${st.progress}%` }} />
                            </div>
                          </td>
                          <td>
                            <span style={{ fontWeight: 700, color: 'var(--success)', fontSize: '0.8rem' }}>{st.attendance}</span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={() => setRosterCourse(null)}>Close</button>
            </div>
          </div>
        </div>
      )}

      {/* Share Course Modal */}
      <ShareCourseModal
        course={shareModalCourse}
        isOpen={Boolean(shareModalCourse)}
        onClose={() => setShareModalCourse(null)}
      />

      {/* Change Course Status Modal */}
      {statusModalCourse && (() => {
        const validTransitions = getValidStatusTransitions(statusModalCourse.status);
        const publishingErrors = targetStatus === 'published' ? getPublishingValidationErrors(statusModalCourse) : [];
        const isPublishBlocked = targetStatus === 'published' && publishingErrors.length > 0;

        return (
          <div className="modal-overlay" onClick={() => setStatusModalCourse(null)}>
            <div
              className="modal-card"
              style={{ maxWidth: '540px', width: '100%' }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="modal-header">
                <div>
                  <h3 style={{ fontSize: '1.15rem', fontWeight: 800, margin: 0, color: 'var(--text-main)' }}>
                    Change Course Status
                  </h3>
                  <p className="text-muted text-xs" style={{ margin: '4px 0 0 0' }}>
                    {statusModalCourse.title} &bull; {statusModalCourse.category}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setStatusModalCourse(null)}
                  style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}
                >
                  <X size={20} />
                </button>
              </div>

              <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '16px', padding: '1.25rem 1.5rem' }}>
                {/* Current Status banner */}
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '10px 14px',
                    background: 'var(--bg-subtle, rgba(255,255,255,0.03))',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: 'var(--radius-md)'
                  }}
                >
                  <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                    Current Lifecycle State:
                  </div>
                  <span
                    className={`badge badge-${statusModalCourse.status === 'published'
                      ? 'active'
                      : statusModalCourse.status === 'in_review'
                        ? 'warning'
                        : statusModalCourse.status === 'archived'
                          ? 'danger'
                          : 'draft'
                      }`}
                    style={{ fontWeight: 700, textTransform: 'capitalize' }}
                  >
                    {statusModalCourse.status.replace('_', ' ')}
                  </span>
                </div>

                {/* Available Transitions */}
                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '8px' }}>
                    Select Target Status:
                  </label>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {validTransitions.map((item) => {
                      const isSelected = targetStatus === item.status;
                      return (
                        <div
                          key={item.status}
                          onClick={() => setTargetStatus(item.status)}
                          style={{
                            padding: '10px 14px',
                            borderRadius: 'var(--radius-md)',
                            border: isSelected ? '2px solid var(--primary)' : '1px solid var(--border-subtle)',
                            background: isSelected ? 'rgba(99, 102, 241, 0.08)' : 'var(--bg-card)',
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            transition: 'all 0.15s ease'
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                            <input
                              type="radio"
                              name="targetStatus"
                              checked={isSelected}
                              onChange={() => setTargetStatus(item.status)}
                              style={{ cursor: 'pointer' }}
                            />
                            <div>
                              <div style={{ fontWeight: 700, fontSize: '0.85rem', color: 'var(--text-main)', textTransform: 'capitalize' }}>
                                {item.label}
                              </div>
                              <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                                {item.desc}
                              </div>
                            </div>
                          </div>
                          <span
                            className={`badge badge-${item.status === 'published'
                              ? 'active'
                              : item.status === 'in_review'
                                ? 'warning'
                                : item.status === 'archived'
                                  ? 'danger'
                                  : 'draft'
                              }`}
                            style={{ fontSize: '0.7rem' }}
                          >
                            {item.status}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Validation warnings for publishing */}
                {targetStatus === 'published' && isPublishBlocked && (
                  <div
                    style={{
                      padding: '12px 14px',
                      background: 'rgba(239, 68, 68, 0.08)',
                      border: '1px solid rgba(239, 68, 68, 0.3)',
                      borderRadius: 'var(--radius-md)',
                      fontSize: '0.78rem',
                      color: 'var(--danger)'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 700, marginBottom: '6px' }}>
                      <AlertCircle size={16} /> Cannot publish course yet:
                    </div>
                    <ul style={{ margin: 0, paddingLeft: '18px', display: 'flex', flexDirection: 'column', gap: '3px' }}>
                      {publishingErrors.map((err, i) => (
                        <li key={i}>{err}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Success checkmark if publishing criteria met */}
                {targetStatus === 'published' && !isPublishBlocked && (
                  <div
                    style={{
                      padding: '10px 14px',
                      background: 'rgba(16, 185, 129, 0.08)',
                      border: '1px solid rgba(16, 185, 129, 0.3)',
                      borderRadius: 'var(--radius-md)',
                      fontSize: '0.78rem',
                      color: 'var(--success)',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px'
                    }}
                  >
                    <CheckCircle2 size={16} />
                    <span>Course curriculum meets all requirements for publication in the student catalog.</span>
                  </div>
                )}

                {/* Confirmation note for archiving */}
                {targetStatus === 'archived' && (
                  <div
                    style={{
                      padding: '10px 14px',
                      background: 'rgba(245, 158, 11, 0.08)',
                      border: '1px solid rgba(245, 158, 11, 0.3)',
                      borderRadius: 'var(--radius-md)',
                      fontSize: '0.78rem',
                      color: '#d97706',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px'
                    }}
                  >
                    <AlertTriangle size={16} />
                    <span>Archiving will hide this course from new enrollments. Existing enrolled learners will retain access to historical materials.</span>
                  </div>
                )}
              </div>

              <div className="modal-footer" style={{ padding: '1rem 1.5rem', borderTop: '1px solid var(--border-subtle)', display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setStatusModalCourse(null)}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={isPublishBlocked || targetStatus === statusModalCourse.status}
                  onClick={handleConfirmStatusChange}
                >
                  Update Status
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Delete Course Confirmation Modal */}
      {deleteModalCourse && (
        <div className="modal-overlay" onClick={() => setDeleteModalCourse(null)}>
          <div
            className="modal-card"
            style={{ maxWidth: '480px', width: '100%' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header danger">
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div
                  style={{
                    width: '38px',
                    height: '38px',
                    borderRadius: '8px',
                    background: 'rgba(255, 255, 255, 0.2)',
                    color: '#FFFFFF',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center'
                  }}
                >
                  <AlertTriangle size={20} />
                </div>
                <div>
                  <h3 style={{ fontSize: '1.15rem', fontWeight: 800, margin: 0, color: '#FFFFFF' }}>
                    Delete Course
                  </h3>
                  <p style={{ margin: '2px 0 0 0', color: 'rgba(255, 255, 255, 0.85)', fontSize: '0.8rem' }}>
                    Permanent Curriculum Removal
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDeleteModalCourse(null)}
                style={{ background: 'none', border: 'none', color: 'rgba(255, 255, 255, 0.85)', cursor: 'pointer', padding: '4px' }}
                title="Close"
              >
                <X size={20} />
              </button>
            </div>

            <div className="modal-body" style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '16px', background: 'var(--bg-card)', color: 'var(--text-main)' }}>
              <p style={{ margin: 0, fontSize: '0.94rem', lineHeight: 1.6, color: 'var(--text-main)' }}>
                Are you sure you want to permanently delete <strong style={{ color: 'var(--text-main)', fontWeight: 700 }}>"{deleteModalCourse.title}"</strong>?
              </p>

              {(deleteModalCourse.enrolledLearners || 0) > 0 ? (
                <div
                  style={{
                    padding: '14px 16px',
                    background: 'rgba(225, 29, 72, 0.1)',
                    border: '1px solid rgba(225, 29, 72, 0.35)',
                    borderRadius: '10px',
                    fontSize: '0.86rem',
                    color: 'var(--danger, #BE123C)',
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: '12px'
                  }}
                >
                  <AlertCircle size={20} style={{ flexShrink: 0, marginTop: '2px', color: 'var(--danger, #E11D48)' }} />
                  <div>
                    <div style={{ fontWeight: 700, marginBottom: '6px', color: 'var(--danger, #9F1239)', fontSize: '0.92rem' }}>
                      Active Enrolled Learners Impact ({deleteModalCourse.enrolledLearners} Students)
                    </div>
                    <div style={{ lineHeight: 1.55, color: 'var(--text-main)' }}>
                      {isFaculty ? (
                        <>
                          <strong>Deletion Blocked by Enrollment Rules:</strong> This course has active enrolled learners. Deletion is restricted to prevent silent destruction of learner progress, assessment attempts, and certificates. Please <strong>Archive</strong> this course instead to safeguard student records while retiring new enrollments.
                        </>
                      ) : (
                        <>
                          This course has <strong>{deleteModalCourse.enrolledLearners} active enrolled students</strong>. Deleting will permanently remove syllabus modules, lesson content, and submitted assessments. To preserve learner records while retiring the course from new enrollments, choose <strong>Archive Instead</strong>.
                        </>
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                <div
                  style={{
                    padding: '12px 16px',
                    background: 'rgba(16, 185, 129, 0.12)',
                    border: '1px solid rgba(16, 185, 129, 0.35)',
                    borderRadius: '10px',
                    fontSize: '0.86rem',
                    color: 'var(--success, #047857)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '10px'
                  }}
                >
                  <CheckCircle2 size={18} style={{ color: 'var(--success, #10B981)', flexShrink: 0 }} />
                  <span style={{ color: 'var(--text-main)' }}>This course has 0 enrolled learners. Deletion is safe and will not impact student records.</span>
                </div>
              )}

              <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                This action will permanently delete all curriculum modules, lessons, and configuration. This cannot be undone.
              </p>
            </div>

            <div className="modal-footer" style={{ padding: '1rem 1.5rem', borderTop: '1px solid var(--border-subtle)', background: 'var(--bg-input)', display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setDeleteModalCourse(null)}
                style={{
                  background: 'var(--bg-card)',
                  border: '1px solid var(--border-subtle)',
                  color: 'var(--text-main)',
                  borderRadius: '8px',
                  padding: '9px 20px',
                  fontWeight: 600,
                  fontSize: '0.88rem'
                }}
              >
                Cancel
              </button>
              {deleteModalCourse.status !== 'archived' && (
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => {
                    const id = deleteModalCourse.id;
                    setDeleteModalCourse(null);
                    handleArchive(id);
                  }}
                  style={{
                    background: 'var(--bg-card)',
                    border: '1px solid var(--border-subtle)',
                    color: 'var(--text-main)',
                    borderRadius: '8px',
                    padding: '9px 20px',
                    fontWeight: 600,
                    fontSize: '0.88rem'
                  }}
                >
                  Archive Instead
                </button>
              )}
              <button
                type="button"
                className="btn btn-danger"
                disabled={isFaculty && (deleteModalCourse.enrolledLearners || 0) > 0}
                style={{
                  background: isFaculty && (deleteModalCourse.enrolledLearners || 0) > 0 ? '#334155' : 'linear-gradient(135deg, #E11D48 0%, #DB2777 100%)',
                  border: 'none',
                  color: '#FFFFFF',
                  borderRadius: '8px',
                  padding: '9px 22px',
                  fontWeight: 700,
                  fontSize: '0.88rem',
                  cursor: isFaculty && (deleteModalCourse.enrolledLearners || 0) > 0 ? 'not-allowed' : 'pointer',
                  boxShadow: '0 4px 14px rgba(225, 29, 72, 0.35)'
                }}
                onClick={handleConfirmDelete}
                title={isFaculty && (deleteModalCourse.enrolledLearners || 0) > 0 ? 'Deletion blocked: Course has active enrolled learners. Please archive instead.' : undefined}
              >
                Delete Course
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Archive Course Confirmation Modal */}
      <ConfirmationModal
        isOpen={Boolean(archiveModalCourse)}
        title="Archive Course"
        message={`Are you sure you want to archive "${archiveModalCourse?.title}"? It will be hidden from new student enrollments.`}
        confirmLabel="Archive Course"
        cancelLabel="Cancel"
        isDestructive={true}
        onConfirm={() => {
          if (archiveModalCourse) {
            updateCourseStatus(archiveModalCourse.id, 'archived');
            showNotice('Course moved to archived state.');
            setArchiveModalCourse(null);
          }
        }}
        onCancel={() => setArchiveModalCourse(null)}
      />

      {/* Student Course Enrollment Confirmation Popup Modal */}
      {enrollingCourse && (
        <div className="modal-overlay" onClick={() => !isSubmittingEnrollment && setEnrollingCourse(null)}>
          <div
            className="modal-card"
            style={{ maxWidth: '560px', width: '100%', borderRadius: '16px', overflow: 'hidden' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="modal-header"
              style={{
                background: 'linear-gradient(135deg, rgba(99, 102, 241, 0.12) 0%, rgba(168, 85, 247, 0.08) 100%)',
                borderBottom: '1px solid var(--border-subtle)',
                padding: '1.25rem 1.5rem',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div
                  style={{
                    width: '42px',
                    height: '42px',
                    borderRadius: '12px',
                    background: 'linear-gradient(135deg, var(--primary) 0%, var(--accent-purple, #a855f7) 100%)',
                    color: '#FFFFFF',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    boxShadow: '0 4px 14px rgba(99, 102, 241, 0.35)'
                  }}
                >
                  <GraduationCap size={22} />
                </div>
                <div>
                  <h3 style={{ fontSize: '1.18rem', fontWeight: 800, margin: 0, color: 'var(--text-primary)' }}>
                    Course Enrollment Confirmation
                  </h3>
                  <p className="text-muted text-xs" style={{ margin: '2px 0 0 0' }}>
                    Confirm your registration to unlock curriculum, lessons, and live sessions
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={isSubmittingEnrollment}
                onClick={() => setEnrollingCourse(null)}
                style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: isSubmittingEnrollment ? 'not-allowed' : 'pointer' }}
              >
                <X size={20} />
              </button>
            </div>

            <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '16px', padding: '1.25rem 1.5rem' }}>
              {/* Course Card Preview */}
              <div
                style={{
                  background: 'var(--bg-subtle, rgba(255,255,255,0.03))',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: '12px',
                  padding: '16px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '6px' }}>
                  <span
                    style={{
                      fontSize: '0.72rem',
                      fontWeight: 700,
                      textTransform: 'uppercase',
                      padding: '3px 8px',
                      borderRadius: '6px',
                      background: 'rgba(99, 102, 241, 0.15)',
                      color: 'var(--primary-light, #818cf8)'
                    }}
                  >
                    {enrollingCourse.category || 'General'}
                  </span>
                  <span
                    style={{
                      fontSize: '0.72rem',
                      fontWeight: 700,
                      padding: '3px 8px',
                      borderRadius: '6px',
                      background: 'rgba(16, 185, 129, 0.15)',
                      color: '#34d399'
                    }}
                  >
                    Open For Enrollment
                  </span>
                </div>

                <h4 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                  {enrollingCourse.title}
                </h4>

                {enrollingCourse.description && (
                  <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                    {enrollingCourse.shortDescription || enrollingCourse.description}
                  </p>
                )}

                <div style={{ display: 'flex', gap: '14px', flexWrap: 'wrap', paddingTop: '8px', borderTop: '1px solid var(--border-subtle)', fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                    <Clock size={14} color="var(--primary)" /> {enrollingCourse.durationHours || 40} hrs curriculum
                  </span>
                  <span style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                    <Layers size={14} color="var(--primary)" /> {enrollingCourse.modules?.length || 2} Modules
                  </span>
                  <span style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                    <BookOpen size={14} color="var(--primary)" /> {(enrollingCourse.modules?.reduce((acc, m) => acc + (m.lessons?.length || 0), 0) || 3)} Lessons
                  </span>
                </div>
              </div>

              {/* Benefits Checklist */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '0.82rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', color: 'var(--text-secondary)' }}>
                  <CheckCircle2 size={16} color="#10B981" style={{ flexShrink: 0 }} />
                  <span><strong>Instant Full Access:</strong> Unrestricted access to all syllabus lessons, code repositories, and recorded media.</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', color: 'var(--text-secondary)' }}>
                  <CheckCircle2 size={16} color="#10B981" style={{ flexShrink: 0 }} />
                  <span><strong>Real-Time Schedule Sync:</strong> Classes and assessments will immediately reflect in your Personal Timetable.</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', color: 'var(--text-secondary)' }}>
                  <CheckCircle2 size={16} color="#10B981" style={{ flexShrink: 0 }} />
                  <span><strong>Verifiable Certificate:</strong> Complete 100% of lessons to receive an authenticated digital credential.</span>
                </div>
              </div>

              {/* Database Record Badge */}
              <div
                style={{
                  padding: '10px 14px',
                  background: 'rgba(59, 130, 246, 0.08)',
                  border: '1px solid rgba(59, 130, 246, 0.25)',
                  borderRadius: '10px',
                  fontSize: '0.78rem',
                  color: '#60a5fa',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px'
                }}
              >
                <Info size={16} style={{ flexShrink: 0 }} />
                <span>Enrolling will write your permanent academic record to the PostgreSQL database for <strong>{user?.displayName || 'Alex Thompson'}</strong> ({user?.email || 'student@lms.demo'}).</span>
              </div>

              {enrollmentError && (
                <div
                  style={{
                    padding: '10px 14px',
                    background: 'rgba(239, 68, 68, 0.1)',
                    border: '1px solid rgba(239, 68, 68, 0.3)',
                    borderRadius: '10px',
                    fontSize: '0.82rem',
                    color: '#ef4444',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px'
                  }}
                >
                  <AlertCircle size={16} style={{ flexShrink: 0 }} />
                  <span>{enrollmentError}</span>
                </div>
              )}
            </div>

            <div className="modal-footer" style={{ padding: '1rem 1.5rem', borderTop: '1px solid var(--border-subtle)', display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button
                type="button"
                disabled={isSubmittingEnrollment}
                className="btn btn-secondary"
                onClick={() => setEnrollingCourse(null)}
                style={{ padding: '9px 18px' }}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isSubmittingEnrollment}
                className="btn btn-primary"
                onClick={handleConfirmEnroll}
                style={{
                  padding: '9px 24px',
                  fontWeight: 700,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '8px',
                  background: 'linear-gradient(135deg, var(--primary) 0%, var(--accent-purple, #a855f7) 100%)',
                  boxShadow: '0 4px 14px rgba(99, 102, 241, 0.35)',
                  cursor: isSubmittingEnrollment ? 'not-allowed' : 'pointer'
                }}
              >
                {isSubmittingEnrollment ? (
                  <>
                    <Loader2 size={16} className="animate-spin" /> Enrolling into Database...
                  </>
                ) : (
                  <>
                    <CheckCircle2 size={16} /> Confirm & Enroll Now
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Student Course Enrollment Success Popup Modal */}
      {enrolledSuccessCourse && (
        <div className="modal-overlay" onClick={() => setEnrolledSuccessCourse(null)}>
          <div
            className="modal-card"
            style={{ maxWidth: '520px', width: '100%', borderRadius: '16px', overflow: 'hidden', textAlign: 'center' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ padding: '2rem 1.5rem 1.5rem 1.5rem', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
              {/* Celebration Icon */}
              <div
                style={{
                  width: '64px',
                  height: '64px',
                  borderRadius: '50%',
                  background: 'linear-gradient(135deg, rgba(16, 185, 129, 0.2) 0%, rgba(5, 150, 105, 0.28) 100%)',
                  border: '2px solid rgba(16, 185, 129, 0.5)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#10B981',
                  marginBottom: '1rem',
                  boxShadow: '0 0 24px rgba(16, 185, 129, 0.35)'
                }}
              >
                <Sparkles size={32} />
              </div>

              <h3 style={{ fontSize: '1.35rem', fontWeight: 800, margin: '0 0 6px 0', color: 'var(--text-primary)' }}>
                🎉 Enrollment Confirmed!
              </h3>
              <p style={{ margin: '0 0 18px 0', color: 'var(--text-secondary)', fontSize: '0.92rem', lineHeight: 1.5 }}>
                You have successfully enrolled in <strong style={{ color: 'var(--text-primary)' }}>"{enrolledSuccessCourse.title}"</strong>.
              </p>

              {/* Database Sync Status Box */}
              <div
                style={{
                  width: '100%',
                  background: 'rgba(16, 185, 129, 0.08)',
                  border: '1px solid rgba(16, 185, 129, 0.28)',
                  borderRadius: '12px',
                  padding: '14px 16px',
                  textAlign: 'left',
                  marginBottom: '20px',
                  fontSize: '0.82rem'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#10B981', fontWeight: 700, marginBottom: '6px' }}>
                  <CheckCircle2 size={16} /> Saved to Database & Synchronized
                </div>
                <div style={{ color: 'var(--text-secondary)', lineHeight: 1.55 }}>
                  Your enrollment is recorded in PostgreSQL. The course is now active on your <strong>Student Dashboard</strong>, your <strong>My Learning</strong> catalog, and the <strong>Faculty Class Roster</strong>.
                </div>
              </div>

              {/* Action Buttons */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', width: '100%' }}>
                <Link
                  to={`/course-player/${enrolledSuccessCourse.id}`}
                  className="btn btn-primary"
                  style={{
                    justifyContent: 'center',
                    padding: '12px',
                    fontSize: '0.95rem',
                    fontWeight: 700,
                    gap: '8px',
                    background: 'linear-gradient(135deg, var(--primary) 0%, var(--accent-purple, #a855f7) 100%)',
                    boxShadow: '0 4px 16px rgba(99, 102, 241, 0.35)'
                  }}
                >
                  <Play size={16} /> Start Course Now &rarr;
                </Link>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                  <Link
                    to="/my-learning"
                    className="btn btn-secondary"
                    style={{ justifyContent: 'center', padding: '10px', fontSize: '0.86rem', gap: '6px' }}
                  >
                    <BookOpen size={15} /> My Learning
                  </Link>

                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => setEnrolledSuccessCourse(null)}
                    style={{ justifyContent: 'center', padding: '10px', fontSize: '0.86rem' }}
                  >
                    Browse More
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export const CoursesPage: React.FC = () => {
  return <CoursesManagementPage />;
};
