import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Eye, EyeOff, Lock, Mail, ShieldCheck } from 'lucide-react';
import { apiClient } from '../../lib/apiClient';
import { useTranslation } from 'react-i18next';

type ResetStep = 'email' | 'otp' | 'reset' | 'done';

export const ForgotPasswordPage: React.FC = () => {
  const { t: _ts } = useTranslation('screens');
  const [email, setEmail] = useState('');
  const [challengeId, setChallengeId] = useState('');
  const [otp, setOtp] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPw, setShowNewPw] = useState(false);
  const [showConfirmPw, setShowConfirmPw] = useState(false);
  const [step, setStep] = useState<ResetStep>('email');
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [statusMessage, setStatusMessage] = useState('');

  const getErrorMessage = (error: unknown) =>
    error instanceof Error ? error.message : 'Unable to continue. Please try again.';

  const handleRequestOtp = async (event?: React.FormEvent) => {
    event?.preventDefault();
    setIsLoading(true);
    setErrorMessage('');
    setStatusMessage('');

    try {
      const normalizedEmail = email.trim().toLowerCase();
      const response = await apiClient.post<{ challengeId?: string; devOtp?: string; message?: string }>('/auth/forgot-password', {
        email: normalizedEmail,
      });
      setEmail(normalizedEmail);
      setChallengeId(response.data?.challengeId || '');
      const devOtp = response.data?.devOtp || '';
      setOtp(devOtp);
      setStatusMessage(
        devOtp
          ? `Access Code (Dev Mode): ${devOtp}`
          : response.data?.message || response.message || 'If that email exists in our records, a 6-digit verification OTP has been sent.'
      );
      setStep('otp');
    } catch (error) {
      setErrorMessage(getErrorMessage(error));
    } finally {
      setIsLoading(false);
    }
  };

  const handleVerifyOtp = async (event: React.FormEvent) => {
    event.preventDefault();
    const cleanOtp = otp.replace(/[^\d]/g, '').trim();
    if (cleanOtp.length !== 6) {
      setErrorMessage('Please enter the 6-digit OTP sent to your email.');
      return;
    }
    setIsLoading(true);
    setErrorMessage('');
    setStatusMessage('');
    try {
      const response = await apiClient.post<{ resetToken?: string; message?: string }>(
        '/auth/verify-password-reset-otp',
        { challengeId, otp: cleanOtp }
      );
      setResetToken(response.data?.resetToken || '');
      setStatusMessage(response.data?.message || response.message || 'OTP verified. Enter your new password below.');
      setStep('reset');
    } catch (error) {
      setErrorMessage(getErrorMessage(error));
    } finally {
      setIsLoading(false);
    }
  };

  const handleResetPassword = async (event: React.FormEvent) => {
    event.preventDefault();
    if (newPassword.length < 8 || !/[A-Za-z]/.test(newPassword) || !/\d/.test(newPassword)) {
      setErrorMessage('Password must be at least 8 characters and include a letter and a number.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMessage('Passwords do not match.');
      return;
    }
    if (!resetToken) {
      setErrorMessage('Please open the reset link sent to your email or request a new OTP.');
      return;
    }
    setIsLoading(true);
    setErrorMessage('');
    try {
      await apiClient.post('/auth/reset-password', { token: resetToken, newPassword });
      setStep('done');
    } catch (error) {
      setErrorMessage(getErrorMessage(error));
    } finally {
      setIsLoading(false);
    }
  };

  const returnToEmailStep = () => {
    setStep('email');
    setErrorMessage('');
    setStatusMessage('');
  };

  const currentStepNum = step === 'email' ? 1 : step === 'otp' ? 2 : 3;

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
        maxWidth: '480px',
        background: 'var(--bg-surface)',
        border: '1px solid var(--border-subtle)',
        borderRadius: 'var(--radius-xl)',
        padding: '36px',
        boxShadow: 'var(--shadow-xl)'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '20px' }}>
          <Link
            to="/login"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              fontSize: '0.85rem',
              color: 'var(--text-muted)'
            }}
          >
            <ArrowLeft size={16} />
            {_ts('back_to_login_463e58')}
          </Link>

          <div className="brand-logo-card" style={{ padding: '4px 10px' }}>
            <img
              src="/logo.png"
              alt="VeniLearn Logo"
              className="brand-logo-img"
              style={{
                height: '24px',
                width: 'auto',
                maxWidth: '120px',
                objectFit: 'contain'
              }}
            />
          </div>
        </div>

        {step !== 'done' && (
          <div style={{ display: 'flex', gap: '8px', marginBottom: '20px', flexWrap: 'wrap' }}>
            {[
              { num: 1, label: '1. Access Code' },
              { num: 2, label: '2. Verify Code' },
              { num: 3, label: '3. New Password' },
            ].map((s) => {
              const active = currentStepNum === s.num;
              const done = currentStepNum > s.num;
              return (
                <span
                  key={s.num}
                  style={{
                    fontSize: '0.75rem',
                    fontWeight: 700,
                    padding: '4px 10px',
                    borderRadius: '999px',
                    background: done ? '#dcfce7' : active ? '#ede9fe' : '#f1f5f9',
                    color: done ? '#15803d' : active ? '#5b21b6' : '#64748b',
                    border: `1px solid ${done ? '#86efac' : active ? '#8b5cf6' : '#e2e8f0'}`,
                  }}
                >
                  {done ? `✓ ${s.label}` : s.label}
                </span>
              );
            })}
          </div>
        )}

        {step === 'done' ? (
          <div style={{ textAlign: 'center', padding: '10px 0' }}>
            <div style={{
              width: '56px',
              height: '56px',
              borderRadius: '50%',
              background: 'var(--success-bg)',
              color: 'var(--success)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 16px'
            }}>
              <CheckCircle2 size={32} />
            </div>

            <h2 style={{ fontSize: '1.3rem', marginBottom: '8px' }}>{_ts('password_updated_187511')}</h2>
            <p className="text-secondary text-sm" style={{ marginBottom: '24px', lineHeight: 1.5 }}>
              {_ts('your_password_has_been_changed_a_d31d6d')}
            </p>

            <Link to="/login" className="btn btn-primary" style={{ width: '100%' }}>
              {_ts('return_to_login_d28f8b')}
            </Link>
          </div>
        ) : (
          <div>
            <div style={{
              width: '44px',
              height: '44px',
              borderRadius: '12px',
              background: 'var(--primary-light)',
              color: 'var(--primary)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              marginBottom: '16px'
            }}>
              <ShieldCheck size={24} />
            </div>

            <h2 style={{ fontSize: '1.4rem', marginBottom: '8px' }}>
              {step === 'email' && 'Reset your password'}
              {step === 'otp' && 'Verify your Access Code'}
              {step === 'reset' && 'Create a new password'}
            </h2>
            <p className="text-secondary text-sm" style={{ marginBottom: '20px' }}>
              {step === 'email' && 'Step 1 of 3: Enter your registered email to generate a 6-digit Access Code.'}
              {step === 'otp' && `Step 2 of 3: Enter the 6-digit Access Code (OTP) sent to ${email} before resetting your password.`}
              {step === 'reset' && 'Step 3 of 3: Access Code verified! Enter your new password below.'}
            </p>

            {errorMessage && (
              <p role="alert" className="text-sm" style={{ color: 'var(--danger)', marginBottom: '16px' }}>
                {errorMessage}
              </p>
            )}
            {statusMessage && (
              <p role="status" className="text-sm" style={{ color: '#047857', marginBottom: '16px', fontWeight: 600 }}>
                {statusMessage}
              </p>
            )}

            {step === 'email' && (
              <form onSubmit={handleRequestOtp}>
                <div className="form-group">
                  <label className="form-label" htmlFor="reset-email">
                    <Mail size={14} />
                    {_ts('work_email_address_0c9e02')}
                  </label>
                  <input
                    id="reset-email"
                    type="email"
                    required
                    autoComplete="email"
                    placeholder={_ts('name_organization_com_d5aaf3')}
                    className="form-input"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                  />
                </div>

                <button
                  type="submit"
                  disabled={isLoading}
                  className="btn btn-primary"
                  style={{ width: '100%', padding: '12px', marginTop: '12px' }}
                >
                  {isLoading ? _ts('generating_access_code_1a1ded') : _ts('generate_access_code_019cb9')}
                </button>
              </form>
            )}

            {step === 'otp' && (
              <form onSubmit={handleVerifyOtp}>
                <div className="form-group">
                  <label className="form-label" htmlFor="reset-otp">
                    <ShieldCheck size={14} />
                    6-Digit Access Code (OTP)
                  </label>
                  <input
                    id="reset-otp"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    required
                    placeholder={_ts('enter_6_digit_access_code_844f2d')}
                    className="form-input"
                    style={{ letterSpacing: '0.25em', fontWeight: 700 }}
                    value={otp}
                    onChange={(event) => setOtp(event.target.value.replace(/[^\d]/g, '').slice(0, 6))}
                  />
                </div>

                <button
                  type="submit"
                  disabled={isLoading}
                  className="btn btn-primary"
                  style={{ width: '100%', padding: '12px', marginTop: '12px' }}
                >
                  {isLoading ? _ts('verifying_access_code_40ae3f') : _ts('verify_access_code_418c89')}
                </button>

                <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '12px' }}>
                  <button type="button" className="btn btn-link" onClick={returnToEmailStep}>
                    {_ts('change_email_c93ce0')}
                  </button>
                  <button type="button" className="btn btn-link" onClick={() => void handleRequestOtp()} disabled={isLoading}>
                    {_ts('regenerate_access_code_b3db31')}
                  </button>
                </div>
              </form>
            )}

            {step === 'reset' && (
              <form onSubmit={handleResetPassword}>
                <div className="form-group">
                  <label className="form-label" htmlFor="reset-new-pw">
                    <Lock size={14} />
                    {_ts('new_password_ae3bb2')}
                  </label>
                  <div style={{ position: 'relative' }}>
                    <input
                      id="reset-new-pw"
                      type={showNewPw ? 'text' : 'password'}
                      required
                      minLength={8}
                      placeholder={_ts('min_8_chars_with_letter_number_79f6ff')}
                      className="form-input"
                      style={{ paddingRight: '40px' }}
                      value={newPassword}
                      onChange={(event) => setNewPassword(event.target.value)}
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPw((v) => !v)}
                      aria-label={showNewPw ? _ts('hide_new_password_55b4b4') : _ts('show_new_password_5205b4')}
                      style={{ position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', display: 'flex' }}
                    >
                      {showNewPw ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </div>

                <div className="form-group">
                  <label className="form-label" htmlFor="reset-confirm-pw">
                    <Lock size={14} />
                    {_ts('confirm_new_password_294ec2')}
                  </label>
                  <div style={{ position: 'relative' }}>
                    <input
                      id="reset-confirm-pw"
                      type={showConfirmPw ? 'text' : 'password'}
                      required
                      minLength={8}
                      placeholder={_ts('re_enter_new_password_4d618d')}
                      className="form-input"
                      style={{ paddingRight: '40px' }}
                      value={confirmPassword}
                      onChange={(event) => setConfirmPassword(event.target.value)}
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPw((v) => !v)}
                      aria-label={showConfirmPw ? _ts('hide_confirm_password_bf6a35') : _ts('show_confirm_password_6ff6b5')}
                      style={{ position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', display: 'flex' }}
                    >
                      {showConfirmPw ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isLoading}
                  className="btn btn-primary"
                  style={{ width: '100%', padding: '12px', marginTop: '12px' }}
                >
                  {isLoading ? _ts('saving_password_c5fcbb') : _ts('save_new_password_bbd188')}
                </button>
              </form>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
