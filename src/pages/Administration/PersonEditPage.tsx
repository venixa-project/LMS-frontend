import React, { useState, useEffect, useMemo } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { usePeopleStore } from '../../lib/peopleStore';
import { peopleApi } from '../../lib/peopleApiService';
import { useCourseStore } from '../../lib/courseStore';
import { useDepartmentStore } from '../../lib/departmentStore';
import { User, RoleName, UserAccountStatus } from '../../types';
import { isValidEmail, isValidPhone, sanitizePhoneInput } from '../../lib/validation';
import {
  ArrowLeft, CheckCircle2, AlertCircle, Building, Mail,
  Phone, Users, Shield, GraduationCap, Award, Check, X, GitBranch
} from 'lucide-react';
import { useTranslation } from 'react-i18next';

export const PersonEditPage: React.FC = () => {
  const { t: _ts } = useTranslation('screens');
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { getUserById, updateUser, isEmailTaken } = usePeopleStore();
  const { departments, fetchDepartments, isLoading: isDeptsLoading } = useDepartmentStore();

  useEffect(() => {
    fetchDepartments();
  }, [fetchDepartments]);

  const existingPerson = id ? getUserById(id) : undefined;

  // Form Fields
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  
  // Two-tiered department selection
  const mainDepartments = useMemo(() => {
    return departments.filter((d) => !d.parentId);
  }, [departments]);

  const [selectedMainDeptId, setSelectedMainDeptId] = useState('');
  const [selectedSubDeptId, setSelectedSubDeptId] = useState('');

  const availableSubDepartments = useMemo(() => {
    if (!selectedMainDeptId) return [];
    return departments.filter((d) => d.parentId === selectedMainDeptId);
  }, [departments, selectedMainDeptId]);

  const [activeRole, setActiveRole] = useState<RoleName>('learner');
  const [status, setStatus] = useState<UserAccountStatus>('active');
  const [rollNo, setRollNo] = useState('');
  const [specialization, setSpecialization] = useState('');
  const [selectedCourses, setSelectedCourses] = useState<string[]>([]);

  // UI state
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showDiscardPrompt, setShowDiscardPrompt] = useState(false);

  const resolveDeptSelection = (rawDeptId: string) => {
    if (!rawDeptId || departments.length === 0) return;
    const target = departments.find((d) => d.id === rawDeptId);
    if (!target) {
      const firstMain = departments.find((d) => !d.parentId);
      if (firstMain) setSelectedMainDeptId(firstMain.id);
      return;
    }
    if (target.parentId) {
      setSelectedMainDeptId(target.parentId);
      setSelectedSubDeptId(target.id);
    } else {
      setSelectedMainDeptId(target.id);
      setSelectedSubDeptId('');
    }
  };

  // Initialize fields from existing person
  useEffect(() => {
    if (existingPerson) {
      setFirstName(existingPerson.firstName || '');
      setLastName(existingPerson.lastName || '');
      setEmail(existingPerson.email || '');
      setPhone(existingPerson.phone || '');
      resolveDeptSelection(existingPerson.departmentId || '');
      setActiveRole(existingPerson.activeRole);
      setStatus(existingPerson.status);
      setRollNo(existingPerson.rollNo || '');
      setSpecialization(existingPerson.specialization || '');
      setSelectedCourses(existingPerson.eligibleCourseIds || [useCourseStore.getState().courses[0]?.id || '']);
    } else if (id) {
      peopleApi.get(id).then((p) => {
        if (p) {
          setFirstName(p.firstName || '');
          setLastName(p.lastName || '');
          setEmail(p.email || '');
          setPhone(p.phone || '');
          resolveDeptSelection(p.departmentId || '');
          setActiveRole(p.activeRole);
          setStatus(p.status);
          setRollNo(p.rollNo || '');
          setSpecialization(p.specialization || '');
        }
      }).catch((e) => console.error(e));
    }
  }, [existingPerson, id, departments]);

  const handleMainDeptChange = (newMainId: string) => {
    setSelectedMainDeptId(newMainId);
    const children = departments.filter((d) => d.parentId === newMainId);
    setSelectedSubDeptId(children.length > 0 ? children[0].id : '');
  };

  const selectedMainDept = useMemo(() => {
    return departments.find((d) => d.id === selectedMainDeptId);
  }, [departments, selectedMainDeptId]);

  const selectedSubDept = useMemo(() => {
    return departments.find((d) => d.id === selectedSubDeptId);
  }, [departments, selectedSubDeptId]);

  const isStudent = activeRole === 'student' || activeRole === 'learner';
  const isFaculty = activeRole === 'trainer' || activeRole === 'instructor';
  const isStaff = !isStudent && !isFaculty;

  const targetTab = isStudent ? 'students' : isFaculty ? 'faculty' : 'staff';

  const navigateBack = () => {
    navigate(`/people?tab=${targetTab}`);
  };

  const handleCancel = () => {
    // If dirty, confirm
    const effectiveDepartmentId = selectedSubDeptId || selectedMainDeptId;
    const isDirty =
      existingPerson &&
      (firstName !== existingPerson.firstName ||
        lastName !== existingPerson.lastName ||
        email !== existingPerson.email ||
        phone !== (existingPerson.phone || '') ||
        status !== existingPerson.status ||
        effectiveDepartmentId !== (existingPerson.departmentId || ''));

    if (isDirty) {
      setShowDiscardPrompt(true);
    } else {
      navigateBack();
    }
  };

  const toggleCourseSelection = (courseId: string) => {
    if (selectedCourses.includes(courseId)) {
      setSelectedCourses(selectedCourses.filter((c) => c !== courseId));
    } else {
      setSelectedCourses([...selectedCourses, courseId]);
    }
  };

  const validate = (): boolean => {
    const errs: Record<string, string> = {};
    if (!firstName.trim()) errs.firstName = 'First name is required.';
    if (!lastName.trim()) errs.lastName = 'Last name is required.';
    if (!email.trim()) {
      errs.email = 'Email address is required.';
    } else if (!isValidEmail(email)) {
      errs.email = 'Please provide a valid email format.';
    } else if (isEmailTaken(email.trim(), id)) {
      errs.email = 'This email address is already registered to another account.';
    }
    if (!phone.trim()) {
      errs.phone = 'Contact phone number is required.';
    } else if (!isValidPhone(phone)) {
      errs.phone = 'Enter a valid 10-digit phone number (or +country code with 10-15 digits).';
    }
    if (!selectedMainDeptId) {
      errs.departmentId = 'Academic division / main department is required.';
    }
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate() || !existingPerson) return;

    setIsSubmitting(true);

    const effectiveDepartmentId = selectedSubDeptId || selectedMainDeptId;

    const updatedUser: User = {
      ...existingPerson,
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      displayName: `${firstName.trim()} ${lastName.trim()}`,
      email: email.trim(),
      phone: phone.trim() || undefined,
      departmentId: effectiveDepartmentId,
      status,
      rollNo: existingPerson.rollNo || (isStudent ? rollNo.trim() || undefined : undefined),
      specialization: isFaculty ? specialization.trim() || undefined : (isStudent && selectedSubDept ? selectedSubDept.name : existingPerson.specialization),
      eligibleCourseIds: isFaculty ? selectedCourses : undefined,
      updatedAt: new Date().toISOString()
    };

    const res = await updateUser(updatedUser);

    setTimeout(() => {
      setIsSubmitting(false);
      if (res.success) {
        navigate(`/people?tab=${targetTab}&updated=true&name=${encodeURIComponent(updatedUser.displayName)}`);
      } else {
        setErrors({ form: res.message });
      }
    }, 400);
  };

  if (!existingPerson) {
    return (
      <div style={{ maxWidth: '640px', margin: '40px auto', textAlign: 'center' }} className="card">
        <AlertCircle size={44} color="var(--danger)" style={{ margin: '0 auto 12px' }} />
        <h2 style={{ fontSize: '1.4rem', margin: '0 0 8px' }}>{_ts('member_record_not_found_16fead')}</h2>
        <p className="text-secondary text-sm" style={{ marginBottom: '20px' }}>
          {_ts('the_requested_member_identifier_d7effc')} <code style={{ background: 'var(--bg-input)', padding: '2px 6px', borderRadius: '4px' }}>{id}</code> {_ts('could_not_be_located_in_the_dire_a527c5')}
        </p>
        <Link to="/people" className="btn btn-primary" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
          <ArrowLeft size={14} /> {_ts('return_to_people_faculty_directo_79fdc9')}
        </Link>
      </div>
    );
  }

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
          <ArrowLeft size={14} /> {_ts('back_to_directory_e02304')}
        </button>

        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
          <Link to="/people" style={{ color: 'var(--text-muted)', textDecoration: 'none' }}>{_ts('people_faculty_c4a9c0')}</Link>
          <span>/</span>
          <span style={{ color: 'var(--text-main)', fontWeight: 600 }}>{_ts('edit_member_6d69a8')} {existingPerson.displayName}</span>
        </div>
      </div>

      {/* Header Card */}
      <div className="card" style={{ padding: '24px', marginBottom: '24px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '16px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
            <div style={{
              width: '52px',
              height: '52px',
              borderRadius: '50%',
              background: isFaculty
                ? 'linear-gradient(135deg, #06b6d4, #3b82f6)'
                : isStudent
                ? 'linear-gradient(135deg, var(--primary), var(--accent-purple))'
                : 'linear-gradient(135deg, #f59e0b, #ef4444)',
              color: '#fff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontWeight: 800,
              fontSize: '1.25rem',
              boxShadow: 'var(--shadow-md)'
            }}>
              {existingPerson.firstName?.[0] || 'U'}
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                <span className="badge badge-primary">{activeRole.replace('_', ' ')}</span>
                <span className={`badge badge-${status}`}>{status}</span>
                <span className="text-muted text-xs">{_ts('id_e0f0b0')} {existingPerson.id}</span>
              </div>
              <h1 style={{ fontSize: '1.75rem', margin: 0, fontWeight: 700 }}>
                {_ts('edit_profile_c46486')} {existingPerson.displayName}
              </h1>
              <p className="text-secondary text-sm" style={{ margin: '2px 0 0 0' }}>
                {_ts('update_institutional_credentials_41c395')}
              </p>
            </div>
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

      {/* Edit Form */}
      <form onSubmit={handleSubmit}>
        {/* Section 1: Personal Details */}
        <div className="card" style={{ padding: '24px', marginBottom: '20px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '18px', paddingBottom: '12px', borderBottom: '1px solid var(--border-subtle)' }}>
            <Users size={18} color="var(--primary)" />
            <h3 style={{ fontSize: '1.1rem', margin: 0, fontWeight: 700 }}>{_ts('personal_information_61f166')}</h3>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '16px', marginBottom: '16px' }}>
            <div className="form-group">
              <label className="form-label">
                {_ts('first_name_bc910f')} <span className="required">*</span>
              </label>
              <input
                type="text"
                className={`form-input ${errors.firstName ? 'input-error' : ''}`}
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
                {_ts('email_address_643a86')} <span className="required">*</span>
              </label>
              <div style={{ position: 'relative' }}>
                <Mail size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                <input
                  type="email"
                  className={`form-input ${errors.email ? 'input-error' : ''}`}
                  style={{ paddingLeft: '36px' }}
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (errors.email) setErrors({ ...errors, email: '' });
                  }}
                />
              </div>
              {errors.email && <span className="form-error-msg">{errors.email}</span>}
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

        {/* Section 2: Department & Status Settings */}
        <div className="card" style={{ padding: '24px', marginBottom: '20px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '18px', paddingBottom: '12px', borderBottom: '1px solid var(--border-subtle)' }}>
            <Building size={18} color="var(--primary)" />
            <h3 style={{ fontSize: '1.1rem', margin: 0, fontWeight: 700 }}>{_ts('department_account_status_89d64b')}</h3>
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
                  <option value="">{_ts('loading_divisions_0eaf88')}</option>
                ) : mainDepartments.length === 0 ? (
                  <option value="">{_ts('no_departments_available_ca9dc3')}</option>
                ) : (
                  mainDepartments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name} ({d.code})
                    </option>
                  ))
                )}
              </select>
              {errors.departmentId && <span className="form-error-msg">{errors.departmentId}</span>}
            </div>

            {/* Sub-Department / Academic Branch (Specialization) */}
            <div className="form-group">
              <label className="form-label">{_ts('sub_department_academic_branch_6bc45a')}</label>
              <select
                className="form-select"
                value={selectedSubDeptId}
                onChange={(e) => setSelectedSubDeptId(e.target.value)}
                disabled={isDeptsLoading || availableSubDepartments.length === 0}
              >
                {availableSubDepartments.length === 0 ? (
                  <option value="">{_ts('no_sub_units_mdash_direct_divisi_1e12f1')}</option>
                ) : (
                  <>
                    <option value="">{_ts('general_division_no_sub_unit_5b647f')}</option>
                    {availableSubDepartments.map((sub) => (
                      <option key={sub.id} value={sub.id}>
                        {sub.name} ({sub.code}{_ts('sub_unit_80b767')}
                      </option>
                    ))}
                  </>
                )}
              </select>
              <span className="text-muted text-xs">
                {availableSubDepartments.length > 0
                  ? _ts('assigns_scholar_to_a_specific_ac_16adf7')
                  : _ts('this_academic_division_has_no_su_356db1')}
              </span>
            </div>

            {/* Account Status */}
            <div className="form-group">
              <label className="form-label">{_ts('account_status_a0721c')}</label>
              <select
                className="form-select"
                value={status}
                onChange={(e) => setStatus(e.target.value as UserAccountStatus)}
              >
                <option value="active">{_ts('active_access_enabled_342eed')}</option>
                <option value="invited">{_ts('invited_pending_verification_15a8ff')}</option>
                <option value="suspended">{_ts('suspended_access_temporarily_pau_f2bf4d')}</option>
                <option value="deactivated">{_ts('deactivated_archived_account_fe08ef')}</option>
              </select>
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
              <span style={{ color: 'var(--text-secondary)' }}>{_ts('current_academic_path_70a159')}</span>
              <strong style={{ color: 'var(--text-main)' }}>
                {selectedMainDept ? `${selectedMainDept.name} (${selectedMainDept.code})` : _ts('unassigned_3476bf')}
              </strong>
              {selectedSubDept ? (
                <>
                  <span style={{ color: 'var(--primary)', fontWeight: 700 }}>{_ts('rarr_2ee55a')}</span>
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
                ? `Member record is filed under branch "${selectedSubDept.name}" reporting to "${selectedMainDept?.name}".`
                : `Member is enrolled directly under the "${selectedMainDept?.name || 'Department'}" division.`}
            </span>
          </div>

          {isStudent && (
            <div className="form-group">
              <label className="form-label">{_ts('student_roll_number_scholar_id_ae968a')}</label>
              <input
                type="text"
                className="form-input"
                placeholder={_ts('stu_2026_001_fb8fa3')}
                value={rollNo}
                readOnly={Boolean(existingPerson?.rollNo)}
                disabled={Boolean(existingPerson?.rollNo)}
                onChange={(e) => { if (!existingPerson?.rollNo) setRollNo(e.target.value); }}
              />
            </div>
          )}

          {isFaculty && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div className="form-group">
                <label className="form-label">{_ts('academic_specialization_da6151')}</label>
                <input
                  type="text"
                  className="form-input"
                  value={specialization}
                  onChange={(e) => setSpecialization(e.target.value)}
                  placeholder={_ts('e_g_distributed_cloud_systems_ea5381')}
                />
              </div>

              <div>
                <label className="form-label" style={{ marginBottom: '8px' }}>
                  {_ts('permitted_teaching_course_alloca_15cffe')}
                </label>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '8px' }}>
                  {useCourseStore.getState().courses.map((crs) => {
                    const isSelected = selectedCourses.includes(crs.id);
                    return (
                      <div
                        key={crs.id}
                        onClick={() => toggleCourseSelection(crs.id)}
                        style={{
                          background: isSelected ? 'rgba(99, 102, 241, 0.1)' : 'var(--bg-input)',
                          border: `1px solid ${isSelected ? 'var(--primary)' : 'var(--border-subtle)'}`,
                          borderRadius: 'var(--radius-sm)',
                          padding: '10px 12px',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '10px',
                          cursor: 'pointer',
                          transition: 'all 0.15s ease'
                        }}
                      >
                        <div style={{
                          width: '18px',
                          height: '18px',
                          borderRadius: '4px',
                          border: `1px solid ${isSelected ? 'var(--primary)' : 'var(--border-subtle)'}`,
                          background: isSelected ? 'var(--primary)' : 'transparent',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          color: '#fff',
                          flexShrink: 0
                        }}>
                          {isSelected && <Check size={12} strokeWidth={3} />}
                        </div>
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div style={{ fontSize: '0.825rem', fontWeight: 600, color: 'var(--text-main)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {crs.title}
                          </div>
                          <span className="text-muted text-xs">{crs.level} {_ts('bull_8d0ebc')} {crs.category}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Action Controls */}
        <div className="card" style={{ padding: '16px 24px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={handleCancel}
            disabled={isSubmitting}
          >
            {_ts('cancel_ea4788')}
          </button>

          <button
            type="submit"
            className="btn btn-primary"
            disabled={isSubmitting}
            style={{ minWidth: '160px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
          >
            {isSubmitting ? _ts('saving_changes_72ef29') : (
              <>
                <CheckCircle2 size={16} /> {_ts('save_changes_f5d604')}
              </>
            )}
          </button>
        </div>
      </form>

      {/* Discard Confirmation Modal */}
      {showDiscardPrompt && (
        <div className="modal-overlay" onClick={() => setShowDiscardPrompt(false)}>
          <div className="modal-card" style={{ maxWidth: '460px' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 style={{ fontSize: '1.1rem', margin: 0 }}>{_ts('discard_unsaved_modifications_0e0d6f')}</h3>
              <button onClick={() => setShowDiscardPrompt(false)} style={{ color: 'var(--text-muted)' }}>
                <X size={20} />
              </button>
            </div>
            <div className="modal-body">
              <p className="text-secondary text-sm">
                {_ts('you_have_unsaved_changes_to_this_e76288')}
              </p>
            </div>
            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={() => setShowDiscardPrompt(false)}>
                {_ts('continue_editing_a5843c')}
              </button>
              <button className="btn btn-danger" style={{ background: 'var(--danger)', color: '#fff' }} onClick={navigateBack}>
                {_ts('discard_changes_4b0cf7')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
