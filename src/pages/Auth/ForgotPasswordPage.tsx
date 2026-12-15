import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Mail, ShieldCheck } from 'lucide-react';
import { apiClient } from '../../lib/apiClient';

type ResetStep = 'email' | 'reset-email-sent';

export const ForgotPasswordPage: React.FC = () => {
  const [email, setEmail] = useState('');
  const [step, setStep] = useState<ResetStep>('email');
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [statusMessage, setStatusMessage] = useState('');

  const getErrorMessage = (error: unknown) =>
    error instanceof Error ? error.message : 'Unable to continue. Please try again.';

  const handleRequestResetLink = async (event: React.FormEvent) => {
    event.preventDefault();
    setIsLoading(true);
    setErrorMessage('');
    setStatusMessage('');

    try {
      const normalizedEmail = email.trim().toLowerCase();
      const response = await apiClient.post<{ message?: string }>('/auth/forgot-password', {
        email: normalizedEmail,
      });
      setEmail(normalizedEmail);
      setStatusMessage(
        response.message || 'If that email exists in our records, a password reset link has been sent.'
      );
      setStep('reset-email-sent');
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
            <p className="text-secondary text-sm" style={{ marginBottom: '12px', lineHeight: 1.5 }}>
              We sent a direct password reset link to <strong>{email}</strong>.
            </p>
            <p className="text-secondary text-sm" style={{ marginBottom: '24px', lineHeight: 1.5 }}>
              Click the link in your email to open the password update page and set a new password. The link expires in 1 hour.
            </p>

            <Link to="/login" className="btn btn-primary" style={{ width: '100%' }}>
              Return to Login
            </Link>
            <button
              type="button"
              className="btn btn-link"
              onClick={returnToEmailStep}
              style={{ marginTop: '12px' }}
            >
              Try another email
            </button>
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
              Reset your password
            </h2>
            <p className="text-secondary text-sm" style={{ marginBottom: '24px' }}>
              Enter your registered email address and we will send you a direct password reset link.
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

            <form onSubmit={handleRequestResetLink}>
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
                {isLoading ? 'Sending reset link...' : 'Send Reset Link'}
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
};
