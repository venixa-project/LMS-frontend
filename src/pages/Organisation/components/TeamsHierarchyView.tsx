import React, { useState } from 'react';
import { useHRMS } from '../context/OrganisationContext';
import { TeamPod } from '../types';
import {
  Network,
  Users,
  PlusCircle,
  Search,
  Filter,
  CheckCircle2,
  Clock,
  Target,
  Edit,
  X,
  Save,
  Layers,
  Sparkles,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';

export const TeamsHierarchyView: React.FC = () => {
  const { t: _ts } = useTranslation('screens');
  const { currentCompany, departments, employees, showToast } = useHRMS();

  const companyEmployees = employees.filter(
    (e) => e.companyId === currentCompany.id || e.companyId === 'comp-1'
  );

  // Teams state initialized clean from localStorage / empty state
  const [teams, setTeams] = useState<TeamPod[]>(() => {
    try {
      const stored = localStorage.getItem('venilearn_org_teams');
      if (stored) return JSON.parse(stored);
    } catch { }
    return [];
  });

  const [searchTerm, setSearchTerm] = useState('');
  const [deptFilter, setDeptFilter] = useState('All');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingTeam, setEditingTeam] = useState<TeamPod | null>(null);

  // Form State
  const [teamName, setTeamName] = useState('');
  const [teamDept, setTeamDept] = useState(departments[0]?.name || 'Engineering & Product');
  const [teamLeadId, setTeamLeadId] = useState(companyEmployees[0]?.id || '');
  const [selectedMemberIds, setSelectedMemberIds] = useState<string[]>([]);
  const [teamObjective, setTeamObjective] = useState('');
  const [teamStatus, setTeamStatus] = useState<'Active' | 'Formulating' | 'Completed'>('Active');

  const openCreateModal = () => {
    setEditingTeam(null);
    setTeamName('');
    setTeamDept(departments[0]?.name || 'Engineering & Product');
    setTeamLeadId(companyEmployees[0]?.id || '');
    setSelectedMemberIds([companyEmployees[0]?.id || '']);
    setTeamObjective('');
    setTeamStatus('Active');
    setIsModalOpen(true);
  };

  const openEditModal = (t: TeamPod) => {
    setEditingTeam(t);
    setTeamName(t.name);
    setTeamDept(t.departmentId);
    setTeamLeadId(t.leadId);
    setSelectedMemberIds(t.memberIds);
    setTeamObjective(t.objective);
    setTeamStatus(t.status);
    setIsModalOpen(true);
  };

  const toggleMemberSelection = (empId: string) => {
    setSelectedMemberIds((prev) =>
      prev.includes(empId) ? prev.filter((id) => id !== empId) : [...prev, empId]
    );
  };

  const handleSaveTeam = (e: React.FormEvent) => {
    e.preventDefault();
    if (!teamName.trim() || !teamLeadId) {
      showToast('Team Name and Team Lead are required.', 'warning');
      return;
    }

    if (editingTeam) {
      setTeams((prev) =>
        prev.map((t) =>
          t.id === editingTeam.id
            ? {
                ...t,
                name: teamName.trim(),
                departmentId: teamDept,
                leadId: teamLeadId,
                memberIds: selectedMemberIds,
                objective: teamObjective.trim(),
                status: teamStatus,
              }
            : t
        )
      );
      showToast(`Team Pod '${teamName}' updated successfully!`, 'success');
    } else {
      const newTeam: TeamPod = {
        id: `team-${Date.now()}`,
        companyId: currentCompany.id,
        name: teamName.trim(),
        departmentId: teamDept,
        leadId: teamLeadId,
        memberIds: selectedMemberIds,
        objective: teamObjective.trim(),
        status: teamStatus,
      };
      setTeams((prev) => [newTeam, ...prev]);
      showToast(`Team Pod '${newTeam.name}' activated!`, 'success');
    }

    setIsModalOpen(false);
  };

  const filteredTeams = teams.filter((t) => {
    const matchesSearch =
      !searchTerm ||
      t.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      t.objective.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesDept = deptFilter === 'All' || t.departmentId === deptFilter;
    return matchesSearch && matchesDept;
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      {/* KPI Counters */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem' }}>
        <div style={{ background: 'var(--bg-card, #ffffff)', borderRadius: '14px', border: '1px solid var(--border-subtle, #e2e8f0)', padding: '1.25rem' }}>
          <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b', display: 'block', marginBottom: '0.25rem' }}>
            {_ts('active_squads_pods_af26d8')}
          </span>
          <div style={{ fontSize: '1.5rem', fontWeight: 800, color: '#0f172a' }}>{teams.length} {_ts('teams_1fe1b6')}</div>
          <span style={{ fontSize: '0.75rem', color: 'var(--brand-blue, #2563EB)', fontWeight: 600 }}>{_ts('cross_functional_agile_units_bab04d')}</span>
        </div>

        <div style={{ background: 'var(--bg-card, #ffffff)', borderRadius: '14px', border: '1px solid var(--border-subtle, #e2e8f0)', padding: '1.25rem' }}>
          <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b', display: 'block', marginBottom: '0.25rem' }}>
            {_ts('assigned_staff_fe3c35')}
          </span>
          <div style={{ fontSize: '1.5rem', fontWeight: 800, color: 'var(--brand-blue, #2563EB)' }}>
            {new Set(teams.flatMap((t) => t.memberIds)).size} {_ts('specialists_321b06')}
          </div>
          <span style={{ fontSize: '0.75rem', color: '#64748b' }}>{_ts('allocated_across_core_projects_0a5e06')}</span>
        </div>

        <div style={{ background: 'var(--bg-card, #ffffff)', borderRadius: '14px', border: '1px solid var(--border-subtle, #e2e8f0)', padding: '1.25rem' }}>
          <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b', display: 'block', marginBottom: '0.25rem' }}>
            {_ts('organization_squads_fc300c')}
          </span>
          <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#0f172a' }}>
            {new Set(teams.map((t) => t.departmentId)).size} {_ts('departments_c8cf2b')}
          </div>
          <span style={{ fontSize: '0.75rem', color: '#64748b' }}>{_ts('functional_squad_alignments_f323dd')}</span>
        </div>
      </div>

      {/* Action and Filter Bar */}
      <div style={{ background: 'var(--bg-card, #ffffff)', borderRadius: '16px', border: '1px solid var(--border-subtle, #e2e8f0)', padding: '1.5rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem', flexWrap: 'wrap', gap: '0.75rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flex: 1, minWidth: '260px' }}>
            <div style={{ position: 'relative', width: '100%', maxWidth: '320px' }}>
              <Search size={15} style={{ position: 'absolute', left: '10px', top: '10px', color: 'var(--text-placeholder)' }} />
              <input
                type="text"
                placeholder={_ts('search_teams_objectives_d42390')}
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="lms-form-input"
                style={{ width: '100%', padding: '0.5rem 0.75rem 0.5rem 2rem', borderRadius: '8px', border: '1px solid var(--border-subtle)', fontSize: '0.825rem', background: 'var(--bg-input)', color: 'var(--text-main)' }}
              />
            </div>

            <select
              value={deptFilter}
              onChange={(e) => setDeptFilter(e.target.value)}
              className="form-select"
              style={{
                padding: '0.5rem 0.75rem',
                borderRadius: '8px',
                border: '1px solid var(--border-subtle)',
                fontSize: '0.825rem',
                background: 'var(--bg-input)',
                color: 'var(--text-main)',
              }}
            >
              <option value="All">{_ts('all_departments_148940')}</option>
              {departments.map((d) => (
                <option key={d.id} value={d.name}>{d.name}</option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={openCreateModal}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.35rem',
              padding: '0.5rem 1rem',
              borderRadius: '8px',
              border: 'none',
              background: 'var(--brand-blue, #2563EB)',
              color: '#fff',
              fontSize: '0.825rem',
              fontWeight: 700,
              cursor: 'pointer',
              boxShadow: '0 2px 4px rgba(37, 99, 235, 0.25)',
            }}
          >
            <PlusCircle size={15} /> {_ts('create_team_pod_0a7578')}
          </button>
        </div>

        {/* Card Grid of Teams */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1.25rem' }}>
          {filteredTeams.length === 0 ? (
            <div style={{
              textAlign: 'center',
              padding: '3rem 1.5rem',
              background: 'var(--bg-input)',
              border: '1.5px dashed var(--border-subtle)',
              borderRadius: '16px',
              gridColumn: '1 / -1',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
            }}>
              <Users size={36} style={{ color: 'var(--text-muted)', marginBottom: '0.75rem' }} />
              <h4 style={{ margin: '0 0 0.35rem 0', color: 'var(--text-main)', fontSize: '1rem', fontWeight: 700 }}>{_ts('no_teams_or_pods_configured_d04fdf')}</h4>
              <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: '0.825rem', maxWidth: '420px' }}>
                {_ts('organize_your_organization_into__37785e')}
              </p>
            </div>
          ) : (
            filteredTeams.map((team) => {
            const lead = companyEmployees.find((e) => e.id === team.leadId) || companyEmployees[0];
            const members = companyEmployees.filter((e) => team.memberIds.includes(e.id));

            return (
              <div
                key={team.id}
                style={{
                  background: 'var(--bg-card-subtle)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: '14px',
                  padding: '1.25rem',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  boxShadow: 'var(--shadow-sm, 0 2px 4px rgba(15, 23, 42, 0.02))',
                }}
              >
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.65rem' }}>
                    <div>
                      <h4 style={{ fontSize: '0.95rem', fontWeight: 800, color: 'var(--text-main)', margin: '0 0 0.2rem 0' }}>
                        {team.name}
                      </h4>
                      <span style={{ fontSize: '0.72rem', color: 'var(--brand-blue, #2563EB)', fontWeight: 600 }}>
                        {team.departmentId}
                      </span>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                      <span
                        style={{
                          fontSize: '0.68rem',
                          fontWeight: 700,
                          padding: '0.2rem 0.5rem',
                          borderRadius: '9999px',
                          background: team.status === 'Active' ? 'rgba(16, 185, 129, 0.15)' : 'rgba(217, 119, 6, 0.15)',
                          color: team.status === 'Active' ? '#10b981' : '#f59e0b',
                          border: team.status === 'Active' ? '1px solid rgba(16, 185, 129, 0.3)' : '1px solid rgba(217, 119, 6, 0.3)',
                        }}
                      >
                        {team.status}
                      </span>
                      <button
                        type="button"
                        onClick={() => openEditModal(team)}
                        style={{
                          background: 'var(--bg-card)',
                          border: '1px solid var(--border-subtle)',
                          borderRadius: '6px',
                          padding: '0.3rem 0.5rem',
                          color: 'var(--text-secondary)',
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                        }}
                      >
                        <Edit size={12} />
                      </button>
                    </div>
                  </div>

                  <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', lineHeight: 1.5, margin: '0 0 1rem 0' }}>
                    {team.objective}
                  </p>
                </div>

                <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '0.85rem' }}>
                  {/* Lead */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.65rem' }}>
                    <span style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--text-muted)' }}>{_ts('lead_a1710d')}</span>
                    {lead ? (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                        <img src={lead.avatar} alt={lead.firstName} style={{ width: '20px', height: '20px', borderRadius: '50%' }} />
                        <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-main)' }}>{lead.firstName} {lead.lastName}</span>
                      </div>
                    ) : (
                      <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{_ts('unassigned_3476bf')}</span>
                    )}
                  </div>

                  {/* Members */}
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <div style={{ display: 'flex', alignItems: 'center' }}>
                      {members.slice(0, 4).map((m, idx) => (
                        <img
                          key={m.id}
                          src={m.avatar}
                          alt={m.firstName}
                          title={`${m.firstName} ${m.lastName}`}
                          style={{
                            width: '26px',
                            height: '26px',
                            borderRadius: '50%',
                            border: '2px solid var(--bg-card)',
                            marginLeft: idx > 0 ? '-8px' : 0,
                          }}
                        />
                      ))}
                      {members.length > 4 && (
                        <span
                          style={{
                            width: '26px',
                            height: '26px',
                            borderRadius: '50%',
                            background: 'var(--bg-card)',
                            color: 'var(--text-secondary)',
                            fontSize: '0.68rem',
                            fontWeight: 700,
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            border: '2px solid var(--bg-card)',
                            marginLeft: '-8px',
                          }}
                        >
                          +{members.length - 4}
                        </span>
                      )}
                    </div>

                    <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 600 }}>
                      {team.memberIds.length} {_ts('squad_members_62d8de')}
                    </span>
                  </div>
                </div>
              </div>
            );
          }))}
        </div>
      </div>

      {/* MODAL: CREATE / EDIT TEAM */}
      {isModalOpen && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.6)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
            padding: '1rem',
          }}
          onClick={() => setIsModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: 'var(--bg-card)',
              borderRadius: '16px',
              maxWidth: '620px',
              width: '100%',
              maxHeight: '90vh',
              overflowY: 'auto',
              boxShadow: 'var(--shadow-xl, 0 20px 25px -5px rgba(0, 0, 0, 0.1))',
              border: '1px solid var(--border-subtle)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '1.25rem 1.5rem', borderBottom: '1px solid var(--border-subtle)' }}>
              <h3 style={{ fontSize: '1.1rem', fontWeight: 800, color: 'var(--text-main)', margin: 0 }}>
                {editingTeam ? _ts('edit_team_pod_39b2d3') : _ts('create_functional_squad_pod_aae05a')}
              </h3>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveTeam} style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1.1rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>{_ts('pod_squad_name_d2d8bd')}</label>
                <input
                  type="text"
                  required
                  placeholder={_ts('e_g_identity_architecture_pod_dee19c')}
                  value={teamName}
                  onChange={(e) => setTeamName(e.target.value)}
                  className="lms-form-input"
                  style={{ width: '100%', padding: '0.55rem', borderRadius: '8px', border: '1px solid var(--border-subtle)', fontSize: '0.85rem', background: 'var(--bg-input)', color: 'var(--text-main)' }}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>{_ts('department_alignment_53e953')}</label>
                  <select
                    value={teamDept}
                    onChange={(e) => setTeamDept(e.target.value)}
                    className="form-select"
                    style={{ width: '100%', padding: '0.55rem', borderRadius: '8px', border: '1px solid var(--border-subtle)', fontSize: '0.85rem', background: 'var(--bg-input)', color: 'var(--text-main)' }}
                  >
                    {departments.map((d) => (
                      <option key={d.id} value={d.name}>{d.name}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>{_ts('pod_status_59d9c8')}</label>
                  <select
                    value={teamStatus}
                    onChange={(e) => setTeamStatus(e.target.value as any)}
                    className="form-select"
                    style={{ width: '100%', padding: '0.55rem', borderRadius: '8px', border: '1px solid var(--border-subtle)', fontSize: '0.85rem', background: 'var(--bg-input)', color: 'var(--text-main)' }}
                  >
                    <option value="Active">{_ts('active_4d3d76')}</option>
                    <option value="Formulating">{_ts('formulating_9eca3e')}</option>
                    <option value="Completed">{_ts('completed_07ca50')}</option>
                  </select>
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>{_ts('team_technical_lead_95ba21')}</label>
                <select
                  value={teamLeadId}
                  onChange={(e) => setTeamLeadId(e.target.value)}
                  className="form-select"
                  style={{ width: '100%', padding: '0.55rem', borderRadius: '8px', border: '1px solid var(--border-subtle)', fontSize: '0.85rem', background: 'var(--bg-input)', color: 'var(--text-main)' }}
                >
                  {companyEmployees.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.firstName} {e.lastName} ({e.designationId})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>
                  {_ts('assign_squad_members_0fcaef')}{selectedMemberIds.length} {_ts('selected_c8c72a')}
                </label>
                <div style={{ maxHeight: '160px', overflowY: 'auto', border: '1px solid var(--border-subtle)', borderRadius: '8px', padding: '0.5rem', background: 'var(--bg-input)' }}>
                  {companyEmployees.map((e) => {
                    const isChecked = selectedMemberIds.includes(e.id);
                    return (
                      <label
                        key={e.id}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '0.65rem',
                          padding: '0.35rem 0.5rem',
                          borderRadius: '6px',
                          cursor: 'pointer',
                          background: isChecked ? 'rgba(5, 150, 105, 0.12)' : 'transparent',
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => toggleMemberSelection(e.id)}
                          style={{ accentColor: '#059669' }}
                        />
                        <img src={e.avatar} alt={e.firstName} style={{ width: '22px', height: '22px', borderRadius: '50%' }} />
                        <span style={{ fontSize: '0.8rem', fontWeight: isChecked ? 700 : 500, color: 'var(--text-main)' }}>
                          {e.firstName} {e.lastName}
                        </span>
                        <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginLeft: 'auto' }}>
                          {e.departmentId}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>{_ts('mission_strategic_objective_52b5a9')}</label>
                <textarea
                  rows={2}
                  placeholder={_ts('define_deliverables_milestone_ta_25e918')}
                  value={teamObjective}
                  onChange={(e) => setTeamObjective(e.target.value)}
                  className="lms-form-input"
                  style={{ width: '100%', padding: '0.55rem', borderRadius: '8px', border: '1px solid var(--border-subtle)', fontSize: '0.85rem', background: 'var(--bg-input)', color: 'var(--text-main)' }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1rem', paddingTop: '1rem', borderTop: '1px solid var(--border-subtle)' }}>
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  style={{ padding: '0.55rem 1rem', borderRadius: '8px', border: '1px solid var(--border-subtle)', background: 'var(--bg-card-subtle)', color: 'var(--text-secondary)', fontSize: '0.85rem', cursor: 'pointer' }}
                >
                  {_ts('cancel_ea4788')}
                </button>
                <button
                  type="submit"
                  style={{ padding: '0.55rem 1.25rem', borderRadius: '8px', border: 'none', background: 'var(--brand-blue, #2563EB)', color: '#fff', fontSize: '0.85rem', fontWeight: 700, cursor: 'pointer', boxShadow: '0 2px 4px rgba(37, 99, 235, 0.25)' }}
                >
                  {editingTeam ? _ts('save_pod_settings_ead869') : _ts('create_squad_pod_8c0b38')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
