import React, { useCallback, useEffect, useState, useMemo, useRef } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity, Award, BookOpen, Calendar, Clock, Flame, RefreshCw, Trophy, Video,
  UsersRound, UserCheck, Play, ArrowRight, ShieldCheck, Sparkles, Star, ChevronLeft,
  ChevronRight, CheckCircle2, Check, Zap, Layers, HelpCircle
} from 'lucide-react';
import { GoogleMeetJoinButton, MeetingProviderBadge } from '../../components/GoogleMeet';
import { AnimatedCounter } from '../../components/AnimatedCounter';
import { apiClient, ApiError, hasBackendAccessToken } from '../../lib/apiClient';
import { useAuthStore } from '../../lib/store';
import { useCourseStore, getDefaultCourseCover, resolveCourseCoverUrl } from '../../lib/courseStore';
import { useCohortStore } from '../../lib/cohortStore';
import { usePeopleStore } from '../../lib/peopleStore';
// Authenticated database-driven student dashboard
import type { Course, Enrollment, Cohort } from '../../types';
import { useTranslation } from 'react-i18next';

interface StudentDashboardData {
  stats: {
    enrolledCourses: number;
    inProgressCourses: number;
    completedCourses: number;
    completedCertificates: number;
    totalLessons: number;
    completedLessons: number;
    curriculumProgressPercentage: number;
    unreadNotifications: number;
  };
  courses: Array<{
    id: string;
    title: string;
    description: string | null;
    status: string;
    progressPercentage: number;
    completedLessons: number;
    totalLessons: number;
    thumbnail?: string | null;
    thumbnailUrl?: string | null;
    category?: string;
    nextLesson: { id: string; title: string; type?: string; durationMinutes?: number } | null;
  }>;
  cohorts?: Array<{
    id: string;
    name: string;
    code: string;
    department?: string;
    startDate?: string;
    endDate?: string;
    capacity?: number;
    learnerCount?: number;
    status?: string;
    role?: string;
    courseId?: string | null;
    courseTitle?: string | null;
    trainers?: string[];
    leadTrainer?: string;
  }>;
  academicClass?: {
    id: string;
    name: string;
    code: string;
    academicYear?: string;
    department?: string;
    status?: string;
  } | null;
  section?: {
    id: string;
    name: string;
    code: string;
    roomNumber?: string | null;
    facultyName: string;
    facultyEmail?: string | null;
  } | null;
  upcomingActivities?: Array<{
    id: string;
    title: string;
    type: 'live_session' | 'quiz' | 'exam' | 'assignment' | 'deadline';
    courseName: string;
    courseId?: string | null;
    date: string;
    startTime?: string | null;
    endTime?: string | null;
    durationMinutes?: number;
    totalMarks?: number;
    passingPercentage?: number;
    attemptsRemaining?: number;
    status: string;
    actionLabel: string;
    actionUrl: string;
  }>;
  continueLearning?: {
    courseId: string;
    courseTitle: string;
    courseThumbnail?: string | null;
    category?: string;
    progressPercentage: number;
    completedLessons: number;
    totalLessons: number;
    nextLesson: { id: string; title: string; type?: string; durationMinutes?: number } | null;
    actionUrl: string;
  } | null;
  assessments: Array<{
    id: string;
    title: string;
    course: { id: string; title: string } | null;
    durationMinutes: number;
    totalMarks: number;
    passingPercentage: number;
    attemptsRemaining: number;
  }>;
  sessions: Array<{
    id: string;
    title: string;
    course: { id: string; title: string } | null;
    date: string;
    startTime: string;
    endTime: string | null;
    provider: string;
    meetingUrl: string | null;
    status: string;
  }>;
  notifications: Array<{
    id: string;
    title: string;
    message: string;
    category: string;
    linkUrl: string | null;
    isRead: boolean;
    createdAt: string;
  }>;
  gamification: {
    totalPoints: number;
    rank: string;
    streakDays: number;
    badges: unknown[];
    leaderboardRank: number | null;
  };
}

