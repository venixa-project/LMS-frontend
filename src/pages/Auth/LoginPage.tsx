import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { useAuthStore } from '../../lib/store';
import { useTranslation } from 'react-i18next';
import { LanguageSelector } from '../../components/LanguageSelector';
import { useOrganisationBranding } from '../../lib/useOrganisationBranding';
import {
  Mail,
  Lock,
  Eye,
  EyeOff,
  ArrowRight,
  AlertCircle,
  X,
  FileText,
  ShieldCheck,
} from 'lucide-react';
import { PRIVACY_POLICY, TERMS_AND_CONDITIONS, LegalDocument } from '../../data/legalPolicies';
import { isValidEmail, isValidPhone } from '../../lib/validation';

export const LoginPage: React.FC = () => {
  const { t: _ts } = useTranslation('screens');
  const { t } = useTranslation('common');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [acceptedPolicies, setAcceptedPolicies] = useState(false);
  const [policyError, setPolicyError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});
  const [activeLegalDoc, setActiveLegalDoc] = useState<'privacy' | 'terms' | null>(null);

  const { login, isLoading, error, clearError, isAuthenticated, user } = useAuthStore();
  const { companyName, companyLogo } = useOrganisationBranding();
  const navigate = useNavigate();
  const location = useLocation();

  const brandTitle = companyName || 'VeniLearn';

  const searchParams = new URLSearchParams(location.search);
  const redirectQuery = searchParams.get('redirect');
  const from = (location.state as { from?: { pathname?: string } })?.from?.pathname || (redirectQuery ? decodeURIComponent(redirectQuery) : undefined);

  useEffect(() => {
    try {
      localStorage.removeItem('venilearn_remembered_login');
    } catch {
      // Ignore storage cleanup errors
    }

    // Warm up backend & preload dashboard chunks in the background so post-login navigation is instant
    const timer = setTimeout(() => {
      void import('../../admin/pages/InstitutionDashboardPage').catch(() => {});
      void import('../Dashboard/TrainerDashboardPage').catch(() => {});
      void import('../Dashboard/StudentDashboard').catch(() => {});
      const apiBase = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');
      if (apiBase) {
        const healthUrl = apiBase.endsWith('/api/v1') ? `${apiBase.slice(0, -7)}/health` : `${apiBase}/health`;
        void fetch(healthUrl, { method: 'GET' }).catch(() => {});
      }
    }, 300);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (isAuthenticated && user) {
      if (user.mustChangePassword) {
        navigate('/change-password', { replace: true });
        return;
      }
      navigate(from && from !== '/login' ? from : '/dashboard', { replace: true });
    }
  }, [isAuthenticated, user, navigate, from]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPolicyError(null);
    const rawIdentifier = email.trim();
    const errs: { email?: string; password?: string } = {};

    if (!rawIdentifier) {
      errs.email = 'Email or mobile number is required.';
    } else if (!rawIdentifier.includes('@') && /^[\d+\s()-]+$/.test(rawIdentifier)) {
      if (!isValidPhone(rawIdentifier)) {
        errs.email = 'Enter a valid 10-digit mobile number (or +country code with 10-15 digits).';
      }
    } else if (!isValidEmail(rawIdentifier)) {
      errs.email = 'Please enter a valid email address or 10-digit mobile number.';
    }

    if (!password || !password.trim()) {
      errs.password = 'Password is required.';
    } else if (password.length < 6) {
      errs.password = 'Password must be at least 6 characters.';
    }

    setFieldErrors(errs);
    if (Object.keys(errs).length > 0) {
      return;
    }

    if (!acceptedPolicies) {
      setPolicyError('Please agree to the Privacy Policy and Terms and Conditions before signing in.');
      return;
    }
    sessionStorage.removeItem('venilearn_logged_out');
    clearError();
    const normalizedIdentifier = rawIdentifier.includes('@') ? rawIdentifier.toLowerCase() : rawIdentifier;
    await login(normalizedIdentifier, password, searchParams.get('tenantId') || undefined);
    const storeState = useAuthStore.getState();
    if (storeState.isAuthenticated && storeState.user) {
      if (storeState.user.mustChangePassword) {
        navigate('/change-password', { replace: true });
        return;
      }
      const target = from && from !== '/login' ? from : '/dashboard';
      navigate(target, { replace: true });
    }
  };

  return (
    <div className="venilearn-campus-login-root">
      <style>{`
        .venilearn-campus-login-root {
          height: 100vh;
          min-height: 100vh;
          width: 100%;
          position: relative;
          display: flex;
          align-items: center;
          justify-content: flex-end;
          padding: 0;
          background: #dbeafe url('/assets/campus_login_bg.jpg') no-repeat center center;
          background-size: 100% 100%;
          font-family: 'Plus Jakarta Sans', system-ui, -apple-system, sans-serif;
          overflow: hidden;
          box-sizing: border-box;
          text-rendering: optimizeLegibility;
          -webkit-font-smoothing: antialiased;
          -moz-osx-font-smoothing: grayscale;
        }

        /* Mobile Header */
        .campus-mobile-branding {
          display: none;
          margin-bottom: 18px;
          text-align: center;
        }

        /* Form Card: Light Blue Frosted Glassmorphism (Matching Reference) */
        .venilearn-glass-card {
          width: 100%;
          max-width: 415px;
          margin-right: 3.5%;
          background: linear-gradient(180deg, rgba(226, 242, 255, 0.72) 0%, rgba(244, 247, 255, 0.78) 100%);
          backdrop-filter: blur(18px) saturate(165%);
          -webkit-backdrop-filter: blur(18px) saturate(165%);
          border: 1.5px solid rgba(255, 255, 255, 0.85);
          border-radius: 28px;
          box-shadow: 
            0 20px 50px -12px rgba(15, 23, 42, 0.14),
            0 6px 20px -4px rgba(15, 23, 42, 0.06),
            inset 0 1px 1px 0 rgba(255, 255, 255, 0.92);
          padding: 28px 30px;
          z-index: 10;
          position: relative;
          box-sizing: border-box;
          animation: cardFadeSlide 0.35s ease-out;
        }

        /* 3 Role Selection Tabs (Student, Trainer, Admin) */
        .campus-role-tabs {
          display: flex;
          align-items: center;
          gap: 6px;
          margin-bottom: 20px;
          background: rgba(255, 255, 255, 0.65);
          padding: 4px;
          border-radius: 999px;
          border: 1px solid rgba(226, 232, 240, 0.85);
        }

        .campus-role-pill {
          flex: 1;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 6px;
          height: 38px;
          border: none;
          border-radius: 999px;
          background: transparent;
          color: #334155;
          font-size: 0.86rem;
          font-weight: 600;
          cursor: pointer;
          transition: all 0.2s cubic-bezier(0.16, 1, 0.3, 1);
        }

        .campus-role-pill:hover:not(.active) {
          color: #0F172A;
          background: rgba(255, 255, 255, 0.8);
        }

        .campus-role-pill.active {
          background: linear-gradient(135deg, #6347EA 0%, #4F46E5 100%);
          border-color: transparent;
          color: #FFFFFF;
          font-weight: 700;
          box-shadow: 0 4px 14px rgba(99, 71, 234, 0.32);
        }

        /* Universal Laptop Screen Calibration (1280x720, 1366x768, 1440x900) */
        @media (max-height: 800px) and (min-width: 961px) {
          .venilearn-glass-card {
            padding: 22px 28px;
            max-width: 405px;
            margin-right: 5.5%;
          }
          .venilearn-title {
            font-size: 1.85rem;
            margin-bottom: 3px;
          }
          .venilearn-subtitle {
            margin-bottom: 12px;
            font-size: 0.86rem;
          }
          .campus-role-tabs {
            margin-bottom: 12px;
          }
          .campus-field-group {
            margin-bottom: 10px;
          }
          .campus-input {
            height: 46px !important;
          }
          .campus-options-row {
            margin-bottom: 14px;
          }
          .campus-signin-btn {
            height: 46px;
          }
        }

        @keyframes cardFadeSlide {
          from {
            opacity: 0;
            transform: translateY(8px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }

        /* Typography matching Reference Image 1 */
        .venilearn-title {
          font-size: 2.25rem;
          font-weight: 800;
          color: #0F172A;
          margin: 0 0 6px 0;
          letter-spacing: -0.035em;
          line-height: 1.2;
          text-align: center;
        }

        .venilearn-subtitle {
          font-size: 0.95rem;
          color: #64748B;
          margin: 0 0 26px 0;
          text-align: center;
          font-weight: 500;
          line-height: 1.45;
        }

        /* Form Controls */
        .campus-field-group {
          margin-bottom: 18px;
          position: relative;
        }

        .campus-input-container {
          position: relative;
          display: flex;
          align-items: center;
          width: 100%;
        }

        .campus-input-icon {
          position: absolute;
          left: 18px;
          color: #64748B;
          pointer-events: none;
          transition: color 0.2s ease;
        }

        .campus-input {
          width: 100%;
          height: 52px;
          padding: 14px 16px 14px 50px;
          background: rgba(255, 255, 255, 0.85) !important;
          background-color: rgba(255, 255, 255, 0.85) !important;
          backdrop-filter: blur(10px);
          -webkit-backdrop-filter: blur(10px);
          border: 1.5px solid rgba(226, 232, 240, 0.9) !important;
          border-radius: 16px !important;
          font-size: 0.95rem !important;
          color: #0F172A !important;
          -webkit-text-fill-color: #0F172A !important;
          outline: none !important;
          transition: all 0.2s ease !important;
          box-sizing: border-box !important;
          box-shadow: 0 1px 3px rgba(15, 23, 42, 0.04) !important;
        }

        .campus-input::placeholder {
          color: #64748B !important;
          -webkit-text-fill-color: #64748B !important;
          font-weight: 400;
        }

        .campus-input:focus {
          background: #FFFFFF !important;
          background-color: #FFFFFF !important;
          border-color: #6366F1 !important;
          box-shadow: 0 0 0 4px rgba(99, 102, 241, 0.18), 0 4px 12px rgba(99, 102, 241, 0.08) !important;
        }

        .campus-input:focus + .campus-input-icon {
          color: #6366F1 !important;
        }

        /* Chrome Autofill & Theme Override: prevents browser dark autofill from turning inputs black */
        .campus-input:-webkit-autofill,
        .campus-input:-webkit-autofill:hover,
        .campus-input:-webkit-autofill:focus,
        .campus-input:-webkit-autofill:active {
          -webkit-box-shadow: 0 0 0 1000px rgba(255, 255, 255, 0.96) inset !important;
          -webkit-text-fill-color: #0F172A !important;
          box-shadow: 0 0 0 1000px rgba(255, 255, 255, 0.96) inset !important;
          transition: background-color 5000s ease-in-out 0s !important;
        }

        .campus-input-password {
          padding-right: 50px;
        }

        .campus-eye-toggle {
          position: absolute;
          right: 14px;
          background: transparent;
          border: none;
          color: #64748B;
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 6px;
          border-radius: 6px;
          transition: color 0.2s ease;
        }

        .campus-eye-toggle:hover {
          color: #1E293B;
        }

        /* Options Row: Remember Me & Forgot Password */
        .campus-options-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          margin-bottom: 22px;
          font-size: 0.9rem;
        }

        .campus-remember-label {
          display: flex;
          align-items: center;
          gap: 8px;
          color: #334155;
          cursor: pointer;
          font-weight: 500;
          user-select: none;
        }

        .campus-remember-checkbox {
          accent-color: #4F46E5;
          width: 17px;
          height: 17px;
          border-radius: 5px;
          cursor: pointer;
        }

        .campus-forgot-link {
          color: #4F46E5;
          font-weight: 600;
          text-decoration: none;
          transition: color 0.2s ease;
        }

        .campus-forgot-link:hover {
          color: #3730A3;
          text-decoration: underline;
        }

        /* Prominent Sign In Button */
        .campus-signin-btn {
          width: 100%;
          height: 52px;
          padding: 0 24px;
          border: none;
          border-radius: 16px;
          background: linear-gradient(90deg, #635BFF 0%, #4F6BFF 50%, #3B82F6 100%);
          color: #FFFFFF;
          font-size: 1.05rem;
          font-weight: 700;
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          box-shadow: 0 12px 24px -5px rgba(79, 107, 255, 0.42);
          transition: all 0.2s cubic-bezier(0.16, 1, 0.3, 1);
        }

        .campus-signin-btn:hover:not(:disabled) {
          transform: translateY(-1.5px);
          box-shadow: 0 16px 28px -5px rgba(99, 102, 241, 0.58);
          background: linear-gradient(135deg, #5558E8 0%, #2563EB 100%);
        }

        .campus-signin-btn:active:not(:disabled) {
          transform: translateY(0);
        }

        .campus-signin-btn:disabled {
          opacity: 0.7;
          cursor: not-allowed;
        }

        /* Subtle Divider matching Image 1 */
        .campus-divider {
          display: flex;
          align-items: center;
          margin: 22px 0 18px 0;
          gap: 12px;
        }

        .campus-divider-line {
          flex: 1;
          height: 1px;
          background: #E2E8F0;
        }

        .campus-divider-text {
          font-size: 0.82rem;
          color: #94A3B8;
          font-weight: 500;
          white-space: nowrap;
        }

        /* Card Footer */
        .campus-card-footer {
          text-align: center;
          font-size: 0.9rem;
          color: #475569;
        }

        .campus-create-link {
          color: #4F46E5;
          font-weight: 700;
          text-decoration: none;
          margin-left: 4px;
          transition: color 0.2s ease;
        }

        .campus-create-link:hover {
          color: #3730A3;
          text-decoration: underline;
        }

        /* Error Alert */
        .campus-error-alert {
          background: #FEF2F2;
          border: 1px solid #FCA5A5;
          color: #B91C1C;
          padding: 12px 14px;
          border-radius: 12px;
          font-size: 0.86rem;
          display: flex;
          align-items: flex-start;
          gap: 10px;
          margin-bottom: 18px;
        }

        .campus-field-label-row {
          display: none;
          align-items: center;
          gap: 6px;
          margin-bottom: 6px;
          font-size: 0.88rem;
          font-weight: 700;
          color: #0F172A;
        }

        .campus-mobile-wave {
          display: none;
        }

        /* Responsive Breakpoints: Tablet & Mobile */
        @media (max-width: 960px) {
          .venilearn-campus-login-root {
            height: auto;
            min-height: 100vh;
            overflow-x: hidden;
            overflow-y: auto;
            justify-content: center;
            align-items: center;
            padding: 24px 16px 36px 16px;
            background: #dbeafe url('/assets/mobile_seamless_bg_4k.jpg') no-repeat center center;
            background-size: cover;
          }
          .campus-desktop-branding-col {
            display: none;
          }
          .campus-mobile-branding {
            display: flex;
            flex-direction: column;
            align-items: center;
            margin-bottom: 18px;
            width: 100%;
          }
          .campus-mobile-subtitle-row {
            display: flex;
            align-items: center;
            justify-content: center;
            margin-top: 6px;
            width: 100%;
            max-width: 340px;
          }
          .campus-mobile-subtitle-line {
            flex: 1;
            height: 1.2px;
            background: rgba(99, 102, 241, 0.35);
            margin: 0 8px;
          }
          .campus-field-label-row {
            display: flex;
          }
          .venilearn-glass-card {
            width: 100%;
            max-width: 420px;
            min-width: 0;
            margin-right: 0;
            background: rgba(255, 255, 255, 0.66);
            backdrop-filter: blur(28px) saturate(190%);
            -webkit-backdrop-filter: blur(28px) saturate(190%);
            border: 1.5px solid rgba(255, 255, 255, 0.88);
            border-radius: 32px;
            padding: 30px 22px;
            box-shadow: 0 20px 45px -10px rgba(15, 23, 42, 0.16);
          }
          .campus-mobile-wave {
            display: flex;
            align-items: center;
            justify-content: center;
            margin-top: 22px;
            width: 100%;
            max-width: 420px;
            padding: 10px 16px;
            border-radius: 20px;
            background: linear-gradient(135deg, #4F46E5 0%, #2563EB 100%);
            color: #FFFFFF;
            font-size: 0.78rem;
            font-weight: 600;
            letter-spacing: 0.2px;
            text-align: center;
            box-shadow: 0 4px 14px rgba(79, 70, 229, 0.28);
          }
        }

        @media (max-width: 480px) {
          .venilearn-glass-card {
            padding: 26px 18px;
            border-radius: 28px;
          }
          .venilearn-title {
            font-size: 1.8rem;
          }
          .campus-options-row {
            font-size: 0.84rem;
          }
        }
      `}</style>

      <div className="venilearn-glass-card">
        {/* Card Top Logo (Shown on mobile) */}
        <div className="campus-mobile-branding">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '10px', marginBottom: '6px' }}>
            <img
              src="/assets/venilearn-symbol.png"
              alt="VeniLearn"
              style={{
                width: '44px',
                height: '44px',
                objectFit: 'contain',
              }}
            />
            <div style={{ textAlign: 'left', lineHeight: 1.1 }}>
              <div style={{ fontSize: '1.35rem', fontWeight: 800, color: '#1E1B4B', letterSpacing: '-0.02em' }}>{_ts('venilearn_f9c725')}</div>
              <div style={{ fontSize: '0.78rem', fontWeight: 800, color: '#312E81', letterSpacing: '0.04em' }}>{_ts('ai_enabled_learning_management_s_5e3cf1')}</div>
            </div>
          </div>
          <div style={{ fontSize: '0.86rem', color: '#4F46E5', fontWeight: 700, marginTop: '2px' }}>{_ts('learn_grow_achieve_6b70b5')}</div>
          <div className="campus-mobile-subtitle-row">
            <div className="campus-mobile-subtitle-line" />
            <span style={{ fontSize: '0.74rem', color: '#475569', fontWeight: 500, whiteSpace: 'nowrap' }}>
              {_ts('your_complete_learning_platform__1ede28')}
            </span>
            <div className="campus-mobile-subtitle-line" />
          </div>
        </div>

        {/* Language Selector Bar */}
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '8px' }}>
          <LanguageSelector syncBackend={false} />
        </div>

        {/* Card Title & Subtitle */}
        <h1 className="venilearn-title">{t('welcome', { defaultValue: 'Welcome Back!' })}</h1>
        <p className="venilearn-subtitle">{t('signInSubtitle', { defaultValue: 'Sign in to continue your learning journey' })}</p>

        {/* Error Alert */}
        {error && (
          <div className="campus-error-alert">
            <AlertCircle size={18} style={{ flexShrink: 0, marginTop: '2px' }} />
            <div>
              <div style={{ fontWeight: 600 }}>{error}</div>
            </div>
          </div>
        )}

        {/* Login Form */}
        <form onSubmit={handleSubmit} autoComplete="off" noValidate>
          {/* Email or Mobile Number Field */}
          <div className="campus-field-group">
            <div className="campus-field-label-row">
              <Mail size={14} style={{ color: '#0F172A' }} />
              <span>{t('emailOrMobile', { defaultValue: 'Email or Mobile Number' })}</span>
            </div>
            <div className="campus-input-container">
              <Mail size={19} className="campus-input-icon" />
              <input
                type="text"
                required
                data-allow-custom="true"
                autoComplete="username"
                placeholder="Enter email or mobile number"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (fieldErrors.email) setFieldErrors((p) => ({ ...p, email: undefined }));
                  if (error) clearError();
                }}
                className="campus-input"
              />
            </div>
            {fieldErrors.email && (
              <div style={{ color: '#DC2626', fontSize: '0.78rem', fontWeight: 600, marginTop: '5px' }}>
                {fieldErrors.email}
              </div>
            )}
          </div>

          {/* Password Field */}
          <div className="campus-field-group">
            <div className="campus-field-label-row">
              <Lock size={14} style={{ color: '#0F172A' }} />
              <span>{_ts('password_dc647e')}</span>
            </div>
            <div className="campus-input-container">
              <Lock size={19} className="campus-input-icon" />
              <input
                type={showPassword ? 'text' : 'password'}
                required
                data-allow-custom="true"
                autoComplete="new-password"
                placeholder={_ts('password_dc647e')}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (fieldErrors.password) setFieldErrors((p) => ({ ...p, password: undefined }));
                  if (error) clearError();
                }}
                className="campus-input campus-input-password"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                aria-label={showPassword ? _ts('hide_password_3f5b7a') : _ts('show_password_a1cc7b')}
                className="campus-eye-toggle"
              >
                {showPassword ? <EyeOff size={19} /> : <Eye size={19} />}
              </button>
            </div>
            {fieldErrors.password && (
              <div style={{ color: '#DC2626', fontSize: '0.78rem', fontWeight: 600, marginTop: '5px' }}>
                {fieldErrors.password}
              </div>
            )}
          </div>

          {/* Forgot Password */}
          <div className="campus-options-row" style={{ justifyContent: 'flex-end' }}>
            <Link to="/forgot-password" className="campus-forgot-link">
              {_ts('forgot_password_8458ba')}
            </Link>
          </div>

          {/* Privacy Policy & Terms Consent */}
          <div style={{ marginBottom: '16px' }}>
            <label
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: '10px',
                fontSize: '0.84rem',
                lineHeight: 1.45,
                color: '#334155',
                cursor: 'pointer',
                userSelect: 'none',
              }}
            >
              <input
                type="checkbox"
                checked={acceptedPolicies}
                onChange={(e) => {
                  setAcceptedPolicies(e.target.checked);
                  if (e.target.checked) setPolicyError(null);
                }}
                style={{
                  width: '17px',
                  height: '17px',
                  marginTop: '2px',
                  accentColor: '#4F46E5',
                  cursor: 'pointer',
                  flexShrink: 0,
                }}
              />
              <span>
                {_ts('by_signing_in_you_agree_to_a8d522')}{' '}
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setActiveLegalDoc('privacy');
                  }}
                  style={{
                    background: 'none',
                    border: 'none',
                    padding: 0,
                    color: '#D97706',
                    fontWeight: 700,
                    textDecoration: 'underline',
                    cursor: 'pointer',
                    fontSize: 'inherit',
                    fontFamily: 'inherit',
                  }}
                >
                  {_ts('privacy_policy_fa2ead')}
                </button>{' '}
                {_ts('and_be5d5d')}{' '}
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setActiveLegalDoc('terms');
                  }}
                  style={{
                    background: 'none',
                    border: 'none',
                    padding: 0,
                    color: '#D97706',
                    fontWeight: 700,
                    textDecoration: 'underline',
                    cursor: 'pointer',
                    fontSize: 'inherit',
                    fontFamily: 'inherit',
                  }}
                >
                  {_ts('terms_and_conditions_97abaa')}
                </button>
              </span>
            </label>
            {policyError && (
              <div
                role="alert"
                style={{
                  marginTop: '8px',
                  fontSize: '0.8rem',
                  fontWeight: 600,
                  color: '#DC2626',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                }}
              >
                <AlertCircle size={14} />
                <span>{policyError}</span>
              </div>
            )}
          </div>

          {/* Purple-to-Blue Gradient Sign In Button */}
          <button
            type="submit"
            disabled={isLoading}
            className="campus-signin-btn"
          >
            {isLoading ? (
              <span>{_ts('signing_in_4381b6')}</span>
            ) : (
              <>
                <span>{t('signIn', { defaultValue: 'Sign In' })}</span>
                <ArrowRight size={18} strokeWidth={2.4} />
              </>
            )}
          </button>
        </form>

        {/* Footer: Sign Up Link */}
        <div className="campus-card-footer" style={{ marginTop: '22px' }}>
          {_ts('don_t_have_an_account_a5f612')}{' '}
          <Link to="/register" className="campus-create-link">
            {_ts('sign_up_d9776f')}
          </Link>
        </div>

        {/* Mobile Curved Wave Footer */}
        <div className="campus-mobile-wave">
          {_ts('venilearn_lms_educational_excell_cf6c3d')}
        </div>
      </div>

      {/* Legal Policy Modal (Privacy Policy / Terms & Conditions) */}
      {activeLegalDoc && (() => {
        const doc: LegalDocument = activeLegalDoc === 'privacy' ? PRIVACY_POLICY : TERMS_AND_CONDITIONS;
        return (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={doc.title}
            onClick={() => setActiveLegalDoc(null)}
            style={{
              position: 'fixed',
              inset: 0,
              background: 'rgba(15, 23, 42, 0.72)',
              backdropFilter: 'blur(6px)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '20px',
              zIndex: 1000,
            }}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              style={{
                width: '100%',
                maxWidth: '760px',
                maxHeight: '86vh',
                background: '#FFFFFF',
                color: '#0F172A',
                borderRadius: '20px',
                boxShadow: '0 24px 60px rgba(15, 23, 42, 0.35)',
                display: 'flex',
                flexDirection: 'column',
                overflow: 'hidden',
              }}
            >
              {/* Modal Header */}
              <div
                style={{
                  padding: '18px 24px',
                  background: 'linear-gradient(120deg, #4F46E5 0%, #3B82F6 100%)',
                  color: '#FFFFFF',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '12px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  {activeLegalDoc === 'privacy' ? <ShieldCheck size={22} /> : <FileText size={22} />}
                  <div>
                    <h2 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800, color: '#FFFFFF' }}>
                      {doc.title}
                    </h2>
                    <div style={{ fontSize: '0.75rem', opacity: 0.9 }}>
                      {_ts('effective_date_60edb6')} {doc.effectiveDate} {_ts('bull_last_updated_204310')} {doc.lastUpdated} {_ts('bull_venixa_private_limited_indi_5b2e83')}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveLegalDoc(null)}
                  aria-label={_ts('close_d3d2e6')}
                  style={{
                    background: 'rgba(255,255,255,0.2)',
                    border: 'none',
                    color: '#FFFFFF',
                    borderRadius: '8px',
                    width: '32px',
                    height: '32px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                  }}
                >
                  <X size={18} />
                </button>
              </div>

              {/* Modal Body */}
              <div style={{ padding: '22px 26px', overflowY: 'auto', fontSize: '0.88rem', lineHeight: 1.65, color: '#334155' }}>
                {doc.intro.map((p, idx) => (
                  <p key={idx} style={{ margin: '0 0 12px' }}>{p}</p>
                ))}

                {doc.sections.map((sec, sIdx) => (
                  <div key={sIdx} style={{ marginTop: '18px' }}>
                    <h3 style={{ margin: '0 0 8px', fontSize: '0.98rem', fontWeight: 800, color: '#0F172A' }}>
                      {sec.title}
                    </h3>
                    {sec.paragraphs.map((p, pIdx) => (
                      <p key={pIdx} style={{ margin: '0 0 8px' }}>{p}</p>
                    ))}
                    {sec.bullets && (
                      <ul style={{ margin: '6px 0 10px', paddingLeft: '20px' }}>
                        {sec.bullets.map((b, bIdx) => (
                          <li key={bIdx} style={{ marginBottom: '4px' }}>{b}</li>
                        ))}
                      </ul>
                    )}
                    {sec.subsections?.map((sub, subIdx) => (
                      <div key={subIdx} style={{ marginTop: '10px', paddingLeft: '12px', borderLeft: '3px solid #E2E8F0' }}>
                        <h4 style={{ margin: '0 0 4px', fontSize: '0.9rem', fontWeight: 700, color: '#1E293B' }}>
                          {sub.subtitle}
                        </h4>
                        {sub.paragraphs.map((sp, spIdx) => (
                          <p key={spIdx} style={{ margin: '0 0 6px' }}>{sp}</p>
                        ))}
                      </div>
                    ))}
                  </div>
                ))}
              </div>

              {/* Modal Footer */}
              <div
                style={{
                  padding: '14px 24px',
                  borderTop: '1px solid #E2E8F0',
                  background: '#F8FAFC',
                  display: 'flex',
                  justifyContent: 'flex-end',
                  gap: '10px',
                }}
              >
                <button
                  type="button"
                  onClick={() => setActiveLegalDoc(null)}
                  style={{
                    padding: '8px 16px',
                    borderRadius: '10px',
                    border: '1px solid #CBD5E1',
                    background: '#FFFFFF',
                    color: '#334155',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  {_ts('close_d3d2e6')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAcceptedPolicies(true);
                    setPolicyError(null);
                    setActiveLegalDoc(null);
                  }}
                  style={{
                    padding: '8px 18px',
                    borderRadius: '10px',
                    border: 'none',
                    background: 'linear-gradient(135deg, #4F46E5, #2563EB)',
                    color: '#FFFFFF',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  {_ts('i_agree_amp_continue_e10559')}
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
