import React from 'react';
import { Link } from 'react-router-dom';
import { ShieldAlert, ArrowLeft, Home, Shield } from 'lucide-react';
import { useAuthStore } from '../../lib/store';
import { useTranslation } from 'react-i18next';

export const UnauthorizedPage: React.FC = () => {
  const { t: _ts } = useTranslation('screens');
  const { user } = useAuthStore();

  return (
    <div style={{
      minHeight: '70vh',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      textAlign: 'center',
      padding: '24px'
    }}>
      <div style={{ maxWidth: '520px' }}>
        <div style={{
          width: '72px',
          height: '72px',
          borderRadius: '50%',
          background: 'var(--danger-bg)',
          color: 'var(--danger)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          margin: '0 auto 20px'
        }}>
          <ShieldAlert size={40} />
        </div>

        <h1 style={{ fontSize: '3rem', fontWeight: 800, margin: 0, color: 'var(--danger)', letterSpacing: '-0.03em' }}>
          403
        </h1>
        <h2 style={{ fontSize: '1.4rem', marginBottom: '10px' }}>{_ts('access_denied_bull_insufficient__848ee0')}</h2>
        <p className="text-secondary text-sm" style={{ marginBottom: '16px', lineHeight: 1.5 }}>
          {_ts('your_current_active_role_693d7f')}<strong>{user?.activeRole || 'Guest'}</strong>{_ts('does_not_have_the_required_rbac__6ea128')}
        </p>

        <div style={{
          background: 'var(--bg-card)',
          border: '1px solid var(--border-subtle)',
          borderRadius: 'var(--radius-md)',
          padding: '12px 16px',
          fontSize: '0.8rem',
          color: 'var(--text-muted)',
          marginBottom: '24px',
          textAlign: 'left'
        }}>
          <strong>{_ts('demo_notice_87751f')}</strong> {_ts('use_the_7400a1')} <strong>{_ts('role_switcher_97f8e5')}</strong> {_ts('at_the_top_bar_to_test_as_abaa6b')} <strong>{_ts('platform_admin_151d97')}</strong>, <strong>{_ts('lms_admin_de60da')}</strong>{_ts('or_80d022')} <strong>{_ts('instructor_07f8bc')}</strong>.
        </div>

        <div style={{ display: 'flex', justifyContent: 'center', gap: '12px' }}>
          <Link to="/dashboard" className="btn btn-primary">
            <Home size={15} /> {_ts('back_to_my_dashboard_c7fea9')}
          </Link>
        </div>
      </div>
    </div>
  );
};
