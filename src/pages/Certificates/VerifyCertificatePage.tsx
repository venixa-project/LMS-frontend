// ============================================================
// LMS - Public Certificate Verification Portal
// Verifies authentic course completion credentials using real
// certificate IDs or cryptographic verification hashes.
// Never exposes student emails, passwords, or sensitive answers.
// ============================================================
import React, { useState, useEffect } from 'react';
import { useParams, useSearchParams, Link } from 'react-router-dom';
import { useCertificateStore, PublicVerificationResult } from '../../lib/certificateStore';
import { apiClient } from '../../lib/apiClient';
import { printCertificateDiploma } from '../../lib/certificatePdf';
import {
  ShieldCheck, ShieldAlert, Award, Search, CheckCircle2,
  Calendar, Building2, Printer, Copy, Check, ExternalLink,
  Lock, ArrowLeft, AlertCircle, FileCheck
} from 'lucide-react';
import { useTranslation } from 'react-i18next';

export const VerifyCertificatePage: React.FC = () => {
  const { t: _ts } = useTranslation('screens');
  const { certId: paramCertId } = useParams<{ certId?: string }>();
  const [searchParams] = useSearchParams();
  const queryParamCertId = searchParams.get('id') || searchParams.get('certId');

  const initialQuery = paramCertId || queryParamCertId || '';
  const [searchInput, setSearchInput] = useState(initialQuery);
  const [searchedQuery, setSearchedQuery] = useState(initialQuery);
  const [copied, setCopied] = useState(false);

  const { verifyCertificate, getCertificateById } = useCertificateStore();

  const [result, setResult] = useState<PublicVerificationResult | null>(() => {
    if (initialQuery.trim()) {
      return verifyCertificate(initialQuery.trim());
    }
    return null;
  });

  const checkVerification = async (query: string) => {
    if (!query) {
      setResult(null);
      return;
    }
    const localRes = verifyCertificate(query);
    if (localRes && localRes.isValid) {
      setResult(localRes);
      return;
    }
    try {
      const apiRes = await apiClient.get<any>(`/certificates/verify/${encodeURIComponent(query)}`);
      if (apiRes && apiRes.data) {
        setResult(apiRes.data as PublicVerificationResult);
        return;
      }
    } catch {}
    setResult(localRes);
  };

  useEffect(() => {
    if (initialQuery.trim()) {
      setSearchInput(initialQuery.trim());
      setSearchedQuery(initialQuery.trim());
      checkVerification(initialQuery.trim());
    }
  }, [initialQuery]);

  const handleSearch = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const query = searchInput.trim();
    setSearchedQuery(query);
    checkVerification(query);
  };

  const handleCopyLink = () => {
    const url = window.location.href;
    navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const handlePrint = () => {
    if (!result?.certificateId) return;
    const cert = getCertificateById(result.certificateId);
    if (cert) {
      printCertificateDiploma(cert);
    }
  };

  return (
    <div style={{ minHeight: '80vh', padding: '32px 16px', maxWidth: '840px', margin: '0 auto' }}>
      {/* Top Header */}
      <div style={{ textAlign: 'center', marginBottom: '32px' }}>
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
          <img
            src="/logo.png"
            alt="VeniLearn Logo"
            style={{ height: '36px', objectFit: 'contain' }}
          />
        </div>
        <div style={{ display: 'flex', justifyContent: 'center', gap: '8px', marginBottom: '8px' }}>
          <span className="badge badge-primary" style={{ letterSpacing: '0.05em', textTransform: 'uppercase' }}>
            {_ts('official_credential_verification_5cfae4')}
          </span>
        </div>
        <h1 style={{ fontSize: '1.9rem', fontWeight: 800, margin: '6px 0 8px' }}>
          {_ts('verify_academic_credentials_dipl_ece1ee')}
        </h1>
        <p className="text-secondary text-sm" style={{ maxWidth: '580px', margin: '0 auto' }}>
          {_ts('enter_a_venilearn_credential_id__c8d2eb')}
        </p>
      </div>

      {/* Search Input Box */}
      <div className="card" style={{ padding: '24px', marginBottom: '28px' }}>
        <form onSubmit={handleSearch} style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          <div style={{ position: 'relative', flex: 1, minWidth: '260px' }}>
            <Search
              size={18}
              style={{ position: 'absolute', left: '14px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }}
            />
            <input
              type="text"
              className="form-input"
              placeholder={_ts('enter_certificate_id_e_g_cert_00_494f2d')}
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              style={{ paddingLeft: '42px', fontSize: '0.95rem' }}
            />
          </div>
          <button type="submit" className="btn btn-primary" style={{ gap: '8px', padding: '10px 24px', fontWeight: 700 }}>
            <ShieldCheck size={18} /> {_ts('verify_credential_8832ee')}
          </button>
        </form>

        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginTop: '14px', fontSize: '0.78rem', color: 'var(--text-muted)', flexWrap: 'wrap' }}>
          <span>{_ts('try_quick_sample_f91d28')}</span>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            style={{ fontSize: '0.72rem', padding: '2px 8px' }}
            onClick={() => {
              setSearchInput('cert-001');
              setSearchedQuery('cert-001');
              setResult(verifyCertificate('cert-001'));
            }}
          >
            {_ts('cert_001_alex_thompson_11d229')}
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            style={{ fontSize: '0.72rem', padding: '2px 8px' }}
            onClick={() => {
              setSearchInput('cert-002');
              setSearchedQuery('cert-002');
              setResult(verifyCertificate('cert-002'));
            }}
          >
            {_ts('cert_002_david_kim_5da786')}
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            style={{ fontSize: '0.72rem', padding: '2px 8px' }}
            onClick={() => {
              setSearchInput('cert-004');
              setSearchedQuery('cert-004');
              setResult(verifyCertificate('cert-004'));
            }}
          >
            {_ts('cert_004_marcus_vance_d88312')}
          </button>
        </div>
      </div>

      {/* Verification Results View */}
      {result && result.status === 'active' && (
        <div
          className="card"
          style={{
            padding: 0,
            overflow: 'hidden',
            border: '2px solid rgba(16, 185, 129, 0.4)',
            boxShadow: '0 12px 32px rgba(16, 185, 129, 0.15)',
            animation: 'fadeIn 0.25s ease'
          }}
        >
          {/* Green Verified Banner */}
          <div style={{
            background: 'linear-gradient(135deg, rgba(16, 185, 129, 0.25), rgba(6, 182, 212, 0.15))',
            padding: '20px 24px',
            borderBottom: '1px solid rgba(16, 185, 129, 0.3)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '12px'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <div style={{
                width: '44px',
                height: '44px',
                borderRadius: '50%',
                background: 'var(--success)',
                color: '#fff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                boxShadow: '0 4px 12px rgba(16, 185, 129, 0.35)'
              }}>
                <ShieldCheck size={26} />
              </div>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span style={{ fontWeight: 800, fontSize: '1.1rem', color: 'var(--success)' }}>
                    {_ts('officially_verified_credential_1cc2ef')}
                  </span>
                  <span className="badge badge-active">{_ts('active_bull_valid_01b90a')}</span>
                </div>
                <div className="text-secondary text-xs">
                  {_ts('cryptographically_registered_in__9c3676')}
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '8px' }}>
              <button
                className="btn btn-secondary btn-sm"
                onClick={handleCopyLink}
                style={{ gap: '6px' }}
              >
                {copied ? <Check size={14} color="var(--success)" /> : <Copy size={14} />}
                {copied ? _ts('link_copied_d70720') : _ts('copy_verification_link_754437')}
              </button>
              <button
                className="btn btn-primary btn-sm"
                onClick={handlePrint}
                style={{ gap: '6px' }}
              >
                <Printer size={14} /> {_ts('print_download_fe635e')}
              </button>
            </div>
          </div>

          {/* Credential Data Table */}
          <div style={{ padding: '28px' }}>
            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
              gap: '20px',
              marginBottom: '24px'
            }}>
              <div>
                <div className="text-muted text-xs font-semibold" style={{ textTransform: 'uppercase', marginBottom: '4px' }}>
                  {_ts('conferred_recipient_c441bd')}
                </div>
                <div style={{ fontSize: '1.4rem', fontWeight: 800, color: 'var(--text-main)', fontFamily: 'Georgia, serif' }}>
                  {result.learnerName}
                </div>
                <div className="text-muted text-xs" style={{ marginTop: '2px' }}>
                  {_ts('identity_verified_through_instit_f5da84')}
                </div>
              </div>

              <div>
                <div className="text-muted text-xs font-semibold" style={{ textTransform: 'uppercase', marginBottom: '4px' }}>
                  {_ts('certified_course_curriculum_9cf08c')}
                </div>
                <div style={{ fontSize: '1.2rem', fontWeight: 700, color: 'var(--primary)' }}>
                  {result.courseTitle}
                </div>
                <div className="text-muted text-xs" style={{ marginTop: '2px' }}>
                  {_ts('demonstrating_comprehensive_subj_164984')}
                </div>
              </div>

              <div>
                <div className="text-muted text-xs font-semibold" style={{ textTransform: 'uppercase', marginBottom: '4px' }}>
                  {_ts('issuing_organization_39078c')}
                </div>
                <div style={{ fontSize: '1rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Building2 size={16} color="var(--text-muted)" />
                  {result.issuingOrganization}
                </div>
                <div className="text-muted text-xs" style={{ marginTop: '2px' }}>
                  {_ts('accredited_enterprise_academic_t_a21c64')}
                </div>
              </div>

              <div>
                <div className="text-muted text-xs font-semibold" style={{ textTransform: 'uppercase', marginBottom: '4px' }}>
                  {_ts('issue_validity_timeline_7432c8')}
                </div>
                <div style={{ fontSize: '1rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Calendar size={16} color="var(--text-muted)" />
                  {new Date(result.issueDate || '').toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}
                </div>
                <div className="text-muted text-xs" style={{ marginTop: '2px' }}>
                  {result.expiryDate ? `Expires: ${new Date(result.expiryDate).toLocaleDateString()}` : _ts('lifetime_validity_no_expiry_e9af17')}
                </div>
              </div>
            </div>

            {/* Verification & Signer Metadata Box */}
            <div style={{
              background: 'var(--bg-input)',
              borderRadius: 'var(--radius-md)',
              border: '1px solid var(--border-subtle)',
              padding: '16px 20px',
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
              gap: '14px',
              fontSize: '0.8rem'
            }}>
              <div>
                <span className="text-muted text-xs font-semibold">{_ts('credential_id_6bd3f2')}</span>
                <div style={{ fontWeight: 700, marginTop: '2px' }}>
                  <code>{result.certificateId}</code>
                </div>
              </div>

              <div>
                <span className="text-muted text-xs font-semibold">{_ts('primary_academic_signatory_36205a')}</span>
                <div style={{ fontWeight: 700, marginTop: '2px' }}>
                  {result.authorizedSignerName} {_ts('bull_8d0ebc')} <span className="text-muted font-normal">{result.authorizedSignerTitle}</span>
                </div>
              </div>

              <div style={{ gridColumn: '1 / -1' }}>
                <span className="text-muted text-xs font-semibold">{_ts('cryptographic_ledger_proof_sha_2_d8d7e2')}</span>
                <div style={{
                  fontFamily: 'monospace',
                  fontSize: '0.78rem',
                  background: 'var(--bg-card)',
                  padding: '6px 10px',
                  borderRadius: '4px',
                  border: '1px solid var(--border-subtle)',
                  marginTop: '4px',
                  wordBreak: 'break-all'
                }}>
                  {result.verificationHash}
                </div>
              </div>
            </div>

            {/* Privacy Safeguard Notice */}
            <div style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              marginTop: '18px',
              fontSize: '0.75rem',
              color: 'var(--text-muted)'
            }}>
              <Lock size={14} color="var(--primary)" />
              <span>
                <strong>{_ts('privacy_protected_582830')}</strong> {_ts('public_verification_displays_onl_9c30be')}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Revoked State */}
      {result && result.status === 'revoked' && (
        <div
          className="card"
          style={{
            padding: '28px',
            border: '2px solid var(--danger)',
            background: 'rgba(239, 68, 68, 0.05)',
            boxShadow: '0 8px 24px rgba(239, 68, 68, 0.15)',
            textAlign: 'center',
            animation: 'fadeIn 0.25s ease'
          }}
        >
          <div style={{
            width: '56px',
            height: '56px',
            borderRadius: '50%',
            background: 'var(--danger)',
            color: '#fff',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            margin: '0 auto 16px',
            boxShadow: '0 4px 12px rgba(239, 68, 68, 0.35)'
          }}>
            <ShieldAlert size={32} />
          </div>
          <span className="badge badge-inactive" style={{ marginBottom: '8px', background: 'var(--danger)', color: '#fff' }}>
            {_ts('status_revoked_d03548')}
          </span>
          <h2 style={{ fontSize: '1.4rem', fontWeight: 800, margin: '6px 0 10px', color: 'var(--danger)' }}>
            {_ts('this_credential_has_been_officia_bb514b')}
          </h2>
          <p className="text-secondary text-sm" style={{ maxWidth: '540px', margin: '0 auto 16px' }}>
            {_ts('certificate_eb0f48')} <strong>#{result.certificateId}</strong> {_ts('issued_to_835ab8')} <strong>{result.learnerName}</strong> {_ts('for_d55669')} <strong>{result.courseTitle}</strong> {_ts('is_no_longer_recognized_as_an_ac_aef0e6')}
          </p>
          <div style={{
            background: 'var(--bg-input)',
            border: '1px solid var(--border-subtle)',
            borderRadius: 'var(--radius-md)',
            padding: '12px 18px',
            maxWidth: '480px',
            margin: '0 auto 16px',
            textAlign: 'left',
            fontSize: '0.82rem'
          }}>
            <div><strong>{_ts('revocation_date_f6e450')}</strong> {result.revokedAt ? new Date(result.revokedAt).toLocaleString() : _ts('recorded_5b6352')}</div>
            <div style={{ marginTop: '4px' }}><strong>{_ts('administrative_reason_04c0e8')}</strong> {result.revocationReason}</div>
          </div>
          <p className="text-muted text-xs">
            {_ts('for_questions_regarding_this_rec_25295a')} <strong>{_ts('admin_acmelearning_com_c2595a')}</strong>.
          </p>
        </div>
      )}

      {/* Not Found State */}
      {result && result.status === 'not_found' && (
        <div
          className="card"
          style={{
            padding: '36px',
            textAlign: 'center',
            border: '1px solid var(--warning)',
            background: 'rgba(245, 158, 11, 0.05)',
            animation: 'fadeIn 0.25s ease'
          }}
        >
          <AlertCircle size={44} color="var(--warning)" style={{ margin: '0 auto 12px' }} />
          <h3 style={{ fontSize: '1.3rem', fontWeight: 700, margin: '0 0 8px' }}>
            {_ts('no_matching_certificate_record_f_456bde')}
          </h3>
          <p className="text-secondary text-sm" style={{ maxWidth: '520px', margin: '0 auto 16px' }}>
            {_ts('we_could_not_locate_an_official__8901f6')} <strong>"{searchedQuery}"</strong> {_ts('in_the_venilearn_registry_400cf7')}
          </p>
          <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', maxWidth: '460px', margin: '0 auto' }}>
            {_ts('please_check_the_spelling_of_the_de364d')} <code>{_ts('cert_001_ad0a9b')}</code>{_ts('or_verify_the_link_provided_on_t_65fde5')}
          </div>
        </div>
      )}

      {/* Return to LMS Link */}
      <div style={{ textAlign: 'center', marginTop: '32px' }}>
        <Link to="/certificates" className="btn btn-secondary btn-sm" style={{ gap: '6px' }}>
          <ArrowLeft size={14} /> {_ts('back_to_lms_certificates_dashboa_9340c9')}
        </Link>
      </div>
    </div>
  );
};
