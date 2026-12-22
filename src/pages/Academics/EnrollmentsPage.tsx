import React, { useState, useEffect, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useCourseStore } from '../../lib/courseStore';
import { useCohortStore } from '../../lib/cohortStore';
import { useDepartmentStore } from '../../lib/departmentStore';
import { usePeopleStore } from '../../lib/peopleStore';
import { Enrollment } from '../../types';
import { BackToCoursesButton } from '../../components/BackToCoursesButton';
import {
  Route, Plus, Search, Filter, CheckCircle2, Clock,
  BookOpen, Users, AlertCircle, X, ArrowRight, UserCheck
} from 'lucide-react';
import { useTranslation } from 'react-i18next';

interface ExtendedEnrollment extends Omit<Enrollment, 'progress'> {
  studentName?: string;
  studentEmail?: string;
  courseTitle?: string;
  cohortName?: string;
  departmentName?: string;
  progressPercent: number;
  progress?: number;
  completedLessons?: string[];
  updatedAt?: string;
}

export const EnrollmentsPage: React.FC = () => {
  const { t: _ts } = useTranslation('screens');
  const {
    courses,
    fetchCourses,
    adminEnrollments,
    fetchAdminEnrollments,
    enrollments: storeEnrollments,
    assignStudentsToCourse,
  } = useCourseStore();
  const { cohorts, fetchCohorts } = useCohortStore();
  const { departments, fetchDepartments } = useDepartmentStore();
  const { users, fetchPeople, getStudents } = usePeopleStore();
  
  useEffect(() => {
    fetchCourses();
    fetchCohorts();
    fetchPeople();
    fetchDepartments();
    fetchAdminEnrollments().then((items) => {
      if (items && items.length > 0) {
        const mapped: ExtendedEnrollment[] = items.map((ae: any) => ({
          id: ae.id,
          userId: ae.userId,
          studentName: ae.studentName || 'Student',
          studentEmail: ae.studentEmail || 'student@lms.demo',
          courseId: ae.courseId,
          courseTitle: ae.courseTitle || 'Enrolled Course',
          cohortName: ae.cohortName || 'Standard Track',
          departmentName: ae.departmentName || 'Computer Science & Engineering',
          status: ae.status || 'active',
          progressPercent: ae.progress || 0,
          enrolledAt: ae.enrolledAt || new Date().toISOString(),
        }));
        setEnrollments(mapped);
      }
    });
  }, []);

  const [searchParams] = useSearchParams();
  const initialCourse = searchParams.get('courseId') || searchParams.get('course') || 'all';

  const [enrollments, setEnrollments] = useState<ExtendedEnrollment[]>([]);
  const [search, setSearch] = useState('');
  const [courseFilter, setCourseFilter] = useState(initialCourse);
  const [statusFilter, setStatusFilter] = useState('all');
  const [isEnrollModalOpen, setIsEnrollModalOpen] = useState(false);
  const [selectedEnrollment, setSelectedEnrollment] = useState<ExtendedEnrollment | null>(null);

  useEffect(() => {
    const cParam = searchParams.get('courseId') || searchParams.get('course');
    if (cParam) {
      setCourseFilter(cParam);
    }
  }, [searchParams]);

  useEffect(() => {
    if (adminEnrollments && adminEnrollments.length > 0) {
      const mapped: ExtendedEnrollment[] = adminEnrollments.map((ae: any) => ({
        id: ae.id,
        userId: ae.userId,
        studentName: ae.studentName || 'Student',
        studentEmail: ae.studentEmail || 'student@lms.demo',
        courseId: ae.courseId,
        courseTitle: ae.courseTitle || 'Enrolled Course',
        cohortName: ae.cohortName || 'Standard Track',
        departmentName: ae.departmentName || 'Computer Science & Engineering',
        status: ae.status || 'active',
        progressPercent: ae.progress || 0,
        enrolledAt: ae.enrolledAt || new Date().toISOString(),
      }));
      setEnrollments(mapped);
      return;
    }

    const allStudents = getStudents();

    const mappedEnrollments: ExtendedEnrollment[] = storeEnrollments.map((se) => {
      const student =
        allStudents.find((s) => s.id === se.userId) ||
        users.find((u) => u.id === se.userId);
      const course = courses.find((c) => c.id === se.courseId);
      const cohort = cohorts.find((c) => c.id === se.cohortId);

      return {
        id: se.id,
        userId: se.userId,
        studentName:
          student?.displayName || (student ? `${student.firstName || ''} ${student.lastName || ''}`.trim() : 'Enrolled Student'),
        studentEmail: student?.email || 'student@lms.demo',
        courseId: se.courseId,
        courseTitle: course?.title || 'Enrolled Course',
        cohortName: cohort?.name || 'Standard Track',
        departmentName: 'Engineering & Technology',
        status: se.status || 'active',
        progressPercent: se.progress || 0,
        enrolledAt: se.enrolledAt || new Date().toISOString(),
      };
    });

    setEnrollments(mappedEnrollments);
  }, [adminEnrollments, storeEnrollments, courses, users, cohorts, getStudents]);

  const getStudentDepartmentName = (s: any): string => {
    if (s.department && typeof s.department === 'string') return s.department;
    if (s.departmentName && typeof s.departmentName === 'string') return s.departmentName;
    if (s.specialization && typeof s.specialization === 'string') return s.specialization;
    if (s.departmentId) {
      const dept = departments.find((d) => d.id === s.departmentId);
      if (dept) return dept.name;
    }
    return 'General Studies';
  };

  const deptOptions = React.useMemo(() => {
    const map = new Map<string, string>();
    departments.forEach((d) => {
      if (d.id && d.name) map.set(d.id, d.name);
    });
    getStudents().forEach((s: any) => {
      if (s.departmentId && !map.has(s.departmentId)) {
        const name = s.department || s.departmentName || s.departmentId;
        map.set(s.departmentId, name);
      } else if (s.department && typeof s.department === 'string') {
        const exists = Array.from(map.values()).some((v) => v.toLowerCase() === s.department.toLowerCase());
        if (!exists) {
          map.set(s.department, s.department);
        }
      }
    });
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [departments, getStudents]);

  // Form states for manual enrollment modal
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>([]);
  const [enrollDeptFilter, setEnrollDeptFilter] = useState('all');
  const [enrollStudentSearch, setEnrollStudentSearch] = useState('');
  const [selectedCourse, setSelectedCourse] = useState(courses[0]?.id || '');
  const [selectedCohort, setSelectedCohort] = useState(cohorts[0]?.name || '');
  const [enrollSuccessMessage, setEnrollSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!selectedCourse && courses.length > 0) {
      const defaultCourse = (courseFilter !== 'all' && courses.find((c) => c.id === courseFilter))
        ? courseFilter
        : courses[0].id;
      setSelectedCourse(defaultCourse);
    }
  }, [courses, courseFilter, selectedCourse]);

  useEffect(() => {
    if (!selectedCohort && cohorts.length > 0) {
      setSelectedCohort(cohorts[0].name);
    }
  }, [cohorts, selectedCohort]);

  const studentsList = getStudents();

  const filteredStudentsForEnroll = studentsList.filter((s: any) => {
    // 1. Department filter
    if (enrollDeptFilter !== 'all') {
      const sDeptName = getStudentDepartmentName(s).toLowerCase();
      const selectedDeptObj = departments.find((d) => d.id === enrollDeptFilter);
      const targetName = (selectedDeptObj?.name || enrollDeptFilter).toLowerCase();
      const matchesId = s.departmentId === enrollDeptFilter;
      const matchesName = sDeptName === targetName;
      if (!matchesId && !matchesName) return false;
    }

    // 2. Search query filter
    if (enrollStudentSearch.trim()) {
      const q = enrollStudentSearch.toLowerCase().trim();
      const name = (s.displayName || `${s.firstName || ''} ${s.lastName || ''}`).toLowerCase();
      const email = (s.email || '').toLowerCase();
      const roll = (s.rollNo || '').toLowerCase();
      const dept = getStudentDepartmentName(s).toLowerCase();
      if (!name.includes(q) && !email.includes(q) && !roll.includes(q) && !dept.includes(q)) {
        return false;
      }
    }

    return true;
  });

  const alreadyEnrolledStudentIds = useMemo(() => {
    if (!selectedCourse) return new Set<string>();
    const ids = new Set<string>();
    const normalizedCourseId = selectedCourse.toLowerCase();
    enrollments.forEach((e: any) => {
      if ((e?.courseId || '').toLowerCase() === normalizedCourseId) {
        if (e.userId) ids.add(e.userId);
        if (e.studentId) ids.add(e.studentId);
      }
    });
    (storeEnrollments || []).forEach((e: any) => {
      if ((e?.courseId || '').toLowerCase() === normalizedCourseId && e.userId) {
        ids.add(e.userId);
      }
    });
    return ids;
  }, [selectedCourse, enrollments, storeEnrollments]);

  useEffect(() => {
    setSelectedStudentIds((prev) => prev.filter((id) => !alreadyEnrolledStudentIds.has(id)));
  }, [alreadyEnrolledStudentIds]);

  const toggleStudentSelection = (studentId: string) => {
    if (alreadyEnrolledStudentIds.has(studentId)) return;
    setSelectedStudentIds((prev) =>
      prev.includes(studentId)
        ? prev.filter((id) => id !== studentId)
        : [...prev, studentId]
    );
  };

  const handleSelectAllFiltered = () => {
    const eligibleFilteredIds = filteredStudentsForEnroll
      .filter((s) => !alreadyEnrolledStudentIds.has(s.id))
      .map((s) => s.id);
    const allSelected =
      eligibleFilteredIds.length > 0 && eligibleFilteredIds.every((id) => selectedStudentIds.includes(id));
    if (allSelected) {
      setSelectedStudentIds((prev) => prev.filter((id) => !eligibleFilteredIds.includes(id)));
    } else {
      setSelectedStudentIds((prev) => Array.from(new Set([...prev, ...eligibleFilteredIds])));
    }
  };

  const openEnrollModal = () => {
    if (courseFilter !== 'all' && courses.some((c) => c.id === courseFilter)) {
      setSelectedCourse(courseFilter);
    } else if (courses.length > 0 && !selectedCourse) {
      setSelectedCourse(courses[0].id);
    }
    if (cohorts.length > 0 && !selectedCohort) {
      setSelectedCohort(cohorts[0].name);
    }
    setSelectedStudentIds([]);
    setEnrollDeptFilter('all');
    setEnrollStudentSearch('');
    setIsEnrollModalOpen(true);
  };

  const filteredEnrollments = enrollments.filter((e) => {
    const matchesSearch =
      (e.studentName || '').toLowerCase().includes(search.toLowerCase()) ||
      (e.studentEmail || '').toLowerCase().includes(search.toLowerCase()) ||
      (e.courseTitle || '').toLowerCase().includes(search.toLowerCase());
    const matchesCourse =
      courseFilter === 'all' ||
      e.courseId === courseFilter ||
      (courseFilter === 'crs-001' && e.courseId === 'c-001') ||
      (courseFilter === 'c-001' && e.courseId === 'crs-001');
    const matchesStatus = statusFilter === 'all' || e.status === statusFilter;
    return matchesSearch && matchesCourse && matchesStatus;
  });

  const handleEnrollStudent = (e: React.FormEvent) => {
    e.preventDefault();
    const eligibleIds = selectedStudentIds.filter((id) => !alreadyEnrolledStudentIds.has(id));
    if (eligibleIds.length === 0) return;

    const courseObj = courses.find((c) => c.id === selectedCourse);
    const cohortObj = cohorts.find((co) => co.name === selectedCohort || co.id === selectedCohort);
    const allStudents = getStudents();
    const studentsToEnroll = allStudents.filter((s) => eligibleIds.includes(s.id));

    if (assignStudentsToCourse && selectedCourse) {
      const result = assignStudentsToCourse(selectedCourse, eligibleIds, cohortObj?.id);
      if (result && !result.success) {
        setEnrollSuccessMessage(result.message);
        setTimeout(() => setEnrollSuccessMessage(null), 4000);
        return;
      }
    }

    const newEnrs: ExtendedEnrollment[] = studentsToEnroll.map((s, idx) => ({
      id: `enr-${Date.now()}-${idx}`,
      userId: s.id,
      studentName: s.displayName || `${s.firstName || ''} ${s.lastName || ''}`.trim() || s.email,
      studentEmail: s.email,
      courseId: selectedCourse,
      courseTitle: courseObj ? courseObj.title : 'Selected Course',
      cohortName: selectedCohort || 'Standard Track',
      departmentName: getStudentDepartmentName(s),
      status: 'active',
      progressPercent: 0,
      enrolledAt: new Date().toISOString(),
      completedLessons: [],
      updatedAt: new Date().toISOString()
    }));

    setEnrollments([...newEnrs, ...enrollments]);
    setIsEnrollModalOpen(false);
    setSelectedStudentIds([]);
    setEnrollStudentSearch('');
    setEnrollDeptFilter('all');
    setEnrollSuccessMessage(
      `Successfully enrolled ${studentsToEnroll.length} student${studentsToEnroll.length === 1 ? '' : 's'} in "${courseObj?.title || 'Course'}".`
    );
    setTimeout(() => setEnrollSuccessMessage(null), 4000);
  };

  return (
    <div>
      <div style={{ marginBottom: '16px' }}>
        <BackToCoursesButton />
      </div>

      {/* Page Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '24px', flexWrap: 'wrap', gap: '16px' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
            <span className="badge badge-primary">{_ts('academics_2e2948')}</span>
          </div>
          <h1 style={{ fontSize: '1.75rem', margin: 0 }}>{_ts('student_course_enrollments_6ec57f')}</h1>
          <p className="text-secondary text-sm">{_ts('manage_curriculum_enrollments_tr_b5e777')}</p>
        </div>

        <button className="btn btn-primary" onClick={openEnrollModal}>
          <Plus size={16} /> {_ts('enroll_student_in_course_f6fc59')}
        </button>
      </div>

      {enrollSuccessMessage && (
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
          <span>{enrollSuccessMessage}</span>
        </div>
      )}

      {/* KPI Summary Cards */}
      <div className="grid-4" style={{ marginBottom: '24px' }}>
        <div className="stat-card">
          <span className="text-muted text-xs font-semibold">{_ts('total_enrollments_be52c8')}</span>
          <div style={{ fontSize: '1.75rem', fontWeight: 800 }}>{enrollments.length}</div>
          <p className="text-muted text-xs">{_ts('across_all_academic_programs_083b2f')}</p>
        </div>
        <div className="stat-card">
          <span className="text-muted text-xs font-semibold">{_ts('active_in_progress_f4cfdb')}</span>
          <div style={{ fontSize: '1.75rem', fontWeight: 800, color: 'var(--primary)' }}>
            {enrollments.filter((e) => e.status === 'active').length}
          </div>
          <p className="text-muted text-xs">{_ts('active_curriculum_pace_811c5e')}</p>
        </div>
        <div className="stat-card">
          <span className="text-muted text-xs font-semibold">{_ts('completed_graduated_e3cb36')}</span>
          <div style={{ fontSize: '1.75rem', fontWeight: 800, color: 'var(--success)' }}>
            {enrollments.filter((e) => e.status === 'completed').length}
          </div>
          <p className="text-muted text-xs">{_ts('full_certificates_issued_8ef3b0')}</p>
        </div>
        <div className="stat-card">
          <span className="text-muted text-xs font-semibold">{_ts('average_progress_4c33a8')}</span>
          <div style={{ fontSize: '1.75rem', fontWeight: 800, color: 'var(--accent-cyan)' }}>
            {enrollments.length > 0
              ? Math.round(enrollments.reduce((sum, e) => sum + (e.progressPercent || 0), 0) / enrollments.length)
              : 0}%
          </div>
          <p className="text-muted text-xs">{_ts('curriculum_syllabus_pace_e05edf')}</p>
        </div>
      </div>

      {/* Filters Toolbar */}
      <div className="card" style={{ padding: '16px', marginBottom: '20px' }}>
        <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center' }}>
          <div style={{ position: 'relative', flex: 1, minWidth: '240px' }}>
            <Search size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
            <input
              type="text"
              placeholder={_ts('search_by_student_name_email_or__1ddae5')}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="form-input"
              style={{ paddingLeft: '38px' }}
            />
          </div>

          <div style={{ display: 'flex', gap: '8px' }}>
            <select
              className="form-select"
              value={courseFilter}
              onChange={(e) => setCourseFilter(e.target.value)}
              style={{ width: 'auto' }}
            >
              <option value="all">{_ts('all_courses_96eb58')}</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>{c.title}</option>
              ))}
            </select>

            <select
              className="form-select"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              style={{ width: 'auto' }}
            >
              <option value="all">{_ts('all_statuses_a775fc')}</option>
              <option value="active">{_ts('active_4d3d76')}</option>
              <option value="completed">{_ts('completed_07ca50')}</option>
              <option value="paused">{_ts('paused_e99180')}</option>
            </select>
          </div>

          <span className="text-muted text-xs font-semibold">{filteredEnrollments.length} {_ts('records_db231e')}</span>
        </div>
      </div>

      {/* Enrollments Table */}
      <div className="table-container">
        <table className="table">
          <thead>
            <tr>
              <th>{_ts('student_name_1f517a')}</th>
              <th>{_ts('enrolled_course_21664e')}</th>
              <th>{_ts('class_batch_807928')}</th>
              <th>{_ts('department_1d17cb')}</th>
              <th>{_ts('enrolled_date_391524')}</th>
              <th style={{ width: '180px' }}>{_ts('progress_46b5f8')}</th>
              <th>{_ts('status_ec53a8')}</th>
              <th>{_ts('action_004bf6')}</th>
            </tr>
          </thead>
          <tbody>
            {filteredEnrollments.length === 0 ? (
              <tr>
                <td colSpan={8} style={{ textAlign: 'center', padding: '48px 16px' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
                    <Users size={36} color="var(--text-muted)" style={{ marginBottom: '12px' }} />
                    <h4 style={{ fontSize: '1.1rem', margin: '0 0 6px 0' }}>{_ts('no_course_enrollments_found_10374a')}</h4>
                    <p className="text-muted text-sm" style={{ margin: '0 0 16px 0', maxWidth: '420px' }}>
                      {search || courseFilter !== 'all' || statusFilter !== 'all'
                        ? _ts('no_enrollments_match_the_selecte_c2c293')
                        : _ts('no_students_have_been_enrolled_i_7efb05')}
                    </p>
                    <button className="btn btn-primary btn-sm" onClick={() => setIsEnrollModalOpen(true)}>
                      <Plus size={14} /> {_ts('enroll_student_in_course_f6fc59')}
                    </button>
                  </div>
                </td>
              </tr>
            ) : (
            filteredEnrollments.map((enr) => (
              <tr key={enr.id}>
                <td>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <div style={{
                      width: '32px',
                      height: '32px',
                      borderRadius: '50%',
                      background: 'linear-gradient(135deg, var(--primary), var(--accent-purple))',
                      color: '#fff',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontWeight: 700,
                      fontSize: '0.75rem'
                    }}>
                      {enr.studentName?.[0] || 'S'}
                    </div>
                    <div>
                      <div style={{ fontWeight: 600, fontSize: '0.85rem' }}>{enr.studentName}</div>
                      <div className="text-muted text-xs">{enr.studentEmail}</div>
                    </div>
                  </div>
                </td>
                <td style={{ fontWeight: 600 }}>{enr.courseTitle}</td>
                <td>
                  <span className="badge badge-secondary">{enr.cohortName}</span>
                </td>
                <td className="text-muted text-xs">{enr.departmentName}</td>
                <td className="text-muted text-xs">
                  {new Date(enr.enrolledAt).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })}
                </td>
                <td>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', marginBottom: '4px' }}>
                    <span>{enr.progressPercent}%</span>
                    <span className="text-muted text-xs">{enr.progressPercent === 100 ? _ts('completed_07ca50') : _ts('in_progress_c9413d')}</span>
                  </div>
                  <div className="progress-bar-bg" style={{ height: '6px' }}>
                    <div
                      className="progress-bar-fill"
                      style={{
                        width: `${enr.progressPercent}%`,
                        background: enr.progressPercent === 100 ? 'var(--success)' : undefined
                      }}
                    />
                  </div>
                </td>
                <td>
                  <span className={`badge badge-${enr.status}`}>{enr.status}</span>
                </td>
                <td>
                  <button
                    className="btn btn-secondary btn-sm"
                    onClick={() => setSelectedEnrollment(enr)}
                  >
                    {_ts('view_details_5d5cd2')}
                  </button>
                </td>
              </tr>
            )))}
          </tbody>
        </table>
      </div>

      {/* Manual Enroll Modal */}
      {isEnrollModalOpen && (
        <div className="modal-overlay" onClick={() => setIsEnrollModalOpen(false)}>
          <div className="modal-card" style={{ maxWidth: '580px' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h3 style={{ fontSize: '1.15rem', margin: 0, fontWeight: 700 }}>{_ts('enroll_student_in_course_f6fc59')}</h3>
                <p style={{ margin: '3px 0 0', fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                  {_ts('filter_by_department_search_and__44a6e3')}
                </p>
              </div>
              <button onClick={() => setIsEnrollModalOpen(false)} style={{ color: 'var(--text-muted)', background: 'none', border: 'none', cursor: 'pointer' }}>
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleEnrollStudent}>
              <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '14px', maxHeight: '72vh', overflowY: 'auto' }}>
                {/* Student Selection Section with Department Filter & Search Bar */}
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                    <label className="form-label" style={{ margin: 0, fontWeight: 600, fontSize: '0.85rem' }}>
                      {_ts('select_student_s_7f99e9')} <span className="required">*</span>
                    </label>
                    <span style={{
                      fontSize: '0.75rem',
                      fontWeight: 600,
                      color: selectedStudentIds.length > 0 ? 'var(--accent-primary)' : 'var(--text-muted)',
                      background: selectedStudentIds.length > 0 ? 'rgba(99, 102, 241, 0.1)' : 'transparent',
                      padding: '2px 8px',
                      borderRadius: '12px'
                    }}>
                      {selectedStudentIds.length} {_ts('selected_91b442')}
                    </span>
                  </div>

                  {/* Filter & Search Bar Grid */}
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginBottom: '8px' }}>
                    {/* Department Filter */}
                    <div>
                      <label style={{ display: 'block', fontSize: '0.73rem', color: 'var(--text-muted)', marginBottom: '3px', fontWeight: 500 }}>
                        {_ts('filter_by_department_5a7e4d')}
                      </label>
                      <select
                        className="form-select text-xs"
                        value={enrollDeptFilter}
                        onChange={(e) => setEnrollDeptFilter(e.target.value)}
                        style={{
                          padding: '6px 10px',
                          fontSize: '0.8rem',
                          background: 'var(--bg-input)',
                          border: '1px solid var(--border-subtle)',
                          borderRadius: 'var(--radius-md)',
                          width: '100%',
                          color: 'var(--text-primary)',
                          cursor: 'pointer'
                        }}
                      >
                        <option value="all">{_ts('all_departments_33dee6')}{studentsList.length})</option>
                        {deptOptions.map((d) => (
                          <option key={d.id} value={d.id}>🏢 {d.name}</option>
                        ))}
                      </select>
                    </div>

                    {/* Search Bar */}
                    <div>
                      <label style={{ display: 'block', fontSize: '0.73rem', color: 'var(--text-muted)', marginBottom: '3px', fontWeight: 500 }}>
                        {_ts('search_students_cd49cf')}
                      </label>
                      <div style={{ position: 'relative' }}>
                        <Search
                          size={13}
                          style={{
                            position: 'absolute',
                            left: '9px',
                            top: '50%',
                            transform: 'translateY(-50%)',
                            color: 'var(--text-muted)',
                            pointerEvents: 'none'
                          }}
                        />
                        <input
                          type="text"
                          className="form-input text-xs"
                          placeholder={_ts('search_name_email_roll_no_5c44d6')}
                          value={enrollStudentSearch}
                          onChange={(e) => setEnrollStudentSearch(e.target.value)}
                          style={{
                            paddingLeft: '28px',
                            paddingRight: enrollStudentSearch ? '26px' : '8px',
                            paddingTop: '6px',
                            paddingBottom: '6px',
                            fontSize: '0.8rem',
                            height: '32px',
                            background: 'var(--bg-input)',
                            border: '1px solid var(--border-subtle)',
                            borderRadius: 'var(--radius-md)',
                            width: '100%',
                            color: 'var(--text-primary)'
                          }}
                        />
                        {enrollStudentSearch && (
                          <button
                            type="button"
                            onClick={() => setEnrollStudentSearch('')}
                            style={{
                              position: 'absolute',
                              right: '7px',
                              top: '50%',
                              transform: 'translateY(-50%)',
                              background: 'none',
                              border: 'none',
                              color: 'var(--text-muted)',
                              cursor: 'pointer',
                              padding: '2px',
                              display: 'flex',
                              alignItems: 'center'
                            }}
                            title={_ts('clear_search_998338')}
                          >
                            <X size={12} />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Summary row with Selection Controls */}
                  <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '2px 4px 6px',
                    fontSize: '0.73rem',
                    color: 'var(--text-muted)'
                  }}>
                    <span>
                      {_ts('showing_b4e610')} {filteredStudentsForEnroll.length} {_ts('of_8bf885')} {studentsList.length} {_ts('student_cd7350')}{studentsList.length === 1 ? '' : 's'}
                    </span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      {filteredStudentsForEnroll.length > 0 && (
                        <button
                          type="button"
                          onClick={handleSelectAllFiltered}
                          style={{
                            background: 'none',
                            border: 'none',
                            color: 'var(--accent-primary)',
                            fontSize: '0.73rem',
                            cursor: 'pointer',
                            padding: 0,
                            fontWeight: 600
                          }}
                        >
                          {(() => {
                            const eligible = filteredStudentsForEnroll.filter((s) => !alreadyEnrolledStudentIds.has(s.id));
                            return eligible.length > 0 && eligible.every((s) => selectedStudentIds.includes(s.id))
                              ? 'Deselect in View'
                              : 'Select in View';
                          })()}
                        </button>
                      )}
                      {selectedStudentIds.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setSelectedStudentIds([])}
                          style={{
                            background: 'none',
                            border: 'none',
                            color: 'var(--text-muted)',
                            fontSize: '0.73rem',
                            cursor: 'pointer',
                            padding: 0
                          }}
                        >
                          {_ts('clear_all_e77fef')}
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Scrollable Student Selection Container */}
                  <div style={{
                    border: '1px solid var(--border-subtle)',
                    borderRadius: 'var(--radius-md)',
                    maxHeight: '190px',
                    overflowY: 'auto',
                    background: 'var(--bg-input)',
                    padding: '4px'
                  }}>
                    {filteredStudentsForEnroll.length === 0 ? (
                      <div style={{
                        padding: '24px 16px',
                        textAlign: 'center',
                        color: 'var(--text-muted)',
                        fontSize: '0.8rem'
                      }}>
                        <AlertCircle size={20} style={{ margin: '0 auto 6px', opacity: 0.6 }} />
                        <p style={{ margin: 0 }}>{_ts('no_students_found_matching_your__4047f6')}</p>
                        {(enrollDeptFilter !== 'all' || enrollStudentSearch) && (
                          <button
                            type="button"
                            onClick={() => { setEnrollDeptFilter('all'); setEnrollStudentSearch(''); }}
                            className="btn btn-secondary text-xs"
                            style={{ marginTop: '8px', padding: '4px 10px', fontSize: '0.75rem' }}
                          >
                            {_ts('reset_filters_937d34')}
                          </button>
                        )}
                      </div>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                        {filteredStudentsForEnroll.map((s: any) => {
                          const isAlreadyEnrolled = alreadyEnrolledStudentIds.has(s.id);
                          const isSelected = !isAlreadyEnrolled && selectedStudentIds.includes(s.id);
                          const name = s.displayName || `${s.firstName || ''} ${s.lastName || ''}`.trim() || s.email;
                          const dept = getStudentDepartmentName(s);
                          const initials = name
                            .split(' ')
                            .filter(Boolean)
                            .slice(0, 2)
                            .map((p: string) => p[0].toUpperCase())
                            .join('');

                          return (
                            <div
                              key={s.id}
                              onClick={() => !isAlreadyEnrolled && toggleStudentSelection(s.id)}
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: '10px',
                                padding: '7px 9px',
                                borderRadius: 'var(--radius-sm)',
                                cursor: isAlreadyEnrolled ? 'not-allowed' : 'pointer',
                                opacity: isAlreadyEnrolled ? 0.65 : 1,
                                background: isSelected
                                  ? 'rgba(99, 102, 241, 0.12)'
                                  : isAlreadyEnrolled
                                  ? 'rgba(16, 185, 129, 0.06)'
                                  : 'transparent',
                                border: isSelected
                                  ? '1px solid rgba(99, 102, 241, 0.45)'
                                  : '1px solid transparent',
                                transition: 'all 0.12s ease'
                              }}
                            >
                              <input
                                type="checkbox"
                                checked={isSelected || isAlreadyEnrolled}
                                disabled={isAlreadyEnrolled}
                                onChange={() => {}} // handled by parent onClick
                                style={{
                                  cursor: isAlreadyEnrolled ? 'not-allowed' : 'pointer',
                                  accentColor: isAlreadyEnrolled ? '#10b981' : 'var(--accent-primary)',
                                  flexShrink: 0
                                }}
                              />

                              <div style={{
                                width: '26px',
                                height: '26px',
                                borderRadius: '50%',
                                background: isSelected ? 'var(--accent-primary)' : 'rgba(255, 255, 255, 0.08)',
                                color: isSelected ? '#fff' : 'var(--text-secondary)',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                fontSize: '0.7rem',
                                fontWeight: 700,
                                flexShrink: 0
                              }}>
                                {initials || 'ST'}
                              </div>

                              <div style={{ flex: 1, minWidth: 0 }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                  <span style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                                    {name}
                                  </span>
                                  {isAlreadyEnrolled && (
                                    <span style={{
                                      fontSize: '0.66rem',
                                      fontWeight: 700,
                                      padding: '1px 6px',
                                      borderRadius: '999px',
                                      background: 'rgba(16, 185, 129, 0.15)',
                                      color: '#10b981',
                                      border: '1px solid rgba(16, 185, 129, 0.3)',
                                    }}>
                                      {_ts('already_enrolled_135f52')}
                                    </span>
                                  )}
                                  {s.rollNo && (
                                    <span style={{
                                      fontSize: '0.68rem',
                                      background: 'rgba(255, 255, 255, 0.06)',
                                      padding: '1px 5px',
                                      borderRadius: '4px',
                                      color: 'var(--text-muted)'
                                    }}>
                                      #{s.rollNo}
                                    </span>
                                  )}
                                </div>
                                <div style={{
                                  fontSize: '0.73rem',
                                  color: 'var(--text-muted)',
                                  whiteSpace: 'nowrap',
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis'
                                }}>
                                  {s.email}
                                </div>
                              </div>

                              <div style={{
                                fontSize: '0.68rem',
                                padding: '2px 7px',
                                borderRadius: '10px',
                                background: 'rgba(255, 255, 255, 0.05)',
                                color: 'var(--text-secondary)',
                                border: '1px solid var(--border-subtle)',
                                flexShrink: 0,
                                maxWidth: '130px',
                                whiteSpace: 'nowrap',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis'
                              }} title={dept}>
                                {dept}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>

                {/* Target Course & Assign Class / Batch */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label" style={{ fontSize: '0.82rem' }}>{_ts('target_course_c054f6')} <span className="required">*</span></label>
                    <select
                      className="form-select"
                      value={selectedCourse}
                      onChange={(e) => setSelectedCourse(e.target.value)}
                      style={{ fontSize: '0.82rem' }}
                    >
                      {courses.map((c) => (
                        <option key={c.id} value={c.id}>{c.title} ({c.level})</option>
                      ))}
                    </select>
                  </div>

                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label" style={{ fontSize: '0.82rem' }}>{_ts('assign_class_batch_54cc06')}</label>
                    <select
                      className="form-select"
                      value={selectedCohort}
                      onChange={(e) => setSelectedCohort(e.target.value)}
                      style={{ fontSize: '0.82rem' }}
                    >
                      {cohorts.map((co) => (
                        <option key={co.id} value={co.name}>{co.name} ({co.code})</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div style={{
                  background: 'var(--bg-input)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: 'var(--radius-md)',
                  padding: '10px 12px',
                  fontSize: '0.74rem',
                  color: 'var(--text-muted)',
                  lineHeight: 1.4
                }}>
                  <strong>{_ts('access_policy_df8362')}</strong> {_ts('enrolling_selected_student_s_imm_c51fc7')}
                </div>
              </div>

              <div className="modal-footer" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                  {selectedStudentIds.length === 0 ? _ts('no_student_selected_yet_960d28') : `${selectedStudentIds.length} student${selectedStudentIds.length === 1 ? '' : 's'} ready to enroll`}
                </span>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <button type="button" className="btn btn-secondary" onClick={() => setIsEnrollModalOpen(false)}>
                    {_ts('cancel_ea4788')}
                  </button>
                  <button
                    type="submit"
                    className="btn btn-primary"
                    disabled={selectedStudentIds.length === 0}
                    style={{ opacity: selectedStudentIds.length === 0 ? 0.6 : 1 }}
                  >
                    {selectedStudentIds.length <= 1 ? _ts('confirm_enrollment_292a3c') : `Enroll ${selectedStudentIds.length} Students`}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Student Enrollment Details Cosmic Modal */}
      {selectedEnrollment && (
        <div className="modal-overlay" onClick={() => setSelectedEnrollment(null)}>
          <div
            className="modal-card"
            style={{ maxWidth: '580px', width: '100%', borderRadius: '16px', border: '1px solid var(--border-subtle)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header" style={{ borderBottom: '1px solid var(--border-subtle)', paddingBottom: '14px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div
                  style={{
                    width: '42px',
                    height: '42px',
                    borderRadius: '50%',
                    background: 'var(--primary-light, #1e1b4b)',
                    color: 'var(--primary, #818cf8)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontWeight: 800,
                    fontSize: '1rem'
                  }}
                >
                  {selectedEnrollment.studentName ? selectedEnrollment.studentName[0].toUpperCase() : 'S'}
                </div>
                <div>
                  <h3 style={{ fontSize: '1.15rem', margin: 0, fontWeight: 700 }}>
                    {selectedEnrollment.studentName}
                  </h3>
                  <div className="text-muted text-xs">{selectedEnrollment.studentEmail}</div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedEnrollment(null)}
                style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}
              >
                <X size={20} />
              </button>
            </div>

            <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '18px', padding: '20px 0' }}>
              {/* Course & Cohort Summary Box */}
              <div
                style={{
                  background: 'var(--bg-input, #0f172a)',
                  borderRadius: '12px',
                  border: '1px solid var(--border-subtle)',
                  padding: '16px',
                  display: 'grid',
                  gridTemplateColumns: 'repeat(2, 1fr)',
                  gap: '12px',
                  fontSize: '0.85rem'
                }}
              >
                <div>
                  <span className="text-muted text-xs" style={{ display: 'block', marginBottom: '2px' }}>{_ts('curriculum_course_1137f0')}</span>
                  <strong style={{ fontSize: '0.95rem' }}>{selectedEnrollment.courseTitle}</strong>
                </div>
                <div>
                  <span className="text-muted text-xs" style={{ display: 'block', marginBottom: '2px' }}>{_ts('class_cohort_batch_6cb735')}</span>
                  <span className="badge badge-secondary">{selectedEnrollment.cohortName || 'General Track'}</span>
                </div>
                <div>
                  <span className="text-muted text-xs" style={{ display: 'block', marginBottom: '2px' }}>{_ts('academic_department_e14218')}</span>
                  <span>{selectedEnrollment.departmentName || 'Computer Science & AI'}</span>
                </div>
                <div>
                  <span className="text-muted text-xs" style={{ display: 'block', marginBottom: '2px' }}>{_ts('enrollment_date_2052bf')}</span>
                  <span>{new Date(selectedEnrollment.enrolledAt).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })}</span>
                </div>
              </div>

              {/* Syllabus Mastery Velocity */}
              <div
                style={{
                  background: 'var(--bg-card)',
                  borderRadius: '12px',
                  border: '1px solid var(--border-subtle)',
                  padding: '16px'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <BookOpen size={16} color="var(--primary)" />
                    <strong style={{ fontSize: '0.9rem' }}>{_ts('syllabus_velocity_progress_3fede8')}</strong>
                  </div>
                  <span style={{ fontWeight: 800, fontSize: '1rem', color: selectedEnrollment.progressPercent === 100 ? 'var(--success)' : 'var(--primary)' }}>
                    {selectedEnrollment.progressPercent}%
                  </span>
                </div>
                <div className="progress-bar-bg" style={{ height: '8px', borderRadius: '4px', overflow: 'hidden' }}>
                  <div
                    className="progress-bar-fill"
                    style={{
                      width: `${selectedEnrollment.progressPercent}%`,
                      background: selectedEnrollment.progressPercent === 100 ? 'var(--success)' : 'linear-gradient(90deg, #6366f1, #06b6d4)',
                      height: '100%'
                    }}
                  />
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', marginTop: '8px', color: 'var(--text-muted)' }}>
                  <span>{_ts('completed_lessons_2db12d')} <strong>{selectedEnrollment.completedLessons?.length ?? 0} {_ts('lessons_454723')}</strong></span>
                  <span className={`badge badge-${selectedEnrollment.status}`}>{selectedEnrollment.status.toUpperCase()}</span>
                </div>
              </div>

              {/* Access Policy & Security Roster Info */}
              <div
                style={{
                  background: 'rgba(99, 102, 241, 0.08)',
                  border: '1px solid rgba(99, 102, 241, 0.25)',
                  borderRadius: '10px',
                  padding: '12px 14px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '10px',
                  fontSize: '0.8rem',
                  color: 'var(--text-main)'
                }}
              >
                <UserCheck size={18} color="var(--primary)" />
                <span>{_ts('scholar_enrollment_is_actively_v_198c47')}</span>
              </div>
            </div>

            <div className="modal-footer" style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '14px', display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setSelectedEnrollment(null)}
              >
                {_ts('close_d3d2e6')}
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
