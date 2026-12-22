import React, { useState, useMemo, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { Cohort, User } from '../../types';
import { useDepartmentStore } from '../../lib/departmentStore';
import { useCourseStore } from '../../lib/courseStore';

import { useCohortStore } from '../../lib/cohortStore';
import { cohortApi } from '../../lib/cohortApiService';
import { usePeopleStore } from '../../lib/peopleStore';
import {
  ArrowLeft, Check, ChevronRight, ChevronLeft, Calendar, BookOpen,
  User as UserIcon, UsersRound, Search, AlertCircle, Plus,
  Trash2, ShieldCheck, CheckCircle2, AlertTriangle, Layers,
  GraduationCap, Sparkles, X, UserPlus, Filter
} from 'lucide-react';
import { useTranslation } from 'react-i18next';

type WizardStep = 'details' | 'trainer' | 'students' | 'review';

export const CohortCreatePage: React.FC = () => {
  const { t: _ts } = useTranslation('screens');
  const { departments, fetchDepartments } = useDepartmentStore();

  useEffect(() => {
    fetchDepartments();
  }, [fetchDepartments]);
  const navigate = useNavigate();
  const { addCohort, isBatchCodeUnique } = useCohortStore();

  // Wizard Step State
  const [currentStep, setCurrentStep] = useState<WizardStep>('details');

  // Step 1: Basic Details
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [isLoadingCode, setIsLoadingCode] = useState(true);
  const [codeLoadError, setCodeLoadError] = useState<string | null>(null);
  const [courseId, setCourseId] = useState<string>(useCourseStore.getState().courses[0]?.id || '');
  const [startDate, setStartDate] = useState('2026-11-01');
  const [endDate, setEndDate] = useState('2027-02-28');
  const [capacity, setCapacity] = useState<number>(30);
  const [step1Errors, setStep1Errors] = useState<Record<string, string>>({});

  useEffect(() => {
    let active = true;
    const loadNextBatchCode = async () => {
      setIsLoadingCode(true);
      setCodeLoadError(null);
      try {
        const res = await cohortApi.getNextCode();
        if (active && res?.code) {
          setCode(res.code);
        }
      } catch (err: any) {
        if (active) {
          setCodeLoadError(
            err?.response?.data?.message || 'Unable to generate unique batch code. Please refresh and try again.'
          );
        }
      } finally {
        if (active) setIsLoadingCode(false);
      }
    };
    loadNextBatchCode();
    return () => {
      active = false;
    };
  }, []);

  // Step 2: Trainer Assignment
  const [trainerDeptFilter, setTrainerDeptFilter] = useState<string>('all');
  const [trainerSearch, setTrainerSearch] = useState('');
  const [assignedTrainerId, setAssignedTrainerId] = useState<string | null>(null);

  // Step 3: Student Enrollment
  const [studentDeptFilter, setStudentDeptFilter] = useState<string>('all');
  const [studentSearch, setStudentSearch] = useState('');
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>([]);
  const [studentCapacityNotice, setStudentCapacityNotice] = useState<string | null>(null);

  // Live database people store integration
  const { users: peopleUsers, fetchPeople } = usePeopleStore();

  useEffect(() => {
    fetchPeople();
  }, [fetchPeople]);

  // Combine live database users with mock users seamlessly
  const allUsers = useMemo(() => {
    const live = peopleUsers || [];
    const liveIds = new Set(live.map(u => u.id));
    const liveEmails = new Set(live.map(u => u.email.toLowerCase()));
    return live;
  }, [peopleUsers]);

  // Submission error
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Filtered Faculty & Students
  const allFaculty = useMemo(() => {
    return allUsers.filter(u =>
      (u.activeRole === 'trainer' || u.activeRole === 'instructor') &&
      u.status !== 'suspended'
    );
  }, [allUsers]);

  const allStudents = useMemo(() => {
    return allUsers.filter(u =>
      (u.activeRole === 'student' || u.activeRole === 'learner')
    );
  }, [allUsers]);

  const selectedCourse = useMemo(() => {
    return useCourseStore.getState().courses.find(c => c.id === courseId);
  }, [courseId]);

  const assignedTrainer = useMemo(() => {
    return allFaculty.find(f => f.id === assignedTrainerId) || null;
  }, [allFaculty, assignedTrainerId]);

  // Selected students full objects
  const selectedStudentsList = useMemo(() => {
    return selectedStudentIds
      .map(id => allStudents.find(s => s.id === id))
      .filter((s): s is User => Boolean(s));
  }, [selectedStudentIds, allStudents]);

  // Selected students grouped by department
  const selectedStudentsByDepartment = useMemo(() => {
    const map = new Map<string, { departmentName: string; students: User[] }>();

    selectedStudentsList.forEach(student => {
      const deptId = student.departmentId || 'unassigned';
      const deptName = departments.find(d => d.id === deptId)?.name || 'General / Unassigned';

      if (!map.has(deptId)) {
        map.set(deptId, { departmentName: deptName, students: [] });
      }
      map.get(deptId)!.students.push(student);
    });

    return Array.from(map.values());
  }, [selectedStudentsList]);

  // Filtered Faculty for Step 2
  const filteredFaculty = useMemo(() => {
    return allFaculty.filter(faculty => {
      const matchesDept = trainerDeptFilter === 'all' || faculty.departmentId === trainerDeptFilter;
      const query = trainerSearch.toLowerCase().trim();
      const matchesSearch =
        !query ||
        faculty.displayName.toLowerCase().includes(query) ||
        faculty.id.toLowerCase().includes(query) ||
        (faculty.specialization && faculty.specialization.toLowerCase().includes(query));
      return matchesDept && matchesSearch;
    });
  }, [allFaculty, trainerDeptFilter, trainerSearch]);

  // Filtered Students for Step 3
  const filteredStudents = useMemo(() => {
    return allStudents.filter(student => {
      const matchesDept = studentDeptFilter === 'all' || student.departmentId === studentDeptFilter;
      const query = studentSearch.toLowerCase().trim();
      const matchesSearch =
        !query ||
        student.displayName.toLowerCase().includes(query) ||
        student.id.toLowerCase().includes(query) ||
        student.email.toLowerCase().includes(query) ||
        (student.rollNo && student.rollNo.toLowerCase().includes(query));
      return matchesDept && matchesSearch;
    });
  }, [allStudents, studentDeptFilter, studentSearch]);

  // --------------------------------------------------------------------------
  // Step 1 Validation & Proceed
  // --------------------------------------------------------------------------
  const validateStep1 = (): boolean => {
    const errors: Record<string, string> = {};

    if (!name.trim()) {
      errors.name = 'Cohort name is required.';
    } else if (name.trim().length < 3) {
      errors.name = 'Cohort name must be at least 3 characters long.';
    }

    if (codeLoadError) {
      errors.code = codeLoadError;
    } else if (!code.trim()) {
      errors.code = isLoadingCode
        ? 'Generating unique batch code, please wait...'
        : 'Batch code could not be generated. Please refresh.';
    }

    if (!startDate) {
      errors.startDate = 'Start date is required.';
    }

    if (!endDate) {
      errors.endDate = 'End date is required.';
    }

    if (startDate && endDate) {
      const start = new Date(startDate);
      const end = new Date(endDate);
      if (end <= start) {
        errors.endDate = 'End date must be strictly after start date.';
      }
    }

    if (!capacity || capacity < 1) {
      errors.capacity = 'Capacity must be at least 1 student seat.';
    } else if (capacity > 500) {
      errors.capacity = 'Maximum recommended section capacity is 500.';
    }

    setStep1Errors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleProceedFromStep1 = () => {
    if (validateStep1()) {
      setCurrentStep('trainer');
    }
  };

  // --------------------------------------------------------------------------
  // Step 3 Student Toggle & Multi-select
  // --------------------------------------------------------------------------
  const handleToggleStudent = (student: User) => {
    if (student.status === 'suspended') return;

    if (selectedStudentIds.includes(student.id)) {
      setSelectedStudentIds(prev => prev.filter(id => id !== student.id));
      setStudentCapacityNotice(null);
    } else {
      if (selectedStudentIds.length >= capacity) {
        setStudentCapacityNotice(
          `Section capacity limit reached (${capacity} seats). Adjust capacity in Step 1 or remove other students first.`
        );
        return;
      }
      setSelectedStudentIds(prev => [...prev, student.id]);
      setStudentCapacityNotice(null);
    }
  };

  const handleSelectAllVisibleInDept = () => {
    const availableEligible = filteredStudents.filter(s => s.status !== 'suspended');
    const remainingSeats = capacity - selectedStudentIds.length;

    if (remainingSeats <= 0) {
      setStudentCapacityNotice(`Cohort capacity of ${capacity} seats has already been met.`);
      return;
    }

    const toAdd: string[] = [];
    for (const student of availableEligible) {
      if (!selectedStudentIds.includes(student.id)) {
        if (toAdd.length < remainingSeats) {
          toAdd.push(student.id);
        } else {
          break;
        }
      }
    }

    if (toAdd.length > 0) {
      setSelectedStudentIds(prev => [...prev, ...toAdd]);
      if (toAdd.length < availableEligible.length) {
        setStudentCapacityNotice(`Added ${toAdd.length} students up to the maximum capacity of ${capacity} seats.`);
      } else {
        setStudentCapacityNotice(null);
      }
    }
  };

  const handleDeselectAllVisibleInDept = () => {
    const visibleIds = new Set(filteredStudents.map(s => s.id));
    setSelectedStudentIds(prev => prev.filter(id => !visibleIds.has(id)));
    setStudentCapacityNotice(null);
  };

  const handleRemoveSelectedStudent = (studentId: string) => {
    setSelectedStudentIds(prev => prev.filter(id => id !== studentId));
  };

  // --------------------------------------------------------------------------
  // Final Submission
  // --------------------------------------------------------------------------
  const handleFinalSubmit = async () => {
    if (!validateStep1()) {
      setCurrentStep('details');
      return;
    }

    setIsSubmitting(true);
    setSubmitError(null);

    const newId = `coh-${Date.now().toString().slice(-4)}`;
    const newCohort: Cohort = {
      id: newId,
      name: name.trim(),
      code: code.trim().toUpperCase(),
      organizationId: 'org-001',
      courseId: courseId,
      departmentId: assignedTrainer?.departmentId || studentDeptFilter,
      instructors: assignedTrainerId ? [assignedTrainerId] : [],
      instructorIds: assignedTrainerId ? [assignedTrainerId] : [],
      studentIds: selectedStudentIds,
      startDate: new Date(startDate).toISOString(),
      endDate: new Date(endDate).toISOString(),
      learnerCount: selectedStudentIds.length,
      capacity: capacity,
      status: 'active',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    const res = await addCohort(newCohort);
    if (!res.success) {
      setSubmitError(res.message);
      setIsSubmitting(false);
      return;
    }

    // Navigate back to cohorts directory with success status flag (without cohortId so it does not auto-open details)
    navigate('/cohorts?created=true');
  };

  return (
    <div style={{ maxWidth: '1160px', margin: '0 auto', paddingBottom: '60px' }}>
      {/* Top Breadcrumb Navigation & Cancel Action */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '20px', flexWrap: 'wrap', gap: '12px' }}>
        <Link
          to="/cohorts"
          className="btn btn-secondary btn-sm"
          style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
        >
          <ArrowLeft size={15} /> {_ts('back_to_classes_cohorts_2c37a9')}
        </Link>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span className="badge badge-primary">{_ts('organisation_management_c4f008')}</span>
        </div>
      </div>

      {/* Page Header */}
      <div style={{ marginBottom: '28px' }}>
        <h1 style={{ fontSize: '2rem', margin: '0 0 6px 0', fontWeight: 800 }}>
          {_ts('create_new_cohort_a5c95f')}
        </h1>
        <p className="text-secondary text-sm" style={{ margin: 0 }}>
          {_ts('configure_class_structure_appoin_399b28')}
        </p>
      </div>

      {/* Stepper Progress Bar */}
      <div className="card" style={{ padding: '16px 24px', marginBottom: '28px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', position: 'relative' }}>
          {/* Step 1 */}
          <div
            onClick={() => setCurrentStep('details')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              cursor: 'pointer',
              opacity: currentStep === 'details' ? 1 : 0.8
            }}
          >
            <div style={{
              width: '36px',
              height: '36px',
              borderRadius: '50%',
              background: currentStep === 'details'
                ? 'var(--primary)'
                : 'var(--success)',
              color: '#fff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontWeight: 700,
              fontSize: '0.9rem',
              boxShadow: currentStep === 'details' ? '0 0 0 4px var(--primary-light)' : 'none'
            }}>
              {currentStep !== 'details' ? <Check size={18} /> : '1'}
            </div>
            <div>
              <div style={{ fontSize: '0.875rem', fontWeight: 700, color: currentStep === 'details' ? 'var(--primary)' : 'var(--text-main)' }}>
                {_ts('basic_details_04c6c8')}
              </div>
              <div className="text-muted text-xs">{_ts('name_code_course_capacity_af90eb')}</div>
            </div>
          </div>

          <ChevronRight size={18} className="text-muted" />

          {/* Step 2 */}
          <div
            onClick={() => {
              if (validateStep1()) setCurrentStep('trainer');
            }}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              cursor: 'pointer',
              opacity: currentStep === 'trainer' ? 1 : 0.8
            }}
          >
            <div style={{
              width: '36px',
              height: '36px',
              borderRadius: '50%',
              background: currentStep === 'trainer'
                ? 'var(--primary)'
                : (currentStep === 'students' || currentStep === 'review')
                ? 'var(--success)'
                : 'var(--bg-input)',
              color: (currentStep === 'trainer' || currentStep === 'students' || currentStep === 'review') ? '#fff' : 'var(--text-muted)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontWeight: 700,
              fontSize: '0.9rem',
              boxShadow: currentStep === 'trainer' ? '0 0 0 4px var(--primary-light)' : 'none'
            }}>
              {(currentStep === 'students' || currentStep === 'review') ? <Check size={18} /> : '2'}
            </div>
            <div>
              <div style={{ fontSize: '0.875rem', fontWeight: 700, color: currentStep === 'trainer' ? 'var(--primary)' : 'var(--text-main)' }}>
                {_ts('assign_trainer_61f1a8')}
              </div>
              <div className="text-muted text-xs">
                {assignedTrainer ? assignedTrainer.displayName : _ts('faculty_assignment_2212e8')}
              </div>
            </div>
          </div>

          <ChevronRight size={18} className="text-muted" />

          {/* Step 3 */}
          <div
            onClick={() => {
              if (validateStep1()) setCurrentStep('students');
            }}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              cursor: 'pointer',
              opacity: currentStep === 'students' ? 1 : 0.8
            }}
          >
            <div style={{
              width: '36px',
              height: '36px',
              borderRadius: '50%',
              background: currentStep === 'students'
                ? 'var(--primary)'
                : currentStep === 'review'
                ? 'var(--success)'
                : 'var(--bg-input)',
              color: (currentStep === 'students' || currentStep === 'review') ? '#fff' : 'var(--text-muted)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontWeight: 700,
              fontSize: '0.9rem',
              boxShadow: currentStep === 'students' ? '0 0 0 4px var(--primary-light)' : 'none'
            }}>
              {currentStep === 'review' ? <Check size={18} /> : '3'}
            </div>
            <div>
              <div style={{ fontSize: '0.875rem', fontWeight: 700, color: currentStep === 'students' ? 'var(--primary)' : 'var(--text-main)' }}>
                {_ts('select_students_c4354b')}
              </div>
              <div className="text-muted text-xs">
                {selectedStudentIds.length} / {capacity} {_ts('enrolled_a5b739')}
              </div>
            </div>
          </div>

          <ChevronRight size={18} className="text-muted" />

          {/* Step 4 */}
          <div
            onClick={() => {
              if (validateStep1()) setCurrentStep('review');
            }}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              cursor: 'pointer',
              opacity: currentStep === 'review' ? 1 : 0.8
            }}
          >
            <div style={{
              width: '36px',
              height: '36px',
              borderRadius: '50%',
              background: currentStep === 'review' ? 'var(--primary)' : 'var(--bg-input)',
              color: currentStep === 'review' ? '#fff' : 'var(--text-muted)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontWeight: 700,
              fontSize: '0.9rem',
              boxShadow: currentStep === 'review' ? '0 0 0 4px var(--primary-light)' : 'none'
            }}>
              4
            </div>
            <div>
              <div style={{ fontSize: '0.875rem', fontWeight: 700, color: currentStep === 'review' ? 'var(--primary)' : 'var(--text-main)' }}>
                {_ts('review_confirm_4eec24')}
              </div>
              <div className="text-muted text-xs">{_ts('final_validation_d50d07')}</div>
            </div>
          </div>
        </div>
      </div>

      {/* Error Message Toast */}
      {submitError && (
        <div style={{
          background: 'var(--danger-bg)',
          border: '1px solid var(--danger-border)',
          color: 'var(--danger)',
          padding: '12px 18px',
          borderRadius: 'var(--radius-md)',
          marginBottom: '20px',
          display: 'flex',
          alignItems: 'center',
          gap: '10px'
        }}>
          <AlertCircle size={18} />
          <span style={{ fontSize: '0.9rem', fontWeight: 600 }}>{submitError}</span>
        </div>
      )}

      {/* ========================================================================= */}
      {/* STEP 1: BASIC COHORT DETAILS                                              */}
      {/* ========================================================================= */}
      {currentStep === 'details' && (
        <div className="card" style={{ padding: '28px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '20px', borderBottom: '1px solid var(--border-subtle)', paddingBottom: '16px' }}>
            <div style={{ width: '38px', height: '38px', borderRadius: '10px', background: 'var(--primary-light)', color: 'var(--primary)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Layers size={20} />
            </div>
            <div>
              <h2 style={{ fontSize: '1.25rem', margin: 0 }}>{_ts('step_1_basic_cohort_batch_detail_8e013d')}</h2>
              <p className="text-muted text-xs" style={{ margin: '2px 0 0 0' }}>
                {_ts('define_class_identifiers_curricu_a6b7a6')}
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            {/* Cohort Name & Batch Code */}
            <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.8fr) minmax(0, 1.2fr)', gap: '18px' }}>
              <div className="form-group" style={{ margin: 0 }}>
                <label className="form-label">
                  {_ts('cohort_class_name_14e2f5')} <span className="required">*</span>
                </label>
                <input
                  type="text"
                  placeholder={_ts('e_g_spring_2027_full_stack_engin_34029b')}
                  className={`form-input ${step1Errors.name ? 'input-error' : ''}`}
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    if (step1Errors.name) setStep1Errors(prev => ({ ...prev, name: '' }));
                  }}
                />
                {step1Errors.name ? (
                  <span className="form-error" style={{ color: 'var(--danger)', fontSize: '0.75rem', marginTop: '4px', display: 'block' }}>
                    {step1Errors.name}
                  </span>
                ) : (
                  <span className="form-helper">{_ts('the_descriptive_title_shown_on_s_39e3be')}</span>
                )}
              </div>

              <div className="form-group" style={{ margin: 0 }}>
                <label className="form-label">
                  {_ts('unique_batch_code_06de7a')} <span className="required">*</span>
                </label>
                <input
                  type="text"
                  readOnly
                  aria-readonly="true"
                  placeholder={isLoadingCode ? _ts('generating_unique_batch_code_462493') : 'BATCH-ORG-2026-0001'}
                  className={`form-input ${step1Errors.code ? 'input-error' : ''}`}
                  value={code}
                  style={{
                    textTransform: 'uppercase',
                    fontFamily: 'var(--font-mono)',
                    fontWeight: 600,
                    background: 'var(--bg-secondary, #f8fafc)',
                    cursor: 'not-allowed',
                    color: 'var(--text-primary)',
                  }}
                />
                {step1Errors.code ? (
                  <span className="form-error" style={{ color: 'var(--danger)', fontSize: '0.75rem', marginTop: '4px', display: 'block' }}>
                    {step1Errors.code}
                  </span>
                ) : (
                  <span className="form-helper">{_ts('automatically_generated_unique_c_eb0063')}</span>
                )}
              </div>
            </div>

            {/* Course Program Selection */}
            <div className="form-group" style={{ margin: 0 }}>
              <label className="form-label">
                {_ts('associated_course_program_29cca3')} <span className="required">*</span>
              </label>
              <select
                className="form-select"
                value={courseId}
                onChange={(e) => setCourseId(e.target.value)}
              >
                {useCourseStore.getState().courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title} {_ts('bull_8d0ebc')} {c.category} ({c.status.toUpperCase()})
                  </option>
                ))}
              </select>
              {selectedCourse && (
                <div style={{
                  marginTop: '10px',
                  background: 'var(--bg-input)',
                  padding: '12px 16px',
                  borderRadius: 'var(--radius-md)',
                  border: '1px solid var(--border-subtle)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: '10px'
                }}>
                  <div>
                    <div style={{ fontWeight: 600, fontSize: '0.85rem' }}>{selectedCourse.title}</div>
                    <div className="text-muted text-xs">{selectedCourse.description}</div>
                  </div>
                  <span className="badge badge-primary">{selectedCourse.category}</span>
                </div>
              )}
            </div>

            {/* Dates & Capacity */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '18px' }}>
              <div className="form-group" style={{ margin: 0 }}>
                <label className="form-label">
                  {_ts('start_date_db3794')} <span className="required">*</span>
                </label>
                <input
                  type="date"
                  className={`form-input ${step1Errors.startDate ? 'input-error' : ''}`}
                  value={startDate}
                  onChange={(e) => {
                    setStartDate(e.target.value);
                    if (step1Errors.startDate) setStep1Errors(prev => ({ ...prev, startDate: '' }));
                  }}
                />
                {step1Errors.startDate && (
                  <span className="form-error" style={{ color: 'var(--danger)', fontSize: '0.75rem', marginTop: '4px', display: 'block' }}>
                    {step1Errors.startDate}
                  </span>
                )}
              </div>

              <div className="form-group" style={{ margin: 0 }}>
                <label className="form-label">
                  {_ts('end_date_3c1429')} <span className="required">*</span>
                </label>
                <input
                  type="date"
                  className={`form-input ${step1Errors.endDate ? 'input-error' : ''}`}
                  value={endDate}
                  onChange={(e) => {
                    setEndDate(e.target.value);
                    if (step1Errors.endDate) setStep1Errors(prev => ({ ...prev, endDate: '' }));
                  }}
                />
                {step1Errors.endDate && (
                  <span className="form-error" style={{ color: 'var(--danger)', fontSize: '0.75rem', marginTop: '4px', display: 'block' }}>
                    {step1Errors.endDate}
                  </span>
                )}
              </div>

              <div className="form-group" style={{ margin: 0 }}>
                <label className="form-label">
                  {_ts('maximum_seat_capacity_02323a')} <span className="required">*</span>
                </label>
                <input
                  type="number"
                  min="1"
                  max="500"
                  className={`form-input ${step1Errors.capacity ? 'input-error' : ''}`}
                  value={capacity}
                  onChange={(e) => {
                    setCapacity(parseInt(e.target.value, 10) || 0);
                    if (step1Errors.capacity) setStep1Errors(prev => ({ ...prev, capacity: '' }));
                  }}
                />
                {step1Errors.capacity ? (
                  <span className="form-error" style={{ color: 'var(--danger)', fontSize: '0.75rem', marginTop: '4px', display: 'block' }}>
                    {step1Errors.capacity}
                  </span>
                ) : (
                  <span className="form-helper">{_ts('limit_student_enrollments_for_se_7feca4')}</span>
                )}
              </div>
            </div>
          </div>

          {/* Action Footer */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '32px', paddingTop: '20px', borderTop: '1px solid var(--border-subtle)' }}>
            <Link to="/cohorts" className="btn btn-secondary">
              {_ts('cancel_ea4788')}
            </Link>

            <button
              type="button"
              className="btn btn-primary"
              onClick={handleProceedFromStep1}
              style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 24px' }}
            >
              {_ts('next_assign_lead_trainer_7db7ef')} <ChevronRight size={16} />
            </button>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* STEP 2: ASSIGN TRAINER                                                    */}
      {/* ========================================================================= */}
      {currentStep === 'trainer' && (
        <div className="card" style={{ padding: '28px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '20px', borderBottom: '1px solid var(--border-subtle)', paddingBottom: '16px', flexWrap: 'wrap', gap: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <div style={{ width: '38px', height: '38px', borderRadius: '10px', background: 'var(--primary-light)', color: 'var(--primary)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <ShieldCheck size={20} />
              </div>
              <div>
                <h2 style={{ fontSize: '1.25rem', margin: 0 }}>{_ts('step_2_assign_lead_faculty_train_53a03d')}</h2>
                <p className="text-muted text-xs" style={{ margin: '2px 0 0 0' }}>
                  {_ts('filter_instructors_by_department_874bdd')}
                </p>
              </div>
            </div>

            {assignedTrainer && (
              <span className="badge badge-active" style={{ fontSize: '0.8rem', padding: '6px 12px' }}>
                {_ts('assigned_302406')} {assignedTrainer.displayName}
              </span>
            )}
          </div>

          {/* Filter & Search Bar */}
          <div style={{ display: 'flex', gap: '14px', marginBottom: '20px', flexWrap: 'wrap' }}>
            <div style={{ minWidth: '220px' }}>
              <select
                className="form-select"
                value={trainerDeptFilter}
                onChange={(e) => setTrainerDeptFilter(e.target.value)}
              >
                <option value="all">{_ts('all_departments_5d1f7c')}{allFaculty.length} {_ts('instructors_e1c974')}</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>

            <div style={{ position: 'relative', flex: 1, minWidth: '240px' }}>
              <Search size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
              <input
                type="text"
                placeholder={_ts('search_trainers_by_name_id_or_sp_d4d87d')}
                className="form-input"
                style={{ paddingLeft: '38px' }}
                value={trainerSearch}
                onChange={(e) => setTrainerSearch(e.target.value)}
              />
            </div>
          </div>

          {/* Trainers Grid */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: '14px', maxHeight: '420px', overflowY: 'auto', paddingRight: '4px' }}>
            {filteredFaculty.map((faculty) => {
              const isSelected = assignedTrainerId === faculty.id;
              const dept = departments.find(d => d.id === faculty.departmentId);

              return (
                <div
                  key={faculty.id}
                  onClick={() => setAssignedTrainerId(isSelected ? null : faculty.id)}
                  style={{
                    border: isSelected ? '2px solid var(--primary)' : '1px solid var(--border-subtle)',
                    background: isSelected ? 'var(--primary-light)' : 'var(--bg-surface)',
                    borderRadius: 'var(--radius-md)',
                    padding: '16px',
                    cursor: 'pointer',
                    transition: 'all 0.15s ease',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '14px'
                  }}
                >
                  <div style={{
                    width: '42px',
                    height: '42px',
                    borderRadius: '50%',
                    background: isSelected ? 'var(--primary)' : 'linear-gradient(135deg, #06b6d4, #3b82f6)',
                    color: '#fff',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontWeight: 700,
                    fontSize: '0.95rem',
                    flexShrink: 0
                  }}>
                    {faculty.firstName[0]}{faculty.lastName[0]}
                  </div>

                  <div style={{ flex: 1, overflow: 'hidden' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <span style={{ fontWeight: 700, fontSize: '0.9rem', color: isSelected ? 'var(--primary)' : 'var(--text-main)' }}>
                        {faculty.displayName}
                      </span>
                      {isSelected && (
                        <span className="badge badge-primary" style={{ fontSize: '0.65rem' }}>
                          {_ts('selected_91b442')}
                        </span>
                      )}
                    </div>
                    <div className="text-muted text-xs" style={{ margin: '2px 0' }}>
                      {dept?.name || 'General Department'} {_ts('bull_8d0ebc')} {faculty.email}
                    </div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                      {faculty.specialization || 'Certified Academic Faculty'}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Action Footer */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '32px', paddingTop: '20px', borderTop: '1px solid var(--border-subtle)' }}>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setCurrentStep('details')}
              style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
            >
              <ChevronLeft size={16} /> {_ts('back_basic_details_ec53f8')}
            </button>

            <div style={{ display: 'flex', gap: '10px' }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  setAssignedTrainerId(null);
                  setCurrentStep('students');
                }}
              >
                {_ts('skip_trainer_assignment_24cf00')}
              </button>

              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setCurrentStep('students')}
                style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 24px' }}
              >
                {_ts('next_select_students_86d32a')} <ChevronRight size={16} />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* STEP 3: STUDENT ENROLLMENT                                                */}
      {/* ========================================================================= */}
      {currentStep === 'students' && (
        <div className="card" style={{ padding: '28px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '20px', borderBottom: '1px solid var(--border-subtle)', paddingBottom: '16px', flexWrap: 'wrap', gap: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <div style={{ width: '38px', height: '38px', borderRadius: '10px', background: 'var(--primary-light)', color: 'var(--primary)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <GraduationCap size={20} />
              </div>
              <div>
                <h2 style={{ fontSize: '1.25rem', margin: 0 }}>{_ts('step_3_student_selection_multi_d_97ba3a')}</h2>
                <p className="text-muted text-xs" style={{ margin: '2px 0 0 0' }}>
                  {_ts('filter_students_by_department_ve_e8e82b')} {capacity}{_ts('seat_limit_46a553')}
                </p>
              </div>
            </div>

            <div style={{
              background: 'var(--bg-surface)',
              border: '1px solid var(--border-subtle)',
              borderRadius: 'var(--radius-md)',
              padding: '8px 16px',
              textAlign: 'right'
            }}>
              <span style={{ fontSize: '1.15rem', fontWeight: 800, color: selectedStudentIds.length >= capacity ? 'var(--danger)' : 'var(--primary)' }}>
                {selectedStudentIds.length} / {capacity}
              </span>
              <span className="text-muted text-xs" style={{ display: 'block' }}>
                {_ts('seats_allocated_4f696a')}{Math.max(0, capacity - selectedStudentIds.length)} {_ts('open_47e3fe')}
              </span>
            </div>
          </div>

          {/* Capacity warning alert */}
          {studentCapacityNotice && (
            <div style={{
              background: 'var(--warning-bg)',
              border: '1px solid var(--warning-border)',
              color: 'var(--warning)',
              padding: '10px 14px',
              borderRadius: 'var(--radius-md)',
              marginBottom: '16px',
              fontSize: '0.85rem',
              display: 'flex',
              alignItems: 'center',
              gap: '8px'
            }}>
              <AlertTriangle size={16} />
              <span>{studentCapacityNotice}</span>
            </div>
          )}

          {/* Department breakdown pills */}
          {selectedStudentsByDepartment.length > 0 && (
            <div style={{ display: 'flex', gap: '8px', marginBottom: '16px', flexWrap: 'wrap' }}>
              <span className="text-muted text-xs font-semibold" style={{ alignSelf: 'center' }}>
                {_ts('roster_distribution_1ccc14')}
              </span>
              {selectedStudentsByDepartment.map(dept => (
                <span key={dept.departmentName} className="badge badge-draft" style={{ fontSize: '0.75rem' }}>
                  {dept.departmentName}: <strong>{dept.students.length}</strong>
                </span>
              ))}
            </div>
          )}

          {/* Filter & Batch Actions */}
          <div style={{ display: 'flex', gap: '12px', marginBottom: '16px', flexWrap: 'wrap', alignItems: 'center' }}>
            <div style={{ minWidth: '220px' }}>
              <select
                className="form-select"
                value={studentDeptFilter}
                onChange={(e) => setStudentDeptFilter(e.target.value)}
              >
                <option value="all">{_ts('all_departments_5d1f7c')}{allStudents.length} {_ts('scholars_e821c2')}</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>{d.name}</option>
                ))}
              </select>
            </div>

            <div style={{ position: 'relative', flex: 1, minWidth: '240px' }}>
              <Search size={15} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
              <input
                type="text"
                placeholder={_ts('search_scholars_by_name_roll_no__ec2918')}
                className="form-input"
                style={{ paddingLeft: '36px' }}
                value={studentSearch}
                onChange={(e) => setStudentSearch(e.target.value)}
              />
            </div>

            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={handleSelectAllVisibleInDept}
              disabled={selectedStudentIds.length >= capacity}
            >
              {_ts('select_all_visible_b8f966')}
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={handleDeselectAllVisibleInDept}
            >
              {_ts('deselect_all_visible_51b4de')}
            </button>
          </div>

          {/* Candidate Students Table */}
          <div className="table-container" style={{ maxHeight: '360px', overflowY: 'auto' }}>
            <table className="table">
              <thead>
                <tr>
                  <th style={{ width: '40px' }}>{_ts('select_e06262')}</th>
                  <th>{_ts('student_scholar_5a9db0')}</th>
                  <th>{_ts('student_id_roll_no_27a76f')}</th>
                  <th>{_ts('department_1d17cb')}</th>
                  <th>{_ts('institutional_email_7400ae')}</th>
                  <th>{_ts('academic_status_99ab93')}</th>
                </tr>
              </thead>
              <tbody>
                {filteredStudents.length === 0 ? (
                  <tr>
                    <td colSpan={6} style={{ textAlign: 'center', padding: '30px', color: 'var(--text-muted)' }}>
                      {_ts('no_scholars_found_matching_the_s_b3faad')}
                    </td>
                  </tr>
                ) : (
                  filteredStudents.map((st) => {
                    const isSelected = selectedStudentIds.includes(st.id);
                    const dept = departments.find(d => d.id === st.departmentId);

                    return (
                      <tr
                        key={st.id}
                        onClick={() => handleToggleStudent(st)}
                        style={{
                          cursor: 'pointer',
                          background: isSelected ? 'var(--primary-light)' : undefined
                        }}
                      >
                        <td>
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => handleToggleStudent(st)}
                            onClick={(e) => e.stopPropagation()}
                          />
                        </td>
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                            <div style={{
                              width: '30px',
                              height: '30px',
                              borderRadius: '50%',
                              background: isSelected ? 'var(--primary)' : 'var(--bg-input)',
                              color: isSelected ? '#fff' : 'var(--text-main)',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              fontWeight: 700,
                              fontSize: '0.8rem'
                            }}>
                              {st.firstName[0]}
                            </div>
                            <span style={{ fontWeight: 600 }}>{st.displayName}</span>
                          </div>
                        </td>
                        <td>
                          <code style={{ fontSize: '0.8rem' }}>{st.rollNo || st.id}</code>
                        </td>
                        <td>
                          <span className="badge badge-draft">{dept?.name || 'General Department'}</span>
                        </td>
                        <td className="text-muted text-xs">{st.email}</td>
                        <td>
                          <span className={`badge badge-${st.status === 'active' ? 'active' : 'draft'}`}>
                            {st.status}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Action Footer */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '32px', paddingTop: '20px', borderTop: '1px solid var(--border-subtle)' }}>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setCurrentStep('trainer')}
              style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
            >
              <ChevronLeft size={16} /> {_ts('back_assign_trainer_9a3df2')}
            </button>

            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setCurrentStep('review')}
              style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 24px' }}
            >
              {_ts('next_final_review_confirmation_ccb165')} <ChevronRight size={16} />
            </button>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* STEP 4: FINAL REVIEW & CONFIRMATION                                       */}
      {/* ========================================================================= */}
      {currentStep === 'review' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
          {/* Summary KPI Banner */}
          <div
            className="card"
            style={{
              padding: '24px',
              background: 'linear-gradient(135deg, var(--bg-card) 0%, rgba(99, 102, 241, 0.08) 100%)',
              border: '1px solid var(--border-light)'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap', gap: '16px' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
                  <span className="badge badge-primary" style={{ fontFamily: 'var(--font-mono)' }}>
                    {code.toUpperCase()}
                  </span>
                  <span className="badge badge-active">{_ts('ready_for_activation_9f8130')}</span>
                </div>
                <h2 style={{ fontSize: '1.75rem', margin: '0 0 6px 0' }}>
                  {name}
                </h2>
                <p className="text-secondary text-sm" style={{ margin: 0 }}>
                  {_ts('associated_with_bdf4f1')} <strong>{selectedCourse?.title}</strong> ({selectedCourse?.category})
                </p>
              </div>

              <div style={{
                background: 'var(--bg-surface)',
                border: '1px solid var(--border-subtle)',
                borderRadius: 'var(--radius-md)',
                padding: '12px 18px',
                textAlign: 'right'
              }}>
                <div style={{ fontSize: '1.5rem', fontWeight: 800, color: 'var(--primary)' }}>
                  {selectedStudentIds.length} / {capacity}
                </div>
                <div className="text-muted text-xs font-semibold">
                  {_ts('initial_enrolled_scholars_43bb68')}
                </div>
              </div>
            </div>
          </div>

          {/* Detailed Verification Grid */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px' }}>
            {/* Cohort Schedule Card */}
            <div className="card" style={{ padding: '20px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '14px' }}>
                <Calendar size={18} color="var(--primary)" />
                <h3 style={{ fontSize: '1.05rem', margin: 0 }}>{_ts('cohort_academic_timeline_f014b4')}</h3>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '0.85rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid var(--border-subtle)', paddingBottom: '6px' }}>
                  <span className="text-muted">{_ts('start_date_a9e97e')}</span>
                  <strong>{new Date(startDate).toLocaleDateString([], { dateStyle: 'medium' })}</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid var(--border-subtle)', paddingBottom: '6px' }}>
                  <span className="text-muted">{_ts('end_date_24b142')}</span>
                  <strong>{new Date(endDate).toLocaleDateString([], { dateStyle: 'medium' })}</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid var(--border-subtle)', paddingBottom: '6px' }}>
                  <span className="text-muted">{_ts('maximum_seats_6ced80')}</span>
                  <strong>{capacity} {_ts('students_aba064')}</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span className="text-muted">{_ts('curriculum_modules_242eeb')}</span>
                  <strong>{selectedCourse?.modules?.length || 3} {_ts('instructional_modules_ea628c')}</strong>
                </div>
              </div>
            </div>

            {/* Assigned Trainer Card */}
            <div className="card" style={{ padding: '20px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '14px' }}>
                <ShieldCheck size={18} color="var(--success)" />
                <h3 style={{ fontSize: '1.05rem', margin: 0 }}>{_ts('lead_faculty_instructor_ed18ba')}</h3>
              </div>
              {assignedTrainer ? (
                <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                  <div style={{
                    width: '46px',
                    height: '46px',
                    borderRadius: '50%',
                    background: 'var(--primary-light)',
                    color: 'var(--primary)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontWeight: 700,
                    fontSize: '1rem'
                  }}>
                    {assignedTrainer.firstName[0]}{assignedTrainer.lastName[0]}
                  </div>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '1rem' }}>{assignedTrainer.displayName}</div>
                    <div className="text-muted text-xs">
                      {departments.find(d => d.id === assignedTrainer.departmentId)?.name || 'General Department'} {_ts('bull_8d0ebc')} {assignedTrainer.email}
                    </div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '2px' }}>
                      {assignedTrainer.specialization || 'Lead Instructor'}
                    </div>
                  </div>
                </div>
              ) : (
                <div style={{
                  background: 'var(--warning-bg)',
                  border: '1px solid var(--warning-border)',
                  color: 'var(--warning)',
                  padding: '12px',
                  borderRadius: 'var(--radius-sm)',
                  fontSize: '0.85rem'
                }}>
                  {_ts('no_faculty_appointed_yet_you_can_4af572')}
                </div>
              )}
            </div>
          </div>

          {/* Enrolled Students Roster Review */}
          <div className="card" style={{ padding: '20px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px', flexWrap: 'wrap', gap: '8px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <UsersRound size={18} color="var(--primary)" />
                <h3 style={{ fontSize: '1.05rem', margin: 0 }}>
                  {_ts('enrolled_students_summary_766f4a')}{selectedStudentIds.length} {_ts('of_8bf885')} {capacity})
                </h3>
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setCurrentStep('students')}
              >
                {_ts('modify_student_list_1283f5')}
              </button>
            </div>

            {selectedStudentsList.length === 0 ? (
              <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)' }}>
                {_ts('no_students_enrolled_in_this_ini_ae1451')}
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                {selectedStudentsByDepartment.map(dept => (
                  <div key={dept.departmentName} style={{ border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-md)', padding: '12px' }}>
                    <div style={{ fontWeight: 700, fontSize: '0.85rem', marginBottom: '8px', color: 'var(--primary)' }}>
                      {dept.departmentName} ({dept.students.length} {_ts('students_ba4567')}
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                      {dept.students.map(st => (
                        <span
                          key={st.id}
                          className="badge badge-secondary"
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '6px',
                            padding: '4px 8px',
                            fontSize: '0.75rem'
                          }}
                        >
                          {st.displayName} ({st.rollNo || st.id})
                          <button
                            type="button"
                            onClick={() => handleRemoveSelectedStudent(st.id)}
                            style={{ background: 'transparent', border: 'none', padding: 0, cursor: 'pointer', color: 'var(--text-muted)' }}
                          >
                            <X size={12} />
                          </button>
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Creation Error Alert */}
          {submitError && (
            <div
              role="alert"
              style={{
                background: 'rgba(239, 68, 68, 0.08)',
                border: '1px solid rgba(239, 68, 68, 0.3)',
                borderLeft: '4px solid #ef4444',
                color: 'var(--text-main)',
                padding: '14px 18px',
                borderRadius: '8px',
                marginTop: '20px',
                display: 'flex',
                alignItems: 'center',
                gap: '12px'
              }}
            >
              <AlertCircle size={20} color="#ef4444" style={{ flexShrink: 0 }} />
              <div>
                <div style={{ fontWeight: 600, fontSize: '0.9rem', color: '#ef4444' }}>
                  {_ts('creation_failed_3d0686')}
                </div>
                <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                  {submitError}
                </div>
              </div>
            </div>
          )}

          {/* Action Footer */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '16px', paddingTop: '20px', borderTop: '1px solid var(--border-subtle)' }}>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setCurrentStep('students')}
              style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
            >
              <ChevronLeft size={16} /> {_ts('back_edit_students_37a33f')}
            </button>

            <div style={{ display: 'flex', gap: '12px' }}>
              <Link to="/cohorts" className="btn btn-secondary">
                {_ts('cancel_ea4788')}
              </Link>
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleFinalSubmit}
                disabled={isSubmitting}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  padding: '10px 28px',
                  fontWeight: 700
                }}
              >
                <CheckCircle2 size={16} />
                {isSubmitting ? _ts('creating_cohort_020d74') : _ts('confirm_create_cohort_639b15')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
