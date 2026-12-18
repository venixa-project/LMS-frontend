import React, { useState, useMemo, useRef, useEffect } from 'react';
import { useAuthStore } from '../../lib/store';
import { useAnnouncementStore } from '../../lib/announcementStore';
import { useCourseStore } from '../../lib/courseStore';
import { useCohortStore } from '../../lib/cohortStore';
import { apiClient } from '../../lib/apiClient';
import { useDepartmentStore } from '../../lib/departmentStore';
import { useAssessmentStore } from '../../lib/assessmentStore';
import { useLiveSessionStore } from '../../lib/liveSessionStore';
import {
  NotificationTemplate,
  Announcement,
  AnnouncementCategory,
  AnnouncementPriority,
  AnnouncementStatus,
  AnnouncementScope,
} from '../../types';
import {
  Bell,
  Mail,
  MessageSquare,
  Send,
  CheckCircle2,
  Clock,
  Edit2,
  Eye,
  Plus,
  ShieldCheck,
  X,
  Megaphone,
  AlertCircle,
  AlertTriangle,
  Trash2,
  Calendar,
  Filter,
  Search,
  CheckCheck,
  BookOpen,
  Video,
  Award,
  ClipboardCheck,
  ArrowRight,
  UserCheck,
  Layers,
  ExternalLink,
  Archive,
  RefreshCw,
  Check,
  ChevronDown,
  Sparkles,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';

interface StudentNotification {
  id: string;
  title: string;
  message: string;
  category: string;
  linkUrl: string | null;
  isRead: boolean;
  createdAt: string;
}

const StudentNotificationsInbox: React.FC = () => {
  const { t: _ts } = useTranslation('screens');
  const [notifications, setNotifications] = useState<StudentNotification[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [isMarkingAllRead, setIsMarkingAllRead] = useState(false);
  const [activeFilter, setActiveFilter] = useState<'all' | 'unread' | 'course' | 'assessment' | 'live' | 'announcement'>('all');

  useEffect(() => {
    let active = true;
    setIsLoading(true);
    setError(null);
    apiClient.get<StudentNotification[]>('/notifications').then((res) => {
      if (active) {
        const rawList = Array.isArray(res?.data) ? res.data : (Array.isArray(res) ? res : []);
        setNotifications(rawList);
      }
    }).catch((loadError: unknown) => {
      if (active) {
        const storeNotifs = useAuthStore.getState().notifications;
        if (storeNotifs && storeNotifs.length > 0) {
          setNotifications(storeNotifs.map((n) => ({
            id: n.id,
            title: n.title,
            message: n.message,
            category: n.category,
            linkUrl: n.link || null,
            isRead: n.isRead,
            createdAt: n.timestamp,
          })));
        } else {
          setError(loadError instanceof Error ? loadError.message : 'Unable to load notifications.');
        }
      }
    }).finally(() => {
      if (active) setIsLoading(false);
    });

    return () => {
      active = false;
    };
  }, [reloadKey]);

  const markRead = async (notificationId: string) => {
    setError(null);
    useAuthStore.getState().markNotificationRead(notificationId);
    setNotifications((current) => current.map((notification) =>
      notification.id === notificationId ? { ...notification, isRead: true } : notification
    ));
    try {
      await apiClient.patch(`/notifications/${encodeURIComponent(notificationId)}/read`);
    } catch {}
  };

  const markAllRead = async () => {
    setIsMarkingAllRead(true);
    setError(null);
    useAuthStore.getState().markAllNotificationsRead();
    setNotifications((current) => current.map((notification) => ({ ...notification, isRead: true })));
    try {
      await apiClient.post('/notifications/mark-all-read');
    } catch {}
    finally {
      setIsMarkingAllRead(false);
    }
  };

  const unreadCount = (Array.isArray(notifications) ? notifications : []).filter((notification) => !notification.isRead).length;

  const getCategoryTheme = (category?: string) => {
    const key = (category || 'system').toLowerCase();
    if (key.includes('course') || key.includes('lesson') || key.includes('enroll')) {
      return { key: 'course', accent: '#3b82f6', bg: 'rgba(59, 130, 246, 0.14)', softBg: 'rgba(59, 130, 246, 0.06)', border: 'rgba(59, 130, 246, 0.35)', label: _ts('course_3730c9'), icon: BookOpen };
    }
    if (key.includes('assess') || key.includes('exam') || key.includes('quiz') || key.includes('grad')) {
      return { key: 'assessment', accent: '#8b5cf6', bg: 'rgba(139, 92, 246, 0.14)', softBg: 'rgba(139, 92, 246, 0.06)', border: 'rgba(139, 92, 246, 0.35)', label: _ts('assessment_29a992'), icon: Award };
    }
    if (key.includes('live') || key.includes('session')) {
      return { key: 'live', accent: '#10b981', bg: 'rgba(16, 185, 129, 0.14)', softBg: 'rgba(16, 185, 129, 0.06)', border: 'rgba(16, 185, 129, 0.35)', label: _ts('live_session_f02670'), icon: Sparkles };
    }
    if (key.includes('announce') || key.includes('campus') || key.includes('general')) {
      return { key: 'announcement', accent: '#ec4899', bg: 'rgba(236, 72, 153, 0.14)', softBg: 'rgba(236, 72, 153, 0.06)', border: 'rgba(236, 72, 153, 0.35)', label: _ts('announcement_feb4d2'), icon: Megaphone };
    }
    return { key: 'system', accent: '#f59e0b', bg: 'rgba(245, 158, 11, 0.14)', softBg: 'rgba(245, 158, 11, 0.06)', border: 'rgba(245, 158, 11, 0.35)', label: category || 'Update', icon: Bell };
  };

  const filteredNotifications = (Array.isArray(notifications) ? notifications : []).filter((n) => {
    if (activeFilter === 'all') return true;
    if (activeFilter === 'unread') return !n.isRead;
    return getCategoryTheme(n.category).key === activeFilter;
  });

  return (
    <section style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <header
        className="kpi-card-animated"
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '16px',
          flexWrap: 'wrap',
          padding: '22px 26px',
          borderRadius: '18px',
          background: 'linear-gradient(135deg, rgba(79, 70, 229, 0.14) 0%, rgba(236, 72, 153, 0.10) 50%, rgba(14, 165, 233, 0.12) 100%)',
          border: '1px solid rgba(99, 102, 241, 0.28)',
          boxShadow: '0 10px 30px rgba(15, 23, 42, 0.08)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          <div
            style={{
              width: '50px',
              height: '50px',
              borderRadius: '14px',
              background: 'linear-gradient(135deg, #4f46e5, #ec4899)',
              color: '#fff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 8px 20px rgba(79, 70, 229, 0.35)',
              flexShrink: 0,
            }}
          >
            <Bell size={24} />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <h1 style={{ margin: 0, fontSize: '1.45rem', fontWeight: 800 }}>{_ts('campus_announcements_amp_reminde_8e4898')}</h1>
              {unreadCount > 0 ? (
                <span
                  style={{
                    padding: '3px 10px',
                    borderRadius: '999px',
                    fontSize: '0.75rem',
                    fontWeight: 800,
                    background: 'linear-gradient(135deg, #f43f5e, #ec4899)',
                    color: '#fff',
                    boxShadow: '0 4px 12px rgba(244, 63, 94, 0.35)',
                  }}
                >
                  {unreadCount} {_ts('unread_53770f')}
                </span>
              ) : (
                <span
                  style={{
                    padding: '3px 10px',
                    borderRadius: '999px',
                    fontSize: '0.75rem',
                    fontWeight: 700,
                    background: 'rgba(16, 185, 129, 0.15)',
                    border: '1px solid rgba(16, 185, 129, 0.35)',
                    color: '#10b981',
                  }}
                >
                  {_ts('all_caught_up_91c59c')}
                </span>
              )}
            </div>
            <p className="text-secondary text-sm" style={{ margin: '4px 0 0' }}>
              {_ts('your_recent_course_invitations_l_dcd20a')}
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setReloadKey((k) => k + 1)}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
          >
            <RefreshCw size={14} /> {_ts('refresh_63a6a8')}
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            disabled={unreadCount === 0 || isMarkingAllRead}
            onClick={markAllRead}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
          >
            <CheckCheck size={15} />
            {isMarkingAllRead ? _ts('updating_805a5e') : _ts('mark_all_read_2aa06b')}
          </button>
        </div>
      </header>

      {error && (
        <div role="alert" className="card kpi-card-animated" style={{ color: 'var(--danger)', border: '1px solid var(--danger-border)' }}>
          <p>{error}</p>
          <button type="button" className="btn btn-secondary" onClick={() => setReloadKey((key) => key + 1)}>
            <RefreshCw size={15} /> {_ts('retry_6327b4')}
          </button>
        </div>
      )}

      {!isLoading && notifications.length > 0 && (
        <div
          className="kpi-card-animated"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            flexWrap: 'wrap',
          }}
        >
          {[
            { id: 'all' as const, label: _ts('all_updates_d561bd'), color: '#4f46e5', count: notifications.length },
            { id: 'unread' as const, label: _ts('unread_53770f'), color: '#f43f5e', count: unreadCount },
            { id: 'course' as const, label: _ts('courses_389433'), color: '#3b82f6', count: notifications.filter((n) => getCategoryTheme(n.category).key === 'course').length },
            { id: 'assessment' as const, label: _ts('assessments_67a60b'), color: '#8b5cf6', count: notifications.filter((n) => getCategoryTheme(n.category).key === 'assessment').length },
            { id: 'live' as const, label: _ts('live_sessions_998e6d'), color: '#10b981', count: notifications.filter((n) => getCategoryTheme(n.category).key === 'live').length },
            { id: 'announcement' as const, label: _ts('announcements_2b59bb'), color: '#ec4899', count: notifications.filter((n) => getCategoryTheme(n.category).key === 'announcement').length },
          ].map((tab) => {
            const isSelected = activeFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveFilter(tab.id)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '7px 14px',
                  borderRadius: '999px',
                  fontSize: '0.8rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  transition: 'all 0.2s ease',
                  background: isSelected ? tab.color : 'var(--bg-card)',
                  color: isSelected ? '#ffffff' : 'var(--text-main)',
                  border: `1.5px solid ${isSelected ? tab.color : 'var(--border-subtle)'}`,
                  boxShadow: isSelected ? `0 6px 16px ${tab.color}40` : 'none',
                }}
              >
                <span>{tab.label}</span>
                <span
                  style={{
                    padding: '1px 7px',
                    borderRadius: '999px',
                    fontSize: '0.7rem',
                    fontWeight: 800,
                    background: isSelected ? 'rgba(255,255,255,0.22)' : `${tab.color}18`,
                    color: isSelected ? '#ffffff' : tab.color,
                  }}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {isLoading ? (
        <div className="card" style={{ padding: '40px 24px', textAlign: 'center' }}>
          <p role="status" className="text-secondary">{_ts('loading_notifications_7ddcf2')}</p>
        </div>
      ) : filteredNotifications.length === 0 ? (
        <div
          className="card kpi-card-animated"
          style={{
            textAlign: 'center',
            padding: '48px 20px',
            background: 'linear-gradient(180deg, var(--bg-card) 0%, rgba(16, 185, 129, 0.05) 100%)',
          }}
        >
          <div
            style={{
              width: '56px',
              height: '56px',
              margin: '0 auto 14px',
              borderRadius: '16px',
              background: 'rgba(16, 185, 129, 0.14)',
              color: '#10b981',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <CheckCircle2 size={28} />
          </div>
          <h2 className="text-lg" style={{ margin: '0 0 6px', fontWeight: 700 }}>{_ts('you_re_all_caught_up_b9a331')}</h2>
          <p className="text-secondary text-sm" style={{ margin: 0 }}>{_ts('new_learning_and_account_updates_78e26e')}</p>
        </div>
      ) : (
        <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {filteredNotifications.map((notification, index) => {
            const theme = getCategoryTheme(notification.category);
            const IconComp = theme.icon;
            return (
              <li
                key={notification.id}
                className="leaderboard-row-animated"
                onMouseEnter={(e) => {
                  e.currentTarget.style.transform = 'translateY(-2px)';
                  e.currentTarget.style.boxShadow = `0 12px 28px ${theme.bg}`;
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.transform = 'translateY(0)';
                  e.currentTarget.style.boxShadow = notification.isRead
                    ? `0 4px 14px ${theme.softBg}`
                    : `0 8px 24px ${theme.bg}`;
                }}
                style={{
                  animationDelay: `${Math.min(index * 45, 360)}ms`,
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'flex-start',
                  gap: '16px',
                  padding: '18px 20px',
                  borderRadius: '14px',
                  background: notification.isRead
                    ? `linear-gradient(135deg, ${theme.softBg} 0%, var(--bg-card) 75%)`
                    : `linear-gradient(135deg, ${theme.bg} 0%, var(--bg-card) 65%)`,
                  border: `1.5px solid ${notification.isRead ? theme.border.replace('0.35', '0.22') : theme.border}`,
                  borderLeft: `5px solid ${theme.accent}`,
                  boxShadow: notification.isRead
                    ? `0 4px 14px ${theme.softBg}`
                    : `0 8px 24px ${theme.bg}`,
                  transition: 'transform 0.2s ease, box-shadow 0.2s ease',
                }}
              >
                <div style={{ display: 'flex', gap: '14px', alignItems: 'flex-start', flex: 1 }}>
                  <div
                    style={{
                      width: '40px',
                      height: '40px',
                      borderRadius: '12px',
                      background: theme.bg,
                      border: `1px solid ${theme.border}`,
                      color: theme.accent,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                      marginTop: '2px',
                    }}
                  >
                    <IconComp size={19} />
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '4px' }}>
                      {!notification.isRead && (
                        <span
                          aria-label={_ts('unread_53770f')}
                          style={{
                            width: '8px',
                            height: '8px',
                            borderRadius: '50%',
                            background: theme.accent,
                            boxShadow: `0 0 8px ${theme.accent}`,
                            display: 'inline-block',
                          }}
                        />
                      )}
                      <h2 className="text-sm" style={{ margin: 0, fontWeight: notification.isRead ? 600 : 800, fontSize: '0.96rem', overflowWrap: 'anywhere', wordBreak: 'break-word' }}>
                        {notification.title}
                      </h2>
                      <span
                        style={{
                          fontSize: '0.68rem',
                          fontWeight: 700,
                          textTransform: 'uppercase',
                          letterSpacing: '0.04em',
                          padding: '2px 8px',
                          borderRadius: '999px',
                          background: theme.bg,
                          color: theme.accent,
                          border: `1px solid ${theme.border}`,
                        }}
                      >
                        {theme.label}
                      </span>
                    </div>
                    <p className="text-sm" style={{ margin: '6px 0 8px', lineHeight: 1.5, color: 'var(--text-main)' }}>
                      {notification.message}
                    </p>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap' }}>
                      <time className="text-secondary text-xs" dateTime={notification.createdAt} style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                        <Clock size={12} /> {new Date(notification.createdAt).toLocaleString()}
                      </time>
                      {notification.linkUrl?.startsWith('/') && !notification.linkUrl.startsWith('//') && (
                        <a
                          href={notification.linkUrl}
                          style={{
                            fontSize: '0.78rem',
                            fontWeight: 700,
                            color: theme.accent,
                            textDecoration: 'none',
                          }}
                        >
                          {_ts('open_related_item_rarr_ebfde0')}
                        </a>
                      )}
                    </div>
                  </div>
                </div>
                {!notification.isRead && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => markRead(notification.id)}
                    style={{
                      flexShrink: 0,
                      borderColor: theme.border,
                      color: theme.accent,
                      fontWeight: 700,
                    }}
                  >
                    {_ts('mark_read_d4bb15')}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
};

const NotificationsManagementPage: React.FC = () => {
  const { t: _ts } = useTranslation('screens');
  const { user, notifications, markNotificationRead, markAllNotificationsRead, fetchNotifications } = useAuthStore();
  const {
    announcements,
    fetchAnnouncements,
    createAnnouncement,
    updateAnnouncement,
    deleteAnnouncement,
    archiveAnnouncement,
    unarchiveAnnouncement,
    publishDraft,
    markAnnouncementRead,
    markAllAnnouncementsRead,
    getAnnouncementsForUser,
  } = useAnnouncementStore();

  useEffect(() => {
    fetchAnnouncements();
    fetchNotifications();
  }, [fetchAnnouncements, fetchNotifications]);

  const { courses } = useCourseStore();
  const { cohorts } = useCohortStore();

  // Role resolution
  const isPlatformAdmin = user?.activeRole === 'platform_admin';
  const isOrgAdmin = user?.activeRole === 'org_admin' || user?.activeRole === 'lms_admin' || isPlatformAdmin;
  const isFaculty =
    user?.activeRole === 'trainer' ||
    user?.activeRole === 'instructor' ||
    user?.activeRole === 'assessment_author';
  const isLearner =
    user?.activeRole === 'student' ||
    user?.activeRole === 'learner' ||
    user?.activeRole === 'guest';

  // Active Main Tab
  const [activeTab, setActiveTab] = useState<'all' | 'announcements' | 'alerts' | 'templates' | 'logs' | 'channels'>(
    isLearner ? 'all' : 'announcements'
  );

  // Filter & Search States
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedCourseFilter, setSelectedCourseFilter] = useState<string>('all');
  const [selectedPriority, setSelectedPriority] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<AnnouncementStatus | 'all'>('all');
  const [readFilter, setReadFilter] = useState<'all' | 'unread' | 'read'>('all');

  // Success Feedback Message
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 4000);
  };

  // Custom Delete Announcement Confirmation Modal State
  const [announcementToDelete, setAnnouncementToDelete] = useState<Announcement | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const cancelDeleteBtnRef = useRef<HTMLButtonElement>(null);

  // Focus management & Escape key handling for delete confirmation dialog
  useEffect(() => {
    if (announcementToDelete) {
      // Focus cancel button for safe keyboard accessibility
      const timer = setTimeout(() => {
        cancelDeleteBtnRef.current?.focus();
      }, 50);
      return () => clearTimeout(timer);
    }
  }, [announcementToDelete]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && announcementToDelete && !isDeleting) {
        setAnnouncementToDelete(null);
        setDeleteError(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [announcementToDelete, isDeleting]);

  // Execute delete operation
  const handleConfirmDelete = async () => {
    if (!announcementToDelete || isDeleting) return;
    setIsDeleting(true);
    setDeleteError(null);

    try {
      // Micro-async pause to show loading state and prevent duplicate clicks
      await new Promise((resolve) => setTimeout(resolve, 350));
      const res = await deleteAnnouncement(announcementToDelete.id);
      if (res && res.success === false) {
        setDeleteError(res.message || 'Failed to delete announcement.');
        setIsDeleting(false);
        return;
      }
      showToast('Announcement deleted.');
      setAnnouncementToDelete(null);
      setIsDeleting(false);
    } catch (err: any) {
      setDeleteError(err?.message || 'An unexpected error occurred while deleting the announcement.');
      setIsDeleting(false);
    }
  };

  // Student Enrolled IDs for filtering
  const studentEnrolledCourseIds = useMemo(() => {
    return ['crs-001', 'crs-002'];
  }, []);

  const studentEnrolledCohortIds = useMemo(() => {
    return ['coh-001'];
  }, []);

  // Trainer Authorized Resources (strictly scoped)
  const trainerAssignedCourses = useMemo(() => {
    return courses.filter(
      (c) =>
        isPlatformAdmin ||
        c.createdBy === user?.id ||
        c.instructors?.includes(user?.id || '') ||
        c.id === 'crs-001' ||
        c.id === 'crs-002' ||
        c.id === 'crs-004'
    );
  }, [courses, user, isPlatformAdmin]);

  const trainerAssignedCohorts = useMemo(() => {
    return cohorts.filter(
      (coh) =>
        isPlatformAdmin ||
        coh.instructors?.includes(user?.id || '') ||
        coh.id === 'coh-001' ||
        coh.id === 'coh-002'
    );
  }, [cohorts, user, isPlatformAdmin]);

  // Scoped Announcements for current user
  const userAnnouncements = useMemo(() => {
    return getAnnouncementsForUser(user, studentEnrolledCourseIds, studentEnrolledCohortIds);
  }, [user, announcements, studentEnrolledCourseIds, studentEnrolledCohortIds, getAnnouncementsForUser]);

  // Filtered Announcements
  const filteredAnnouncements = useMemo(() => {
    return userAnnouncements.filter((ann) => {
      // 1. Search filter
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matches =
          ann.title.toLowerCase().includes(q) ||
          ann.content.toLowerCase().includes(q) ||
          ann.authorName.toLowerCase().includes(q) ||
          ann.targetAudience.toLowerCase().includes(q);
        if (!matches) return false;
      }

      // 2. Category filter
      if (selectedCategory !== 'all' && ann.category !== selectedCategory) {
        return false;
      }

      // 3. Priority filter
      if (selectedPriority !== 'all' && ann.priority !== selectedPriority) {
        return false;
      }

      // 4. Course filter
      if (selectedCourseFilter !== 'all' && ann.targetCourseId !== selectedCourseFilter) {
        return false;
      }

      // 5. Admin / Trainer Status filter
      if (!isLearner && statusFilter !== 'all' && ann.status !== statusFilter) {
        return false;
      }

      // 6. Read status filter
      if (user && readFilter !== 'all') {
        const isRead = ann.readByUserIds.includes(user.id);
        if (readFilter === 'unread' && isRead) return false;
        if (readFilter === 'read' && !isRead) return false;
      }

      return true;
    });
  }, [userAnnouncements, searchQuery, selectedCategory, selectedPriority, selectedCourseFilter, statusFilter, readFilter, user, isLearner]);

  // Student Academic Reminders (from notifications store)
  const studentReminders = useMemo(() => {
    return notifications.filter((n) => {
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        if (!n.title.toLowerCase().includes(q) && !n.message.toLowerCase().includes(q)) {
          return false;
        }
      }
      if (readFilter === 'unread' && n.isRead) return false;
      if (readFilter === 'read' && !n.isRead) return false;
      return true;
    });
  }, [notifications, searchQuery, readFilter]);

  // Unread counters
  const unreadAnnouncementsCount = useMemo(() => {
    if (!user) return 0;
    return userAnnouncements.filter((a) => !a.readByUserIds.includes(user.id)).length;
  }, [userAnnouncements, user]);

  const unreadRemindersCount = useMemo(() => {
    return notifications.filter((n) => !n.isRead).length;
  }, [notifications]);

  const totalUnreadCount = unreadAnnouncementsCount + unreadRemindersCount;

  // Modals & Forms State
  const [isFormModalOpen, setIsFormModalOpen] = useState(false);
  const [editingAnnouncementId, setEditingAnnouncementId] = useState<string | null>(null);
  const [isPreviewActive, setIsPreviewActive] = useState(false);

  // Form Fields
  const [formTitle, setFormTitle] = useState('');
  const [formContent, setFormContent] = useState('');
  const [formCategory, setFormCategory] = useState<AnnouncementCategory>(
    isFaculty ? 'Course Updates' : 'General'
  );
  const [formPriority, setFormPriority] = useState<AnnouncementPriority>('normal');
  const [formAudienceType, setFormAudienceType] = useState<'all' | 'students' | 'faculty' | 'course' | 'cohort' | 'department'>(
    isFaculty ? 'course' : 'all'
  );
  const [formTargetDepartmentId, setFormTargetDepartmentId] = useState<string>('dep-001');
  const [formTargetCourseId, setFormTargetCourseId] = useState<string>(
    trainerAssignedCourses[0]?.id || 'crs-001'
  );
  const [formTargetCohortId, setFormTargetCohortId] = useState<string>(
    trainerAssignedCohorts[0]?.id || 'coh-001'
  );
  const [formTimingType, setFormTimingType] = useState<'now' | 'scheduled'>('now');
  const [formScheduledDate, setFormScheduledDate] = useState<string>('');
  const [formExpiryDate, setFormExpiryDate] = useState<string>('');
  const [formInApp, setFormInApp] = useState(true);
  const [formEmail, setFormEmail] = useState(true);
  const [formAssociatedAssessmentId, setFormAssociatedAssessmentId] = useState<string>('');
  const [formAssociatedSessionId, setFormAssociatedSessionId] = useState<string>('');

  // Notification Templates (Admin)
  const [templates] = useState<NotificationTemplate[]>([]);
  const [previewTemplate, setPreviewTemplate] = useState<NotificationTemplate | null>(null);

  // Open Create Modal
  const handleOpenCreateModal = () => {
    setEditingAnnouncementId(null);
    setIsPreviewActive(false);
    setFormTitle('');
    setFormContent('');
    setFormCategory(isFaculty ? 'Course Updates' : 'General');
    setFormPriority('normal');
    setFormAudienceType(isFaculty ? 'course' : 'all');
    setFormTargetDepartmentId('dep-001');
    setFormTargetCourseId(trainerAssignedCourses[0]?.id || 'crs-001');
    setFormTargetCohortId(trainerAssignedCohorts[0]?.id || 'coh-001');
    setFormTimingType('now');
    setFormScheduledDate('');
    setFormExpiryDate('');
    setFormInApp(true);
    setFormEmail(true);
    setFormAssociatedAssessmentId('');
    setFormAssociatedSessionId('');
    setIsFormModalOpen(true);
  };

  // Open Edit Modal
  const handleOpenEditModal = (ann: Announcement) => {
    setEditingAnnouncementId(ann.id);
    setIsPreviewActive(false);
    setFormTitle(ann.title);
    setFormContent(ann.content);
    setFormCategory(ann.category);
    setFormPriority(ann.priority);
    setFormAudienceType(ann.audienceType);
    setFormTargetDepartmentId(ann.targetDepartmentId || 'dep-001');
    setFormTargetCourseId(ann.targetCourseId || trainerAssignedCourses[0]?.id || 'crs-001');
    setFormTargetCohortId(ann.targetCohortId || trainerAssignedCohorts[0]?.id || 'coh-001');
    setFormTimingType(ann.status === 'scheduled' ? 'scheduled' : 'now');
    setFormScheduledDate(ann.scheduledAt ? ann.scheduledAt.substring(0, 16) : '');
    setFormExpiryDate(ann.expiresAt ? ann.expiresAt.substring(0, 10) : '');
    setFormInApp(ann.channels.includes('in_app'));
    setFormEmail(ann.channels.includes('email'));
    setFormAssociatedAssessmentId(ann.associatedAssessmentId || '');
    setFormAssociatedSessionId(ann.associatedSessionId || '');
    setIsFormModalOpen(true);
  };

  // Handle Assessment Association autofill (Trainer convenience)
  const handleSelectAssociatedAssessment = (assessmentId: string) => {
    setFormAssociatedAssessmentId(assessmentId);
    if (!assessmentId) return;
    const asm = useAssessmentStore.getState().assessments.find((a) => a.id === assessmentId);
    if (asm) {
      if (!formTitle.trim()) {
        setFormTitle(`Assessment Notice: ${asm.title}`);
      }
      if (!formContent.trim()) {
        setFormContent(
          `Please prepare for ${asm.title}. Time limit is ${asm.duration || 45} minutes with passing score of ${asm.passmark || 70}%. Verify your proctoring requirements in advance.`
        );
      }
      setFormCategory('Quiz & Assessment Notices');
      setFormPriority(asm.proctoringRequired ? 'urgent' : 'important');
    }
  };

  // Handle Timetable Session Association autofill
  const handleSelectAssociatedSession = (sessionId: string) => {
    setFormAssociatedSessionId(sessionId);
    if (!sessionId) return;
    const sess = useLiveSessionStore.getState().sessions.find((s) => s.id === sessionId);
    if (sess) {
      if (!formTitle.trim()) {
        setFormTitle(`Live Lecture Reminder: ${sess.title}`);
      }
      if (!formContent.trim()) {
        setFormContent(
          `Scheduled live webinar for ${sess.title} is coming up. Please review lesson prerequisites and join via the timetable link.`
        );
      }
      setFormCategory('Live Class Reminders');
      setFormPriority('normal');
    }
  };

  // Save Announcement (Draft or Published/Scheduled)
  const handleSaveAnnouncement = async (targetStatus: 'published' | 'draft') => {
    if (!formTitle.trim() || !formContent.trim()) {
      alert('Please enter both an Announcement Title and Message Content.');
      return;
    }

    const channels: ('in_app' | 'email')[] = [];
    if (formInApp) channels.push('in_app');
    if (formEmail) channels.push('email');
    const finalChannels: ('in_app' | 'email')[] = channels.length > 0 ? channels : ['in_app'];

    // Calculate readable target audience label
    let audienceLabel = 'All Students & Faculty';
    let scope: AnnouncementScope = 'institution';

    if (formAudienceType === 'all') {
      audienceLabel = 'All Students & Faculty';
      scope = 'institution';
    } else if (formAudienceType === 'students') {
      audienceLabel = 'All Enrolled Students';
      scope = 'institution';
    } else if (formAudienceType === 'faculty') {
      audienceLabel = 'All Faculty & Staff';
      scope = 'institution';
    } else if (formAudienceType === 'department') {
      const dept = useDepartmentStore.getState().departments.find((d) => d.id === formTargetDepartmentId);
      audienceLabel = `${dept?.name || 'Department'} Department`;
      scope = 'department';
    } else if (formAudienceType === 'course') {
      const crs = courses.find((c) => c.id === formTargetCourseId);
      audienceLabel = `Course: ${crs?.title || formTargetCourseId}`;
      scope = 'course';
    } else if (formAudienceType === 'cohort') {
      const coh = cohorts.find((c) => c.id === formTargetCohortId);
      audienceLabel = `Class: ${coh?.name || formTargetCohortId}`;
      scope = 'cohort';
    }

    const finalStatus: AnnouncementStatus =
      targetStatus === 'draft'
        ? 'draft'
        : formTimingType === 'scheduled' && formScheduledDate
          ? 'scheduled'
          : 'published';

    const payload = {
      organizationId: user?.organizationId || 'org-001',
      title: formTitle.trim(),
      content: formContent.trim(),
      category: formCategory,
      priority: formPriority,
      status: finalStatus,
      scope,
      targetAudience: audienceLabel,
      audienceType: formAudienceType,
      targetDepartmentId: formAudienceType === 'department' ? formTargetDepartmentId : undefined,
      targetCourseId: formAudienceType === 'course' ? formTargetCourseId : undefined,
      targetCohortId: formAudienceType === 'cohort' ? formTargetCohortId : undefined,
      authorId: user?.id || 'u-001',
      authorName: user?.displayName || 'Academic Administration',
      authorRole: user?.activeRole || 'org_admin',
      scheduledAt: formTimingType === 'scheduled' && formScheduledDate ? new Date(formScheduledDate).toISOString() : undefined,
      expiresAt: formExpiryDate ? new Date(`${formExpiryDate}T23:59:59Z`).toISOString() : undefined,
      channels: finalChannels,
      deliveryStatus: {
        inAppDelivered: finalStatus === 'published',
        emailSent: false, // SendGrid provider is not configured
        emailDeliveredCount: 0,
        totalTargetRecipients: formAudienceType === 'cohort' ? 12 : formAudienceType === 'course' ? 42 : 350,
      },
      associatedAssessmentId: formAssociatedAssessmentId || undefined,
      associatedSessionId: formAssociatedSessionId || undefined,
    };

    if (editingAnnouncementId) {
      await updateAnnouncement(editingAnnouncementId, payload);
      showToast('Announcement updated successfully.');
    } else {
      await createAnnouncement(payload);
      showToast(
        finalStatus === 'published'
          ? 'Announcement published to target audience!'
          : finalStatus === 'scheduled'
            ? 'Announcement scheduled for future publication.'
            : 'Announcement saved as draft.'
      );
    }

    setIsFormModalOpen(false);
  };

  // Mark all read for current view
  const handleMarkAllRead = () => {
    if (!user) return;
    markAllAnnouncementsRead(user.id);
    markAllNotificationsRead();
    showToast('All notifications and announcements marked as read.');
  };

  return (
    <div style={{ maxWidth: '1280px', margin: '0 auto', paddingBottom: '40px' }}>
      {/* Header Bar */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: '24px',
          flexWrap: 'wrap',
          gap: '16px',
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
            <span className="badge badge-primary">{_ts('campus_communications_dfbf42')}</span>
            {isOrgAdmin && <span className="badge badge-draft">{_ts('admin_operations_bbb455')}</span>}
            {isFaculty && <span className="badge badge-success">{_ts('faculty_operations_b4bbc0')}</span>}
            {isLearner && <span className="badge badge-active">{user?.displayName || 'Student'}</span>}
            {totalUnreadCount > 0 && (
              <span
                style={{
                  fontSize: '0.8rem',
                  fontWeight: 700,
                  color: '#fff',
                  background: 'var(--danger)',
                  padding: '2px 8px',
                  borderRadius: 'var(--radius-full)',
                }}
              >
                {totalUnreadCount} {_ts('unread_53770f')}
              </span>
            )}
          </div>
          <h1 style={{ fontSize: '1.75rem', fontWeight: 800, margin: '0 0 4px 0', color: 'var(--text-main)' }}>
            {isFaculty
              ? _ts('course_announcements_teaching_al_428030')
              : isLearner
                ? 'Campus Announcements & Reminders'
                : 'Institution Announcements & Notifications'}
          </h1>
          <p className="text-secondary text-sm" style={{ margin: 0 }}>
            {isFaculty
              ? _ts('publish_course_updates_assessmen_f7a835')
              : isLearner
                ? 'Campus bulletins from administration, instructor announcements, and academic deadlines.'
                : 'Institution-wide broadcast bulletins, department targeting, automated delivery logs, and templates.'}
          </p>
        </div>

        {/* Header Action Buttons */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          {isLearner && totalUnreadCount > 0 && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={handleMarkAllRead}
              style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.85rem' }}
            >
              <CheckCheck size={16} /> {_ts('mark_all_as_read_104331')}
            </button>
          )}

          {!isLearner && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={handleOpenCreateModal}
              style={{ display: 'flex', alignItems: 'center', gap: '8px' }}
            >
              <Megaphone size={16} />
              {isFaculty ? _ts('create_course_announcement_2d202c') : _ts('create_announcement_49ef88')}
            </button>
          )}
        </div>
      </div>

      {/* Toast Notification Banner */}
      {toastMessage && (
        <div
          style={{
            background: 'var(--success-bg)',
            border: '1px solid var(--success-border)',
            color: 'var(--success)',
            padding: '12px 18px',
            borderRadius: 'var(--radius-md)',
            fontSize: '0.9rem',
            fontWeight: 600,
            marginBottom: '20px',
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            boxShadow: 'var(--shadow-sm)',
          }}
        >
          <CheckCircle2 size={18} />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Main Tabs Navigation */}
      <div className="tabs-nav" style={{ marginBottom: '20px' }}>
        {isLearner ? (
          <>
            <button
              className={`tab-btn ${activeTab === 'all' ? 'active' : ''}`}
              onClick={() => setActiveTab('all')}
            >
              <Layers size={16} />
              {_ts('all_notifications_3a62cb')}{userAnnouncements.length + notifications.length})
            </button>
            <button
              className={`tab-btn ${activeTab === 'announcements' ? 'active' : ''}`}
              onClick={() => setActiveTab('announcements')}
            >
              <Megaphone size={16} />
              {_ts('announcements_99d365')}{userAnnouncements.length})
              {unreadAnnouncementsCount > 0 && (
                <span className="badge badge-primary" style={{ fontSize: '0.7rem', padding: '1px 6px' }}>
                  {unreadAnnouncementsCount}
                </span>
              )}
            </button>
            <button
              className={`tab-btn ${activeTab === 'alerts' ? 'active' : ''}`}
              onClick={() => setActiveTab('alerts')}
            >
              <Bell size={16} />
              {_ts('academic_reminders_9c4ab4')}{notifications.length})
              {unreadRemindersCount > 0 && (
                <span className="badge badge-warning" style={{ fontSize: '0.7rem', padding: '1px 6px' }}>
                  {unreadRemindersCount}
                </span>
              )}
            </button>
          </>
        ) : isFaculty ? (
          <>
            <button
              className={`tab-btn ${activeTab === 'announcements' ? 'active' : ''}`}
              onClick={() => setActiveTab('announcements')}
            >
              <Megaphone size={16} />
              {_ts('course_campus_announcements_72df54')}{userAnnouncements.length})
            </button>
            <button
              className={`tab-btn ${activeTab === 'alerts' ? 'active' : ''}`}
              onClick={() => setActiveTab('alerts')}
            >
              <Bell size={16} />
              {_ts('class_teaching_alerts_4_7dd686')}
            </button>
          </>
        ) : (
          <>
            <button
              className={`tab-btn ${activeTab === 'announcements' ? 'active' : ''}`}
              onClick={() => setActiveTab('announcements')}
            >
              <Megaphone size={16} />
              {_ts('announcements_99d365')}{userAnnouncements.length})
            </button>
            <button
              className={`tab-btn ${activeTab === 'logs' ? 'active' : ''}`}
              onClick={() => setActiveTab('logs')}
            >
              <Send size={16} />
              {_ts('delivery_channel_logs_4b3f7f')}
            </button>
            <button
              className={`tab-btn ${activeTab === 'templates' ? 'active' : ''}`}
              onClick={() => setActiveTab('templates')}
            >
              <Mail size={16} />
              {_ts('notification_templates_4ea21a')}{templates.length})
            </button>
            <button
              className={`tab-btn ${activeTab === 'channels' ? 'active' : ''}`}
              onClick={() => setActiveTab('channels')}
            >
              <Bell size={16} />
              {_ts('channel_providers_f36098')}
            </button>
          </>
        )}
      </div>

      {/* FILTER CONTROLS BAR (Shown on announcements & student all feed) */}
      {(activeTab === 'announcements' || activeTab === 'all') && (
        <div
          style={{
            background: 'var(--bg-card)',
            border: '1px solid var(--border-subtle)',
            borderRadius: 'var(--radius-md)',
            padding: '16px 20px',
            marginBottom: '22px',
            display: 'flex',
            flexDirection: 'column',
            gap: '14px',
          }}
        >
          {/* Sub-status filter pills for Admin / Trainer */}
          {!isLearner && (
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', borderBottom: '1px solid var(--border-subtle)', paddingBottom: '12px' }}>
              {[
                { id: 'all' as const, label: `All (${userAnnouncements.length})` },
                { id: 'published' as const, label: `Published (${userAnnouncements.filter((a) => a.status === 'published').length})` },
                { id: 'scheduled' as const, label: `Scheduled (${userAnnouncements.filter((a) => a.status === 'scheduled').length})` },
                { id: 'draft' as const, label: `Drafts (${userAnnouncements.filter((a) => a.status === 'draft').length})` },
                { id: 'archived' as const, label: `Archived (${userAnnouncements.filter((a) => a.status === 'archived').length})` },
              ].map((pill) => (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setStatusFilter(pill.id)}
                  style={{
                    padding: '6px 14px',
                    borderRadius: 'var(--radius-full)',
                    fontSize: '0.85rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                    border: statusFilter === pill.id ? '1px solid var(--primary)' : '1px solid var(--border-subtle)',
                    background: statusFilter === pill.id ? 'var(--primary-light)' : 'transparent',
                    color: statusFilter === pill.id ? 'var(--primary)' : 'var(--text-secondary)',
                  }}
                >
                  {pill.label}
                </button>
              ))}
            </div>
          )}

          {/* Search & Secondary Filter Dropdowns */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
            {/* Search Input */}
            <div style={{ position: 'relative', flex: '1 1 240px', minWidth: '220px' }}>
              <Search
                size={16}
                style={{
                  position: 'absolute',
                  left: '12px',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  color: 'var(--text-muted)',
                }}
              />
              <input
                type="text"
                placeholder={_ts('search_announcements_topics_or_a_9bf4d4')}
                className="form-input"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                style={{ paddingLeft: '36px', height: '38px', fontSize: '0.875rem' }}
              />
            </div>

            {/* Read Status Filter */}
            <select
              className="form-input"
              value={readFilter}
              onChange={(e) => setReadFilter(e.target.value as any)}
              style={{ width: 'auto', minWidth: '130px', height: '38px', fontSize: '0.875rem' }}
            >
              <option value="all">{_ts('all_read_status_77c5b4')}</option>
              <option value="unread">{_ts('unread_only_d69b56')}</option>
              <option value="read">{_ts('read_only_2c1a86')}</option>
            </select>

            {/* Category Filter */}
            <select
              className="form-input"
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              style={{ width: 'auto', minWidth: '160px', height: '38px', fontSize: '0.875rem' }}
            >
              <option value="all">{_ts('all_categories_a6a2a5')}</option>
              <option value="General">{_ts('general_0db377')}</option>
              <option value="Academic">{_ts('academic_9e1c63')}</option>
              <option value="Examination">{_ts('examination_c576c6')}</option>
              <option value="Course Updates">{_ts('course_updates_7f49d0')}</option>
              <option value="Quiz & Assessment Notices">{_ts('quiz_assessment_notices_8391ff')}</option>
              <option value="Live Class Reminders">{_ts('live_class_reminders_bb50c7')}</option>
              <option value="Assignment Deadlines">{_ts('assignment_deadlines_c5aca5')}</option>
              <option value="Holiday">{_ts('holiday_84b834')}</option>
              <option value="Maintenance">{_ts('maintenance_10d0de')}</option>
            </select>

            {/* Course Filter (for student & faculty) */}
            {(isLearner || isFaculty) && (
              <select
                className="form-input"
                value={selectedCourseFilter}
                onChange={(e) => setSelectedCourseFilter(e.target.value)}
                style={{ width: 'auto', minWidth: '170px', height: '38px', fontSize: '0.875rem' }}
              >
                <option value="all">{_ts('all_courses_96eb58')}</option>
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title}
                  </option>
                ))}
              </select>
            )}

            {/* Priority Filter */}
            <select
              className="form-input"
              value={selectedPriority}
              onChange={(e) => setSelectedPriority(e.target.value)}
              style={{ width: 'auto', minWidth: '130px', height: '38px', fontSize: '0.875rem' }}
            >
              <option value="all">{_ts('all_priorities_55fcc1')}</option>
              <option value="urgent">{_ts('urgent_270856')}</option>
              <option value="important">{_ts('important_0ab984')}</option>
              <option value="normal">{_ts('normal_960b44')}</option>
            </select>

            {/* Clear Filters Button */}
            {(searchQuery || selectedCategory !== 'all' || selectedCourseFilter !== 'all' || selectedPriority !== 'all' || readFilter !== 'all' || statusFilter !== 'all') && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedCategory('all');
                  setSelectedCourseFilter('all');
                  setSelectedPriority('all');
                  setReadFilter('all');
                  setStatusFilter('all');
                }}
                style={{ fontSize: '0.825rem' }}
              >
                {_ts('reset_filters_937d34')}
              </button>
            )}
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* TAB 1: ALL NOTIFICATIONS (STUDENT UNIFIED FEED)           */}
      {/* ======================================================== */}
      {activeTab === 'all' && isLearner && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {filteredAnnouncements.length === 0 && studentReminders.length === 0 ? (
            <div
              style={{
                padding: '48px 24px',
                textAlign: 'center',
                background: 'var(--bg-card)',
                borderRadius: 'var(--radius-md)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <CheckCircle2 size={40} color="var(--success)" style={{ marginBottom: '12px', opacity: 0.8 }} />
              <h3 style={{ fontSize: '1.15rem', fontWeight: 700, margin: '0 0 6px 0' }}>{_ts('you_re_all_caught_up_bdf2d7')}</h3>
              <p className="text-secondary text-sm" style={{ margin: 0 }}>
                {_ts('no_active_announcements_or_acade_cf0e5b')}
              </p>
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: '16px' }}>
              {/* Announcements Section */}
              {filteredAnnouncements.map((ann) => {
                const isRead = user ? ann.readByUserIds.includes(user.id) : false;
                return (
                  <div
                    key={ann.id}
                    className="card"
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'space-between',
                      background: isRead ? 'var(--bg-card)' : 'var(--primary-light)',
                      borderLeft: ann.priority === 'urgent' ? '4px solid var(--danger)' : isRead ? '1px solid var(--border-subtle)' : '4px solid var(--primary)',
                      position: 'relative',
                      boxShadow: 'var(--shadow-sm)',
                    }}
                  >
                    <div>
                      {/* Top Badges Row */}
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <span className={`badge badge-${ann.priority === 'urgent' ? 'error' : ann.priority === 'important' ? 'warning' : 'primary'}`}>
                            {ann.priority.toUpperCase()}
                          </span>
                          <span className="badge badge-secondary" style={{ fontSize: '0.725rem' }}>
                            {ann.category}
                          </span>
                        </div>
                        {!isRead ? (
                          <span className="badge badge-active" style={{ fontSize: '0.65rem', fontWeight: 700 }}>
                            {_ts('new_24d459')}
                          </span>
                        ) : (
                          <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{_ts('read_7a1a5f')}</span>
                        )}
                      </div>

                      <h3 style={{ fontSize: '1.05rem', fontWeight: 700, marginBottom: '8px', lineHeight: 1.4, color: 'var(--text-main)', overflowWrap: 'anywhere', wordBreak: 'break-word' }}>
                        {ann.title}
                      </h3>
                      <p className="text-secondary text-sm" style={{ marginBottom: '16px', lineHeight: 1.5, overflowWrap: 'anywhere', wordBreak: 'break-word' }}>
                        {ann.content}
                      </p>
                    </div>

                    {/* Bottom Metadata & Actions */}
                    <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '12px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '10px' }}>
                        <span>{_ts('target_f1a035')} <strong>{ann.targetAudience}</strong></span>
                        <span>{new Date(ann.publishedAt || ann.createdAt).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })}</span>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                        <span className="text-muted text-xs">{_ts('by_53e5aa')} {ann.authorName}</span>
                        <button
                          type="button"
                          className="btn btn-ghost btn-xs"
                          onClick={() => user && markAnnouncementRead(ann.id, user.id)}
                          style={{ fontSize: '0.75rem', color: isRead ? 'var(--text-muted)' : 'var(--primary)' }}
                        >
                          {isRead ? _ts('marked_as_read_39fb48') : _ts('mark_as_read_581116')}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}

              {/* Academic Reminders Section */}
              {studentReminders.map((rem) => (
                <div
                  key={rem.id}
                  className="card"
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    background: rem.isRead ? 'var(--bg-card)' : 'var(--primary-light)',
                    borderLeft: '4px solid var(--warning)',
                  }}
                >
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <span className="badge badge-warning" style={{ textTransform: 'capitalize' }}>
                          {rem.category.replace('_', ' ')}
                        </span>
                      </div>
                      {!rem.isRead && (
                        <span className="badge badge-active" style={{ fontSize: '0.65rem' }}>
                          {_ts('new_24d459')}
                        </span>
                      )}
                    </div>
                    <h3 style={{ fontSize: '1.05rem', fontWeight: 700, marginBottom: '8px', lineHeight: 1.4 }}>
                      {rem.title}
                    </h3>
                    <p className="text-secondary text-sm" style={{ marginBottom: '16px', lineHeight: 1.5 }}>
                      {rem.message}
                    </p>
                  </div>

                  <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '12px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span className="text-muted text-xs">
                      {new Date(rem.timestamp).toLocaleDateString([], { month: 'short', day: 'numeric' })}
                    </span>
                    {rem.link ? (
                      <a
                        href={rem.link}
                        onClick={() => markNotificationRead(rem.id)}
                        className="btn btn-secondary btn-xs"
                        style={{ fontSize: '0.75rem' }}
                      >
                        {_ts('open_action_rarr_0dca88')}
                      </a>
                    ) : (
                      <button
                        type="button"
                        className="btn btn-ghost btn-xs"
                        onClick={() => markNotificationRead(rem.id)}
                      >
                        {rem.isRead ? _ts('read_7a1a5f') : _ts('mark_as_read_581116')}
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ======================================================== */}
      {/* TAB 2: ANNOUNCEMENTS FEED (ADMIN, TRAINER & STUDENT)     */}
      {/* ======================================================== */}
      {activeTab === 'announcements' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {/* Institutional Banner info */}
          <div
            style={{
              background: 'rgba(59, 130, 246, 0.08)',
              border: '1px solid rgba(59, 130, 246, 0.2)',
              borderRadius: 'var(--radius-md)',
              padding: '12px 18px',
              fontSize: '0.875rem',
              display: 'flex',
              alignItems: 'center',
              gap: '12px',
              color: 'var(--text-main)',
            }}
          >
            <Megaphone size={18} style={{ color: 'var(--primary)', flexShrink: 0 }} />
            <div>
              {isOrgAdmin ? (
                <span>
                  <strong>{_ts('institution_communication_hub_6ff55c')}</strong> {_ts('broadcast_bulletins_examinations_c106e1')}
                </span>
              ) : isFaculty ? (
                <span>
                  <strong>{_ts('faculty_course_bulletin_9fe3b7')}</strong> {_ts('create_and_publish_announcements_5c3e68')}
                </span>
              ) : (
                <span>
                  <strong>{_ts('campus_course_bulletins_953be6')}</strong> {_ts('verified_notifications_published_999bcb')}
                </span>
              )}
            </div>
          </div>

          {/* Announcements Grid */}
          {filteredAnnouncements.length === 0 ? (
            <div
              style={{
                padding: '48px 24px',
                textAlign: 'center',
                background: 'var(--bg-card)',
                borderRadius: 'var(--radius-md)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <Megaphone size={40} color="var(--text-muted)" style={{ marginBottom: '12px', opacity: 0.4 }} />
              <h3 style={{ fontSize: '1.15rem', fontWeight: 700, margin: '0 0 6px 0' }}>{_ts('no_announcements_found_f1b15d')}</h3>
              <p className="text-secondary text-sm" style={{ margin: 0 }}>
                {searchQuery || selectedCategory !== 'all' || statusFilter !== 'all'
                  ? _ts('try_adjusting_your_search_criter_517bc8')
                  : _ts('no_announcements_have_been_publi_3f93b4')}
              </p>
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: '18px' }}>
              {filteredAnnouncements.map((ann) => {
                const isRead = user ? ann.readByUserIds.includes(user.id) : false;
                const canManage =
                  !isLearner &&
                  (isOrgAdmin || ann.authorId === user?.id || ann.authorName.includes(user?.lastName || 'Wilson'));

                return (
                  <div
                    key={ann.id}
                    className="card"
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'space-between',
                      background: isLearner && !isRead ? 'var(--primary-light)' : 'var(--bg-card)',
                      borderLeft:
                        ann.priority === 'urgent'
                          ? '4px solid var(--danger)'
                          : ann.status === 'scheduled'
                            ? '4px solid var(--info)'
                            : ann.status === 'draft'
                              ? '4px solid var(--warning)'
                              : isLearner && !isRead
                                ? '4px solid var(--primary)'
                                : '1px solid var(--border-subtle)',
                      position: 'relative',
                      boxShadow: 'var(--shadow-sm)',
                    }}
                  >
                    <div>
                      {/* Top Badges & Status Row */}
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                          {/* Priority badge */}
                          <span
                            className={`badge badge-${ann.priority === 'urgent' ? 'error' : ann.priority === 'important' ? 'warning' : 'primary'
                              }`}
                          >
                            {ann.priority.toUpperCase()}
                          </span>

                          {/* Category badge */}
                          <span className="badge badge-secondary" style={{ fontSize: '0.725rem' }}>
                            {ann.category}
                          </span>

                          {/* Status badge for Admin / Trainer */}
                          {!isLearner && (
                            <span
                              className={`badge badge-${ann.status === 'published'
                                  ? 'active'
                                  : ann.status === 'scheduled'
                                    ? 'info'
                                    : ann.status === 'draft'
                                      ? 'draft'
                                      : 'secondary'
                                }`}
                              style={{ textTransform: 'capitalize', fontSize: '0.7rem' }}
                            >
                              {ann.status}
                            </span>
                          )}
                        </div>

                        {/* Management Actions for Admin/Author */}
                        {canManage && (
                          <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                            <button
                              type="button"
                              className="btn-icon"
                              onClick={() => handleOpenEditModal(ann)}
                              title={_ts('edit_announcement_6a7fa9')}
                              style={{ padding: '4px', color: 'var(--text-secondary)' }}
                            >
                              <Edit2 size={15} />
                            </button>

                            {ann.status === 'draft' ? (
                              <button
                                type="button"
                                className="btn-icon"
                                onClick={() => {
                                  publishDraft(ann.id);
                                  showToast('Draft announcement published!');
                                }}
                                title={_ts('publish_draft_immediately_ea05ff')}
                                style={{ padding: '4px', color: 'var(--success)' }}
                              >
                                <Send size={15} />
                              </button>
                            ) : ann.status === 'archived' ? (
                              <button
                                type="button"
                                className="btn-icon"
                                onClick={() => {
                                  unarchiveAnnouncement(ann.id);
                                  showToast('Announcement unarchived.');
                                }}
                                title={_ts('restore_unarchive_ae04b5')}
                                style={{ padding: '4px', color: 'var(--primary)' }}
                              >
                                <RefreshCw size={15} />
                              </button>
                            ) : (
                              <button
                                type="button"
                                className="btn-icon"
                                onClick={() => {
                                  archiveAnnouncement(ann.id);
                                  showToast('Announcement archived.');
                                }}
                                title={_ts('archive_announcement_e0aa97')}
                                style={{ padding: '4px', color: 'var(--text-muted)' }}
                              >
                                <Archive size={15} />
                              </button>
                            )}

                            <button
                              type="button"
                              className="btn-icon"
                              onClick={() => {
                                setDeleteError(null);
                                setAnnouncementToDelete(ann);
                              }}
                              title={_ts('delete_announcement_49ae47')}
                              aria-label={`Delete announcement: ${ann.title}`}
                              style={{ padding: '4px', color: 'var(--danger)' }}
                            >
                              <Trash2 size={15} />
                            </button>
                          </div>
                        )}
                      </div>

                      {/* Announcement Headline */}
                      <h3
                        style={{
                          fontSize: '1.1rem',
                          fontWeight: 700,
                          marginBottom: '8px',
                          lineHeight: 1.4,
                          color: 'var(--text-main)',
                          overflowWrap: 'anywhere',
                          wordBreak: 'break-word',
                        }}
                      >
                        {ann.title}
                      </h3>

                      {/* Message Content */}
                      <p className="text-secondary text-sm" style={{ marginBottom: '16px', lineHeight: 1.55, overflowWrap: 'anywhere', wordBreak: 'break-word' }}>
                        {ann.content}
                      </p>

                      {/* Associated Assessment or Live Session Button */}
                      {ann.associatedAssessmentId && (
                        <div
                          style={{
                            padding: '8px 12px',
                            background: 'var(--bg-input)',
                            border: '1px solid var(--border-subtle)',
                            borderRadius: 'var(--radius-sm)',
                            marginBottom: '14px',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            fontSize: '0.825rem',
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <ClipboardCheck size={16} color="var(--primary)" />
                            <span>{_ts('linked_assessment_midterm_practi_790ea0')}</span>
                          </div>
                          <a
                            href={isLearner ? '/my-assessments' : '/assessments'}
                            className="btn btn-secondary btn-xs"
                          >
                            {_ts('open_quiz_rarr_bacd78')}
                          </a>
                        </div>
                      )}

                      {ann.associatedSessionId && (
                        <div
                          style={{
                            padding: '8px 12px',
                            background: 'var(--bg-input)',
                            border: '1px solid var(--border-subtle)',
                            borderRadius: 'var(--radius-sm)',
                            marginBottom: '14px',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            fontSize: '0.825rem',
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <Video size={16} color="var(--primary)" />
                            <span>{_ts('linked_lecture_live_interactive__301e22')}</span>
                          </div>
                          <a
                            href={isLearner ? '/my-sessions' : '/live-sessions'}
                            className="btn btn-secondary btn-xs"
                          >
                            {_ts('view_timetable_rarr_183b2f')}
                          </a>
                        </div>
                      )}
                    </div>

                    {/* Metadata Footer */}
                    <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '12px' }}>
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          fontSize: '0.8rem',
                          color: 'var(--text-muted)',
                          marginBottom: '8px',
                        }}
                      >
                        <span>
                          {_ts('target_f1a035')} <strong>{ann.targetAudience}</strong>
                        </span>
                        <span>
                          {ann.status === 'scheduled' && ann.scheduledAt
                            ? `Scheduled: ${new Date(ann.scheduledAt).toLocaleDateString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}`
                            : new Date(ann.publishedAt || ann.createdAt).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })}
                        </span>
                      </div>

                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                          {ann.channels.map((ch) => (
                            <span key={ch} className="badge badge-draft" style={{ fontSize: '0.7rem' }}>
                              {ch === 'in_app' ? _ts('in_app_banner_ee7099') : _ts('email_broadcast_998af8')}
                            </span>
                          ))}
                          {!isLearner && ann.deliveryStatus && (
                            <span className="text-muted text-xs" style={{ marginLeft: '4px' }}>
                              {_ts('bull_8d0ebc')} {ann.readByUserIds.length}/{ann.deliveryStatus.totalTargetRecipients} {_ts('read_ecae13')}
                            </span>
                          )}
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <span className="text-muted text-xs">{_ts('by_53e5aa')} {ann.authorName}</span>
                          {isLearner && (
                            <button
                              type="button"
                              className="btn btn-ghost btn-xs"
                              onClick={() => user && markAnnouncementRead(ann.id, user.id)}
                              style={{ fontSize: '0.75rem', color: isRead ? 'var(--text-muted)' : 'var(--primary)' }}
                            >
                              {isRead ? _ts('marked_read_952084') : _ts('mark_as_read_581116')}
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ======================================================== */}
      {/* TAB 3: ACADEMIC REMINDERS (STUDENT) / TEACHING ALERTS    */}
      {/* ======================================================== */}
      {activeTab === 'alerts' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {isFaculty ? (
            /* FACULTY TEACHING ALERTS */
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '16px' }}>
              <div className="card" style={{ borderLeft: '4px solid var(--warning)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '10px' }}>
                  <span className="badge badge-warning">{_ts('grading_sla_cfc5d1')}</span>
                  <span className="text-muted text-xs" style={{ marginLeft: 'auto' }}>
                    48h remaining
                  </span>
                </div>
                <h4 style={{ fontSize: '1.05rem', fontWeight: 700, marginBottom: '6px' }}>
                  3 Submissions Awaiting Evaluation
                </h4>
                <p className="text-secondary text-sm" style={{ marginBottom: '14px', lineHeight: 1.5 }}>
                  {_ts('advanced_react_capstone_submissi_842d99')}
                </p>
                <a href="/grading" className="btn btn-secondary btn-sm" style={{ width: 'fit-content' }}>
                  {_ts('open_grading_queue_rarr_5110a6')}
                </a>
              </div>

              <div className="card" style={{ borderLeft: '4px solid var(--primary)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '10px' }}>
                  <span className="badge badge-primary">{_ts('lecture_schedule_79c2fe')}</span>
                  <span className="text-muted text-xs" style={{ marginLeft: 'auto' }}>
                    {_ts('tomorrow_10_00_am_b94efa')}
                  </span>
                </div>
                <h4 style={{ fontSize: '1.05rem', fontWeight: 700, marginBottom: '6px' }}>
                  {_ts('live_class_state_machines_async__cf0c9b')}
                </h4>
                <p className="text-secondary text-sm" style={{ marginBottom: '14px', lineHeight: 1.5 }}>
                  {_ts('scheduled_session_for_spring_202_7dcbbd')}
                </p>
                <a href="/live-sessions" className="btn btn-secondary btn-sm" style={{ width: 'fit-content' }}>
                  {_ts('view_timetable_link_rarr_1f2c96')}
                </a>
              </div>

              <div className="card" style={{ borderLeft: '4px solid var(--danger)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '10px' }}>
                  <span className="badge badge-danger">{_ts('attendance_check_d0437c')}</span>
                  <span className="text-muted text-xs" style={{ marginLeft: 'auto' }}>
                    {_ts('action_needed_5945f0')}
                  </span>
                </div>
                <h4 style={{ fontSize: '1.05rem', fontWeight: 700, marginBottom: '6px' }}>
                  {_ts('attendance_warning_summer_2026_b_4bc1d4')}
                </h4>
                <p className="text-secondary text-sm" style={{ marginBottom: '14px', lineHeight: 1.5 }}>
                  2 learners have attendance rates below the institution 75% threshold in Cloud Infrastructure Engineering.
                </p>
                <a href="/attendance-ledger" className="btn btn-secondary btn-sm" style={{ width: 'fit-content' }}>
                  {_ts('review_batch_attendance_rarr_5fa4fe')}
                </a>
              </div>

              <div className="card" style={{ borderLeft: '4px solid var(--success)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '10px' }}>
                  <span className="badge badge-success">{_ts('milestone_e9c626')}</span>
                  <span className="text-muted text-xs" style={{ marginLeft: 'auto' }}>
                    {_ts('completed_07ca50')}
                  </span>
                </div>
                <h4 style={{ fontSize: '1.05rem', fontWeight: 700, marginBottom: '6px' }}>
                  {_ts('module_3_quiz_completion_rate_gt_03aae3')}
                </h4>
                <p className="text-secondary text-sm" style={{ marginBottom: '14px', lineHeight: 1.5 }}>
                  24 of 26 students in Spring 2026 Engineering have completed the TypeScript Architecture Quiz with an average score of 89.4%.
                </p>
                <a href="/assessments" className="btn btn-secondary btn-sm" style={{ width: 'fit-content' }}>
                  {_ts('view_assessment_results_rarr_989f78')}
                </a>
              </div>
            </div>
          ) : (
            /* STUDENT ACADEMIC REMINDERS */
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '16px' }}>
              {/* Course Invitations from Auth Store */}
              {notifications
                .filter((n) => n.category === 'course')
                .map((inv) => (
                  <div
                    key={inv.id}
                    className="card"
                    style={{
                      borderLeft: '4px solid var(--primary)',
                      background: inv.isRead ? undefined : 'var(--primary-light)',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '10px' }}>
                      <span className="badge badge-primary">{_ts('course_invitation_6c1b5d')}</span>
                      {!inv.isRead && (
                        <span className="badge badge-active" style={{ fontSize: '0.65rem' }}>
                          {_ts('new_24d459')}
                        </span>
                      )}
                      <span className="text-muted text-xs" style={{ marginLeft: 'auto' }}>
                        {new Date(inv.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                    <h4 style={{ fontSize: '1rem', fontWeight: 700, marginBottom: '6px' }}>{inv.title}</h4>
                    <p className="text-secondary text-sm" style={{ marginBottom: '12px', lineHeight: 1.5 }}>
                      {inv.message}
                    </p>
                    {inv.link && (
                      <a
                        href={inv.link}
                        onClick={() => markNotificationRead(inv.id)}
                        className="btn btn-primary btn-sm"
                        style={{ width: 'fit-content' }}
                      >
                        {_ts('view_course_details_join_rarr_3cfba6')}
                      </a>
                    )}
                  </div>
                ))}

              {notifications.filter((n) => n.category === 'course').length === 0 && (
                <div className="card" style={{ padding: '32px 20px', textAlign: 'center', gridColumn: '1 / -1', background: 'var(--bg-surface)' }}>
                  <p className="text-muted text-sm" style={{ margin: 0 }}>
                    {_ts('no_pending_course_invitations_or_3fd199')}
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ======================================================== */}
      {/* TAB 4: DELIVERY & CHANNEL LOGS (ADMIN ONLY)              */}
      {/* ======================================================== */}
      {activeTab === 'logs' && !isLearner && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <div
            style={{
              padding: '16px 20px',
              background: 'rgba(234, 179, 8, 0.08)',
              border: '1px solid rgba(234, 179, 8, 0.3)',
              borderRadius: 'var(--radius-md)',
              fontSize: '0.875rem',
              color: 'var(--text-main)',
              display: 'flex',
              alignItems: 'center',
              gap: '12px',
            }}
          >
            <AlertCircle size={20} color="var(--warning)" style={{ flexShrink: 0 }} />
            <div>
              <strong>{_ts('delivery_gateway_status_17910e')}</strong> {_ts('in_app_web_push_is_operating_liv_a55b28')} <code>{_ts('not_configured_ac1086')}</code> {_ts('in_integrations_email_notificati_2a80d8')}
            </div>
          </div>

          <div className="card">
            <h3 style={{ fontSize: '1.1rem', fontWeight: 700, marginBottom: '14px' }}>
              {_ts('broadcast_delivery_recipient_dis_85b76f')}
            </h3>
            <div className="table-container">
              <table className="table" style={{ fontSize: '0.875rem' }}>
                <thead>
                  <tr>
                    <th>{_ts('timestamp_a3d5de')}</th>
                    <th>{_ts('announcement_event_aefbdc')}</th>
                    <th>{_ts('target_audience_3190a8')}</th>
                    <th>{_ts('channel_781dc9')}</th>
                    <th>{_ts('status_ec53a8')}</th>
                    <th>{_ts('delivery_details_7207d4')}</th>
                  </tr>
                </thead>
                <tbody>
                  {announcements.map((ann) => (
                    <tr key={ann.id}>
                      <td className="text-muted text-xs">
                        {new Date(ann.publishedAt || ann.createdAt).toLocaleDateString([], {
                          month: 'short',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </td>
                      <td>
                        <div style={{ fontWeight: 600 }}>{ann.title}</div>
                        <div className="text-muted text-xs">{_ts('id_e0f0b0')} {ann.id} {_ts('bull_8d0ebc')} {ann.category}</div>
                      </td>
                      <td>
                        <span className="badge badge-secondary">{ann.targetAudience}</span>
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: '4px' }}>
                          {ann.channels.map((ch) => (
                            <span key={ch} className="badge badge-primary" style={{ textTransform: 'capitalize' }}>
                              {ch === 'in_app' ? 'In-App' : _ts('email_ce8ae9')}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td>
                        {ann.status === 'published' ? (
                          <span className="badge badge-active" style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                            <CheckCircle2 size={12} /> {_ts('delivered_67edd3')}
                          </span>
                        ) : ann.status === 'scheduled' ? (
                          <span className="badge badge-info" style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                            <Clock size={12} /> {_ts('scheduled_2b7dab')}
                          </span>
                        ) : (
                          <span className="badge badge-draft">{ann.status}</span>
                        )}
                      </td>
                      <td className="text-muted text-xs">
                        {ann.status === 'published'
                          ? `In-App: 100% delivered (${ann.readByUserIds.length} read) • Email: SendGrid Queued`
                          : ann.status === 'scheduled'
                            ? `Awaiting trigger date: ${ann.scheduledAt ? new Date(ann.scheduledAt).toLocaleDateString() : 'N/A'}`
                            : 'Draft not broadcast'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* TAB 5: TEMPLATES (ADMIN ONLY)                            */}
      {/* ======================================================== */}
      {activeTab === 'templates' && !isLearner && !isFaculty && (
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
            <h3 style={{ fontSize: '1.1rem', fontWeight: 700, margin: 0 }}>
              {_ts('automated_event_trigger_template_9dd94a')}{templates.length})
            </h3>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => alert('New trigger rule wizard (Demo mode).')}
            >
              <Plus size={14} /> {_ts('add_template_e37f4f')}
            </button>
          </div>
          <div className="table-container">
            <table className="table">
              <thead>
                <tr>
                  <th>{_ts('template_name_0c1ec8')}</th>
                  <th>{_ts('event_trigger_ca9a17')}</th>
                  <th>{_ts('default_channels_fa4634')}</th>
                  <th>{_ts('subject_line_heading_fdccc4')}</th>
                  <th>{_ts('status_ec53a8')}</th>
                  <th>{_ts('actions_06df33')}</th>
                </tr>
              </thead>
              <tbody>
                {templates.map((tpl) => (
                  <tr key={tpl.id}>
                    <td>
                      <div style={{ fontWeight: 600 }}>{tpl.name}</div>
                      <div className="text-muted text-xs">{_ts('id_e0f0b0')} {tpl.id} {_ts('bull_v_deaed7')}{tpl.version}</div>
                    </td>
                    <td>
                      <code style={{ fontSize: '0.8rem', background: 'var(--bg-input)', padding: '2px 6px', borderRadius: '4px' }}>
                        {tpl.eventTrigger}
                      </code>
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: '4px' }}>
                        {(tpl.channels || [tpl.channel || 'email']).map((ch) => (
                          <span key={ch} className="badge badge-primary" style={{ textTransform: 'capitalize' }}>
                            {ch}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td>{tpl.subject}</td>
                    <td>
                      <span className={`badge badge-${tpl.enabled ?? tpl.isEnabled ?? true ? 'active' : 'draft'}`}>
                        {tpl.enabled ?? tpl.isEnabled ?? true ? _ts('enabled_00d23a') : _ts('disabled_b9f5c7')}
                      </span>
                    </td>
                    <td>
                      <button
                        className="btn btn-secondary btn-sm"
                        onClick={() => setPreviewTemplate(tpl)}
                        style={{ display: 'flex', alignItems: 'center', gap: '4px' }}
                      >
                        <Eye size={14} /> {_ts('preview_31fde7')}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* TAB 6: CHANNEL PROVIDERS (ADMIN ONLY)                    */}
      {/* ======================================================== */}
      {activeTab === 'channels' && !isLearner && !isFaculty && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '20px' }}>
          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '12px' }}>
              <Bell size={24} color="var(--primary)" />
              <span className="badge badge-active">{_ts('active_4d3d76')}</span>
            </div>
            <h3 style={{ fontSize: '1.1rem', fontWeight: 700, marginBottom: '6px' }}>
              {_ts('in_app_notification_banners_draw_bd471c')}
            </h3>
            <p className="text-secondary text-sm" style={{ marginBottom: '16px', lineHeight: 1.5 }}>
              {_ts('instant_reactive_in_app_broadcas_7d06d6')}
            </p>
            <span className="badge badge-primary">{_ts('default_delivery_provider_63f3d0')}</span>
          </div>

          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '12px' }}>
              <Mail size={24} color="var(--warning)" />
              <span className="badge badge-warning">{_ts('not_configured_ac1086')}</span>
            </div>
            <h3 style={{ fontSize: '1.1rem', fontWeight: 700, marginBottom: '6px' }}>
              {_ts('transactional_email_sendgrid_smt_57fd4c')}
            </h3>
            <p className="text-secondary text-sm" style={{ marginBottom: '16px', lineHeight: 1.5 }}>
              {_ts('campus_mail_gateway_for_batch_ro_e21adb')}
            </p>
            <a href="/settings" className="btn btn-secondary btn-sm" style={{ width: 'fit-content' }}>
              {_ts('configure_smtp_rarr_5df4a4')}
            </a>
          </div>

          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '12px' }}>
              <MessageSquare size={24} color="var(--text-muted)" />
              <span className="badge badge-draft">{_ts('disabled_b9f5c7')}</span>
            </div>
            <h3 style={{ fontSize: '1.1rem', fontWeight: 700, marginBottom: '6px' }}>
              {_ts('sms_whatsapp_alerts_twilio_8c765b')}
            </h3>
            <p className="text-secondary text-sm" style={{ marginBottom: '16px', lineHeight: 1.5 }}>
              {_ts('emergency_campus_closures_and_pr_94019d')}
            </p>
            <button className="btn btn-secondary btn-sm" onClick={() => alert('Connect in Integrations directory.')}>
              {_ts('connect_twilio_0eba34')}
            </button>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* CREATE / EDIT ANNOUNCEMENT MODAL                         */}
      {/* ======================================================== */}
      {isFormModalOpen && (
        <div className="modal-overlay" onClick={() => setIsFormModalOpen(false)}>
          <div
            className="modal-card"
            style={{
              maxWidth: '720px',
              width: '95%',
              maxHeight: '90vh',
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden',
              padding: 0,
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div
              className="modal-header"
              style={{
                padding: '20px 24px',
                borderBottom: '1px solid var(--border-subtle)',
                background: 'var(--bg-card)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexShrink: 0,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <Megaphone size={20} style={{ color: 'var(--primary)' }} />
                <div>
                  <h3 style={{ fontSize: '1.25rem', fontWeight: 800, margin: 0, color: 'var(--text-main)' }}>
                    {editingAnnouncementId
                      ? _ts('edit_announcement_6a7fa9')
                      : isFaculty
                        ? 'Publish Course Announcement'
                        : 'Broadcast Institution Announcement'}
                  </h3>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                    {isFaculty
                      ? _ts('targeting_authorized_courses_and_52b083')
                      : _ts('institution_wide_communication_s_c2e16e')}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsFormModalOpen(false)}
                aria-label={_ts('close_modal_a20715')}
                style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: '6px' }}
              >
                <X size={20} />
              </button>
            </div>

            {/* Modal Body */}
            <div className="modal-body" style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: '24px' }}>
              {/* Preview Mode View */}
              {isPreviewActive ? (
                <div>
                  <div
                    style={{
                      padding: '12px 16px',
                      background: 'rgba(99, 102, 241, 0.08)',
                      border: '1px solid rgba(99, 102, 241, 0.25)',
                      borderRadius: 'var(--radius-md)',
                      marginBottom: '18px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                    }}
                  >
                    <span style={{ fontSize: '0.875rem', fontWeight: 600, color: 'var(--primary)' }}>
                      {_ts('live_preview_mode_how_learners_w_16f2d6')}
                    </span>
                    <button
                      type="button"
                      className="btn btn-secondary btn-xs"
                      onClick={() => setIsPreviewActive(false)}
                    >
                      {_ts('return_to_editing_cde2f3')}
                    </button>
                  </div>

                  {/* Rendered Preview Card */}
                  <div
                    className="card"
                    style={{
                      borderLeft: formPriority === 'urgent' ? '4px solid var(--danger)' : '4px solid var(--primary)',
                      background: 'var(--bg-card)',
                      boxShadow: 'var(--shadow-md)',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '10px' }}>
                      <span className={`badge badge-${formPriority === 'urgent' ? 'error' : formPriority === 'important' ? 'warning' : 'primary'}`}>
                        {formPriority.toUpperCase()}
                      </span>
                      <span className="badge badge-secondary">{formCategory}</span>
                      <span className="badge badge-active" style={{ fontSize: '0.65rem' }}>
                        {_ts('new_24d459')}
                      </span>
                    </div>

                    <h3 style={{ fontSize: '1.2rem', fontWeight: 800, marginBottom: '10px', color: 'var(--text-main)' }}>
                      {formTitle || 'Untitled Announcement Headline'}
                    </h3>

                    <p style={{ fontSize: '0.925rem', lineHeight: 1.6, color: 'var(--text-secondary)', marginBottom: '18px' }}>
                      {formContent || 'No message content provided.'}
                    </p>

                    <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '12px', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
                        <span>
                          {_ts('target_f1a035')} <strong>{formAudienceType === 'all' ? _ts('all_students_faculty_b4e902') : formAudienceType}</strong>
                        </span>
                        <span>{new Date().toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })}</span>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span>{_ts('by_53e5aa')} {user?.displayName || 'Faculty Instructor'}</span>
                        <span>{_ts('channels_in_app_banner_24bea2')}</span>
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                /* Form Fields */
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleSaveAnnouncement('published');
                  }}
                  style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}
                >
                  {/* Trainer Specific Workflow Step: Course / Cohort Selection */}
                  {isFaculty && (
                    <div
                      style={{
                        padding: '16px',
                        background: 'rgba(99, 102, 241, 0.05)',
                        border: '1px solid rgba(99, 102, 241, 0.2)',
                        borderRadius: 'var(--radius-md)',
                      }}
                    >
                      <h4 style={{ fontSize: '0.95rem', fontWeight: 700, margin: '0 0 10px 0', color: 'var(--primary)' }}>
                        {_ts('trainer_authorized_course_cohort_d3b1cf')}
                      </h4>
                      <div className="grid-2" style={{ gap: '14px' }}>
                        <div className="form-group" style={{ margin: 0 }}>
                          <label className="form-label" style={{ fontSize: '0.85rem', fontWeight: 700 }}>
                            {_ts('select_assigned_course_af161a')}
                          </label>
                          <select
                            className="form-input"
                            value={formTargetCourseId}
                            onChange={(e) => {
                              setFormTargetCourseId(e.target.value);
                              setFormAudienceType('course');
                            }}
                            style={{ fontSize: '0.875rem' }}
                          >
                            {trainerAssignedCourses.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.title} ({c.id})
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="form-group" style={{ margin: 0 }}>
                          <label className="form-label" style={{ fontSize: '0.85rem', fontWeight: 700 }}>
                            {_ts('select_assigned_cohort_optional_873462')}
                          </label>
                          <select
                            className="form-input"
                            value={formTargetCohortId}
                            onChange={(e) => {
                              setFormTargetCohortId(e.target.value);
                              if (e.target.value) setFormAudienceType('cohort');
                            }}
                            style={{ fontSize: '0.875rem' }}
                          >
                            <option value="">{_ts('all_cohorts_in_this_course_04ef4a')}</option>
                            {trainerAssignedCohorts.map((coh) => (
                              <option key={coh.id} value={coh.id}>
                                {coh.name} ({coh.code})
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      {/* Link to existing assessment or timetable */}
                      <div className="grid-2" style={{ gap: '14px', marginTop: '12px' }}>
                        <div className="form-group" style={{ margin: 0 }}>
                          <label className="form-label" style={{ fontSize: '0.825rem', color: 'var(--text-secondary)' }}>
                            {_ts('link_to_assessment_optional_auto_f00e83')}
                          </label>
                          <select
                            className="form-input"
                            value={formAssociatedAssessmentId}
                            onChange={(e) => handleSelectAssociatedAssessment(e.target.value)}
                            style={{ fontSize: '0.825rem', height: '34px' }}
                          >
                            <option value="">{_ts('none_custom_notice_e712d9')}</option>
                            {useAssessmentStore.getState().assessments.map((a) => (
                              <option key={a.id} value={a.id}>
                                {a.title} ({a.duration || 45} {_ts('mins_70d276')}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="form-group" style={{ margin: 0 }}>
                          <label className="form-label" style={{ fontSize: '0.825rem', color: 'var(--text-secondary)' }}>
                            {_ts('link_to_timetable_session_option_eb81ad')}
                          </label>
                          <select
                            className="form-input"
                            value={formAssociatedSessionId}
                            onChange={(e) => handleSelectAssociatedSession(e.target.value)}
                            style={{ fontSize: '0.825rem', height: '34px' }}
                          >
                            <option value="">{_ts('none_custom_notice_e712d9')}</option>
                            {useLiveSessionStore.getState().sessions.map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.title} ({s.date || 'Upcoming'})
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Announcement Title */}
                  <div className="form-group">
                    <label className="form-label" style={{ fontSize: '0.925rem', fontWeight: 700, marginBottom: '6px' }}>
                      {_ts('announcement_title_headline_6c8538')} <span style={{ color: 'var(--danger)' }}>*</span>
                    </label>
                    <input
                      type="text"
                      required
                      className="form-input"
                      placeholder={
                        isFaculty
                          ? _ts('e_g_lab_session_4_extension_asyn_2981f3')
                          : _ts('e_g_fall_semester_2026_midterm_e_3fde9d')
                      }
                      value={formTitle}
                      onChange={(e) => setFormTitle(e.target.value)}
                      style={{ fontSize: '0.95rem', padding: '10px 14px' }}
                    />
                  </div>

                  {/* Category & Priority Grid */}
                  <div className="grid-2" style={{ gap: '16px' }}>
                    <div className="form-group">
                      <label className="form-label" style={{ fontSize: '0.925rem', fontWeight: 700, marginBottom: '6px' }}>
                        {_ts('announcement_category_941322')} <span style={{ color: 'var(--danger)' }}>*</span>
                      </label>
                      <select
                        className="form-input"
                        value={formCategory}
                        onChange={(e) => setFormCategory(e.target.value as any)}
                        style={{ fontSize: '0.925rem', padding: '10px 14px' }}
                      >
                        {isFaculty ? (
                          <>
                            <option value="Course Updates">{_ts('course_updates_7f49d0')}</option>
                            <option value="Quiz & Assessment Notices">{_ts('quiz_assessment_notices_8391ff')}</option>
                            <option value="Assignment Deadlines">{_ts('assignment_deadlines_c5aca5')}</option>
                            <option value="Live Class Reminders">{_ts('live_class_reminders_bb50c7')}</option>
                            <option value="Learning Material Updates">{_ts('learning_material_updates_7b88d5')}</option>
                            <option value="Schedule Changes">{_ts('schedule_changes_f975e1')}</option>
                          </>
                        ) : (
                          <>
                            <option value="General">{_ts('general_0db377')}</option>
                            <option value="Academic">{_ts('academic_9e1c63')}</option>
                            <option value="Examination">{_ts('examination_c576c6')}</option>
                            <option value="Holiday">{_ts('holiday_84b834')}</option>
                            <option value="Urgent">{_ts('urgent_270856')}</option>
                            <option value="Maintenance">{_ts('maintenance_10d0de')}</option>
                          </>
                        )}
                      </select>
                    </div>

                    <div className="form-group">
                      <label className="form-label" style={{ fontSize: '0.925rem', fontWeight: 700, marginBottom: '6px' }}>
                        {_ts('priority_level_abb3b3')} <span style={{ color: 'var(--danger)' }}>*</span>
                      </label>
                      <select
                        className="form-input"
                        value={formPriority}
                        onChange={(e) => setFormPriority(e.target.value as any)}
                        style={{ fontSize: '0.925rem', padding: '10px 14px' }}
                      >
                        <option value="normal">{_ts('normal_informational_fa3a84')}</option>
                        <option value="important">{_ts('important_action_recommended_4fbb73')}</option>
                        <option value="urgent">{_ts('urgent_immediate_attention_requi_b5a495')}</option>
                      </select>
                    </div>
                  </div>

                  {/* Admin Specific Audience Target Selection */}
                  {!isFaculty && (
                    <div
                      style={{
                        padding: '16px',
                        background: 'var(--bg-input)',
                        border: '1px solid var(--border-subtle)',
                        borderRadius: 'var(--radius-md)',
                      }}
                    >
                      <label className="form-label" style={{ fontSize: '0.925rem', fontWeight: 700, marginBottom: '8px' }}>
                        {_ts('target_audience_reach_895f75')} <span style={{ color: 'var(--danger)' }}>*</span>
                      </label>
                      <div className="grid-2" style={{ gap: '14px' }}>
                        <select
                          className="form-input"
                          value={formAudienceType}
                          onChange={(e) => setFormAudienceType(e.target.value as any)}
                          style={{ fontSize: '0.9rem' }}
                        >
                          <option value="all">{_ts('all_students_faculty_institution_f4e80f')}</option>
                          <option value="students">{_ts('all_enrolled_students_only_aeefc6')}</option>
                          <option value="faculty">{_ts('all_faculty_staff_only_ebf490')}</option>
                          <option value="department">{_ts('target_specific_department_1dca70')}</option>
                          <option value="course">{_ts('target_specific_course_e05c4a')}</option>
                          <option value="cohort">{_ts('target_specific_cohort_batch_414c51')}</option>
                        </select>

                        {/* Department Selector */}
                        {formAudienceType === 'department' && (
                          <select
                            className="form-input"
                            value={formTargetDepartmentId}
                            onChange={(e) => setFormTargetDepartmentId(e.target.value)}
                            style={{ fontSize: '0.9rem' }}
                          >
                            {useDepartmentStore.getState().departments.map((dept) => (
                              <option key={dept.id} value={dept.id}>
                                {dept.name}
                              </option>
                            ))}
                          </select>
                        )}

                        {/* Course Selector */}
                        {formAudienceType === 'course' && (
                          <select
                            className="form-input"
                            value={formTargetCourseId}
                            onChange={(e) => setFormTargetCourseId(e.target.value)}
                            style={{ fontSize: '0.9rem' }}
                          >
                            {courses.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.title}
                              </option>
                            ))}
                          </select>
                        )}

                        {/* Cohort Selector */}
                        {formAudienceType === 'cohort' && (
                          <select
                            className="form-input"
                            value={formTargetCohortId}
                            onChange={(e) => setFormTargetCohortId(e.target.value)}
                            style={{ fontSize: '0.9rem' }}
                          >
                            {cohorts.map((coh) => (
                              <option key={coh.id} value={coh.id}>
                                {coh.name} ({coh.code})
                              </option>
                            ))}
                          </select>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Message Content Textarea */}
                  <div className="form-group">
                    <label className="form-label" style={{ fontSize: '0.925rem', fontWeight: 700, marginBottom: '6px' }}>
                      {_ts('announcement_message_content_cb129b')} <span style={{ color: 'var(--danger)' }}>*</span>
                    </label>
                    <textarea
                      rows={4}
                      required
                      className="form-textarea"
                      placeholder={_ts('enter_detailed_announcements_sch_20e2bf')}
                      value={formContent}
                      onChange={(e) => setFormContent(e.target.value)}
                      style={{ fontSize: '0.925rem', padding: '10px 14px', lineHeight: 1.55 }}
                    />
                  </div>

                  {/* Scheduling & Expiry Controls */}
                  <div
                    style={{
                      padding: '16px',
                      background: 'var(--bg-card)',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: 'var(--radius-md)',
                    }}
                  >
                    <div style={{ display: 'flex', gap: '20px', marginBottom: '12px', alignItems: 'center' }}>
                      <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '0.9rem', fontWeight: 600 }}>
                        <input
                          type="radio"
                          name="timingType"
                          checked={formTimingType === 'now'}
                          onChange={() => setFormTimingType('now')}
                          style={{ accentColor: 'var(--primary)' }}
                        />
                        {_ts('publish_immediately_6fa7c0')}
                      </label>

                      <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '0.9rem', fontWeight: 600 }}>
                        <input
                          type="radio"
                          name="timingType"
                          checked={formTimingType === 'scheduled'}
                          onChange={() => setFormTimingType('scheduled')}
                          style={{ accentColor: 'var(--primary)' }}
                        />
                        {_ts('schedule_for_future_date_77dda4')}
                      </label>
                    </div>

                    <div className="grid-2" style={{ gap: '14px' }}>
                      {formTimingType === 'scheduled' && (
                        <div className="form-group" style={{ margin: 0 }}>
                          <label className="form-label" style={{ fontSize: '0.85rem' }}>
                            {_ts('scheduled_publication_time_976eac')} <span style={{ color: 'var(--danger)' }}>*</span>
                          </label>
                          <input
                            type="datetime-local"
                            className="form-input"
                            value={formScheduledDate}
                            onChange={(e) => setFormScheduledDate(e.target.value)}
                            style={{ fontSize: '0.875rem' }}
                          />
                        </div>
                      )}

                      <div className="form-group" style={{ margin: 0 }}>
                        <label className="form-label" style={{ fontSize: '0.85rem' }}>
                          {_ts('optional_expiry_date_e91eaf')}
                        </label>
                        <input
                          type="date"
                          className="form-input"
                          value={formExpiryDate}
                          onChange={(e) => setFormExpiryDate(e.target.value)}
                          style={{ fontSize: '0.875rem' }}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Delivery Channels Checklist */}
                  <div className="form-group">
                    <label className="form-label" style={{ fontSize: '0.925rem', fontWeight: 700, marginBottom: '6px' }}>
                      {_ts('delivery_channels_13563c')}
                    </label>
                    <div style={{ display: 'flex', gap: '24px', alignItems: 'center' }}>
                      <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '0.875rem' }}>
                        <input
                          type="checkbox"
                          checked={formInApp}
                          onChange={(e) => setFormInApp(e.target.checked)}
                          style={{ width: '18px', height: '18px', accentColor: 'var(--primary)' }}
                        />
                        <span>{_ts('in_app_notification_banner_drawe_148d1f')}</span>
                      </label>

                      <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '0.875rem' }}>
                        <input
                          type="checkbox"
                          checked={formEmail}
                          onChange={(e) => setFormEmail(e.target.checked)}
                          style={{ width: '18px', height: '18px', accentColor: 'var(--primary)' }}
                        />
                        <span>{_ts('email_broadcast_sendgrid_queue_9ff92a')}</span>
                      </label>
                    </div>
                    {formEmail && (
                      <span style={{ fontSize: '0.78rem', color: 'var(--warning)', marginTop: '4px', display: 'block' }}>
                        {_ts('note_sendgrid_smtp_mail_gateway__2655e2')}
                      </span>
                    )}
                  </div>
                </form>
              )}
            </div>

            {/* Modal Footer Controls */}
            <div
              className="modal-footer"
              style={{
                padding: '16px 24px',
                borderTop: '1px solid var(--border-subtle)',
                background: 'var(--bg-card)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexShrink: 0,
              }}
            >
              <div>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setIsPreviewActive(!isPreviewActive)}
                  style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
                >
                  <Eye size={15} /> {isPreviewActive ? _ts('exit_preview_f935b6') : _ts('preview_31fde7')}
                </button>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setIsFormModalOpen(false)}
                >
                  {_ts('cancel_ea4788')}
                </button>

                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => handleSaveAnnouncement('draft')}
                >
                  {_ts('save_as_draft_ca87ba')}
                </button>

                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => handleSaveAnnouncement('published')}
                  style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 700 }}
                >
                  <Send size={15} />
                  {formTimingType === 'scheduled' ? _ts('schedule_announcement_816840') : _ts('publish_announcement_80b360')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Template Preview Modal (Admin) */}
      {previewTemplate && (
        <div className="modal-overlay" onClick={() => setPreviewTemplate(null)}>
          <div className="modal-card" style={{ maxWidth: '600px' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 style={{ fontSize: '1rem', margin: 0, fontWeight: 700 }}>
                {_ts('template_preview_d1f827')} {previewTemplate.name}
              </h3>
              <button onClick={() => setPreviewTemplate(null)} style={{ color: 'var(--text-muted)', background: 'none', border: 'none', cursor: 'pointer' }}>
                <X size={20} />
              </button>
            </div>
            <div className="modal-body">
              <div style={{ background: 'var(--bg-input)', padding: '16px', borderRadius: 'var(--radius-md)', marginBottom: '16px' }}>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '4px' }}>{_ts('subject_preview_7d136a')}</div>
                <div style={{ fontWeight: 700, fontSize: '0.95rem', color: 'var(--text-main)' }}>{previewTemplate.subject}</div>
              </div>
              <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border-subtle)', padding: '20px', borderRadius: 'var(--radius-md)' }}>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '8px' }}>{_ts('rendered_body_content_d01bac')}</div>
                <p style={{ fontSize: '0.875rem', lineHeight: 1.6, margin: 0 }}>
                  {(previewTemplate.bodyTemplate || previewTemplate.body || '')
                    .replace('{{userName}}', user?.displayName || 'Alex Thompson')
                    .replace('{{courseTitle}}', 'Fullstack React Architecture')}
                </p>
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn btn-secondary btn-sm" onClick={() => setPreviewTemplate(null)}>
                {_ts('close_preview_33321f')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CUSTOM ACCESSIBLE DELETE ANNOUNCEMENT CONFIRMATION MODAL */}
      {announcementToDelete && (
        <div
          className="modal-overlay"
          onClick={() => {
            if (!isDeleting) {
              setAnnouncementToDelete(null);
              setDeleteError(null);
            }
          }}
          style={{ zIndex: 110 }}
        >
          <div
            className="modal-card"
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-announcement-title"
            aria-describedby="delete-announcement-description"
            style={{
              maxWidth: '480px',
              border: '1px solid rgba(239, 68, 68, 0.3)',
              boxShadow: '0 20px 40px -10px rgba(0, 0, 0, 0.4)',
              overflow: 'hidden',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div
              className="modal-header"
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '18px 22px',
                borderBottom: '1px solid var(--border-subtle)',
                background: 'var(--bg-surface)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div
                  style={{
                    width: '38px',
                    height: '38px',
                    borderRadius: '10px',
                    background: 'rgba(239, 68, 68, 0.12)',
                    border: '1px solid rgba(239, 68, 68, 0.25)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: 'var(--danger)',
                    flexShrink: 0,
                  }}
                >
                  <Trash2 size={18} />
                </div>
                <div>
                  <h3
                    id="delete-announcement-title"
                    style={{
                      fontSize: '1.1rem',
                      fontWeight: 700,
                      margin: 0,
                      color: 'var(--text-main)',
                      letterSpacing: '-0.01em',
                    }}
                  >
                    {_ts('delete_announcement_61f41e')}
                  </h3>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                    {_ts('permanent_removal_confirmation_b0ce7d')}
                  </div>
                </div>
              </div>

              <button
                type="button"
                className="btn-icon"
                onClick={() => {
                  if (!isDeleting) {
                    setAnnouncementToDelete(null);
                    setDeleteError(null);
                  }
                }}
                disabled={isDeleting}
                aria-label={_ts('close_dialog_3c62b9')}
                style={{
                  color: 'var(--text-muted)',
                  cursor: isDeleting ? 'not-allowed' : 'pointer',
                  opacity: isDeleting ? 0.5 : 1,
                  padding: '6px',
                }}
              >
                <X size={18} />
              </button>
            </div>

            {/* Modal Body */}
            <div
              className="modal-body"
              style={{
                padding: '22px',
                display: 'flex',
                flexDirection: 'column',
                gap: '16px',
                background: 'var(--bg-card)',
              }}
            >
              <p
                id="delete-announcement-description"
                style={{
                  margin: 0,
                  fontSize: '0.92rem',
                  lineHeight: 1.55,
                  color: 'var(--text-main)',
                }}
              >
                {_ts('are_you_sure_you_want_to_delete_05fd7d')}{' '}
                <strong style={{ color: 'var(--text-main)', wordBreak: 'break-word' }}>
                  "{announcementToDelete.title}"
                </strong>
                {_ts('this_action_cannot_be_undone_784db3')}
              </p>

              {/* Subtle Warning Indicator */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: '10px',
                  padding: '12px 14px',
                  borderRadius: 'var(--radius-md)',
                  background: 'rgba(245, 158, 11, 0.08)',
                  border: '1px solid rgba(245, 158, 11, 0.25)',
                  fontSize: '0.82rem',
                  color: '#d97706',
                  lineHeight: 1.45,
                }}
              >
                <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: '2px' }} />
                <span>
                  {_ts('this_will_permanently_remove_thi_0db1fa')}
                </span>
              </div>

              {/* Error Alert (if any) */}
              {deleteError && (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: '10px',
                    padding: '12px 14px',
                    borderRadius: 'var(--radius-md)',
                    background: 'rgba(239, 68, 68, 0.1)',
                    border: '1px solid rgba(239, 68, 68, 0.3)',
                    color: 'var(--danger)',
                    fontSize: '0.82rem',
                    lineHeight: 1.45,
                  }}
                  role="alert"
                >
                  <AlertCircle size={16} style={{ flexShrink: 0, marginTop: '2px' }} />
                  <span>{deleteError}</span>
                </div>
              )}
            </div>

            {/* Modal Footer Controls */}
            <div
              className="modal-footer"
              style={{
                padding: '16px 22px',
                borderTop: '1px solid var(--border-subtle)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'flex-end',
                gap: '12px',
                background: 'var(--bg-surface)',
              }}
            >
              <button
                ref={cancelDeleteBtnRef}
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  if (!isDeleting) {
                    setAnnouncementToDelete(null);
                    setDeleteError(null);
                  }
                }}
                disabled={isDeleting}
                style={{
                  padding: '8px 16px',
                  fontSize: '0.875rem',
                  fontWeight: 600,
                  cursor: isDeleting ? 'not-allowed' : 'pointer',
                  opacity: isDeleting ? 0.6 : 1,
                }}
              >
                {_ts('cancel_ea4788')}
              </button>

              <button
                type="button"
                className="btn"
                onClick={handleConfirmDelete}
                disabled={isDeleting}
                style={{
                  background: 'var(--danger)',
                  borderColor: 'var(--danger)',
                  color: '#ffffff',
                  padding: '8px 18px',
                  fontSize: '0.875rem',
                  fontWeight: 600,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '8px',
                  boxShadow: '0 2px 8px rgba(239, 68, 68, 0.25)',
                  cursor: isDeleting ? 'not-allowed' : 'pointer',
                  opacity: isDeleting ? 0.75 : 1,
                  transition: 'all 0.15s ease',
                }}
              >
                {isDeleting ? (
                  <>
                    <RefreshCw size={15} className="spin" />
                    <span>Deleting...</span>
                  </>
                ) : (
                  <>
                    <Trash2 size={15} />
                    <span>{_ts('delete_announcement_49ae47')}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export const NotificationsCenterPage: React.FC = () => {
  const user = useAuthStore((state) => state.user);
  const isLearner = user?.activeRole === 'student' || user?.activeRole === 'learner' || user?.activeRole === 'guest';
  return isLearner ? <StudentNotificationsInbox /> : <NotificationsManagementPage />;
};
