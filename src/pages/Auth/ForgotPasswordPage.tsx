import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, KeyRound, Mail, ShieldCheck } from 'lucide-react';
import { apiClient } from '../../lib/apiClient';

type ResetStep = 'email' | 'otp' | 'reset-email-sent';

export const ForgotPasswordPage: React.FC = () => {
  const [email, setEmail] = useState('');
  const [challengeId, setChallengeId] = useState('');
  const [otp, setOtp] = useState('');
  const [step, setStep] = useState<ResetStep>('email');
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [statusMessage, setStatusMessage] = useState('');

  const getErrorMessage = (error: unknown) =>
    error instanceof Error ? error.message : 'Unable to continue. Please try again.';

  const requestOtp = async (targetEmail: string) => {
    const response = await apiClient.post<{ challengeId: string }>('/auth/forgot-password', {
      email: targetEmail,
    });
    setChallengeId(response.data.challengeId);
    setOtp('');
    setStatusMessage(response.message);
  };

  const handleRequestOtp = async (event: React.FormEvent) => {
    event.preventDefault();
    setIsLoading(true);
    setErrorMessage('');
    setStatusMessage('');

    try {
      const normalizedEmail = email.trim();
      await requestOtp(normalizedEmail);
      setEmail(normalizedEmail);
      setStep('otp');
    } catch (error) {
      setErrorMessage(getErrorMessage(error));
    } finally {
      setIsLoading(false);
    }
  };

  const handleVerifyOtp = async (event: React.FormEvent) => {
    event.preventDefault();
    setIsLoading(true);
    setErrorMessage('');
    setStatusMessage('');

    try {
      const response = await apiClient.post('/auth/verify-password-reset-otp', {
        challengeId,
        otp,
      });
      setStatusMessage(response.message);
      setStep('reset-email-sent');
    } catch (error) {
      setErrorMessage(getErrorMessage(error));
    } finally {
      setIsLoading(false);
    }
  };

  const handleResendOtp = async () => {
    setIsLoading(true);
    setErrorMessage('');
    setStatusMessage('');

    try {
      await requestOtp(email);
      setStatusMessage('If an account exists for this email, a new verification code has been sent.');
    } catch (error) {
      setErrorMessage(getErrorMessage(error));
    } finally {
      setIsLoading(false);
    }
  };

  const returnToEmailStep = () => {
    setStep('email');
    setChallengeId('');
    setOtp('');
    setErrorMessage('');
    setStatusMessage('');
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
        maxWidth: '480px',
        background: 'var(--bg-surface)',
        border: '1px solid var(--border-subtle)',
        borderRadius: 'var(--radius-xl)',
        padding: '36px',
        boxShadow: 'var(--shadow-xl)'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '24px' }}>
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
            Back to login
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

        {step === 'reset-email-sent' ? (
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

            <h2 style={{ fontSize: '1.3rem', marginBottom: '8px' }}>Check your email</h2>
            <p className="text-secondary text-sm" style={{ marginBottom: '20px', lineHeight: 1.5 }}>
              {statusMessage || 'If an account matches this email, a password reset link has been sent.'}
            </p>
            <p className="text-secondary text-sm" style={{ marginBottom: '24px', lineHeight: 1.5 }}>
              The reset link expires in one hour and can only be used once.
            </p>

            <Link to="/login" className="btn btn-primary" style={{ width: '100%' }}>
              Return to Login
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
              {step === 'email' ? <ShieldCheck size={24} /> : <KeyRound size={24} />}
            </div>

            <h2 style={{ fontSize: '1.4rem', marginBottom: '8px' }}>
              {step === 'email' ? 'Reset your password' : 'Verify your email'}
            </h2>
            <p className="text-secondary text-sm" style={{ marginBottom: '24px' }}>
              {step === 'email'
                ? 'Enter your registered email. We will send a verification code before emailing a reset link.'
                : `Enter the 6-digit code sent to ${email}. After verification, we will email you a password reset link.`}
            </p>

            {errorMessage && (
              <p role="alert" className="text-sm" style={{ color: 'var(--danger)', marginBottom: '16px' }}>
                {errorMessage}
              </p>
            )}
            {statusMessage && (
              <p role="status" className="text-sm" style={{ color: 'var(--text-muted)', marginBottom: '16px' }}>
                {statusMessage}
              </p>
            )}

            {step === 'email' ? (
              <form onSubmit={handleRequestOtp}>
                <div className="form-group">
                  <label className="form-label" htmlFor="reset-email">
                    <Mail size={14} />
                    Work Email Address
                  </label>
                  <input
                    id="reset-email"
                    type="email"
                    required
                    autoComplete="email"
                    placeholder="name@organization.com"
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
                  {isLoading ? 'Sending verification code...' : 'Send Verification Code'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleVerifyOtp}>
                <div className="form-group">
                  <label className="form-label" htmlFor="reset-otp">
                    <KeyRound size={14} />
                    6-digit verification code
                  </label>
                  <input
                    id="reset-otp"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    pattern="[0-9]{6}"
                    maxLength={6}
                    required
                    placeholder="Enter code"
                    className="form-input"
                    value={otp}
                    onChange={(event) => setOtp(event.target.value.replace(/\D/g, '').slice(0, 6))}
                  />
                </div>

                <button
                  type="submit"
                  disabled={isLoading || otp.length !== 6}
                  className="btn btn-primary"
                  style={{ width: '100%', padding: '12px', marginTop: '12px' }}
                >
                  {isLoading ? 'Verifying code...' : 'Verify and Email Reset Link'}
                </button>

                <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '18px' }}>
                  <button type="button" className="btn btn-link" onClick={returnToEmailStep} disabled={isLoading}>
                    Change email
                  </button>
                  <button type="button" className="btn btn-link" onClick={handleResendOtp} disabled={isLoading}>
                    Resend code
                  </button>
                </div>
              </form>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
