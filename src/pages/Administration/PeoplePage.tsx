import React, { useState, useEffect, useRef } from 'react';
import * as XLSX from 'xlsx';
import { useLocation, useSearchParams, Link, useNavigate } from 'react-router-dom';
import { useAuthStore } from '../../lib/store';
import { usePeopleStore } from '../../lib/peopleStore';
import { peopleApi } from '../../lib/peopleApiService';
import { useCourseStore } from '../../lib/courseStore';
import { useCohortStore } from '../../lib/cohortStore';
import { useDepartmentStore } from '../../lib/departmentStore';
import { User, RoleName, UserAccountStatus } from '../../types';
import {
  Users, UserPlus, Upload, Search, Filter, Mail, CheckCircle2,
  Clock, AlertCircle, X, Download, Shield, Eye, MoreHorizontal, MoreVertical,
  GraduationCap, Edit2, UserMinus, UserCheck, BookOpen, Award,
  Calendar, Activity, ArrowRight, Check, Key, Trash2
} from 'lucide-react';
import { useTranslation } from 'react-i18next';

interface Props {
  initialMode?: 'all' | 'students' | 'faculty' | 'staff';
}

export const PeoplePage: React.FC<Props> = ({ initialMode = 'all' }) => {
  const { t: _ts } = useTranslation('screens');
  const { user } = useAuthStore();
  const navigate = useNavigate();
  const location = useLocation();
  const isFacultyViewer = user?.activeRole === 'trainer' || user?.activeRole === 'instructor';
  const [searchParams, setSearchParams] = useSearchParams();

  const { users, toggleUserStatus, fetchPeople, isLoading, deleteUser, inviteUser, resetPassword } = usePeopleStore();
  const { departments, fetchDepartments } = useDepartmentStore();
  const { cohorts, fetchCohorts } = useCohortStore();
  const { courses, fetchCourses } = useCourseStore();

  useEffect(() => {
    fetchDepartments();
    fetchCohorts();
    fetchCourses();
  }, [fetchDepartments, fetchCohorts, fetchCourses]);

  useEffect(() => {
    fetchPeople();
  }, [fetchPeople]);

  const [resetConfirmation, setResetConfirmation] = useState<{ user: User; temporaryPassword: string } | null>(null);
  const [copiedReset, setCopiedReset] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [activeActionMenuId, setActiveActionMenuId] = useState<string | null>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (!(event.target as HTMLElement).closest('.action-menu-container')) {
        setActiveActionMenuId(null);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setActiveActionMenuId(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const handleResetPassword = async (targetUser: User) => {
    setIsResetting(true);
    const res = await resetPassword(targetUser.id);
    setIsResetting(false);
    if (res.success && res.temporaryPassword) {
      setResetConfirmation({
        user: targetUser,
        temporaryPassword: res.temporaryPassword,
      });
    } else {
      showNotice(res.message || 'Failed to reset password.');
    }
  };

  // Determine active tab from search params, location, or initial mode (defaults to students)
  const resolveTab = (): 'students' | 'faculty' | 'staff' => {
    if (isFacultyViewer) return 'students';
    const tabParam = searchParams.get('tab');
    if (tabParam === 'students' || tabParam === 'faculty' || tabParam === 'staff') {
      return tabParam;
    }
    if (location.pathname === '/students' || initialMode === 'students') return 'students';
    if (location.pathname === '/faculty' || initialMode === 'faculty') return 'faculty';
    if (initialMode === 'staff') return 'staff';
    return 'students';
  };

  const [activeTab, setActiveTabState] = useState<'students' | 'faculty' | 'staff'>(resolveTab);

  useEffect(() => {
    if (isFacultyViewer) {
      setActiveTabState('students');
      return;
    }
    const tabParam = searchParams.get('tab');
    if (tabParam === 'students' || tabParam === 'faculty' || tabParam === 'staff') {
      setActiveTabState(tabParam);
    } else if (location.pathname === '/students') {
      setActiveTabState('students');
    } else if (location.pathname === '/faculty') {
      setActiveTabState('faculty');
    }
  }, [searchParams, location.pathname, isFacultyViewer]);

  const handleTabChange = (newTab: 'students' | 'faculty' | 'staff') => {
    setActiveActionMenuId(null);
    setActiveTabState(newTab);
    setSearchParams({ tab: newTab });
  };

  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('all');
  const [deptFilter, setDeptFilter] = useState<string>('all');
  const [cohortFilter, setCohortFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');

  // Lightweight Modals & Drawers
  const [isCsvModalOpen, setIsCsvModalOpen] = useState(false);
  const [selectedUserDetail, setSelectedUserDetail] = useState<User | null>(null);
  const [statusChangeUser, setStatusChangeUser] = useState<User | null>(null);
  const [deleteConfirmUser, setDeleteConfirmUser] = useState<User | null>(null);
  const [isDeleteModalVisible, setIsDeleteModalVisible] = useState(false);
  const [isDeletingUser, setIsDeletingUser] = useState(false);

  useEffect(() => {
    if (deleteConfirmUser) {
      const raf = requestAnimationFrame(() => setIsDeleteModalVisible(true));
      return () => cancelAnimationFrame(raf);
    }
    setIsDeleteModalVisible(false);
  }, [deleteConfirmUser]);

  const closeDeleteModal = () => {
    if (isDeletingUser) return;
    setIsDeleteModalVisible(false);
    setTimeout(() => setDeleteConfirmUser(null), 200);
  };
  const [facultyAssignUser, setFacultyAssignUser] = useState<User | null>(null);
  const [selectedCourseToAssign, setSelectedCourseToAssign] = useState(useCourseStore.getState().courses[0]?.id || '');

  // Feedback notifications
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  // CSV / Excel Bulk Import state
  const csvFileInputRef = useRef<HTMLInputElement>(null);
  const [csvStep, setCsvStep] = useState<'upload' | 'preview' | 'complete'>('upload');
  const [csvFileName, setCsvFileName] = useState<string | null>(null);
  const [selectedBulkFile, setSelectedBulkFile] = useState<File | null>(null);
  const [bulkPreviewRows, setBulkPreviewRows] = useState<
    Array<{ rowNumber: number; name: string; email: string; role: string; issue?: string }>
  >([]);
  const [bulkUploadError, setBulkUploadError] = useState<string | null>(null);
  const [isBulkImporting, setIsBulkImporting] = useState(false);
  const [bulkImportResult, setBulkImportResult] = useState<{
    totalProcessed: number;
    importedCount: number;
    failedCount: number;
    invalidRows: Array<{ rowNumber: number; email?: string; issues: string[] }>;
    generatedCredentials?: Array<{ email: string; role: string; temporaryPassword: string }>;
  } | null>(null);

  const handleBulkFileSelected = async (file: File) => {
    setBulkUploadError(null);
    const extOk = /\.(xlsx|xls|csv)$/i.test(file.name);
    if (!extOk) {
      setBulkUploadError('Unsupported file format. Please upload a .xlsx, .xls, or .csv file.');
      return;
    }
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: 'array' });
      const sheetName = wb.SheetNames[0];
      if (!sheetName || !wb.Sheets[sheetName]) {
        setBulkUploadError('The uploaded workbook contains no worksheets.');
        return;
      }
      const rows = XLSX.utils.sheet_to_json<Record<string, any>>(wb.Sheets[sheetName], { defval: '' });
      const nonBlank = rows.filter((r) => Object.values(r).some((v) => String(v ?? '').trim() !== ''));
      if (nonBlank.length === 0) {
        setBulkUploadError('The uploaded file contains no data rows.');
        return;
      }

      const seen = new Set<string>();
      const parsed = nonBlank.map((r, idx) => {
        const email = String(r['email'] || r['Email'] || r['E-mail'] || '').trim().toLowerCase();
        const firstName = String(r['firstName'] || r['First Name'] || r['first_name'] || '').trim();
        const lastName = String(r['lastName'] || r['Last Name'] || r['last_name'] || '').trim();
        const role = String(r['role'] || r['Role'] || r['activeRole'] || 'student').trim();
        const phone = String(r['phone'] || r['Phone'] || r['mobile'] || r['Mobile'] || '').trim();
        const phoneDigits = phone.replace(/\D/g, '');
        const isPhoneValid =
          phone !== '' &&
          /^\+?[\d\s()-]+$/.test(phone) &&
          (phone.startsWith('+')
            ? phoneDigits.length >= 10 && phoneDigits.length <= 15
            : phoneDigits.length === 10);
        let issue: string | undefined;
        if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) issue = 'Invalid Email';
        else if (!firstName) issue = 'Missing First Name';
        else if (!phone) issue = 'Missing Phone';
        else if (!isPhoneValid) issue = 'Invalid Phone';
        else if (seen.has(email)) issue = 'Duplicate Email';
        else if (users.some((u) => u.email.toLowerCase() === email)) issue = 'Already Registered';
        if (email) seen.add(email);
        return {
          rowNumber: idx + 2,
          name: `${firstName} ${lastName}`.trim() || '—',
          email: email || '—',
          role,
          issue,
        };
      });

      setSelectedBulkFile(file);
      setCsvFileName(file.name);
      setBulkPreviewRows(parsed);
      setBulkImportResult(null);
      setCsvStep('preview');
    } catch {
      setBulkUploadError('Could not read Excel/CSV file. The file may be corrupted.');
    }
  };

  const handleConfirmBulkImport = async () => {
    if (!selectedBulkFile) return;
    setIsBulkImporting(true);
    setBulkUploadError(null);
    try {
      const result = await peopleApi.bulkImport(selectedBulkFile);
      setBulkImportResult(result);
      setCsvStep('complete');
      await fetchPeople();
    } catch (err: any) {
      const msg = err?.response?.data?.message || err?.message || 'Bulk import failed.';
      setBulkUploadError(msg);
    } finally {
      setIsBulkImporting(false);
    }
  };

  const handleDownloadBulkErrorReport = () => {
    if (!bulkImportResult?.invalidRows?.length) return;
    const header = 'Row Number,Email,Issues\n';
    const body = bulkImportResult.invalidRows
      .map((r) => `${r.rowNumber},"${(r.email || '').replace(/"/g, '""')}","${r.issues.join('; ').replace(/"/g, '""')}"`)
      .join('\n');
    const blob = new Blob([header + body], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'import_errors_report.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const showNotice = (msg: string) => {
    setActionNotice(msg);
    setTimeout(() => setActionNotice(null), 5000);
  };

  // Check URL params for banner messages from full pages
  useEffect(() => {
    const created = searchParams.get('created');
    const updated = searchParams.get('updated');
    const name = searchParams.get('name');

    if (created === 'true') {
      const decodedName = name ? decodeURIComponent(name) : 'New member';
      showNotice(`"${decodedName}" has been successfully added to the institution directory.`);
    } else if (updated === 'true') {
      const decodedName = name ? decodeURIComponent(name) : 'Member';
      showNotice(`Profile details updated successfully for "${decodedName}".`);
    }
  }, [searchParams]);

  const studentCount = users.filter((u) => u.activeRole === 'student' || u.activeRole === 'learner').length;
  const facultyCount = users.filter((u) => u.activeRole === 'trainer' || u.activeRole === 'instructor').length;
  const staffCount = users.filter((u) => u.activeRole !== 'student' && u.activeRole !== 'learner' && u.activeRole !== 'trainer' && u.activeRole !== 'instructor').length;

  // Filter users based on active tab & filters
  const filteredUsers = users.filter((u) => {
    // Faculty only views students
    if (isFacultyViewer && u.activeRole !== 'student' && u.activeRole !== 'learner') return false;

    // Tab filter: Students, Faculty & Trainers, All Staff
    if (activeTab === 'students' && u.activeRole !== 'student' && u.activeRole !== 'learner') return false;
    if (activeTab === 'faculty' && u.activeRole !== 'trainer' && u.activeRole !== 'instructor') return false;
    if (activeTab === 'staff') {
      const isStudent = u.activeRole === 'student' || u.activeRole === 'learner';
      const isFaculty = u.activeRole === 'trainer' || u.activeRole === 'instructor';
      if (isStudent || isFaculty) return false;
    }

    // Search query
    const q = search.trim().toLowerCase();
    const fullName = `${u.firstName || ''} ${u.lastName || ''}`.trim().toLowerCase();
    const matchesSearch =
      !q ||
      (u.displayName || '').toLowerCase().includes(q) ||
      (u.firstName || '').toLowerCase().includes(q) ||
      (u.lastName || '').toLowerCase().includes(q) ||
      fullName.includes(q) ||
      (u.email || '').toLowerCase().includes(q) ||
      Boolean(u.rollNo && u.rollNo.toLowerCase().includes(q));

    // Role filter
    const matchesRole = roleFilter === 'all' || u.activeRole === roleFilter;

    // Department filter (matches direct assignment OR sub-departments under this parent)
    const matchesDept =
      deptFilter === 'all' ||
      u.departmentId === deptFilter ||
      departments.find((d) => d.id === u.departmentId)?.parentId === deptFilter;

    // Status filter
    const matchesStatus = statusFilter === 'all' || u.status === statusFilter;

    return matchesSearch && matchesRole && matchesDept && matchesStatus;
  });

  // Handle Status Toggle (Activate / Deactivate) via Store
  const handleConfirmStatusChange = async () => {
    if (!statusChangeUser) return;
    const res = await toggleUserStatus(statusChangeUser.id);
    if (res.success) {
      showNotice(res.message);
      if (selectedUserDetail?.id === statusChangeUser.id) {
        setSelectedUserDetail({ ...selectedUserDetail, status: res.newStatus || 'active' });
      }
    }
    setStatusChangeUser(null);
  };

  // Handle Assign Course to Faculty
  const handleAssignCourse = () => {
    if (!facultyAssignUser) return;
    const course = useCourseStore.getState().courses.find((c) => c.id === selectedCourseToAssign);
    showNotice(`Assigned "${course?.title || 'Course'}" to faculty ${facultyAssignUser.displayName}.`);
    setFacultyAssignUser(null);
  };

  const getPageTitle = () => {
    if (isFacultyViewer) return 'My Assigned Students & Learning Progress';
    if (activeTab === 'students') return 'Student Directory & Academic Progress';
    if (activeTab === 'faculty') return 'Faculty & Trainers Directory';
    return 'Staff Directory & Administrative Access';
  };

  const getPageSubtitle = () => {
    if (isFacultyViewer) return 'Monitor syllabus completion, attendance rates, and assessment scores for students in your assigned courses';
    if (activeTab === 'students') return 'Oversee enrolled student profiles, academic progress, cohort allocations, and status';
    if (activeTab === 'faculty') return 'Manage faculty profiles, department appointments, teaching workloads, and course allocations';
    return 'Oversee campus administrators, operational coordinators, support staff, and administrative privileges';
  };

  return (
    <div>
      {/* Header and Quick Actions */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '24px', flexWrap: 'wrap', gap: '16px' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
            <span className="badge badge-primary">{isFacultyViewer ? _ts('faculty_scope_546fd8') : _ts('people_faculty_c4a9c0')}</span>
            {isFacultyViewer && <span className="badge badge-draft">{_ts('dr_james_wilson_c3af1a')}</span>}
          </div>
          <h1 style={{ fontSize: '1.75rem', margin: 0 }}>{getPageTitle()}</h1>
          <p className="text-secondary text-sm">{getPageSubtitle()}</p>
        </div>

        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          {isFacultyViewer ? (
            <span className="badge badge-draft" style={{ padding: '8px 14px', fontSize: '0.85rem' }}>
              {_ts('enrolled_course_mentorship_activ_f71376')}
            </span>
          ) : (
            <>
              <button className="btn btn-secondary" onClick={() => { setCsvStep('upload'); setIsCsvModalOpen(true); }}>
                <Upload size={16} /> {_ts('bulk_csv_import_d9f4c2')}
              </button>
              {activeTab === 'students' ? (
                <Link to="/people/new?role=student" className="btn btn-primary" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                  <UserPlus size={16} /> {_ts('add_student_8d90f0')}
                </Link>
              ) : activeTab === 'faculty' ? (
                <Link to="/people/new?role=faculty" className="btn btn-primary" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                  <GraduationCap size={16} /> {_ts('add_faculty_trainer_8701d5')}
                </Link>
              ) : (
                <Link to="/people/new?role=staff" className="btn btn-primary" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                  <UserPlus size={16} /> {_ts('add_staff_member_4b1e92')}
                </Link>
              )}
            </>
          )}
        </div>
      </div>

      {actionNotice && (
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
          <span>{actionNotice}</span>
        </div>
      )}

      {/* Unified People & Faculty 3 Tabs (Admin Only) */}
      {!isFacultyViewer && (
        <div
          className="tabs-nav"
          style={{
            marginBottom: '20px',
            display: 'flex',
            gap: '8px',
            flexWrap: 'wrap',
            borderBottom: '1px solid var(--border-subtle)',
            paddingBottom: '12px'
          }}
        >
          <button
            className={`tab-btn ${activeTab === 'students' ? 'active' : ''}`}
            onClick={() => handleTabChange('students')}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              padding: '8px 18px',
              borderRadius: 'var(--radius-md, 8px)',
              fontSize: '0.875rem',
              fontWeight: 600,
              cursor: 'pointer',
              transition: 'var(--transition)',
              background: activeTab === 'students'
                ? 'var(--brand-blue, #2563EB)'
                : 'var(--bg-card)',
              color: activeTab === 'students' ? '#ffffff' : 'var(--text-secondary)',
              border: activeTab === 'students' ? '1px solid var(--brand-blue, #2563EB)' : '1px solid var(--border-subtle)',
              boxShadow: activeTab === 'students' ? '0 2px 8px rgba(37, 99, 235, 0.25)' : 'none'
            }}
          >
            <UserCheck size={16} />
            {_ts('students_b76b50')}{studentCount})
          </button>

          <button
            className={`tab-btn ${activeTab === 'faculty' ? 'active' : ''}`}
            onClick={() => handleTabChange('faculty')}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              padding: '8px 18px',
              borderRadius: 'var(--radius-md, 8px)',
              fontSize: '0.875rem',
              fontWeight: 600,
              cursor: 'pointer',
              transition: 'var(--transition)',
              background: activeTab === 'faculty'
                ? 'var(--brand-blue, #2563EB)'
                : 'var(--bg-card)',
              color: activeTab === 'faculty' ? '#ffffff' : 'var(--text-secondary)',
              border: activeTab === 'faculty' ? '1px solid var(--brand-blue, #2563EB)' : '1px solid var(--border-subtle)',
              boxShadow: activeTab === 'faculty' ? '0 2px 8px rgba(37, 99, 235, 0.25)' : 'none'
            }}
          >
            <GraduationCap size={16} />
            {_ts('faculty_trainers_0fd0a7')}{facultyCount})
          </button>

          <button
            className={`tab-btn ${activeTab === 'staff' ? 'active' : ''}`}
            onClick={() => handleTabChange('staff')}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              padding: '8px 18px',
              borderRadius: 'var(--radius-md, 8px)',
              fontSize: '0.875rem',
              fontWeight: 600,
              cursor: 'pointer',
              transition: 'var(--transition)',
              background: activeTab === 'staff'
                ? 'var(--brand-blue, #2563EB)'
                : 'var(--bg-card)',
              color: activeTab === 'staff' ? '#ffffff' : 'var(--text-secondary)',
              border: activeTab === 'staff' ? '1px solid var(--brand-blue, #2563EB)' : '1px solid var(--border-subtle)',
              boxShadow: activeTab === 'staff' ? '0 2px 8px rgba(37, 99, 235, 0.25)' : 'none'
            }}
          >
            <Shield size={16} />
            {_ts('all_staff_7e9a46')}{staffCount})
          </button>
        </div>
      )}

      {/* Filter toolbar */}
      <div className="card" style={{ padding: '16px', marginBottom: '20px' }}>
        <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center' }}>
          <div style={{ position: 'relative', flex: 1, minWidth: '240px' }}>
            <Search size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
            <input
              type="text"
              placeholder={`Search ${activeTab === 'students' ? 'students by name or roll number' : activeTab === 'faculty' ? 'faculty by name or specialization' : 'staff members by name or email'}...`}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="form-input"
              style={{ paddingLeft: '38px' }}
            />
          </div>

          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            {/* Department Filter */}
            <select
              className="form-select"
              value={deptFilter}
              onChange={(e) => setDeptFilter(e.target.value)}
              style={{ width: 'auto' }}
            >
              <option value="all">{_ts('all_departments_amp_branches_9d6492')}</option>
              {departments
                .filter((d) => !d.parentId)
                .map((main) => {
                  const subDepts = departments.filter((d) => d.parentId === main.id);
                  return (
                    <React.Fragment key={main.id}>
                      <option value={main.id}>
                        {main.name} ({main.code}) {subDepts.length > 0 ? `[All Branches]` : ''}
                      </option>
                      {subDepts.map((sub) => (
                        <option key={sub.id} value={sub.id}>
                          {_ts('nbsp_nbsp_nbsp_nbsp_bd3f8d')} {sub.name} ({sub.code})
                        </option>
                      ))}
                    </React.Fragment>
                  );
                })}
            </select>

            {/* Status Filter */}
            <select
              className="form-select"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              style={{ width: 'auto' }}
            >
              <option value="all">{_ts('all_statuses_a775fc')}</option>
              <option value="active">{_ts('active_4d3d76')}</option>
              <option value="invited">{_ts('invited_pending_bac851')}</option>
              <option value="suspended">{_ts('suspended_8bf906')}</option>
              <option value="deactivated">{_ts('deactivated_43c758')}</option>
            </select>
          </div>

          <span className="text-muted text-xs font-semibold">{filteredUsers.length} {_ts('records_found_e4dcdb')}</span>
        </div>
      </div>

      {/* Users Table */}
      <div className={`table-container people-table-container ${activeTab === 'students' ? 'people-student-table-container' : ''}`}>
        <table className={`table ${activeTab === 'students' ? 'people-student-table' : ''}`}>
          <thead>
            {activeTab === 'students' ? (
              <tr>
                <th>{_ts('name_49ee30')}</th>
                <th>{_ts('email_ce8ae9')}</th>
                <th>{_ts('roll_scholar_id_10cdcc')}</th>
                <th>{_ts('department_1d17cb')}</th>
                <th>{_ts('status_ec53a8')}</th>
                <th style={{ textAlign: 'center', width: '60px' }}>{_ts('actions_06df33')}</th>
              </tr>
            ) : (
              <tr>
                <th>{_ts('name_49ee30')}</th>
                <th>{_ts('email_ce8ae9')}</th>
                <th>{_ts('role_bbbabd')}</th>
                <th>{_ts('department_1d17cb')}</th>
                <th>{_ts('status_ec53a8')}</th>
                <th style={{ textAlign: 'center', width: '60px' }}>{_ts('actions_06df33')}</th>
              </tr>
            )}
          </thead>
          <tbody>
            {filteredUsers.map((u, index) => {
              const dept = departments.find((d) => d.id === u.departmentId);
              const isStudent = u.activeRole === 'student' || u.activeRole === 'learner';
              const isFaculty = u.activeRole === 'trainer' || u.activeRole === 'instructor';
              const isNearBottom = filteredUsers.length > 2 && index >= filteredUsers.length - 2;

              if (activeTab === 'students') {
                return (
                  <tr key={u.id}>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <div style={{
                          width: '34px',
                          height: '34px',
                          borderRadius: '50%',
                          background: 'linear-gradient(135deg, var(--primary), var(--accent-purple))',
                          color: '#fff',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontWeight: 700,
                          fontSize: '0.8rem',
                          flexShrink: 0
                        }}>
                          {u.firstName?.[0]}{u.lastName?.[0]}
                        </div>
                        <span style={{ fontWeight: 600, whiteSpace: 'nowrap' }}>{u.displayName}</span>
                      </div>
                    </td>

                    <td style={{ whiteSpace: 'nowrap' }}>{u.email}</td>

                    <td>
                      <span style={{ fontFamily: 'monospace', fontWeight: 600, color: 'var(--text-main)', fontSize: '0.82rem' }}>
                        {u.rollNo || `STU-2026-${u.id.slice(-4)}`}
                      </span>
                    </td>

                    <td>
                      {dept ? (
                        dept.parentId ? (
                          <div>
                            <div style={{ fontWeight: 600, color: 'var(--text-main)', fontSize: '0.85rem' }}>
                              {dept.name} <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>({dept.code})</span>
                            </div>
                            <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
                              ↳ {departments.find((d) => d.id === dept.parentId)?.name || 'Parent Division'}
                            </div>
                          </div>
                        ) : (
                          <div>
                            <div style={{ fontWeight: 600, color: 'var(--text-main)', fontSize: '0.85rem' }}>{dept.name}</div>
                            <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>({dept.code}{_ts('bull_main_division_e6a707')}</div>
                          </div>
                        )
                      ) : (
                        <span style={{ color: 'var(--text-muted)', fontStyle: 'italic', fontSize: '0.82rem' }}>{_ts('general_unassigned_12958e')}</span>
                      )}
                    </td>

                    <td>
                      <span className={`badge badge-${u.status}`}>
                        {u.status}
                      </span>
                    </td>

                    <td style={{ textAlign: 'center', position: 'relative' }}>
                      <div className="action-menu-container">
                        <button
                          type="button"
                          className={`action-menu-trigger ${activeActionMenuId === u.id ? 'active' : ''}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            setActiveActionMenuId(activeActionMenuId === u.id ? null : u.id);
                          }}
                          title={_ts('actions_06df33')}
                        >
                          <MoreVertical size={16} />
                        </button>

                        {activeActionMenuId === u.id && (
                          <div
                            className={`action-menu-dropdown ${isNearBottom ? 'position-top' : 'position-bottom'}`}
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              className="action-menu-item"
                              onClick={() => {
                                setActiveActionMenuId(null);
                                setSelectedUserDetail(u);
                              }}
                            >
                              <Eye size={14} />
                              <span>{_ts('view_details_5d5cd2')}</span>
                            </button>

                            {!isFacultyViewer && (
                              <>
                                <Link
                                  to={`/people/${u.id}/edit`}
                                  className="action-menu-item"
                                  onClick={() => setActiveActionMenuId(null)}
                                >
                                  <Edit2 size={14} />
                                  <span>{_ts('edit_details_d76541')}</span>
                                </Link>

                                <button
                                  type="button"
                                  className="action-menu-item action-menu-item-warning"
                                  onClick={() => {
                                    setActiveActionMenuId(null);
                                    handleResetPassword(u);
                                  }}
                                >
                                  <Key size={14} />
                                  <span>{_ts('reset_password_6072e8')}</span>
                                </button>

                                <button
                                  type="button"
                                  className={`action-menu-item ${u.status === 'active' ? 'action-menu-item-danger' : 'action-menu-item-success'}`}
                                  onClick={() => {
                                    setActiveActionMenuId(null);
                                    setStatusChangeUser(u);
                                  }}
                                >
                                  {u.status === 'active' ? <UserMinus size={14} /> : <UserCheck size={14} />}
                                  <span>{u.status === 'active' ? _ts('suspend_account_85766d') : _ts('activate_account_4f8c03')}</span>
                                </button>

                                <button
                                  type="button"
                                  className="action-menu-item action-menu-item-danger"
                                  onClick={() => {
                                    setActiveActionMenuId(null);
                                    setDeleteConfirmUser(u);
                                  }}
                                >
                                  <Trash2 size={14} />
                                  <span>Delete Account</span>
                                </button>
                              </>
                            )}
                          </div>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              }

              return (
                <tr key={u.id}>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <div style={{
                        width: '34px',
                        height: '34px',
                        borderRadius: '50%',
                        background: isFaculty
                          ? 'linear-gradient(135deg, #06b6d4, #3b82f6)'
                          : 'linear-gradient(135deg, #f59e0b, #ef4444)',
                        color: '#fff',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontWeight: 700,
                        fontSize: '0.8rem',
                        flexShrink: 0
                      }}>
                        {u.firstName?.[0]}{u.lastName?.[0]}
                      </div>
                      <span style={{ fontWeight: 600, whiteSpace: 'nowrap' }}>{u.displayName}</span>
                    </div>
                  </td>
                  <td style={{ whiteSpace: 'nowrap' }}>{u.email}</td>
                  <td>
                    <span className="badge badge-primary" style={{ textTransform: 'capitalize' }}>
                      {isFaculty ? _ts('trainer_6a637f') : _ts('platform_admin_151d97')}
                    </span>
                  </td>
                  <td>
                    {dept ? (
                      dept.parentId ? (
                        <div>
                          <div style={{ fontWeight: 600, color: 'var(--text-main)', fontSize: '0.85rem' }}>
                            {dept.name} <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>({dept.code})</span>
                          </div>
                          <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
                            ↳ {departments.find((d) => d.id === dept.parentId)?.name || 'Parent Division'}
                          </div>
                        </div>
                      ) : (
                        <div>
                          <div style={{ fontWeight: 600, color: 'var(--text-main)', fontSize: '0.85rem' }}>{dept.name}</div>
                          <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>({dept.code}{_ts('bull_main_division_e6a707')}</div>
                        </div>
                      )
                    ) : (
                      <span style={{ color: 'var(--text-muted)', fontStyle: 'italic', fontSize: '0.82rem' }}>{_ts('general_unassigned_12958e')}</span>
                    )}
                  </td>
                  <td>
                    <span className={`badge badge-${u.status}`}>
                      {u.status}
                    </span>
                  </td>
                  <td style={{ textAlign: 'center', position: 'relative' }}>
                    <div className="action-menu-container">
                      <button
                        type="button"
                        className={`action-menu-trigger ${activeActionMenuId === u.id ? 'active' : ''}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          setActiveActionMenuId(activeActionMenuId === u.id ? null : u.id);
                        }}
                        title={_ts('actions_06df33')}
                      >
                        <MoreVertical size={16} />
                      </button>

                      {activeActionMenuId === u.id && (
                        <div
                          className={`action-menu-dropdown ${isNearBottom ? 'position-top' : 'position-bottom'}`}
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            className="action-menu-item"
                            onClick={() => {
                              setActiveActionMenuId(null);
                              setSelectedUserDetail(u);
                            }}
                          >
                            <Eye size={14} />
                            <span>{isFacultyViewer ? _ts('view_progress_6aa068') : _ts('view_details_5d5cd2')}</span>
                          </button>

                          {!isFacultyViewer && (
                            <>
                              <Link
                                to={`/people/${u.id}/edit`}
                                className="action-menu-item"
                                onClick={() => setActiveActionMenuId(null)}
                              >
                                <Edit2 size={14} />
                                <span>{_ts('edit_profile_1860fb')}</span>
                              </Link>

                              {isFaculty && (
                                <button
                                  type="button"
                                  className="action-menu-item"
                                  style={{ color: 'var(--primary)' }}
                                  onClick={() => {
                                    setActiveActionMenuId(null);
                                    setFacultyAssignUser(u);
                                  }}
                                >
                                  <BookOpen size={14} />
                                  <span>{_ts('assign_course_53d1da')}</span>
                                </button>
                              )}

                              <button
                                type="button"
                                className="action-menu-item action-menu-item-warning"
                                onClick={() => {
                                  setActiveActionMenuId(null);
                                  handleResetPassword(u);
                                }}
                              >
                                <Key size={14} />
                                <span>{_ts('reset_password_6072e8')}</span>
                              </button>

                              <button
                                type="button"
                                className={`action-menu-item ${u.status === 'active' ? 'action-menu-item-danger' : 'action-menu-item-success'}`}
                                onClick={() => {
                                  setActiveActionMenuId(null);
                                  setStatusChangeUser(u);
                                }}
                              >
                                {u.status === 'active' ? <UserMinus size={14} /> : <UserCheck size={14} />}
                                <span>{u.status === 'active' ? _ts('suspend_account_85766d') : _ts('activate_account_4f8c03')}</span>
                              </button>

                              <button
                                type="button"
                                className="action-menu-item action-menu-item-danger"
                                onClick={() => {
                                  setActiveActionMenuId(null);
                                  setDeleteConfirmUser(u);
                                }}
                              >
                                <Trash2 size={14} />
                                <span>Delete Account</span>
                              </button>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Confirmation Modal for Delete Account */}
      {deleteConfirmUser && (
        <div
          className="modal-overlay"
          onClick={closeDeleteModal}
          style={{
            opacity: isDeleteModalVisible ? 1 : 0,
            transition: 'opacity 200ms ease',
          }}
        >
          <div
            className="modal-card"
            style={{
              maxWidth: '480px',
              width: '92%',
              transform: isDeleteModalVisible ? 'scale(1) translateY(0)' : 'scale(0.95) translateY(10px)',
              opacity: isDeleteModalVisible ? 1 : 0,
              transition: 'transform 220ms cubic-bezier(0.16, 1, 0.3, 1), opacity 200ms ease',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <h3 style={{ fontSize: '1.1rem', margin: 0, display: 'flex', alignItems: 'center', gap: '8px', color: '#ffffff' }}>
                <Trash2 size={18} />
                Delete Account
              </h3>
              <button className="btn-icon" onClick={closeDeleteModal} style={{ color: '#ffffff' }}>
                <X size={18} />
              </button>
            </div>
            <div className="modal-body" style={{ padding: '22px 24px 16px' }}>
              <p style={{ margin: '0 0 10px', fontSize: '0.94rem', lineHeight: 1.55, color: 'var(--text-main)', wordBreak: 'break-word' }}>
                Are you sure you want to delete <strong>{deleteConfirmUser.displayName}</strong>{' '}
                <span style={{ color: 'var(--text-secondary)' }}>({deleteConfirmUser.email})</span>?
              </p>
              <p className="text-muted text-xs" style={{ margin: 0, lineHeight: 1.5 }}>
                This removes the account from active directories and allows the email to be re-onboarded fresh if needed later.
              </p>
            </div>
            <div className="modal-footer" style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', padding: '12px 24px 22px' }}>
              <button
                type="button"
                className="btn btn-secondary"
                disabled={isDeletingUser}
                onClick={closeDeleteModal}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-danger"
                disabled={isDeletingUser}
                onClick={async () => {
                  setIsDeletingUser(true);
                  const target = deleteConfirmUser;
                  const res = await deleteUser(target.id);
                  setIsDeletingUser(false);
                  if (res.success) {
                    setActionNotice(`Account "${target.displayName}" deleted.`);
                    setTimeout(() => setActionNotice(null), 4000);
                    setIsDeleteModalVisible(false);
                    setTimeout(() => setDeleteConfirmUser(null), 200);
                  } else {
                    setActionNotice(res.message || 'Failed to delete user.');
                    setTimeout(() => setActionNotice(null), 4000);
                  }
                }}
              >
                {isDeletingUser ? 'Deleting...' : 'Delete Account'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Modal for Activation / Deactivation */}
      {statusChangeUser && (
        <div className="modal-overlay" onClick={() => setStatusChangeUser(null)}>
          <div className="modal-card" style={{ maxWidth: '480px' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 style={{ fontSize: '1.1rem', margin: 0 }}>
                {statusChangeUser.status === 'active' ? _ts('suspend_account_access_479c77') : _ts('reactivate_account_f9af34')}
              </h3>
              <button onClick={() => setStatusChangeUser(null)} style={{ color: 'var(--text-muted)' }}>
                <X size={20} />
              </button>
            </div>

            <div className="modal-body">
              <p className="text-secondary text-sm" style={{ marginBottom: '16px' }}>
                {statusChangeUser.status === 'active'
                  ? <>{_ts('are_you_sure_you_want_to_7a8327')} <strong>{_ts('suspend_497927')}</strong> <strong>{statusChangeUser.displayName}</strong> ({statusChangeUser.email})?</>
                  : statusChangeUser.status === 'pending_approval'
                    ? <>{_ts('approve_6f7351')} <strong>{statusChangeUser.displayName}</strong>{_ts('we_will_email_their_student_logi_163331')}</>
                    : statusChangeUser.status === 'invited'
                      ? <>{_ts('resend_temporary_login_credentia_332017')} <strong>{statusChangeUser.displayName}</strong> ({statusChangeUser.email})?</>
                    : <>{_ts('reactivate_8e88e8')} <strong>{statusChangeUser.displayName}</strong> ({statusChangeUser.email})?</>}
              </p>
              {statusChangeUser.status === 'active' ? (
                <div style={{
                  background: 'var(--danger-bg)',
                  border: '1px solid var(--danger-border)',
                  color: 'var(--danger)',
                  padding: '12px',
                  borderRadius: 'var(--radius-md)',
                  fontSize: '0.8rem'
                }}>
                  {_ts('suspending_this_user_will_tempor_f2a6b3')}
                </div>
              ) : (
                <div style={{
                  background: 'var(--success-bg)',
                  border: '1px solid var(--success-border)',
                  color: 'var(--success)',
                  padding: '12px',
                  borderRadius: 'var(--radius-md)',
                  fontSize: '0.8rem'
                }}>
                  {_ts('reactivating_this_account_will_r_02620d')}
                </div>
              )}
            </div>

            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={() => setStatusChangeUser(null)}>{_ts('cancel_ea4788')}</button>
              <button
                className={`btn ${statusChangeUser.status === 'active' ? 'btn-danger' : 'btn-primary'}`}
                style={statusChangeUser.status === 'active' ? { background: 'var(--danger)', color: '#fff' } : undefined}
                onClick={handleConfirmStatusChange}
              >
                {statusChangeUser.status === 'active' ? _ts('confirm_suspension_c4df93') : statusChangeUser.status === 'pending_approval' ? 'Approve & Email Login' : statusChangeUser.status === 'invited' ? 'Resend Login Credentials' : 'Confirm Reactivation'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Assign Course to Faculty Modal */}
      {facultyAssignUser && (
        <div className="modal-overlay" onClick={() => setFacultyAssignUser(null)}>
          <div className="modal-card" style={{ maxWidth: '520px' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 style={{ fontSize: '1.1rem', margin: 0 }}>{_ts('assign_course_to_faculty_67b9da')}</h3>
              <button onClick={() => setFacultyAssignUser(null)} style={{ color: 'var(--text-muted)' }}>
                <X size={20} />
              </button>
            </div>

            <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <p className="text-secondary text-sm">
                {_ts('assign_a_curriculum_course_to_b459fa')} <strong>{facultyAssignUser.displayName}</strong> {_ts('as_lead_instructor_998ac4')}
              </p>

              <div className="form-group">
                <label className="form-label">{_ts('available_courses_69523b')}</label>
                <select
                  className="form-select"
                  value={selectedCourseToAssign}
                  onChange={(e) => setSelectedCourseToAssign(e.target.value)}
                >
                  {useCourseStore.getState().courses.map((c) => (
                    <option key={c.id} value={c.id}>{c.title} ({c.level})</option>
                  ))}
                </select>
              </div>

              <div style={{
                background: 'var(--bg-input)',
                border: '1px solid var(--border-subtle)',
                borderRadius: 'var(--radius-md)',
                padding: '12px',
                fontSize: '0.75rem',
                color: 'var(--text-muted)'
              }}>
                <strong>{_ts('instructor_scoping_af58a7')}</strong> {_ts('faculty_will_only_be_granted_gra_927cff')}
              </div>
            </div>

            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={() => setFacultyAssignUser(null)}>{_ts('cancel_ea4788')}</button>
              <button className="btn btn-primary" onClick={handleAssignCourse}>{_ts('confirm_course_assignment_4b5664')}</button>
            </div>
          </div>
        </div>
      )}

      {/* User Details Drawer / Modal */}
      {selectedUserDetail && (
        <div className="modal-overlay" onClick={() => setSelectedUserDetail(null)}>
          <div className="modal-card" style={{ maxWidth: '580px' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div style={{
                  width: '42px',
                  height: '42px',
                  borderRadius: '50%',
                  background: (selectedUserDetail.activeRole === 'trainer' || selectedUserDetail.activeRole === 'instructor')
                    ? 'linear-gradient(135deg, #06b6d4, #3b82f6)'
                    : 'linear-gradient(135deg, var(--primary), var(--accent-purple))',
                  color: '#fff',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontWeight: 700,
                  fontSize: '1rem'
                }}>
                  {selectedUserDetail.firstName?.[0]}
                </div>
                <div>
                  <h3 style={{ fontSize: '1.15rem', margin: 0, color: '#ffffff' }}>{selectedUserDetail.displayName}</h3>
                  <p style={{ margin: '2px 0 0 0', fontSize: '0.78rem', color: 'rgba(255, 255, 255, 0.92)' }}>{selectedUserDetail.email}</p>
                </div>
              </div>
              <button onClick={() => setSelectedUserDetail(null)} style={{ color: 'rgba(255, 255, 255, 0.9)' }}>
                <X size={20} />
              </button>
            </div>

            <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              {/* Meta tags */}
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <span className="badge badge-primary">{selectedUserDetail.activeRole.replace('_', ' ')}</span>
                <span className={`badge badge-${selectedUserDetail.status}`}>{selectedUserDetail.status}</span>
                <span className="badge badge-secondary">
                  {(() => {
                    const d = departments.find((dept) => dept.id === selectedUserDetail.departmentId);
                    if (!d) return 'General / Unassigned';
                    if (d.parentId) {
                      const parent = departments.find((p) => p.id === d.parentId);
                      return `${parent ? parent.name + ' → ' : ''}${d.name} (${d.code})`;
                    }
                    return `${d.name} (${d.code})`;
                  })()}
                </span>
              </div>

              {/* Student Academic Progress View */}
              {(selectedUserDetail.activeRole === 'student' || selectedUserDetail.activeRole === 'learner') && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                  <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '12px' }}>
                    <div style={{ fontWeight: 700, fontSize: '0.85rem', marginBottom: '8px', color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                      {_ts('academic_summary_2b7a24')}
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))', gap: '10px' }}>
                      <div style={{ background: 'var(--bg-input)', padding: '10px', borderRadius: 'var(--radius-md)', textAlign: 'center' }}>
                        <div style={{ fontSize: '1.2rem', fontWeight: 800, color: 'var(--success)' }}>{(selectedUserDetail as any).attendanceRate ?? '0.0%'}</div>
                        <div className="text-muted text-xs">{_ts('attendance_rate_de7d5a')}</div>
                      </div>
                      <div style={{ background: 'var(--bg-input)', padding: '10px', borderRadius: 'var(--radius-md)', textAlign: 'center' }}>
                        <div style={{ fontSize: '1.2rem', fontWeight: 800, color: 'var(--primary)' }}>{(selectedUserDetail as any).enrolledCoursesCount ?? 0}</div>
                        <div className="text-muted text-xs">{_ts('enrolled_courses_f1f0a2')}</div>
                      </div>
                      <div style={{ background: 'var(--bg-input)', padding: '10px', borderRadius: 'var(--radius-md)', textAlign: 'center' }}>
                        <div style={{ fontSize: '1.2rem', fontWeight: 800, color: 'var(--accent-cyan)' }}>{(selectedUserDetail as any).avgExamScore ? `${(selectedUserDetail as any).avgExamScore} / 100` : '—'}</div>
                        <div className="text-muted text-xs">{_ts('avg_exam_score_62b133')}</div>
                      </div>
                    </div>
                  </div>

                  {/* Account & Enrollment Details */}
                  <div
                    style={{
                      background: 'var(--bg-card)',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: 'var(--radius-md)',
                      padding: '14px',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                      <span style={{ fontWeight: 700, fontSize: '0.85rem', color: 'var(--text-main)' }}>
                        {_ts('academic_enrollment_account_stat_b8fc4c')}
                      </span>
                      <span className={`badge badge-${selectedUserDetail.status}`}>
                        {selectedUserDetail.status}
                      </span>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', fontSize: '0.8rem' }}>
                      <div style={{ background: 'var(--bg-input)', padding: '8px 10px', borderRadius: '6px' }}>
                        <span className="text-muted" style={{ display: 'block', fontSize: '0.72rem' }}>{_ts('roll_number_aeba82')}</span>
                        <strong style={{ color: 'var(--text-main)', fontFamily: 'monospace' }}>
                          {selectedUserDetail.rollNo || '—'}
                        </strong>
                      </div>
                      <div style={{ background: 'var(--bg-input)', padding: '8px 10px', borderRadius: '6px' }}>
                        <span className="text-muted" style={{ display: 'block', fontSize: '0.72rem' }}>{_ts('academic_batch_a5d4c6')}</span>
                        {(() => {
                          const assignedBatches = cohorts.filter(
                            (c) =>
                              (Array.isArray(c.studentIds) && c.studentIds.includes(selectedUserDetail.id)) ||
                              (Array.isArray((c as any).members) &&
                                (c as any).members.some((m: any) => (m?.userId || m?.user?.id || m) === selectedUserDetail.id))
                          );
                          return assignedBatches.length > 0 ? (
                            <strong style={{ color: 'var(--primary)' }}>
                              {assignedBatches.map((b) => b.name).join(', ')}
                            </strong>
                          ) : (
                            <strong style={{ color: 'var(--text-muted)' }}>Unassigned</strong>
                          );
                        })()}
                      </div>
                      <div style={{ background: 'var(--bg-input)', padding: '8px 10px', borderRadius: '6px' }}>
                        <span className="text-muted" style={{ display: 'block', fontSize: '0.72rem' }}>{_ts('authentication_c75f78')}</span>
                        <strong style={{ color: selectedUserDetail.status === 'active' ? 'var(--success)' : 'var(--warning)' }}>
                          {selectedUserDetail.status === 'active' ? _ts('login_enabled_d68838') : _ts('access_suspended_dedde7')}
                        </strong>
                      </div>
                      <div style={{ background: 'var(--bg-input)', padding: '8px 10px', borderRadius: '6px' }}>
                        <span className="text-muted" style={{ display: 'block', fontSize: '0.72rem' }}>{_ts('last_login_32829c')}</span>
                        <strong style={{ color: 'var(--text-main)' }}>
                          {selectedUserDetail.lastLogin ? new Date(selectedUserDetail.lastLogin).toLocaleDateString() : _ts('never_6e7b34')}
                        </strong>
                      </div>
                    </div>
                  </div>

                  {/* Course Progress breakdown */}
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '0.85rem', marginBottom: '8px', color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                      {_ts('course_syllabus_progress_1fd437')}
                    </div>
                    {(() => {
                      const rawEnrollments: any[] = Array.isArray((selectedUserDetail as any).enrollments)
                        ? (selectedUserDetail as any).enrollments
                        : [];
                      const enrolledCourses = rawEnrollments.length > 0
                        ? rawEnrollments.map((enr: any) => {
                            const matchedCourse = courses.find((c) => c.id === enr.courseId);
                            return {
                              id: enr.courseId || enr.id,
                              title: matchedCourse?.title || enr.courseTitle || 'Course',
                              progress: Math.round(Number(enr.progressPercentage ?? enr.progress ?? 0)),
                            };
                          })
                        : courses
                            .filter((c: any) => Array.isArray(c.enrolledStudentIds) && c.enrolledStudentIds.includes(selectedUserDetail.id))
                            .map((c: any) => ({
                              id: c.id,
                              title: c.title,
                              progress: 0,
                            }));

                      if (enrolledCourses.length === 0) {
                        return (
                          <div style={{ background: 'var(--bg-input)', padding: '12px', borderRadius: 'var(--radius-md)', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                            No enrolled courses or syllabus progress yet.
                          </div>
                        );
                      }

                      return (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                          {enrolledCourses.map((ec) => (
                            <div key={ec.id} style={{ background: 'var(--bg-input)', padding: '10px 12px', borderRadius: 'var(--radius-md)' }}>
                              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', marginBottom: '4px' }}>
                                <span style={{ fontWeight: 600 }}>{ec.title}</span>
                                <strong style={{ color: ec.progress >= 100 ? 'var(--success)' : undefined }}>
                                  {ec.progress}% Completed
                                </strong>
                              </div>
                              <div className="progress-bar-bg" style={{ height: '6px' }}>
                                <div
                                  className="progress-bar-fill"
                                  style={{
                                    width: `${Math.min(100, Math.max(0, ec.progress))}%`,
                                    background: ec.progress >= 100 ? 'var(--success)' : undefined,
                                  }}
                                />
                              </div>
                            </div>
                          ))}
                        </div>
                      );
                    })()}
                  </div>
                </div>
              )}

              {/* Faculty Workload View */}
              {(selectedUserDetail.activeRole === 'trainer' || selectedUserDetail.activeRole === 'instructor') && (() => {
                const facultyCourses = courses.filter(
                  (c: any) =>
                    c.instructorId === selectedUserDetail.id ||
                    (Array.isArray(c.coInstructorIds) && c.coInstructorIds.includes(selectedUserDetail.id))
                );
                const totalEnrolledForFaculty = facultyCourses.reduce(
                  (sum: number, c: any) => sum + Number(c.enrolledCount || 0),
                  0
                );
                const facultyCohortsCount = cohorts.filter(
                  (ch: any) =>
                    (Array.isArray(ch.instructors) && ch.instructors.includes(selectedUserDetail.id)) ||
                    ch.instructorId === selectedUserDetail.id
                ).length;

                return (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                  <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '12px' }}>
                    <div style={{ fontWeight: 700, fontSize: '0.85rem', marginBottom: '8px', color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                      {_ts('faculty_teaching_workload_90c833')}
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))', gap: '10px' }}>
                      <div style={{ background: 'var(--bg-input)', padding: '10px', borderRadius: 'var(--radius-md)', textAlign: 'center' }}>
                        <div style={{ fontSize: '1.2rem', fontWeight: 800, color: 'var(--primary)' }}>
                          {facultyCourses.length} {facultyCourses.length === 1 ? 'Course' : 'Courses'}
                        </div>
                        <div className="text-muted text-xs">{_ts('assigned_teaching_b522c9')}</div>
                      </div>
                      <div style={{ background: 'var(--bg-input)', padding: '10px', borderRadius: 'var(--radius-md)', textAlign: 'center' }}>
                        <div style={{ fontSize: '1.2rem', fontWeight: 800, color: 'var(--accent-cyan)' }}>{totalEnrolledForFaculty}</div>
                        <div className="text-muted text-xs">{_ts('total_students_44da05')}</div>
                      </div>
                      <div style={{ background: 'var(--bg-input)', padding: '10px', borderRadius: 'var(--radius-md)', textAlign: 'center' }}>
                        <div style={{ fontSize: '1.2rem', fontWeight: 800, color: 'var(--warning)' }}>{facultyCohortsCount}</div>
                        <div className="text-muted text-xs">Assigned Batches</div>
                      </div>
                    </div>
                  </div>

                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                      <span style={{ fontWeight: 700, fontSize: '0.85rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                        {_ts('permitted_course_assignments_cfb26e')}
                      </span>
                      <button
                        className="btn btn-secondary btn-sm"
                        onClick={() => {
                          setFacultyAssignUser(selectedUserDetail);
                        }}
                      >
                        {_ts('assign_course_965575')}
                      </button>
                    </div>

                    {facultyCourses.length === 0 ? (
                      <div style={{ background: 'var(--bg-input)', padding: '12px', borderRadius: 'var(--radius-md)', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                        No courses assigned yet.
                      </div>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                        {facultyCourses.map((fc: any) => (
                          <div key={fc.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 12px', background: 'var(--bg-input)', borderRadius: 'var(--radius-md)' }}>
                            <div>
                              <div style={{ fontWeight: 600, fontSize: '0.825rem' }}>{fc.title}</div>
                              <span className="text-muted text-xs">{fc.code || fc.status || 'Active'}</span>
                            </div>
                            <span className="badge badge-active">
                              {fc.instructorId === selectedUserDetail.id ? _ts('lead_faculty_68d9a6') : _ts('co_instructor_be1740')}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
                );
              })()}
            </div>

            <div className="modal-footer" style={{ justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', gap: '8px' }}>
                <Link
                  to={`/people/${selectedUserDetail.id}/edit`}
                  className="btn btn-secondary btn-sm"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                >
                  <Edit2 size={14} /> {_ts('edit_profile_1860fb')}
                </Link>

                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', color: 'var(--warning, #f59e0b)' }}
                  onClick={() => handleResetPassword(selectedUserDetail)}
                  disabled={isResetting}
                >
                  <Key size={14} /> {_ts('reset_password_6072e8')}
                </button>
              </div>

              <button
                className="btn btn-secondary btn-sm"
                onClick={() => setSelectedUserDetail(null)}
              >
                {_ts('close_d3d2e6')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bulk Excel / CSV Import Modal */}
      {isCsvModalOpen && (
        <div className="modal-overlay" onClick={() => !isBulkImporting && setIsCsvModalOpen(false)}>
          <div className="modal-card" style={{ maxWidth: '720px' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 style={{ fontSize: '1.1rem', margin: 0 }}>{_ts('bulk_people_amp_user_excel_csv_i_c58941')}</h3>
              <button
                type="button"
                onClick={() => !isBulkImporting && setIsCsvModalOpen(false)}
                style={{ color: 'var(--text-muted)', background: 'none', border: 'none', cursor: 'pointer' }}
              >
                <X size={20} />
              </button>
            </div>

            <div className="modal-body">
              {bulkUploadError && (
                <div
                  style={{
                    background: 'rgba(239, 68, 68, 0.1)',
                    border: '1px solid rgba(239, 68, 68, 0.35)',
                    color: '#ef4444',
                    padding: '10px 12px',
                    borderRadius: 'var(--radius-sm)',
                    fontSize: '0.82rem',
                    marginBottom: '12px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                  }}
                >
                  <AlertCircle size={15} />
                  <span>{bulkUploadError}</span>
                </div>
              )}

              {csvStep === 'upload' && (
                <div>
                  <p className="text-secondary text-sm" style={{ marginBottom: '16px' }}>
                    {_ts('upload_an_excel_xlsx_xls_or_csv__7fcf8c')}
                  </p>

                  <input
                    ref={csvFileInputRef}
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    style={{ display: 'none' }}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleBulkFileSelected(f);
                      e.target.value = '';
                    }}
                  />

                  <div
                    style={{
                      border: '2px dashed var(--border-light)',
                      borderRadius: 'var(--radius-lg)',
                      padding: '36px 20px',
                      textAlign: 'center',
                      background: 'var(--bg-input)',
                      cursor: 'pointer',
                      marginBottom: '16px',
                    }}
                    onClick={() => csvFileInputRef.current?.click()}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      const f = e.dataTransfer.files?.[0];
                      if (f) handleBulkFileSelected(f);
                    }}
                  >
                    <Upload size={36} color="var(--primary)" style={{ margin: '0 auto 12px' }} />
                    <div style={{ fontWeight: 600, fontSize: '0.95rem', marginBottom: '4px' }}>
                      {_ts('click_to_choose_or_drag_amp_drop_9f7106')}
                    </div>
                    <div className="text-muted text-xs">{_ts('supports_xlsx_xls_or_csv_up_to_2_6f85f1')}</div>
                  </div>

                  <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() =>
                        peopleApi.downloadBulkImportTemplate('xlsx').catch((err: any) => {
                          setBulkUploadError(err?.message || 'Template download failed');
                        })
                      }
                    >
                      <Download size={14} /> {_ts('download_excel_template_xlsx_54b050')}
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() =>
                        peopleApi.downloadBulkImportTemplate('csv').catch((err: any) => {
                          setBulkUploadError(err?.message || 'Template download failed');
                        })
                      }
                    >
                      <Download size={14} /> {_ts('download_csv_template_csv_1bbac6')}
                    </button>
                  </div>
                </div>
              )}

              {csvStep === 'preview' && (
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
                    <span style={{ fontWeight: 600, fontSize: '0.9rem' }}>{_ts('file_ae21d8')} {csvFileName}</span>
                    <span className="badge badge-primary">{bulkPreviewRows.length} {_ts('records_parsed_b5df59')}</span>
                  </div>

                  <div className="table-container" style={{ maxHeight: '240px', overflowY: 'auto', marginBottom: '14px' }}>
                    <table className="table">
                      <thead>
                        <tr>
                          <th>{_ts('row_a70367')}</th>
                          <th>{_ts('name_49ee30')}</th>
                          <th>{_ts('email_ce8ae9')}</th>
                          <th>{_ts('role_bbbabd')}</th>
                          <th>{_ts('pre_check_1ce6ee')}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {bulkPreviewRows.slice(0, 100).map((r) => (
                          <tr key={r.rowNumber} style={r.issue ? { background: 'var(--danger-bg)' } : undefined}>
                            <td>{r.rowNumber}</td>
                            <td>{r.name}</td>
                            <td>{r.email}</td>
                            <td>{r.role}</td>
                            <td>
                              {r.issue ? (
                                <span className="badge badge-failed">{r.issue}</span>
                              ) : (
                                <span className="badge badge-active">{_ts('ready_e7d31f')}</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div
                    style={{
                      background: 'var(--bg-input)',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: 'var(--radius-md)',
                      padding: '12px',
                      fontSize: '0.75rem',
                      color: 'var(--text-muted)',
                    }}
                  >
                    <strong>{_ts('row_level_handling_076a45')}</strong> {_ts('valid_rows_will_be_saved_to_post_dbe23f')}
                  </div>
                </div>
              )}

              {csvStep === 'complete' && bulkImportResult && (
                <div style={{ textAlign: 'center', padding: '18px 0' }}>
                  <CheckCircle2 size={48} color="var(--success)" style={{ margin: '0 auto 12px' }} />
                  <h3 style={{ fontSize: '1.25rem', marginBottom: '8px' }}>{_ts('import_completed_f11ea4')}</h3>
                  <p className="text-secondary text-sm" style={{ marginBottom: '14px' }}>
                    {_ts('processed_e6f641')} <strong>{bulkImportResult.totalProcessed}</strong> {_ts('rows_41c1f5')} <strong>{bulkImportResult.importedCount}</strong> {_ts('imported_into_postgresql_945c76')}{' '}
                    <strong>{bulkImportResult.failedCount}</strong> failed/skipped.
                  </p>

                  {bulkImportResult.invalidRows.length > 0 && (
                    <div style={{ marginBottom: '12px' }}>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={handleDownloadBulkErrorReport}
                      >
                        <Download size={14} /> {_ts('download_error_log_csv_5ce15a')}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="modal-footer">
              {csvStep === 'upload' && (
                <button type="button" className="btn btn-secondary" onClick={() => setIsCsvModalOpen(false)}>
                  {_ts('cancel_ea4788')}
                </button>
              )}
              {csvStep === 'preview' && (
                <>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    disabled={isBulkImporting}
                    onClick={() => {
                      setCsvStep('upload');
                      setBulkUploadError(null);
                    }}
                  >
                    {_ts('back_0557fa')}
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={isBulkImporting}
                    onClick={handleConfirmBulkImport}
                  >
                    {isBulkImporting
                      ? _ts('importing_to_database_d02b74')
                      : `Confirm & Import ${bulkPreviewRows.filter((r) => !r.issue).length} Valid Rows`}
                  </button>
                </>
              )}
              {csvStep === 'complete' && (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => {
                    setIsCsvModalOpen(false);
                    setCsvStep('upload');
                    setSelectedBulkFile(null);
                    setBulkPreviewRows([]);
                    setBulkImportResult(null);
                  }}
                >
                  {_ts('done_f92965')}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Reset Password Confirmation Modal */}
      {resetConfirmation && (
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
                  background: 'rgba(245, 158, 11, 0.15)',
                  color: 'var(--warning, #f59e0b)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0
                }}>
                  <Shield size={22} />
                </div>
                <div>
                  <h3 style={{ fontSize: '1.25rem', margin: 0, fontWeight: 700, color: 'var(--text-main)' }}>{_ts('temporary_password_reset_d584c4')}</h3>
                  <span className="text-muted text-xs">{_ts('new_credentials_generated_for_d178ab')} {resetConfirmation.user.displayName}</span>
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
                  <span style={{ fontWeight: 600, color: 'var(--text-main)' }}>{resetConfirmation.user.displayName}</span>

                  <span className="text-muted">{_ts('login_email_4178b0')}</span>
                  <span style={{ fontWeight: 600, color: 'var(--primary)', wordBreak: 'break-all' }}>{resetConfirmation.user.email}</span>

                  <span className="text-muted">{_ts('assigned_role_9769a3')}</span>
                  <span><span className="badge badge-primary" style={{ textTransform: 'capitalize' }}>{resetConfirmation.user.activeRole}</span></span>
                </div>
              </div>

              <div style={{
                background: 'rgba(99, 102, 241, 0.08)',
                border: '1px solid rgba(99, 102, 241, 0.3)',
                borderRadius: 'var(--radius-md)',
                padding: '16px',
                marginBottom: '16px'
              }}>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '8px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  {_ts('new_temporary_password_50d667')}
                </label>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <input
                    type="text"
                    readOnly
                    value={resetConfirmation.temporaryPassword}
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
                    onClick={() => {
                      navigator.clipboard.writeText(resetConfirmation.temporaryPassword);
                      setCopiedReset(true);
                      setTimeout(() => setCopiedReset(false), 2500);
                    }}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', whiteSpace: 'nowrap', padding: '10px 16px' }}
                  >
                    {copiedReset ? (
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
                  <strong>{_ts('mandatory_password_change_enforc_b606c9')}</strong> {_ts('the_member_will_be_required_to_c_6f0db3')}
                </div>
              </div>
            </div>

            <div className="modal-footer" style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '16px', display: 'flex', justifyContent: 'flex-end' }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setResetConfirmation(null)}
                style={{ minWidth: '140px' }}
              >
                {_ts('close_done_37b261')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
