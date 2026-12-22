import React, { useState, useEffect } from 'react';
import { useDepartmentStore } from '../../lib/departmentStore';
import { Department } from '../../types';
import { Network, Plus, Edit2, Trash2, Users, ChevronRight, X, AlertTriangle } from 'lucide-react';
import { useTranslation } from 'react-i18next';

export const DepartmentsPage: React.FC = () => {
  const { t: _ts } = useTranslation('screens');
  const { departments: storeDepts, fetchDepartments } = useDepartmentStore();
  const [departments, setDepartments] = useState<Department[]>([]);
  useEffect(() => {
    fetchDepartments().catch(() => {});
  }, [fetchDepartments]);
  useEffect(() => {
    setDepartments(storeDepts.map(d => ({
      id: d.id,
      name: d.name,
      code: d.code,
      status: (d.status === 'active' || d.status === 'inactive') ? d.status : 'active',
      organizationId: 'org-001',
      parentId: d.parentId || undefined,
      memberCount: d.memberCount || 0,
      createdAt: (d as any).createdAt || new Date().toISOString(),
      updatedAt: (d as any).updatedAt || new Date().toISOString()
    } as Department)));
  }, [storeDepts]);
  useEffect(() => { fetchDepartments().catch(() => {}); }, [fetchDepartments]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [selectedDept, setSelectedDept] = useState<Department | null>(null);

  // Form states
  const [name, setName] = useState('');
  const [parentId, setParentId] = useState<string>('');
  const [status, setStatus] = useState<'active' | 'inactive'>('active');
  const [validationError, setValidationError] = useState<string | null>(null);

  // Build tree hierarchy
  const rootDepartments = departments.filter((d) => !d.parentId);
  const getSubDepartments = (parent: string) => departments.filter((d) => d.parentId === parent);

  const handleOpenCreate = () => {
    setIsEditing(false);
    setSelectedDept(null);
    setName('');
    setParentId('');
    setStatus('active');
    setValidationError(null);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (dept: Department) => {
    setIsEditing(true);
    setSelectedDept(dept);
    setName(dept.name);
    setParentId(dept.parentId || '');
    setStatus(dept.status);
    setValidationError(null);
    setIsModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();

    // Prevent circular hierarchy
    if (isEditing && selectedDept && parentId === selectedDept.id) {
      setValidationError('A department cannot be its own parent. Please select a valid parent department.');
      return;
    }

    if (isEditing && selectedDept) {
      setDepartments(departments.map((d) => d.id === selectedDept.id ? {
        ...d, name, parentId: parentId || undefined, status, updatedAt: new Date().toISOString()
      } : d));
    } else {
      const newDept: Department = {
        id: `dep-${Date.now()}`,
        name,
        organizationId: 'org-001',
        parentId: parentId || undefined,
        status,
        memberCount: 0,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
      setDepartments([...departments, newDept]);
    }
    setIsModalOpen(false);
  };

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '24px' }}>
        <div>
          <h1 style={{ fontSize: '1.75rem', marginBottom: '4px' }}>{_ts('departments_organization_hierarc_abfa15')}</h1>
          <p className="text-secondary text-sm">{_ts('organize_teams_reporting_units_a_9679c6')}</p>
        </div>
        <button className="btn btn-primary" onClick={handleOpenCreate}>
          <Plus size={16} /> {_ts('add_department_b3d30e')}
        </button>
      </div>

      <div className="grid-3" style={{ marginBottom: '24px' }}>
        <div className="stat-card">
          <span className="text-muted text-xs font-semibold">{_ts('total_departments_f8cdb7')}</span>
          <div style={{ fontSize: '1.75rem', fontWeight: 800 }}>{departments.length}</div>
          <p className="text-muted text-xs">{_ts('across_all_academic_units_c9c730')}</p>
        </div>
        <div className="stat-card">
          <span className="text-muted text-xs font-semibold">{_ts('total_assigned_staff_4f1482')}</span>
          <div style={{ fontSize: '1.75rem', fontWeight: 800 }}>
            {departments.reduce((acc, curr) => acc + curr.memberCount, 0)}
          </div>
          <p className="text-muted text-xs">{_ts('instructors_learners_3ce0ee')}</p>
        </div>
        <div className="stat-card">
          <span className="text-muted text-xs font-semibold">{_ts('active_status_2f56e9')}</span>
          <div style={{ fontSize: '1.75rem', fontWeight: 800, color: 'var(--success)' }}>
            {departments.filter((d) => d.status === 'active').length} {_ts('active_4d3d76')}
          </div>
          <p className="text-muted text-xs">{_ts('all_divisions_operational_a338cb')}</p>
        </div>
      </div>

      {/* Department Tree / List View */}
      <div className="card">
        <h3 style={{ fontSize: '1.1rem', marginBottom: '16px' }}>{_ts('organizational_structure_cce689')}</h3>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {rootDepartments.map((root) => {
            const subDepts = getSubDepartments(root.id);

            return (
              <div
                key={root.id}
                style={{
                  background: 'var(--bg-input)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: 'var(--radius-md)',
                  padding: '16px'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <div style={{
                      width: '32px',
                      height: '32px',
                      borderRadius: '8px',
                      background: 'var(--primary-light)',
                      color: 'var(--primary)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center'
                    }}>
                      <Network size={16} />
                    </div>
                    <div>
                      <div style={{ fontWeight: 700, fontSize: '0.95rem' }}>{root.name}</div>
                      <div className="text-muted text-xs">
                        {root.memberCount} {_ts('members_bull_status_183f81')} <span className="text-success">{root.status}</span>
                      </div>
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span className="badge badge-active">{subDepts.length} {_ts('sub_teams_353c1b')}</span>
                    <button className="btn btn-secondary btn-sm" onClick={() => handleOpenEdit(root)}>
                      <Edit2 size={13} /> {_ts('edit_7dce12')}
                    </button>
                  </div>
                </div>

                {/* Sub-departments */}
                {subDepts.length > 0 && (
                  <div style={{ marginTop: '14px', paddingLeft: '24px', borderLeft: '2px solid var(--border-subtle)', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {subDepts.map((sub) => (
                      <div
                        key={sub.id}
                        style={{
                          background: 'var(--bg-card)',
                          border: '1px solid var(--border-subtle)',
                          borderRadius: 'var(--radius-sm)',
                          padding: '10px 14px',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between'
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <ChevronRight size={14} color="var(--primary)" />
                          <span style={{ fontWeight: 600, fontSize: '0.85rem' }}>{sub.name}</span>
                          <span className="text-muted text-xs">({sub.memberCount} {_ts('members_d69e65')}</span>
                        </div>
                        <button className="btn btn-secondary btn-sm" onClick={() => handleOpenEdit(sub)}>
                          <Edit2 size={12} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Modal */}
      {isModalOpen && (
        <div className="modal-overlay" onClick={() => setIsModalOpen(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 style={{ fontSize: '1.1rem', margin: 0 }}>
                {isEditing ? _ts('edit_department_868c2a') : _ts('create_department_bef544')}
              </h3>
              <button onClick={() => setIsModalOpen(false)} style={{ color: 'var(--text-muted)' }}>
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSave}>
              <div className="modal-body">
                {validationError && (
                  <div style={{
                    background: 'var(--danger-bg)',
                    border: '1px solid var(--danger-border)',
                    color: 'var(--danger)',
                    padding: '10px 14px',
                    borderRadius: 'var(--radius-md)',
                    fontSize: '0.85rem',
                    marginBottom: '16px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px'
                  }}>
                    <AlertTriangle size={16} />
                    <span>{validationError}</span>
                  </div>
                )}

                <div className="form-group">
                  <label className="form-label">{_ts('department_name_d38d83')} <span className="required">*</span></label>
                  <input
                    type="text"
                    required
                    placeholder={_ts('e_g_data_engineering_a1f832')}
                    className="form-input"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">{_ts('parent_department_6ed081')}</label>
                  <select
                    className="form-select"
                    value={parentId}
                    onChange={(e) => setParentId(e.target.value)}
                  >
                    <option value="">{_ts('none_top_level_department_d18375')}</option>
                    {departments
                      .filter((d) => !selectedDept || d.id !== selectedDept.id)
                      .map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name}
                        </option>
                      ))}
                  </select>
                  <span className="form-helper">{_ts('prevents_circular_parent_hierarc_212958')}</span>
                </div>

                <div className="form-group">
                  <label className="form-label">{_ts('status_ec53a8')}</label>
                  <select
                    className="form-select"
                    value={status}
                    onChange={(e) => setStatus(e.target.value as 'active' | 'inactive')}
                  >
                    <option value="active">{_ts('active_4d3d76')}</option>
                    <option value="inactive">{_ts('inactive_3cab03')}</option>
                  </select>
                </div>
              </div>

              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setIsModalOpen(false)}>
                  {_ts('cancel_ea4788')}
                </button>
                <button type="submit" className="btn btn-primary">
                  {isEditing ? _ts('save_changes_f5d604') : _ts('create_department_bef544')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
