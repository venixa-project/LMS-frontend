import React, { useEffect, useMemo, useState } from 'react';
import {
  Tags,
  Plus,
  Search,
  Edit,
  Trash2,
  X,
  AlertCircle,
  CheckCircle2,
  Loader2,
  Sparkles,
} from 'lucide-react';
import { useDomainStore, OrganizationDomain, DEFAULT_COURSE_CATEGORIES } from '../../../lib/domainStore';
import { useHRMS } from '../context/OrganisationContext';
import { useTranslation } from 'react-i18next';

export const CategoriesDomainsView: React.FC = () => {
  const { t: _ts } = useTranslation('screens');
  const { showToast } = useHRMS();
  const { domains, isLoading, fetchDomains, createDomain, updateDomain, deleteDomain } = useDomainStore();

  useEffect(() => {
    fetchDomains(true);
  }, [fetchDomains]);

  const [searchTerm, setSearchTerm] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingDomain, setEditingDomain] = useState<OrganizationDomain | null>(null);

  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [description, setDescription] = useState('');
  const [isCodeManuallyEdited, setIsCodeManuallyEdited] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const [deletingDomain, setDeletingDomain] = useState<OrganizationDomain | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const generateCodeFromName = (rawName: string) => {
    return rawName
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '')
      .slice(0, 16);
  };

  const openCreateModal = () => {
    setEditingDomain(null);
    setName('');
    setCode('');
    setDescription('');
    setIsCodeManuallyEdited(false);
    setFormError(null);
    setIsModalOpen(true);
  };

  const openEditModal = (domain: OrganizationDomain) => {
    setEditingDomain(domain);
    setName(domain.name);
    setCode(domain.code);
    setDescription(domain.description || '');
    setIsCodeManuallyEdited(true);
    setFormError(null);
    setIsModalOpen(true);
  };

  const handleNameChange = (value: string) => {
    setName(value);
    if (!isCodeManuallyEdited && !editingDomain) {
      setCode(generateCodeFromName(value));
    }
    if (formError) setFormError(null);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const trimmedName = name.trim();
    const finalCode = (code.trim() || generateCodeFromName(trimmedName)).toUpperCase();

    if (!trimmedName) {
      setFormError('Category / Domain name is required.');
      return;
    }
    if (!finalCode) {
      setFormError('Category / Domain code is required.');
      return;
    }

    const duplicate = domains.find(
      (d) =>
        d.id !== editingDomain?.id &&
        (d.name.trim().toLowerCase() === trimmedName.toLowerCase() ||
          d.code.trim().toLowerCase() === finalCode.toLowerCase())
    );
    if (duplicate) {
      setFormError(`Category / Domain "${duplicate.name}" (${duplicate.code}) already exists.`);
      return;
    }

    setIsSaving(true);
    try {
      const res = editingDomain
        ? await updateDomain(editingDomain.id, {
            name: trimmedName,
            code: finalCode,
            description: description.trim(),
          })
        : await createDomain({
            name: trimmedName,
            code: finalCode,
            description: description.trim(),
          });

      if (!res.success) {
        setFormError(res.message);
        return;
      }

      showToast(res.message, 'success');
      setIsModalOpen(false);
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingDomain) return;
    setIsDeleting(true);
    try {
      const res = await deleteDomain(deletingDomain.id);
      if (res.success) {
        showToast(res.message, 'success');
      } else {
        showToast(res.message, 'error');
      }
      setDeletingDomain(null);
    } finally {
      setIsDeleting(false);
    }
  };

  const filteredDomains = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return domains;
    return domains.filter(
      (d) =>
        d.name.toLowerCase().includes(q) ||
        d.code.toLowerCase().includes(q) ||
        (d.description || '').toLowerCase().includes(q)
    );
  }, [domains, searchTerm]);

  const activeCount = domains.filter((d) => d.status !== 'inactive').length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Summary Cards */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
          gap: '16px',
        }}
      >
        <div className="card" style={{ padding: '18px 20px' }}>
          <div style={{ fontSize: '0.72rem', fontWeight: 700, letterSpacing: '0.06em', color: 'var(--text-muted)', textTransform: 'uppercase' }}>
            {_ts('custom_categories_domains_8121a0')}
          </div>
          <div style={{ fontSize: '1.75rem', fontWeight: 800, marginTop: '6px', color: 'var(--text-main)' }}>
            {domains.length} <span style={{ fontSize: '0.95rem', fontWeight: 600, color: 'var(--text-secondary)' }}>{_ts('domains_78cd2c')}</span>
          </div>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '4px' }}>
            {_ts('organization_specific_curriculum_4ccc88')}
          </div>
        </div>

        <div className="card" style={{ padding: '18px 20px' }}>
          <div style={{ fontSize: '0.72rem', fontWeight: 700, letterSpacing: '0.06em', color: 'var(--text-muted)', textTransform: 'uppercase' }}>
            {_ts('active_amp_published_aa1052')}
          </div>
          <div style={{ fontSize: '1.75rem', fontWeight: 800, marginTop: '6px', color: 'var(--brand-blue)' }}>
            {activeCount} <span style={{ fontSize: '0.95rem', fontWeight: 600, color: 'var(--text-secondary)' }}>{_ts('active_4d3d76')}</span>
          </div>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '4px' }}>
            {_ts('available_in_courses_learning_pa_1b5175')}
          </div>
        </div>

        <div className="card" style={{ padding: '18px 20px' }}>
          <div style={{ fontSize: '0.72rem', fontWeight: 700, letterSpacing: '0.06em', color: 'var(--text-muted)', textTransform: 'uppercase' }}>
            {_ts('built_in_defaults_6d4ccb')}
          </div>
          <div style={{ fontSize: '1.75rem', fontWeight: 800, marginTop: '6px', color: 'var(--brand-indigo, #5447FF)' }}>
            {DEFAULT_COURSE_CATEGORIES.length} <span style={{ fontSize: '0.95rem', fontWeight: 600, color: 'var(--text-secondary)' }}>{_ts('presets_eb8144')}</span>
          </div>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '4px' }}>
            {_ts('automatically_merged_with_custom_c5f831')}
          </div>
        </div>
      </div>

      {/* Main Card */}
      <div className="card" style={{ padding: '22px' }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '14px',
            marginBottom: '18px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div
              style={{
                width: '40px',
                height: '40px',
                borderRadius: '10px',
                background: 'rgba(84, 71, 255, 0.1)',
                color: 'var(--brand-indigo, #5447FF)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Tags size={20} />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <h2 style={{ fontSize: '1.05rem', fontWeight: 700, margin: 0 }}>
                  {_ts('categories_amp_domains_46d965')}
                </h2>
                <span className="badge badge-secondary">{domains.length} {_ts('custom_90589c')}</span>
              </div>
              <p style={{ margin: '2px 0 0 0', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                {_ts('create_academic_or_corporate_dom_60e3a3')}
              </p>
            </div>
          </div>

          <button
            type="button"
            className="btn btn-primary"
            onClick={openCreateModal}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
          >
            <Plus size={16} /> {_ts('create_category_domain_eb4c04')}
          </button>
        </div>

        {/* Search Bar */}
        <div style={{ position: 'relative', maxWidth: '380px', marginBottom: '16px' }}>
          <Search
            size={15}
            style={{
              position: 'absolute',
              left: '12px',
              top: '50%',
              transform: 'translateY(-50%)',
              color: 'var(--text-muted)',
            }}
          />
          <input
            type="text"
            className="form-input"
            placeholder={_ts('search_category_domain_name_or_c_ed6c5b')}
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            style={{ paddingLeft: '36px' }}
          />
        </div>

        {/* Domains List */}
        {isLoading && domains.length === 0 ? (
          <div style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)' }}>
            <Loader2 size={24} className="spin" style={{ marginBottom: '8px' }} />
            <div>{_ts('loading_categories_amp_domains_84dc8c')}</div>
          </div>
        ) : filteredDomains.length === 0 ? (
          <div
            style={{
              padding: '36px 20px',
              textAlign: 'center',
              border: '1px dashed var(--border-subtle)',
              borderRadius: 'var(--radius-md)',
              background: 'var(--bg-input)',
            }}
          >
            <Sparkles size={26} style={{ color: 'var(--brand-indigo, #5447FF)', marginBottom: '8px' }} />
            <h4 style={{ margin: '0 0 6px 0', fontSize: '0.98rem' }}>
              {searchTerm ? _ts('no_matching_categories_domains_f_ba0a2c') : _ts('no_custom_categories_domains_yet_bd14dc')}
            </h4>
            <p style={{ margin: '0 0 14px 0', fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
              {searchTerm
                ? _ts('try_adjusting_your_search_query_0c8000')
                : _ts('create_your_first_custom_domain__aa5837')}
            </p>
            {!searchTerm && (
              <button type="button" className="btn btn-primary" onClick={openCreateModal}>
                <Plus size={15} /> {_ts('create_category_domain_eb4c04')}
              </button>
            )}
          </div>
        ) : (
          <div className="table-responsive">
            <table className="table" style={{ width: '100%' }}>
              <thead>
                <tr>
                  <th>{_ts('category_domain_fcf39b')}</th>
                  <th>{_ts('code_ca0dba')}</th>
                  <th>{_ts('description_b5a7ad')}</th>
                  <th>{_ts('status_ec53a8')}</th>
                  <th style={{ textAlign: 'right' }}>{_ts('actions_06df33')}</th>
                </tr>
              </thead>
              <tbody>
                {filteredDomains.map((d) => (
                  <tr key={d.id}>
                    <td style={{ fontWeight: 600 }}>{d.name}</td>
                    <td>
                      <span
                        style={{
                          fontFamily: 'var(--font-mono)',
                          fontSize: '0.78rem',
                          padding: '2px 8px',
                          borderRadius: '6px',
                          background: 'rgba(84, 71, 255, 0.08)',
                          color: 'var(--brand-indigo, #5447FF)',
                          fontWeight: 600,
                        }}
                      >
                        {d.code}
                      </span>
                    </td>
                    <td style={{ color: 'var(--text-secondary)', fontSize: '0.82rem', maxWidth: '320px' }}>
                      {d.description || '—'}
                    </td>
                    <td>
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '5px',
                          padding: '2px 9px',
                          borderRadius: '999px',
                          fontSize: '0.74rem',
                          fontWeight: 600,
                          background: 'rgba(16, 185, 129, 0.12)',
                          color: '#10b981',
                        }}
                      >
                        <CheckCircle2 size={12} /> {_ts('active_4d3d76')}
                      </span>
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <div style={{ display: 'inline-flex', gap: '8px' }}>
                        <button
                          type="button"
                          className="btn btn-secondary"
                          style={{ padding: '4px 10px', fontSize: '0.78rem' }}
                          onClick={() => openEditModal(d)}
                        >
                          <Edit size={13} /> {_ts('edit_7dce12')}
                        </button>
                        <button
                          type="button"
                          className="btn btn-secondary"
                          style={{ padding: '4px 10px', fontSize: '0.78rem', color: 'var(--danger)' }}
                          onClick={() => setDeletingDomain(d)}
                        >
                          <Trash2 size={13} /> {_ts('delete_f2a6c4')}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create / Edit Modal */}
      {isModalOpen && (
        <div className="modal-overlay" onClick={() => !isSaving && setIsModalOpen(false)}>
          <div
            className="modal-content"
            onClick={(e) => e.stopPropagation()}
            style={{ maxWidth: '480px', width: '95%' }}
          >
            <div className="modal-header">
              <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700 }}>
                {editingDomain ? _ts('edit_category_domain_64689e') : _ts('create_category_domain_eb4c04')}
              </h3>
              <button
                type="button"
                className="btn-icon"
                onClick={() => !isSaving && setIsModalOpen(false)}
                aria-label={_ts('close_d3d2e6')}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSave}>
              <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                {formError && (
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      padding: '10px 12px',
                      borderRadius: 'var(--radius-sm)',
                      background: 'rgba(239, 68, 68, 0.1)',
                      border: '1px solid rgba(239, 68, 68, 0.35)',
                      color: 'var(--danger, #ef4444)',
                      fontSize: '0.82rem',
                    }}
                  >
                    <AlertCircle size={15} />
                    <span>{formError}</span>
                  </div>
                )}

                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label">
                    {_ts('category_domain_name_51d82d')} <span className="required">*</span>
                  </label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder={_ts('e_g_generative_ai_llms_7d1d57')}
                    value={name}
                    onChange={(e) => handleNameChange(e.target.value)}
                    autoFocus
                    required
                  />
                  <span className="form-helper">
                    {_ts('this_domain_will_immediately_app_479dfe')}
                  </span>
                </div>

                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label">
                    {_ts('domain_code_43e28f')} <span className="required">*</span>
                  </label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder={_ts('e_g_gen_ai_c5c4a5')}
                    value={code}
                    onChange={(e) => {
                      setIsCodeManuallyEdited(true);
                      setCode(e.target.value.toUpperCase());
                      if (formError) setFormError(null);
                    }}
                    style={{ textTransform: 'uppercase', fontFamily: 'var(--font-mono)', fontWeight: 600 }}
                    required
                  />
                </div>

                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label">{_ts('description_optional_01cf1b')}</label>
                  <textarea
                    rows={3}
                    className="form-textarea"
                    placeholder={_ts('brief_description_of_topics_or_c_e47f24')}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                  />
                </div>
              </div>

              <div className="modal-footer" style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setIsModalOpen(false)}
                  disabled={isSaving}
                >
                  {_ts('cancel_ea4788')}
                </button>
                <button type="submit" className="btn btn-primary" disabled={isSaving}>
                  {isSaving ? 'Saving...' : editingDomain ? 'Save Changes' : 'Create Category / Domain'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deletingDomain && (
        <div className="modal-overlay" onClick={() => !isDeleting && setDeletingDomain(null)}>
          <div
            className="modal-content"
            onClick={(e) => e.stopPropagation()}
            style={{ maxWidth: '420px', width: '95%' }}
          >
            <div className="modal-header">
              <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700 }}>{_ts('delete_category_domain_bfd6ad')}</h3>
              <button
                type="button"
                className="btn-icon"
                onClick={() => !isDeleting && setDeletingDomain(null)}
              >
                <X size={18} />
              </button>
            </div>
            <div className="modal-body">
              <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
                {_ts('are_you_sure_you_want_to_delete_05fd7d')} <strong>"{deletingDomain.name}"</strong> ({deletingDomain.code}{_ts('existing_courses_tagged_with_thi_4fbb04')}
              </p>
            </div>
            <div className="modal-footer" style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setDeletingDomain(null)}
                disabled={isDeleting}
              >
                {_ts('cancel_ea4788')}
              </button>
              <button
                type="button"
                className="btn btn-primary"
                style={{ background: 'var(--danger, #ef4444)', borderColor: 'var(--danger, #ef4444)' }}
                onClick={handleConfirmDelete}
                disabled={isDeleting}
              >
                {isDeleting ? 'Deleting...' : _ts('delete_f2a6c4')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
