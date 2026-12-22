import React, { useState, useEffect } from 'react';
import { useHRMS } from '../context/OrganisationContext';
import { usePeopleStore } from '../../../lib/peopleStore';
import { Department } from '../types';
import {
  Building,
  PlusCircle,
  Search,
  Users,
  Layers,
  Edit,
  X,
  ChevronDown,
  ChevronRight,
  GitFork,
  ArrowLeft,
  AlertCircle,
  FolderTree,
  Plus,
  CheckCircle2,
  Trash2,
  Loader2,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';

export const DepartmentsDesignationsView: React.FC = () => {
  const { t: _ts } = useTranslation('screens');
  const {
    currentCompany,
    departments: contextDepts,
    setDepartments: updateContextDepts,
    createDepartment: apiCreateDept,
    updateDepartment: apiUpdateDept,
    deleteDepartment: apiDeleteDept,
    employees,
    refreshData,
    showToast,
  } = useHRMS();

  const { users: peopleUsers, fetchPeople } = usePeopleStore();

  useEffect(() => {
    refreshData();
    fetchPeople();
  }, [refreshData, fetchPeople]);

  // Local state for departments synced with context
  const [departments, setDepartments] = useState<Department[]>(contextDepts);

  useEffect(() => {
    setDepartments(contextDepts);
  }, [contextDepts]);

  // Search
  const [searchTerm, setSearchTerm] = useState('');

  // Department Modal state
  const [isDeptModalOpen, setIsDeptModalOpen] = useState(false);
  const [editingDept, setEditingDept] = useState<Department | null>(null);

  // Department Form state
  const [deptMode, setDeptMode] = useState<'main' | 'sub'>('main');
  const [deptParentId, setDeptParentId] = useState('');
  const [deptName, setDeptName] = useState('');
  const [deptCode, setDeptCode] = useState('');
  const [deptHeadId, setDeptHeadId] = useState('');
  const [deptDescription, setDeptDescription] = useState('');
  const [parentSearchTerm, setParentSearchTerm] = useState('');
  const [deptValidationErrors, setDeptValidationErrors] = useState<{
    name?: string;
    code?: string;
    parentId?: string;
  }>({});
  const [isSaving, setIsSaving] = useState(false);
  const [modalServerError, setModalServerError] = useState<string | null>(null);

  // Deletion Modal state
  const [deletingDept, setDeletingDept] = useState<Department | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // Expand / Collapse state for main departments in the hierarchy view
  const [expandedDeptIds, setExpandedDeptIds] = useState<Set<string>>(() => {
    // Automatically expand all parent departments that have sub-departments
    const parentIdsWithChildren = contextDepts
      .filter((d) => !d.parentId && contextDepts.some((c) => c.parentId === d.id))
      .map((d) => d.id);
    return new Set(parentIdsWithChildren);
  });

  // Helpers
  const companyEmployees = employees.filter(
    (e) => e.companyId === currentCompany.id || e.companyId === 'comp-1'
  );

  // Combined deduplicated member list across employees and people directory
  const allMembers = React.useMemo(() => {
    const map = new Map<string, { id: string; departmentId?: string }>();
    companyEmployees.forEach((e) => {
      if (e.id) map.set(e.id, { id: e.id, departmentId: e.departmentId });
    });
    peopleUsers.forEach((u) => {
      if (u.id) map.set(u.id, { id: u.id, departmentId: u.departmentId });
    });
    return Array.from(map.values());
  }, [companyEmployees, peopleUsers]);

  const mainDepartments = departments.filter((d) => !d.parentId);
  const subDepartments = departments.filter((d) => !!d.parentId);

  const getSubDepartments = (parentId: string) => {
    return departments.filter((d) => d.parentId === parentId);
  };

  const getDeptHeadCount = (deptOrId: Department | string) => {
    const targetDept = typeof deptOrId === 'string'
      ? departments.find((d) => d.id === deptOrId || d.name.toLowerCase() === deptOrId.toLowerCase())
      : deptOrId;

    const deptId = typeof deptOrId === 'string' ? (targetDept?.id || deptOrId) : deptOrId.id;
    const deptName = targetDept?.name?.toLowerCase();
    const deptCode = targetDept?.code?.toLowerCase();

    const countedFromMembers = allMembers.filter((m) => {
      if (!m.departmentId) return false;
      if (m.departmentId === deptId) return true;
      if (deptName && m.departmentId.toLowerCase() === deptName) return true;
      if (deptCode && m.departmentId.toLowerCase() === deptCode) return true;
      return false;
    }).length;

    const serverCount = targetDept?._count?.users ?? targetDept?.memberCount ?? 0;
    return Math.max(countedFromMembers, serverCount);
  };

  const getMainDeptTotalHeadcount = (mainDept: Department) => {
    const subs = getSubDepartments(mainDept.id);
    const direct = getDeptHeadCount(mainDept);
    const subTotal = subs.reduce((sum, s) => sum + getDeptHeadCount(s), 0);
    return { direct, subTotal, total: direct + subTotal, subCount: subs.length };
  };

  const toggleExpand = (deptId: string) => {
    setExpandedDeptIds((prev) => {
      const next = new Set(prev);
      if (next.has(deptId)) {
        next.delete(deptId);
      } else {
        next.add(deptId);
      }
      return next;
    });
  };

  const expandAll = () => {
    const allParentIds = mainDepartments.map((d) => d.id);
    setExpandedDeptIds(new Set(allParentIds));
  };

  const collapseAll = () => {
    setExpandedDeptIds(new Set());
  };

  // Open Create Department Modal
  const openAddDeptModal = (preselectedParentId?: string, forceMode?: 'main' | 'sub') => {
    setEditingDept(null);
    setDeptValidationErrors({});
    setModalServerError(null);
    setParentSearchTerm('');

    const randomSuffix = Math.floor(10 + Math.random() * 90);

    if (preselectedParentId) {
      setDeptMode('sub');
      setDeptParentId(preselectedParentId);
      setDeptName('');
      setDeptCode(`SUB-${randomSuffix}`);
      setDeptHeadId('');
      setDeptDescription('');
    } else if (forceMode === 'sub') {
      setDeptMode('sub');
      setDeptParentId(mainDepartments[0]?.id || '');
      setDeptName('');
      setDeptCode(`SUB-${randomSuffix}`);
      setDeptHeadId('');
      setDeptDescription('');
    } else {
      setDeptMode('main');
      setDeptParentId('');
      setDeptName('');
      setDeptCode(`DPT-${randomSuffix}`);
      setDeptHeadId('');
      setDeptDescription('');
    }

    setIsDeptModalOpen(true);
  };

  // Open Edit Department Modal
  const openEditDeptModal = (d: Department) => {
    setEditingDept(d);
    setDeptValidationErrors({});
    setModalServerError(null);
    setParentSearchTerm('');

    if (d.parentId) {
      setDeptMode('sub');
      setDeptParentId(d.parentId);
    } else {
      setDeptMode('main');
      setDeptParentId('');
    }

    setDeptName(d.name);
    setDeptCode(d.code);
    setDeptHeadId(d.headId || '');
    setDeptDescription(d.description || '');
    setIsDeptModalOpen(true);
  };

  // Department Form Save & Validation with Database Persistence
  const handleSaveDept = async (e: React.FormEvent) => {
    e.preventDefault();
    const errors: { name?: string; code?: string; parentId?: string } = {};
    setModalServerError(null);

    const trimmedName = deptName.trim();
    const trimmedCode = deptCode.trim().toUpperCase();

    // 1. Validate required name
    if (!trimmedName || trimmedName.length < 2) {
      errors.name = 'Department Name must be at least 2 characters.';
    }

    // 2. Validate required code & client uniqueness check
    if (!trimmedCode || trimmedCode.length < 2) {
      errors.code = 'Department Code must be at least 2 characters.';
    } else {
      const isDuplicate = departments.some(
        (d) => d.code.toUpperCase() === trimmedCode && d.id !== editingDept?.id
      );
      if (isDuplicate) {
        errors.code = `Department code "${trimmedCode}" is already in use. Codes must be unique.`;
      }
    }

    // 3. Sub-department validation
    if (deptMode === 'sub') {
      if (!deptParentId) {
        errors.parentId = 'Parent Department is required for a sub-department.';
      } else if (editingDept && deptParentId === editingDept.id) {
        errors.parentId = 'A department cannot be its own parent.';
      } else if (editingDept) {
        // Prevent circular department relationship: parent cannot be this department or any of its descendants
        let curr = departments.find((d) => d.id === deptParentId);
        while (curr) {
          if (curr.id === editingDept.id || curr.parentId === editingDept.id) {
            errors.parentId = 'Invalid circular department relationship detected.';
            break;
          }
          if (!curr.parentId) break;
          curr = departments.find((d) => d.id === curr?.parentId);
        }
      }
    }

    if (Object.keys(errors).length > 0) {
      setDeptValidationErrors(errors);
      showToast('Please fix the errors before saving.', 'warning');
      return;
    }

    setIsSaving(true);
    try {
      if (editingDept) {
        await apiUpdateDept(editingDept.id, {
          name: trimmedName,
          code: trimmedCode,
          parentId: deptMode === 'sub' ? deptParentId : null,
          headUserId: deptHeadId || null,
          description: deptDescription.trim() || null,
        });

        if (deptMode === 'sub' && deptParentId) {
          setExpandedDeptIds((prev) => new Set([...prev, deptParentId]));
        }

        showToast(
          `${deptMode === 'sub' ? 'Sub-Department' : 'Main Department'} "${trimmedName}" updated successfully.`,
          'success'
        );
      } else {
        const created = await apiCreateDept({
          name: trimmedName,
          code: trimmedCode,
          parentId: deptMode === 'sub' ? deptParentId : undefined,
          headUserId: deptHeadId || undefined,
          description: deptDescription.trim() || undefined,
        });

        // If sub-department, auto-expand parent row so the user immediately sees it
        if (created.parentId) {
          setExpandedDeptIds((prev) => new Set([...prev, created.parentId!]));
        }

        showToast(
          `${deptMode === 'sub' ? 'Sub-Department' : 'Main Department'} "${created.name}" created successfully!`,
          'success'
        );
      }

      setIsDeptModalOpen(false);
    } catch (err: any) {
      console.error('Department save failed:', err);
      const errMsg =
        err?.response?.data?.message || err?.message || 'Failed to save department. Please try again.';
      setModalServerError(errMsg);
    } finally {
      setIsSaving(false);
    }
  };

  // Delete Department Handler
  const handleDeleteConfirm = async () => {
    if (!deletingDept) return;
    setIsDeleting(true);
    setDeleteError(null);
    try {
      await apiDeleteDept(deletingDept.id);
      showToast(`Department "${deletingDept.name}" deleted successfully.`, 'success');
      setDeletingDept(null);
    } catch (err: any) {
      console.error('Failed to delete department:', err);
      const msg = err?.response?.data?.message || err?.message || 'Failed to delete department.';
      setDeleteError(msg);
    } finally {
      setIsDeleting(false);
    }
  };

  // Valid Parent Candidates for Sub-Departments:
  // Must be main departments (!d.parentId) and not the department being edited or its descendants
  const validParentCandidates = mainDepartments.filter(
    (d) => !editingDept || (d.id !== editingDept.id && d.parentId !== editingDept.id)
  );

  const filteredParentCandidates = validParentCandidates.filter(
    (d) =>
      !parentSearchTerm ||
      d.name.toLowerCase().includes(parentSearchTerm.toLowerCase()) ||
      d.code.toLowerCase().includes(parentSearchTerm.toLowerCase())
  );

  // Selected parent department object
  const selectedParentDept = mainDepartments.find((d) => d.id === deptParentId);

  // Hierarchy search filtering logic
  const normalizedSearch = searchTerm.trim().toLowerCase();

  // Determine which main departments match or have matching children
  const matchingMainDepts = mainDepartments.filter((mainDept) => {
    if (!normalizedSearch) return true;

    const mainMatches =
      mainDept.name.toLowerCase().includes(normalizedSearch) ||
      mainDept.code.toLowerCase().includes(normalizedSearch);

    const subs = getSubDepartments(mainDept.id);
    const subMatches = subs.some(
      (s) =>
        s.name.toLowerCase().includes(normalizedSearch) ||
        s.code.toLowerCase().includes(normalizedSearch)
    );

    return mainMatches || subMatches;
  });

  // When searching, auto-expand parents that have matching sub-departments
  useEffect(() => {
    if (normalizedSearch) {
      const matchingParentIds = new Set<string>();
      mainDepartments.forEach((m) => {
        const subs = getSubDepartments(m.id);
        const hasMatchingChild = subs.some(
          (s) =>
            s.name.toLowerCase().includes(normalizedSearch) ||
            s.code.toLowerCase().includes(normalizedSearch)
        );
        if (hasMatchingChild) {
          matchingParentIds.add(m.id);
        }
      });
      if (matchingParentIds.size > 0) {
        setExpandedDeptIds((prev) => new Set([...prev, ...matchingParentIds]));
      }
    }
  }, [normalizedSearch]);

  const totalMainCount = mainDepartments.length;
  const totalSubCount = subDepartments.length;
  const allParentsExpanded =
    mainDepartments.length > 0 &&
    mainDepartments.every((m) => getSubDepartments(m.id).length === 0 || expandedDeptIds.has(m.id));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      {/* KPI Counters */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
          gap: '1rem',
        }}
      >
        <div
          style={{
            background: 'var(--bg-card)',
            borderRadius: '14px',
            border: '1px solid var(--border-subtle)',
            padding: '1.25rem',
            boxShadow: 'var(--shadow-sm)',
          }}
        >
          <span
            style={{
              fontSize: '0.75rem',
              fontWeight: 700,
              color: 'var(--text-muted)',
              display: 'block',
              marginBottom: '0.25rem',
              letterSpacing: '0.04em',
            }}
          >
            {_ts('department_hierarchy_bc02f2')}
          </span>
          <div style={{ fontSize: '1.5rem', fontWeight: 800, color: 'var(--text-main)' }}>
            {departments.length}{' '}
            <span style={{ fontSize: '0.9rem', fontWeight: 600, color: 'var(--text-muted)' }}>{_ts('units_e5771a')}</span>
          </div>
          <div
            style={{
              fontSize: '0.75rem',
              color: 'var(--brand-blue)',
              fontWeight: 600,
              display: 'flex',
              gap: '0.5rem',
              marginTop: '0.2rem',
            }}
          >
            <span>{totalMainCount} {_ts('main_a02c83')}</span>
            <span>•</span>
            <span>{totalSubCount} {_ts('sub_departments_0ccf1a')}</span>
          </div>
        </div>

        <div
          style={{
            background: 'var(--bg-card)',
            borderRadius: '14px',
            border: '1px solid var(--border-subtle)',
            padding: '1.25rem',
            boxShadow: 'var(--shadow-sm)',
          }}
        >
          <span
            style={{
              fontSize: '0.75rem',
              fontWeight: 700,
              color: 'var(--text-muted)',
              display: 'block',
              marginBottom: '0.25rem',
              letterSpacing: '0.04em',
            }}
          >
            {_ts('main_divisions_397f3f')}
          </span>
          <div style={{ fontSize: '1.5rem', fontWeight: 800, color: 'var(--text-main)' }}>
            {totalMainCount}{' '}
            <span style={{ fontSize: '0.9rem', fontWeight: 600, color: 'var(--text-muted)' }}>{_ts('departments_c8cf2b')}</span>
          </div>
          <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
            {_ts('primary_operational_organization_94eb79')}
          </span>
        </div>

        <div
          style={{
            background: 'var(--bg-card)',
            borderRadius: '14px',
            border: '1px solid var(--border-subtle)',
            padding: '1.25rem',
            boxShadow: 'var(--shadow-sm)',
          }}
        >
          <span
            style={{
              fontSize: '0.75rem',
              fontWeight: 700,
              color: 'var(--text-muted)',
              display: 'block',
              marginBottom: '0.25rem',
              letterSpacing: '0.04em',
            }}
          >
            {_ts('organization_headcount_60518e')}
          </span>
          <div style={{ fontSize: '1.5rem', fontWeight: 800, color: 'var(--brand-indigo)' }}>
            {allMembers.length} {_ts('members_ef5353')}
          </div>
          <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{_ts('active_workforce_allocation_5e23db')}</span>
        </div>
      </div>

      {/* Main Card */}
      <div
        style={{
          background: 'var(--bg-card)',
          borderRadius: '16px',
          border: '1px solid var(--border-subtle)',
          padding: '1.5rem',
          boxShadow: 'var(--shadow-sm)',
        }}
      >
        {/* Header and Actions */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderBottom: '1px solid var(--border-subtle)',
            paddingBottom: '1rem',
            marginBottom: '1.25rem',
            flexWrap: 'wrap',
            gap: '0.75rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            <div
              style={{
                width: '38px',
                height: '38px',
                borderRadius: '10px',
                background: 'rgba(37, 99, 235, 0.08)',
                border: '1px solid rgba(37, 99, 235, 0.2)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <FolderTree size={20} color="var(--brand-blue)" />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <h3 style={{ fontSize: '1.05rem', fontWeight: 800, color: 'var(--text-main)', margin: 0 }}>
                  {_ts('departments_hierarchy_bf0749')}
                </h3>
                <span
                  style={{
                    fontSize: '0.72rem',
                    fontWeight: 700,
                    padding: '0.15rem 0.5rem',
                    borderRadius: '999px',
                    background: 'var(--bg-input)',
                    color: 'var(--text-secondary)',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  {departments.length} {_ts('units_e5771a')}
                </span>
              </div>
              <p style={{ margin: '0.15rem 0 0 0', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                {_ts('manage_main_divisions_nested_sub_ac8329')}
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => openAddDeptModal(undefined, 'sub')}
              title={_ts('add_a_nested_sub_department_unde_072d2d')}
            >
              <GitFork size={14} color="var(--brand-indigo)" /> {_ts('sub_department_cb71eb')}
            </button>

            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => openAddDeptModal(undefined, 'main')}
            >
              <PlusCircle size={15} /> {_ts('create_department_bef544')}
            </button>
          </div>
        </div>

        {/* Filters & Hierarchy Controls */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.75rem',
            marginBottom: '1.25rem',
            flexWrap: 'wrap',
          }}
        >
          <div style={{ position: 'relative', width: '100%', maxWidth: '360px' }}>
            <Search
              size={15}
              style={{ position: 'absolute', left: '10px', top: '10px', color: 'var(--text-placeholder)' }}
            />
            <input
              type="text"
              placeholder={_ts('search_department_name_code_or_h_29c63f')}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              style={{
                width: '100%',
                padding: '0.5rem 0.75rem 0.5rem 2rem',
                borderRadius: '8px',
                border: '1px solid var(--border-subtle)',
                background: 'var(--bg-input)',
                color: 'var(--text-main)',
                fontSize: '0.825rem',
                outline: 'none',
              }}
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                style={{
                  position: 'absolute',
                  right: '8px',
                  top: '8px',
                  background: 'none',
                  border: 'none',
                  color: 'var(--text-muted)',
                  cursor: 'pointer',
                }}
              >
                <X size={14} />
              </button>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <button
              type="button"
              onClick={allParentsExpanded ? collapseAll : expandAll}
              style={{
                padding: '0.45rem 0.85rem',
                borderRadius: '7px',
                border: '1px solid var(--border-subtle)',
                background: 'var(--bg-card-subtle)',
                color: 'var(--text-secondary)',
                fontSize: '0.78rem',
                fontWeight: 600,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem',
              }}
            >
              {allParentsExpanded ? (
                <>
                  <ChevronRight size={13} /> {_ts('collapse_all_b56c3b')}
                </>
              ) : (
                <>
                  <ChevronDown size={13} /> {_ts('expand_all_5ffd7a')}
                </>
              )}
            </button>

            <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
              {_ts('showing_b4e610')} <strong>{matchingMainDepts.length}</strong> {_ts('main_divisions_2426e9')}
            </span>
          </div>
        </div>

        {/* DEPARTMENTS HIERARCHY TABLE */}
        <div className="dept-table-container">
            <table className="dept-table">
              <thead>
                <tr>
                  <th style={{ minWidth: '300px' }}>
                    {_ts('department_hierarchy_2e800f')}
                  </th>
                  <th style={{ width: '130px' }}>
                    {_ts('type_948495')}
                  </th>
                  <th style={{ minWidth: '220px' }}>
                    {_ts('head_of_department_9ac285')}
                  </th>
                  <th style={{ width: '140px' }}>
                    {_ts('headcount_0b10bd')}
                  </th>
                  <th style={{ width: '110px' }}>
                    {_ts('status_5f241c')}
                  </th>
                  <th style={{ textAlign: 'right', minWidth: '160px' }}>
                    {_ts('actions_ff5222')}
                  </th>
                </tr>
              </thead>
              <tbody>
                {matchingMainDepts.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      style={{ padding: '2.5rem', textAlign: 'center', color: 'var(--text-muted)' }}
                    >
                      <Building size={32} color="var(--border-light)" style={{ marginBottom: '0.5rem' }} />
                      <div style={{ fontWeight: 600, color: 'var(--text-main)' }}>
                        {_ts('no_departments_found_matching_2d79dc')}{searchTerm}"
                      </div>
                      <p style={{ fontSize: '0.78rem', marginTop: '0.25rem', color: 'var(--text-muted)' }}>
                        {_ts('try_clearing_your_search_or_crea_12dbe5')}
                      </p>
                    </td>
                  </tr>
                ) : (
                  matchingMainDepts.map((mainDept) => {
                    const isExpanded = expandedDeptIds.has(mainDept.id);
                    const headEmp = companyEmployees.find((e) => e.id === mainDept.headId);
                    const subs = getSubDepartments(mainDept.id);
                    const { direct, total, subCount } = getMainDeptTotalHeadcount(mainDept);

                    // If user is searching, optionally highlight filtered sub-departments
                    const matchingSubs = subs.filter((s) => {
                      if (!normalizedSearch) return true;
                      return (
                        s.name.toLowerCase().includes(normalizedSearch) ||
                        s.code.toLowerCase().includes(normalizedSearch) ||
                        mainDept.name.toLowerCase().includes(normalizedSearch)
                      );
                    });

                    return (
                      <React.Fragment key={mainDept.id}>
                        {/* MAIN DEPARTMENT ROW */}
                        <tr
                          className={`dept-row-main ${isExpanded ? 'is-expanded' : ''}`}
                        >
                          <td style={{ padding: '0.85rem 1rem' }}>
                            <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.6rem' }}>
                              {subs.length > 0 ? (
                                <button
                                  type="button"
                                  onClick={() => toggleExpand(mainDept.id)}
                                  title={isExpanded ? _ts('collapse_sub_departments_d0ea60') : _ts('expand_sub_departments_d8c7a4')}
                                  style={{
                                    marginTop: '2px',
                                    padding: '0.2rem',
                                    borderRadius: '5px',
                                    border: '1px solid var(--border-subtle)',
                                    background: isExpanded ? 'rgba(37, 99, 235, 0.12)' : 'var(--bg-card)',
                                    color: isExpanded ? 'var(--brand-blue)' : 'var(--text-muted)',
                                    cursor: 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                  }}
                                >
                                  {isExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                                </button>
                              ) : (
                                <div
                                  style={{
                                    width: '20px',
                                    height: '20px',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                  }}
                                >
                                  <span
                                    style={{
                                      width: '6px',
                                      height: '6px',
                                      borderRadius: '50%',
                                      background: 'var(--border-light)',
                                    }}
                                  />
                                </div>
                              )}

                              <div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                                  <span style={{ fontWeight: 800, color: 'var(--text-main)', fontSize: '0.875rem' }}>
                                    {mainDept.name}
                                  </span>
                                  <span
                                    style={{
                                      fontSize: '0.7rem',
                                      fontWeight: 700,
                                      padding: '0.1rem 0.4rem',
                                      borderRadius: '4px',
                                      background: 'rgba(37, 99, 235, 0.08)',
                                      color: 'var(--brand-blue)',
                                      border: '1px solid rgba(37, 99, 235, 0.2)',
                                    }}
                                  >
                                    {mainDept.code}
                                  </span>
                                </div>

                                {mainDept.description && (
                                  <div
                                    style={{
                                      fontSize: '0.72rem',
                                      color: 'var(--text-muted)',
                                      marginTop: '0.2rem',
                                      maxWidth: '420px',
                                    }}
                                  >
                                    {mainDept.description}
                                  </div>
                                )}

                                {subs.length > 0 && (
                                  <div
                                    style={{
                                      fontSize: '0.7rem',
                                      color: 'var(--brand-indigo)',
                                      fontWeight: 600,
                                      marginTop: '0.3rem',
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: '0.3rem',
                                    }}
                                  >
                                    <GitFork size={12} />
                                    {subs.length} {subs.length === 1 ? 'Sub-Department' : 'Sub-Departments'}
                                  </div>
                                )}
                              </div>
                            </div>
                          </td>

                          <td style={{ padding: '0.85rem 1.25rem' }}>
                            <span
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '0.3rem',
                                fontSize: '0.72rem',
                                fontWeight: 700,
                                padding: '0.2rem 0.5rem',
                                borderRadius: '6px',
                                background: 'rgba(37, 99, 235, 0.06)',
                                color: 'var(--brand-blue)',
                                border: '1px solid rgba(37, 99, 235, 0.18)',
                              }}
                            >
                              <Layers size={12} color="var(--brand-blue)" /> {_ts('main_dept_36b5f7')}
                            </span>
                          </td>

                          <td style={{ padding: '0.85rem 1.25rem' }}>
                            {headEmp ? (
                              <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                                <img
                                  src={headEmp.avatar}
                                  alt={headEmp.firstName}
                                  style={{
                                    width: '24px',
                                    height: '24px',
                                    borderRadius: '50%',
                                    border: '1px solid var(--border-subtle)',
                                  }}
                                />
                                <div>
                                  <div style={{ fontWeight: 600, color: 'var(--text-main)' }}>
                                    {headEmp.firstName} {headEmp.lastName}
                                  </div>
                                  <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>
                                    {headEmp.email}
                                  </span>
                                </div>
                              </div>
                            ) : (
                              <span style={{ color: 'var(--text-muted)', fontSize: '0.78rem' }}>{_ts('unassigned_3476bf')}</span>
                            )}
                          </td>

                          <td style={{ padding: '0.85rem 1rem' }}>
                            <div style={{ display: 'flex', flexDirection: 'column' }}>
                              <span
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '0.35rem',
                                  fontWeight: 700,
                                  color: 'var(--text-main)',
                                }}
                              >
                                <Users size={14} color="var(--text-muted)" /> {direct} {_ts('direct_fd1dd0')}
                              </span>
                              {subCount > 0 && (
                                <span style={{ fontSize: '0.68rem', color: 'var(--brand-indigo)', fontWeight: 600 }}>
                                  ({total} {_ts('across_division_069cdf')}
                                </span>
                              )}
                            </div>
                          </td>

                          <td style={{ padding: '0.85rem 1rem' }}>
                            <span
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '0.3rem',
                                fontSize: '0.72rem',
                                fontWeight: 700,
                                padding: '0.15rem 0.45rem',
                                borderRadius: '999px',
                                background: 'var(--success-bg)',
                                color: 'var(--success)',
                                border: '1px solid var(--success-border)',
                              }}
                            >
                              <span
                                style={{
                                  width: '5px',
                                  height: '5px',
                                  borderRadius: '50%',
                                  background: 'var(--success)',
                                }}
                              />
                              {_ts('active_4d3d76')}
                            </span>
                          </td>

                          <td style={{ padding: '0.85rem 1rem', textAlign: 'right' }}>
                            <div
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '0.4rem',
                                justifyContent: 'flex-end',
                              }}
                            >
                              <button
                                type="button"
                                onClick={() => openAddDeptModal(mainDept.id)}
                                title={_ts('add_a_sub_department_under_this__6b3d39')}
                                style={{
                                  padding: '0.35rem 0.6rem',
                                  borderRadius: '6px',
                                  border: '1px solid rgba(37, 99, 235, 0.22)',
                                  background: 'rgba(37, 99, 235, 0.08)',
                                  color: 'var(--brand-blue)',
                                  fontSize: '0.73rem',
                                  fontWeight: 700,
                                  cursor: 'pointer',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '0.25rem',
                                }}
                              >
                                <Plus size={12} /> {_ts('sub_dept_139dc7')}
                              </button>

                              <button
                                type="button"
                                onClick={() => openEditDeptModal(mainDept)}
                                style={{
                                  padding: '0.35rem 0.75rem',
                                  borderRadius: '6px',
                                  border: '1px solid var(--border-subtle)',
                                  background: 'var(--bg-card)',
                                  color: 'var(--text-main)',
                                  fontSize: '0.75rem',
                                  fontWeight: 600,
                                  cursor: 'pointer',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '0.3rem',
                                }}
                              >
                                <Edit size={12} /> {_ts('edit_7dce12')}
                              </button>

                              <button
                                type="button"
                                onClick={() => {
                                  setDeletingDept(mainDept);
                                  setDeleteError(null);
                                }}
                                title={_ts('delete_department_04c3d5')}
                                style={{
                                  padding: '0.35rem 0.65rem',
                                  borderRadius: '6px',
                                  border: '1px solid var(--border-subtle)',
                                  background: 'var(--bg-card)',
                                  color: 'var(--danger, #ef4444)',
                                  fontSize: '0.75rem',
                                  fontWeight: 600,
                                  cursor: 'pointer',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '0.25rem',
                                  transition: 'all 0.15s ease',
                                }}
                              >
                                <Trash2 size={12} /> {_ts('delete_f2a6c4')}
                              </button>
                            </div>
                          </td>
                        </tr>

                        {/* NESTED SUB-DEPARTMENTS (Rendered when expanded) */}
                        {isExpanded &&
                          matchingSubs.map((subDept, subIdx) => {
                            const subHead = companyEmployees.find((e) => e.id === subDept.headId);
                            const subStaffCount = getDeptHeadCount(subDept);
                            const isLastSub = subIdx === matchingSubs.length - 1;

                            return (
                              <tr
                                key={subDept.id}
                                className="dept-row-nested"
                              >
                                <td style={{ padding: '0.75rem 1rem 0.75rem 2.8rem' }}>
                                  <div
                                    style={{
                                      display: 'flex',
                                      alignItems: 'flex-start',
                                      gap: '0.5rem',
                                      position: 'relative',
                                    }}
                                  >
                                    {/* Tree connector indicator */}
                                    <span
                                      style={{
                                        color: 'var(--brand-indigo-soft)',
                                        fontSize: '0.9rem',
                                        lineHeight: 1,
                                        marginTop: '1px',
                                        userSelect: 'none',
                                      }}
                                    >
                                      └──
                                    </span>

                                    <div>
                                      <div
                                        style={{
                                          display: 'flex',
                                          alignItems: 'center',
                                          gap: '0.45rem',
                                          flexWrap: 'wrap',
                                        }}
                                      >
                                        <span
                                          style={{
                                            fontWeight: 700,
                                            color: 'var(--text-main)',
                                            fontSize: '0.825rem',
                                          }}
                                        >
                                          {subDept.name}
                                        </span>
                                        <span
                                          style={{
                                            fontSize: '0.68rem',
                                            fontWeight: 700,
                                            padding: '0.1rem 0.35rem',
                                            borderRadius: '4px',
                                            background: 'rgba(59, 130, 246, 0.12)',
                                            color: 'var(--brand-blue-sky)',
                                            border: '1px solid rgba(59, 130, 246, 0.25)',
                                          }}
                                        >
                                          {subDept.code}
                                        </span>
                                      </div>

                                      <div
                                        style={{
                                          fontSize: '0.68rem',
                                          color: 'var(--text-muted)',
                                          marginTop: '0.15rem',
                                          display: 'flex',
                                          alignItems: 'center',
                                          gap: '0.35rem',
                                        }}
                                      >
                                        <span>{_ts('parent_f18807')}</span>
                                        <strong style={{ color: 'var(--text-secondary)' }}>{mainDept.name}</strong>
                                      </div>

                                      {subDept.description && (
                                        <div
                                          style={{
                                            fontSize: '0.7rem',
                                            color: 'var(--text-muted)',
                                            marginTop: '0.15rem',
                                            maxWidth: '380px',
                                          }}
                                        >
                                          {subDept.description}
                                        </div>
                                      )}
                                    </div>
                                  </div>
                                </td>

                                <td style={{ padding: '0.75rem 1rem' }}>
                                  <span
                                    style={{
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: '0.3rem',
                                      fontSize: '0.68rem',
                                      fontWeight: 700,
                                      padding: '0.15rem 0.45rem',
                                      borderRadius: '6px',
                                      background: 'rgba(84, 71, 255, 0.10)',
                                      color: 'var(--brand-indigo, #5447FF)',
                                      border: '1px solid rgba(84, 71, 255, 0.22)',
                                    }}
                                  >
                                    <GitFork size={11} /> {_ts('sub_unit_408278')}
                                  </span>
                                </td>

                                <td style={{ padding: '0.75rem 1.25rem' }}>
                                  {subHead ? (
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                                      <img
                                        src={subHead.avatar}
                                        alt={subHead.firstName}
                                        style={{
                                          width: '20px',
                                          height: '20px',
                                          borderRadius: '50%',
                                          border: '1px solid var(--border-subtle)',
                                        }}
                                      />
                                      <div>
                                        <div style={{ fontWeight: 600, color: 'var(--text-main)', fontSize: '0.78rem' }}>
                                          {subHead.firstName} {subHead.lastName}
                                        </div>
                                        <span style={{ fontSize: '0.65rem', color: 'var(--text-muted)' }}>
                                          {subHead.email}
                                        </span>
                                      </div>
                                    </div>
                                  ) : (
                                    <span style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>
                                      {_ts('unassigned_3476bf')}
                                    </span>
                                  )}
                                </td>

                                <td style={{ padding: '0.75rem 1rem' }}>
                                  <span
                                    style={{
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: '0.35rem',
                                      fontWeight: 600,
                                      color: 'var(--text-main)',
                                    }}
                                  >
                                    <Users size={13} color="var(--text-muted)" /> {subStaffCount} {_ts('members_ef5353')}
                                  </span>
                                </td>

                                <td style={{ padding: '0.75rem 1rem' }}>
                                  <span
                                    style={{
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: '0.3rem',
                                      fontSize: '0.7rem',
                                      fontWeight: 600,
                                      padding: '0.15rem 0.45rem',
                                      borderRadius: '999px',
                                      background: 'var(--success-bg)',
                                      color: 'var(--success)',
                                      border: '1px solid var(--success-border)',
                                    }}
                                  >
                                    <span
                                      style={{
                                        width: '4px',
                                        height: '4px',
                                        borderRadius: '50%',
                                        background: 'var(--success)',
                                      }}
                                    />
                                    {_ts('active_4d3d76')}
                                  </span>
                                </td>

                                <td style={{ padding: '0.75rem 1rem', textAlign: 'right' }}>
                                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                                    <button
                                      type="button"
                                      onClick={() => openEditDeptModal(subDept)}
                                      style={{
                                        padding: '0.25rem 0.65rem',
                                        borderRadius: '5px',
                                        border: '1px solid var(--border-subtle)',
                                        background: 'var(--bg-card)',
                                        color: 'var(--text-main)',
                                        fontSize: '0.72rem',
                                        fontWeight: 600,
                                        cursor: 'pointer',
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '0.25rem',
                                      }}
                                    >
                                      <Edit size={11} /> {_ts('edit_7dce12')}
                                    </button>

                                    <button
                                      type="button"
                                      onClick={() => {
                                        setDeletingDept(subDept);
                                        setDeleteError(null);
                                      }}
                                      title={_ts('delete_sub_department_14f133')}
                                      style={{
                                        padding: '0.25rem 0.55rem',
                                        borderRadius: '5px',
                                        border: '1px solid var(--border-subtle)',
                                        background: 'var(--bg-card)',
                                        color: 'var(--danger, #ef4444)',
                                        fontSize: '0.72rem',
                                        fontWeight: 600,
                                        cursor: 'pointer',
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '0.25rem',
                                        transition: 'all 0.15s ease',
                                      }}
                                    >
                                      <Trash2 size={11} /> {_ts('delete_f2a6c4')}
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                      </React.Fragment>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
      </div>

      {/* ========================================================= */}
      {/* MODAL 1: CREATE / EDIT DEPARTMENT (TWO MODES) */}
      {/* ========================================================= */}
      {isDeptModalOpen && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'var(--bg-overlay)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
            padding: '1rem',
            backdropFilter: 'blur(4px)',
          }}
          onClick={() => setIsDeptModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: 'var(--bg-card)',
              borderRadius: '16px',
              maxWidth: '580px',
              width: '100%',
              boxShadow: 'var(--shadow-xl)',
              maxHeight: '90vh',
              overflowY: 'auto',
              border: '1px solid var(--border-subtle)',
            }}
          >
            {/* Modal Header */}
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: '1.25rem 1.5rem',
                borderBottom: '1px solid var(--border-subtle)',
              }}
            >
              <div>
                <h3 style={{ fontSize: '1.15rem', fontWeight: 800, color: 'var(--text-main)', margin: 0 }}>
                  {editingDept
                    ? editingDept.parentId
                      ? 'Edit Sub-Department'
                      : 'Edit Main Department'
                    : deptMode === 'sub'
                    ? 'Create Sub-Department'
                    : 'Create Main Department'}
                </h3>
                <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                  {editingDept
                    ? `Update structural details for ${editingDept.name}`
                    : deptMode === 'sub'
                    ? 'Create a nested department reporting to a parent organizational unit'
                    : 'Create a top-level independent division or corporate department'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsDeptModalOpen(false)}
                style={{
                  background: 'none',
                  border: 'none',
                  color: 'var(--text-muted)',
                  cursor: 'pointer',
                  padding: '0.25rem',
                  borderRadius: '6px',
                }}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveDept} style={{ padding: '1.5rem' }}>
              {/* Server-Side Validation / Operation Error Banner */}
              {modalServerError && (
                <div
                  style={{
                    background: 'rgba(239, 68, 68, 0.10)',
                    border: '1px solid rgba(239, 68, 68, 0.35)',
                    borderRadius: '8px',
                    padding: '0.65rem 0.9rem',
                    color: 'var(--danger, #ef4444)',
                    fontSize: '0.8rem',
                    fontWeight: 600,
                    marginBottom: '1.25rem',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.5rem',
                  }}
                >
                  <AlertCircle size={16} style={{ flexShrink: 0 }} />
                  <span>{modalServerError}</span>
                </div>
              )}
              {/* 1. SEPARATE DEPARTMENT CREATION INTO TWO MODES (SEGMENTED SELECTOR CARDS) */}
              {!editingDept ? (
                <div style={{ marginBottom: '1.25rem' }}>
                  <label
                    style={{
                      display: 'block',
                      fontSize: '0.75rem',
                      fontWeight: 700,
                      color: 'var(--text-secondary)',
                      marginBottom: '0.5rem',
                      textTransform: 'uppercase',
                      letterSpacing: '0.04em',
                    }}
                  >
                    {_ts('select_department_mode_ee1cfb')}
                  </label>
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: '1fr 1fr',
                      gap: '0.75rem',
                    }}
                  >
                    {/* Card 1: Main Department */}
                    <button
                      type="button"
                      onClick={() => {
                        setDeptMode('main');
                        setDeptParentId('');
                        setDeptValidationErrors((prev) => ({ ...prev, parentId: undefined }));
                      }}
                      style={{
                        padding: '0.85rem',
                        borderRadius: '10px',
                        border: deptMode === 'main' ? '2px solid var(--brand-blue)' : '1px solid var(--border-subtle)',
                        background: deptMode === 'main' ? 'rgba(37, 99, 235, 0.08)' : 'var(--bg-card)',
                        cursor: 'pointer',
                        textAlign: 'left',
                        position: 'relative',
                        transition: 'all 0.15s ease',
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          marginBottom: '0.25rem',
                        }}
                      >
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '0.4rem',
                            fontWeight: 700,
                            color: deptMode === 'main' ? 'var(--brand-blue)' : 'var(--text-main)',
                            fontSize: '0.85rem',
                          }}
                        >
                          <Building size={16} color={deptMode === 'main' ? _ts('var_brand_blue_9d296a') : _ts('var_text_muted_6ad669')} />
                          {_ts('create_main_department_4c9cfe')}
                        </div>
                        {deptMode === 'main' && (
                          <CheckCircle2 size={16} color="var(--brand-blue)" />
                        )}
                      </div>
                      <p
                        style={{
                          margin: 0,
                          fontSize: '0.72rem',
                          color: deptMode === 'main' ? 'var(--brand-blue-sky)' : 'var(--text-muted)',
                          lineHeight: 1.3,
                        }}
                      >
                        {_ts('top_level_division_does_not_requ_f806e6')}
                      </p>
                    </button>

                    {/* Card 2: Sub-Department */}
                    <button
                      type="button"
                      onClick={() => {
                        setDeptMode('sub');
                        if (!deptParentId && mainDepartments.length > 0) {
                          setDeptParentId(mainDepartments[0].id);
                        }
                      }}
                      style={{
                        padding: '0.85rem',
                        borderRadius: '10px',
                        border: deptMode === 'sub' ? '2px solid var(--brand-indigo)' : '1px solid var(--border-subtle)',
                        background: deptMode === 'sub' ? 'rgba(84, 71, 255, 0.08)' : 'var(--bg-card)',
                        cursor: 'pointer',
                        textAlign: 'left',
                        position: 'relative',
                        transition: 'all 0.15s ease',
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          marginBottom: '0.25rem',
                        }}
                      >
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '0.4rem',
                            fontWeight: 700,
                            color: deptMode === 'sub' ? 'var(--brand-indigo)' : 'var(--text-main)',
                            fontSize: '0.85rem',
                          }}
                        >
                          <GitFork size={16} color={deptMode === 'sub' ? _ts('var_brand_indigo_d89b5f') : _ts('var_text_muted_6ad669')} />
                          {_ts('create_sub_department_396132')}
                        </div>
                        {deptMode === 'sub' && (
                          <CheckCircle2 size={16} color="var(--brand-indigo)" />
                        )}
                      </div>
                      <p
                        style={{
                          margin: 0,
                          fontSize: '0.72rem',
                          color: deptMode === 'sub' ? 'var(--brand-indigo-soft)' : 'var(--text-muted)',
                          lineHeight: 1.3,
                        }}
                      >
                        {_ts('nested_branch_linked_to_a_parent_5b1a13')}
                      </p>
                    </button>
                  </div>
                </div>
              ) : (
                /* Editing Mode Notice */
                <div
                  style={{
                    background: 'var(--bg-input)',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: '8px',
                    padding: '0.75rem 1rem',
                    marginBottom: '1.25rem',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    {deptMode === 'sub' ? (
                      <GitFork size={16} color="var(--brand-indigo)" />
                    ) : (
                      <Layers size={16} color="var(--brand-blue)" />
                    )}
                    <span style={{ fontSize: '0.825rem', fontWeight: 600, color: 'var(--text-main)' }}>
                      {_ts('current_classification_f2e6d6')}{' '}
                      <strong>{deptMode === 'sub' ? 'Sub-Department' : _ts('main_department_ae8372')}</strong>
                    </span>
                  </div>
                  {deptMode === 'sub' && (
                    <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                      {_ts('you_can_modify_its_parent_below_09eb5e')}
                    </span>
                  )}
                </div>
              )}

              {/* 3. SUB-DEPARTMENT PARENT SELECTION (WHEN SUB-MODE IS ACTIVE) */}
              {deptMode === 'sub' && (
                <div
                  style={{
                    background: 'var(--bg-card)',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: '12px',
                    padding: '1rem',
                    marginBottom: '1.25rem',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.75rem',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      flexWrap: 'wrap',
                      gap: '0.5rem',
                    }}
                  >
                    <label
                      style={{
                        fontSize: '0.78rem',
                        fontWeight: 700,
                        color: 'var(--text-main)',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.35rem',
                      }}
                    >
                      <FolderTree size={14} color="var(--brand-blue)" /> {_ts('parent_department_117b9b')}
                    </label>

                    {/* Back option to return to main department mode */}
                    {!editingDept && (
                      <button
                        type="button"
                        onClick={() => {
                          setDeptMode('main');
                          setDeptParentId('');
                        }}
                        style={{
                          background: 'none',
                          border: 'none',
                          color: 'var(--brand-blue)',
                          fontSize: '0.75rem',
                          fontWeight: 600,
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.25rem',
                          padding: 0,
                        }}
                      >
                        <ArrowLeft size={12} /> {_ts('switch_to_main_department_mode_5d4143')}
                      </button>
                    )}
                  </div>

                  {/* Warning if no main departments exist */}
                  {validParentCandidates.length === 0 ? (
                    <div
                      style={{
                        background: 'var(--danger-bg)',
                        border: '1px solid var(--danger-border)',
                        borderRadius: '8px',
                        padding: '0.75rem',
                        color: 'var(--danger)',
                        fontSize: '0.78rem',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.5rem',
                      }}
                    >
                      <AlertCircle size={16} />
                      <div style={{ flex: 1 }}>
                        <strong>{_ts('no_main_departments_exist_yet_4f1bcb')}</strong> {_ts('you_must_create_a_main_departmen_6592ab')}
                      </div>
                      <button
                        type="button"
                        onClick={() => setDeptMode('main')}
                        style={{
                          padding: '0.35rem 0.65rem',
                          borderRadius: '6px',
                          border: 'none',
                          background: 'var(--brand-blue)',
                          color: '#fff',
                          fontSize: '0.72rem',
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        {_ts('create_main_dept_f4fb78')}
                      </button>
                    </div>
                  ) : (
                    <>
                      {/* Search parent departments if list is large */}
                      {validParentCandidates.length > 3 && (
                        <div style={{ position: 'relative' }}>
                          <Search
                            size={13}
                            style={{
                              position: 'absolute',
                              left: '8px',
                              top: '8px',
                              color: 'var(--text-placeholder)',
                            }}
                          />
                          <input
                            type="text"
                            placeholder={_ts('filter_parent_departments_by_nam_8e5807')}
                            value={parentSearchTerm}
                            onChange={(e) => setParentSearchTerm(e.target.value)}
                            style={{
                              width: '100%',
                              padding: '0.4rem 0.6rem 0.4rem 1.8rem',
                              borderRadius: '6px',
                              border: '1px solid var(--border-subtle)',
                              fontSize: '0.75rem',
                              background: 'var(--bg-input)',
                              color: 'var(--text-main)',
                              outline: 'none',
                            }}
                          />
                        </div>
                      )}

                      {/* Parent Department Dropdown */}
                      <select
                        value={deptParentId}
                        onChange={(e) => {
                          setDeptParentId(e.target.value);
                          if (deptValidationErrors.parentId) {
                            setDeptValidationErrors((prev) => ({ ...prev, parentId: undefined }));
                          }
                        }}
                        style={{
                          width: '100%',
                          padding: '0.6rem',
                          borderRadius: '8px',
                          border: deptValidationErrors.parentId
                            ? '1.5px solid var(--danger)'
                            : '1px solid var(--border-subtle)',
                          fontSize: '0.85rem',
                          background: 'var(--bg-input)',
                          fontWeight: 600,
                          color: 'var(--text-main)',
                        }}
                      >
                        <option value="">{_ts('choose_a_parent_department_28bbbe')}</option>
                        {filteredParentCandidates.map((parent) => (
                          <option key={parent.id} value={parent.id}>
                            {parent.name} ({parent.code})
                          </option>
                        ))}
                      </select>

                      {deptValidationErrors.parentId && (
                        <span
                          style={{
                            fontSize: '0.72rem',
                            color: 'var(--danger)',
                            fontWeight: 600,
                            display: 'flex',
                            alignItems: 'center',
                            gap: '0.25rem',
                          }}
                        >
                          <AlertCircle size={12} /> {deptValidationErrors.parentId}
                        </span>
                      )}

                      {/* Hierarchy Breadcrumb Preview */}
                      <div
                        style={{
                          background: 'rgba(37, 99, 235, 0.08)',
                          borderRadius: '8px',
                          padding: '0.6rem 0.85rem',
                          border: '1px solid rgba(37, 99, 235, 0.2)',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '0.4rem',
                          fontSize: '0.75rem',
                          flexWrap: 'wrap',
                        }}
                      >
                        <span style={{ color: 'var(--brand-blue, #2563EB)', fontWeight: 600 }}>
                          {_ts('hierarchy_path_47e5f0')}
                        </span>
                        <span
                          style={{
                            fontWeight: 700,
                            color: selectedParentDept ? 'var(--brand-blue-sky)' : 'var(--text-muted)',
                          }}
                        >
                          {selectedParentDept ? selectedParentDept.name : _ts('select_parent_206b4d')}
                        </span>
                        <span style={{ color: 'var(--brand-indigo, #5447FF)', fontWeight: 800 }}>→</span>
                        <span
                          style={{
                            fontWeight: 700,
                            color: deptName.trim() ? 'var(--text-main)' : 'var(--text-muted)',
                            background: 'var(--bg-card)',
                            padding: '0.15rem 0.45rem',
                            borderRadius: '4px',
                            border: '1px solid var(--border-subtle)',
                          }}
                        >
                          {deptName.trim() || 'New Sub-Department'}
                        </span>
                      </div>
                    </>
                  )}
                </div>
              )}

              {/* CORE FIELDS */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                {/* Department Name */}
                <div>
                  <label
                    style={{
                      display: 'block',
                      fontSize: '0.75rem',
                      fontWeight: 700,
                      color: 'var(--text-secondary)',
                      marginBottom: '0.3rem',
                    }}
                  >
                    {deptMode === 'sub' ? _ts('sub_department_name_63cb2b') : _ts('department_name_4f8aaf')}
                  </label>
                  <input
                    type="text"
                    required
                    placeholder={
                      deptMode === 'sub'
                        ? _ts('e_g_frontend_architecture_qa_aut_1b2de8')
                        : _ts('e_g_engineering_product_sales_gr_3984c6')
                    }
                    value={deptName}
                    onChange={(e) => {
                      setDeptName(e.target.value);
                      if (deptValidationErrors.name) {
                        setDeptValidationErrors((prev) => ({ ...prev, name: undefined }));
                      }
                    }}
                    style={{
                      width: '100%',
                      padding: '0.55rem',
                      borderRadius: '8px',
                      border: deptValidationErrors.name
                        ? '1.5px solid var(--danger)'
                        : '1px solid var(--border-subtle)',
                      background: 'var(--bg-input)',
                      color: 'var(--text-main)',
                      fontSize: '0.85rem',
                      outline: 'none',
                    }}
                  />
                  {deptValidationErrors.name && (
                    <span
                      style={{
                        fontSize: '0.72rem',
                        color: 'var(--danger)',
                        fontWeight: 600,
                        marginTop: '0.2rem',
                        display: 'block',
                      }}
                    >
                      {deptValidationErrors.name}
                    </span>
                  )}
                </div>

                {/* Department Code */}
                <div>
                  <label
                    style={{
                      display: 'block',
                      fontSize: '0.75rem',
                      fontWeight: 700,
                      color: 'var(--text-secondary)',
                      marginBottom: '0.3rem',
                    }}
                  >
                    {deptMode === 'sub' ? _ts('sub_department_code_1c6e6d') : _ts('department_code_160d97')}
                  </label>
                  <input
                    type="text"
                    required
                    placeholder={deptMode === 'sub' ? _ts('e_g_eng_fe_87e4cd') : _ts('e_g_eng_2ed6de')}
                    value={deptCode}
                    onChange={(e) => {
                      setDeptCode(e.target.value.toUpperCase());
                      if (deptValidationErrors.code) {
                        setDeptValidationErrors((prev) => ({ ...prev, code: undefined }));
                      }
                    }}
                    style={{
                      width: '100%',
                      padding: '0.55rem',
                      borderRadius: '8px',
                      border: deptValidationErrors.code
                        ? '1.5px solid var(--danger)'
                        : '1px solid var(--border-subtle)',
                      background: 'var(--bg-input)',
                      color: 'var(--text-main)',
                      fontSize: '0.85rem',
                      outline: 'none',
                      textTransform: 'uppercase',
                    }}
                  />
                  {deptValidationErrors.code && (
                    <span
                      style={{
                        fontSize: '0.72rem',
                        color: 'var(--danger)',
                        fontWeight: 600,
                        marginTop: '0.2rem',
                        display: 'block',
                      }}
                    >
                      {deptValidationErrors.code}
                    </span>
                  )}
                </div>

                {/* Leader / Head Selection */}
                <div>
                  <label
                    style={{
                      display: 'block',
                      fontSize: '0.75rem',
                      fontWeight: 700,
                      color: 'var(--text-secondary)',
                      marginBottom: '0.3rem',
                    }}
                  >
                    {deptMode === 'sub'
                      ? _ts('sub_department_head_optional_954e02')
                      : _ts('head_of_department_hod_optional_be8e58')}
                  </label>
                  <select
                    value={deptHeadId}
                    onChange={(e) => setDeptHeadId(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '0.55rem',
                      borderRadius: '8px',
                      border: '1px solid var(--border-subtle)',
                      fontSize: '0.85rem',
                      background: 'var(--bg-input)',
                      color: 'var(--text-main)',
                    }}
                  >
                    <option value="">
                      {deptMode === 'sub' ? _ts('select_sub_unit_lead_9ae61b') : _ts('select_department_leader_d814fd')}
                    </option>
                    {companyEmployees
                      .filter((emp: any) => {
                        const role = String(emp.role || emp.activeRole || '').toLowerCase();
                        return role !== 'student' && role !== 'learner';
                      })
                      .map((e) => (
                        <option key={e.id} value={e.id}>
                          {e.firstName} {e.lastName} ({e.employeeCode})
                        </option>
                      ))}
                  </select>
                </div>

                {/* Objective / Description */}
                <div>
                  <label
                    style={{
                      display: 'block',
                      fontSize: '0.75rem',
                      fontWeight: 700,
                      color: 'var(--text-secondary)',
                      marginBottom: '0.3rem',
                    }}
                  >
                    {_ts('objective_description_d03d23')} <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>{_ts('optional_f53d1c')}</span>
                  </label>
                  <textarea
                    rows={3}
                    placeholder={_ts('outline_specific_responsibilitie_07751d')}
                    value={deptDescription}
                    onChange={(e) => setDeptDescription(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '0.55rem',
                      borderRadius: '8px',
                      border: '1px solid var(--border-subtle)',
                      background: 'var(--bg-input)',
                      color: 'var(--text-main)',
                      fontSize: '0.85rem',
                      outline: 'none',
                    }}
                  />
                </div>
              </div>

              {/* Form Buttons */}
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'flex-end',
                  gap: '0.75rem',
                  marginTop: '1.25rem',
                  paddingTop: '1rem',
                  borderTop: '1px solid var(--border-subtle)',
                }}
              >
                <button
                  type="button"
                  onClick={() => setIsDeptModalOpen(false)}
                  style={{
                    padding: '0.55rem 1rem',
                    borderRadius: '8px',
                    border: '1px solid var(--border-subtle)',
                    background: 'var(--bg-card-subtle)',
                    color: 'var(--text-secondary)',
                    fontSize: '0.85rem',
                    cursor: 'pointer',
                  }}
                >
                  {_ts('cancel_ea4788')}
                </button>
                <button
                  type="submit"
                  disabled={isSaving || (deptMode === 'sub' && validParentCandidates.length === 0)}
                  style={{
                    padding: '0.55rem 1.4rem',
                    borderRadius: '8px',
                    border: 'none',
                    background:
                      isSaving || (deptMode === 'sub' && validParentCandidates.length === 0)
                        ? 'var(--text-muted)'
                        : 'var(--brand-blue, #2563EB)',
                    color: '#fff',
                    fontSize: '0.85rem',
                    fontWeight: 700,
                    cursor:
                      isSaving || (deptMode === 'sub' && validParentCandidates.length === 0)
                        ? 'not-allowed'
                        : 'pointer',
                    boxShadow: '0 2px 4px rgba(37, 99, 235, 0.25)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.45rem',
                  }}
                >
                  {isSaving ? (
                    <>
                      <Loader2 size={15} className="animate-spin" /> Saving...
                    </>
                  ) : editingDept ? (
                    'Save Changes'
                  ) : deptMode === 'sub' ? (
                    'Create Sub-Department'
                  ) : (
                    'Create Main Department'
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL 2: DELETE CONFIRMATION & DEPENDENCY GUARD */}
      {/* ========================================================= */}
      {deletingDept && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'var(--bg-overlay)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
            padding: '1rem',
            backdropFilter: 'blur(4px)',
          }}
          onClick={() => !isDeleting && setDeletingDept(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: 'var(--bg-card)',
              borderRadius: '16px',
              maxWidth: '480px',
              width: '100%',
              boxShadow: 'var(--shadow-xl)',
              border: '1px solid var(--border-subtle)',
              padding: '1.75rem',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem', marginBottom: '1rem' }}>
              <div
                style={{
                  width: '42px',
                  height: '42px',
                  borderRadius: '10px',
                  background: 'rgba(239, 68, 68, 0.12)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: 'var(--danger, #ef4444)',
                  flexShrink: 0,
                }}
              >
                <Trash2 size={22} />
              </div>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800, color: 'var(--text-main)' }}>
                  {_ts('delete_f2a6c4')} {deletingDept.parentId ? 'Sub-Department' : _ts('department_1d17cb')}
                </h3>
                <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                  {_ts('are_you_sure_you_want_to_remove_accb09')} <strong>{deletingDept.name}</strong> ({deletingDept.code})?
                </p>
              </div>
            </div>

            {deleteError && (
              <div
                style={{
                  background: 'rgba(239, 68, 68, 0.1)',
                  border: '1px solid rgba(239, 68, 68, 0.35)',
                  borderRadius: '8px',
                  padding: '0.75rem 0.95rem',
                  color: 'var(--danger, #ef4444)',
                  fontSize: '0.825rem',
                  fontWeight: 600,
                  marginBottom: '1rem',
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: '0.5rem',
                }}
              >
                <AlertCircle size={16} style={{ flexShrink: 0, marginTop: '2px' }} />
                <span>{deleteError}</span>
              </div>
            )}

            <p style={{ fontSize: '0.825rem', color: 'var(--text-secondary)', lineHeight: 1.55, margin: '0 0 1.5rem 0' }}>
              {_ts('this_action_will_permanently_arc_6585cc')}
            </p>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
              <button
                type="button"
                onClick={() => setDeletingDept(null)}
                disabled={isDeleting}
                style={{
                  padding: '0.55rem 1.1rem',
                  borderRadius: '8px',
                  border: '1px solid var(--border-subtle)',
                  background: 'var(--bg-card-subtle)',
                  color: 'var(--text-secondary)',
                  fontSize: '0.85rem',
                  fontWeight: 600,
                  cursor: isDeleting ? 'not-allowed' : 'pointer',
                }}
              >
                {_ts('cancel_ea4788')}
              </button>
              <button
                type="button"
                onClick={handleDeleteConfirm}
                disabled={isDeleting}
                style={{
                  padding: '0.55rem 1.35rem',
                  borderRadius: '8px',
                  border: 'none',
                  background: 'var(--danger, #ef4444)',
                  color: '#fff',
                  fontSize: '0.85rem',
                  fontWeight: 700,
                  cursor: isDeleting ? 'not-allowed' : 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.45rem',
                  boxShadow: '0 2px 6px rgba(239, 68, 68, 0.3)',
                }}
              >
                {isDeleting ? (
                  <>
                    <Loader2 size={15} className="animate-spin" /> Deleting...
                  </>
                ) : (
                  'Confirm Delete'
                )}
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
