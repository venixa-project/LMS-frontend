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

export const RegisterPage: React.FC = () => {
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
      return 'Please enter a valid institution email address (e.g. admin@institute.edu).';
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

  const handleInstitutionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    if (!institutionName.trim() || !adminName.trim() || !instEmail.trim() || !instPhone.trim() || !instPassword.trim()) {
      setErrorMessage('Please fill in all required institution fields.');
      return;
    }

    if (!isValidEmail(instEmail)) {
      setErrorMessage('Please enter a valid institution email address (e.g. admin@institute.edu).');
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
          max-width: 440px;
          margin-right: 6.5%;
          background: rgba(255, 255, 255, 0.76);
          backdrop-filter: blur(28px) saturate(190%);
          -webkit-backdrop-filter: blur(28px) saturate(190%);
          border: 1.5px solid rgba(255, 255, 255, 0.88);
          border-radius: 32px;
          box-shadow: 
            0 24px 60px -12px rgba(15, 23, 42, 0.16),
            0 8px 24px -4px rgba(15, 23, 42, 0.08),
            inset 0 1px 1px 0 rgba(255, 255, 255, 0.95);
          padding: 30px 32px;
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
          height: 42px;
          padding: 0 12px 0 38px;
          border-radius: 12px;
          border: 1px solid rgba(203, 213, 225, 0.8);
          background: rgba(255, 255, 255, 0.85);
          font-size: 0.85rem;
          color: #0f172a;
          box-sizing: border-box;
          outline: none;
          transition: all 0.2s ease;
        }

        .campus-input-field:focus {
          border-color: #6366f1;
          background: #ffffff;
          box-shadow: 0 0 0 3px rgba(99, 102, 241, 0.18);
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
          <h1 className="campus-card-title">Register Institution</h1>
          <p className="campus-card-subtitle">Set up your institution administration account in 3 steps</p>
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
              Academy Activated & Live!
            </h2>
            <p style={{ fontSize: '0.82rem', color: '#475569', lineHeight: 1.5, marginBottom: '14px' }}>
              Payment of <strong style={{ color: '#d97706' }}>₹{onboardedTenant.payment?.amount?.toLocaleString('en-IN') || '3,999'}</strong> verified via Razorpay. Campus <strong style={{ color: '#0f172a' }}>{institutionName}</strong> has been provisioned and registered in Product Admin.
            </p>

            <div style={{
              background: '#0d051e',
              border: '1px solid rgba(147, 51, 234, 0.4)',
              borderRadius: '16px',
              padding: '14px 16px',
              textAlign: 'left',
              fontSize: '0.78rem',
              color: '#cbd5e1',
              display: 'flex',
              flexDirection: 'column',
              gap: '8px',
              marginBottom: '16px'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: '#94a3b8' }}>Institution Tenant Code:</span>
                <span style={{ fontFamily: 'monospace', fontWeight: 800, color: '#fbbf24' }}>
                  {onboardedTenant.client?.credentials?.tenantCode || onboardedTenant.client?.id || 'LMS-4100'}
                </span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: '#94a3b8' }}>Subscribed Plan:</span>
                <span style={{ fontWeight: 800, color: '#34d399', textTransform: 'uppercase' }}>
                  {selectedPlanTier} ({billingFrequency})
                </span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: '#94a3b8' }}>Razorpay Payment ID:</span>
                <span style={{ fontFamily: 'monospace', color: '#f8fafc' }}>{onboardedTenant.payment?.paymentId || 'pay_verified'}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: '#94a3b8' }}>Dean Login Email:</span>
                <span style={{ fontWeight: 600, color: '#fff' }}>{instEmail}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', paddingTop: '6px', borderTop: '1px solid rgba(147, 51, 234, 0.3)' }}>
                <span style={{ color: '#94a3b8' }}>Account Status:</span>
                <span style={{ padding: '2px 8px', borderRadius: '999px', fontSize: '0.65rem', fontWeight: 800, background: 'rgba(16, 185, 129, 0.2)', color: '#34d399', border: '1px solid rgba(16, 185, 129, 0.4)' }}>
                  ACTIVE & OPERATIONAL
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
              <span>Launch Campus Admin Portal</span>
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
                    Select Academy Plan
                  </span>
                  <div style={{ display: 'flex', gap: '4px', background: '#0d051e', border: '1px solid rgba(147, 51, 234, 0.4)', padding: '2px', borderRadius: '8px' }}>
                    <button
                      type="button"
                      onClick={() => setBillingFrequency('monthly')}
                      style={{
                        padding: '3px 9px',
                        fontSize: '0.68rem',
                        fontWeight: 700,
                        borderRadius: '6px',
                        border: 'none',
                        background: billingFrequency === 'monthly' ? '#f59e0b' : 'transparent',
                        color: billingFrequency === 'monthly' ? '#000000' : '#94a3b8',
                        cursor: 'pointer'
                      }}
                    >
                      Monthly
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
                      Annual <span style={{ color: '#10b981', fontWeight: 800 }}>-10%</span>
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
                            POPULAR
                          </span>
                        )}
                        <div style={{ fontSize: '0.74rem', fontWeight: 800, color: isSel ? '#4c1d95' : '#0f172a' }}>{p.name}</div>
                        <div style={{ fontSize: '0.9rem', fontWeight: 900, color: '#6d28d9', marginTop: '2px' }}>
                          ₹{fee.toLocaleString('en-IN')}
                          <span style={{ fontSize: '0.62rem', fontWeight: 500, color: '#64748b' }}>/{billingFrequency === 'annual' ? 'yr' : 'mo'}</span>
                        </div>
                        <div style={{ fontSize: '0.65rem', color: isSel ? '#5b21b6' : '#64748b', marginTop: '4px', fontWeight: 500 }}>
                          Up to {p.userLimit === 999 ? 'Unlimited' : p.userLimit} Students
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div style={{ background: '#f8fafc', padding: '10px 12px', borderRadius: '12px', border: '1px solid #e2e8f0', marginBottom: '14px' }}>
                  <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#5b21b6', marginBottom: '4px' }}>Included with your subscription:</div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px', fontSize: '0.68rem', color: '#334155' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}><CheckCircle2 size={11} color="#10b981" /> Live Classes & Tests</div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}><CheckCircle2 size={11} color="#10b981" /> Auto Grading & LMS</div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}><CheckCircle2 size={11} color="#10b981" /> Student Portals</div>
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
                  <span>Proceed to Campus Details</span>
                  <ArrowRight size={17} />
                </button>
              </div>
            )}

            {/* Step 2: Campus & Administrator Details */}
            {currentInstStep === 2 && (
              <div>
                <div style={{ maxHeight: '280px', overflowY: 'auto', paddingRight: '4px', marginBottom: '12px' }}>
                  <div className="campus-field-group">
                    <label className="campus-field-label">Institution / Academy Name *</label>
                    <input
                      type="text"
                      required
                      className="campus-input-field"
                      style={{ paddingLeft: '12px', background: '#0d051e', border: '1px solid rgba(147, 51, 234, 0.4)', color: '#fff' }}
                      placeholder="e.g. Apex Institute of Technology"
                      value={institutionName}
                      onChange={(e) => setInstitutionName(e.target.value)}
                    />
                  </div>

                  <div style={{ display: 'flex', gap: '8px' }}>
                    <div className="campus-field-group" style={{ flex: 1 }}>
                      <label className="campus-field-label">Dean / Director Name *</label>
                      <input
                        type="text"
                        required
                        className="campus-input-field"
                        style={{ paddingLeft: '12px', background: '#0d051e', border: '1px solid rgba(147, 51, 234, 0.4)', color: '#fff' }}
                        placeholder="Prof. K. Venkatesh"
                        value={adminName}
                        onChange={(e) => setAdminName(e.target.value)}
                      />
                    </div>
                    <div className="campus-field-group" style={{ flex: 1 }}>
                      <label className="campus-field-label">Category *</label>
                      <select
                        className="campus-input-field"
                        style={{ paddingLeft: '12px', background: '#0d051e', border: '1px solid rgba(147, 51, 234, 0.4)', color: '#fff' }}
                        value={businessType}
                        onChange={(e) => setBusinessType(e.target.value)}
                      >
                        <option value="higher_education">University & College</option>
                        <option value="k12_school">K-12 School</option>
                        <option value="coaching_testprep">Coaching & Test-Prep</option>
                        <option value="corporate_training">Corporate Academy</option>
                      </select>
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: '8px' }}>
                    <div className="campus-field-group" style={{ flex: 1 }}>
                      <label className="campus-field-label">Official Work Email *</label>
                      <input
                        type="email"
                        required
                        className="campus-input-field"
                        style={{ paddingLeft: '12px', background: '#0d051e', border: '1px solid rgba(147, 51, 234, 0.4)', color: '#fff' }}
                        placeholder="dean@apex.edu.in"
                        value={instEmail}
                        onChange={(e) => setInstEmail(e.target.value)}
                      />
                    </div>
                    <div className="campus-field-group" style={{ flex: 1 }}>
                      <label className="campus-field-label">Mobile (+91) *</label>
                      <input
                        type="tel"
                        required
                        maxLength={10}
                        className="campus-input-field"
                        style={{ paddingLeft: '12px' }}
                        placeholder="9490012345"
                        value={instPhone}
                        onChange={(e) => setInstPhone(e.target.value.replace(/[^\d]/g, '').slice(0, 10))}
                      />
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: '8px' }}>
                    <div className="campus-field-group" style={{ flex: 1 }}>
                      <label className="campus-field-label">City *</label>
                      <input
                        type="text"
                        required
                        className="campus-input-field"
                        style={{ paddingLeft: '12px', background: '#0d051e', border: '1px solid rgba(147, 51, 234, 0.4)', color: '#fff' }}
                        placeholder="Vijayawada"
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                      />
                    </div>
                    <div className="campus-field-group" style={{ flex: 1 }}>
                      <label className="campus-field-label">State *</label>
                      <input
                        type="text"
                        required
                        className="campus-input-field"
                        style={{ paddingLeft: '12px', background: '#0d051e', border: '1px solid rgba(147, 51, 234, 0.4)', color: '#fff' }}
                        placeholder="Andhra Pradesh"
                        value={state}
                        onChange={(e) => setState(e.target.value)}
                      />
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: '8px' }}>
                    <div className="campus-field-group" style={{ flex: 1 }}>
                      <label className="campus-field-label">GSTIN (Optional)</label>
                      <input
                        type="text"
                        className="campus-input-field"
                        style={{ paddingLeft: '12px', background: '#0d051e', border: '1px solid rgba(147, 51, 234, 0.4)', color: '#fff' }}
                        placeholder="37AAACV9012H1Z1"
                        value={gstin}
                        onChange={(e) => setGstin(e.target.value)}
                      />
                    </div>
                    <div className="campus-field-group" style={{ flex: 1 }}>
                      <label className="campus-field-label">Admin Master Password *</label>
                      <input
                        type="password"
                        required
                        className="campus-input-field"
                        style={{ paddingLeft: '12px', background: '#0d051e', border: '1px solid rgba(147, 51, 234, 0.4)', color: '#fff' }}
                        placeholder="Min 8 characters"
                        value={instPassword}
                        onChange={(e) => setInstPassword(e.target.value)}
                      />
                    </div>
                  </div>

                  <div className="campus-field-group">
                    <label className="campus-field-label">Campus Physical Address</label>
                    <input
                      type="text"
                      className="campus-input-field"
                      style={{ paddingLeft: '12px', background: '#0d051e', border: '1px solid rgba(147, 51, 234, 0.4)', color: '#fff' }}
                      placeholder="Campus Avenue, Tech Corridor"
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                    />
                  </div>
                </div>

                {/* Sticky Action Buttons Step 2 */}
                <div style={{ display: 'flex', gap: '8px' }}>
                  <button
                    type="button"
                    onClick={() => setCurrentInstStep(1)}
                    style={{
                      flex: 1,
                      padding: '10px 14px',
                      borderRadius: '12px',
                      border: '1px solid rgba(147, 51, 234, 0.4)',
                      background: '#0d051e',
                      color: '#cbd5e1',
                      fontSize: '0.82rem',
                      fontWeight: 700,
                      cursor: 'pointer'
                    }}
                  >
                    ← Back to Plans
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const err = validateInstitutionDetails();
                      if (err) {
                        setErrorMessage(err);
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
                      boxShadow: '0 6px 18px rgba(109, 40, 217, 0.35)'
                    }}
                  >
                    <span>Proceed to Review & Confirm</span>
                    <ArrowRight size={17} />
                  </button>
                </div>
              </div>
            )}

            {/* Step 3: Review, Confirm & Pay */}
            {currentInstStep === 3 && (
              <div>
                <div style={{ background: '#0d051e', borderRadius: '14px', padding: '14px', border: '1px solid rgba(147, 51, 234, 0.4)', marginBottom: '12px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                    <div>
                      <div style={{ fontSize: '0.8rem', fontWeight: 800, color: '#f8fafc' }}>
                        {selectedPlanTier.toUpperCase()} PLAN
                      </div>
                      <div style={{ fontSize: '0.68rem', color: '#94a3b8' }}>
                        Billed {billingFrequency === 'annual' ? 'Annually (10% Off)' : 'Monthly'}
                      </div>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <div style={{ fontSize: '1.1rem', fontWeight: 900, color: '#fbbf24' }}>
                        ₹{((selectedPlanTier === 'enterprise' ? 6499 : selectedPlanTier === 'starter' ? 1899 : 3999) * (billingFrequency === 'annual' ? 12 * 0.9 : 1)).toLocaleString('en-IN')}
                      </div>
                      <div style={{ fontSize: '0.62rem', color: '#94a3b8' }}>+ 18% GST Applicable</div>
                    </div>
                  </div>

                  <div style={{ borderTop: '1px dashed rgba(147, 51, 234, 0.3)', paddingTop: '8px', fontSize: '0.72rem', color: '#cbd5e1' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '3px' }}>
                      <span style={{ color: '#94a3b8' }}>Institution:</span>
                      <span style={{ fontWeight: 600, color: '#fff' }}>{institutionName}</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '3px' }}>
                      <span style={{ color: '#94a3b8' }}>Dean/Admin:</span>
                      <span style={{ fontWeight: 600, color: '#fff' }}>{adminName}</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '3px' }}>
                      <span style={{ color: '#94a3b8' }}>Official Email:</span>
                      <span style={{ fontWeight: 600, color: '#fff' }}>{instEmail}</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: '#94a3b8' }}>Campus Location:</span>
                      <span style={{ fontWeight: 600, color: '#fff' }}>{city}, {state}</span>
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.7rem', color: '#34d399', background: 'rgba(16, 185, 129, 0.1)', border: '1px solid rgba(16, 185, 129, 0.3)', padding: '6px 10px', borderRadius: '10px', marginBottom: '12px' }}>
                  <Shield size={14} />
                  <span>Auto-onboards client into Product Admin upon successful payment</span>
                </div>

                {/* Sticky Action Buttons Step 3 */}
                <div style={{ display: 'flex', gap: '8px' }}>
                  <button
                    type="button"
                    onClick={() => setCurrentInstStep(2)}
                    style={{
                      flex: 1,
                      padding: '10px 14px',
                      borderRadius: '12px',
                      border: '1px solid rgba(147, 51, 234, 0.4)',
                      background: '#0d051e',
                      color: '#cbd5e1',
                      fontSize: '0.82rem',
                      fontWeight: 700,
                      cursor: 'pointer'
                    }}
                  >
                    ← Back to Edit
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
                    <span>{isLoading ? 'Connecting to Razorpay...' : 'Confirm & Pay with Razorpay'}</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Footer */}
        <div className="campus-card-footer">
          Already have an account?{' '}
          <Link to="/login" className="campus-create-link">
            Sign In
          </Link>
        </div>
      </div>
    </div>
  );
};
