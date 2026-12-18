import React, { useState, useMemo, useEffect } from 'react';
import { Cohort, Course, Department, User } from '../../types';
import { useDepartmentStore } from '../../lib/departmentStore';
import { useCourseStore } from '../../lib/courseStore';

import { usePeopleStore } from '../../lib/peopleStore';
import { cohortApi } from '../../lib/cohortApiService';
import {
  X, Check, ChevronRight, ChevronLeft, Calendar, BookOpen,
  User as UserIcon, UsersRound, Search, AlertCircle, Plus,
  Trash2, ShieldCheck, CheckCircle2, AlertTriangle, Layers,
  GraduationCap, Sparkles
} from 'lucide-react';
import { useTranslation } from 'react-i18next';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onCohortCreated: (newCohort: Cohort) => void;
  existingCohorts: Cohort[];
  currentOrganizationId?: string;
}

type WizardStep = 'details' | 'trainer' | 'students' | 'review';

export const CohortCreateWizardModal: React.FC<Props> = ({
  isOpen,
  onClose,
  onCohortCreated,
  existingCohorts,
  currentOrganizationId = 'org-001'
}) => {
  const { t: _ts } = useTranslation('screens');
  // Wizard Navigation
  const [currentStep, setCurrentStep] = useState<WizardStep>('details');
  const [showDiscardConfirm, setShowDiscardConfirm] = useState(false);

  // Step 1: Basic Details
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [isLoadingCode, setIsLoadingCode] = useState(false);
  const [codeLoadError, setCodeLoadError] = useState<string | null>(null);
  const [courseId, setCourseId] = useState<string>(useCourseStore.getState().courses[0]?.id || '');
  const [startDate, setStartDate] = useState('2026-11-01');
  const [endDate, setEndDate] = useState('2027-02-28');
  const [capacity, setCapacity] = useState<number>(30);
  const [step1Errors, setStep1Errors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!isOpen) return;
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
  }, [isOpen]);

  // Step 2: Trainer Assignment
  const [trainerDeptFilter, setTrainerDeptFilter] = useState<string>('all');
  const [trainerSearch, setTrainerSearch] = useState('');
  const [assignedTrainerId, setAssignedTrainerId] = useState<string | null>(null);
  const [trainerError, setTrainerError] = useState<string | null>(null);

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

  // Institution Departments & All Users
  const institutionDepartments = useMemo(() => {
    return useDepartmentStore.getState().departments;
  }, [currentOrganizationId]);

  const allFaculty = useMemo(() => {
    return allUsers.filter(u =>
      (u.activeRole === 'trainer' || u.activeRole === 'instructor') &&
      (!u.organizationId || u.organizationId === currentOrganizationId) &&
      u.status !== 'suspended'
    );
  }, [allUsers, currentOrganizationId]);

  const allStudents = useMemo(() => {
    return allUsers.filter(u =>
      (u.activeRole === 'student' || u.activeRole === 'learner') &&
      (!u.organizationId || u.organizationId === currentOrganizationId)
    );
  }, [allUsers, currentOrganizationId]);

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
      const deptName = institutionDepartments.find(d => d.id === deptId)?.name || 'General / Unassigned';

      if (!map.has(deptId)) {
        map.set(deptId, { departmentName: deptName, students: [] });
      }
      map.get(deptId)!.students.push(student);
    });

    return Array.from(map.values());
  }, [selectedStudentsList, institutionDepartments]);

  // Filtered trainers for Step 2
  const filteredTrainers = useMemo(() => {
    return allFaculty.filter(trainer => {
      const matchesDept = trainerDeptFilter === 'all' || trainer.departmentId === trainerDeptFilter;
      const query = trainerSearch.toLowerCase().trim();
      const matchesSearch =
        !query ||
        trainer.displayName.toLowerCase().includes(query) ||
        trainer.id.toLowerCase().includes(query) ||
        (trainer.specialization && trainer.specialization.toLowerCase().includes(query));
      return matchesDept && matchesSearch;
    });
  }, [allFaculty, trainerDeptFilter, trainerSearch]);

  // Filtered students for Step 3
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

  // Reset wizard to initial blank state
  const resetForm = () => {
    setCurrentStep('details');
    setName('');
    setCode('');
    setCourseId(useCourseStore.getState().courses[0]?.id || '');
    setStartDate('2026-11-01');
    setEndDate('2027-02-28');
    setCapacity(30);
    setStep1Errors({});
    setTrainerDeptFilter('all');
    setTrainerSearch('');
    setAssignedTrainerId(null);
    setTrainerError(null);
    setStudentDeptFilter('all');
    setStudentSearch('');
    setSelectedStudentIds([]);
    setStudentCapacityNotice(null);
    setShowDiscardConfirm(false);
  };

  const isFormDirty = Boolean(
    name || assignedTrainerId || selectedStudentIds.length > 0
  );

  const handleAttemptClose = () => {
    if (isFormDirty) {
      setShowDiscardConfirm(true);
    } else {
      resetForm();
      onClose();
    }
  };

  const handleConfirmDiscard = () => {
    setShowDiscardConfirm(false);
    resetForm();
    onClose();
  };

  // Step 1 Validation
  const validateStep1 = (): boolean => {
    const errors: Record<string, string> = {};

    if (!name.trim()) {
      errors.name = 'Cohort / Class Name is required.';
    }

    if (codeLoadError) {
      errors.code = codeLoadError;
    } else if (!code.trim()) {
      errors.code = isLoadingCode
        ? 'Generating unique batch code, please wait...'
        : 'Batch code could not be generated. Please refresh.';
    }

    if (!startDate) {
      errors.startDate = 'Start Date is required.';
    }

    if (!endDate) {
      errors.endDate = 'End Date is required.';
    }

    if (startDate && endDate && new Date(endDate) < new Date(startDate)) {
      errors.endDate = 'End Date cannot be earlier than Start Date.';
    }

    if (!capacity || capacity < 1) {
      errors.capacity = 'Maximum seat capacity must be at least 1.';
    }

    setStep1Errors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleNextFromStep1 = () => {
    if (validateStep1()) {
      // Suggest department for trainer based on course or default
      if (trainerDeptFilter === 'all') {
        setTrainerDeptFilter('dep-001');
      }
      setCurrentStep('trainer');
    }
  };

  // Step 2 Next
  const handleNextFromStep2 = () => {
    if (!assignedTrainerId) {
      setTrainerError('Please select and assign a trainer for this cohort before proceeding.');
      return;
    }
    setTrainerError(null);
    setCurrentStep('students');
  };

  // Step 3 Add / Remove Student
  const handleToggleStudent = (student: User) => {
    if (student.status === 'suspended') {
      return;
    }

    const isAlreadySelected = selectedStudentIds.includes(student.id);

    if (isAlreadySelected) {
      // Remove student
      setSelectedStudentIds(prev => prev.filter(id => id !== student.id));
      setStudentCapacityNotice(null);
    } else {
      // Check maximum seat capacity
      if (selectedStudentIds.length >= capacity) {
        setStudentCapacityNotice(
          `Maximum seat capacity of ${capacity} students has been reached. Increase capacity in Step 1 or remove students to add more.`
        );
        return;
      }
      setSelectedStudentIds(prev => [...prev, student.id]);
      setStudentCapacityNotice(null);
    }
  };

  const handleRemoveSelectedStudent = (studentId: string) => {
    setSelectedStudentIds(prev => prev.filter(id => id !== studentId));
    setStudentCapacityNotice(null);
  };

  // Final Step 4 Submission
  const handleCreateCohort = () => {
    if (!validateStep1()) {
      setCurrentStep('details');
      return;
    }

    if (!assignedTrainerId) {
      setCurrentStep('trainer');
      setTrainerError('Trainer assignment is required.');
      return;
    }

    if (selectedStudentIds.length > capacity) {
      setCurrentStep('students');
      setStudentCapacityNotice(`Selected students (${selectedStudentIds.length}) exceed maximum capacity (${capacity}).`);
      return;
    }

    const newCohort: Cohort = {
      id: `coh-${Date.now()}`,
      name: name.trim(),
      code: code.trim().toUpperCase(),
      organizationId: currentOrganizationId,
      courseId: courseId,
      instructors: [assignedTrainerId],
      instructorIds: [assignedTrainerId],
      departmentId: assignedTrainer?.departmentId || 'dep-001',
      studentIds: selectedStudentIds,
      startDate,
      endDate,
      learnerCount: selectedStudentIds.length,
      capacity,
      status: new Date(startDate) > new Date() ? 'scheduled' : 'active',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    onCohortCreated(newCohort);
    resetForm();
    onClose();
  };

  if (!isOpen) return null;

  const remainingSeats = Math.max(0, capacity - selectedStudentIds.length);
  const capacityPercent = Math.min(100, Math.round((selectedStudentIds.length / (capacity || 1)) * 100));

  return (
    <div className="modal-overlay" onClick={handleAttemptClose}>
      <div
        className="modal-card"
        style={{
          maxWidth: '840px',
          width: '94%',
          maxHeight: '92vh',
          display: 'flex',
          flexDirection: 'column'
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="modal-header" style={{ padding: '18px 24px', borderBottom: 'none' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div
              style={{
                width: '40px',
                height: '40px',
                borderRadius: '12px',
                background: 'rgba(255, 255, 255, 0.18)',
                color: '#ffffff',
                border: '1px solid rgba(255, 255, 255, 0.3)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                boxShadow: '0 4px 12px rgba(84, 71, 255, 0.3)'
              }}
            >
              <UsersRound size={20} />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <h3 style={{ fontSize: '1.2rem', margin: 0, fontWeight: 800, color: '#FFFFFF' }}>
                  {_ts('create_new_cohort_batch_864d7f')}
                </h3>
                <span
                  style={{
                    background: 'rgba(255, 255, 255, 0.22)',
                    border: '1px solid rgba(255, 255, 255, 0.35)',
                    color: '#FFFFFF',
                    padding: '2px 8px',
                    borderRadius: '999px',
                    fontSize: '0.7rem',
                    fontWeight: 700
                  }}
                >
                  {_ts('multi_step_workflow_2c49f7')}
                </span>
              </div>
              <p style={{ margin: '2px 0 0 0', fontSize: '0.78rem', color: 'rgba(255, 255, 255, 0.85)' }}>
                {_ts('configure_academic_section_detai_cee83a')}
              </p>
            </div>
          </div>
          <button
            onClick={handleAttemptClose}
            style={{
              padding: '6px',
              borderRadius: '8px',
              color: '#FFFFFF',
              background: 'rgba(255, 255, 255, 0.12)',
              border: 'none',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              transition: 'all 0.15s ease'
            }}
            title={_ts('close_dialog_3c62b9')}
            aria-label={_ts('close_dialog_3c62b9')}
          >
            <X size={18} />
          </button>
        </div>

        {/* Step Indicator Header */}
        <div
          style={{
            background: 'var(--bg-card)',
            padding: '14px 24px',
            borderBottom: '1px solid var(--border-subtle)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '8px',
            overflowX: 'auto'
          }}
        >
          {/* Step 1 Pill */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              opacity: currentStep === 'details' ? 1 : 0.8,
              cursor: 'pointer'
            }}
            onClick={() => setCurrentStep('details')}
          >
            <div
              style={{
                width: '26px',
                height: '26px',
                borderRadius: '50%',
                background: currentStep === 'details'
                  ? 'var(--primary)'
                  : (name && code ? 'var(--success)' : 'var(--bg-input)'),
                color: currentStep === 'details' || (name && code) ? '#ffffff' : 'var(--text-muted)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '0.75rem',
                fontWeight: 700,
                border: currentStep === 'details' ? '2px solid var(--primary-light)' : '1px solid var(--border-subtle)'
              }}
            >
              {name && code && currentStep !== 'details' ? <Check size={14} /> : '1'}
            </div>
            <div style={{ textAlign: 'left' }}>
              <div style={{
                fontSize: '0.8rem',
                fontWeight: 700,
                color: currentStep === 'details' ? 'var(--primary)' : 'var(--text-main)'
              }}>
                1. Cohort Details
              </div>
              <div className="text-muted" style={{ fontSize: '0.7rem' }}>
                {_ts('name_course_dates_7b0535')}
              </div>
            </div>
          </div>

          <ChevronRight size={16} color="var(--text-muted)" style={{ flexShrink: 0 }} />

          {/* Step 2 Pill */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              opacity: currentStep === 'trainer' ? 1 : 0.8,
              cursor: name && code ? 'pointer' : 'default'
            }}
            onClick={() => {
              if (validateStep1()) setCurrentStep('trainer');
            }}
          >
            <div
              style={{
                width: '26px',
                height: '26px',
                borderRadius: '50%',
                background: currentStep === 'trainer'
                  ? 'var(--primary)'
                  : (assignedTrainerId ? 'var(--success)' : 'var(--bg-input)'),
                color: currentStep === 'trainer' || assignedTrainerId ? '#ffffff' : 'var(--text-muted)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '0.75rem',
                fontWeight: 700,
                border: currentStep === 'trainer' ? '2px solid var(--primary-light)' : '1px solid var(--border-subtle)'
              }}
            >
              {assignedTrainerId && currentStep !== 'trainer' ? <Check size={14} /> : '2'}
            </div>
            <div style={{ textAlign: 'left' }}>
              <div style={{
                fontSize: '0.8rem',
                fontWeight: 700,
                color: currentStep === 'trainer' ? 'var(--primary)' : 'var(--text-main)'
              }}>
                2. Assign Trainer
              </div>
              <div className="text-muted" style={{ fontSize: '0.7rem' }}>
                {assignedTrainer ? assignedTrainer.displayName.split(' ')[0] : _ts('department_faculty_98f8f1')}
              </div>
            </div>
          </div>

          <ChevronRight size={16} color="var(--text-muted)" style={{ flexShrink: 0 }} />

          {/* Step 3 Pill */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              opacity: currentStep === 'students' ? 1 : 0.8,
              cursor: assignedTrainerId ? 'pointer' : 'default'
            }}
            onClick={() => {
              if (validateStep1() && assignedTrainerId) setCurrentStep('students');
            }}
          >
            <div
              style={{
                width: '26px',
                height: '26px',
                borderRadius: '50%',
                background: currentStep === 'students'
                  ? 'var(--primary)'
                  : (selectedStudentIds.length > 0 ? 'var(--success)' : 'var(--bg-input)'),
                color: currentStep === 'students' || selectedStudentIds.length > 0 ? '#ffffff' : 'var(--text-muted)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '0.75rem',
                fontWeight: 700,
                border: currentStep === 'students' ? '2px solid var(--primary-light)' : '1px solid var(--border-subtle)'
              }}
            >
              {selectedStudentIds.length > 0 && currentStep !== 'students' ? <Check size={14} /> : '3'}
            </div>
            <div style={{ textAlign: 'left' }}>
              <div style={{
                fontSize: '0.8rem',
                fontWeight: 700,
                color: currentStep === 'students' ? 'var(--primary)' : 'var(--text-main)'
              }}>
                3. Enroll Students
              </div>
              <div className="text-muted" style={{ fontSize: '0.7rem' }}>
                {selectedStudentIds.length} {_ts('added_b33bc6')}{remainingSeats} {_ts('seats_left_1fb509')}
              </div>
            </div>
          </div>

          <ChevronRight size={16} color="var(--text-muted)" style={{ flexShrink: 0 }} />

          {/* Step 4 Pill */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              opacity: currentStep === 'review' ? 1 : 0.8,
              cursor: (name && assignedTrainerId) ? 'pointer' : 'default'
            }}
            onClick={() => {
              if (validateStep1() && assignedTrainerId) setCurrentStep('review');
            }}
          >
            <div
              style={{
                width: '26px',
                height: '26px',
                borderRadius: '50%',
                background: currentStep === 'review' ? 'var(--primary)' : 'var(--bg-input)',
                color: currentStep === 'review' ? '#ffffff' : 'var(--text-muted)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '0.75rem',
                fontWeight: 700,
                border: currentStep === 'review' ? '2px solid var(--primary-light)' : '1px solid var(--border-subtle)'
              }}
            >
              4
            </div>
            <div style={{ textAlign: 'left' }}>
              <div style={{
                fontSize: '0.8rem',
                fontWeight: 700,
                color: currentStep === 'review' ? 'var(--primary)' : 'var(--text-main)'
              }}>
                4. Review & Create
              </div>
              <div className="text-muted" style={{ fontSize: '0.7rem' }}>
                {_ts('final_verification_08ad62')}
              </div>
            </div>
          </div>
        </div>

        {/* Modal Body */}
        <div className="modal-body" style={{ flex: 1, padding: '24px', overflowY: 'auto' }}>
          {/* STEP 1: Basic Cohort Details */}
          {currentStep === 'details' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
              <div style={{
                background: 'var(--primary-light)',
                border: '1px solid rgba(99, 102, 241, 0.25)',
                padding: '14px 16px',
                borderRadius: 'var(--radius-md)',
                display: 'flex',
                alignItems: 'flex-start',
                gap: '12px'
              }}>
                <Sparkles size={20} color="var(--primary)" style={{ flexShrink: 0, marginTop: '2px' }} />
                <div>
                  <h4 style={{ margin: 0, fontSize: '0.9rem', color: 'var(--text-main)' }}>
                    {_ts('step_1_define_cohort_academic_sc_6b8eab')}
                  </h4>
                  <p className="text-secondary text-xs" style={{ margin: '4px 0 0 0' }}>
                    {_ts('provide_the_official_cohort_name_985555')}
                  </p>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1.3fr 1fr', gap: '16px' }}>
                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label">
                    {_ts('cohort_class_name_14e2f5')} <span className="required">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder={_ts('e_g_fall_2026_full_stack_web_dev_b0dd7b')}
                    className="form-input"
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value);
                      if (step1Errors.name) setStep1Errors({ ...step1Errors, name: '' });
                    }}
                  />
                  {step1Errors.name && (
                    <span className="form-error">
                      <AlertCircle size={12} /> {step1Errors.name}
                    </span>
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
                    className="form-input"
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
                    <span className="form-error">
                      <AlertCircle size={12} /> {step1Errors.code}
                    </span>
                  ) : (
                    <span className="form-helper">
                      {_ts('automatically_generated_unique_c_eb0063')}
                    </span>
                  )}
                </div>
              </div>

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
                      {c.title} ({c.category} {_ts('bull_8d0ebc')} {c.modules?.length || 0} {_ts('modules_8c8b2a')}
                    </option>
                  ))}
                </select>
                {selectedCourse && (
                  <div style={{
                    marginTop: '8px',
                    padding: '10px 14px',
                    borderRadius: 'var(--radius-md)',
                    background: 'var(--bg-input)',
                    border: '1px solid var(--border-subtle)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    fontSize: '0.8rem'
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <BookOpen size={14} color="var(--primary)" />
                      <span>{selectedCourse.shortDescription || selectedCourse.description.slice(0, 80) + '...'}</span>
                    </div>
                    <span className="badge badge-primary">{selectedCourse.category}</span>
                  </div>
                )}
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '16px' }}>
                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label">
                    {_ts('start_date_db3794')} <span className="required">*</span>
                  </label>
                  <input
                    type="date"
                    required
                    className="form-input"
                    value={startDate}
                    onChange={(e) => {
                      setStartDate(e.target.value);
                      if (step1Errors.startDate || step1Errors.endDate) {
                        setStep1Errors({ ...step1Errors, startDate: '', endDate: '' });
                      }
                    }}
                  />
                  {step1Errors.startDate && (
                    <span className="form-error">
                      <AlertCircle size={12} /> {step1Errors.startDate}
                    </span>
                  )}
                </div>

                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label">
                    {_ts('end_date_3c1429')} <span className="required">*</span>
                  </label>
                  <input
                    type="date"
                    required
                    className="form-input"
                    value={endDate}
                    onChange={(e) => {
                      setEndDate(e.target.value);
                      if (step1Errors.endDate) setStep1Errors({ ...step1Errors, endDate: '' });
                    }}
                  />
                  {step1Errors.endDate && (
                    <span className="form-error">
                      <AlertCircle size={12} /> {step1Errors.endDate}
                    </span>
                  )}
                </div>

                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label">
                    {_ts('max_seat_capacity_6755da')} <span className="required">*</span>
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="500"
                    required
                    className="form-input"
                    value={capacity}
                    onChange={(e) => {
                      const val = parseInt(e.target.value, 10);
                      setCapacity(isNaN(val) ? 1 : Math.max(1, val));
                      if (step1Errors.capacity) setStep1Errors({ ...step1Errors, capacity: '' });
                    }}
                  />
                  {step1Errors.capacity ? (
                    <span className="form-error">
                      <AlertCircle size={12} /> {step1Errors.capacity}
                    </span>
                  ) : (
                    <span className="form-helper">
                      {_ts('maximum_student_enrollment_thres_e6d7b6')}
                    </span>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* STEP 2: Assign Trainer */}
          {currentStep === 'trainer' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
              <div style={{
                background: 'var(--primary-light)',
                border: '1px solid rgba(99, 102, 241, 0.25)',
                padding: '14px 16px',
                borderRadius: 'var(--radius-md)',
                display: 'flex',
                alignItems: 'flex-start',
                gap: '12px'
              }}>
                <ShieldCheck size={20} color="var(--primary)" style={{ flexShrink: 0, marginTop: '2px' }} />
                <div>
                  <h4 style={{ margin: 0, fontSize: '0.9rem', color: 'var(--text-main)' }}>
                    {_ts('step_2_assign_certified_faculty__caf1f5')}
                  </h4>
                  <p className="text-secondary text-xs" style={{ margin: '4px 0 0 0' }}>
                    {_ts('select_a_department_to_filter_fa_76ea29')}
                  </p>
                </div>
              </div>

              {trainerError && (
                <div style={{
                  background: 'var(--danger-bg)',
                  border: '1px solid var(--danger-border)',
                  color: 'var(--danger)',
                  padding: '10px 14px',
                  borderRadius: 'var(--radius-md)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  fontSize: '0.85rem'
                }}>
                  <AlertCircle size={16} />
                  <span>{trainerError}</span>
                </div>
              )}

              {/* Department & Trainer Search Bar */}
              <div style={{
                display: 'grid',
                gridTemplateColumns: '1.2fr 1.8fr',
                gap: '12px',
                background: 'var(--bg-card)',
                padding: '14px',
                borderRadius: 'var(--radius-md)',
                border: '1px solid var(--border-subtle)'
              }}>
                <div>
                  <label className="form-label" style={{ fontSize: '0.775rem' }}>
                    {_ts('select_department_a384e3')}
                  </label>
                  <select
                    className="form-select"
                    value={trainerDeptFilter}
                    onChange={(e) => setTrainerDeptFilter(e.target.value)}
                  >
                    <option value="all">{_ts('all_institution_departments_842956')}</option>
                    {institutionDepartments.map(d => (
                      <option key={d.id} value={d.id}>{d.name}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="form-label" style={{ fontSize: '0.775rem' }}>
                    {_ts('search_trainer_by_name_or_id_9b2f91')}
                  </label>
                  <div style={{ position: 'relative' }}>
                    <Search size={15} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                    <input
                      type="text"
                      placeholder={_ts('e_g_dr_james_wilson_u_004_python_099cba')}
                      className="form-input"
                      style={{ paddingLeft: '36px' }}
                      value={trainerSearch}
                      onChange={(e) => setTrainerSearch(e.target.value)}
                    />
                  </div>
                </div>
              </div>

              {/* Assigned Trainer Banner if selected */}
              {assignedTrainer && (
                <div style={{
                  background: 'rgba(16, 185, 129, 0.1)',
                  border: '1px solid var(--success-border)',
                  borderRadius: 'var(--radius-md)',
                  padding: '12px 16px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '12px'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <div style={{
                      width: '36px',
                      height: '36px',
                      borderRadius: '50%',
                      background: 'var(--success)',
                      color: '#ffffff',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center'
                    }}>
                      <Check size={18} />
                    </div>
                    <div>
                      <div style={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--text-main)' }}>
                        {_ts('assigned_trainer_d61f76')} {assignedTrainer.displayName}
                      </div>
                      <div className="text-muted text-xs">
                        {_ts('id_e0f0b0')} <code style={{ color: 'var(--text-main)' }}>{assignedTrainer.id}</code> {_ts('bull_8d0ebc')}{' '}
                        {institutionDepartments.find(d => d.id === assignedTrainer.departmentId)?.name || 'Faculty Department'}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => setAssignedTrainerId(null)}
                    style={{ color: 'var(--danger)' }}
                  >
                    {_ts('unassign_e4f89a')}
                  </button>
                </div>
              )}

              {/* Trainer Cards List */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', maxHeight: '320px', overflowY: 'auto' }}>
                {filteredTrainers.length === 0 ? (
                  <div style={{
                    padding: '36px 20px',
                    textAlign: 'center',
                    background: 'var(--bg-input)',
                    borderRadius: 'var(--radius-md)',
                    border: '1px dashed var(--border-subtle)'
                  }}>
                    <UserIcon size={32} color="var(--text-muted)" style={{ margin: '0 auto 8px auto', display: 'block' }} />
                    <p style={{ fontWeight: 600, margin: '0 0 4px 0', fontSize: '0.9rem' }}>
                      {_ts('no_trainers_found_62bc92')}
                    </p>
                    <p className="text-muted text-xs" style={{ margin: 0 }}>
                      {_ts('no_faculty_members_match_the_sel_3c9e12')}
                    </p>
                  </div>
                ) : (
                  filteredTrainers.map((trainer) => {
                    const isSelected = assignedTrainerId === trainer.id;
                    const deptName = institutionDepartments.find(d => d.id === trainer.departmentId)?.name || 'General Faculty';
                    const isCourseExpert =
                      trainer.eligibleCourseIds?.includes(courseId) ||
                      selectedCourse?.instructors?.includes(trainer.id);

                    return (
                      <div
                        key={trainer.id}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          padding: '14px 18px',
                          borderRadius: 'var(--radius-md)',
                          background: isSelected ? 'var(--primary-light)' : 'var(--bg-card)',
                          border: isSelected
                            ? '2px solid var(--primary)'
                            : '1px solid var(--border-subtle)',
                          transition: 'var(--transition)',
                          boxShadow: isSelected ? '0 0 12px var(--primary-glow)' : 'none'
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                          <div style={{
                            width: '42px',
                            height: '42px',
                            borderRadius: '50%',
                            background: isSelected ? 'var(--primary)' : 'var(--bg-surface)',
                            color: isSelected ? '#ffffff' : 'var(--primary)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontWeight: 700,
                            fontSize: '0.9rem',
                            border: '1px solid var(--border-subtle)'
                          }}>
                            {trainer.firstName?.[0] || 'T'}{trainer.lastName?.[0] || 'F'}
                          </div>
                          <div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                              <span style={{ fontWeight: 700, fontSize: '0.925rem' }}>
                                {trainer.displayName}
                              </span>
                              <code style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                                {trainer.id}
                              </code>
                              {isCourseExpert ? (
                                <span className="badge badge-active" style={{ fontSize: '0.675rem' }}>
                                  {_ts('course_specialist_f626e0')}
                                </span>
                              ) : (
                                <span className="badge badge-primary" style={{ fontSize: '0.675rem' }}>
                                  {_ts('eligible_faculty_4d7136')}
                                </span>
                              )}
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '3px' }}>
                              <span className="badge badge-draft" style={{ fontSize: '0.7rem' }}>
                                {deptName}
                              </span>
                              <span className="text-muted text-xs">
                                {trainer.specialization || trainer.email}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div>
                          {isSelected ? (
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
                              onClick={() => setAssignedTrainerId(null)}
                            >
                              <Check size={14} /> {_ts('assigned_b12715')}
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => {
                                setAssignedTrainerId(trainer.id);
                                setTrainerError(null);
                              }}
                            >
                              {_ts('assign_trainer_61f1a8')}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {/* STEP 3: Add Students to Cohort */}
          {currentStep === 'students' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
              <div style={{
                background: 'var(--primary-light)',
                border: '1px solid rgba(99, 102, 241, 0.25)',
                padding: '14px 16px',
                borderRadius: 'var(--radius-md)',
                display: 'flex',
                alignItems: 'flex-start',
                gap: '12px'
              }}>
                <GraduationCap size={20} color="var(--primary)" style={{ flexShrink: 0, marginTop: '2px' }} />
                <div>
                  <h4 style={{ margin: 0, fontSize: '0.9rem', color: 'var(--text-main)' }}>
                    {_ts('step_3_multi_department_student__2355a4')}
                  </h4>
                  <p className="text-secondary text-xs" style={{ margin: '4px 0 0 0' }}>
                    {_ts('select_department_a_add_students_0dc3ca')}
                  </p>
                </div>
              </div>

              {studentCapacityNotice && (
                <div style={{
                  background: 'var(--warning-bg)',
                  border: '1px solid var(--warning-border)',
                  color: 'var(--warning)',
                  padding: '10px 14px',
                  borderRadius: 'var(--radius-md)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  fontSize: '0.85rem'
                }}>
                  <AlertTriangle size={16} />
                  <span>{studentCapacityNotice}</span>
                </div>
              )}

              {/* Capacity & Selection Metric Bar */}
              <div style={{
                background: 'var(--bg-card)',
                padding: '14px 18px',
                borderRadius: 'var(--radius-md)',
                border: '1px solid var(--border-subtle)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '16px'
              }}>
                <div style={{ flex: 1, minWidth: '200px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.825rem', marginBottom: '6px' }}>
                    <span style={{ fontWeight: 700 }}>
                      {_ts('selected_students_f190c3')} <span style={{ color: 'var(--primary)' }}>{selectedStudentIds.length}</span> / {capacity}
                    </span>
                    <span className="text-muted text-xs">
                      {remainingSeats} {_ts('seats_remaining_f97727')}{capacityPercent}{_ts('filled_475b0f')}
                    </span>
                  </div>
                  <div className="progress-bar-bg" style={{ height: '7px' }}>
                    <div
                      className="progress-bar-fill"
                      style={{
                        width: `${capacityPercent}%`,
                        background: capacityPercent >= 100
                          ? 'var(--danger)'
                          : capacityPercent >= 80
                          ? 'var(--warning)'
                          : 'var(--primary)'
                      }}
                    />
                  </div>
                </div>

                <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                  <span className="badge badge-primary">
                    {selectedStudentsByDepartment.length} {_ts('depts_represented_85e2e4')}
                  </span>
                  {selectedStudentIds.length > 0 && (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => {
                        setSelectedStudentIds([]);
                        setStudentCapacityNotice(null);
                      }}
                      style={{ color: 'var(--danger)', fontSize: '0.75rem' }}
                    >
                      {_ts('clear_all_e77fef')}
                    </button>
                  )}
                </div>
              </div>

              {/* Department Dropdown and Student Search */}
              <div style={{
                display: 'grid',
                gridTemplateColumns: '1.2fr 1.8fr',
                gap: '12px',
                background: 'var(--bg-card)',
                padding: '14px',
                borderRadius: 'var(--radius-md)',
                border: '1px solid var(--border-subtle)'
              }}>
                <div>
                  <label className="form-label" style={{ fontSize: '0.775rem' }}>
                    {_ts('select_department_to_browse_2ef9cd')}
                  </label>
                  <select
                    className="form-select"
                    value={studentDeptFilter}
                    onChange={(e) => setStudentDeptFilter(e.target.value)}
                  >
                    <option value="all">{_ts('all_departments_148940')}</option>
                    {institutionDepartments.map(d => (
                      <option key={d.id} value={d.id}>{d.name}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="form-label" style={{ fontSize: '0.775rem' }}>
                    {_ts('search_students_name_roll_no_or__50a5d5')}
                  </label>
                  <div style={{ position: 'relative' }}>
                    <Search size={15} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                    <input
                      type="text"
                      placeholder={_ts('e_g_alex_stu_2026_001_u_007_adeb43')}
                      className="form-input"
                      style={{ paddingLeft: '36px' }}
                      value={studentSearch}
                      onChange={(e) => setStudentSearch(e.target.value)}
                    />
                  </div>
                </div>
              </div>

              {/* Student Candidate List */}
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                  <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                    {_ts('available_candidates_4799a1')}{filteredStudents.length} {_ts('students_found_4785fc')}
                  </span>
                  <span className="text-muted text-xs">
                    {_ts('persistent_selection_active_bull_cf6e85')}
                  </span>
                </div>

                <div style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '8px',
                  maxHeight: '260px',
                  overflowY: 'auto',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: 'var(--radius-md)',
                  padding: '8px',
                  background: 'var(--bg-input)'
                }}>
                  {filteredStudents.length === 0 ? (
                    <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                      {_ts('no_students_found_in_this_depart_3348b4')}{studentSearch}".
                    </div>
                  ) : (
                    filteredStudents.map((st) => {
                      const isSelected = selectedStudentIds.includes(st.id);
                      const isSuspended = st.status === 'suspended';
                      const deptName = institutionDepartments.find(d => d.id === st.departmentId)?.name || 'General';
                      const atCapacity = selectedStudentIds.length >= capacity && !isSelected;

                      return (
                        <div
                          key={st.id}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            padding: '10px 14px',
                            borderRadius: 'var(--radius-sm)',
                            background: isSelected ? 'var(--primary-light)' : 'var(--bg-card)',
                            border: isSelected
                              ? '1px solid var(--primary)'
                              : '1px solid var(--border-subtle)',
                            opacity: isSuspended ? 0.6 : 1
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                            <div style={{
                              width: '32px',
                              height: '32px',
                              borderRadius: '50%',
                              background: isSelected ? 'var(--primary)' : 'var(--bg-surface)',
                              color: isSelected ? '#ffffff' : 'var(--text-main)',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              fontWeight: 700,
                              fontSize: '0.8rem'
                            }}>
                              {st.firstName?.[0] || 'S'}
                            </div>
                            <div>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <span style={{ fontWeight: 600, fontSize: '0.875rem' }}>
                                  {st.displayName}
                                </span>
                                <code style={{ fontSize: '0.725rem', color: 'var(--text-muted)' }}>
                                  {st.rollNo || st.id}
                                </code>
                                {isSuspended && (
                                  <span className="badge badge-danger" style={{ fontSize: '0.65rem' }}>
                                    {_ts('suspended_8bf906')}
                                  </span>
                                )}
                              </div>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                                <span className="badge badge-draft" style={{ fontSize: '0.65rem', padding: '1px 6px' }}>
                                  {deptName}
                                </span>
                                <span>{st.email}</span>
                              </div>
                            </div>
                          </div>

                          <div>
                            {isSelected ? (
                              <button
                                type="button"
                                className="btn btn-primary btn-sm"
                                onClick={() => handleToggleStudent(st)}
                                style={{ display: 'flex', alignItems: 'center', gap: '4px', background: 'var(--success)' }}
                              >
                                <Check size={12} /> {_ts('added_f29ddb')}
                              </button>
                            ) : (
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                disabled={isSuspended || atCapacity}
                                onClick={() => handleToggleStudent(st)}
                                title={atCapacity ? _ts('capacity_limit_reached_d53741') : _ts('add_student_to_cohort_6ce87b')}
                              >
                                {atCapacity ? _ts('capacity_full_433340') : _ts('add_111e7b')}
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Persistent Selected Students Summary */}
              {selectedStudentsList.length > 0 && (
                <div style={{
                  background: 'var(--bg-card)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: 'var(--radius-md)',
                  padding: '14px'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <Layers size={15} color="var(--primary)" />
                      <span style={{ fontSize: '0.85rem', fontWeight: 700 }}>
                        {_ts('currently_selected_across_depart_2f9310')}{selectedStudentsList.length} {_ts('students_ba4567')}
                      </span>
                    </div>
                    <span className="text-muted text-xs font-semibold">
                      {remainingSeats} {_ts('seats_available_3e56f7')}
                    </span>
                  </div>

                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', maxHeight: '120px', overflowY: 'auto' }}>
                    {selectedStudentsList.map((st) => {
                      const deptName = institutionDepartments.find(d => d.id === st.departmentId)?.name || 'General';
                      return (
                        <div
                          key={st.id}
                          style={{
                            background: 'var(--bg-input)',
                            border: '1px solid var(--border-subtle)',
                            borderRadius: 'var(--radius-full)',
                            padding: '4px 10px',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '6px',
                            fontSize: '0.75rem'
                          }}
                        >
                          <span style={{ fontWeight: 600 }}>{st.displayName}</span>
                          <span className="badge badge-draft" style={{ fontSize: '0.625rem', padding: '1px 5px' }}>
                            {deptName}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleRemoveSelectedStudent(st.id)}
                            style={{
                              background: 'none',
                              border: 'none',
                              color: 'var(--danger)',
                              cursor: 'pointer',
                              padding: 0,
                              display: 'flex',
                              alignItems: 'center'
                            }}
                            title={`Remove ${st.displayName}`}
                          >
                            <X size={12} />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* STEP 4: Review and Create Cohort */}
          {currentStep === 'review' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
              <div style={{
                background: 'linear-gradient(135deg, rgba(99, 102, 241, 0.15) 0%, rgba(139, 92, 246, 0.15) 100%)',
                border: '1px solid rgba(99, 102, 241, 0.3)',
                padding: '16px 20px',
                borderRadius: 'var(--radius-md)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '12px'
              }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span className="badge badge-primary">{code}</span>
                    <span className="badge badge-active">{_ts('ready_to_initialize_b5004a')}</span>
                  </div>
                  <h3 style={{ margin: '6px 0 2px 0', fontSize: '1.25rem' }}>{name}</h3>
                  <p className="text-secondary text-xs" style={{ margin: 0 }}>
                    {_ts('academic_batch_bull_section_regi_74b0d8')}
                  </p>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--primary)' }}>
                    {selectedStudentIds.length} / {capacity}
                  </div>
                  <div className="text-muted text-xs">{_ts('total_enrolled_seats_fac72e')}</div>
                </div>
              </div>

              {/* Review Parameters Grid */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
                {/* Course Details Card */}
                <div style={{
                  background: 'var(--bg-card)',
                  padding: '14px 16px',
                  borderRadius: 'var(--radius-md)',
                  border: '1px solid var(--border-subtle)'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
                    <BookOpen size={16} color="var(--primary)" />
                    <span style={{ fontWeight: 700, fontSize: '0.85rem' }}>{_ts('associated_curriculum_c47590')}</span>
                  </div>
                  <div style={{ fontWeight: 600, fontSize: '0.95rem' }}>
                    {selectedCourse?.title || 'Course Program'}
                  </div>
                  <div className="text-muted text-xs" style={{ marginTop: '4px' }}>
                    {_ts('category_56a8a9')} {selectedCourse?.category} {_ts('bull_modules_0d841a')} {selectedCourse?.modules?.length || 0}
                  </div>
                </div>

                {/* Assigned Trainer Card */}
                <div style={{
                  background: 'var(--bg-card)',
                  padding: '14px 16px',
                  borderRadius: 'var(--radius-md)',
                  border: '1px solid var(--border-subtle)'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
                    <ShieldCheck size={16} color="var(--success)" />
                    <span style={{ fontWeight: 700, fontSize: '0.85rem' }}>{_ts('assigned_faculty_lead_18ce43')}</span>
                  </div>
                  <div style={{ fontWeight: 600, fontSize: '0.95rem' }}>
                    {assignedTrainer?.displayName || 'No trainer assigned'}
                  </div>
                  <div className="text-muted text-xs" style={{ marginTop: '4px' }}>
                    {assignedTrainer?.email ? `${assignedTrainer.email} • ` : ''}{_ts('department_1b2fae')}{' '}
                    {institutionDepartments.find(d => d.id === assignedTrainer?.departmentId)?.name || 'General'}
                  </div>
                </div>

                {/* Timeline Card */}
                <div style={{
                  background: 'var(--bg-card)',
                  padding: '14px 16px',
                  borderRadius: 'var(--radius-md)',
                  border: '1px solid var(--border-subtle)'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
                    <Calendar size={16} color="var(--text-muted)" />
                    <span style={{ fontWeight: 700, fontSize: '0.85rem' }}>{_ts('academic_period_4fabe9')}</span>
                  </div>
                  <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>
                    {new Date(startDate).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })} {_ts('ndash_47a744')}{' '}
                    {new Date(endDate).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })}
                  </div>
                  <div className="text-muted text-xs" style={{ marginTop: '4px' }}>
                    {_ts('term_duration_2177fe')} {Math.max(1, Math.round((new Date(endDate).getTime() - new Date(startDate).getTime()) / (1000 * 60 * 60 * 24 * 7)))} {_ts('weeks_ae60f1')}
                  </div>
                </div>

                {/* Capacity Card */}
                <div style={{
                  background: 'var(--bg-card)',
                  padding: '14px 16px',
                  borderRadius: 'var(--radius-md)',
                  border: '1px solid var(--border-subtle)'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
                    <UsersRound size={16} color="var(--primary)" />
                    <span style={{ fontWeight: 700, fontSize: '0.85rem' }}>{_ts('seat_allocation_16e6d0')}</span>
                  </div>
                  <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>
                    {selectedStudentIds.length} {_ts('students_enrolled_87cadf')}{remainingSeats} {_ts('available_seats_55cdf6')}
                  </div>
                  <div className="text-muted text-xs" style={{ marginTop: '4px' }}>
                    {_ts('max_section_limit_47b4ca')} {capacity} {_ts('seats_b29f82')}
                  </div>
                </div>
              </div>

              {/* Grouped Students Review Table */}
              <div style={{
                background: 'var(--bg-card)',
                borderRadius: 'var(--radius-md)',
                border: '1px solid var(--border-subtle)',
                padding: '16px'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <GraduationCap size={16} color="var(--primary)" />
                    <span style={{ fontWeight: 700, fontSize: '0.9rem' }}>
                      {_ts('enrolled_students_grouped_by_dep_718303')}{selectedStudentsList.length})
                    </span>
                  </div>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => setCurrentStep('students')}
                    style={{ fontSize: '0.75rem' }}
                  >
                    {_ts('modify_selection_f0b7c9')}
                  </button>
                </div>

                {selectedStudentsByDepartment.length === 0 ? (
                  <div style={{ padding: '20px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                    {_ts('no_students_currently_added_you__8d3936')}
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                    {selectedStudentsByDepartment.map((group) => (
                      <div key={group.departmentName} style={{ borderBottom: '1px solid var(--border-subtle)', paddingBottom: '12px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
                          <span className="badge badge-primary" style={{ fontSize: '0.75rem' }}>
                            {group.departmentName}
                          </span>
                          <span className="text-muted text-xs">
                            {group.students.length} {_ts('student_cd7350')}{group.students.length !== 1 ? 's' : ''}
                          </span>
                        </div>

                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: '8px' }}>
                          {group.students.map((st) => (
                            <div
                              key={st.id}
                              style={{
                                background: 'var(--bg-input)',
                                border: '1px solid var(--border-subtle)',
                                borderRadius: 'var(--radius-sm)',
                                padding: '8px 12px',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '8px'
                              }}
                            >
                              <div style={{
                                width: '24px',
                                height: '24px',
                                borderRadius: '50%',
                                background: 'var(--primary-light)',
                                color: 'var(--primary)',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                fontSize: '0.7rem',
                                fontWeight: 700
                              }}>
                                {st.firstName?.[0] || 'S'}
                              </div>
                              <div style={{ overflow: 'hidden' }}>
                                <div style={{ fontWeight: 600, fontSize: '0.8rem', whiteSpace: 'nowrap', textOverflow: 'ellipsis', overflow: 'hidden' }}>
                                  {st.displayName}
                                </div>
                                <code style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                                  {st.rollNo || st.id}
                                </code>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer / Navigation Controls */}
        <div
          className="modal-footer"
          style={{
            padding: '16px 24px',
            borderTop: '1px solid var(--border-subtle)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            background: 'var(--bg-surface)'
          }}
        >
          <div>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={handleAttemptClose}
            >
              {_ts('cancel_ea4788')}
            </button>
          </div>

          <div style={{ display: 'flex', gap: '10px' }}>
            {currentStep !== 'details' && (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  if (currentStep === 'trainer') setCurrentStep('details');
                  if (currentStep === 'students') setCurrentStep('trainer');
                  if (currentStep === 'review') setCurrentStep('students');
                }}
                style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
              >
                <ChevronLeft size={16} /> {_ts('back_0557fa')}
              </button>
            )}

            {currentStep === 'details' && (
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleNextFromStep1}
                style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
              >
                {_ts('next_assign_trainer_28fe3d')} <ChevronRight size={16} />
              </button>
            )}

            {currentStep === 'trainer' && (
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleNextFromStep2}
                style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
              >
                {_ts('next_enroll_students_5d9d07')} <ChevronRight size={16} />
              </button>
            )}

            {currentStep === 'students' && (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setCurrentStep('review')}
                style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
              >
                {_ts('next_review_batch_46b0ba')} <ChevronRight size={16} />
              </button>
            )}

            {currentStep === 'review' && (
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleCreateCohort}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  background: 'linear-gradient(135deg, var(--primary) 0%, var(--accent-purple) 100%)',
                  boxShadow: '0 4px 14px var(--primary-light)'
                }}
              >
                <CheckCircle2 size={16} /> {_ts('create_cohort_1d4772')}
              </button>
            )}
          </div>
        </div>

        {/* Discard Confirmation Dialog */}
        {showDiscardConfirm && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              background: 'rgba(5, 8, 16, 0.85)',
              backdropFilter: 'blur(4px)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              zIndex: 110,
              padding: '20px'
            }}
          >
            <div
              style={{
                background: 'var(--bg-surface)',
                border: '1px solid var(--border-light)',
                borderRadius: 'var(--radius-lg)',
                padding: '24px',
                maxWidth: '420px',
                boxShadow: 'var(--shadow-xl)',
                textAlign: 'center'
              }}
            >
              <div
                style={{
                  width: '48px',
                  height: '48px',
                  borderRadius: '50%',
                  background: 'var(--warning-bg)',
                  color: 'var(--warning)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  margin: '0 auto 12px auto'
                }}
              >
                <AlertTriangle size={24} />
              </div>
              <h4 style={{ margin: '0 0 6px 0', fontSize: '1.1rem' }}>
                {_ts('discard_cohort_setup_611de4')}
              </h4>
              <p className="text-secondary text-xs" style={{ margin: '0 0 20px 0' }}>
                {_ts('you_have_unsaved_details_and_stu_5fb171')}
              </p>
              <div style={{ display: 'flex', justifyContent: 'center', gap: '10px' }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setShowDiscardConfirm(false)}
                >
                  {_ts('keep_editing_219947')}
                </button>
                <button
                  type="button"
                  className="btn btn-danger"
                  onClick={handleConfirmDiscard}
                >
                  {_ts('discard_exit_74cbd5')}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
