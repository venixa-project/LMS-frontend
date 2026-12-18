import React, { useState } from 'react';
import { useHRMS } from '../context/OrganisationContext';
import { useAuthStore } from '../../../lib/store';
import { Branch } from '../types';
import {
  sanitizePhoneInput,
  isValidPhone,
  isValidEmail,
  isValidPostalCode,
  sanitizeUpperCode,
} from '../../../lib/validation';
import { HeadquartersSelectorModal } from './HeadquartersSelectorModal';
import {
  MapPin,
  Building2,
  PlusCircle,
  Search,
  Filter,
  CheckCircle2,
  Clock,
  Edit,
  Trash2,
  X,
  Save,
  Phone,
  Mail,
  Users,
  AlertTriangle,
  Building,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';

export const BranchesManagementView: React.FC = () => {
  const { t: _ts } = useTranslation('screens');
  const { currentCompany, branches, setBranches, setHeadquartersBranch, showToast } = useHRMS();
  const { user } = useAuthStore();
  const isAdmin = true; // Authorized Admin scope

  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingBranch, setEditingBranch] = useState<Branch | null>(null);

  // Dedicated HQ Change / Confirmation states
  const [isHqSelectorModalOpen, setIsHqSelectorModalOpen] = useState(false);
  const [confirmHqBranch, setConfirmHqBranch] = useState<Branch | null>(null);

  // Form State for Add / Edit Branch
  const [formName, setFormName] = useState('');
  const [formCode, setFormCode] = useState('');
  const [formCity, setFormCity] = useState('');
  const [formState, setFormState] = useState('');
  const [formCountry, setFormCountry] = useState('India');
  const [formAddress, setFormAddress] = useState('');
  const [formPostalCode, setFormPostalCode] = useState('');
  const [formTimezone, setFormTimezone] = useState('Asia/Kolkata (IST)');
  const [formIsHQ, setFormIsHQ] = useState(false);
  const [formCapacity, setFormCapacity] = useState(100);
  const [formStatus, setFormStatus] = useState<'Operational' | 'Planned' | 'Inactive'>('Operational');
  const [formPhone, setFormPhone] = useState('');
  const [formEmail, setFormEmail] = useState('');

  const openAddModal = () => {
    setEditingBranch(null);
    setFormName('');
    setFormCode(`BR-${Math.floor(10 + Math.random() * 90)}`);
    setFormCity('');
    setFormState('');
    setFormCountry('India');
    setFormAddress('');
    setFormPostalCode('');
    setFormTimezone('Asia/Kolkata (IST)');
    setFormIsHQ(false);
    setFormCapacity(100);
    setFormStatus('Operational');
    setFormPhone('');
    setFormEmail('');
    setIsModalOpen(true);
  };

  const openEditModal = (b: Branch) => {
    setEditingBranch(b);
    setFormName(b.name);
    setFormCode(b.code);
    setFormCity(b.city);
    setFormState(b.state || '');
    setFormCountry(b.country);
    setFormAddress(b.address || '');
    setFormPostalCode(b.postalCode || '');
    setFormTimezone(b.timezone || 'Asia/Kolkata (IST)');
    setFormIsHQ(b.isHeadquarters);
    setFormCapacity(b.capacity || 100);
    setFormStatus(b.status || 'Operational');
    setFormPhone(b.phone || '');
    setFormEmail(b.email || '');
    setIsModalOpen(true);
  };

  const handleSaveBranch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim() || !formCode.trim() || !formCity.trim()) {
      showToast('Branch Name, Code, and City are required.', 'warning');
      return;
    }
    if (formPhone.trim() && !isValidPhone(formPhone)) {
      showToast('Enter a valid branch phone number (7-15 digits, no letters).', 'warning');
      return;
    }
    if (formEmail.trim() && !isValidEmail(formEmail)) {
      showToast('Enter a valid branch email address.', 'warning');
      return;
    }
    if (formPostalCode.trim() && !isValidPostalCode(formPostalCode)) {
      showToast('Enter a valid postal code.', 'warning');
      return;
    }

    if (editingBranch) {
      const updated = branches.map((b) =>
        b.id === editingBranch.id
          ? {
              ...b,
              name: formName.trim(),
              code: formCode.trim().toUpperCase(),
              city: formCity.trim(),
              state: formState.trim() || undefined,
              country: formCountry.trim(),
              address: formAddress.trim() || undefined,
              postalCode: formPostalCode.trim() || undefined,
              timezone: formTimezone,
              isHeadquarters: formIsHQ,
              capacity: formCapacity,
              status: formStatus,
              phone: formPhone.trim() || undefined,
              email: formEmail.trim() || undefined,
            }
          : formIsHQ ? { ...b, isHeadquarters: false } : b
      );
      setBranches(updated);
      showToast(`Branch '${formName}' updated successfully!`, 'success');
    } else {
      const newBranch: Branch = {
        id: `br-${Date.now()}`,
        companyId: currentCompany.id,
        name: formName.trim(),
        code: formCode.trim().toUpperCase(),
        city: formCity.trim(),
        state: formState.trim() || undefined,
        country: formCountry.trim(),
        address: formAddress.trim() || undefined,
        postalCode: formPostalCode.trim() || undefined,
        timezone: formTimezone,
        isHeadquarters: formIsHQ,
        capacity: formCapacity,
        status: formStatus,
        phone: formPhone.trim() || undefined,
        email: formEmail.trim() || undefined,
      };

      const updated = [
        newBranch,
        ...(formIsHQ ? branches.map((b) => ({ ...b, isHeadquarters: false })) : branches),
      ];
      setBranches(updated);
      showToast(`Branch '${newBranch.name}' onboarded successfully!`, 'success');
    }

    setIsModalOpen(false);
  };

  // Direct confirmation of HQ designation
  const handleConfirmSetHq = () => {
    if (!confirmHqBranch) return;
    setHeadquartersBranch(confirmHqBranch.id);
    setConfirmHqBranch(null);
  };

  const filteredBranches = branches.filter((b) => {
    const q = searchTerm.toLowerCase().trim();
    const matchesSearch =
      !searchTerm ||
      b.name.toLowerCase().includes(q) ||
      b.code.toLowerCase().includes(q) ||
      b.city.toLowerCase().includes(q) ||
      (b.state && b.state.toLowerCase().includes(q)) ||
      b.country.toLowerCase().includes(q) ||
      (b.address && b.address.toLowerCase().includes(q));

    const matchesStatus = statusFilter === 'All' || b.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const hqBranch = branches.find((b) => b.isHeadquarters) || null;
  const totalCapacity = branches.reduce((acc, curr) => acc + (curr.capacity || 100), 0);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      {/* Header and KPI cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem' }}>
        <div style={{ background: 'var(--bg-card)', borderRadius: '14px', border: '1px solid var(--border-subtle)', padding: '1.25rem', boxShadow: 'var(--shadow-sm)' }}>
          <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: '0.25rem' }}>
            {_ts('total_branches_5e53b2')}
          </span>
          <div style={{ fontSize: '1.5rem', fontWeight: 800, color: 'var(--text-main)' }}>{branches.length} {_ts('locations_eebd33')}</div>
          <span style={{ fontSize: '0.75rem', color: 'var(--brand-blue)', fontWeight: 600 }}>{_ts('active_enterprise_footprint_91e096')}</span>
        </div>

        {/* HEADQUARTERS KPI CARD */}
        <div style={{ background: 'var(--bg-card)', borderRadius: '14px', border: '1px solid var(--border-subtle)', padding: '1.25rem', position: 'relative', boxShadow: 'var(--shadow-sm)' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.25rem' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)' }}>
              {_ts('headquarters_1e081a')}
            </span>
            {hqBranch && (
              <span
                style={{
                  fontSize: '0.65rem',
                  fontWeight: 800,
                  padding: '0.1rem 0.4rem',
                  borderRadius: '4px',
                  background: 'rgba(217, 119, 6, 0.12)',
                  color: '#d97706',
                  border: '1px solid rgba(217, 119, 6, 0.25)',
                }}
              >
                {_ts('hq_8fe49a')}
              </span>
            )}
          </div>

          <div style={{ fontSize: '1.2rem', fontWeight: 800, color: 'var(--text-main)' }}>
            {hqBranch ? hqBranch.city : _ts('not_designated_05625e')}
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {hqBranch ? `${hqBranch.name} (${hqBranch.code})` : _ts('designate_a_location_below_dc454f')}
          </div>

          {isAdmin && (
            <button
              type="button"
              onClick={() => setIsHqSelectorModalOpen(true)}
              style={{
                marginTop: '0.65rem',
                padding: '0.3rem 0.65rem',
                borderRadius: '6px',
                border: '1px solid var(--border-subtle)',
                background: 'var(--bg-card-subtle)',
                color: 'var(--text-main)',
                fontSize: '0.72rem',
                fontWeight: 700,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.3rem',
              }}
            >
              <Building2 size={11} color="#d97706" /> {_ts('change_headquarters_9a7584')}
            </button>
          )}
        </div>

        <div style={{ background: 'var(--bg-card)', borderRadius: '14px', border: '1px solid var(--border-subtle)', padding: '1.25rem', boxShadow: 'var(--shadow-sm)' }}>
          <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: '0.25rem' }}>
            {_ts('seating_capacity_9f4758')}
          </span>
          <div style={{ fontSize: '1.5rem', fontWeight: 800, color: 'var(--brand-blue)' }}>{totalCapacity.toLocaleString()} {_ts('desks_8e151e')}</div>
          <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{_ts('across_all_operating_facilities_21a1f0')}</span>
        </div>
      </div>

      {/* Main Table Card */}
      <div style={{ background: 'var(--bg-card)', borderRadius: '16px', border: '1px solid var(--border-subtle)', padding: '1.5rem', boxShadow: 'var(--shadow-sm)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', flexWrap: 'wrap', gap: '0.75rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flex: 1, minWidth: '260px' }}>
            <div style={{ position: 'relative', width: '100%', maxWidth: '340px' }}>
              <Search size={15} style={{ position: 'absolute', left: '10px', top: '10px', color: 'var(--text-placeholder)' }} />
              <input
                type="text"
                placeholder={_ts('search_branches_by_name_city_cod_eec0a7')}
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="lms-form-input"
                style={{ paddingLeft: '2.25rem' }}
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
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
              <option value="All">{_ts('all_statuses_a775fc')}</option>
              <option value="Operational">{_ts('operational_431acc')}</option>
              <option value="Planned">{_ts('planned_4dc96e')}</option>
              <option value="Inactive">{_ts('inactive_3cab03')}</option>
            </select>
          </div>

          <button
            type="button"
            onClick={openAddModal}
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
            <PlusCircle size={15} /> {_ts('add_office_branch_3828d1')}
          </button>
        </div>

        <div className="dept-table-container">
          <table className="dept-table">
            <thead>
              <tr>
                <th style={{ padding: '0.75rem 1rem' }}>{_ts('branch_code_23f442')}</th>
                <th style={{ padding: '0.75rem 1rem' }}>{_ts('location_71233d')}</th>
                <th style={{ padding: '0.75rem 1rem' }}>{_ts('address_2664f0')}</th>
                <th style={{ padding: '0.75rem 1rem' }}>{_ts('timezone_e86598')}</th>
                <th style={{ padding: '0.75rem 1rem' }}>{_ts('capacity_5b3bc9')}</th>
                <th style={{ padding: '0.75rem 1rem' }}>{_ts('status_5f241c')}</th>
                <th style={{ padding: '0.75rem 1rem', textAlign: 'right' }}>{_ts('actions_ff5222')}</th>
              </tr>
            </thead>
            <tbody>
              {filteredBranches.map((branch) => {
                const isHq = branch.isHeadquarters;
                const isInactive = branch.status === 'Inactive';

                return (
                  <tr key={branch.id} className="dept-row-main" style={{ background: isHq ? 'rgba(217, 119, 6, 0.08)' : undefined }}>
                    <td style={{ padding: '0.85rem 1rem' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        <Building2 size={16} color={isHq ? '#d97706' : _ts('var_brand_blue_2563eb_89bec3')} />
                        <div>
                          <div style={{ fontWeight: 700, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                            <span>{branch.name}</span>
                            {isHq && (
                              <span
                                style={{
                                  fontSize: '0.68rem',
                                  fontWeight: 800,
                                  padding: '0.15rem 0.45rem',
                                  borderRadius: '4px',
                                  background: 'rgba(217, 119, 6, 0.15)',
                                  color: '#f59e0b',
                                  border: '1px solid rgba(217, 119, 6, 0.3)',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '2px',
                                }}
                              >
                                {_ts('hq_8fe49a')}
                              </span>
                            )}
                          </div>
                          <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontFamily: 'monospace' }}>{branch.code}</span>
                        </div>
                      </div>
                    </td>
                    <td style={{ padding: '0.85rem 1rem' }}>
                      <div style={{ fontWeight: 600, color: 'var(--text-main)' }}>
                        {branch.city}, {branch.country}
                      </div>
                      {branch.state && <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{branch.state}</div>}
                    </td>
                    <td style={{ padding: '0.85rem 1rem', maxWidth: '240px', color: 'var(--text-secondary)' }}>
                      {branch.address || '—'}
                    </td>
                    <td style={{ padding: '0.85rem 1rem', color: 'var(--text-secondary)' }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                        <Clock size={13} color="var(--text-muted)" />
                        {branch.timezone?.split(' ')[0] || 'Asia/Kolkata'}
                      </span>
                    </td>
                    <td style={{ padding: '0.85rem 1rem' }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', fontWeight: 600, color: 'var(--text-main)' }}>
                        <Users size={13} color="var(--text-muted)" />
                        {branch.capacity || 100} {_ts('desks_8e151e')}
                      </span>
                    </td>
                    <td style={{ padding: '0.85rem 1rem' }}>
                      <span
                        style={{
                          fontSize: '0.72rem',
                          fontWeight: 700,
                          padding: '0.2rem 0.55rem',
                          borderRadius: '9999px',
                          background:
                            branch.status === 'Operational'
                              ? '#dcfce7'
                              : branch.status === 'Planned'
                              ? '#e0e7ff'
                              : '#f1f5f9',
                          color:
                            branch.status === 'Operational'
                              ? '#15803d'
                              : branch.status === 'Planned'
                              ? '#4338ca'
                              : '#64748b',
                        }}
                      >
                        {branch.status || 'Operational'}
                      </span>
                    </td>
                    <td style={{ padding: '0.85rem 1rem', textAlign: 'right' }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '0.5rem' }}>
                        {/* HQ Action Controls */}
                        {isHq ? (
                          <span
                            style={{
                              fontSize: '0.7rem',
                              fontWeight: 800,
                              padding: '0.25rem 0.55rem',
                              borderRadius: '6px',
                              background: '#fef3c7',
                              color: '#b45309',
                              border: '1px solid #fde68a',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '3px',
                            }}
                          >
                            <CheckCircle2 size={12} /> {_ts('current_hq_7d8455')}
                          </span>
                        ) : isInactive ? (
                          <span style={{ fontSize: '0.7rem', color: '#94a3b8' }}>{_ts('inactive_ineligible_68a38e')}</span>
                        ) : (
                          isAdmin && (
                            <button
                              type="button"
                              onClick={() => setConfirmHqBranch(branch)}
                              style={{
                                padding: '0.35rem 0.7rem',
                                borderRadius: '6px',
                                border: '1px solid rgba(217, 119, 6, 0.35)',
                                background: 'rgba(217, 119, 6, 0.12)',
                                color: '#d97706',
                                fontSize: '0.72rem',
                                fontWeight: 700,
                                cursor: 'pointer',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '0.25rem',
                                transition: 'all 0.15s ease',
                              }}
                              title={`Set ${branch.name} as primary company Headquarters`}
                            >
                              <Building2 size={12} /> {_ts('set_as_hq_51c897')}
                            </button>
                          )
                        )}

                        <button
                          type="button"
                          onClick={() => openEditModal(branch)}
                          style={{
                            padding: '0.35rem 0.75rem',
                            borderRadius: '6px',
                            border: '1px solid var(--border-subtle)',
                            background: 'var(--bg-card-subtle)',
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
                      </div>
                    </td>
                  </tr>
                );
              })}

              {filteredBranches.length === 0 && (
                <tr>
                  <td colSpan={7} style={{ textAlign: 'center', padding: '2.5rem 1rem', color: 'var(--text-muted)' }}>
                    <Building size={28} style={{ margin: '0 auto 0.5rem', opacity: 0.4 }} />
                    <div style={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--text-main)' }}>
                      {branches.length === 0 ? _ts('no_office_branch_locations_creat_79d6dc') : _ts('no_matching_locations_found_eadf72')}
                    </div>
                    <p style={{ margin: '0.25rem 0 0.8rem', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                      {branches.length === 0
                        ? _ts('click_add_office_branch_above_to_9cffd9')
                        : _ts('try_searching_by_a_different_nam_3d4c2a')}
                    </p>
                    {branches.length === 0 && (
                      <button
                        type="button"
                        onClick={openAddModal}
                        style={{
                          padding: '0.4rem 0.85rem',
                          borderRadius: '6px',
                          border: 'none',
                          background: '#059669',
                          color: '#fff',
                          fontSize: '0.75rem',
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        {_ts('add_first_location_48bfa7')}
                      </button>
                    )}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Confirmation Dialog Modal for In-Table "Set as Headquarters" */}
      {confirmHqBranch && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.6)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 9999,
            padding: '1rem',
          }}
        >
          <div
            style={{
              background: 'var(--bg-card)',
              borderRadius: '16px',
              padding: '1.5rem',
              maxWidth: '480px',
              width: '100%',
              boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.2)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1rem' }}>
              <div
                style={{
                  width: '40px',
                  height: '40px',
                  borderRadius: '50%',
                  background: 'rgba(217, 119, 6, 0.15)',
                  color: '#d97706',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <Building2 size={20} />
              </div>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800, color: 'var(--text-main)' }}>
                  {_ts('confirm_headquarters_designation_202e4d')}
                </h3>
                <p style={{ margin: '0.15rem 0 0', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                  {_ts('update_primary_operating_office__66e797')}
                </p>
              </div>
            </div>

            <div
              style={{
                background: 'var(--bg-card-subtle)',
                borderRadius: '10px',
                border: '1px solid var(--border-subtle)',
                padding: '0.85rem 1rem',
                marginBottom: '1rem',
                fontSize: '0.8rem',
              }}
            >
              <div style={{ marginBottom: '0.4rem' }}>
                <span className="text-muted" style={{ fontSize: '0.72rem', textTransform: 'uppercase', fontWeight: 700, color: 'var(--text-muted)' }}>
                  {_ts('new_headquarters_location_1282ed')}
                </span>
                <div style={{ fontWeight: 800, color: 'var(--text-main)', fontSize: '0.95rem' }}>
                  {confirmHqBranch.name} ({confirmHqBranch.code})
                </div>
                <div style={{ color: 'var(--text-secondary)' }}>
                  {confirmHqBranch.address || 'Standard Address'}, {confirmHqBranch.city}, {confirmHqBranch.state ? `${confirmHqBranch.state}, ` : ''}{confirmHqBranch.country}
                </div>
              </div>

              {hqBranch && (
                <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '0.4rem', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                  {_ts('previous_hq_895a86')}{hqBranch.name}{_ts('will_remain_an_active_operationa_facbb9')}
                </div>
              )}
            </div>

            <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', lineHeight: 1.4, margin: '0 0 1.25rem' }}>
              {_ts('this_will_designate_this_branch__fb497b')}
            </p>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem' }}>
              <button
                type="button"
                onClick={() => setConfirmHqBranch(null)}
                style={{
                  padding: '0.5rem 1rem',
                  borderRadius: '8px',
                  border: '1px solid var(--border-subtle)',
                  background: 'var(--bg-card-subtle)',
                  color: 'var(--text-secondary)',
                  fontSize: '0.8rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                {_ts('cancel_ea4788')}
              </button>
              <button
                type="button"
                onClick={handleConfirmSetHq}
                style={{
                  padding: '0.5rem 1.15rem',
                  borderRadius: '8px',
                  border: 'none',
                  background: '#059669',
                  color: '#fff',
                  fontSize: '0.8rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                {_ts('confirm_designate_hq_c11de7')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Headquarters Selector Modal */}
      <HeadquartersSelectorModal
        isOpen={isHqSelectorModalOpen}
        onClose={() => setIsHqSelectorModalOpen(false)}
      />

      {/* Add / Edit Branch Modal */}
      {isModalOpen && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.6)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 9999,
            padding: '1rem',
          }}
        >
          <div
            style={{
              background: 'var(--bg-card)',
              borderRadius: '16px',
              maxWidth: '560px',
              width: '100%',
              maxHeight: '90vh',
              overflowY: 'auto',
              boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            <div
              style={{
                padding: '1.25rem 1.5rem',
                borderBottom: '1px solid var(--border-subtle)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800, color: 'var(--text-main)' }}>
                {editingBranch ? _ts('edit_office_branch_666690') : _ts('add_new_office_branch_b384f3')}
              </h3>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--text-muted)' }}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveBranch} style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>
                  {_ts('branch_name_ade0fc')}
                </label>
                <input
                  type="text"
                  required
                  placeholder={_ts('e_g_bangalore_tech_center_2eeeff')}
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  className="lms-form-input"
                  style={{ width: '100%', padding: '0.55rem 0.75rem', borderRadius: '8px', border: '1px solid var(--border-subtle)', fontSize: '0.85rem', background: 'var(--bg-input)', color: 'var(--text-main)' }}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>
                    {_ts('branch_code_02d6bf')}
                  </label>
                  <input
                    type="text"
                    required
                    placeholder={_ts('e_g_blr_01_77a5ab')}
                    value={formCode}
                    onChange={(e) => setFormCode(sanitizeUpperCode(e.target.value, true))}
                    className="lms-form-input"
                    style={{ width: '100%', padding: '0.55rem 0.75rem', borderRadius: '8px', border: '1px solid var(--border-subtle)', fontSize: '0.85rem', background: 'var(--bg-input)', color: 'var(--text-main)' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>
                    {_ts('status_ec53a8')}
                  </label>
                  <select
                    value={formStatus}
                    onChange={(e) => setFormStatus(e.target.value as any)}
                    className="form-select"
                    style={{ width: '100%', padding: '0.55rem 0.75rem', borderRadius: '8px', border: '1px solid var(--border-subtle)', fontSize: '0.85rem', background: 'var(--bg-input)', color: 'var(--text-main)' }}
                  >
                    <option value="Operational">{_ts('operational_431acc')}</option>
                    <option value="Planned">{_ts('planned_4dc96e')}</option>
                    <option value="Inactive">{_ts('inactive_3cab03')}</option>
                  </select>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>
                    {_ts('city_c05439')}
                  </label>
                  <input
                    type="text"
                    required
                    placeholder={_ts('e_g_bengaluru_613295')}
                    value={formCity}
                    onChange={(e) => setFormCity(e.target.value)}
                    className="lms-form-input"
                    style={{ width: '100%', padding: '0.55rem 0.75rem', borderRadius: '8px', border: '1px solid var(--border-subtle)', fontSize: '0.85rem', background: 'var(--bg-input)', color: 'var(--text-main)' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>
                    {_ts('state_region_169a6f')}
                  </label>
                  <input
                    type="text"
                    placeholder={_ts('e_g_karnataka_6c92e9')}
                    value={formState}
                    onChange={(e) => setFormState(e.target.value)}
                    className="lms-form-input"
                    style={{ width: '100%', padding: '0.55rem 0.75rem', borderRadius: '8px', border: '1px solid var(--border-subtle)', fontSize: '0.85rem', background: 'var(--bg-input)', color: 'var(--text-main)' }}
                  />
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>
                  {_ts('street_address_aaff97')}
                </label>
                <input
                  type="text"
                  placeholder={_ts('e_g_outer_ring_road_bellandur_4defb4')}
                  value={formAddress}
                  onChange={(e) => setFormAddress(e.target.value)}
                  className="lms-form-input"
                  style={{ width: '100%', padding: '0.55rem 0.75rem', borderRadius: '8px', border: '1px solid var(--border-subtle)', fontSize: '0.85rem', background: 'var(--bg-input)', color: 'var(--text-main)' }}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>
                    {_ts('country_59716c')}
                  </label>
                  <input
                    type="text"
                    value={formCountry}
                    onChange={(e) => setFormCountry(e.target.value)}
                    className="lms-form-input"
                    style={{ width: '100%', padding: '0.55rem 0.75rem', borderRadius: '8px', border: '1px solid var(--border-subtle)', fontSize: '0.85rem', background: 'var(--bg-input)', color: 'var(--text-main)' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>
                    {_ts('postal_code_25f754')}
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. 560103"
                    value={formPostalCode}
                    onChange={(e) => setFormPostalCode(e.target.value)}
                    className="lms-form-input"
                    style={{ width: '100%', padding: '0.55rem 0.75rem', borderRadius: '8px', border: '1px solid var(--border-subtle)', fontSize: '0.85rem', background: 'var(--bg-input)', color: 'var(--text-main)' }}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>
                    {_ts('seating_capacity_621d98')}
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={formCapacity}
                    onChange={(e) => setFormCapacity(parseInt(e.target.value) || 50)}
                    className="lms-form-input"
                    style={{ width: '100%', padding: '0.55rem 0.75rem', borderRadius: '8px', border: '1px solid var(--border-subtle)', fontSize: '0.85rem', background: 'var(--bg-input)', color: 'var(--text-main)' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>
                    {_ts('timezone_236df5')}
                  </label>
                  <input
                    type="text"
                    value={formTimezone}
                    onChange={(e) => setFormTimezone(e.target.value)}
                    className="lms-form-input"
                    style={{ width: '100%', padding: '0.55rem 0.75rem', borderRadius: '8px', border: '1px solid var(--border-subtle)', fontSize: '0.85rem', background: 'var(--bg-input)', color: 'var(--text-main)' }}
                  />
                </div>
              </div>

              {/* Designate as HQ Checkbox */}
              <div style={{ padding: '0.75rem', background: 'var(--bg-card-subtle)', borderRadius: '8px', border: '1px solid var(--border-subtle)' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', fontSize: '0.825rem', fontWeight: 600, color: 'var(--text-main)' }}>
                  <input
                    type="checkbox"
                    checked={formIsHQ}
                    onChange={(e) => setFormIsHQ(e.target.checked)}
                    style={{ accentColor: 'var(--brand-blue, #2563EB)', width: '16px', height: '16px' }}
                  />
                  <span>{_ts('designate_as_company_headquarter_9f9bfa')}</span>
                </label>
                <p style={{ margin: '0.25rem 0 0 1.5rem', fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                  {_ts('setting_this_location_as_headqua_4e3676')}
                </p>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '0.5rem' }}>
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  style={{
                    padding: '0.5rem 1rem',
                    borderRadius: '8px',
                    border: '1px solid var(--border-subtle)',
                    background: 'var(--bg-card-subtle)',
                    color: 'var(--text-secondary)',
                    fontSize: '0.825rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  {_ts('cancel_ea4788')}
                </button>
                <button
                  type="submit"
                  style={{
                    padding: '0.5rem 1.25rem',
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
                  {editingBranch ? _ts('update_branch_1875a2') : _ts('add_branch_dbfca7')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