const RECOMMENDED_COURSES = [
  {
    id: 'rec-001',
    title: 'Full-Stack Web Development Bootcamp',
    category: 'web',
    categoryName: 'Web Development',
    badge: '🔥 #1 Most Popular',
    badgeColor: 'var(--danger)',
    rating: '4.9',
    ratingCount: 512,
    learnersCount: 412,
    duration: '48 Hours',
    modulesCount: 14,
    level: 'Intermediate',
    instructor: 'Dr. James Wilson',
    description: 'Master modern full-stack JavaScript, React 19, Node.js microservices, and PostgreSQL with capstone projects.',
    accentColor: 'linear-gradient(135deg, #2563EB 0%, #EC4899 100%)',
    courseId: 'crs-004',
    thumbnail: 'https://images.unsplash.com/photo-1581291518857-4e27b48ff24e?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 'rec-002',
    title: 'Python for Data Science & Machine Learning',
    category: 'data',
    categoryName: 'Data Science',
    badge: '⭐ Top Rated',
    badgeColor: 'var(--warning)',
    rating: '4.8',
    ratingCount: 384,
    learnersCount: 328,
    duration: '36 Hours',
    modulesCount: 10,
    level: 'Beginner to Intermediate',
    instructor: 'Dr. Marcus Bell',
    description: 'Practical data science with Pandas, NumPy, statistical modeling, and machine learning algorithms on real-world datasets.',
    accentColor: 'linear-gradient(135deg, #5447FF 0%, #F232A9 100%)',
    courseId: 'crs-003',
    thumbnail: 'https://images.unsplash.com/photo-1551288049-bebda4e38f71?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 'rec-003',
    title: 'Docker, Kubernetes & Cloud Architecture',
    category: 'cloud',
    categoryName: 'Cloud & DevOps',
    badge: '🚀 Trending Track',
    badgeColor: 'var(--accent-purple)',
    rating: '4.9',
    ratingCount: 295,
    learnersCount: 295,
    duration: '28 Hours',
    modulesCount: 8,
    level: 'Advanced',
    instructor: 'Prof. Elena Rostova',
    description: 'Container orchestration, production Kubernetes clusters, Helm charts, and CI/CD automated deployment pipelines.',
    accentColor: 'linear-gradient(135deg, #2563EB 0%, #F472B6 100%)',
    courseId: 'crs-001',
    thumbnail: 'https://images.unsplash.com/photo-1451187580459-43490279c0fa?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 'rec-004',
    title: 'TypeScript Mastery & Enterprise Design Patterns',
    category: 'web',
    categoryName: 'Web Development',
    badge: '⚡ High Demand',
    badgeColor: 'var(--accent-cyan)',
    rating: '4.8',
    ratingCount: 220,
    learnersCount: 240,
    duration: '20 Hours',
    modulesCount: 6,
    level: 'Intermediate',
    instructor: 'Dr. James Wilson',
    description: 'Advanced generics, mapped types, conditional typing, decorator patterns, and building bulletproof scalable APIs.',
    accentColor: 'linear-gradient(135deg, #2563EB 0%, #818CF8 50%, #F472B6 100%)',
    courseId: 'crs-004',
    thumbnail: 'https://images.unsplash.com/photo-1517694712202-14dd9538aa97?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 'rec-005',
    title: 'Generative AI & LLM Application Engineering',
    category: 'ai',
    categoryName: 'AI & Machine Learning',
    badge: '🤖 New Release',
    badgeColor: 'var(--brand-indigo)',
    rating: '5.0',
    ratingCount: 618,
    learnersCount: 520,
    duration: '32 Hours',
    modulesCount: 9,
    level: 'Intermediate',
    instructor: 'Dr. Sarah Lin',
    description: 'Build enterprise LLM agents, RAG architectures, prompt pipelines, and embeddings with LangChain and vector databases.',
    accentColor: 'linear-gradient(135deg, #5447FF 0%, #3B82F6 100%)',
    courseId: 'crs-003',
    thumbnail: 'https://images.unsplash.com/photo-1677442136019-21780ecad995?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 'rec-006',
    title: 'Next.js 15 & Fullstack React Architecture',
    category: 'web',
    categoryName: 'Web Development',
    badge: '⚡ Fast Track',
    badgeColor: 'var(--primary)',
    rating: '4.9',
    ratingCount: 340,
    learnersCount: 310,
    duration: '24 Hours',
    modulesCount: 8,
    level: 'Intermediate to Advanced',
    instructor: 'Dr. James Wilson',
    description: 'Server Components, App Router, Server Actions, streaming SSR, and edge deployments with maximum performance.',
    accentColor: 'linear-gradient(135deg, #2563EB 0%, #3B82F6 100%)',
    courseId: 'crs-002',
    thumbnail: 'https://images.unsplash.com/photo-1498050108023-c5249f4df085?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 'rec-007',
    title: 'AWS Cloud Solutions & Serverless Architecture',
    category: 'cloud',
    categoryName: 'Cloud & DevOps',
    badge: '⭐ Enterprise Choice',
    badgeColor: 'var(--warning)',
    rating: '4.8',
    ratingCount: 280,
    learnersCount: 290,
    duration: '34 Hours',
    modulesCount: 11,
    level: 'Intermediate',
    instructor: 'Prof. Elena Rostova',
    description: 'Design resilient distributed systems on AWS utilizing Lambda, DynamoDB, API Gateway, and CloudFront CDN caching.',
    accentColor: 'linear-gradient(135deg, #f59e0b 0%, #EC4899 100%)',
    courseId: 'crs-001',
    thumbnail: 'https://images.unsplash.com/photo-1451187580459-43490279c0fa?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 'rec-008',
    title: 'Deep Learning with PyTorch & Computer Vision',
    category: 'data',
    categoryName: 'Data Science',
    badge: '🚀 Advanced Track',
    badgeColor: 'var(--accent-purple)',
    rating: '4.9',
    ratingCount: 195,
    learnersCount: 215,
    duration: '42 Hours',
    modulesCount: 12,
    level: 'Advanced',
    instructor: 'Dr. Marcus Bell',
    description: 'Convolutional neural networks, vision transformers, transfer learning, and deploying computer vision models with TorchScript.',
    accentColor: 'linear-gradient(135deg, #5447FF 0%, #2563EB 100%)',
    courseId: 'crs-003',
    thumbnail: 'https://images.unsplash.com/photo-1526374965328-7f61d4dc18c5?auto=format&fit=crop&w=600&q=80',
  }
];

