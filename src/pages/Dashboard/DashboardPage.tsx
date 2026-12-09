import React, { Suspense } from 'react';
import { useAuthStore } from '../../lib/store';

const PlatformDashboardPage = React.lazy(() =>
  import('../../platform-admin/pages/PlatformDashboardPage').then((m) => ({ default: m.PlatformDashboardPage }))
);
const InstitutionDashboardPage = React.lazy(() =>
  import('../../admin/pages/InstitutionDashboardPage').then((m) => ({ default: m.InstitutionDashboardPage }))
);
const TrainerDashboardPage = React.lazy(() =>
  import('./TrainerDashboardPage').then((m) => ({ default: m.TrainerDashboardPage }))
);
const StudentDashboard = React.lazy(() =>
  import('./StudentDashboard').then((m) => ({ default: m.StudentDashboard }))
);

const DashboardFallback: React.FC = () => (
  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '60vh' }}>
    <div style={{ textAlign: 'center' }}>
      <div className="pulse-indicator" style={{ width: '14px', height: '14px', margin: '0 auto 12px' }} />
      <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>Loading dashboard...</div>
    </div>
  </div>
);

export const DashboardPage: React.FC = () => {
  const { user, isLoading } = useAuthStore();

  if (isLoading || !user) {
    return <DashboardFallback />;
  }

  const rawRole = user.activeRole;
  const role = (rawRole === 'trainer' || rawRole === 'instructor' || rawRole === 'assessment_author' || rawRole === 'grader')
    ? 'trainer'
    : (rawRole === 'student' || rawRole === 'learner' || rawRole === 'guest')
      ? 'student'
      : (rawRole === 'org_admin' || rawRole === 'lms_admin')
        ? 'org_admin'
        : rawRole === 'platform_admin'
          ? 'platform_admin'
          : 'org_admin';

  return (
    <Suspense fallback={<DashboardFallback />}>
      {role === 'student' ? (
        <StudentDashboard />
      ) : role === 'trainer' ? (
        <TrainerDashboardPage />
      ) : role === 'platform_admin' ? (
        <PlatformDashboardPage />
      ) : (
        <InstitutionDashboardPage />
      )}
    </Suspense>
  );
};
