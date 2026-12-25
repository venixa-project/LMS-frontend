import React from 'react';
import { useLocation, Link } from 'react-router-dom';
import { ChevronRight, Home } from 'lucide-react';
import { useTranslation } from 'react-i18next';

const routeNames: Record<string, string> = {
  dashboard: 'Dashboard',
  organizations: 'Organizations & Tenants',
  organisation: 'Organisation Management',
  'company-profile': 'Organization Profile',
  'branches-locations': 'Branches & Locations',
  'departments-designations': 'Departments & Designations',
  departments: 'Departments & Designations',
  people: 'People & Faculty',
  students: 'Students',
  faculty: 'Faculty & Trainers',
  cohorts: 'Classes, Sections & Cohort Batches',
  roles: 'Roles & Permissions',
  courses: 'Course Catalogue',
  'course-builder': 'Course Builder',
  'learning-paths': 'Learning Paths',
  'my-paths': 'Learning Paths',
  'my-learning': 'My Courses',
  enrollments: 'Enrollments Roster',
  leaderboard: 'Academic Leaderboard',
  momentum: 'Learning Momentum',
  calendar: 'Activity & Planner',
  timetable: 'Classes & Timetable',
  'weekly-timetable': 'My Timetable',
  'classes-timetable': 'Classes & Timetable',
  'live-sessions': 'Live Sessions',
  'my-sessions': 'Live Sessions',
  'recorded-classes': 'Recorded Classes',
  recordings: 'Recorded Classes',
  attendance: 'Live Session Attendance',
  'attendance-ledger': 'Live Session Attendance',
  'question-banks': 'Question Banks',
  assignments: 'Student Assignments',
  assessments: 'Assessments & Quizzes',
  'my-assessments': 'My Assessments & Quizzes',
  'my-results': 'Assessment Results',
  grading: 'AI Evaluation Queue',
  proctoring: 'Proctoring Incident Center',
  'my-proctoring-reports': 'My Proctoring Reports',
  certificates: 'Certificate Management',
  'my-certificates': 'My Certificates',
  reports: 'Reports & Analytics',
  notifications: 'Announcements & Alerts',
  integrations: 'Integrations & APIs',
  settings: 'Platform Settings',
  profile: 'Profile',
};

export const Breadcrumbs: React.FC = () => {
  const { t: _ts } = useTranslation('screens');
  const location = useLocation();
  const pathnames = location.pathname.split('/').filter((x) => x);

  if (
    pathnames.length === 0 ||
    pathnames[0] === 'dashboard' ||
    pathnames[0] === 'momentum' ||
    pathnames[0] === 'course-player'
  ) {
    return null;
  }

  return (
    <nav style={{
      display: 'flex',
      alignItems: 'center',
      gap: '6px',
      fontSize: '0.8rem',
      color: 'var(--text-muted)',
      marginBottom: '16px'
    }}>
      <Link to="/dashboard" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', color: 'var(--text-muted)' }}>
        <Home size={14} style={{ flexShrink: 0 }} />
        <span>{_ts('home_8cf04a')}</span>
      </Link>

      {pathnames.map((segment, index) => {
        const routeTo = `/${pathnames.slice(0, index + 1).join('/')}`;
        const isLast = index === pathnames.length - 1;
        const parentSegment = index > 0 ? pathnames[index - 1] : '';

        let displayName = routeNames[segment] || segment.replace(/-/g, ' ');
        if (segment === 'new') {
          if (parentSegment === 'cohorts') displayName = 'Create New Cohort';
          else if (parentSegment === 'people' || parentSegment === 'students' || parentSegment === 'faculty') displayName = 'Add Person';
          else displayName = 'Create';
        } else if (segment === 'edit') {
          displayName = 'Edit Profile';
        } else if (segment.startsWith('u-')) {
          displayName = 'Member Details';
        } else if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(segment)) {
          displayName = parentSegment === 'course' || parentSegment === 'courses' ? 'Course Details' : 'Details';
        }

        return (
          <React.Fragment key={routeTo}>
            <ChevronRight size={14} />
            {isLast ? (
              <span style={{ color: 'var(--text-main)', fontWeight: 600, textTransform: 'capitalize' }}>
                {displayName}
              </span>
            ) : (
              <Link to={routeTo} style={{ color: 'var(--text-muted)', textTransform: 'capitalize' }}>
                {displayName}
              </Link>
            )}
          </React.Fragment>
        );
      })}
    </nav>
  );
};
