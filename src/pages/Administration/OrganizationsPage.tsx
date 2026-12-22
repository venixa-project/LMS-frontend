import React, { useState } from 'react';

import { Organization } from '../../types';
import { StructureTenantsNav } from '../../components/StructureTenantsNav';
import { ConfirmationModal } from '../../components/ConfirmationModal';
import {
  Building2, Plus, Search, Edit2, Archive, Globe, Clock,
  Users, CheckCircle2, X, ExternalLink, Settings
} from 'lucide-react';
import { useTranslation } from 'react-i18next';

export const OrganizationsPage: React.FC = () => {
  const { t: _ts } = useTranslation('screens');
  const [orgs, setOrgs] = useState<Organization[]>([]);
  const [search, setSearch] = useState('');
  const [selectedOrg, setSelectedOrg] = useState<Organization | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isEditing, setIsEditing] = useState(false);

  // Form states
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [timezone, setTimezone] = useState('America/New_York');
  const [locale, setLocale] = useState('en-US');

  const filteredOrgs = orgs.filter((o) =>
    o.name.toLowerCase().includes(search.toLowerCase()) ||
    o.slug.toLowerCase().includes(search.toLowerCase())
  );

  const handleOpenCreate = () => {
    setIsEditing(false);
    setName('');
    setSlug('');
    setContactEmail('');
    setTimezone('America/New_York');
    setLocale('en-US');
    setIsModalOpen(true);
  };

  const handleOpenEdit = (org: Organization) => {
    setIsEditing(true);
    setSelectedOrg(org);
    setName(org.name);
    setSlug(org.slug);
    setContactEmail(org.contactEmail);
    setTimezone(org.timezone);
    setLocale(org.locale);
    setIsModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (isEditing && selectedOrg) {
      setOrgs(orgs.map((o) => o.id === selectedOrg.id ? {
        ...o, name, slug, contactEmail, timezone, locale, updatedAt: new Date().toISOString()
      } : o));
    } else {
      const newOrg: Organization = {
        id: `org-${Date.now()}`,
        name,
        slug,
        contactEmail,
        timezone,
        locale,
        status: 'active',
        settings: { gamification: true, proctoring: true, aiAssistant: true },
        userCount: 1,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
      setOrgs([newOrg, ...orgs]);
    }
    setIsModalOpen(false);
  };

  const [archiveOrgId, setArchiveOrgId] = useState<string | null>(null);

  const handleArchive = (id: string) => {
    setArchiveOrgId(id);
  };

  return (
    <div>
      <StructureTenantsNav />

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '24px' }}>
        <div>
          <h1 style={{ fontSize: '1.75rem', marginBottom: '4px' }}>{_ts('multi_tenant_organizations_a88e06')}</h1>
          <p className="text-secondary text-sm">{_ts('platform_admin_tenant_management_bdd915')}</p>
        </div>
        <button className="btn btn-primary" onClick={handleOpenCreate}>
          <Plus size={16} /> {_ts('add_organization_8fb3a9')}
        </button>
      </div>

      {/* Filter / Search Bar */}
      <div className="card" style={{ padding: '16px', marginBottom: '20px' }}>
        <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
          <div style={{ position: 'relative', flex: 1 }}>
            <Search size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
            <input
              type="text"
              placeholder={_ts('search_organizations_by_name_or__dcf71a')}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="form-input"
              style={{ paddingLeft: '38px' }}
            />
          </div>
          <span className="text-muted text-xs font-semibold">{filteredOrgs.length} {_ts('organizations_fe8d31')}</span>
        </div>
      </div>

      {/* Organizations Table */}
      <div className="table-container">
        <table className="table">
          <thead>
            <tr>
              <th>{_ts('organization_name_c1ca92')}</th>
              <th>{_ts('tenant_code_slug_18a7b4')}</th>
              <th>{_ts('contact_email_3c2292')}</th>
              <th>{_ts('locale_timezone_306b14')}</th>
              <th>{_ts('total_users_719412')}</th>
              <th>{_ts('status_ec53a8')}</th>
              <th>{_ts('actions_06df33')}</th>
            </tr>
          </thead>
          <tbody>
            {filteredOrgs.map((org) => (
              <tr key={org.id}>
                <td>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <div style={{
                      width: '36px',
                      height: '36px',
                      borderRadius: '8px',
                      background: 'var(--primary-light)',
                      color: 'var(--primary)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontWeight: 700
                    }}>
                      <Building2 size={18} />
                    </div>
                    <div>
                      <div style={{ fontWeight: 600 }}>{org.name}</div>
                      <div className="text-muted text-xs">{_ts('created_5cf56e')} {new Date(org.createdAt).toLocaleDateString()}</div>
                    </div>
                  </div>
                </td>
                <td>
                  <code style={{ background: 'var(--bg-input)', padding: '2px 6px', borderRadius: '4px', fontSize: '0.8rem' }}>
                    {org.slug}
                  </code>
                </td>
                <td>{org.contactEmail}</td>
                <td>
                  <div className="text-sm">{org.locale}</div>
                  <div className="text-muted text-xs">{org.timezone}</div>
                </td>
                <td>
                  <span style={{ fontWeight: 600 }}>{org.userCount.toLocaleString()}</span> {_ts('users_9bc65c')}
                </td>
                <td>
                  <span className={`badge badge-${org.status}`}>{org.status}</span>
                </td>
                <td>
                  <div style={{ display: 'flex', gap: '6px' }}>
                    <button
                      className="btn btn-secondary btn-sm"
                      onClick={() => handleOpenEdit(org)}
                      title={_ts('edit_organization_profile_807f44')}
                    >
                      <Edit2 size={14} />
                    </button>
                    {org.status !== 'archived' && (
                      <button
                        className="btn btn-secondary btn-sm"
                        onClick={() => handleArchive(org.id)}
                        style={{ color: 'var(--danger)' }}
                        title={_ts('archive_tenant_c507ce')}
                      >
                        <Archive size={14} />
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Create / Edit Modal */}
      {isModalOpen && (
        <div className="modal-overlay" onClick={() => setIsModalOpen(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 style={{ fontSize: '1.1rem', margin: 0 }}>
                {isEditing ? _ts('edit_organization_e62cdb') : _ts('create_new_tenant_organization_68b09b')}
              </h3>
              <button onClick={() => setIsModalOpen(false)} style={{ color: 'var(--text-muted)' }}>
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSave}>
              <div className="modal-body">
                <div className="form-group">
                  <label className="form-label">{_ts('organization_name_c1ca92')} <span className="required">*</span></label>
                  <input
                    type="text"
                    required
                    placeholder={_ts('e_g_apex_global_academy_200f26')}
                    className="form-input"
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value);
                      if (!isEditing) {
                        setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9]/g, '-').replace(/-+/g, '-'));
                      }
                    }}
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">{_ts('tenant_slug_domain_identifier_7d66b6')} <span className="required">*</span></label>
                  <input
                    type="text"
                    required
                    placeholder={_ts('e_g_apex_academy_c4f8d6')}
                    className="form-input"
                    value={slug}
                    onChange={(e) => setSlug(e.target.value)}
                  />
                  <span className="form-helper">{_ts('used_for_dedicated_tenant_isolat_ec9471')}</span>
                </div>

                <div className="form-group">
                  <label className="form-label">{_ts('contact_email_3c2292')} <span className="required">*</span></label>
                  <input
                    type="email"
                    required
                    placeholder={_ts('admin_organization_com_9730b6')}
                    className="form-input"
                    value={contactEmail}
                    onChange={(e) => setContactEmail(e.target.value)}
                  />
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                  <div className="form-group">
                    <label className="form-label">{_ts('default_locale_6bb722')}</label>
                    <select className="form-select" value={locale} onChange={(e) => setLocale(e.target.value)}>
                      <option value="en-US">{_ts('english_us_cbe249')}</option>
                      <option value="en-GB">{_ts('english_uk_2c2994')}</option>
                      <option value="es-ES">{_ts('spanish_cb5480')}</option>
                      <option value="fr-FR">{_ts('french_ad225f')}</option>
                    </select>
                  </div>
                  <div className="form-group">
                    <label className="form-label">{_ts('timezone_236df5')}</label>
                    <select className="form-select" value={timezone} onChange={(e) => setTimezone(e.target.value)}>
                      <option value="America/New_York">America/New_York</option>
                      <option value="America/Chicago">America/Chicago</option>
                      <option value="America/Los_Angeles">America/Los_Angeles</option>
                      <option value="Europe/London">Europe/London</option>
                      <option value="Asia/Kolkata">Asia/Kolkata</option>
                    </select>
                  </div>
                </div>
              </div>

              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setIsModalOpen(false)}>
                  {_ts('cancel_ea4788')}
                </button>
                <button type="submit" className="btn btn-primary">
                  {isEditing ? _ts('save_changes_f5d604') : _ts('create_organization_dc175a')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Archive Organization Confirmation Modal */}
      <ConfirmationModal
        isOpen={Boolean(archiveOrgId)}
        title={_ts('archive_organization_1d4701')}
        message={_ts('are_you_sure_you_want_to_archive_12e956')}
        confirmLabel="Archive"
        cancelLabel="Cancel"
        isDestructive={true}
        onConfirm={() => {
          if (archiveOrgId) {
            setOrgs(orgs.map((o) => o.id === archiveOrgId ? { ...o, status: 'archived' } : o));
            setArchiveOrgId(null);
          }
        }}
        onCancel={() => setArchiveOrgId(null)}
      />
    </div>
  );
};
