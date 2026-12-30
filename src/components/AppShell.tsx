import React, { useState, useEffect } from 'react';
import { Outlet, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuthStore } from '../lib/store';
import { apiClient, expireStoredSession, getStoredAccessToken, hasBackendAccessToken } from '../lib/apiClient';
import { proctoringSocket } from '../lib/proctoringSocket';
import { isRouteAllowedForRole } from '../lib/permissions';
import { Navbar } from './Navbar';
import { Sidebar } from './Sidebar';
import { Breadcrumbs } from './Breadcrumbs';
import { RoleSwitcherModal } from './RoleSwitcherModal';
import { NotificationsDrawer } from './NotificationsDrawer';
import { GlobalSearchModal } from './GlobalSearchModal';
import { StudentLeaderboardWelcomeModal } from './StudentLeaderboardWelcomeModal';
import { useGamificationStore } from '../lib/gamificationStore';
import { RankUpModal } from './Gamification/RankUpModal';
import { LoginRewardToast, LoginRewardToastData } from './Gamification/LoginRewardToast';
import { LmsFaqChatbotWidget } from './LmsFaqChatbotWidget';
import { usePeopleStore } from '../lib/peopleStore';
import { useCourseStore } from '../lib/courseStore';
import { useAssessmentStore } from '../lib/assessmentStore';
import { useCohortStore } from '../lib/cohortStore';
import { useDepartmentStore } from '../lib/departmentStore';
import { useLearningPathStore } from '../lib/learningPathStore';
import { useAnnouncementStore } from '../lib/announcementStore';
import { LANGUAGE_CHANGED_EVENT, syncWebLanguageFromBackend } from '../i18n';
import { useTranslation } from 'react-i18next';

