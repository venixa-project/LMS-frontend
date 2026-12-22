import React, { Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useNavigate } from 'react-router-dom';
import { KeyRound, X } from 'lucide-react';
import { AppShell } from './components/AppShell';
import { RoleGuard } from './components/RoleGuard';
import { GlobalFileUploadAnimation } from './components/GlobalFileUploadAnimation';

import { LoginPage } from './pages/Auth/LoginPage';
import { RegisterPage } from './pages/Auth/RegisterPage';
import { ForgotPasswordPage } from './pages/Auth/ForgotPasswordPage';
import { AcceptInvitePage } from './pages/Auth/AcceptInvitePage';
import { ChangePasswordPage } from './pages/Auth/ChangePasswordPage';
import { ProfilePage } from './pages/Auth/ProfilePage';
import { DashboardPage } from './pages/Dashboard/DashboardPage';
import { OrganizationsPage } from './pages/Administration/OrganizationsPage';
import { DepartmentsPage } from './pages/Administration/DepartmentsPage';
import { PeoplePage } from './pages/Administration/PeoplePage';
import { CohortsPage } from './pages/Administration/CohortsPage';
import { CohortCreatePage } from './pages/Administration/CohortCreatePage';
import { PersonCreatePage } from './pages/Administration/PersonCreatePage';
import { PersonEditPage } from './pages/Administration/PersonEditPage';
import { AdminPlannerPage } from './pages/Administration/AdminPlannerPage';
import { RolesPage } from './pages/Administration/RolesPage';
import { OrganisationManagementPage } from './pages/Organisation/OrganisationManagementPage';
import { CoursesPage } from './pages/Courses/CoursesPage';
import { CourseBuilderPage } from './pages/Courses/CourseBuilderPage';
import { LearningPathsPage } from './pages/Courses/LearningPathsPage';
import { LearnerCoursePlayerPage } from './pages/Courses/LearnerCoursePlayerPage';
import { EnrollmentsPage } from './pages/Academics/EnrollmentsPage';
import { PublicCourseDetailsPage } from './pages/Courses/PublicCourseDetailsPage';
import { JoinCourseWithLinkPage } from './pages/Courses/JoinCourseWithLinkPage';
import { ShareCoursePage } from './pages/Courses/ShareCoursePage';
import { AssignStudentsPage } from './pages/Courses/AssignStudentsPage';
import { MomentumPage } from './pages/Momentum/MomentumPage';
import { LeaderboardPage } from './pages/Academics/LeaderboardPage';
import { LiveSessionsPage } from './pages/LiveSessions/LiveSessionsPage';
import { AttendanceLedgerPage } from './pages/LiveSessions/AttendanceLedgerPage';
import { QuestionBanksPage } from './pages/Assessments/QuestionBanksPage';
import { AssessmentsPage } from './pages/Assessments/AssessmentsPage';
import { ExamPlayerPage } from './pages/Assessments/ExamPlayerPage';
import { MyProctoringReportPage } from './pages/Assessments/MyProctoringReportPage';
import { GradingPage } from './pages/Grading/GradingPage';
import { ProctoringPage } from './pages/Proctoring/ProctoringPage';
import { ProctoringVideosPage } from './pages/Proctoring/ProctoringVideosPage';
import { CertificatesPage } from './pages/Certificates/CertificatesPage';
import { VerifyCertificatePage } from './pages/Certificates/VerifyCertificatePage';
import { ReportsPage } from './pages/Reports/ReportsPage';
import { NotificationsCenterPage } from './pages/Notifications/NotificationsCenterPage';
import { IntegrationsPage } from './pages/System/IntegrationsPage';
import { PlatformSettingsPage } from './pages/System/PlatformSettingsPage';
import { AdminSupportPage } from './admin/pages/AdminSupportPage';
import { NotFoundPage } from './pages/ErrorPages/NotFoundPage';
import { UnauthorizedPage } from './pages/ErrorPages/UnauthorizedPage';