function formatSessionDate(value: string, startTime: string) {
  const date = new Date(`${value.slice(0, 10)}T${startTime}:00`);
  if (Number.isNaN(date.getTime())) return `${value} ${startTime}`;
  return date.toLocaleString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function getEmptyDashboardData(): StudentDashboardData {
  return {
    stats: {
      enrolledCourses: 0,
      inProgressCourses: 0,
      completedCourses: 0,
      completedCertificates: 0,
      totalLessons: 0,
      completedLessons: 0,
      curriculumProgressPercentage: 0,
      unreadNotifications: 0,
    },
    courses: [],
    assessments: [],
    sessions: [],
    notifications: [],
    gamification: {
      totalPoints: 0,
      rank: 'Novice',
      streakDays: 0,
      badges: [],
      leaderboardRank: null,
    },
  };
}

export const StudentDashboard: React.FC = () => {
  const { t: _ts } = useTranslation('screens');
  const user = useAuthStore((state) => state.user);
  const fetchNotifications = useAuthStore((state) => state.fetchNotifications);
  const courses = useCourseStore((state) => state.courses);
  const enrollments = useCourseStore((state) => state.enrollments);
  const { enrollCourse, fetchCourses } = useCourseStore();
  const { cohorts, fetchCohorts } = useCohortStore();
  const { users: peopleUsers, fetchPeople } = usePeopleStore();

  const [isDemoPreview, setIsDemoPreview] = useState(false);
  const [data, setData] = useState<StudentDashboardData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [defaultMandatoryCourse, setDefaultMandatoryCourse] = useState<{
    id: string;
    slug?: string;
    title: string;
    category?: string;
    progressPercentage: number;
    completionPercentageRequired: number;
  } | null>(null);

  useEffect(() => {
    if (!hasBackendAccessToken()) return;
    apiClient
      .get<{ requiredCourse?: any }>('/courses/default-mandatory')
      .then((res) => {
        const rc = (res?.data as any)?.requiredCourse;
        if (rc && rc.id && !rc.completed) {
          setDefaultMandatoryCourse(rc);
        } else {
          setDefaultMandatoryCourse(null);
        }
      })
      .catch(() => {});
  }, []);

  // Recommended courses horizontal slider state
  const [recommendedCategory, setRecommendedCategory] = useState<'all' | 'web' | 'data' | 'cloud' | 'ai'>('all');
  const [enrolledNotice, setEnrolledNotice] = useState<string | null>(null);
  const sliderRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(true);

  const checkScrollState = () => {
    if (!sliderRef.current) return;
    const { scrollLeft, scrollWidth, clientWidth } = sliderRef.current;
    setCanScrollLeft(scrollLeft > 10);
    setCanScrollRight(scrollLeft < scrollWidth - clientWidth - 10);
  };

  const handleSliderScroll = (direction: 'left' | 'right') => {
    if (!sliderRef.current) return;
    const scrollAmount = 338;
    sliderRef.current.scrollBy({
      left: direction === 'left' ? -scrollAmount : scrollAmount,
      behavior: 'smooth'
    });
  };

  useEffect(() => {
    const el = sliderRef.current;
    if (!el) return;
    checkScrollState();
    el.addEventListener('scroll', checkScrollState, { passive: true });
    window.addEventListener('resize', checkScrollState);
    return () => {
      el.removeEventListener('scroll', checkScrollState);
      window.removeEventListener('resize', checkScrollState);
    };
  }, [recommendedCategory, data]);

  const filteredRecommendedCourses = useMemo(() => {
    const realPublished = courses.filter((c) => !c.id.startsWith('crs-00') && c.status === 'published');
    if (realPublished.length > 0) {
      const mapped = realPublished.map((c, idx) => ({
        id: c.id,
        courseId: c.id,
        title: c.title,
        thumbnail:
          resolveCourseCoverUrl(c.thumbnail || (c as any).thumbnailUrl) ||
          getDefaultCourseCover(c.category, c.title),
        category: (c.category || 'general').toLowerCase(),
        categoryName: c.category || 'General',
        badge: idx === 0 ? '🔥 #1 Popular' : '⭐ Recommended',
        badgeColor: idx === 0 ? 'var(--danger)' : 'var(--primary)',
        rating: '4.9',
        ratingCount: c.enrolledLearners || 12,
        learnersCount: c.enrolledLearners || 12,
        duration: `${c.durationHours || 10} Hours`,
        modulesCount: c.modules?.length || 3,
        level: c.level || 'Intermediate',
        instructor: 'Faculty Trainer',
        description: c.shortDescription || c.description?.slice(0, 120) || 'Comprehensive course curriculum.',
        accentColor: 'linear-gradient(135deg, #2563EB 0%, #EC4899 100%)',
      }));
      if (recommendedCategory === 'all') return mapped;
      return mapped.filter((course) => course.category.includes(recommendedCategory));
    }
    const recs = RECOMMENDED_COURSES.map((r) => ({
      ...r,
      thumbnail: (r as any).thumbnail || getDefaultCourseCover(r.category, r.title),
    }));
    if (recommendedCategory === 'all') return recs;
    return recs.filter((course) => course.category === recommendedCategory);
  }, [courses, recommendedCategory]);

  useEffect(() => {
    fetchCohorts();
    fetchCourses();
  }, [fetchCohorts, fetchCourses]);

  // Derive cohorts this student is enrolled in
  const studentCohorts = useMemo(() => {
    if (!user) return [];
    const uid = user.id;
    const uemail = user.email?.toLowerCase();
    const uroll = user.rollNo?.toLowerCase();
    const uname = user.displayName?.toLowerCase();

    return cohorts.filter((c) => {
      const studentList = c.studentIds || [];
      const inStudentList = studentList.some((sid) => {
        const sLower = sid.toLowerCase();
        return (
          sid === uid ||
          (uemail && sLower === uemail) ||
          (uroll && sLower === uroll) ||
          (uname && sLower === uname)
        );
      });
      const isDemoMatch = (uid === 'u-001' || uemail === 'student@lms.demo') && (c.id === 'coh-001' || studentList.includes('u-001'));
      return inStudentList || isDemoMatch;
    });
  }, [cohorts, user]);

  const loadDashboard = useCallback(async (showLoading = true) => {
    if (showLoading) setIsLoading(true);
    setError(null);
    if (!hasBackendAccessToken()) {
      if (!user) {
        setData(null);
        setError('Sign in to view your student dashboard.');
        if (showLoading) setIsLoading(false);
        return;
      }
      setData(getEmptyDashboardData());
      setIsDemoPreview(false);
      if (showLoading) setIsLoading(false);
      return;
    }

    setIsDemoPreview(false);
    try {
      const response = await apiClient.get<StudentDashboardData>('/student/dashboard');
      if (response && response.data) {
        setData(response.data);
      } else {
        setData(getEmptyDashboardData());
      }
    } catch (loadError) {
      if (user) {
        if (showLoading) setData(getEmptyDashboardData());
      } else {
        setError(loadError instanceof ApiError && loadError.statusCode < 500
          ? loadError.message
          : 'Unable to load your dashboard. Please try again.');
      }
    } finally {
      if (showLoading) setIsLoading(false);
    }
  }, [user]);

  useEffect(() => {
    const refreshAll = () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      void loadDashboard(false);
      fetchCohorts();
      fetchPeople();
      fetchCourses(true);
      if (fetchNotifications) {
        fetchNotifications();
      }
    };

    void loadDashboard();
    window.addEventListener('focus', refreshAll);
    document.addEventListener('visibilitychange', refreshAll);
    const intervalId = window.setInterval(refreshAll, 30000);
    return () => {
      window.removeEventListener('focus', refreshAll);
      document.removeEventListener('visibilitychange', refreshAll);
      window.clearInterval(intervalId);
    };
  }, [loadDashboard, fetchCohorts, fetchPeople, fetchCourses, fetchNotifications]);

  const displayCohorts = useMemo(() => {
    if (data?.cohorts && data.cohorts.length > 0) {
      return data.cohorts;
    }
    return studentCohorts;
  }, [data?.cohorts, studentCohorts]);

  if (isLoading) {
    return (
      <div role="status" aria-live="polite" style={{ display: 'grid', placeItems: 'center', minHeight: '50vh' }}>
        <div style={{ textAlign: 'center', color: 'var(--text-muted)' }}>
          <div className="pulse-indicator" style={{ width: 14, height: 14, margin: '0 auto 12px' }} />
          {_ts('loading_your_learning_dashboard_e0c131')}
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="card" role="alert" style={{ maxWidth: 680, margin: '48px auto', textAlign: 'center' }}>
        <h2>{_ts('dashboard_unavailable_40777e')}</h2>
        <p className="text-secondary">{error || 'Your dashboard data could not be loaded.'}</p>
        <button type="button" className="btn btn-primary" onClick={() => void loadDashboard()}>
          <RefreshCw size={15} /> {_ts('try_again_f915a9')}
        </button>
      </div>
    );
  }

  const firstName = user?.firstName || user?.displayName?.split(' ')[0] || 'Student';

  const displayContinueLearning = data?.continueLearning || null;
  const activeCourseRaw = displayContinueLearning
    ? null
    : (data.courses.find((course) => course.status !== 'completed') || data.courses[0] || null);

  const activeCourse = displayContinueLearning
    ? {
      id: displayContinueLearning.courseId,
      title: displayContinueLearning.courseTitle,
      category: displayContinueLearning.category,
      thumbnail: resolveCourseCoverUrl(displayContinueLearning.courseThumbnail) ||
        resolveCourseCoverUrl(courses.find((c) => c.id === displayContinueLearning.courseId)?.thumbnail) ||
        getDefaultCourseCover(displayContinueLearning.category, displayContinueLearning.courseTitle),
      description: null,
      status: 'in_progress',
      progressPercentage: displayContinueLearning.progressPercentage,
      completedLessons: displayContinueLearning.completedLessons,
      totalLessons: displayContinueLearning.totalLessons,
      nextLesson: displayContinueLearning.nextLesson,
      actionUrl: displayContinueLearning.actionUrl,
    }
    : (activeCourseRaw ? {
      ...activeCourseRaw,
      thumbnail: resolveCourseCoverUrl(activeCourseRaw.thumbnail) ||
        resolveCourseCoverUrl(activeCourseRaw.thumbnailUrl) ||
        resolveCourseCoverUrl(courses.find((c) => c.id === activeCourseRaw.id)?.thumbnail) ||
        getDefaultCourseCover(activeCourseRaw.category, activeCourseRaw.title),
    } : null);

  const nextSession = data.sessions[0];
  const nextAssessment = data.assessments.find((assessment) => assessment.attemptsRemaining > 0);
  const upcomingActivities = data.upcomingActivities || [];

  const metricCards = [
    { label: _ts('enrolled_courses_f1f0a2'), value: data.stats.enrolledCourses, suffix: '', detail: `${data.stats.inProgressCourses} in progress`, icon: BookOpen, color: '#2563EB', bgTint: 'linear-gradient(145deg, rgba(37, 99, 235, 0.08) 0%, var(--bg-card) 65%)', iconBg: 'rgba(37, 99, 235, 0.14)', borderColor: 'rgba(37, 99, 235, 0.28)' },
    { label: _ts('in_progress_courses_35da25'), value: data.stats.inProgressCourses, suffix: '', detail: 'Active curriculum tracks', icon: Clock, color: '#06B6D4', bgTint: 'linear-gradient(145deg, rgba(6, 182, 212, 0.08) 0%, var(--bg-card) 65%)', iconBg: 'rgba(6, 182, 212, 0.14)', borderColor: 'rgba(6, 182, 212, 0.28)' },
    { label: _ts('completed_courses_96dc7b'), value: data.stats.completedCourses, suffix: '', detail: `${data.stats.completedCertificates} ${data.stats.completedCertificates === 1 ? 'certificate' : 'certificates'} earned`, icon: Award, color: '#10B981', bgTint: 'linear-gradient(145deg, rgba(16, 185, 129, 0.08) 0%, var(--bg-card) 65%)', iconBg: 'rgba(16, 185, 129, 0.14)', borderColor: 'rgba(16, 185, 129, 0.28)' },
    { label: _ts('curriculum_progress_a768f1'), value: data.stats.curriculumProgressPercentage, suffix: '%', detail: `${data.stats.completedLessons} of ${data.stats.totalLessons} lessons completed`, icon: Activity, color: '#8B5CF6', bgTint: 'linear-gradient(145deg, rgba(139, 92, 246, 0.09) 0%, var(--bg-card) 65%)', iconBg: 'rgba(139, 92, 246, 0.14)', borderColor: 'rgba(139, 92, 246, 0.28)' },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      {/* 1. Header Welcome Banner */}
      <section
        className="card"
        aria-labelledby="student-dashboard-title"
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 20,
          background: 'linear-gradient(90deg, #F232A9 0%, #EC4899 22%, #818CF8 65%, #2563EB 100%)',
          borderRadius: '16px',
          boxShadow: '0 10px 30px -5px rgba(236, 72, 153, 0.32), 0 6px 16px -4px rgba(37, 99, 235, 0.28)',
          border: 'none',
          padding: '24px 28px',
          color: '#FFFFFF'
        }}
      >
        <div>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginBottom: 8, flexWrap: 'wrap' }}>
            <span style={{ background: 'rgba(255, 255, 255, 0.2)', color: '#FFFFFF', padding: '3px 10px', borderRadius: '9999px', fontSize: '0.75rem', fontWeight: 700 }}>
              {data.gamification.rank}
            </span>
            {isDemoPreview && <span className="badge badge-warning">{_ts('demo_preview_74ff8a')}</span>}
            <span style={{ display: 'inline-flex', gap: 4, alignItems: 'center', color: '#FFE066', fontWeight: 700, fontSize: '0.8rem' }}>
              <Flame size={15} /> {data.gamification.streakDays} {_ts('day_streak_1efacf')}
            </span>
          </div>
          <h1 id="student-dashboard-title" style={{ margin: '0 0 4px', fontSize: '1.9rem', fontWeight: 800, color: '#FFFFFF' }}>
            {_ts('welcome_back_a6b205')} {firstName}!
          </h1>
          <p style={{ margin: 0, fontSize: '0.88rem', color: 'rgba(255, 255, 255, 0.92)' }}>
            {_ts('overview_of_your_active_cohort_b_32c7f7')}
          </p>
        </div>

        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          <Link to="/leaderboard" className="card" style={{ minWidth: 110, padding: '10px 16px', textAlign: 'center', textDecoration: 'none' }}>
            <strong style={{ display: 'block', fontSize: '1.25rem', color: '#ffd700' }}>
              <Trophy size={15} style={{ verticalAlign: 'middle', marginRight: 4 }} />
              {data.gamification.leaderboardRank ? `#${data.gamification.leaderboardRank}` : '—'}
            </strong>
            <span className="text-muted text-xs">{_ts('leaderboard_rank_7df3d4')}</span>
          </Link>
          <div className="card" style={{ minWidth: 110, padding: '10px 16px', textAlign: 'center' }}>
            <strong style={{ display: 'block', fontSize: '1.25rem', color: 'var(--primary)' }}>
              {data.gamification.totalPoints}
            </strong>
            <span className="text-muted text-xs">{_ts('total_points_cd1288')}</span>
          </div>
          <div className="card" style={{ minWidth: 110, padding: '10px 16px', textAlign: 'center' }}>
            <strong style={{ display: 'block', fontSize: '1.25rem', color: 'var(--success)' }}>
              {data.gamification.badges.length}
            </strong>
            <span className="text-muted text-xs">{_ts('badges_earned_5fdf21')}</span>
          </div>
        </div>
      </section>

      {/* 2. Key Metrics Row */}
      <section aria-label={_ts('learning_statistics_49b55a')} className="grid-4" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 16 }}>
        {metricCards.map(({ label, value, suffix, detail, icon: Icon, color, bgTint, iconBg, borderColor }, idx) => (
          <article
            className="stat-card kpi-card-animated"
            key={label}
            style={{
              minHeight: '104px',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              gap: '8px',
              background: bgTint,
              border: `1px solid ${borderColor}`,
              borderTop: `3px solid ${color}`,
              borderRadius: '16px',
              padding: '16px 18px',
              boxShadow: `0 6px 20px -4px ${iconBg}`,
              transition: 'transform 0.2s cubic-bezier(0.16, 1, 0.3, 1), box-shadow 0.2s ease',
              animationDelay: `${idx * 65}ms`,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: '0.7rem', fontWeight: 800, letterSpacing: '0.06em', color: 'var(--text-secondary)', textTransform: 'uppercase' }}>{label}</span>
              <span style={{ width: '30px', height: '30px', borderRadius: '10px', background: iconBg, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
                <Icon size={15} color={color} />
              </span>
            </div>
            <div style={{ fontSize: '1.85rem', fontWeight: 800, color, lineHeight: 1.1, fontVariantNumeric: 'tabular-nums' }}>
              <AnimatedCounter value={value} suffix={suffix} />
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-muted)' }}>
              <span style={{ width: '7px', height: '7px', borderRadius: '50%', background: color, boxShadow: `0 0 6px ${color}`, flexShrink: 0 }} />
              <span>{detail}</span>
            </div>
          </article>
        ))}
      </section>

      {/* 3. Balanced 2x2 Main Grid (All cards identical height & symmetric) */}
      <div className="student-dashboard-grid dashboard-section-animated" style={{ animationDelay: '100ms' }}>
        {/* ROW 1 - LEFT: My Enrolled Cohorts & Classes */}
        <article className="card" style={{ borderLeft: '4px solid var(--primary)', padding: '22px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', minHeight: '340px' }}>
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginBottom: 14 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <UsersRound size={18} color="var(--primary)" />
                <h2 style={{ fontSize: '1.1rem', margin: 0, fontWeight: 700 }}>{_ts('my_enrolled_cohorts_classes_811ebd')}</h2>
              </div>
              <span className="badge badge-primary" style={{ fontSize: '0.72rem' }}>
                {displayCohorts.length} {_ts('active_4d3d76')} {displayCohorts.length === 1 ? _ts('batch_51ffe9') : _ts('batches_3c12e6')}
              </span>
            </div>

            {data?.academicClass && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10, padding: '8px 12px', background: 'var(--bg-input)', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-subtle)', fontSize: '0.78rem' }}>
                <strong style={{ color: 'var(--primary)' }}>{data.academicClass.name}</strong>
                {data.section && <span className="text-secondary">{_ts('bull_section_bdb48d')} {data.section.name}</span>}
                {data.section?.facultyName && <span className="text-muted">{_ts('bull_lead_4b261a')} {data.section.facultyName}</span>}
              </div>
            )}

            {displayCohorts.length > 0 ? (
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 10,
                  maxHeight: '340px',
                  overflowY: 'auto',
                  paddingRight: '4px',
                }}
              >
                {displayCohorts.map((co: any) => {
                  const courseTitle = co.courseTitle || co.course?.title || courses.find((c) => c.id === co.courseId)?.title || 'Integrated Curriculum Track';
                  const trainerName = co.leadTrainer || (co.trainers && co.trainers[0]) || (co.instructors?.[0] ? (peopleUsers?.find((u) => u.id === co.instructors[0])?.displayName || 'Assigned Faculty') : 'Assigned Faculty');

                  return (
                    <div
                      key={co.id}
                      style={{
                        padding: '12px 14px',
                        borderRadius: 'var(--radius-md)',
                        background: 'var(--bg-surface)',
                        border: '1px solid var(--border-subtle)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 8
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                          <span className="badge badge-primary" style={{ fontFamily: 'var(--font-mono)', fontSize: '0.72rem' }}>
                            {co.code}
                          </span>
                          <strong style={{ fontSize: '0.9rem', color: 'var(--text-main)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {co.name}
                          </strong>
                        </div>
                        <span className="badge badge-active" style={{ fontSize: '0.62rem' }}>{_ts('enrolled_a5b739')}</span>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                        {courseTitle && (
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                            <BookOpen size={12} color="var(--primary)" /> {courseTitle}
                          </span>
                        )}
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                          <UserCheck size={12} color="var(--success)" /> {_ts('faculty_4ae773')} {trainerName}
                        </span>
                        {co.startDate && (
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                            <Calendar size={12} />
                            {new Date(co.startDate).toLocaleDateString([], { month: 'short', year: 'numeric' })}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div style={{ padding: '24px 16px', background: 'var(--bg-surface)', borderRadius: 'var(--radius-md)', border: '1px dashed var(--border-subtle)', textAlign: 'center', margin: 'auto 0' }}>
                <UsersRound size={26} color="var(--text-muted)" style={{ margin: '0 auto 8px', opacity: 0.6 }} />
                <p style={{ margin: '0 0 4px', fontSize: '0.875rem', fontWeight: 600 }}>{_ts('no_active_cohort_batches_assigne_8b96ab')}</p>
                <p className="text-secondary text-xs" style={{ margin: 0 }}>
                  {_ts('once_your_institution_allocates__33d53d')}
                </p>
              </div>
            )}
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 14, paddingTop: 10, borderTop: '1px solid var(--border-subtle)' }}>
            <span className="text-muted text-xs">{_ts('assigned_cohorts_sync_automatica_961253')}</span>
            {displayCohorts.length > 0 && displayCohorts[0].courseId ? (
              <Link
                to={`/course-player/${displayCohorts[0].courseId}`}
                className="btn btn-primary btn-sm"
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.78rem' }}
              >
                <Play size={12} /> {_ts('open_batch_course_09b443')}
              </Link>
            ) : null}
          </div>
        </article>

        {/* ROW 1 - RIGHT: Upcoming Assessment & Live Schedule */}
        <article className="card" style={{ borderLeft: '4px solid var(--accent-cyan)', padding: '22px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', minHeight: '340px' }}>
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 14 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Clock size={18} color="var(--accent-cyan)" />
                <h2 style={{ fontSize: '1.1rem', margin: 0, fontWeight: 700 }}>{_ts('upcoming_schedule_tasks_d6cc6f')}</h2>
              </div>
              <span className="badge badge-secondary" style={{ fontSize: '0.72rem' }}>
                {upcomingActivities.length > 0 || nextAssessment || nextSession ? _ts('action_required_86ff42') : _ts('all_caught_up_91c59c')}
              </span>
            </div>

            {upcomingActivities.length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {upcomingActivities.slice(0, 2).map((act) => {
                  const isLive = act.type === 'live_session';
                  const isExam = act.type === 'exam';
                  const isQuiz = act.type === 'quiz';
                  const badgeColor = isLive ? 'var(--accent-cyan)' : isExam ? 'var(--warning)' : isQuiz ? 'var(--accent-purple)' : 'var(--primary)';
                  const badgeLabel = isLive ? 'Live Class' : isExam ? 'Timed Exam' : isQuiz ? 'Quiz' : 'Assignment';

                  return (
                    <div
                      key={act.id}
                      style={{
                        padding: '12px 14px',
                        borderRadius: 'var(--radius-md)',
                        background: 'var(--bg-surface)',
                        border: '1px solid var(--border-subtle)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 6
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                        <span className="badge" style={{ fontSize: '0.65rem', fontWeight: 700, color: badgeColor, border: `1px solid ${badgeColor}` }}>
                          {badgeLabel}
                        </span>
                        <span className="text-muted text-xs">
                          {act.startTime ? `${act.date} • ${act.startTime}` : act.date}
                        </span>
                      </div>
                      <h3 style={{ fontSize: '0.92rem', margin: 0, fontWeight: 700, lineHeight: 1.35 }}>
                        {act.title}
                      </h3>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                        <span>{act.courseName}</span>
                        <Link
                          to={act.actionUrl}
                          className="btn btn-primary btn-sm"
                          style={{ padding: '2px 8px', fontSize: '0.72rem' }}
                        >
                          {act.actionLabel}
                        </Link>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : nextAssessment ? (
              <div style={{ padding: '12px 14px', borderRadius: 'var(--radius-md)', background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', marginBottom: nextSession ? 10 : 0 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                  <span className="badge badge-warning" style={{ fontSize: '0.65rem', fontWeight: 700 }}>
                    {_ts('exam_bull_a611e9')} {nextAssessment.attemptsRemaining} {_ts('attempt_left_16e292')}
                  </span>
                  <span className="text-muted text-xs">{nextAssessment.durationMinutes} {_ts('mins_1442a7')}</span>
                </div>
                <h3 style={{ fontSize: '0.95rem', margin: '0 0 6px 0', lineHeight: 1.35 }}>
                  {nextAssessment.title}
                </h3>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                  <span>{nextAssessment.course?.title || 'Core Assessment'}</span>
                  <span style={{ fontWeight: 600, color: 'var(--text-secondary)' }}>{_ts('pass_1a1793')} {nextAssessment.passingPercentage}%</span>
                </div>
              </div>
            ) : nextSession ? (
              <div style={{ padding: '12px 14px', borderRadius: 'var(--radius-md)', background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <Video size={13} color="var(--accent-cyan)" />
                    <span style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--accent-cyan)' }}>{_ts('live_class_c50f9c')}</span>
                  </div>
                  <MeetingProviderBadge provider={nextSession.provider} size="sm" />
                </div>
                <h3 style={{ fontSize: '0.92rem', margin: '0 0 4px 0' }}>{nextSession.title}</h3>
                <p className="text-muted text-xs" style={{ margin: 0 }}>
                  <Calendar size={12} style={{ verticalAlign: 'middle', marginRight: 4 }} />
                  {formatSessionDate(nextSession.date, nextSession.startTime)}
                </p>
              </div>
            ) : (
              <div style={{ padding: '24px 16px', background: 'var(--bg-surface)', borderRadius: 'var(--radius-md)', border: '1px dashed var(--border-subtle)', textAlign: 'center', margin: 'auto 0' }}>
                <CheckCircle2 size={26} color="var(--success)" style={{ margin: '0 auto 8px', opacity: 0.8 }} />
                <p style={{ margin: '0 0 4px', fontSize: '0.875rem', fontWeight: 600 }}>{_ts('all_assessments_classes_up_to_da_a2352a')}</p>
                <p className="text-secondary text-xs" style={{ margin: 0 }}>
                  {_ts('no_pending_exams_or_scheduled_li_d14c42')}
                </p>
              </div>
            )}
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 14, paddingTop: 10, borderTop: '1px solid var(--border-subtle)' }}>
            <Link to="/weekly-timetable" className="text-secondary text-xs font-medium" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              {_ts('my_timetable_bccd14')} <ArrowRight size={12} />
            </Link>
            <Link to="/my-assessments" className="btn btn-secondary btn-sm" style={{ fontSize: '0.78rem' }}>
              {_ts('view_assessments_ecaafc')}
            </Link>
          </div>
        </article>

        {/* ROW 2 - LEFT: Continue Learning (Active Syllabus Track) */}
        <article className="card" style={{ borderLeft: '4px solid #6366f1', padding: '22px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', minHeight: '340px' }}>
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginBottom: 14 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Play size={18} color="var(--primary)" />
                <h2 style={{ fontSize: '1.1rem', margin: 0, fontWeight: 700 }}>{_ts('continue_learning_23a4f1')}</h2>
              </div>
              <span className="badge badge-active" style={{ fontSize: '0.72rem' }}>{_ts('in_progress_c9413d')}</span>
            </div>

            {activeCourse ? (
              <>
                {/* 16:9 Course Cover Page Banner */}
                <div
                  style={{
                    width: '100%',
                    height: '135px',
                    borderRadius: 'var(--radius-md)',
                    overflow: 'hidden',
                    position: 'relative',
                    marginBottom: '14px',
                    background: 'linear-gradient(135deg, #2563EB 0%, #EC4899 100%)',
                    boxShadow: '0 4px 14px rgba(0, 0, 0, 0.15)',
                    flexShrink: 0,
                  }}
                >
                  {(activeCourse as any).thumbnail && (
                    <img
                      src={(activeCourse as any).thumbnail}
                      alt={activeCourse.title}
                      style={{
                        width: '100%',
                        height: '100%',
                        objectFit: 'cover',
                        display: 'block',
                      }}
                      onError={(e) => {
                        e.currentTarget.style.display = 'none';
                      }}
                    />
                  )}
                  <div
                    style={{
                      position: 'absolute',
                      inset: 0,
                      background: 'linear-gradient(to top, rgba(11, 11, 42, 0.88) 0%, rgba(11, 11, 42, 0.25) 60%, transparent 100%)',
                      display: 'flex',
                      alignItems: 'flex-end',
                      justifyContent: 'space-between',
                      padding: '10px 14px',
                    }}
                  >
                    <span
                      className="badge"
                      style={{
                        background: 'rgba(255, 255, 255, 0.25)',
                        backdropFilter: 'blur(6px)',
                        color: '#FFFFFF',
                        fontSize: '0.72rem',
                        fontWeight: 700,
                        border: '1px solid rgba(255, 255, 255, 0.3)',
                      }}
                    >
                      {_ts('active_syllabus_track_879d3c')}
                    </span>
                    <span
                      style={{
                        color: '#FFFFFF',
                        fontSize: '0.75rem',
                        fontWeight: 700,
                        textShadow: '0 1px 3px rgba(0,0,0,0.6)',
                      }}
                    >
                      {activeCourse.progressPercentage}%
                    </span>
                  </div>
                </div>

                <h3 style={{ margin: '0 0 6px', fontSize: '1.05rem', lineHeight: 1.35 }}>{activeCourse.title}</h3>
                <p className="text-secondary text-xs" style={{ margin: '0 0 14px', lineHeight: 1.45, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                  {activeCourse.description || 'Resume your active curriculum and syllabus modules.'}
                </p>

                <div style={{ marginBottom: 12 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, marginBottom: 6, fontSize: '0.78rem' }}>
                    <span className="text-secondary font-medium">{_ts('syllabus_progress_eb90dc')}</span>
                    <strong style={{ color: 'var(--text-main)' }}>
                      {activeCourse.completedLessons} {_ts('of_8bf885')} {activeCourse.totalLessons} {_ts('lessons_51b8fe')}{activeCourse.progressPercentage}%)
                    </strong>
                  </div>
                  <div className="progress-bar-bg" role="progressbar" aria-valuenow={activeCourse.progressPercentage} aria-valuemin={0} aria-valuemax={100} style={{ height: 7, borderRadius: 4 }}>
                    <div className="progress-bar-fill" style={{ width: `${activeCourse.progressPercentage}%`, height: '100%', borderRadius: 4 }} />
                  </div>
                </div>

                {activeCourse.nextLesson && (
                  <div style={{ padding: '8px 12px', borderRadius: 'var(--radius-sm)', background: 'var(--bg-input)', border: '1px solid var(--border-subtle)', fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                    {_ts('up_next_13cfc0')} <strong style={{ color: 'var(--text-main)' }}>{activeCourse.nextLesson.title}</strong>
                  </div>
                )}
              </>
            ) : (
              <div style={{ padding: '24px 16px', background: 'var(--bg-surface)', borderRadius: 'var(--radius-md)', border: '1px dashed var(--border-subtle)', textAlign: 'center', margin: 'auto 0' }}>
                <BookOpen size={26} color="var(--text-muted)" style={{ margin: '0 auto 8px', opacity: 0.6 }} />
                <p style={{ margin: '0 0 4px', fontSize: '0.875rem', fontWeight: 600 }}>{_ts('no_active_courses_in_progress_dc801f')}</p>
                <p className="text-secondary text-xs" style={{ margin: 0 }}>{_ts('enroll_in_a_course_below_to_kick_577ec2')}</p>
              </div>
            )}
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 14, paddingTop: 10, borderTop: '1px solid var(--border-subtle)' }}>
            <Link to="/my-learning" className="text-secondary text-xs font-medium" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              {_ts('my_learning_30adb9')} <ArrowRight size={12} />
            </Link>
            {activeCourse ? (
              <Link
                to={(activeCourse as any).actionUrl || `/course-player/${activeCourse.id}${(activeCourse as any).nextLesson ? `?lesson=${(activeCourse as any).nextLesson.id}` : ''}`}
                className="btn btn-primary btn-sm"
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.78rem' }}
              >
                <Play size={12} /> {_ts('resume_lesson_07de48')}
              </Link>
            ) : (
              <Link to="/courses" className="btn btn-primary btn-sm" style={{ fontSize: '0.78rem' }}>
                {_ts('explore_courses_0d2d0c')}
              </Link>
            )}
          </div>
        </article>

        {/* ROW 2 - RIGHT: My Enrolled Courses Overview */}
        <article className="card" style={{ borderLeft: '4px solid var(--accent-purple)', padding: '22px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', minHeight: '340px' }}>
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginBottom: 14 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Layers size={18} color="var(--accent-purple)" />
                <h2 style={{ fontSize: '1.1rem', margin: 0, fontWeight: 700 }}>{_ts('my_enrolled_courses_9e54f4')}</h2>
              </div>
              <span className="badge badge-secondary" style={{ fontSize: '0.72rem' }}>
                {data.courses.length} {data.courses.length === 1 ? _ts('track_92ea73') : _ts('tracks_259e64')}
              </span>
            </div>

            {data.courses.length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {data.courses.slice(0, 3).map((course: any) => {
                  const courseCover = resolveCourseCoverUrl(course.thumbnail) ||
                    resolveCourseCoverUrl(course.thumbnailUrl) ||
                    resolveCourseCoverUrl(courses.find((c) => c.id === course.id)?.thumbnail) ||
                    getDefaultCourseCover(course.category, course.title);

                  return (
                    <Link
                      key={course.id}
                      to={`/course-player/${course.id}`}
                      style={{
                        padding: '10px 12px',
                        borderRadius: 'var(--radius-md)',
                        background: 'var(--bg-surface)',
                        border: '1px solid var(--border-subtle)',
                        textDecoration: 'none',
                        color: 'inherit',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '12px',
                        transition: 'border-color 0.18s ease'
                      }}
                    >
                      {/* 16:9 Course Cover Page Thumbnail */}
                      <div
                        style={{
                          width: '64px',
                          height: '42px',
                          borderRadius: '6px',
                          overflow: 'hidden',
                          flexShrink: 0,
                          background: 'linear-gradient(135deg, #2563EB 0%, #EC4899 100%)',
                          position: 'relative',
                          boxShadow: '0 2px 6px rgba(0,0,0,0.12)',
                        }}
                      >
                        {courseCover && (
                          <img
                            src={courseCover}
                            alt={course.title}
                            style={{
                              width: '100%',
                              height: '100%',
                              objectFit: 'cover',
                              display: 'block',
                            }}
                            onError={(e) => {
                              e.currentTarget.style.display = 'none';
                            }}
                          />
                        )}
                      </div>

                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 5 }}>
                          <strong style={{ fontSize: '0.85rem', color: 'var(--text-main)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {course.title}
                          </strong>
                          <span className="text-muted text-xs" style={{ fontWeight: 600 }}>{course.progressPercentage}%</span>
                        </div>
                        <div className="progress-bar-bg" role="progressbar" aria-valuenow={course.progressPercentage} aria-valuemin={0} aria-valuemax={100} style={{ height: 5, borderRadius: 3 }}>
                          <div className="progress-bar-fill" style={{ width: `${course.progressPercentage}%`, height: '100%', borderRadius: 3 }} />
                        </div>
                      </div>
                    </Link>
                  );
                })}
              </div>
            ) : (
              <div style={{ padding: '24px 16px', background: 'var(--bg-surface)', borderRadius: 'var(--radius-md)', border: '1px dashed var(--border-subtle)', textAlign: 'center', margin: 'auto 0' }}>
                <BookOpen size={26} color="var(--text-muted)" style={{ margin: '0 auto 8px', opacity: 0.6 }} />
                <p style={{ margin: '0 0 4px', fontSize: '0.875rem', fontWeight: 600 }}>{_ts('no_enrolled_courses_342337')}</p>
                <p className="text-secondary text-xs" style={{ margin: 0 }}>{_ts('discover_courses_and_programs_in_bef335')}</p>
              </div>
            )}
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 14, paddingTop: 10, borderTop: '1px solid var(--border-subtle)' }}>
            <Link to="/courses" className="text-secondary text-xs font-medium" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              {_ts('full_catalog_079053')} <ArrowRight size={12} />
            </Link>
            <Link to="/my-learning" className="btn btn-secondary btn-sm" style={{ fontSize: '0.78rem' }}>
              {_ts('view_all_enrolled_f79db5')}
            </Link>
          </div>
        </article>
      </div>

      {/* 4. Horizontal Course Carousel: Recommended & Most Popular Courses */}
      <section className="card" style={{ padding: '24px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '18px', flexWrap: 'wrap', gap: '14px' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
              <span className="badge badge-primary" style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                <Sparkles size={12} /> {_ts('recommended_for_you_dd6aba')}
              </span>
              <span className="badge badge-warning" style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                <Flame size={12} /> {_ts('popular_courses_7ef22b')}
              </span>
              <span className="text-muted text-xs" style={{ fontWeight: 600 }}>
                ({filteredRecommendedCourses.length} {_ts('courses_01b775')}
              </span>
            </div>
            <h2 style={{ fontSize: '1.25rem', margin: 0 }}>{_ts('recommended_trending_courses_e77568')}</h2>
            <p className="text-secondary text-xs" style={{ margin: '4px 0 0 0' }}>
              {_ts('explore_top_rated_courses_and_tr_6fd73d')}
            </p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            {/* Category Filter Pills */}
            <div style={{ display: 'flex', gap: '6px', background: 'var(--bg-input)', padding: '4px', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-subtle)', flexWrap: 'wrap' }}>
              {([
                { id: 'all', label: _ts('all_tracks_2601f5') },
                { id: 'web', label: _ts('web_dev_e038f9') },
                { id: 'data', label: _ts('data_science_c78e2a') },
                { id: 'cloud', label: _ts('cloud_devops_63081b') },
                { id: 'ai', label: _ts('ai_ml_d9033e') },
              ] as const).map((cat) => (
                <button
                  key={cat.id}
                  onClick={() => {
                    setRecommendedCategory(cat.id);
                    sliderRef.current?.scrollTo({ left: 0, behavior: 'smooth' });
                  }}
                  className="btn btn-sm"
                  style={{
                    background: recommendedCategory === cat.id ? 'var(--primary)' : 'transparent',
                    color: recommendedCategory === cat.id ? '#fff' : 'var(--text-secondary)',
                    padding: '4px 10px',
                    fontSize: '0.75rem',
                    fontWeight: 600,
                    borderRadius: 'var(--radius-sm)',
                    border: 'none',
                    cursor: 'pointer',
                    transition: 'var(--transition)'
                  }}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            {/* Horizontal Slider Controls */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <button
                type="button"
                className="slider-nav-btn"
                onClick={() => handleSliderScroll('left')}
                disabled={!canScrollLeft}
                title={_ts('slide_left_251796')}
                aria-label={_ts('previous_courses_c14d2d')}
              >
                <ChevronLeft size={16} />
              </button>
              <button
                type="button"
                className="slider-nav-btn"
                onClick={() => handleSliderScroll('right')}
                disabled={!canScrollRight}
                title={_ts('slide_right_0eca8e')}
                aria-label={_ts('next_courses_d11992')}
              >
                <ChevronRight size={16} />
              </button>
            </div>

            <Link to="/courses" className="btn btn-secondary btn-sm" style={{ gap: '6px' }}>
              {_ts('explore_catalog_819304')} <ArrowRight size={14} />
            </Link>
          </div>
        </div>

        {enrolledNotice && (
          <div style={{
            background: 'var(--success-bg)',
            border: '1px solid var(--success-border)',
            color: 'var(--success)',
            padding: '10px 14px',
            borderRadius: 'var(--radius-md)',
            marginBottom: '16px',
            fontSize: '0.85rem',
            display: 'flex',
            alignItems: 'center',
            gap: '8px'
          }}>
            <CheckCircle2 size={16} />
            <span>{enrolledNotice}</span>
          </div>
        )}

        {/* Horizontal Slide Carousel Track */}
        <div ref={sliderRef} className="horizontal-course-slider">
          {filteredRecommendedCourses.map((course: any) => {
            const courseCover = course.thumbnail ||
              courses.find((c) => c.id === course.courseId || c.id === course.id)?.thumbnail ||
              getDefaultCourseCover(course.category, course.title);

            return (
              <div
                key={course.id}
                className="course-carousel-card"
                style={{ padding: 0, overflow: 'hidden' }}
              >
                {/* 16:9 Course Cover Page */}
                <div
                  style={{
                    width: '100%',
                    height: '140px',
                    position: 'relative',
                    overflow: 'hidden',
                    background: course.accentColor || 'linear-gradient(135deg, #2563EB 0%, #EC4899 100%)',
                    flexShrink: 0,
                  }}
                >
                  {courseCover && (
                    <img
                      src={courseCover}
                      alt={course.title}
                      style={{
                        width: '100%',
                        height: '100%',
                        objectFit: 'cover',
                        display: 'block',
                      }}
                      onError={(e) => {
                        e.currentTarget.style.display = 'none';
                      }}
                    />
                  )}
                  <div
                    style={{
                      position: 'absolute',
                      top: '10px',
                      left: '10px',
                      zIndex: 2,
                    }}
                  >
                    <span
                      className="badge"
                      style={{
                        background: 'rgba(5, 8, 22, 0.75)',
                        backdropFilter: 'blur(6px)',
                        color: '#FFFFFF',
                        border: '1px solid rgba(255, 255, 255, 0.25)',
                        fontSize: '0.68rem',
                        fontWeight: 700,
                        padding: '3px 8px',
                      }}
                    >
                      {course.badge}
                    </span>
                  </div>
                </div>

                <div style={{ padding: '16px 18px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', flex: 1 }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                      <span className="badge badge-secondary" style={{ fontSize: '0.68rem' }}>
                        {course.categoryName || course.level}
                      </span>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '3px', fontSize: '0.78rem', fontWeight: 700, color: '#f59e0b' }}>
                        <Star size={13} fill="#f59e0b" color="#f59e0b" />
                        <span>{course.rating}</span>
                        <span className="text-muted text-xs" style={{ fontWeight: 400 }}>({course.ratingCount})</span>
                      </div>
                    </div>

                    <h3 style={{ fontSize: '1.02rem', margin: '0 0 8px 0', lineHeight: 1.35, minHeight: '2.7rem', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                      {course.title}
                    </h3>
                    <p className="text-secondary text-xs" style={{ margin: '0 0 14px 0', lineHeight: 1.45, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', minHeight: '2.4rem' }}>
                      {course.description}
                    </p>

                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', fontSize: '0.72rem', color: 'var(--text-muted)', marginBottom: '14px' }}>
                      <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <BookOpen size={12} color="var(--primary)" /> {course.learnersCount} {_ts('enrolled_ff7af2')}
                      </span>
                      <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <Clock size={12} /> {course.duration}
                      </span>
                      <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <Activity size={12} /> {course.modulesCount} {_ts('modules_0eb9b3')}
                      </span>
                    </div>
                  </div>

                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: '10px', borderTop: '1px solid var(--border-subtle)', marginBottom: '12px', fontSize: '0.75rem' }}>
                      <span className="text-muted text-xs">{_ts('instructor_0fe086')} <strong style={{ color: 'var(--text-main)' }}>{course.instructor}</strong></span>
                      <span className="badge badge-secondary" style={{ fontSize: '0.68rem' }}>{course.level}</span>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                      <Link
                        to={`/course-player/${course.courseId}`}
                        className="btn btn-secondary btn-sm"
                        style={{ textAlign: 'center', justifyContent: 'center', fontSize: '0.75rem' }}
                      >
                        {_ts('syllabus_2edb33')}
                      </Link>
                      <button
                        className="btn btn-primary btn-sm"
                        style={{ textAlign: 'center', justifyContent: 'center', fontSize: '0.75rem' }}
                        onClick={async () => {
                          const res = await enrollCourse(course.courseId);
                          if (res.success) {
                            setEnrolledNotice(`Successfully enrolled in "${course.title}"! Added to My Enrolled Courses.`);
                            void loadDashboard();
                          } else {
                            setEnrolledNotice(res.message);
                          }
                          setTimeout(() => setEnrolledNotice(null), 5000);
                        }}
                      >
                        {_ts('quick_enroll_5e4446')}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {defaultMandatoryCourse && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.72)',
            backdropFilter: 'blur(4px)',
            zIndex: 9998,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px',
          }}
        >
          <div
            className="card"
            style={{
              maxWidth: '460px',
              width: '100%',
              padding: '26px',
              borderRadius: '18px',
              border: '1px solid var(--primary)',
              boxShadow: '0 24px 60px rgba(15, 23, 42, 0.35)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '10px' }}>
              <div
                style={{
                  width: '40px',
                  height: '40px',
                  borderRadius: '12px',
                  background: 'rgba(99, 102, 241, 0.14)',
                  color: 'var(--primary)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <BookOpen size={20} />
              </div>
              <div>
                <span className="badge badge-primary" style={{ fontSize: '0.7rem', marginBottom: '4px' }}>
                  Mandatory First Course
                </span>
                <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800 }}>
                  Complete Default Course First
                </h3>
              </div>
            </div>
            <p className="text-secondary text-sm" style={{ margin: '8px 0 14px' }}>
              Your institution requires you to complete <strong>{defaultMandatoryCourse.title}</strong> ({defaultMandatoryCourse.progressPercentage}% / {defaultMandatoryCourse.completionPercentageRequired}% required) before continuing.
            </p>
            <Link
              to={`/course-player/${defaultMandatoryCourse.id}`}
              className="btn btn-primary"
              style={{ width: '100%', justifyContent: 'center', textDecoration: 'none' }}
            >
              Start Default Course Now <ArrowRight size={16} />
            </Link>
          </div>
        </div>
      )}
    </div>
  );
};
