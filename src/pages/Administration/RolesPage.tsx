import React, { useState } from 'react';
import { useAuthStore } from '../../lib/store';
import { getPermissionsForRole, getNavigationForRole } from '../../lib/permissions';
import { RoleName, PermissionResource, PermissionAction, PermissionScope } from '../../types';
import {
  Shield, Plus, Search, Edit2, Copy, AlertTriangle, Check,
  Eye, CheckCircle2, X, Lock, History, ShieldAlert, ArrowRight
} from 'lucide-react';
import { useTranslation } from 'react-i18next';

interface RoleItem {
  id: string;
  role: RoleName;
  name: string;
  description: string;
  isTemplate: boolean;
  memberCount: number;
  scope: string;
  status: string;
  updatedAt: string;
}

const initialRoles: RoleItem[] = [
  { id: 'r-1', role: 'platform_admin', name: 'Platform Administrator', description: 'Full system-wide administrative control across multi-tenant organizations, departments, user directory, global RBAC, and system integrations', isTemplate: true, memberCount: 2, scope: 'Global & Organization', status: 'active', updatedAt: '2026-10-18' },
  { id: 'r-2', role: 'trainer', name: 'Trainer / Faculty', description: 'Course authoring studio, live webinar hosting, attendance rosters, question banks, quizzes, grading queue, and AI evaluation review', isTemplate: true, memberCount: 28, scope: 'Assigned Cohorts & Classes', status: 'active', updatedAt: '2026-10-18' },
  { id: 'r-3', role: 'student', name: 'Student / Learner', description: 'Interactive course player, live classes, assignment deliverable submission, timed proctored exam engine, and verifiable digital credentials', isTemplate: true, memberCount: 940, scope: 'Own Records & Enrolled Cohorts', status: 'active', updatedAt: '2026-10-18' },
];

const modulesList: { resource: PermissionResource; label: string }[] = [
  { resource: 'organizations', label: 'Organizations & Multi-Tenancy' },
  { resource: 'departments', label: 'Departments & Hierarchy' },
  { resource: 'users', label: 'People & Identity' },
  { resource: 'cohorts', label: 'Cohorts & Batches' },
  { resource: 'roles', label: 'Roles & RBAC Policies' },
  { resource: 'courses', label: 'Courses & Curriculum' },
  { resource: 'paths', label: 'Learning Paths' },
  { resource: 'live_sessions', label: 'Live Sessions' },
  { resource: 'question_banks', label: 'Question Banks' },
  { resource: 'assessments', label: 'Assessments & Quizzes' },
  { resource: 'grading', label: 'Grading & Rubrics' },
  { resource: 'proctoring', label: 'Proctoring Center' },
  { resource: 'certificates', label: 'Certificates' },
  { resource: 'reports', label: 'Analytics & Reports' },
  { resource: 'integrations', label: 'Integrations & APIs' },
  { resource: 'platform_settings', label: 'Platform Settings' },
];