const RouteLoadingFallback: React.FC = () => (
  <div style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '16px', maxWidth: '1200px', margin: '0 auto' }}>
    <div style={{ height: '32px', width: '220px', borderRadius: '10px', background: 'var(--bg-card)', border: '1px solid var(--border-subtle)' }} />
    <div style={{ height: '120px', width: '100%', borderRadius: '14px', background: 'var(--bg-card)', border: '1px solid var(--border-subtle)' }} />
  </div>
);
import { useAuthStore } from './lib/store';

const IndexRouteRedirect: React.FC = () => {
  return <Navigate to="/dashboard" replace />;
};

const TemporaryPasswordNoticeModal: React.FC = () => {
  const { user } = useAuthStore();
  const [dismissed, setDismissed] = React.useState(false);
  const navigate = useNavigate();

  React.useEffect(() => {
    if (sessionStorage.getItem('venilearn_dismissed_pwd_notice') === 'true') {
      setDismissed(true);
    }
  }, []);

  if (!user?.mustChangePassword || dismissed) return null;

  const handleDismiss = () => {
    sessionStorage.setItem('venilearn_dismissed_pwd_notice', 'true');
    setDismissed(true);
  };

  const handleGoToProfile = () => {
    handleDismiss();
    navigate('/profile?tab=security');
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9999,
        background: 'rgba(5, 7, 18, 0.75)',
        backdropFilter: 'blur(4px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '20px',
      }}
      onClick={handleDismiss}
    >
      <div
        className="card"
        style={{
          maxWidth: '460px',
          width: '100%',
          padding: '24px',
          border: '1px solid var(--border-accent)',
          boxShadow: '0 20px 40px -15px rgba(0,0,0,0.7)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '14px' }}>
          <div
            style={{
              width: '40px',
              height: '40px',
              borderRadius: '50%',
              background: 'rgba(99, 102, 241, 0.15)',
              color: 'var(--primary)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <KeyRound size={20} />
          </div>
          <div style={{ flex: 1 }}>
            <h3 style={{ fontSize: '1.15rem', margin: 0, fontWeight: 700, color: 'var(--text-main)' }}>
              Welcome to VeniLearn!
            </h3>
            <span className="text-muted text-xs">Account security recommendation</span>
          </div>
          <button
            type="button"
            onClick={handleDismiss}
            style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}
          >
            <X size={18} />
          </button>
        </div>

        <p className="text-secondary text-sm" style={{ lineHeight: 1.5, marginBottom: '20px' }}>
          You logged in with an initial password. You can easily change your password anytime in your Profile.
        </p>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
          <button type="button" className="btn btn-secondary btn-sm" onClick={handleDismiss}>
            Got it, Continue
          </button>
          <button type="button" className="btn btn-primary btn-sm" onClick={handleGoToProfile}>
            Change in Profile
          </button>
        </div>
      </div>
    </div>
  );
};

const FirstLoginPasswordGuard: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  return (
    <>
      <TemporaryPasswordNoticeModal />
      {children}
    </>
  );
};

