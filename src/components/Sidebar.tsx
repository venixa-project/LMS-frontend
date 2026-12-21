import React, { useState, useEffect, useMemo } from 'react';
import { NavLink, Link, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuthStore } from '../lib/store';
import {
  LayoutDashboard, BookOpen, Route, Video, HelpCircle,
  ClipboardCheck, PenTool, Eye, Award, BarChart3, Bell,
  Plug, Settings, Building2, Building, Briefcase, MapPin, Network, Users, UsersRound,
  Shield, Search, Trophy, GraduationCap, Calendar, Clock,
  UserCheck, User, Megaphone, Compass, Library, Layers, X, Play, Flame, Zap,
  Link2, Share2, ChevronDown, ChevronRight, FileText, CheckCircle, LifeBuoy
} from 'lucide-react';
import { getNavigationForRole, type NavItem } from '../lib/permissions';
import { useOrganisationBranding } from '../lib/useOrganisationBranding';
import { AnimatedAvatar } from './AnimatedAvatar';

const iconMap: Record<string, any> = {
  LayoutDashboard,
  Building2,
  Building,
  Briefcase,
  MapPin,
  Network,
  Users,
  UsersRound,
  Shield,
  BookOpen,
  Route,
  Video,
  HelpCircle,
  ClipboardCheck,
  PenTool,
  Eye,
  Award,
  BarChart3,
  Bell,
  LifeBuoy,
  Plug,
  Settings,
  Search,
  Trophy,
  GraduationCap,
  Calendar,
  Clock,
  UserCheck,
  User,
  Megaphone,
  Compass,
  Library,
  Layers,
  Play,
  Flame,
  Zap,
  Link2,
  Share2,
  ChevronDown,
  ChevronRight,
  FileText,
  CheckCircle,
};

// Canonical Parent Menu Icon Mapping
const groupIconMap: Record<string, any> = {
  'Main': LayoutDashboard,
  'Platform Ops': LayoutDashboard,
  'Organisation Management': Building2,
  'Multi-Tenancy': Building,
  'Identity & Access': Shield,
  'Curriculum & Teaching': BookOpen,
  'Teaching & Curriculum': BookOpen,
  'Curriculum & Programs': Route,
  'Academics & Learning': BookOpen,
  'Explore Courses': Compass,
  'Schedule & Attendance': Calendar,
  'Assessments & Evaluation': ClipboardCheck,
  'Assessments & Grading': ClipboardCheck,
  'Evaluations & Grading': ClipboardCheck,
  'Assessments & Quizzes': ClipboardCheck,
  'Assessments & Tests': ClipboardCheck,
  'Reports & Analytics': BarChart3,
  'Reports & Settings': BarChart3,
  'Learner Insights': BarChart3,
  'System & Insights': Settings,
  'Certificates & Credentials': Award,
  'Certificates & Profile': Award,
  'Credentials & Profile': Award,
  'Communications': Megaphone,
  'Announcements & Notifications': Bell,
  'Account': User,
};

interface Props {
  isOpen: boolean;
  onClose: () => void;
}

