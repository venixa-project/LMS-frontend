import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import { usePeopleStore } from '../../lib/peopleStore';
import { apiClient } from '../../lib/apiClient';
import { useCohortStore } from '../../lib/cohortStore';
import { useCourseStore } from '../../lib/courseStore';
import { useDepartmentStore } from '../../lib/departmentStore';
import { User, RoleName, UserAccountStatus } from '../../types';
import { getLocalTodayStr, isValidEmail, isValidPhone, sanitizePhoneInput } from '../../lib/validation';
import {
  UserPlus, GraduationCap, Shield, Users, ArrowLeft,
  CheckCircle2, AlertCircle, Sparkles, Building, BookOpen,
  Briefcase, Mail, Phone, Hash, Award, Check, X, GitBranch, ChevronDown
} from 'lucide-react';
import { useTranslation } from 'react-i18next';

export const PersonCreatePage: React.FC = () => {
  const { t: _ts } = useTranslation('screens');
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { addUser, isEmailTaken } = usePeopleStore();
  const { cohorts } = useCohortStore();
  const { departments, fetchDepartments, isLoading: isDeptsLoading } = useDepartmentStore();

  useEffect(() => {
    fetchDepartments();
  }, [fetchDepartments]);

  // Role Type from Query or Default
  const initialRole = searchParams.get('role');
  const roleMode: 'student' | 'faculty' | 'staff' =
    initialRole === 'faculty' || initialRole === 'trainer'
      ? 'faculty'
      : initialRole === 'staff'
      ? 'staff'
      : 'student';

  const [activeRoleType, setActiveRoleType] = useState<'student' | 'faculty' | 'staff'>(roleMode);

  // Form Fields
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  
  // Two-tiered Department & Sub-Department selection state
  const mainDepartments = useMemo(() => {
    return departments.filter((d) => !d.parentId);
  }, [departments]);

  const [selectedMainDeptId, setSelectedMainDeptId] = useState<string>('');
  const [selectedSubDeptId, setSelectedSubDeptId] = useState<string>('');

  const availableSubDepartments = useMemo(() => {
    if (!selectedMainDeptId) return [];
    return departments.filter((d) => d.parentId === selectedMainDeptId);
  }, [departments, selectedMainDeptId]);

  // Auto-initialize first main department and sub-department when departments load
  useEffect(() => {
    if (departments.length > 0) {
      if (!selectedMainDeptId || !departments.some((d) => d.id === selectedMainDeptId)) {
        const firstMain = departments.find((d) => !d.parentId) || departments[0];
        if (firstMain) {
          setSelectedMainDeptId(firstMain.id);
          const children = departments.filter((d) => d.parentId === firstMain.id);
          setSelectedSubDeptId(children.length > 0 ? children[0].id : '');
        }
      }
    }
  }, [departments, selectedMainDeptId]);

  const handleMainDeptChange = (newMainId: string) => {
    setSelectedMainDeptId(newMainId);
    const children = departments.filter((d) => d.parentId === newMainId);
    setSelectedSubDeptId(children.length > 0 ? children[0].id : '');
    if (errors.subDepartmentId || errors.departmentId) {
      setErrors((prev) => ({ ...prev, subDepartmentId: '', departmentId: '' }));
    }
  };

  const selectedMainDept = useMemo(() => {
    return departments.find((d) => d.id === selectedMainDeptId);
  }, [departments, selectedMainDeptId]);

  const selectedSubDept = useMemo(() => {
    return departments.find((d) => d.id === selectedSubDeptId);
  }, [departments, selectedSubDeptId]);

  const status: UserAccountStatus = 'invited';

  // Student specific
  const [rollNo, setRollNo] = useState('');
<<<<<<< HEAD
  const [cohortName, setCohortName] = useState('');
  const [isCohortDropdownOpen, setIsCohortDropdownOpen] = useState(false);
  const cohortDropdownRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (cohortDropdownRef.current && !cohortDropdownRef.current.contains(e.target as Node)) {
        setIsCohortDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);
  const [admissionDate, setAdmissionDate] = useState(() => getLocalTodayStr());
=======
  const [rollRefreshKey, setRollRefreshKey] = useState(0);

  useEffect(() => {
    let active = true;
    const roleParam = activeRoleType === 'student' ? 'student' : activeRoleType === 'faculty' ? 'trainer' : 'staff';
    apiClient
      .get<{ rollNo?: string }>(`/admin/roll-number-config/next?role=${roleParam}`)
      .then(async (res) => {
        if (!active) return;
        const nextId = res.data?.rollNo;
        if (nextId) {
          if (activeRoleType === 'student') setRollNo(nextId);
          else if (activeRoleType === 'faculty') setFacultyEmpId(nextId);
          else setStaffEmpId(nextId);
          return;
        }
        const cfgRes = await apiClient.get<{ batchYear?: string; studentPrefix?: string; facultyPrefix?: string; staffPrefix?: string; digits?: number }>('/admin/roll-number-config');
        if (active && cfgRes.data) {
          const yr = cfgRes.data.batchYear || String(new Date().getFullYear()).slice(-2);
          const digits = cfgRes.data.digits || 4;
          const pfx =
            activeRoleType === 'student'
              ? cfgRes.data.studentPrefix || 'VENI'
              : activeRoleType === 'faculty'
              ? cfgRes.data.facultyPrefix || 'VENIF'
              : cfgRes.data.staffPrefix || 'VENIS';
          const fullPfx = `${pfx}${yr}`;
          let maxNum = 0;
          const existingUsers = usePeopleStore.getState().users || [];
          for (const u of existingUsers) {
            const raw = String(u.rollNo || '').trim().toUpperCase();
            if (raw.startsWith(fullPfx.toUpperCase())) {
              const tail = raw.slice(fullPfx.length);
              if (/^\d+$/.test(tail)) {
                const n = parseInt(tail, 10);
                if (Number.isFinite(n) && n > maxNum) maxNum = n;
              }
            }
          }
          const nextGen = `${fullPfx}${String(maxNum + 1).padStart(digits, '0')}`;
          if (activeRoleType === 'student') setRollNo(nextGen);
          else if (activeRoleType === 'faculty') setFacultyEmpId(nextGen);
          else setStaffEmpId(nextGen);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [activeRoleType, rollRefreshKey]);
  const [cohortName, setCohortName] = useState(cohorts[0]?.name || 'Spring 2026 Engineering');
  const [admissionDate, setAdmissionDate] = useState('2026-10-22');
>>>>>>> 693f72b6741c9d020966c94d87b5aae2314ce3a2
  const [guardianName, setGuardianName] = useState('');
  const [guardianPhone, setGuardianPhone] = useState('');

  // Faculty specific
  const [facultyEmpId, setFacultyEmpId] = useState('');
  const [facultyTitle, setFacultyTitle] = useState('Lead Trainer / Professor');
  const [specialization, setSpecialization] = useState('');
  const [selectedCourses, setSelectedCourses] = useState<string[]>([]);

  // Staff specific
  const [staffEmpId, setStaffEmpId] = useState('');
  const [staffRoleTitle, setStaffRoleTitle] = useState('Academic Operations Coordinator');
  const [officeLocation, setOfficeLocation] = useState('Building B, Room 204');

  // UI States
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showDiscardPrompt, setShowDiscardPrompt] = useState(false);
  const [createdCredentials, setCreatedCredentials] = useState<{
    name: string;
    email: string;
    role: string;
    temporaryPassword?: string;
    targetTab: string;
  } | null>(null);
  const [copied, setCopied] = useState(false);

  // Sync role type if query param changes
  useEffect(() => {
    if (initialRole === 'faculty' || initialRole === 'trainer') {
      setActiveRoleType('faculty');
    } else if (initialRole === 'staff') {
      setActiveRoleType('staff');
    } else if (initialRole === 'student') {
      setActiveRoleType('student');
    }
  }, [initialRole]);

  // Track if form is dirty
  const isDirty = firstName.trim() !== '' || lastName.trim() !== '' || email.trim() !== '';

  const resetAllFormState = (nextRoleType: 'student' | 'faculty' | 'staff') => {
    setFirstName('');
    setLastName('');
    setEmail('');
    setPhone('');
    const firstMain = departments.find((d) => !d.parentId) || departments[0];
    if (firstMain) {
      setSelectedMainDeptId(firstMain.id);
      const children = departments.filter((d) => d.parentId === firstMain.id);
      setSelectedSubDeptId(children.length > 0 ? children[0].id : '');
    }
    setRollNo('');
    setCohortName('');
    setAdmissionDate(getLocalTodayStr());
    setGuardianName('');
    setGuardianPhone('');

    setFacultyEmpId('');
    setFacultyTitle('Lead Trainer / Professor');
    setSpecialization('');
    setSelectedCourses([]);

    setStaffEmpId('');
    setStaffRoleTitle('Academic Operations Coordinator');
    setOfficeLocation('Building B, Room 204');

    setErrors({});
    setShowDiscardPrompt(false);

    if (nextRoleType === 'student') {
      setCohortName('');
      setAdmissionDate(getLocalTodayStr());
    }
  };

  const handleRoleSwitch = (nextRoleType: 'student' | 'faculty' | 'staff') => {
    if (nextRoleType === activeRoleType) return;
    setActiveRoleType(nextRoleType);
    resetAllFormState(nextRoleType);
  };

  const handleCancel = () => {
    if (isDirty) {
      setShowDiscardPrompt(true);
    } else {
      navigateBackToPeople();
    }
  };

  const navigateBackToPeople = () => {
    const returnTab = activeRoleType === 'student' ? 'students' : activeRoleType === 'faculty' ? 'faculty' : 'staff';
    navigate(`/people?tab=${returnTab}`);
  };

  const toggleCourseSelection = (courseId: string) => {
    if (selectedCourses.includes(courseId)) {
      setSelectedCourses(selectedCourses.filter((id) => id !== courseId));
    } else {
      setSelectedCourses([...selectedCourses, courseId]);
    }
  };

  const validate = (): boolean => {
    const errs: Record<string, string> = {};

    if (!firstName.trim()) {
      errs.firstName = 'First name is required.';
    }
    if (!lastName.trim()) {
      errs.lastName = 'Last name is required.';
    }
    if (!email.trim()) {
      errs.email = 'Email address is required.';
    } else if (!isValidEmail(email)) {
      errs.email = 'Please provide a valid email format (e.g., scholar@university.edu).';
    } else if (isEmailTaken(email.trim())) {
      errs.email = 'This email address is already in use by another person.';
    }

    if (!phone.trim()) {
      errs.phone = 'Contact phone number is required.';
    } else if (!isValidPhone(phone)) {
      errs.phone = 'Enter a valid 10-digit phone number (or +country code with 10-15 digits).';
    }

    if (activeRoleType === 'student' && guardianPhone.trim() && !isValidPhone(guardianPhone)) {
      errs.guardianPhone = 'Enter a valid 10-digit guardian phone number (or +country code with 10-15 digits).';
    }

    if (!selectedMainDeptId) {
      errs.departmentId = 'Please select an academic department / division.';
    }

    if (activeRoleType === 'student' && availableSubDepartments.length > 0 && !selectedSubDeptId) {
      errs.subDepartmentId = 'Please select an academic branch / sub-department for this student.';
    }

    setErrors(errs);
    if (Object.keys(errs).length > 0) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return false;
    }
    return true;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;

    setIsSubmitting(true);

    const activeRole: RoleName =
      activeRoleType === 'student' ? 'learner' : activeRoleType === 'faculty' ? 'trainer' : 'staff';

    const effectiveDepartmentId = selectedSubDeptId || selectedMainDeptId;

    const newUser: User = {
      id: `u-${Date.now()}`,
      email: email.trim(),
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      displayName: `${firstName.trim()} ${lastName.trim()}`,
      phone: phone.trim() || undefined,
      activeRole,
      roles: [],
      organizationId: 'org-001',
      departmentId: effectiveDepartmentId,
      status,
      mfaEnabled: false,
      rollNo: activeRoleType === 'student' ? (rollNo.trim() || undefined) : activeRoleType === 'faculty' ? (facultyEmpId.trim() || undefined) : (staffEmpId.trim() || undefined),
      specialization: activeRoleType === 'faculty' ? specialization.trim() : (activeRoleType === 'student' && selectedSubDept ? selectedSubDept.name : undefined),
      eligibleCourseIds: activeRoleType === 'faculty' ? selectedCourses : undefined,
      createdAt: admissionDate ? new Date(`${admissionDate}T00:00:00`).toISOString() : new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    const res = await addUser(newUser);
    setIsSubmitting(false);

    if (res.success) {
      setRollRefreshKey((k) => k + 1);
      const targetTab = activeRoleType === 'student' ? 'students' : activeRoleType === 'faculty' ? 'faculty' : 'staff';
      const roleLabel = activeRoleType === 'student' ? 'Student / Scholar' : activeRoleType === 'faculty' ? 'Faculty / Trainer' : 'Administrative Staff';
      if (res.temporaryPassword) {
        setCreatedCredentials({
          name: newUser.displayName,
          email: newUser.email,
          role: roleLabel,
          temporaryPassword: res.temporaryPassword,
          targetTab,
        });
      } else {
        navigate(`/people?tab=${targetTab}&created=true&name=${encodeURIComponent(newUser.displayName)}`);
      }
    } else {
      setErrors({ form: res.message });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const roleMeta = {
    student: {
      title: _ts('enroll_new_student_learner_1f7711'),
      subtitle: _ts('create_a_permanent_scholar_recor_1cbc2c'),
      icon: UserPlus,
      badge: _ts('student_onboarding_6d7d86'),
      badgeClass: 'badge-primary'
    },
    faculty: {
      title: _ts('appoint_faculty_trainer_49f0f0'),
      subtitle: _ts('register_instructor_credentials__b4edb0'),
      icon: GraduationCap,
      badge: _ts('faculty_appointment_f51b64'),
      badgeClass: 'badge-warning'
    },
    staff: {
      title: _ts('add_administrative_staff_member_e57d4c'),
      subtitle: _ts('provision_administrative_access__4775c1'),
      icon: Shield,
      badge: _ts('staff_provisioning_d6802e'),
      badgeClass: 'badge-draft'
    }
  }[activeRoleType];

  return (
    <div style={{ maxWidth: '980px', margin: '0 auto', paddingBottom: '48px' }}>
      {/* Breadcrumb & Navigation */}
      <div style={{ marginBottom: '16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
        <button
          type="button"
          onClick={handleCancel}
          className="btn btn-secondary btn-sm"
          style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
        >
          <ArrowLeft size={14} /> {_ts('back_to_people_faculty_319d4f')}
        </button>

        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
          <Link to="/people" style={{ color: 'var(--text-muted)', textDecoration: 'none' }}>{_ts('people_faculty_c4a9c0')}</Link>
          <span>/</span>
          <span style={{ color: 'var(--text-main)', fontWeight: 600 }}>{roleMeta.title}</span>
        </div>
      </div>

      {/* Header Card */}
      <div className="card" style={{ padding: '24px', marginBottom: '24px' }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap', gap: '16px' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
              <span className={`badge ${roleMeta.badgeClass}`} style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                <roleMeta.icon size={13} /> {roleMeta.badge}
              </span>
            </div>
            <h1 style={{ fontSize: '1.75rem', margin: 0, fontWeight: 700 }}>{roleMeta.title}</h1>
            <p className="text-secondary text-sm" style={{ margin: '4px 0 0 0' }}>{roleMeta.subtitle}</p>
          </div>

          {/* Quick Role Switcher Tabs */}
          <div style={{
            display: 'inline-flex',
            background: 'var(--bg-input)',
            padding: '4px',
            borderRadius: 'var(--radius-md)',
            border: '1px solid var(--border-subtle)'
          }}>
            <button
              type="button"
              onClick={() => handleRoleSwitch('student')}
              style={{
                padding: '6px 14px',
                fontSize: '0.8rem',
                fontWeight: activeRoleType === 'student' ? 700 : 500,
                color: activeRoleType === 'student' ? '#fff' : 'var(--text-muted)',
                background: activeRoleType === 'student' ? 'var(--primary)' : 'transparent',
                borderRadius: 'var(--radius-sm)',
                transition: 'all 0.15s ease'
              }}
            >
              {_ts('student_f5c0a1')}
            </button>
            <button
              type="button"
              onClick={() => handleRoleSwitch('faculty')}
              style={{
                padding: '6px 14px',
                fontSize: '0.8rem',
                fontWeight: activeRoleType === 'faculty' ? 700 : 500,
                color: activeRoleType === 'faculty' ? '#fff' : 'var(--text-muted)',
                background: activeRoleType === 'faculty' ? 'var(--primary)' : 'transparent',
                borderRadius: 'var(--radius-sm)',
                transition: 'all 0.15s ease'
              }}
            >
              {_ts('faculty_trainer_da85b8')}
            </button>
            <button
              type="button"
              onClick={() => handleRoleSwitch('staff')}
              style={{
                padding: '6px 14px',
                fontSize: '0.8rem',
                fontWeight: activeRoleType === 'staff' ? 700 : 500,
                color: activeRoleType === 'staff' ? '#fff' : 'var(--text-muted)',
                background: activeRoleType === 'staff' ? 'var(--primary)' : 'transparent',
                borderRadius: 'var(--radius-sm)',
                transition: 'all 0.15s ease'
              }}
            >
              {_ts('staff_member_2bf7ae')}
            </button>
          </div>
        </div>
      </div>

      {errors.form && (
        <div style={{
          background: 'var(--danger-bg)',
          border: '1px solid var(--danger-border)',
          color: 'var(--danger)',
          padding: '12px 18px',
          borderRadius: 'var(--radius-md)',
          marginBottom: '20px',
          display: 'flex',
          alignItems: 'center',
          gap: '10px',
          fontSize: '0.875rem'
        }}>
          <AlertCircle size={18} />
          <span>{errors.form}</span>
        </div>
      )}

      {/* Main Form */}
      <form onSubmit={handleSubmit}>
        {/* Section 1: Personal & Identification Information */}
        <div className="card" style={{ padding: '24px', marginBottom: '20px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '18px', paddingBottom: '12px', borderBottom: '1px solid var(--border-subtle)' }}>
            <Users size={18} color="var(--primary)" />
            <h3 style={{ fontSize: '1.1rem', margin: 0, fontWeight: 700 }}>{_ts('personal_account_information_5ef79d')}</h3>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '16px', marginBottom: '16px' }}>
            <div className="form-group">
              <label className="form-label">
                {_ts('first_name_bc910f')} <span className="required">*</span>
              </label>
              <input
                type="text"
                className={`form-input ${errors.firstName ? 'input-error' : ''}`}
                placeholder={_ts('e_g_maya_3bbd41')}
                value={firstName}
                onChange={(e) => {
                  setFirstName(e.target.value);
                  if (errors.firstName) setErrors({ ...errors, firstName: '' });
                }}
              />
              {errors.firstName && <span className="form-error-msg">{errors.firstName}</span>}
            </div>

            <div className="form-group">
              <label className="form-label">
                {_ts('last_name_775872')} <span className="required">*</span>
              </label>
              <input
                type="text"
                className={`form-input ${errors.lastName ? 'input-error' : ''}`}
                placeholder={_ts('e_g_angelou_b482c9')}
                value={lastName}
                onChange={(e) => {
                  setLastName(e.target.value);
                  if (errors.lastName) setErrors({ ...errors, lastName: '' });
                }}
              />
              {errors.lastName && <span className="form-error-msg">{errors.lastName}</span>}
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '16px' }}>
            <div className="form-group">
              <label className="form-label">
                {_ts('institution_email_address_e29517')} <span className="required">*</span>
              </label>
              <div style={{ position: 'relative' }}>
                <Mail size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                <input
                  type="email"
                  className={`form-input ${errors.email ? 'input-error' : ''}`}
                  placeholder={_ts('m_angelou_university_edu_a234be')}
                  style={{ paddingLeft: '36px' }}
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (errors.email) setErrors({ ...errors, email: '' });
                  }}
                />
              </div>
              {errors.email ? (
                <span className="form-error-msg">{errors.email}</span>
              ) : (
                <span className="text-muted text-xs">{_ts('used_for_system_authentication_m_8e0df5')}</span>
              )}
            </div>

            <div className="form-group">
              <label className="form-label">Contact Phone Number *</label>
              <div style={{ position: 'relative' }}>
                <Phone size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                <input
                  type="tel"
                  className="form-input"
                  placeholder="9876543210"
                  maxLength={18}
                  style={{ paddingLeft: '36px' }}
                  value={phone}
                  onChange={(e) => setPhone(sanitizePhoneInput(e.target.value))}
                />
              </div>
              {errors.phone && (
                <span style={{ color: 'var(--danger)', fontSize: '0.75rem', marginTop: '4px', display: 'block' }}>
                  {errors.phone}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Section 2: Department & Academic Allocation */}
        <div className="card" style={{ padding: '24px', marginBottom: '20px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '18px', paddingBottom: '12px', borderBottom: '1px solid var(--border-subtle)' }}>
            <Building size={18} color="var(--primary)" />
            <h3 style={{ fontSize: '1.1rem', margin: 0, fontWeight: 700 }}>{_ts('institutional_academic_allocatio_e72631')}</h3>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '16px', marginBottom: '16px' }}>
            {/* Primary Department / Academic Division */}
            <div className="form-group">
              <label className="form-label">
                {_ts('academic_division_main_departmen_0a3dd3')} <span className="required">*</span>
              </label>
              <select
                className={`form-select ${errors.departmentId ? 'input-error' : ''}`}
                value={selectedMainDeptId}
                onChange={(e) => handleMainDeptChange(e.target.value)}
                disabled={isDeptsLoading}
              >
                {isDeptsLoading ? (
                  <option value="">{_ts('loading_academic_divisions_cec4a3')}</option>
                ) : mainDepartments.length === 0 ? (
                  <option value="">{_ts('no_main_departments_available_e465ee')}</option>
                ) : (
                  mainDepartments.map((dept) => (
                    <option key={dept.id} value={dept.id}>
                      {dept.name} ({dept.code}{_ts('bull_8b949a')} {dept._count?.users ?? dept.memberCount ?? 0} {_ts('active_members_6569db')}
                    </option>
                  ))
                )}
              </select>
              {errors.departmentId && <span className="form-error-msg">{errors.departmentId}</span>}
              {mainDepartments.length === 0 && !isDeptsLoading && (
                <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '4px', display: 'block' }}>
                  {_ts('no_departments_found_go_to_6dd60c')} <Link to="/organisation/departments-designations" style={{ color: 'var(--brand-blue)', fontWeight: 600 }}>{_ts('departments_hierarchy_bf0749')}</Link> {_ts('to_create_one_e3a4af')}
                </span>
              )}
            </div>

            {/* Sub-Department / Academic Branch (Specialization) */}
            <div className="form-group">
              <label className="form-label">
                {_ts('sub_department_academic_branch_6bc45a')}
                {activeRoleType === 'student' && availableSubDepartments.length > 0 && (
                  <span className="required" style={{ marginLeft: '4px' }}>*</span>
                )}
              </label>
              <select
                className={`form-select ${errors.subDepartmentId ? 'input-error' : ''}`}
                value={selectedSubDeptId}
                onChange={(e) => {
                  setSelectedSubDeptId(e.target.value);
                  if (errors.subDepartmentId) setErrors((prev) => ({ ...prev, subDepartmentId: '' }));
                }}
                disabled={isDeptsLoading || availableSubDepartments.length === 0}
              >
                {availableSubDepartments.length === 0 ? (
                  <option value="">{_ts('no_sub_units_mdash_direct_divisi_1e12f1')}</option>
                ) : (
                  <>
                    <option value="">
                      {activeRoleType === 'student'
                        ? _ts('select_academic_branch_sub_depar_e3a0ae')
                        : _ts('general_division_no_sub_unit_5b647f')}
                    </option>
                    {availableSubDepartments.map((sub) => (
                      <option key={sub.id} value={sub.id}>
                        {sub.name} ({sub.code}{_ts('sub_unit_bull_1c532c')} {sub._count?.users ?? sub.memberCount ?? 0} {_ts('active_members_6569db')}
                      </option>
                    ))}
                  </>
                )}
              </select>
              {errors.subDepartmentId && <span className="form-error-msg">{errors.subDepartmentId}</span>}
              <span className="text-muted text-xs">
                {availableSubDepartments.length > 0
                  ? _ts('assigns_scholar_to_a_specific_ac_16adf7')
                  : _ts('this_academic_division_has_no_su_356db1')}
              </span>
            </div>
          </div>

          {/* Academic Hierarchy Path Confirmation */}
          <div style={{
            marginTop: '8px',
            marginBottom: '20px',
            padding: '12px 16px',
            borderRadius: 'var(--radius-md, 8px)',
            background: 'var(--bg-input, rgba(255,255,255,0.03))',
            border: '1px solid var(--border-subtle, rgba(255,255,255,0.08))',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '8px',
            fontSize: '0.85rem'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <GitBranch size={16} color="var(--primary, #6366f1)" />
              <span style={{ color: 'var(--text-secondary)' }}>{_ts('assigned_academic_path_bd7de5')}</span>
              <strong style={{ color: 'var(--text-main)' }}>
                {selectedMainDept ? `${selectedMainDept.name} (${selectedMainDept.code})` : _ts('unassigned_3476bf')}
              </strong>
              {selectedSubDept ? (
                <>
                  <span style={{ color: 'var(--primary)', fontWeight: 700 }}>→</span>
                  <span className="badge badge-primary" style={{ fontWeight: 600 }}>
                    {selectedSubDept.name} ({selectedSubDept.code})
                  </span>
                </>
              ) : (
                <span className="badge badge-secondary" style={{ fontStyle: 'italic' }}>
                  {_ts('main_division_only_no_sub_unit_a762f6')}
                </span>
              )}
            </div>

            <span className="text-muted text-xs">
              {selectedSubDept
                ? `Scholar record will be filed under branch "${selectedSubDept.name}" reporting to "${selectedMainDept?.name}".`
                : `Scholar will be enrolled at the top-level "${selectedMainDept?.name || 'Department'}" division.`}
            </span>
          </div>

          {/* Conditional Role-Specific Fields */}
          {activeRoleType === 'student' && (
            <div style={{ background: 'var(--bg-input)', padding: '16px', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-subtle)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '14px', color: 'var(--primary)', fontWeight: 700, fontSize: '0.85rem' }}>
                <Hash size={14} /> {_ts('student_academic_records_5a6ad0')}
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '14px', marginBottom: '14px' }}>
                <div className="form-group">
                  <label className="form-label">
                    {_ts('roll_number_scholar_id_960d7e')}
                  </label>
                  <input
                    type="text"
                    readOnly
                    className="form-input"
                    style={{ backgroundColor: 'var(--bg-hover, #F1F5F9)', fontWeight: 700, cursor: 'not-allowed' }}
                    placeholder="Auto-generating roll number..."
                    value={rollNo}
                  />
                  <span style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>
                    Auto-generated &amp; locked by Organization Roll Number Series
                  </span>
                  {errors.rollNo && <span className="form-error-msg">{errors.rollNo}</span>}
                </div>

                <div className="form-group" ref={cohortDropdownRef} style={{ position: 'relative' }}>
                  <label className="form-label">{_ts('primary_cohort_batch_section_abc5ff')}</label>
                  <button
                    type="button"
                    className="form-input"
                    onClick={() => setIsCohortDropdownOpen((prev) => !prev)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      width: '100%',
                      textAlign: 'left',
                      cursor: 'pointer',
                      background: 'var(--bg-input)',
                      color: cohortName ? 'var(--text-main)' : 'var(--text-muted)',
                      borderColor: isCohortDropdownOpen ? 'var(--primary)' : undefined,
                    }}
                  >
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {cohortName || 'No Cohort (Assign Later)'}
                    </span>
                    <ChevronDown
                      size={16}
                      color="var(--text-muted)"
                      style={{
                        flexShrink: 0,
                        transform: isCohortDropdownOpen ? 'rotate(180deg)' : 'rotate(0deg)',
                        transition: 'transform 0.15s ease',
                      }}
                    />
                  </button>
                  {isCohortDropdownOpen && (
                    <div
                      style={{
                        position: 'absolute',
                        top: 'calc(100% + 6px)',
                        left: 0,
                        right: 0,
                        zIndex: 50,
                        background: 'var(--bg-card)',
                        border: '1px solid var(--border-subtle)',
                        borderRadius: '12px',
                        boxShadow: '0 12px 28px rgba(15, 23, 42, 0.14)',
                        maxHeight: '220px',
                        overflowY: 'auto',
                        padding: '6px',
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setCohortName('');
                          setIsCohortDropdownOpen(false);
                        }}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          width: '100%',
                          padding: '9px 12px',
                          borderRadius: '8px',
                          border: 'none',
                          background: cohortName === '' ? 'var(--primary-light, rgba(99, 102, 241, 0.1))' : 'transparent',
                          color: cohortName === '' ? 'var(--primary)' : 'var(--text-muted)',
                          fontWeight: cohortName === '' ? 700 : 500,
                          fontSize: '0.86rem',
                          textAlign: 'left',
                          cursor: 'pointer',
                        }}
                      >
                        <span>No Cohort (Assign Later)</span>
                        {cohortName === '' && <Check size={14} />}
                      </button>
                      {cohorts.map((c) => {
                        const isSelected = cohortName === c.name;
                        return (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => {
                              setCohortName(c.name);
                              setIsCohortDropdownOpen(false);
                            }}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              width: '100%',
                              padding: '9px 12px',
                              borderRadius: '8px',
                              border: 'none',
                              background: isSelected ? 'var(--primary-light, rgba(99, 102, 241, 0.1))' : 'transparent',
                              color: isSelected ? 'var(--primary)' : 'var(--text-main)',
                              fontWeight: isSelected ? 700 : 500,
                              fontSize: '0.86rem',
                              textAlign: 'left',
                              cursor: 'pointer',
                            }}
                          >
                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {c.name}
                            </span>
                            {isSelected && <Check size={14} />}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="form-group">
                  <label className="form-label">{_ts('admission_enrollment_date_498be8')}</label>
                  <input
                    type="date"
                    className="form-input"
                    value={admissionDate}
                    onChange={(e) => setAdmissionDate(e.target.value)}
                  />
                </div>
              </div>

              {/* Guardian / Contact info */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '14px' }}>
                <div className="form-group">
                  <label className="form-label">{_ts('emergency_guardian_contact_name_6353a0')}</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder={_ts('e_g_robert_angelou_parent_c6ec9d')}
                    value={guardianName}
                    onChange={(e) => setGuardianName(e.target.value)}
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">{_ts('guardian_emergency_phone_2013bf')}</label>
                  <input
                    type="tel"
                    className="form-input"
                    placeholder="9876543210"
                    maxLength={18}
                    value={guardianPhone}
                    onChange={(e) => setGuardianPhone(sanitizePhoneInput(e.target.value))}
                  />
                  {errors.guardianPhone && (
                    <span style={{ color: 'var(--danger)', fontSize: '0.75rem', marginTop: '4px', display: 'block' }}>
                      {errors.guardianPhone}
                    </span>
                  )}
                </div>
              </div>
            </div>
          )}

          {activeRoleType === 'faculty' && (
            <div style={{ background: 'var(--bg-input)', padding: '16px', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-subtle)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '14px', color: 'var(--primary)', fontWeight: 700, fontSize: '0.85rem' }}>
                <Award size={14} /> {_ts('faculty_appointment_teaching_cre_c80a42')}
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '14px', marginBottom: '16px' }}>
                <div className="form-group">
                  <label className="form-label">
                    {_ts('faculty_employee_id_211127')}
                  </label>
                  <input
                    type="text"
                    readOnly
                    className="form-input"
                    style={{ backgroundColor: 'var(--bg-hover, #F1F5F9)', fontWeight: 700, cursor: 'not-allowed' }}
                    placeholder="Auto-generating faculty ID..."
                    value={facultyEmpId}
                  />
                  <span style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>
                    Auto-generated &amp; locked by Organization Roll Number Series
                  </span>
                  {errors.facultyEmpId && <span className="form-error-msg">{errors.facultyEmpId}</span>}
                </div>

                <div className="form-group">
                  <label className="form-label">{_ts('academic_title_designation_8cc0b5')}</label>
                  <select
                    className="form-select"
                    value={facultyTitle}
                    onChange={(e) => setFacultyTitle(e.target.value)}
                  >
                    <option value="Lead Trainer / Professor">{_ts('lead_trainer_professor_a4190b')}</option>
                    <option value="Associate Professor">{_ts('associate_professor_d2e9a8')}</option>
                    <option value="Assistant Professor">{_ts('assistant_professor_6be7a1')}</option>
                    <option value="Adjunct Lecturer">{_ts('adjunct_lecturer_b5849d')}</option>
                    <option value="Industry Fellow">{_ts('industry_fellow_029b00')}</option>
                  </select>
                </div>

                <div className="form-group">
                  <label className="form-label">{_ts('primary_research_subject_special_f56e92')}</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder={_ts('e_g_high_performance_distributed_4300f5')}
                    value={specialization}
                    onChange={(e) => setSpecialization(e.target.value)}
                  />
                </div>
              </div>

              {/* Permitted Courses Allocation */}
              <div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', marginBottom: '10px' }}>
                  <label className="form-label" style={{ margin: 0 }}>
                    {_ts('permitted_curriculum_teaching_sc_c729da')}
                  </label>
                  {(() => {
                    const allCourses = useCourseStore.getState().courses || [];
                    if (allCourses.length === 0) return null;
                    const allSelected = allCourses.length > 0 && selectedCourses.length === allCourses.length;
                    return (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <span className="badge badge-secondary" style={{ fontSize: '0.72rem' }}>
                          {selectedCourses.length} / {allCourses.length} selected
                        </span>
                        <button
                          type="button"
                          className="btn btn-ghost btn-xs"
                          onClick={() =>
                            setSelectedCourses(allSelected ? [] : allCourses.map((c) => c.id))
                          }
                          style={{ fontSize: '0.75rem', fontWeight: 600 }}
                        >
                          {allSelected ? 'Clear All' : 'Select All'}
                        </button>
                      </div>
                    );
                  })()}
                </div>

                {useCourseStore.getState().courses.length === 0 ? (
                  <div style={{ padding: '14px', borderRadius: '10px', border: '1px dashed var(--border-subtle)', color: 'var(--text-muted)', fontSize: '0.82rem', textAlign: 'center' }}>
                    No courses available yet. You can assign courses later after creating them.
                  </div>
                ) : (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))', gap: '10px', maxHeight: '240px', overflowY: 'auto', paddingRight: '2px' }}>
                    {useCourseStore.getState().courses.map((crs) => {
                      const isSelected = selectedCourses.includes(crs.id);
                      return (
                        <button
                          key={crs.id}
                          type="button"
                          onClick={() => toggleCourseSelection(crs.id)}
                          style={{
                            background: isSelected ? 'rgba(99, 102, 241, 0.08)' : 'var(--bg-card)',
                            border: `1.5px solid ${isSelected ? 'var(--primary)' : 'var(--border-subtle)'}`,
                            borderRadius: '10px',
                            padding: '10px 12px',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '10px',
                            cursor: 'pointer',
                            textAlign: 'left',
                            transition: 'all 0.15s ease',
                            boxShadow: isSelected ? '0 2px 8px rgba(99, 102, 241, 0.12)' : 'none',
                          }}
                        >
                          <div style={{
                            width: '18px',
                            height: '18px',
                            borderRadius: '5px',
                            border: `1.5px solid ${isSelected ? 'var(--primary)' : 'var(--border-subtle)'}`,
                            background: isSelected ? 'var(--primary)' : 'transparent',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            color: '#fff',
                            flexShrink: 0,
                          }}>
                            {isSelected && <Check size={12} strokeWidth={3} />}
                          </div>
                          <div style={{ minWidth: 0, flex: 1 }}>
                            <div style={{ fontSize: '0.83rem', fontWeight: 600, color: 'var(--text-main)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                              {crs.title}
                            </div>
                            <span className="text-muted text-xs" style={{ display: 'block', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                              {[crs.level, crs.category].filter(Boolean).join(' • ') || 'Course'}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {activeRoleType === 'staff' && (
            <div style={{ background: 'var(--bg-input)', padding: '16px', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-subtle)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '14px', color: 'var(--primary)', fontWeight: 700, fontSize: '0.85rem' }}>
                <Briefcase size={14} /> {_ts('staff_responsibilities_office_al_ad4528')}
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '14px' }}>
                <div className="form-group">
                  <label className="form-label">
                    {_ts('staff_employee_id_ce1737')}
                  </label>
                  <input
                    type="text"
                    readOnly
                    className="form-input"
                    style={{ backgroundColor: 'var(--bg-hover, #F1F5F9)', fontWeight: 700, cursor: 'not-allowed' }}
                    placeholder="Auto-generating staff ID..."
                    value={staffEmpId}
                  />
                  <span style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>
                    Auto-generated &amp; locked by Organization Roll Number Series
                  </span>
                  {errors.staffEmpId && <span className="form-error-msg">{errors.staffEmpId}</span>}
                </div>

                <div className="form-group">
                  <label className="form-label">{_ts('administrative_role_title_9d6cdb')}</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder={_ts('e_g_department_academic_registra_9e7fa9')}
                    value={staffRoleTitle}
                    onChange={(e) => setStaffRoleTitle(e.target.value)}
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">{_ts('assigned_campus_office_location_a099f8')}</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder={_ts('e_g_main_administrative_wing_sui_0e50ba')}
                    value={officeLocation}
                    onChange={(e) => setOfficeLocation(e.target.value)}
                  />
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Inline Validation / Submission Summary near Action Bar */}
        {Object.keys(errors).length > 0 && (
          <div
            className="card"
            style={{
              padding: '12px 16px',
              marginBottom: '14px',
              background: 'rgba(239, 68, 68, 0.08)',
              border: '1px solid rgba(239, 68, 68, 0.35)',
              color: 'var(--danger)',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              fontSize: '0.85rem',
              fontWeight: 600,
            }}
          >
            <AlertCircle size={16} />
            <span>{errors.form || Object.values(errors).find(Boolean) || 'Please fix the highlighted fields above.'}</span>
          </div>
        )}

        {/* Action Controls */}
        <div className="card" style={{ padding: '16px 24px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={handleCancel}
            disabled={isSubmitting}
          >
            {_ts('cancel_return_f7a636')}
          </button>

          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={isSubmitting}
              style={{ minWidth: '170px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
            >
              {isSubmitting ? (
                <>{_ts('provisioning_member_dc50d2')}</>
              ) : (
                <>
                  <CheckCircle2 size={16} /> {_ts('complete_register_fd9d25')}
                </>
              )}
            </button>
          </div>
        </div>
      </form>

      {/* Discard Confirmation Modal */}
      {showDiscardPrompt && (
        <div className="modal-overlay" onClick={() => setShowDiscardPrompt(false)}>
          <div className="modal-card" style={{ maxWidth: '460px' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 style={{ fontSize: '1.1rem', margin: 0 }}>{_ts('discard_unsaved_information_b0dca3')}</h3>
              <button onClick={() => setShowDiscardPrompt(false)} style={{ color: 'var(--text-muted)' }}>
                <X size={20} />
              </button>
            </div>
            <div className="modal-body">
              <p className="text-secondary text-sm">
                {_ts('you_have_entered_details_for_thi_cfc039')} {activeRoleType}{_ts('if_you_leave_this_page_now_your__c51a39')}
              </p>
            </div>
            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={() => setShowDiscardPrompt(false)}>
                {_ts('stay_on_form_16118b')}
              </button>
              <button className="btn btn-danger" style={{ background: 'var(--danger)', color: '#fff' }} onClick={navigateBackToPeople}>
                {_ts('discard_leave_e4dd25')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Account Created Successfully - Admin Credential Confirmation Modal */}
      {createdCredentials && (
        <div className="modal-overlay" style={{ zIndex: 1200, backdropFilter: 'blur(6px)', background: 'rgba(5, 7, 18, 0.8)' }}>
          <div
            className="modal-card"
            style={{
              maxWidth: '520px',
              border: '1px solid var(--border-accent)',
              boxShadow: '0 20px 40px -15px rgba(0,0,0,0.7)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header" style={{ borderBottom: '1px solid var(--border-subtle)', paddingBottom: '16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div style={{
                  width: '40px',
                  height: '40px',
                  borderRadius: '50%',
                  background: 'rgba(16, 185, 129, 0.15)',
                  color: 'var(--success, #10b981)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0
                }}>
                  <CheckCircle2 size={24} />
                </div>
                <div>
                  <h3 style={{ fontSize: '1.25rem', margin: 0, fontWeight: 700, color: 'var(--text-main)' }}>{_ts('account_created_successfully_55ed9b')}</h3>
                  <span className="text-muted text-xs">{_ts('persistent_login_credentials_pro_a3523b')}</span>
                </div>
              </div>
            </div>

            <div className="modal-body" style={{ padding: '20px 0' }}>
              <div style={{
                background: 'var(--bg-input)',
                borderRadius: 'var(--radius-md)',
                padding: '16px',
                border: '1px solid var(--border-subtle)',
                marginBottom: '16px'
              }}>
                <div style={{ display: 'grid', gridTemplateColumns: '130px 1fr', rowGap: '10px', fontSize: '0.875rem' }}>
                  <span className="text-muted">{_ts('member_name_8c3367')}</span>
                  <span style={{ fontWeight: 600, color: 'var(--text-main)' }}>{createdCredentials.name}</span>

                  <span className="text-muted">{_ts('login_email_4178b0')}</span>
                  <span style={{ fontWeight: 600, color: 'var(--primary)', wordBreak: 'break-all' }}>{createdCredentials.email}</span>

                  <span className="text-muted">{_ts('assigned_role_9769a3')}</span>
                  <span><span className="badge badge-primary">{createdCredentials.role}</span></span>
                </div>
              </div>

              {createdCredentials.temporaryPassword && (
                <div style={{
                  background: 'rgba(99, 102, 241, 0.08)',
                  border: '1px solid rgba(99, 102, 241, 0.3)',
                  borderRadius: 'var(--radius-md)',
                  padding: '16px',
                  marginBottom: '16px'
                }}>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '8px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                    {_ts('temporary_initial_password_18d222')}
                  </label>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <input
                      type="text"
                      readOnly
                      value={createdCredentials.temporaryPassword}
                      style={{
                        flex: 1,
                        background: 'var(--bg-card)',
                        border: '1px solid var(--border-subtle)',
                        borderRadius: 'var(--radius-sm)',
                        padding: '10px 12px',
                        fontFamily: 'monospace',
                        fontSize: '1.05rem',
                        fontWeight: 700,
                        color: 'var(--text-main)',
                        letterSpacing: '0.05em'
                      }}
                    />
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={async () => {
                        const pwd = createdCredentials.temporaryPassword;
                        if (!pwd) return;
                        let success = false;
                        try {
                          if (navigator.clipboard && window.isSecureContext) {
                            await navigator.clipboard.writeText(pwd);
                            success = true;
                          }
                        } catch {}
                        if (!success) {
                          try {
                            const textarea = document.createElement('textarea');
                            textarea.value = pwd;
                            textarea.setAttribute('readonly', '');
                            textarea.style.position = 'fixed';
                            textarea.style.left = '-9999px';
                            textarea.style.top = '0';
                            document.body.appendChild(textarea);
                            textarea.focus();
                            textarea.select();
                            textarea.setSelectionRange(0, pwd.length);
                            success = document.execCommand('copy');
                            document.body.removeChild(textarea);
                          } catch {}
                        }
                        if (success) {
                          setCopied(true);
                          setTimeout(() => setCopied(false), 2500);
                        }
                      }}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', whiteSpace: 'nowrap', padding: '10px 16px' }}
                    >
                      {copied ? (
                        <>
                          <Check size={16} /> {_ts('copied_6d6db5')}
                        </>
                      ) : (
                        <>
                          {_ts('copy_password_03c672')}
                        </>
                      )}
                    </button>
                  </div>
                </div>
              )}

              <div style={{
                background: 'rgba(245, 158, 11, 0.1)',
                border: '1px solid rgba(245, 158, 11, 0.3)',
                borderRadius: 'var(--radius-sm)',
                padding: '12px 14px',
                display: 'flex',
                gap: '10px',
                fontSize: '0.8rem',
                color: '#fbbf24'
              }}>
                <AlertCircle size={18} style={{ flexShrink: 0, marginTop: '2px' }} />
                <div>
                  <strong>{_ts('mandatory_first_login_password_c_0b0e76')}</strong> {_ts('the_member_will_be_required_to_s_f3eff7')}
                </div>
              </div>
            </div>

            <div className="modal-footer" style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '16px', display: 'flex', justifyContent: 'flex-end' }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  const targetTab = createdCredentials.targetTab;
                  const name = createdCredentials.name;
                  setCreatedCredentials(null);
                  navigate(`/people?tab=${targetTab}&created=true&name=${encodeURIComponent(name)}`);
                }}
                style={{ minWidth: '180px' }}
              >
                {_ts('done_view_in_directory_2df28d')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