export const App: React.FC = () => {

  return (
    <BrowserRouter>
      <Suspense fallback={<RouteLoadingFallback />}>
        <Routes>
          {/* Public Authentication Routes */}
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/accept-invite" element={<AcceptInvitePage />} />

          {/* Dedicated Fullscreen Exam Player (No AppShell sidebar to prevent distractions) */}
          <Route path="/exam/:id" element={<ExamPlayerPage />} />

          {/* Main Application Shell Protected Layout */}
          <Route path="/" element={<FirstLoginPasswordGuard><AppShell /></FirstLoginPasswordGuard>}>
            <Route index element={<IndexRouteRedirect />} />
            <Route path="change-password" element={<ChangePasswordPage />} />
            <Route path="dashboard" element={<DashboardPage />} />

            {/* Platform Admin Only Protected Routes */}
            <Route element={<RoleGuard allowedRoles={['platform_admin']} />}>
              <Route path="organizations" element={<OrganizationsPage />} />
              <Route path="roles" element={<RolesPage />} />
              <Route path="integrations" element={<IntegrationsPage />} />
              <Route path="settings" element={<PlatformSettingsPage />} />
            </Route>

            {/* Organisation Management & Admin Directory (Platform Admin & Institution Admin) */}
            <Route element={<RoleGuard allowedRoles={['platform_admin', 'org_admin']} />}>
              <Route path="organisation" element={<OrganisationManagementPage />} />
              <Route path="organisation/company-profile" element={<OrganisationManagementPage subNav="ca-company-profile" />} />
              <Route path="organisation/branches-locations" element={<OrganisationManagementPage subNav="ca-branches-locations" />} />
              <Route path="organisation/departments-designations" element={<OrganisationManagementPage subNav="ca-departments-designations" />} />
              <Route path="organisation/categories-domains" element={<OrganisationManagementPage subNav="ca-categories-domains" />} />
              <Route path="organisation/teams-hierarchy" element={<Navigate to="/organisation/departments-designations" replace />} />

              <Route path="departments" element={<DepartmentsPage />} />
              <Route path="people" element={<PeoplePage />} />
              <Route path="people/new" element={<PersonCreatePage />} />
              <Route path="people/student/new" element={<PersonCreatePage />} />
              <Route path="people/faculty/new" element={<PersonCreatePage />} />
              <Route path="people/staff/new" element={<PersonCreatePage />} />
              <Route path="people/:id/edit" element={<PersonEditPage />} />
              <Route path="students/new" element={<PersonCreatePage />} />
              <Route path="faculty" element={<PeoplePage initialMode="faculty" />} />
              <Route path="faculty/new" element={<PersonCreatePage />} />
              <Route path="cohorts/new" element={<CohortCreatePage />} />
              <Route path="enrollments" element={<EnrollmentsPage />} />
              <Route path="support" element={<AdminSupportPage />} />
            </Route>

            {/* Cohorts & Batches (Admin, Trainer & Enrolled Student View) */}
            <Route path="cohorts" element={<CohortsPage />} />

            {/* Academic Operations & Teaching (Platform Admin, Org Admin, Trainer) */}
            <Route element={<RoleGuard allowedRoles={['platform_admin', 'org_admin', 'trainer']} />}>
              <Route path="students" element={<PeoplePage initialMode="students" />} />
              <Route path="courses/:id/share" element={<ShareCoursePage />} />
              <Route path="course/:id/share" element={<ShareCoursePage />} />
              <Route path="courses/share" element={<ShareCoursePage />} />
              <Route path="courses/:id/assign-students" element={<AssignStudentsPage />} />
              <Route path="course/:id/assign-students" element={<AssignStudentsPage />} />
              <Route path="courses/assign-students" element={<AssignStudentsPage />} />
              <Route path="course-builder" element={<CourseBuilderPage />} />
              <Route path="learning-paths" element={<LearningPathsPage />} />
              <Route path="question-banks" element={<QuestionBanksPage />} />
              <Route path="grading" element={<GradingPage />} />
              <Route path="proctoring" element={<ProctoringPage />} />
              <Route path="proctoring-videos" element={<ProctoringVideosPage />} />
              <Route path="proctoring/videos" element={<ProctoringVideosPage />} />
              <Route path="reports" element={<ReportsPage />} />
            </Route>

            {/* Assessments & Evaluations (Universal Access for Admin, Faculty & Students) */}
            <Route path="assessments" element={<AssessmentsPage />} />

            {/* Course Discovery, Learning Player & Link Enrollment */}
            <Route path="courses" element={<CoursesPage />} />
            <Route path="my-courses" element={<CoursesPage />} />
            <Route path="course/:id" element={<PublicCourseDetailsPage />} />
            <Route path="courses/:id" element={<PublicCourseDetailsPage />} />
            <Route path="join-course" element={<JoinCourseWithLinkPage />} />
            <Route path="my-learning" element={<CoursesPage />} />
            <Route path="my_learning" element={<CoursesPage />} />
            <Route path="catalog" element={<CoursesPage />} />
            <Route path="course-player/:id" element={<LearnerCoursePlayerPage />} />
            <Route path="course-player" element={<Navigate to="/my-learning" replace />} />
            <Route path="learning-materials" element={<Navigate to="/my-learning" replace />} />
            <Route path="my-paths" element={<LearningPathsPage />} />
            <Route path="momentum" element={<MomentumPage />} />
            <Route path="leaderboard" element={<LeaderboardPage />} />

            {/* Academic Calendar & Planner (All Roles) */}
            <Route path="calendar" element={<AdminPlannerPage />} />
            <Route path="planner" element={<AdminPlannerPage />} />

            {/* Live Sessions, Timetable & Attendance */}
            <Route path="timetable" element={<LiveSessionsPage defaultTab="timetable" />} />
            <Route path="weekly-timetable" element={<LiveSessionsPage defaultTab="timetable" />} />
            <Route path="classes-timetable" element={<LiveSessionsPage defaultTab="timetable" />} />
            <Route path="live-sessions" element={<LiveSessionsPage defaultTab="live_sessions" />} />
            <Route path="my-sessions" element={<LiveSessionsPage defaultTab="live_sessions" />} />
            <Route path="recorded-classes" element={<LiveSessionsPage defaultTab="recordings" />} />
            <Route path="recorded" element={<LiveSessionsPage defaultTab="recordings" />} />
            <Route path="recorded_classes" element={<LiveSessionsPage defaultTab="recordings" />} />
            <Route path="recordings" element={<LiveSessionsPage defaultTab="recordings" />} />
            <Route path="attendance" element={<AttendanceLedgerPage />} />
            <Route path="attendance-ledger" element={<AttendanceLedgerPage />} />

            {/* Student Assessments & Transcripts */}
            <Route path="assignments" element={<AssessmentsPage defaultTab="assignments" />} />
            <Route path="my-assignments" element={<AssessmentsPage defaultTab="assignments" />} />
            <Route path="my_assignments" element={<AssessmentsPage defaultTab="assignments" />} />
            <Route path="my-assessments" element={<AssessmentsPage defaultTab="assessments" />} />
            <Route path="my_assessments" element={<AssessmentsPage defaultTab="assessments" />} />
            <Route path="my-results" element={<AssessmentsPage defaultTab="results" />} />
            <Route path="my_results" element={<AssessmentsPage defaultTab="results" />} />
            <Route path="my-proctoring-reports" element={<MyProctoringReportPage />} />
            <Route path="my_proctoring_reports" element={<MyProctoringReportPage />} />
            <Route path="my_proctoring_report" element={<MyProctoringReportPage />} />
            <Route path="my_proctoring_report/:sessionId" element={<MyProctoringReportPage />} />
            <Route path="my-proctoring-report" element={<MyProctoringReportPage />} />
            <Route path="my-proctoring-report/:sessionId" element={<MyProctoringReportPage />} />

            {/* Certificates, Verification, Notifications & Profile */}
            <Route path="certificates" element={<CertificatesPage />} />
            <Route path="my-certificates" element={<CertificatesPage />} />
            <Route path="verify-certificate" element={<VerifyCertificatePage />} />
            <Route path="verify-certificate/:certId" element={<VerifyCertificatePage />} />
            <Route path="notifications" element={<NotificationsCenterPage />} />
            <Route path="profile" element={<ProfilePage />} />

            {/* Error fallback routes */}
            <Route path="unauthorized" element={<UnauthorizedPage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Routes>
      </Suspense>
      <GlobalFileUploadAnimation />
    </BrowserRouter>
  );
};