export const Sidebar: React.FC<Props> = ({ isOpen, onClose }) => {
  const { t: _ts } = useTranslation('screens');
  const { t } = useTranslation('common');
  const { navigation, user } = useAuthStore();
  const isPlatformAdmin = user?.activeRole === 'platform_admin';
  const { companyName, companyLogo } = useOrganisationBranding();
  const [sidebarLogoSrc, setSidebarLogoSrc] = useState(companyLogo || '/logo.png');

  useEffect(() => {
    setSidebarLogoSrc(companyLogo || '/logo.png');
  }, [companyLogo]);

  const location = useLocation();
  const currentPath = location.pathname;

  // Fallback navigation for guests / unauthenticated users
  const guestNav: NavItem[] = [
    { id: 'guest-catalog', label: _ts('browse_courses_f67798'), path: '/catalog', icon: 'Compass', group: 'Explore Courses' },
    { id: 'guest-join', label: _ts('join_with_link_77a079'), path: '/join-course', icon: 'Link2', group: 'Explore Courses' },
  ];

  const rawNav: NavItem[] = user ? navigation : guestNav;
  const isStudentUser = user?.activeRole === 'student' || user?.activeRole === 'learner' || user?.activeRole === 'guest';
  const activeNav: NavItem[] = rawNav.filter((item) => {
    if (isStudentUser && (item.id === 'cohorts' || item.path === '/cohorts' || (item.label && item.label.toLowerCase().includes('cohort')))) {
      return false;
    }
    // Remove Course Builder from navigation sidebar as requested (accessed via Add New Course button)
    if (item.id === 'course-builder' || item.path === '/course-builder') {
      return false;
    }
    return true;
  });

  // Active route matching helper
  const isItemActive = (item: NavItem): boolean => {
    if (item.id === 'dashboard') {
      return currentPath === '/' || currentPath === '/dashboard';
    }
    if (item.id === 'ca-company-profile') {
      return (
        currentPath === '/organisation' ||
        currentPath.startsWith('/organisation/') ||
        currentPath === '/departments' ||
        currentPath.startsWith('/departments/')
      );
    }
    if (item.id === 'ca-branches-locations') {
      return currentPath === '/organisation/branches-locations' || currentPath.startsWith('/organisation/branches-locations/');
    }
    if (item.id === 'ca-departments-designations') {
      return (
        currentPath === '/organisation/departments-designations' ||
        currentPath.startsWith('/organisation/departments-designations/') ||
        currentPath === '/departments' ||
        currentPath.startsWith('/departments/')
      );
    }
    if (item.id === 'people' || item.id === 'people-faculty') {
      return ['/people', '/students', '/faculty'].some((p) => currentPath === p || currentPath.startsWith(`${p}/`));
    }
    if (item.id === 'cohorts') {
      return currentPath === '/cohorts' || currentPath.startsWith('/cohorts/');
    }
    const queryTab = new URLSearchParams(location.search).get('tab');

    if (item.id === 'courses' || item.id === 'my-courses') {
      if (currentPath === '/my-learning') return false;
      return (
        ['/courses', '/catalog', '/join-course', '/course-builder'].some((p) => currentPath === p || currentPath.startsWith(`${p}/`)) ||
        currentPath.startsWith('/course/') ||
        (currentPath.startsWith('/course-player') && !activeNav.some((n) => n.id === 'my-learning'))
      );
    }
    if (item.id === 'my-learning') {
      return (
        currentPath === '/my-learning' ||
        currentPath.startsWith('/my-learning/') ||
        currentPath === '/my-courses' ||
        currentPath.startsWith('/course-player')
      );
    }
    if (item.id === 'course-builder') {
      return currentPath === '/course-builder' || currentPath.startsWith('/course-builder/');
    }
    if (item.id === 'learning-paths' || item.id === 'my-paths' || item.id === 'paths') {
      return currentPath === '/learning-paths' || currentPath === '/my-paths' || currentPath.startsWith('/learning-paths/');
    }
    if (item.id === 'enrollments') {
      return currentPath === '/enrollments' || currentPath.startsWith('/enrollments/');
    }
    if (item.id === 'calendar') {
      return currentPath === '/calendar' || currentPath === '/planner';
    }
    if (item.id === 'weekly-timetable') {
      return (
        currentPath === '/weekly-timetable' ||
        currentPath.startsWith('/weekly-timetable/') ||
        ((currentPath === '/my-sessions' || currentPath === '/live-sessions' || currentPath === '/timetable' || currentPath === '/classes-timetable') &&
          (queryTab === 'timetable' || queryTab === 'weekly-timetable'))
      );
    }
    if (item.id === 'recorded-classes' || item.id === 'recordings') {
      return (
        currentPath === '/recorded-classes' ||
        currentPath.startsWith('/recorded-classes/') ||
        currentPath === '/recordings' ||
        currentPath.startsWith('/recordings/') ||
        ((currentPath === '/my-sessions' || currentPath === '/live-sessions' || currentPath === '/timetable' || currentPath === '/classes-timetable') &&
          (queryTab === 'recordings' || queryTab === 'recorded-classes'))
      );
    }
    if (item.id === 'timetable' || item.id === 'classes-timetable') {
      if (queryTab === 'timetable' || queryTab === 'weekly-timetable' || queryTab === 'recordings' || queryTab === 'recorded-classes') {
        return false;
      }
      if (currentPath === '/weekly-timetable' || currentPath === '/recorded-classes' || currentPath === '/recordings') {
        return false;
      }
      if (item.path === '/my-sessions') {
        return currentPath === '/my-sessions' || currentPath.startsWith('/my-sessions/') || currentPath === '/live-sessions';
      }
      return (
        currentPath === '/timetable' || currentPath.startsWith('/timetable/') ||
        currentPath === '/classes-timetable' || currentPath.startsWith('/classes-timetable/')
      );
    }
    if (item.id === 'live-sessions') {
      if (queryTab === 'timetable' || queryTab === 'weekly-timetable' || queryTab === 'recordings' || queryTab === 'recorded-classes') {
        return false;
      }
      if (currentPath === '/weekly-timetable' || currentPath === '/recorded-classes' || currentPath === '/recordings') {
        return false;
      }
      return (
        currentPath === '/live-sessions' || currentPath.startsWith('/live-sessions/') ||
        currentPath === '/my-sessions' || currentPath.startsWith('/my-sessions/')
      );
    }
    if (item.id === 'momentum') {
      return currentPath === '/momentum' || currentPath.startsWith('/momentum/');
    }
    if (item.id === 'leaderboard') {
      return currentPath === '/leaderboard' || currentPath.startsWith('/leaderboard/');
    }
    if (item.id === 'attendance' || item.id === 'attendance-ledger') {
      return (
        currentPath === '/attendance' || currentPath.startsWith('/attendance/') ||
        currentPath === '/attendance-ledger' || currentPath.startsWith('/attendance-ledger/')
      );
    }
    if (item.id === 'assignments') {
      return currentPath === '/assignments' || currentPath.startsWith('/assignments/');
    }
    if (item.id === 'my-results') {
      return currentPath === '/my-results' || currentPath.startsWith('/my-results/');
    }
    if (item.id === 'assessments') {
      if (currentPath === '/assignments' || currentPath === '/my-results') return false;
      return currentPath === '/assessments' || currentPath === '/my-assessments' || currentPath.startsWith('/assessments/');
    }
    if (item.id === 'assignments') {
      return currentPath === '/assignments' || currentPath.startsWith('/assignments/');
    }
    if (item.id === 'my-results') {
      return currentPath === '/my-results' || currentPath.startsWith('/my-results/');
    }
    if (item.id === 'my-proctoring-reports') {
      return (
        currentPath === '/my-proctoring-reports' ||
        currentPath.startsWith('/my-proctoring-reports/') ||
        currentPath === '/my-proctoring-report' ||
        currentPath.startsWith('/my-proctoring-report/')
      );
    }
    if (item.id === 'question-banks') {
      return currentPath === '/question-banks' || currentPath.startsWith('/question-banks/');
    }
    if (item.id === 'grading') {
      return currentPath === '/grading' || currentPath.startsWith('/grading/');
    }
    if (item.id === 'proctoring') {
      return currentPath === '/proctoring' || currentPath.startsWith('/proctoring/');
    }
    if (item.id === 'certificates' || item.id === 'my-certificates') {
      return currentPath === '/certificates' || currentPath === '/my-certificates' || currentPath.startsWith('/certificates/');
    }
    if (item.id === 'reports') {
      return currentPath === '/reports' || currentPath.startsWith('/reports/');
    }
    if (item.id === 'notifications' || item.id === 'announcements') {
      return currentPath === '/notifications' || currentPath.startsWith('/notifications/');
    }
    if (item.id === 'profile') {
      return currentPath === '/profile' || currentPath.startsWith('/profile/');
    }
    if (item.id === 'structure-tenants') {
      return currentPath === '/organizations' || currentPath.startsWith('/organizations/');
    }
    if (item.id === 'roles') {
      return currentPath === '/roles' || currentPath.startsWith('/roles/');
    }
    if (item.id === 'integrations') {
      return currentPath === '/integrations' || currentPath.startsWith('/integrations/');
    }
    if (item.id === 'settings') {
      return currentPath === '/settings' || currentPath.startsWith('/settings/');
    }
    return currentPath === item.path || (item.path !== '/' && currentPath.startsWith(`${item.path}/`));
  };

  // Group nav items by their defined group property
  const groupedNav = useMemo(() => {
    const groups: Record<string, NavItem[]> = {};
    activeNav.forEach((item) => {
      const grp = item.group || 'Other';
      if (!groups[grp]) groups[grp] = [];
      groups[grp].push(item);
    });
    return groups;
  }, [activeNav]);

  // Find which group currently contains the active path
  const activeGroupName = useMemo(() => {
    for (const [grpName, items] of Object.entries(groupedNav)) {
      if (items.some((item) => isItemActive(item))) {
        return grpName;
      }
    }
    return 'Main';
  }, [groupedNav, currentPath]);

  const WEB_GROUP_KEY_MAP: Record<string, string> = {
    'Main': 'dashboard',
    'Organisation Management': 'nav.admin_organisation_landing',
    'Curriculum & Teaching': 'nav.admin_curriculum_landing',
    'Teaching & Curriculum': 'nav.trainer_teaching_landing',
    'Academics & Learning': 'nav.student_academics_landing',
    'Schedule & Attendance': 'nav.admin_schedule_landing',
    'Assessments & Evaluation': 'nav.admin_assessments_landing',
    'Assessments & Grading': 'nav.trainer_assessments_landing',
    'Evaluations & Grading': 'nav.admin_assessments_landing',
    'Assessments & Quizzes': 'nav.student_assessments_landing',
    'Assessments & Tests': 'nav.student_assessments_landing',
    'Reports & Analytics': 'nav.reports_analytics',
    'Reports & Settings': 'nav.reports_analytics',
    'Learner Insights': 'nav.trainer_insights_landing',
    'Certificates & Credentials': 'nav.admin_certificates',
    'Certificates & Profile': 'nav.student_certificates',
    'Credentials & Profile': 'nav.student_certificates',
    'Communications': 'nav.admin_announcements',
    'Announcements & Notifications': 'nav.notifications',
    'Account': 'profile',
  };

  const WEB_ITEM_KEY_MAP: Record<string, string> = {
    'dashboard': 'nav.admin_dashboard',
    'organizations': 'nav.company_profile',
    'structure-tenants': 'nav.company_profile',
    'people': 'nav.people_directory',
    'cohorts': 'nav.admin_cohorts',
    'courses': 'nav.admin_courses',
    'my-courses': 'nav.student_courses',
    'guest-catalog': 'nav.student_catalog',
    'learning-paths': 'nav.admin_learning_paths',
    'my-learning': 'nav.student_courses',
    'my-paths': 'nav.student_learning_paths',
    'students': 'nav.trainer_student_progress',
    'proctoring-videos': 'nav.admin_proctoring_videos',
    'enrollments': 'nav.admin_enrollments',
    'leaderboard': 'nav.admin_leaderboard',
    'momentum': 'nav.momentum',
    'calendar': 'nav.admin_planner',
    'planner': 'nav.admin_planner',
    'weekly-timetable': 'nav.admin_timetable',
    'timetable': 'nav.admin_live_sessions',
    'classes-timetable': 'nav.admin_timetable',
    'live-sessions': 'nav.admin_live_sessions',
    'recorded-classes': 'nav.admin_recordings',
    'recordings': 'nav.admin_recordings',
    'attendance': 'nav.admin_attendance',
    'assessments': 'nav.admin_assessments',
    'my-assessments': 'nav.student_assessments',
    'question-banks': 'nav.admin_question_bank',
    'assignments': 'nav.student_assignments',
    'grading': 'nav.admin_grading_queue',
    'my-results': 'nav.student_grades',
    'proctoring': 'nav.admin_proctoring',
    'my-proctoring-reports': 'nav.student_proctoring',
    'certificates': 'nav.admin_certificates',
    'my-certificates': 'nav.student_certificates',
    'reports': 'nav.reports_analytics',
    'notifications': 'nav.notifications',
    'announcements': 'nav.admin_announcements',
    'profile': 'nav.profile',
    'roles': 'nav.roles_rbac',
    'settings': 'nav.platform_settings',
  };

  const translateGroup = (grp: string) => {
    const key = WEB_GROUP_KEY_MAP[grp];
    return key ? t(key, { defaultValue: grp }) : grp;
  };

  const translateItem = (item: NavItem) => {
    if (item.id === 'dashboard') {
      const dashKey =
        user?.activeRole === 'trainer' ||
        user?.activeRole === 'instructor' ||
        user?.activeRole === 'assessment_author' ||
        user?.activeRole === 'grader'
          ? 'nav.trainer_dashboard'
          : isStudentUser
            ? 'nav.student_dashboard'
            : 'nav.admin_dashboard';
      return t(dashKey, { defaultValue: item.label });
    }
    const key = WEB_ITEM_KEY_MAP[item.id];
    return key ? t(key, { defaultValue: item.label }) : item.label;
  };

  const portalBadgeLabel = !user
    ? 'GUEST PORTAL'
    : isPlatformAdmin
      ? t('portals.superAdmin', { defaultValue: 'PLATFORM PORTAL' })
      : user.activeRole === 'trainer' || user.activeRole === 'instructor' || user.activeRole === 'assessment_author' || user.activeRole === 'grader'
        ? t('portals.trainer', { defaultValue: 'TRAINER PORTAL' })
        : isStudentUser
          ? t('portals.student', { defaultValue: 'STUDENT PORTAL' })
          : t('portals.admin', { defaultValue: 'ADMIN PORTAL' });

  // Clean click-driven accordion state (avoids hover layout shift / jumping glitch)
  const [openGroups, setOpenGroups] = useState<string[]>(() =>
    activeGroupName ? [activeGroupName] : ['Main']
  );

  // Automatically reveal the active group when navigating directly to a route
  useEffect(() => {
    if (activeGroupName) {
      setOpenGroups((prev) =>
        prev.includes(activeGroupName) ? prev : [...prev, activeGroupName]
      );
    }
  }, [activeGroupName, currentPath]);

  // Toggle group accordion cleanly on click or keyboard activation
  const toggleGroup = (groupName: string) => {
    setOpenGroups((prev) =>
      prev.includes(groupName)
        ? prev.filter((g) => g !== groupName)
        : [...prev, groupName]
    );
  };

  return (
    <>
      {/* Mobile backdrop - only visible on mobile screens <= 768px */}
      {isOpen && (
        <div
          className="sidebar-backdrop"
          onClick={onClose}
          aria-label={_ts('close_navigation_sidebar_0e4c99')}
        />
      )}

      <aside className={`sidebar ${isOpen ? 'open' : ''}`}>
        {/* ======================================================== */}
        {/* FIXED BRAND HEADER                                      */}
        {/* ======================================================== */}
        <div
          style={{
            height: 'var(--navbar-height, 64px)',
            padding: '0 16px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderBottom: '1px solid var(--border-subtle)',
            background: 'var(--bg-sidebar)',
            flexShrink: 0,
            gap: '8px',
          }}
        >
          <Link
            to="/"
            onClick={onClose}
            style={{
              display: 'flex',
              alignItems: 'center',
              textDecoration: 'none',
              color: 'inherit',
              minWidth: 0,
              maxWidth: 'calc(100% - 36px)',
            }}
          >
            {isPlatformAdmin ? (
              <div className="brand-logo-card">
                <img
                  src="/logo.png"
                  alt="VeniLearn Platform"
                  className="brand-logo-img"
                  style={{
                    height: '34px',
                    width: 'auto',
                    maxWidth: '165px',
                    objectFit: 'contain',
                  }}
                />
              </div>
            ) : (
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                <div
                  style={{
                    height: '36px',
                    width: '36px',
                    minWidth: '36px',
                    borderRadius: '8px',
                    background: '#ffffff',
                    border: '1px solid var(--border-subtle)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    overflow: 'hidden',
                    padding: '2px',
                    boxShadow: '0 1px 3px rgba(0,0,0,0.06)',
                    flexShrink: 0,
                  }}
                >
                  <img
                    src={sidebarLogoSrc}
                    alt={companyName}
                    style={{
                      maxHeight: '100%',
                      maxWidth: '100%',
                      width: 'auto',
                      height: 'auto',
                      objectFit: 'contain',
                      display: 'block',
                    }}
                    onError={() => setSidebarLogoSrc('/logo.png')}
                  />
                </div>
                <div style={{ minWidth: 0, display: 'flex', flexDirection: 'column' }}>
                  <span
                    style={{
                      fontSize: '0.92rem',
                      fontWeight: 700,
                      color: '#FFFFFF',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      lineHeight: 1.25,
                    }}
                    title={companyName}
                  >
                    {companyName}
                  </span>
                  <span
                    style={{
                      fontSize: '0.64rem',
                      fontWeight: 700,
                      color: '#818CF8',
                      letterSpacing: '0.08em',
                      textTransform: 'uppercase',
                      lineHeight: 1.2,
                      marginTop: '2px',
                    }}
                  >
                    {portalBadgeLabel}
                  </span>
                </div>
              </div>
            )}
          </Link>

          {/* Close button for mobile drawer */}
          <button
            onClick={onClose}
            className="mobile-sidebar-close-btn"
            style={{
              display: 'none',
              alignItems: 'center',
              justifyContent: 'center',
              width: '32px',
              height: '32px',
              borderRadius: 'var(--radius-sm)',
              color: 'var(--text-muted)',
              background: 'var(--bg-surface)',
              border: '1px solid var(--border-subtle)',
              cursor: 'pointer'
            }}
            title={_ts('close_menu_68f18f')}
            aria-label={_ts('close_navigation_2ce4d9')}
          >
            <X size={16} />
          </button>
        </div>

        {/* ======================================================== */}
        {/* INDEPENDENTLY SCROLLABLE NAVIGATION AREA                 */}
        {/* ======================================================== */}
        <div
          style={{
            flex: 1,
            overflowY: 'auto',
            overflowX: 'hidden',
            padding: '16px 10px',
            display: 'flex',
            flexDirection: 'column',
            gap: '8px',
          }}
        >
          {Object.entries(groupedNav).map(([groupName, items]) => {
            const isMainGroup = groupName === 'Main' || groupName === 'Platform Ops';
            const GroupIcon = groupIconMap[groupName] || LayoutDashboard;
            const hasActiveChild = items.some((item) => isItemActive(item));
            const groupSlug = groupName.toLowerCase().replace(/[^a-z0-9]+/g, '-');

            // Determine if this group is expanded
            const isExpanded = openGroups.includes(groupName) || (isMainGroup && hasActiveChild);

            // Compute total badge count for this group if items have badges
            const groupBadgeCount = items.reduce((acc, curr) => acc + (curr.badge || 0), 0);

            // Case A: Single item group or Main/Dashboard:
            // Display directly as a normal navigation item without unnecessary expand/collapse arrows or redundant nesting
            if (items.length === 1) {
              const mainItem = items[0];
              const Icon = iconMap[mainItem.icon] || GroupIcon;
              const active = isItemActive(mainItem);

              return (
                <div key={groupName} style={{ marginBottom: '4px' }}>
                  <NavLink
                    to={mainItem.path}
                    onClick={onClose}
                    className={() => `sidebar-nav-link ${active ? 'active' : ''}`}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <Icon
                        size={18}
                        style={{
                          color: active ? '#ffffff' : '#818CF8',
                          flexShrink: 0,
                        }}
                      />
                      <span>{translateItem(mainItem)}</span>
                    </div>

                    {mainItem.badge !== undefined && mainItem.badge > 0 && (
                      <span
                        style={{
                          background: 'var(--primary)',
                          color: '#fff',
                          fontSize: '0.65rem',
                          fontWeight: 700,
                          padding: '1px 6px',
                          borderRadius: '10px',
                        }}
                      >
                        {mainItem.badge}
                      </span>
                    )}
                  </NavLink>
                </div>
              );
            }

            // Case B: Collapsible Parent Menu with Child Links (Stable Accordion)
            return (
              <div
                key={groupName}
                className={`nav-group-container ${isExpanded ? 'expanded' : ''}`}
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  borderRadius: 'var(--radius-md)',
                  background: isExpanded ? 'rgba(255, 255, 255, 0.02)' : 'transparent',
                  transition: 'background 0.2s ease',
                }}
              >
                {/* Collapsible Parent Header Button */}
                <button
                  type="button"
                  id={`nav-group-${groupSlug}`}
                  aria-expanded={isExpanded}
                  aria-controls={`nav-submenu-${groupSlug}`}
                  className={`sidebar-group-btn ${hasActiveChild ? 'has-active' : isExpanded ? 'expanded' : ''}`}
                  onClick={() => toggleGroup(groupName)}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', overflow: 'hidden' }}>
                    <GroupIcon
                      size={18}
                      style={{
                        flexShrink: 0,
                        color: hasActiveChild
                          ? '#EC4899'
                          : isExpanded
                            ? '#FFFFFF'
                            : '#818CF8',
                        transition: 'color 0.18s ease',
                      }}
                    />
                    <span
                      style={{
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      {translateGroup(groupName)}
                    </span>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                    {/* Badge Indicator when parent is collapsed */}
                    {!isExpanded && groupBadgeCount > 0 && (
                      <span
                        style={{
                          background: 'var(--primary)',
                          color: '#fff',
                          fontSize: '0.65rem',
                          fontWeight: 700,
                          padding: '1px 6px',
                          borderRadius: '10px',
                        }}
                      >
                        {groupBadgeCount}
                      </span>
                    )}

                    {/* Smooth Rotating Chevron */}
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        transform: isExpanded ? 'rotate(90deg)' : 'rotate(0deg)',
                        transition: 'transform 0.22s cubic-bezier(0.16, 1, 0.3, 1)',
                        color: hasActiveChild ? '#EC4899' : '#818CF8',
                      }}
                    >
                      <ChevronRight size={15} />
                    </div>
                  </div>
                </button>

                {/* Collapsible Submenu Child Links Container with smooth CSS grid transition */}
                <div
                  id={`nav-submenu-${groupSlug}`}
                  role="region"
                  aria-label={`${groupName} sub-navigation`}
                  aria-labelledby={`nav-group-${groupSlug}`}
                  className={`sidebar-submenu-wrapper ${isExpanded ? 'expanded' : ''}`}
                >
                  <div
                    className="sidebar-submenu-inner"
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '2px',
                      paddingLeft: '14px',
                      marginTop: isExpanded ? '3px' : '0px',
                      marginBottom: isExpanded ? '6px' : '0px',
                      marginLeft: '12px',
                      borderLeft: '1px dashed var(--border-subtle)',
                      transition: 'margin 0.22s ease',
                    }}
                  >
                    {items.map((sub) => {
                      const SubIcon = iconMap[sub.icon] || BookOpen;
                      const isSubActive = isItemActive(sub);

                      return (
                        <NavLink
                          key={sub.id}
                          id={`subnav-${sub.id}`}
                          to={sub.path}
                          onClick={onClose}
                          className={() => `sidebar-sublink ${isSubActive ? 'active' : ''}`}
                        >
                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: '8px',
                              overflow: 'hidden',
                            }}
                          >
                            <SubIcon
                              size={15}
                              style={{
                                flexShrink: 0,
                                color: isSubActive ? '#ffffff' : '#818CF8',
                              }}
                            />
                            <span
                              style={{
                                whiteSpace: 'nowrap',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                              }}
                            >
                              {translateItem(sub)}
                            </span>
                          </div>

                          {sub.badge !== undefined && sub.badge > 0 && (
                            <span
                              style={{
                                background: 'var(--primary)',
                                color: '#fff',
                                fontSize: '0.65rem',
                                fontWeight: 700,
                                padding: '1px 5px',
                                borderRadius: '8px',
                                flexShrink: 0,
                              }}
                            >
                              {sub.badge}
                            </span>
                          )}
                        </NavLink>
                      );
                    })}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* ======================================================== */}
        {/* FIXED LOGGED-IN USER FOOTER PROFILE                      */}
        {/* ======================================================== */}
        <div
          style={{
            padding: '14px 16px',
            borderTop: '1px solid rgba(129, 140, 248, 0.15)',
            background: '#07071F',
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            flexShrink: 0,
          }}
        >
          {!user ? (
            <Link
              to={`/login?redirect=${encodeURIComponent(location.pathname)}`}
              className="btn btn-primary btn-sm"
              style={{ width: '100%', justifyContent: 'center' }}
            >
              {_ts('sign_in_to_lms_40c9c9')}
            </Link>
          ) : (
            <>
              <AnimatedAvatar
                size={34}
                isCurrentUser={true}
                name={user?.displayName}
                interactive={true}
              />
              <div style={{ overflow: 'hidden', flex: 1 }}>
                <div
                  style={{
                    fontWeight: 600,
                    fontSize: '0.8rem',
                    whiteSpace: 'nowrap',
                    textOverflow: 'ellipsis',
                    overflow: 'hidden',
                    color: '#FFFFFF',
                  }}
                >
                  {user?.displayName || 'User'}
                </div>
                <div
                  style={{
                    fontSize: '0.72rem',
                    color: '#818CF8',
                    textTransform: 'capitalize',
                    fontWeight: 500,
                  }}
                >
                  {!user
                    ? _ts('guest_adb831')
                    : user.activeRole === 'trainer' || user.activeRole === 'instructor' || user.activeRole === 'assessment_author' || user.activeRole === 'grader'
                      ? 'Faculty / Trainer'
                      : user.activeRole === 'student' || user.activeRole === 'learner'
                        ? 'Enrolled Student'
                        : user.activeRole === 'org_admin' || user.activeRole === 'lms_admin'
                          ? 'Institution Admin'
                          : user.activeRole === 'platform_admin'
                            ? 'Platform Admin'
                            : 'Authorized User'}
                </div>
              </div>
              <span
                style={{
                  width: '8px',
                  height: '8px',
                  borderRadius: '50%',
                  background: 'var(--success)',
                  flexShrink: 0,
                }}
                title={_ts('status_online_74f931')}
              />
            </>
          )}
        </div>
      </aside>
    </>
  );
};