export const RolesPage: React.FC = () => {
  const { t: _ts } = useTranslation('screens');
  const [roles, setRoles] = useState<RoleItem[]>(initialRoles);
  const [selectedRole, setSelectedRole] = useState<RoleItem>(initialRoles[0]);
  const [activeTab, setActiveTab] = useState<'matrix' | 'simulator' | 'audit'>('matrix');
  const [search, setSearch] = useState('');
  const [isEditing, setIsEditing] = useState(false);

  // Simulation role picker
  const [simRole, setSimRole] = useState<RoleName>('trainer');

  const permissions = getPermissionsForRole(selectedRole.role);
  const simulatedNav = getNavigationForRole(simRole);

  const hasPermission = (resource: PermissionResource, action: PermissionAction) => {
    return permissions.some((p) => p.resource === resource && p.action === action);
  };

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '24px', flexWrap: 'wrap', gap: '16px' }}>
        <div>
          <h1 style={{ fontSize: '1.75rem', marginBottom: '4px' }}>{_ts('dynamic_roles_rbac_matrix_37c4a3')}</h1>
          <p className="text-secondary text-sm">{_ts('fine_grained_permission_controls_6633b4')}</p>
        </div>

        <button
          className="btn btn-primary"
          onClick={() => alert("Custom Role Builder: Choose a template role to clone and customize its resource permissions.")}
        >
          <Plus size={16} /> {_ts('create_custom_role_07a7fd')}
        </button>
      </div>

      {/* Tabs */}
      <div className="tabs-nav">
        <button
          className={`tab-btn ${activeTab === 'matrix' ? 'active' : ''}`}
          onClick={() => setActiveTab('matrix')}
        >
          <Shield size={16} />
          {_ts('permission_matrix_80edd9')}
        </button>
        <button
          className={`tab-btn ${activeTab === 'simulator' ? 'active' : ''}`}
          onClick={() => setActiveTab('simulator')}
        >
          <Eye size={16} />
          {_ts('role_simulator_preview_8c8dba')}
        </button>
        <button
          className={`tab-btn ${activeTab === 'audit' ? 'active' : ''}`}
          onClick={() => setActiveTab('audit')}
        >
          <History size={16} />
          {_ts('audit_trail_02d82c')}
        </button>
      </div>

      {activeTab === 'matrix' && (
        <div style={{ display: 'grid', gridTemplateColumns: '320px 1fr', gap: '24px' }}>
          {/* Roles Selector Sidebar */}
          <div className="card" style={{ padding: '16px' }}>
            <h3 style={{ fontSize: '1rem', marginBottom: '12px' }}>{_ts('standard_custom_roles_c49a9d')}</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              {roles.map((r) => {
                const isSelected = selectedRole.id === r.id;
                return (
                  <div
                    key={r.id}
                    onClick={() => setSelectedRole(r)}
                    style={{
                      padding: '10px 12px',
                      borderRadius: 'var(--radius-md)',
                      background: isSelected ? 'var(--primary-light)' : 'transparent',
                      border: isSelected ? '1px solid var(--primary)' : '1px solid transparent',
                      cursor: 'pointer',
                      transition: 'var(--transition)'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '4px' }}>
                      <span style={{ fontWeight: 600, fontSize: '0.85rem', color: isSelected ? 'var(--primary)' : 'var(--text-main)' }}>
                        {r.name}
                      </span>
                      <span className="badge badge-primary" style={{ fontSize: '0.65rem' }}>{r.scope}</span>
                    </div>
                    <div className="text-muted text-xs" style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span>{r.memberCount} {_ts('members_d2e308')}</span>
                      <span>{r.isTemplate ? _ts('template_278c49') : _ts('custom_90589c')}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Permission Matrix for Selected Role */}
          <div className="card">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px', paddingBottom: '16px', borderBottom: '1px solid var(--border-subtle)' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <h3 style={{ fontSize: '1.2rem', margin: 0 }}>{selectedRole.name}</h3>
                  <span className="badge badge-active">{selectedRole.status}</span>
                </div>
                <p className="text-muted text-xs" style={{ marginTop: '4px' }}>{selectedRole.description}</p>
              </div>

              {selectedRole.role === 'platform_admin' && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--danger)', fontSize: '0.75rem', fontWeight: 600 }}>
                  <ShieldAlert size={16} />
                  <span>{_ts('super_admin_privilege_notice_5247b6')}</span>
                </div>
              )}
            </div>

            <div className="table-container">
              <table className="table" style={{ fontSize: '0.825rem' }}>
                <thead>
                  <tr>
                    <th>{_ts('module_resource_c60087')}</th>
                    <th style={{ textAlign: 'center' }}>{_ts('view_4351cf')}</th>
                    <th style={{ textAlign: 'center' }}>{_ts('create_686e69')}</th>
                    <th style={{ textAlign: 'center' }}>{_ts('edit_7dce12')}</th>
                    <th style={{ textAlign: 'center' }}>Publish/Assign</th>
                    <th style={{ textAlign: 'center' }}>Configure/Admin</th>
                  </tr>
                </thead>
                <tbody>
                  {modulesList.map((m) => {
                    const canView = hasPermission(m.resource, 'view');
                    const canCreate = hasPermission(m.resource, 'create');
                    const canEdit = hasPermission(m.resource, 'edit');
                    const canPublish = hasPermission(m.resource, 'publish') || hasPermission(m.resource, 'assign');
                    const canConfig = hasPermission(m.resource, 'configure') || hasPermission(m.resource, 'archive');

                    return (
                      <tr key={m.resource}>
                        <td style={{ fontWeight: 600 }}>{m.label}</td>
                        <td style={{ textAlign: 'center' }}>
                          {canView ? <Check size={16} color="var(--success)" style={{ margin: '0 auto' }} /> : <span className="text-muted">{_ts('ndash_47a744')}</span>}
                        </td>
                        <td style={{ textAlign: 'center' }}>
                          {canCreate ? <Check size={16} color="var(--success)" style={{ margin: '0 auto' }} /> : <span className="text-muted">{_ts('ndash_47a744')}</span>}
                        </td>
                        <td style={{ textAlign: 'center' }}>
                          {canEdit ? <Check size={16} color="var(--success)" style={{ margin: '0 auto' }} /> : <span className="text-muted">{_ts('ndash_47a744')}</span>}
                        </td>
                        <td style={{ textAlign: 'center' }}>
                          {canPublish ? <Check size={16} color="var(--success)" style={{ margin: '0 auto' }} /> : <span className="text-muted">{_ts('ndash_47a744')}</span>}
                        </td>
                        <td style={{ textAlign: 'center' }}>
                          {canConfig ? <Check size={16} color="var(--success)" style={{ margin: '0 auto' }} /> : <span className="text-muted">{_ts('ndash_47a744')}</span>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'simulator' && (
        <div className="card">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '20px' }}>
            <div>
              <h3 style={{ fontSize: '1.1rem', margin: 0 }}>{_ts('role_simulation_preview_6162f7')}</h3>
              <p className="text-secondary text-sm">{_ts('preview_visible_navigation_items_c083ff')}</p>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <span className="text-sm font-semibold">{_ts('simulate_role_3f0298')}</span>
              <select
                className="form-select"
                value={simRole}
                onChange={(e) => setSimRole(e.target.value as RoleName)}
                style={{ width: 'auto' }}
              >
                <option value="platform_admin">{_ts('platform_admin_151d97')}</option>
                <option value="trainer">{_ts('trainer_faculty_1c36ee')}</option>
                <option value="student">{_ts('student_learner_03cf01')}</option>
              </select>
            </div>
          </div>

          <div style={{
            background: 'var(--bg-input)',
            border: '1px solid var(--border-subtle)',
            borderRadius: 'var(--radius-lg)',
            padding: '20px',
            marginBottom: '20px'
          }}>
            <h4 style={{ fontSize: '0.95rem', marginBottom: '12px' }}>
              {_ts('accessible_navigation_menu_aef87d')}{simulatedNav.length} {_ts('items_visible_82363d')}
            </h4>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '10px' }}>
              {simulatedNav.map((item) => (
                <div
                  key={item.id}
                  style={{
                    background: 'var(--bg-card)',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: 'var(--radius-md)',
                    padding: '10px 14px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '10px'
                  }}
                >
                  <CheckCircle2 size={16} color="var(--success)" />
                  <div>
                    <div style={{ fontWeight: 600, fontSize: '0.85rem' }}>{item.label}</div>
                    <div className="text-muted text-xs">{item.path} {_ts('bull_8d0ebc')} {item.group}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'audit' && (
        <div className="card">
          <h3 style={{ fontSize: '1.1rem', marginBottom: '16px' }}>{_ts('role_policy_rbac_change_audit_lo_185a9d')}</h3>
          <div className="table-container">
            <table className="table">
              <thead>
                <tr>
                  <th>{_ts('timestamp_a3d5de')}</th>
                  <th>{_ts('actor_1cc846')}</th>
                  <th>{_ts('action_004bf6')}</th>
                  <th>{_ts('target_role_564bb7')}</th>
                  <th>{_ts('summary_290612')}</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>2026-10-15 14:22:01</td>
                  <td>{_ts('sarah_chen_admin_lms_demo_1af13a')}</td>
                  <td><span className="badge badge-active">EDIT_POLICY</span></td>
                  <td>{_ts('instructor_07f8bc')}</td>
                  <td>{_ts('granted_live_sessions_create_wit_6699c6')}</td>
                </tr>
                <tr>
                  <td>2026-10-12 09:15:30</td>
                  <td>{_ts('marcus_johnson_orgadmin_lms_demo_24b809')}</td>
                  <td><span className="badge badge-active">ASSIGN_ROLE</span></td>
                  <td>{_ts('grader_31ddad')}</td>
                  <td>{_ts('assigned_robert_vance_to_grading_c1a6c3')}</td>
                </tr>
                <tr>
                  <td>2026-10-01 11:00:00</td>
                  <td>{_ts('system_bootstrap_dd2488')}</td>
                  <td><span className="badge badge-primary">{_ts('initialize_67d008')}</span></td>
                  <td>{_ts('system_templates_f0ad89')}</td>
                  <td>{_ts('initialized_7_core_enterprise_ro_fdd3c1')}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