export const AppShell: React.FC = () => {
  const { t: _ts, i18n } = useTranslation('screens');
  // 1. Auth & Router Hooks (always called at top level)
  const { user, isAuthenticated, isLoading, fetchNotifications } = useAuthStore();
  const location = useLocation();
  const navigate = useNavigate();
  const { recordDailyLogin } = useGamificationStore();

  useEffect(() => {
    if (isAuthenticated && user) {
      // Sync user's language preference from backend and refresh localized data when language changes
      syncWebLanguageFromBackend().catch(() => {});
      const onLangChanged = () => {
        fetchNotifications();
        useCourseStore.getState().fetchCourses(true).catch(() => {});
        useAssessmentStore.getState().fetchAssessments().catch(() => {});
        useAnnouncementStore.getState().fetchAnnouncements().catch(() => {});
        useLearningPathStore.getState().fetchPaths().catch(() => {});
      };
      window.addEventListener(LANGUAGE_CHANGED_EVENT, onLangChanged);

      // Immediate critical fetches only (deduplicated by apiClient)
      fetchNotifications();
      useCourseStore.getState().fetchCourses().catch(() => {});

      const isStudentUser = user.activeRole === 'student' || user.activeRole === 'learner';

      // Defer secondary background preloads so the active page renders & loads without contention
      const preloadTimer = setTimeout(() => {
        useAssessmentStore.getState().fetchAssessments().catch(() => {});
        useCohortStore.getState().fetchCohorts().catch(() => {});
        useAnnouncementStore.getState().fetchAnnouncements().catch(() => {});
        if (!isStudentUser) {
          usePeopleStore.getState().fetchPeople().catch(() => {});
          useDepartmentStore.getState().fetchDepartments().catch(() => {});
          useLearningPathStore.getState().fetchPaths().catch(() => {});
        }
      }, 2500);

      // Cross-tab and multi-window sync: refresh notifications on storage changes and BroadcastChannel
      const handleStorage = (e: StorageEvent) => {
        if (e.key === 'venilearn_notifications') {
          fetchNotifications();
        }
      };
      window.addEventListener('storage', handleStorage);

      const notifBc = typeof BroadcastChannel !== 'undefined'
        ? new BroadcastChannel('venilearn_notifications_broadcast_v1')
        : null;
      if (notifBc) {
        notifBc.onmessage = () => {
          fetchNotifications();
        };
      }

      // Check scheduled exams for manual proctoring and notify trainers/admins
      const checkScheduledExams = () => {
        const isAdminOrTrainer =
          (user.activeRole as any) === 'admin' ||
          user.activeRole === 'org_admin' ||
          user.activeRole === 'platform_admin' ||
          user.activeRole === 'trainer' ||
          user.activeRole === 'instructor';
        if (!isAdminOrTrainer) return;

        const allAssessments = useAssessmentStore.getState().assessments;
        const now = new Date();
        allAssessments.forEach((asm) => {
          if (asm.proctoringMode === 'manual' || asm.proctoringMode === 'combined' || asm.proctoringRequired) {
            if (asm.availabilityStart) {
              const start = new Date(asm.availabilityStart);
              const diffMinutes = (start.getTime() - now.getTime()) / (1000 * 60);

              // 30-minute advance notification
              if (diffMinutes > 0 && diffMinutes <= 30) {
                useAuthStore.getState().notifyUpcomingExamIn30Minutes({
                  assessmentId: asm.id,
                  assessmentTitle: asm.title,
                  creatorId: (asm as any).createdBy || (asm as any).instructorId || (asm as any).trainerId,
                  startTime: asm.availabilityStart,
                });
              }

              // Scheduled start notification
              if (now >= start) {
                useAuthStore.getState().notifyScheduledExamStarted({
                  assessmentId: asm.id,
                  assessmentTitle: asm.title,
                  creatorId: (asm as any).createdBy || (asm as any).instructorId || (asm as any).trainerId,
                });
              }
            }
          }
        });
      };

      checkScheduledExams();

      // Connect real-time socket to receive immediate account suspension / force-logout events
      const token = getStoredAccessToken();
      if (token && hasBackendAccessToken()) {
        const socketRole = isStudentUser ? 'student' : 'admin';
        proctoringSocket.connect(token, undefined, socketRole);
      }
      const unsubSuspended = proctoringSocket.on('account:suspended', () => {
        expireStoredSession();
      });

      const verifyActiveAccount = () => {
        if (hasBackendAccessToken()) {
          apiClient.get('/auth/me', undefined, 0).catch(() => {});
        }
      };

      verifyActiveAccount();

      // Cross-tab instant suspension check (for same-browser testing across tabs)
      const statusBc = typeof BroadcastChannel !== 'undefined'
        ? new BroadcastChannel('venilearn_account_status_v1')
        : null;
      if (statusBc) {
        statusBc.onmessage = (ev) => {
          if (
            ev.data?.userId === user.id &&
            (ev.data?.status === 'suspended' || ev.data?.status === 'deactivated')
          ) {
            expireStoredSession();
          }
        };
      }

      // Periodic refresh for new notifications, scheduled exams, and active account status (paused when tab is hidden)
      const pollTimer = setInterval(() => {
        if (typeof document !== 'undefined' && document.hidden) return;
        verifyActiveAccount();
        fetchNotifications();
        checkScheduledExams();
      }, 10000);

      // Re-verify active session/account status immediately when returning to the tab
      const handleVisibilityOrFocus = () => {
        if (typeof document !== 'undefined' && document.hidden) return;
        verifyActiveAccount();
        fetchNotifications();
      };
      window.addEventListener('focus', handleVisibilityOrFocus);
      document.addEventListener('visibilitychange', handleVisibilityOrFocus);

      return () => {
        clearTimeout(preloadTimer);
        unsubSuspended?.();
        window.removeEventListener('storage', handleStorage);
        window.removeEventListener(LANGUAGE_CHANGED_EVENT, onLangChanged);
        window.removeEventListener('focus', handleVisibilityOrFocus);
        document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
        if (notifBc) notifBc.close();
        if (statusBc) statusBc.close();
        clearInterval(pollTimer);
      };
    }
  }, [isAuthenticated, user?.id, user?.activeRole, fetchNotifications]);

  // Verify account status on every route navigation so suspended users cannot browse pages
  useEffect(() => {
    if (isAuthenticated && user && hasBackendAccessToken()) {
      apiClient.get('/auth/me', undefined, 0).catch(() => {});
    }
  }, [isAuthenticated, user?.id, location.pathname]);

  // 2. UI Layout States
  const [mobileOpen, setMobileOpen] = useState(false);
  const [desktopCollapsed, setDesktopCollapsed] = useState(false);
  const [roleSwitcherOpen, setRoleSwitcherOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [leaderboardModalOpen, setLeaderboardModalOpen] = useState(false);
  const [loginRewardToast, setLoginRewardToast] = useState<LoginRewardToastData | null>(null);

  const isStudent = user?.activeRole === 'student' || user?.activeRole === 'learner' || user?.activeRole === 'guest';

  // 3. Responsive Resize Handler
  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth > 1024) {
        setMobileOpen(false);
      }
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // 4. Sidebar Toggle Handler
  const handleToggleSidebar = () => {
    if (window.innerWidth <= 1024) {
      setMobileOpen((prev) => !prev);
    } else {
      setDesktopCollapsed((prev) => !prev);
    }
  };

  // 5. Global Keyboard Shortcuts: Ctrl+K (Search), Ctrl+B (Sidebar)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        handleToggleSidebar();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // 6. Role Permission Validation
  useEffect(() => {
    if (isAuthenticated && user && !isLoading) {
      if (!isRouteAllowedForRole(location.pathname, user.activeRole)) {
        navigate('/dashboard', { replace: true });
      }
    }
  }, [user?.activeRole, location.pathname, isAuthenticated, isLoading, navigate]);

  // 7. Student Leaderboard Welcome Pop-Up on Login
  useEffect(() => {
    if (!isAuthenticated || !user || isLoading) return;
    if (!isStudent) return;

    // Check if triggered explicitly upon login or first session load
    const shouldShow = sessionStorage.getItem('show_student_leaderboard_popup');
    const todayStr = new Date().toISOString().slice(0, 10);
    const dismissedDay = localStorage.getItem('venilearn_dismiss_leaderboard_popup');

    if (shouldShow === 'true' || (!dismissedDay || dismissedDay !== todayStr)) {
      if (shouldShow === 'true' || !sessionStorage.getItem('venilearn_student_leaderboard_shown')) {
        setLeaderboardModalOpen(true);
        sessionStorage.setItem('venilearn_student_leaderboard_shown', 'true');
        sessionStorage.removeItem('show_student_leaderboard_popup');
      }
    }

    const handleTrigger = () => {
      setLeaderboardModalOpen(true);
    };
    window.addEventListener('open-student-leaderboard-popup', handleTrigger);
    return () => window.removeEventListener('open-student-leaderboard-popup', handleTrigger);
  }, [isAuthenticated, user?.id, isStudent, isLoading]);

  // 8. Automatic Daily Login Rewards & Streaks
  useEffect(() => {
    if (!isAuthenticated || !user || isLoading || !isStudent) return;
    try {
      const res = recordDailyLogin(user.id);
      if (res.awarded) {
        setLoginRewardToast({
          dailyPoints: res.dailyPoints ?? res.pointsAwarded ?? 5,
          streak: res.streak ?? res.newStreak ?? 1,
          milestoneBonus: res.milestoneBonus,
          milestoneDays: res.milestoneDays,
        });
      }
    } catch (e) {
      console.warn('Gamification daily login error:', e);
    }
  }, [isAuthenticated, user?.id, isStudent, isLoading, recordDailyLogin]);

  // Public Routes (allowed for unauthenticated preview)
  const isPublicRoute =
    location.pathname.startsWith('/course/') ||
    location.pathname.startsWith('/courses/') ||
    location.pathname === '/catalog' ||
    location.pathname === '/join-course';

  // Render centered loading state while session restoration completes
  if (isLoading) {
    return (
      <div style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'var(--bg-app)',
        color: 'var(--text-main)'
      }}>
        <div style={{ textAlign: 'center' }}>
          <div className="pulse-indicator" style={{ width: '16px', height: '16px', margin: '0 auto 16px' }} />
          <div style={{ fontSize: '0.875rem', color: 'var(--text-muted)' }}>{_ts('restoring_secure_session_e2bfe0')}</div>
        </div>
      </div>
    );
  }

  // If not authenticated and accessing a protected route, safely redirect to login with intended return URL
  if (!isAuthenticated && !isPublicRoute) {
    const redirectParam = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/login?redirect=${redirectParam}`} replace />;
  }

  return (
    <div className={`app-shell ${desktopCollapsed ? 'sidebar-collapsed' : ''}`}>
      {/* Left Sidebar */}
      <Sidebar
        isOpen={mobileOpen}
        onClose={() => setMobileOpen(false)}
      />

      {/* Main Wrapper */}
      <div className="main-wrapper">
        <Navbar
          onToggleSidebar={handleToggleSidebar}
          onOpenRoleSwitcher={() => setRoleSwitcherOpen(true)}
          onOpenNotifications={() => setNotificationsOpen((prev) => !prev)}
          isNotificationsOpen={notificationsOpen}
          onOpenSearch={() => setSearchOpen(true)}
        />

        {/* Independently Scrollable Main Content Area */}
        <main className="main-content">
          <div className="page-body">
            <Breadcrumbs />
            <Outlet key={i18n.language} />
          </div>
        </main>
      </div>

      {/* Overlays / Modals */}
      <RoleSwitcherModal
        isOpen={roleSwitcherOpen}
        onClose={() => setRoleSwitcherOpen(false)}
      />

      <NotificationsDrawer
        isOpen={notificationsOpen}
        onClose={() => setNotificationsOpen(false)}
      />

      <GlobalSearchModal
        isOpen={searchOpen}
        onClose={() => setSearchOpen(false)}
      />

      {/* Student Leaderboard Welcome Pop-Up */}
      {isStudent && (
        <StudentLeaderboardWelcomeModal
          isOpen={leaderboardModalOpen}
          onClose={() => setLeaderboardModalOpen(false)}
        />
      )}

      {/* Student Rank Up Celebration Modal */}
      {isStudent && user && (
        <RankUpModal studentId={user.id} />
      )}

      {/* Floating Login Reward Toast */}
      <LmsFaqChatbotWidget />
      {loginRewardToast && (
        <LoginRewardToast
          data={loginRewardToast}
          onClose={() => setLoginRewardToast(null)}
        />
      )}
    </div>
  );
};
