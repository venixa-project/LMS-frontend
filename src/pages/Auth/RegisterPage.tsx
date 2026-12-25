import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuthStore } from '../../lib/store';
import { apiClient } from '../../lib/apiClient';
import { isValidEmail } from '../../lib/validation';
import { subscriptionApi, PlanFeature } from '../../lib/subscriptionApi';
import {
  Mail,
  Lock,
  Eye,
  EyeOff,
  ArrowRight,
  ArrowLeft,
  Check,
  AlertCircle,
  CheckCircle2,
  Zap,
  CreditCard,
  Shield,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';

export const RegisterPage: React.FC = () => {
  const { t: _ts } = useTranslation('screens');
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Institution SaaS Plan & Onboarding State
  const [currentInstStep, setCurrentInstStep] = useState<1 | 2 | 3>(1);
  const [plans, setPlans] = useState<PlanFeature[]>([]);
  const [selectedPlanTier, setSelectedPlanTier] = useState<string>('professional');
  const [billingFrequency, setBillingFrequency] = useState<'monthly' | 'annual'>('monthly');

  const [institutionName, setInstitutionName] = useState('');
  const [adminName, setAdminName] = useState('');
  const [instEmail, setInstEmail] = useState('');
  const [instPhone, setInstPhone] = useState('');
  const [city, setCity] = useState('Vijayawada');
  const [state, setState] = useState('Andhra Pradesh');
  const [address, setAddress] = useState('');
  const [gstin, setGstin] = useState('');
  const [businessType, setBusinessType] = useState('higher_education');
  const [instPassword, setInstPassword] = useState('');

  // WhatsApp OTP Verification State
  const [otpCode, setOtpCode] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otpVerified, setOtpVerified] = useState(false);
  const [isSendingOtp, setIsSendingOtp] = useState(false);
  const [isVerifyingOtp, setIsVerifyingOtp] = useState(false);
  const [otpNotice, setOtpNotice] = useState<string | null>(null);

  const [onboardedTenant, setOnboardedTenant] = useState<any | null>(null);

  const { login } = useAuthStore();
  const navigate = useNavigate();

  useEffect(() => {
    subscriptionApi.getPlans().then((data) => {
      if (data && data.length > 0) setPlans(data);
    });
  }, []);

  const validateInstitutionDetails = (): string | null => {
    const instTrim = institutionName.trim();
    if (instTrim.length < 2 || !/[A-Za-z]/.test(instTrim)) {
      return 'Institution / Academy Name must contain at least 2 characters with letters.';
    }
    const adminTrim = adminName.trim();
    if (adminTrim.length < 2 || /\d/.test(adminTrim) || !/^[A-Za-z\s.'-]+$/.test(adminTrim)) {
      return 'Dean / Director Name can only contain letters, spaces, dots, and hyphens (no numbers).';
    }
    if (!isValidEmail(instEmail)) {
      return 'Please enter a valid email address (official or personal, e.g. name@gmail.com).';
    }
    const cleanPhone = instPhone.replace(/[^\d]/g, '');
    if (!/^[6-9]\d{9}$/.test(cleanPhone)) {
      return 'Enter a valid 10-digit Indian mobile number starting with 6–9.';
    }
    const cityTrim = city.trim();
    const stateTrim = state.trim();
    if (cityTrim.length < 2 || /\d/.test(cityTrim) || stateTrim.length < 2 || /\d/.test(stateTrim)) {
      return 'City and State must be valid names without numbers.';
    }
    if (!instPassword || instPassword.length < 8 || !/[A-Za-z]/.test(instPassword) || !/\d/.test(instPassword)) {
      return 'Admin Password must be at least 8 characters with at least one letter and one number.';
    }
    return null;
  };

  const handleSendSignupOtp = async () => {
    setErrorMessage(null);
    setOtpNotice(null);
    if (!isValidEmail(instEmail)) {
      setErrorMessage('Please enter a valid email address (official or personal) first.');
      return;
    }
    const cleanPhone = instPhone.replace(/[^\d]/g, '');
    if (!/^[6-9]\d{9}$/.test(cleanPhone)) {
      setErrorMessage('Enter a valid 10-digit Indian mobile number starting with 6–9.');
      return;
    }

    setIsSendingOtp(true);
    try {
      await apiClient.post('/auth/send-signup-otp', {
        phone: cleanPhone,
        email: instEmail.trim().toLowerCase(),
        name: adminName.trim() || undefined,
        channel: 'whatsapp',
      });
      setOtpSent(true);
      setOtpVerified(false);
      setOtpNotice(`OTP sent to WhatsApp (+91 ${cleanPhone}).`);
    } catch (err: any) {
      setErrorMessage(err?.message || 'Failed to send WhatsApp OTP. Please verify your mobile number.');
    } finally {
      setIsSendingOtp(false);
    }
  };

  const handleVerifySignupOtp = async () => {
    setErrorMessage(null);
    const cleanPhone = instPhone.replace(/[^\d]/g, '');
    if (!/^\d{6}$/.test(otpCode.trim())) {
      setErrorMessage('Please enter the 6-digit OTP.');
      return;
    }

    setIsVerifyingOtp(true);
    try {
      await apiClient.post('/auth/verify-signup-otp', {
        phone: cleanPhone,
        email: instEmail.trim().toLowerCase(),
        otp: otpCode.trim(),
      });
      setOtpVerified(true);
      setOtpNotice('Contact verified via OTP.');
    } catch (err: any) {
      setErrorMessage(err?.message || 'Invalid or expired OTP.');
    } finally {
      setIsVerifyingOtp(false);
    }
  };

  const handleInstitutionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    if (!institutionName.trim() || !adminName.trim() || !instEmail.trim() || !instPhone.trim() || !instPassword.trim()) {
      setErrorMessage('Please fill in all required institution fields.');
      return;
    }

    if (!isValidEmail(instEmail)) {
      setErrorMessage('Please enter a valid email address (official or personal, e.g. name@gmail.com).');
      return;
    }

    if (!otpVerified) {
      setErrorMessage('Please verify your mobile number or email via OTP before completing registration.');
      return;
    }

    if (instPassword.length < 8) {
      setErrorMessage('Admin password must be at least 8 characters.');
      return;
    }

    setIsLoading(true);

    try {
      // 1. Ensure Razorpay SDK is loaded
      const isLoaded = await subscriptionApi.loadRazorpaySdk();
      if (!isLoaded) {
        throw new Error('Unable to connect to Razorpay payment gateway. Please check your connection.');
      }

      // 2. Create order on Product Admin
      const order = await subscriptionApi.createOrder({
        productType: 'lms',
        planTier: selectedPlanTier,
        billingFrequency,
        businessName: institutionName.trim(),
        email: instEmail.trim().toLowerCase(),
        phone: instPhone.trim(),
      });

      // 3. Launch Razorpay Checkout Modal
      const options = {
        key: order.keyId,
        amount: order.amount,
        currency: order.currency || 'INR',
        name: 'VeniSuite - LMS Academy',
        description: `${order.plan?.name || 'LMS Subscription'} (${billingFrequency})`,
        image: '/assets/campus_login_bg.jpg',
        order_id: order.orderId,
        prefill: {
          name: adminName,
          email: instEmail,
          contact: instPhone,
        },
        theme: {
          color: '#f59e0b',
        },
        handler: async (response: any) => {
          try {
            setIsLoading(true);
            const verified = await subscriptionApi.verifyAndOnboard({
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
              registrationData: {
                productType: 'lms',
                businessName: institutionName.trim(),
                ownerName: adminName.trim(),
                email: instEmail.trim().toLowerCase(),
                phone: instPhone.trim(),
                city: city.trim(),
                state: state.trim(),
                address: address.trim(),
                gstin: gstin.trim(),
                businessType: businessType,
                licenseTier: selectedPlanTier,
                billingFrequency,
                adminPassword: instPassword,
              },
            });

            setOnboardedTenant(verified);
          } catch (verifyErr: any) {
            setErrorMessage(verifyErr.message || 'Payment verification failed.');
          } finally {
            setIsLoading(false);
          }
        },
        modal: {
          ondismiss: () => {
            setIsLoading(false);
          },
        },
      };

      const rzpInstance = new (window as any).Razorpay(options);
      rzpInstance.open();
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to initialize payment checkout.');
      setIsLoading(false);
    }
  };

  return (
    <div className="venilearn-campus-login-root">
      <style>{`
        .venilearn-campus-login-root {
          min-height: 100vh;
          width: 100vw;
          position: relative;
          display: flex;
          align-items: center;
          justify-content: flex-end;
          padding: 24px 0;
          background: #dbeafe url('/assets/campus_login_bg.jpg') no-repeat center center;
          background-size: cover;
          font-family: 'Plus Jakarta Sans', system-ui, -apple-system, sans-serif;
          overflow-x: hidden;
          overflow-y: auto;
          box-sizing: border-box;
          text-rendering: optimizeLegibility;
          -webkit-font-smoothing: antialiased;
        }

        .campus-vignette-overlay {
          position: absolute;
          inset: 0;
          background: radial-gradient(circle at 80% 50%, rgba(255,255,255,0.04) 0%, rgba(15, 23, 42, 0.06) 100%);
          pointer-events: none;
        }

        .venilearn-glass-card {
          width: 100%;
          max-width: 490px;
          margin-right: 5%;
          background: rgba(255, 255, 255, 0.88);
          backdrop-filter: blur(28px) saturate(190%);
          -webkit-backdrop-filter: blur(28px) saturate(190%);
          border: 1.5px solid rgba(255, 255, 255, 0.94);
          border-radius: 28px;
          box-shadow: 
            0 24px 60px -12px rgba(15, 23, 42, 0.16),
            0 8px 24px -4px rgba(15, 23, 42, 0.08),
            inset 0 1px 1px 0 rgba(255, 255, 255, 0.95);
          padding: 26px 28px;
          z-index: 10;
          position: relative;
          box-sizing: border-box;
        }

        .campus-role-tabs {
          display: flex;
          align-items: center;
          gap: 6px;
          margin-bottom: 18px;
          background: rgba(241, 245, 249, 0.7);
          padding: 4px;
          border-radius: 20px;
          border: 1px solid rgba(226, 232, 240, 0.75);
        }

        .campus-role-tab {
          flex: 1;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 6px;
          padding: 7px 12px;
          border-radius: 16px;
          border: none;
          background: transparent;
          color: #64748b;
          font-size: 0.82rem;
          font-weight: 600;
          cursor: pointer;
          transition: all 0.2s cubic-bezier(0.16, 1, 0.3, 1);
        }

        .campus-role-tab.active {
          background: #4f46e5;
          color: #ffffff;
          box-shadow: 0 4px 12px rgba(79, 70, 229, 0.35);
        }

        .campus-card-header {
          text-align: center;
          margin-bottom: 16px;
        }

        .campus-card-title {
          font-size: 1.6rem;
          font-weight: 800;
          color: #0f172a;
          margin: 0 0 4px 0;
          letter-spacing: -0.025em;
        }

        .campus-card-subtitle {
          font-size: 0.83rem;
          color: #64748b;
          margin: 0;
          font-weight: 500;
        }

        .campus-field-group {
          margin-bottom: 12px;
        }

        .campus-field-label {
          display: block;
          font-size: 0.76rem;
          font-weight: 600;
          color: #1e293b;
          margin-bottom: 5px;
        }

        .campus-input-wrapper {
          position: relative;
          display: flex;
          align-items: center;
        }

        .campus-input-icon {
          position: absolute;
          left: 12px;
          color: #64748b;
          pointer-events: none;
        }

        .campus-input-field {
          width: 100%;
          height: 40px;
          padding: 0 12px 0 38px;
          border-radius: 12px;
          border: 1px solid #CBD5E1;
          background: #FFFFFF;
          font-size: 0.84rem;
          color: #0F172A;
          box-sizing: border-box;
          outline: none;
          transition: all 0.2s ease;
        }

        .campus-input-field::placeholder {
          color: #94A3B8;
        }

        .campus-input-field:focus {
          border-color: #7C3AED;
          background: #FFFFFF;
          box-shadow: 0 0 0 3px rgba(124, 58, 237, 0.16);
        }

        .campus-submit-btn {
          width: 100%;
          height: 44px;
          margin-top: 14px;
          border-radius: 14px;
          border: none;
          background: linear-gradient(135deg, #4f46e5 0%, #6366f1 100%);
          color: #ffffff;
          font-size: 0.92rem;
          font-weight: 700;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          cursor: pointer;
          transition: all 0.2s ease;
          box-shadow: 0 8px 20px -4px rgba(79, 70, 229, 0.4);
        }

        .campus-submit-btn:hover:not(:disabled) {
          transform: translateY(-1px);
          box-shadow: 0 12px 24px -4px rgba(79, 70, 229, 0.5);
        }

        .campus-card-footer {
          margin-top: 16px;
          text-align: center;
          font-size: 0.8rem;
          color: #64748b;
        }

        .campus-create-link {
          color: #4f46e5;
          font-weight: 700;
          text-decoration: none;
          margin-left: 4px;
        }

        .campus-create-link:hover {
          text-decoration: underline;
        }

        @media (max-width: 900px) {
          .venilearn-campus-login-root {
            justify-content: center;
            padding: 24px 16px;
          }
          .venilearn-glass-card {
            margin-right: 0;
            max-width: 94%;
          }
        }
      `}</style>

      <div className="campus-vignette-overlay" />

      <div className="venilearn-glass-card">
        {/* Header */}
        <div className="campus-card-header">
          <h1 className="campus-card-title">{_ts('register_institution_589b72')}</h1>
          <p className="campus-card-subtitle">{_ts('set_up_your_institution_administ_b2fb23')}</p>
        </div>

        {/* Error / Success Alerts */}
        {errorMessage && (
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            background: 'rgba(239, 68, 68, 0.1)',
            border: '1px solid rgba(239, 68, 68, 0.3)',
            borderRadius: '12px',
            padding: '10px 12px',
            marginBottom: '12px',
            color: '#dc2626',
            fontSize: '0.8rem',
            fontWeight: 500
          }}>
            <AlertCircle size={16} />
            <span>{errorMessage}</span>
          </div>
        )}

        {successMessage && (
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            background: 'rgba(34, 197, 94, 0.1)',
            border: '1px solid rgba(34, 197, 94, 0.3)',
            borderRadius: '12px',
            padding: '10px 12px',
            marginBottom: '12px',
            color: '#16a34a',
            fontSize: '0.8rem',
            fontWeight: 500
          }}>
            <CheckCircle2 size={16} />
            <span>{successMessage}</span>
          </div>
        )}

        {/* Form Selector */}
        {onboardedTenant ? (
          /* Institution Activated Celebration */
          <div style={{ textAlign: 'center', padding: '16px 0' }}>
            <div style={{
              width: '56px',
              height: '56px',
              borderRadius: '50%',
              background: 'rgba(34, 197, 94, 0.15)',
              border: '2px solid #22c55e',
              color: '#16a34a',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 12px auto'
            }}>
              <CheckCircle2 size={32} />
            </div>
            <h2 style={{ fontSize: '1.35rem', fontWeight: 800, color: '#0f172a', marginBottom: '6px' }}>
              {_ts('academy_activated_live_f67d85')}
            </h2>
            <p style={{ fontSize: '0.82rem', color: '#475569', lineHeight: 1.5, marginBottom: '14px' }}>
              {_ts('payment_of_ce0edf')} <strong style={{ color: '#d97706' }}>₹{onboardedTenant.payment?.amount?.toLocaleString('en-IN') || '3,999'}</strong> {_ts('verified_via_razorpay_campus_7ed434')} <strong style={{ color: '#0f172a' }}>{institutionName}</strong> {_ts('has_been_provisioned_and_registe_0a2f38')}
            </p>

            <div style={{
              background: '#F8FAFC',
              border: '1px solid #E2E8F0',
              borderRadius: '16px',
              padding: '14px 16px',
              textAlign: 'left',
              fontSize: '0.78rem',
              color: '#334155',
              display: 'flex',
              flexDirection: 'column',
              gap: '8px',
              marginBottom: '16px'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: '#94a3b8' }}>{_ts('institution_tenant_code_39280c')}</span>
                <span style={{ fontFamily: 'monospace', fontWeight: 800, color: '#fbbf24' }}>
                  {onboardedTenant.client?.credentials?.tenantCode || onboardedTenant.client?.id || 'LMS-4100'}
                </span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: '#94a3b8' }}>{_ts('subscribed_plan_06784c')}</span>
                <span style={{ fontWeight: 800, color: '#34d399', textTransform: 'uppercase' }}>
                  {selectedPlanTier} ({billingFrequency})
                </span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: '#94a3b8' }}>{_ts('razorpay_payment_id_19f1c3')}</span>
                <span style={{ fontFamily: 'monospace', color: '#f8fafc' }}>{onboardedTenant.payment?.paymentId || 'pay_verified'}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: '#94a3b8' }}>{_ts('dean_login_email_d83bb4')}</span>
                <span style={{ fontWeight: 600, color: '#fff' }}>{instEmail}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', paddingTop: '6px', borderTop: '1px solid rgba(147, 51, 234, 0.3)' }}>
                <span style={{ color: '#94a3b8' }}>{_ts('account_status_5e9102')}</span>
                <span style={{ padding: '2px 8px', borderRadius: '999px', fontSize: '0.65rem', fontWeight: 800, background: 'rgba(16, 185, 129, 0.2)', color: '#34d399', border: '1px solid rgba(16, 185, 129, 0.4)' }}>
                  {_ts('active_operational_528393')}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={async () => {
                if (instEmail && instPassword) {
                  await login(instEmail, instPassword);
                  navigate('/dashboard', { replace: true });
                }
              }}
              className="campus-submit-btn"
              style={{
                margin: 0,
                background: 'linear-gradient(135deg, #10b981 0%, #0d9488 100%)',
                color: '#ffffff',
                fontWeight: 800,
                boxShadow: '0 4px 14px rgba(16, 185, 129, 0.3)'
              }}
            >
              <span>{_ts('launch_campus_admin_portal_fc9f69')}</span>
              <ArrowRight size={17} />
            </button>
          </div>
        ) : (
          /* Institution 3-Step Wizard */
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            {/* Stepper Navigation */}
            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: '14px',
              background: '#f8fafc',
              border: '1px solid #e2e8f0',
              padding: '8px 14px',
              borderRadius: '14px'
            }}>
              <div 
                onClick={() => setCurrentInstStep(1)}
                style={{ 
                  display: 'flex', 
                  alignItems: 'center', 
                  gap: '6px', 
                  cursor: 'pointer',
                  color: currentInstStep === 1 ? '#5b21b6' : currentInstStep > 1 ? '#059669' : '#64748b',
                  fontWeight: currentInstStep === 1 ? 800 : 600,
                  fontSize: '0.74rem'
                }}
              >
                <div style={{
                  width: '20px',
                  height: '20px',
                  borderRadius: '50%',
                  background: currentInstStep === 1 ? '#6d28d9' : currentInstStep > 1 ? '#10b981' : '#cbd5e1',
                  color: '#fff',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '0.65rem',
                  fontWeight: 800
                }}>
                  {currentInstStep > 1 ? '✓' : '1'}
                </div>
                <span>1. Plan</span>
              </div>

              <div style={{ width: '18px', height: '1.5px', background: currentInstStep > 1 ? '#10b981' : '#cbd5e1' }} />

              <div 
                onClick={() => {
                  if (currentInstStep > 2 || (institutionName.trim() && adminName.trim())) {
                    setCurrentInstStep(2);
                  }
                }}
                style={{ 
                  display: 'flex', 
                  alignItems: 'center', 
                  gap: '6px', 
                  cursor: 'pointer',
                  color: currentInstStep === 2 ? '#fbbf24' : currentInstStep > 2 ? '#34d399' : '#64748b',
                  fontWeight: currentInstStep === 2 ? 800 : 500,
                  fontSize: '0.74rem'
                }}
              >
                <div style={{
                  width: '20px',
                  height: '20px',
                  borderRadius: '50%',
                  background: currentInstStep === 2 ? '#f59e0b' : currentInstStep > 2 ? '#10b981' : '#1e113b',
                  color: currentInstStep === 2 ? '#000' : '#fff',
                  border: currentInstStep === 2 ? 'none' : currentInstStep > 2 ? 'none' : '1px solid rgba(147, 51, 234, 0.5)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '0.65rem',
                  fontWeight: 800
                }}>
                  {currentInstStep > 2 ? '✓' : '2'}
                </div>
                <span>2. Details</span>
              </div>

              <div style={{ width: '18px', height: '1.5px', background: currentInstStep > 2 ? '#10b981' : 'rgba(147, 51, 234, 0.4)' }} />

              <div 
                style={{ 
                  display: 'flex', 
                  alignItems: 'center', 
                  gap: '6px', 
                  color: currentInstStep === 3 ? '#fbbf24' : '#64748b',
                  fontWeight: currentInstStep === 3 ? 800 : 500,
                  fontSize: '0.74rem'
                }}
              >
                <div style={{
                  width: '20px',
                  height: '20px',
                  borderRadius: '50%',
                  background: currentInstStep === 3 ? '#f59e0b' : '#1e113b',
                  color: currentInstStep === 3 ? '#000' : '#64748b',
                  border: currentInstStep === 3 ? 'none' : '1px solid rgba(147, 51, 234, 0.5)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '0.65rem',
                  fontWeight: 800
                }}>
                  3
                </div>
                <span>3. Confirm & Pay</span>
              </div>
            </div>

            {/* Step 1: Select Plan */}
            {currentInstStep === 1 && (
              <div style={{ minHeight: '270px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                  <span style={{ fontSize: '0.8rem', fontWeight: 800, color: '#1e293b', display: 'flex', alignItems: 'center', gap: '5px' }}>
                    <Zap size={14} color="#f59e0b" />
                    {_ts('select_academy_plan_b3a407')}
                  </span>
                  <div style={{ display: 'flex', gap: '4px', background: '#F1F5F9', border: '1px solid #E2E8F0', padding: '3px', borderRadius: '10px' }}>
                    <button
                      type="button"
                      onClick={() => setBillingFrequency('monthly')}
                      style={{
                        padding: '4px 10px',
                        fontSize: '0.72rem',
                        fontWeight: 700,
                        borderRadius: '7px',
                        border: 'none',
                        background: billingFrequency === 'monthly' ? '#6D28D9' : 'transparent',
                        color: billingFrequency === 'monthly' ? '#FFFFFF' : '#475569',
                        cursor: 'pointer'
                      }}
                    >
                      {_ts('monthly_9030e3')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setBillingFrequency('annual')}
                      style={{
                        padding: '3px 9px',
                        fontSize: '0.68rem',
                        fontWeight: 700,
                        borderRadius: '6px',
                        border: 'none',
                        background: billingFrequency === 'annual' ? '#f59e0b' : 'transparent',
                        color: billingFrequency === 'annual' ? '#000000' : '#94a3b8',
                        cursor: 'pointer'
                      }}
                    >
                      {_ts('annual_c4c696')}
                    </button>
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px', marginBottom: '12px' }}>
                  {(plans.length > 0 ? plans : [
                    { tier: 'starter', name: 'Starter', monthlyFee: 1899, userLimit: 100 },
                    { tier: 'professional', name: 'Pro', monthlyFee: 3999, userLimit: 500, isPopular: true },
                    { tier: 'enterprise', name: 'Enterprise', monthlyFee: 6499, userLimit: 999 },
                  ]).map((p) => {
                    const isSel = selectedPlanTier.toLowerCase() === p.tier.toLowerCase();
                    const fee = billingFrequency === 'annual' ? Math.round(p.monthlyFee * 12 * 0.9) : p.monthlyFee;
                    return (
                      <div
                        key={p.tier}
                        onClick={() => setSelectedPlanTier(p.tier)}
                        style={{
                          padding: '10px 8px',
                          borderRadius: '12px',
                          border: isSel ? '2px solid #6d28d9' : '1px solid #e2e8f0',
                          background: isSel ? '#f5f3ff' : '#ffffff',
                          cursor: 'pointer',
                          textAlign: 'left',
                          position: 'relative',
                          transition: 'all 0.15s ease'
                        }}
                      >
                        {p.isPopular && (
                          <span style={{
                            position: 'absolute',
                            top: '-7px',
                            right: '6px',
                            background: '#6d28d9',
                            color: '#ffffff',
                            fontSize: '0.55rem',
                            fontWeight: 800,
                            padding: '1px 5px',
                            borderRadius: '8px'
                          }}>
                            {_ts('popular_0a8c18')}
                          </span>
                        )}
                        <div style={{ fontSize: '0.74rem', fontWeight: 800, color: isSel ? '#4c1d95' : '#0f172a' }}>{p.name}</div>
                        <div style={{ fontSize: '0.9rem', fontWeight: 900, color: '#6d28d9', marginTop: '2px' }}>
                          ₹{fee.toLocaleString('en-IN')}
                          <span style={{ fontSize: '0.62rem', fontWeight: 500, color: '#64748b' }}>/{billingFrequency === 'annual' ? 'yr' : 'mo'}</span>
                        </div>
                        <div style={{ fontSize: '0.65rem', color: isSel ? '#5b21b6' : '#64748b', marginTop: '4px', fontWeight: 500 }}>
                          {_ts('up_to_26f5a2')} {p.userLimit === 999 ? _ts('unlimited_545f6c') : p.userLimit} {_ts('students_aba064')}
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div style={{ background: '#f8fafc', padding: '10px 12px', borderRadius: '12px', border: '1px solid #e2e8f0', marginBottom: '14px' }}>
                  <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#5b21b6', marginBottom: '4px' }}>{_ts('included_with_your_subscription_36a1c0')}</div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px', fontSize: '0.68rem', color: '#334155' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}><CheckCircle2 size={11} color="#10b981" /> {_ts('live_classes_tests_202784')}</div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}><CheckCircle2 size={11} color="#10b981" /> {_ts('auto_grading_lms_1d6cd4')}</div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}><CheckCircle2 size={11} color="#10b981" /> {_ts('student_portals_ddff32')}</div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}><CheckCircle2 size={11} color="#10b981" /> 24/7 Priority Support</div>
                  </div>
                </div>

                {/* Sticky Action Button Step 1 */}
                <button
                  type="button"
                  onClick={() => setCurrentInstStep(2)}
                  className="campus-submit-btn"
                  style={{
                    background: 'linear-gradient(135deg, #2563eb 0%, #7c3aed 55%, #ec4899 100%)',
                    color: '#ffffff',
                    fontWeight: 800,
                    boxShadow: '0 6px 18px rgba(109, 40, 217, 0.35)',
                    marginTop: '6px'
                  }}
                >
                  <span>{_ts('proceed_to_campus_details_e1f5f5')}</span>
                  <ArrowRight size={17} />
                </button>
              </div>
            )}

            {/* Step 2: Campus & Administrator Details */}
            {currentInstStep === 2 && (
              <div>
                <div style={{ maxHeight: '420px', overflowY: 'auto', paddingRight: '4px', marginBottom: '12px' }}>
                  <div className="campus-field-group">
                    <label className="campus-field-label">{_ts('institution_academy_name_299914')}</label>
                    <input
                      type="text"
                      required
                      className="campus-input-field"
                      style={{ paddingLeft: '12px' }}
                      placeholder={_ts('e_g_apex_institute_of_technology_0ffa4a')}
                      value={institutionName}
                      onChange={(e) => setInstitutionName(e.target.value)}
                    />
                  </div>

                  <div style={{ display: 'flex', gap: '10px' }}>
                    <div className="campus-field-group" style={{ flex: 1 }}>
                      <label className="campus-field-label">{_ts('dean_director_name_9aad53')}</label>
                      <input
                        type="text"
                        required
                        className="campus-input-field"
                        style={{ paddingLeft: '12px' }}
                        placeholder={_ts('prof_k_venkatesh_ef0676')}
                        value={adminName}
                        onChange={(e) => setAdminName(e.target.value)}
                      />
                    </div>
                    <div className="campus-field-group" style={{ flex: 1 }}>
                      <label className="campus-field-label">{_ts('category_39fe0a')}</label>
                      <select
                        className="campus-input-field"
                        style={{ paddingLeft: '12px' }}
                        value={businessType}
                        onChange={(e) => setBusinessType(e.target.value)}
                      >
                        <option value="higher_education">{_ts('university_college_4a136a')}</option>
                        <option value="k12_school">{_ts('k_12_school_5af0dd')}</option>
                        <option value="coaching_testprep">{_ts('coaching_test_prep_451a51')}</option>
                        <option value="corporate_training">{_ts('corporate_academy_c8f11c')}</option>
                        <option value="patasala">Patasala</option>
                      </select>
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: '10px' }}>
                    <div className="campus-field-group" style={{ flex: 1 }}>
                      <label className="campus-field-label">Email Address *</label>
                      <input
                        type="email"
                        required
                        className="campus-input-field"
                        style={{ paddingLeft: '12px' }}
                        placeholder="Official or personal (e.g. name@gmail.com)"
                        value={instEmail}
                        onChange={(e) => {
                          setInstEmail(e.target.value);
                          if (otpVerified || otpSent) {
                            setOtpVerified(false);
                            setOtpSent(false);
                            setOtpCode('');
                          }
                        }}
                      />
                    </div>
                    <div className="campus-field-group" style={{ flex: 1 }}>
                      <label className="campus-field-label">{_ts('mobile_91_4fae57')}</label>
                      <input
                        type="tel"
                        required
                        maxLength={10}
                        className="campus-input-field"
                        style={{ paddingLeft: '12px' }}
                        placeholder="9490012345"
                        value={instPhone}
                        onChange={(e) => {
                          setInstPhone(e.target.value.replace(/[^\d]/g, '').slice(0, 10));
                          if (otpVerified || otpSent) {
                            setOtpVerified(false);
                            setOtpSent(false);
                            setOtpCode('');
                          }
                        }}
                      />
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: '10px' }}>
                    <div className="campus-field-group" style={{ flex: 1 }}>
                      <label className="campus-field-label">{_ts('city_c05439')}</label>
                      <input
                        type="text"
                        required
                        className="campus-input-field"
                        style={{ paddingLeft: '12px' }}
                        placeholder={_ts('vijayawada_ca7401')}
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                      />
                    </div>
                    <div className="campus-field-group" style={{ flex: 1 }}>
                      <label className="campus-field-label">{_ts('state_2f4d03')}</label>
                      <input
                        type="text"
                        required
                        className="campus-input-field"
                        style={{ paddingLeft: '12px' }}
                        placeholder={_ts('andhra_pradesh_fed4ae')}
                        value={state}
                        onChange={(e) => setState(e.target.value)}
                      />
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: '10px' }}>
                    <div className="campus-field-group" style={{ flex: 1 }}>
                      <label className="campus-field-label">{_ts('gstin_optional_104a15')}</label>
                      <input
                        type="text"
                        className="campus-input-field"
                        style={{ paddingLeft: '12px' }}
                        placeholder="37AAACV9012H1Z1"
                        value={gstin}
                        onChange={(e) => setGstin(e.target.value)}
                      />
                    </div>
                    <div className="campus-field-group" style={{ flex: 1 }}>
                      <label className="campus-field-label">{_ts('admin_master_password_f65381')}</label>
                      <input
                        type="password"
                        required
                        className="campus-input-field"
                        style={{ paddingLeft: '12px' }}
                        placeholder={_ts('min_8_characters_60f275')}
                        value={instPassword}
                        onChange={(e) => setInstPassword(e.target.value)}
                      />
                    </div>
                  </div>

                  <div className="campus-field-group" style={{ marginBottom: 4 }}>
                    <label className="campus-field-label">{_ts('campus_physical_address_7df0dc')}</label>
                    <input
                      type="text"
                      className="campus-input-field"
                      style={{ paddingLeft: '12px' }}
                      placeholder={_ts('campus_avenue_tech_corridor_128b6a')}
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                    />
                  </div>

                  {/* Contact OTP Verification Box */}
                  <div
                    style={{
                      marginTop: '6px',
                      padding: '10px 12px',
                      borderRadius: '12px',
                      border: otpVerified ? '1px solid #86EFAC' : '1px solid #E2E8F0',
                      background: otpVerified ? '#F0FDF4' : '#F8FAFC',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                        <span style={{ fontSize: '0.76rem', fontWeight: 700, color: otpVerified ? '#166534' : '#334155' }}>
                          {otpVerified
                            ? 'Verified via WhatsApp OTP'
                            : otpSent
                              ? 'OTP Sent via WhatsApp'
                              : 'Verify Mobile via WhatsApp OTP'}
                        </span>
                        {otpSent && !otpVerified && (
                          <span
                            style={{
                              fontSize: '0.68rem',
                              fontWeight: 700,
                              padding: '2px 7px',
                              borderRadius: '999px',
                              background: '#DCFCE7',
                              color: '#166534',
                            }}
                          >
                            WhatsApp
                          </span>
                        )}
                      </div>
                      {!otpVerified && (
                        <button
                          type="button"
                          disabled={isSendingOtp}
                          onClick={handleSendSignupOtp}
                          style={{
                            padding: '5px 10px',
                            borderRadius: '8px',
                            border: '1px solid #16A34A',
                            background: '#16A34A',
                            color: '#FFFFFF',
                            fontSize: '0.74rem',
                            fontWeight: 700,
                            cursor: 'pointer',
                          }}
                        >
                          {isSendingOtp ? 'Sending...' : otpSent ? 'Resend OTP' : 'Send WhatsApp OTP'}
                        </button>
                      )}
                    </div>

                    {otpNotice && (
                      <div style={{ fontSize: '0.72rem', color: otpVerified ? '#166534' : '#475569', marginTop: '6px' }}>
                        {otpNotice}
                      </div>
                    )}

                    {otpSent && !otpVerified && (
                      <div style={{ display: 'flex', gap: '8px', marginTop: '8px' }}>
                        <input
                          type="text"
                          maxLength={6}
                          className="campus-input-field"
                          style={{ paddingLeft: '12px', flex: 1, letterSpacing: '0.2em', fontWeight: 700 }}
                          placeholder="Enter 6-digit OTP"
                          value={otpCode}
                          onChange={(e) => setOtpCode(e.target.value.replace(/[^\d]/g, '').slice(0, 6))}
                        />
                        <button
                          type="button"
                          disabled={isVerifyingOtp || otpCode.length !== 6}
                          onClick={handleVerifySignupOtp}
                          style={{
                            padding: '0 14px',
                            borderRadius: '10px',
                            border: 'none',
                            background: otpCode.length === 6 ? '#10B981' : '#94A3B8',
                            color: '#FFFFFF',
                            fontSize: '0.78rem',
                            fontWeight: 700,
                            cursor: otpCode.length === 6 ? 'pointer' : 'not-allowed',
                          }}
                        >
                          {isVerifyingOtp ? 'Verifying...' : 'Verify OTP'}
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Sticky Action Buttons Step 2 */}
                <div style={{ display: 'flex', gap: '10px', marginTop: '4px' }}>
                  <button
                    type="button"
                    onClick={() => setCurrentInstStep(1)}
                    style={{
                      flex: 1,
                      padding: '10px 14px',
                      borderRadius: '12px',
                      border: '1px solid #CBD5E1',
                      background: '#F8FAFC',
                      color: '#334155',
                      fontSize: '0.82rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                      whiteSpace: 'nowrap'
                    }}
                  >
                    {_ts('back_to_plans_2237d1')}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const err = validateInstitutionDetails();
                      if (err) {
                        setErrorMessage(err);
                        return;
                      }
                      if (!otpVerified) {
                        if (!otpSent) {
                          await handleSendSignupOtp();
                        } else {
                          setErrorMessage('Please enter and verify the 6-digit WhatsApp OTP before proceeding.');
                        }
                        return;
                      }
                      setErrorMessage(null);
                      setCurrentInstStep(3);
                    }}
                    className="campus-submit-btn"
                    style={{
                      flex: 2,
                      margin: 0,
                      background: 'linear-gradient(135deg, #2563eb 0%, #7c3aed 55%, #ec4899 100%)',
                      color: '#ffffff',
                      fontWeight: 800,
                      fontSize: '0.84rem',
                      whiteSpace: 'nowrap',
                      boxShadow: '0 6px 18px rgba(109, 40, 217, 0.35)'
                    }}
                  >
                    <span>{_ts('proceed_to_review_amp_confirm_c6ff06')}</span>
                    <ArrowRight size={17} />
                  </button>
                </div>
              </div>
            )}

            {/* Step 3: Review, Confirm & Pay */}
            {currentInstStep === 3 && (
              <div>
                <div style={{ background: '#F8FAFC', borderRadius: '16px', padding: '16px', border: '1px solid #E2E8F0', marginBottom: '12px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                    <div>
                      <div style={{ fontSize: '0.84rem', fontWeight: 800, color: '#0F172A' }}>
                        {selectedPlanTier.toUpperCase()} {_ts('plan_c80c3c')}
                      </div>
                      <div style={{ fontSize: '0.72rem', color: '#64748B' }}>
                        {_ts('billed_81a4d7')} {billingFrequency === 'annual' ? _ts('annually_10_off_2eca5a') : _ts('monthly_9030e3')}
                      </div>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <div style={{ fontSize: '1.15rem', fontWeight: 900, color: '#6D28D9' }}>
                        ₹{((selectedPlanTier === 'enterprise' ? 6499 : selectedPlanTier === 'starter' ? 1899 : 3999) * (billingFrequency === 'annual' ? 12 * 0.9 : 1)).toLocaleString('en-IN')}
                      </div>
                      <div style={{ fontSize: '0.65rem', color: '#64748B' }}>{_ts('18_gst_applicable_b0a6dd')}</div>
                    </div>
                  </div>

                  <div style={{ borderTop: '1px dashed #CBD5E1', paddingTop: '10px', fontSize: '0.76rem', color: '#334155' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                      <span style={{ color: '#64748B' }}>{_ts('institution_9fbf0f')}</span>
                      <span style={{ fontWeight: 700, color: '#0F172A' }}>{institutionName}</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                      <span style={{ color: '#64748B' }}>{_ts('dean_admin_c28683')}</span>
                      <span style={{ fontWeight: 700, color: '#0F172A' }}>{adminName}</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                      <span style={{ color: '#64748B' }}>{_ts('official_email_c07cca')}</span>
                      <span style={{ fontWeight: 700, color: '#0F172A' }}>{instEmail}</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: '#64748B' }}>{_ts('campus_location_329c04')}</span>
                      <span style={{ fontWeight: 700, color: '#0F172A' }}>{city}, {state}</span>
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.72rem', color: '#047857', background: '#ECFDF5', border: '1px solid #A7F3D0', padding: '8px 12px', borderRadius: '10px', marginBottom: '12px', fontWeight: 600 }}>
                  <Shield size={14} />
                  <span>{_ts('auto_onboards_client_into_produc_132ac0')}</span>
                </div>

                {/* Sticky Action Buttons Step 3 */}
                <div style={{ display: 'flex', gap: '10px' }}>
                  <button
                    type="button"
                    onClick={() => setCurrentInstStep(2)}
                    style={{
                      flex: 1,
                      padding: '10px 14px',
                      borderRadius: '12px',
                      border: '1px solid #CBD5E1',
                      background: '#F8FAFC',
                      color: '#334155',
                      fontSize: '0.82rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                      whiteSpace: 'nowrap'
                    }}
                  >
                    {_ts('back_to_edit_76c557')}
                  </button>
                  <button
                    type="button"
                    onClick={(e) => handleInstitutionSubmit(e)}
                    disabled={isLoading}
                    className="campus-submit-btn"
                    style={{
                      flex: 2,
                      margin: 0,
                      background: 'linear-gradient(135deg, #f59e0b 0%, #ea580c 50%, #9333ea 100%)',
                      color: '#ffffff',
                      fontWeight: 800,
                      boxShadow: '0 4px 14px rgba(245, 158, 11, 0.35)'
                    }}
                  >
                    <CreditCard size={17} />
                    <span>{isLoading ? _ts('connecting_to_razorpay_3f64fb') : _ts('confirm_pay_with_razorpay_346ebc')}</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Footer */}
        <div className="campus-card-footer">
          {_ts('already_have_an_account_21bdc5')}{' '}
          <Link to="/login" className="campus-create-link">
            {_ts('sign_in_f2fdea')}
          </Link>
        </div>
      </div>
    </div>
  );
};
