export interface PlanFeature {
  id: string;
  tier: string;
  name: string;
  productType: string;
  monthlyFee: number;
  billingFrequency: string;
  description: string;
  features: string[];
  branchLimit: number;
  userLimit: number;
  storageGB?: number;
  isPopular?: boolean;
}

export const PROD_PRODUCT_ADMIN_URL =
  'https://product-backend-production-c2cb8790.up.railway.app/api/v1';

export const getProductAdminUrl = (): string => {
  const envUrl = (import.meta as any).env?.VITE_PRODUCT_ADMIN_URL;
  if (envUrl && typeof envUrl === 'string' && envUrl.trim()) {
    const trimmed = envUrl.trim();
    if (
      typeof window !== 'undefined' &&
      window.location.protocol === 'https:' &&
      trimmed.startsWith('http://')
    ) {
      return PROD_PRODUCT_ADMIN_URL;
    }
    return trimmed;
  }
  return PROD_PRODUCT_ADMIN_URL;
};

const PRODUCT_ADMIN_URL = getProductAdminUrl();

export const subscriptionApi = {
  /**
   * Fetch active LMS plans from Master Product Admin
   */
  getPlans: async (): Promise<PlanFeature[]> => {
    try {
      const res = await fetch(`${PRODUCT_ADMIN_URL}/billing/plans?productType=lms`);
      if (!res.ok) throw new Error('Failed to fetch LMS plans');
      const data = await res.json();
      return data.data || [];
    } catch (err) {
      console.warn('[LMS subscriptionApi Warning]: Falling back to standard catalog', err);
      return [
        {
          id: 'plan-lms-starter',
          tier: 'starter',
          name: 'LMS Starter',
          productType: 'lms',
          monthlyFee: 1899,
          billingFrequency: 'monthly',
          description: 'Tutoring centers, individual trainers and language institutes.',
          features: ['Up to 100 Active Students', 'Course Hosting', 'MCQ Quizzes & Auto-grading'],
          branchLimit: 1,
          userLimit: 100,
        },
        {
          id: 'plan-lms-professional',
          tier: 'professional',
          name: 'LMS Professional',
          productType: 'lms',
          monthlyFee: 3999,
          billingFrequency: 'monthly',
          description: 'Full-stack tech academies and coaching centers with live classes.',
          features: ['Up to 500 Students', 'Live Virtual Classrooms', 'Coding Sandboxes', 'Automated Certificates'],
          branchLimit: 3,
          userLimit: 500,
          isPopular: true,
        },
        {
          id: 'plan-lms-enterprise',
          tier: 'enterprise',
          name: 'LMS Enterprise',
          productType: 'lms',
          monthlyFee: 6499,
          billingFrequency: 'monthly',
          description: 'IIT-JEE / NEET institutions and university programs with AI proctoring.',
          features: ['Unlimited Students', 'AI Anti-cheat Proctoring', 'Multi-batch Schedules', 'White-labeled App'],
          branchLimit: 999,
          userLimit: 999,
        },
      ];
    }
  },

  /**
   * Create Razorpay Order
   */
  createOrder: async (payload: {
    productType: 'lms';
    planTier: string;
    billingFrequency: 'monthly' | 'annual';
    businessName: string;
    email: string;
    phone: string;
  }) => {
    const res = await fetch(`${PRODUCT_ADMIN_URL}/billing/razorpay/create-order`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || 'Failed to initialize payment gateway.');
    }
    return await res.json();
  },

  /**
   * Verify Razorpay Payment and Auto-onboard into LMS & Product Admin
   */
  verifyAndOnboard: async (payload: {
    razorpay_order_id: string;
    razorpay_payment_id: string;
    razorpay_signature: string;
    registrationData: any;
  }) => {
    const res = await fetch(`${PRODUCT_ADMIN_URL}/billing/razorpay/verify-and-onboard`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || 'Payment verification or account onboarding failed.');
    }
    return await res.json();
  },

  /**
   * Dynamically load Razorpay Checkout SDK
   */
  loadRazorpaySdk: (): Promise<boolean> => {
    return new Promise((resolve) => {
      if ((window as any).Razorpay) {
        resolve(true);
        return;
      }
      const script = document.createElement('script');
      script.src = 'https://checkout.razorpay.com/v1/checkout.js';
      script.async = true;
      script.onload = () => resolve(true);
      script.onerror = () => {
        console.error('Failed to load Razorpay SDK');
        resolve(false);
      };
      document.body.appendChild(script);
    });
  },
};
