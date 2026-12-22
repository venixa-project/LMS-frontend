import React, { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { apiClient } from '../../lib/apiClient';
import {
  CheckCircle, Eye, EyeOff, Building, Check
} from 'lucide-react';
import { useTranslation } from 'react-i18next';

export const AcceptInvitePage: React.FC = () => {
  const { t: _ts } = useTranslation('screens');
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') || '';
  const tenantId = searchParams.get('tenantId') || '';
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [isCompleted, setIsCompleted] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');

  const navigate = useNavigate();

  // Password requirements
  const hasMinLength = password.length >= 8;
  const hasUpper = /[A-Z]/.test(password);
  const hasNumber = /[0-9]/.test(password);
  const hasSpecial = /[!@#$%^&*]/.test(password);
  const isMatch = password.length > 0 && password === confirmPassword;
  const isPasswordValid = hasMinLength && hasUpper && hasNumber && hasSpecial && isMatch;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isPasswordValid || !acceptedTerms) return;
    if (!token) {
      setError('This invitation link is missing its security token. Ask your administrator to send a new invitation.');
      return;
    }

    setIsLoading(true);
    setError('');
    try {
      await apiClient.post('/auth/accept-invite', { token, password }, tenantId ? { 'X-Tenant-Id': tenantId } : undefined);
      setIsCompleted(true);
    } catch (requestError: any) {
      setError(requestError.message || 'Unable to set up this account. Ask your administrator to resend the invitation.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div style={{
      minHeight: '100vh',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      background: 'radial-gradient(ellipse at top, #1e1b4b 0%, #090d16 70%)',
      padding: '24px'
    }}>
      <div style={{
        width: '100%',
        maxWidth: '560px',
        background: 'var(--bg-surface)',
        border: '1px solid var(--border-subtle)',
        borderRadius: 'var(--radius-xl)',
        padding: '36px',
        boxShadow: 'var(--shadow-xl)'
      }}>
        <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '24px' }}>
          <div className="brand-logo-card" style={{ padding: '6px 14px', borderRadius: '10px' }}>
            <img
              src="/logo.png"
              alt="VeniLearn Logo"
              className="brand-logo-img"
              style={{
                height: '32px',
                width: 'auto',
                maxWidth: '160px',
                objectFit: 'contain'
              }}
            />
          </div>
        </div>

        {isCompleted ? (
          <div style={{ textAlign: 'center', padding: '16px 0' }}>
            <div style={{
              width: '64px',
              height: '64px',
              borderRadius: '50%',
              background: 'var(--success-bg)',
              color: 'var(--success)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 20px'
            }}>
              <CheckCircle size={36} />
            </div>

            <h2 style={{ fontSize: '1.4rem', marginBottom: '8px' }}>{_ts('your_account_is_ready_d36fbb')}</h2>
            <p className="text-secondary text-sm" style={{ marginBottom: '24px', lineHeight: 1.5 }}>
              {_ts('your_password_was_created_succes_37b8a4')}
            </p>

            <button
              className="btn btn-primary"
              style={{ width: '100%', padding: '12px' }}
              onClick={() => navigate('/login')}
            >
              {_ts('go_to_student_sign_in_f0c314')}
            </button>
          </div>
        ) : (
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '20px' }}>
              <div style={{
                width: '40px',
                height: '40px',
                borderRadius: '10px',
                background: 'var(--primary-light)',
                color: 'var(--primary)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}>
                <Building size={20} />
              </div>
              <div>
                <h2 style={{ fontSize: '1.25rem', margin: 0 }}>{_ts('create_your_portal_password_de60c8')}</h2>
                <p className="text-muted text-xs">{_ts('your_institution_approved_your_a_b6fc0a')}</p>
              </div>
            </div>

            <div style={{
              background: 'var(--bg-card)',
              border: '1px solid var(--border-subtle)',
              borderRadius: 'var(--radius-md)',
              padding: '12px 16px',
              marginBottom: '20px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between'
            }}>
              <div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{_ts('account_access_592040')}</div>
                <div style={{ fontWeight: 600, fontSize: '0.85rem' }}>{_ts('venilearn_portal_aa8304')}</div>
              </div>
              <span className="badge badge-active">{_ts('approved_6f8063')}</span>
            </div>

            <form onSubmit={handleSubmit}>
              {!token && <div className="form-error" role="alert">{_ts('invitation_token_is_missing_ask__5b4b0c')}</div>}
              {error && <div className="form-error" role="alert" style={{ marginBottom: '12px' }}>{error}</div>}

              <div className="form-group">
                <label className="form-label">{_ts('create_password_1308eb')}</label>
                <div style={{ position: 'relative' }}>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    className="form-input"
                    placeholder={_ts('enter_new_password_9da5eb')}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    style={{ paddingRight: '40px' }}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    style={{
                      position: 'absolute',
                      right: '12px',
                      top: '50%',
                      transform: 'translateY(-50%)',
                      color: 'var(--text-muted)'
                    }}
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              <div className="form-group">
                <label className="form-label">{_ts('confirm_password_887f7d')}</label>
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  className="form-input"
                  placeholder={_ts('confirm_password_4c231e')}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                />
              </div>

              {/* Password complexity checklist */}
              <div style={{
                background: 'var(--bg-input)',
                border: '1px solid var(--border-subtle)',
                borderRadius: 'var(--radius-md)',
                padding: '12px',
                marginBottom: '16px',
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: '8px',
                fontSize: '0.75rem'
              }}>
                <span style={{ color: hasMinLength ? 'var(--success)' : 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <Check size={12} /> {_ts('at_least_8_characters_f641d7')}
                </span>
                <span style={{ color: hasUpper ? 'var(--success)' : 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <Check size={12} /> 1 uppercase letter
                </span>
                <span style={{ color: hasNumber ? 'var(--success)' : 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <Check size={12} /> 1 number
                </span>
                <span style={{ color: hasSpecial ? 'var(--success)' : 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <Check size={12} /> 1 special character
                </span>
              </div>

              <div className="form-group" style={{ marginBottom: '20px' }}>
                <label style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', fontSize: '0.8rem', color: 'var(--text-secondary)', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={acceptedTerms}
                    onChange={(e) => setAcceptedTerms(e.target.checked)}
                    style={{ accentColor: 'var(--primary)', marginTop: '3px' }}
                  />
                  <span>
                    {_ts('i_accept_the_organization_terms__c70881')}
                  </span>
                </label>
              </div>

              <button
                type="submit"
                disabled={isLoading || !isPasswordValid || !acceptedTerms || !token}
                className="btn btn-primary"
                style={{ width: '100%', padding: '12px' }}
              >
                {isLoading ? _ts('setting_up_account_1ff280') : _ts('complete_account_setup_f7bf93')}
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
};
