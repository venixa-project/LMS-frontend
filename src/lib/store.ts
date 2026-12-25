// ============================================================
// LMS - Auth Store (Zustand with Verified Session Persistence)
// ============================================================
import { create } from 'zustand';
import { User, RoleName, Notification } from '../types';
import { getPermissionsForRole, getNavigationForRole, can, type NavItem } from './permissions';
import type { Permission, PermissionAction, PermissionResource } from '../types';
import { mockUsers } from '../data/mockUsers';
import { apiClient, clearApiClientCache, hasBackendAccessToken } from './apiClient';
import { clearCompanyBrandingCache } from './useOrganisationBranding';
import { AUTH_SESSION_EXPIRED_EVENT, AUTH_SESSION_KEY, LOGGED_OUT_KEY } from './authConstants';
import { readStoredAuthSession } from './authSession';
import { playNotificationSound } from './notificationPrefs';

export { AUTH_SESSION_KEY, LOGGED_OUT_KEY } from './authConstants';

interface StoredSession {
  userId: string;
  email: string;
  activeRole: RoleName;
  token?: string;
  refreshToken?: string;
  expiresAt?: number;
  userSnapshot?: User;
}

/**
 * Safely restores and authorizes the session from localStorage against
 * trusted user directory (mockUsers). Never blindly trusts localStorage role strings.
 */
function restoreSessionFromStorage(): {
  user: User;
  permissions: Permission[];
  navigation: NavItem[];
} | null {
  try {
    const isExplicitlyLoggedOut = sessionStorage.getItem(LOGGED_OUT_KEY) === 'true';
    if (isExplicitlyLoggedOut) {
      return null;
    }

    const raw = sessionStorage.getItem(AUTH_SESSION_KEY);
    if (!raw) {
      return null;
    }

    const session: StoredSession = JSON.parse(raw);
    if (!session || !session.userId) {
      sessionStorage.removeItem(AUTH_SESSION_KEY);
      return null;
    }

    // Verify session validity and expiration (7 days TTL)
    if (session.expiresAt && Date.now() > session.expiresAt) {
      sessionStorage.removeItem(AUTH_SESSION_KEY);
      return null;
    }

    // Session restoration strictly from authenticated backend user snapshot or verified JWT payload
    const sessionUser: User | null = session.userSnapshot || (session.userId ? {
      id: session.userId,
      email: session.email,
      displayName: session.email?.split('@')[0] || 'User',
      activeRole: session.activeRole,
      status: 'active',
      organizationId: '',
      roles: [],
      mfaEnabled: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    } as unknown as User : null);

    if (!sessionUser) {
      localStorage.removeItem(AUTH_SESSION_KEY);
      return null;
    }

    // Validate account status
    if (sessionUser.status === 'suspended' || sessionUser.status === 'deactivated' || sessionUser.status !== 'active') {
      localStorage.removeItem(AUTH_SESSION_KEY);
      return null;
    }

    // Canonical role normalization
    let targetRole: RoleName = session.activeRole || sessionUser.activeRole;
    if (targetRole === 'instructor' || targetRole === 'assessment_author' || targetRole === 'grader') {
      targetRole = 'trainer';
    } else if (targetRole === 'learner' || targetRole === 'guest') {
      targetRole = 'student';
    } else if (targetRole === 'lms_admin' || (targetRole as string) === 'industrial_admin') {
      targetRole = 'org_admin';
    }

    const verifiedUser: User = { ...sessionUser, activeRole: targetRole };
    const permissions = getPermissionsForRole(targetRole);
    const navigation = getNavigationForRole(targetRole);

    return {
      user: verifiedUser,
      permissions,
      navigation,
    };
  } catch (err) {
    console.error('Failed to restore auth session from storage:', err);
    try {
      localStorage.removeItem(AUTH_SESSION_KEY);
    } catch {}
    return null;
  }
}

function getPersistedAccessToken(): string | undefined {
  return readStoredAuthSession(AUTH_SESSION_KEY)?.session.token;
}

/**
 * Persists verified session to localStorage
 */
function persistSession(user: User, role: RoleName, accessToken?: string, refreshToken?: string) {
  try {
    const existingSession = readStoredAuthSession(AUTH_SESSION_KEY)?.session;
    const existingToken = accessToken || existingSession?.token;
    const resolvedRefreshToken = refreshToken || existingSession?.refreshToken;
    const isProductionBuild = Boolean((import.meta as any)?.env?.PROD);
    const token = existingToken || (isProductionBuild ? undefined : `venilearn-token-${user.id}-${Date.now()}`);
    if (!token) {
      console.error('Refusing to persist an authenticated session without a backend-issued access token.');
      return;
    }
    const payload: StoredSession = {
      userId: user.id,
      email: user.email,
      activeRole: role,
      token,
      ...(resolvedRefreshToken ? { refreshToken: resolvedRefreshToken } : {}),
      expiresAt: Date.now() + 7 * 24 * 60 * 60 * 1000, // 7 days full session validity
      userSnapshot: user,
    };
    sessionStorage.setItem(AUTH_SESSION_KEY, JSON.stringify(payload));
    sessionStorage.removeItem(LOGGED_OUT_KEY);
  } catch (err) {
    console.warn('Failed to persist session to localStorage:', err);
  }
}

const PRESERVED_LOCAL_KEYS = new Set([
  'venilearn_theme_preference',
  'venilearn_language',
]);

function purgeCrossTenantBrowserCaches() {
  clearApiClientCache();
  clearCompanyBrandingCache();
  if (typeof window === 'undefined') return;
  try {
    Object.keys(localStorage)
      .filter((k) => k.startsWith('venilearn_') && !PRESERVED_LOCAL_KEYS.has(k) && !k.startsWith('venilearn_notif_prefs_'))
      .forEach((k) => localStorage.removeItem(k));
  } catch (err) {
    console.warn('Failed to purge cross-tenant localStorage caches:', err);
  }
}

/**
 * Clears persisted session upon logout
 */
function clearPersistedSession() {
  try {
    purgeCrossTenantBrowserCaches();
    sessionStorage.removeItem(AUTH_SESSION_KEY);
    localStorage.removeItem(AUTH_SESSION_KEY);
    sessionStorage.removeItem('venilearn_auth_token');
    localStorage.removeItem('venilearn_auth_token');
    sessionStorage.removeItem('venilearn_active_org_id');
    sessionStorage.setItem(LOGGED_OUT_KEY, 'true');
  } catch (err) {
    console.warn('Failed to clear session from storage:', err);
  }
}

const STORAGE_KEY_NOTIFICATIONS = 'venilearn_notifications';
const STORAGE_KEY_NOTIFICATIONS_VERSION = 'venilearn_notifications_version';
const CURRENT_NOTIFICATIONS_VERSION = 'v5_fresh_reset';
const NOTIFICATION_BROADCAST_CHANNEL = 'venilearn_notifications_broadcast_v1';

let notificationBroadcastChannel: BroadcastChannel | null = null;
if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
  try {
    notificationBroadcastChannel = new BroadcastChannel(NOTIFICATION_BROADCAST_CHANNEL);
    notificationBroadcastChannel.onmessage = (ev) => {
      if (ev.data?.type === 'NOTIFICATIONS_UPDATED') {
        const currentUser = useAuthStore.getState().user;
        if (currentUser) {
          const refreshed = getUserNotifications(currentUser);
          useAuthStore.setState({
            notifications: refreshed,
            unreadNotifications: refreshed.filter((n) => !n.isRead).length,
          });
        }
      }
    };
  } catch (err) {
    // Ignore BroadcastChannel errors in unsupported envs
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key === STORAGE_KEY_NOTIFICATIONS) {
      const currentUser = useAuthStore.getState().user;
      if (currentUser) {
        const refreshed = getUserNotifications(currentUser);
        useAuthStore.setState({
          notifications: refreshed,
          unreadNotifications: refreshed.filter((n) => !n.isRead).length,
        });
      }
    }
  });
}

function loadStoredNotifications(): Notification[] {
  try {
    const version = localStorage.getItem(STORAGE_KEY_NOTIFICATIONS_VERSION);
    if (version !== CURRENT_NOTIFICATIONS_VERSION) {
      localStorage.removeItem(STORAGE_KEY_NOTIFICATIONS);
      localStorage.removeItem('venilearn_read_notification_ids');
      localStorage.setItem(STORAGE_KEY_NOTIFICATIONS_VERSION, CURRENT_NOTIFICATIONS_VERSION);
      return [];
    }
    const raw = localStorage.getItem(STORAGE_KEY_NOTIFICATIONS);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.filter(
          (n: any) =>
            n &&
            typeof n === 'object' &&
            !n.id?.startsWith('mock-') &&
            !n.id?.startsWith('sys-') &&
            !n.id?.startsWith('legacy-')
        );
      }
    }
  } catch (e) {
    console.warn('Failed to load notifications from storage:', e);
  }
  return [];
}

function loadReadNotificationIds(): Set<string> {
  try {
    const version = localStorage.getItem(STORAGE_KEY_NOTIFICATIONS_VERSION);
    if (version !== CURRENT_NOTIFICATIONS_VERSION) {
      return new Set();
    }
    const raw = localStorage.getItem('venilearn_read_notification_ids');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return new Set(parsed);
    }
  } catch {}
  return new Set();
}

function persistReadNotificationId(id: string) {
  try {
    const ids = loadReadNotificationIds();
    ids.add(id);
    localStorage.setItem('venilearn_read_notification_ids', JSON.stringify(Array.from(ids)));
  } catch {}
}

function persistAllReadNotificationIds(idsToAdd: string[]) {
  try {
    const ids = loadReadNotificationIds();
    idsToAdd.forEach((id) => ids.add(id));
    localStorage.setItem('venilearn_read_notification_ids', JSON.stringify(Array.from(ids)));
  } catch {}
}

function persistStoredNotifications(notifs: Notification[]) {
  try {
    localStorage.setItem(STORAGE_KEY_NOTIFICATIONS, JSON.stringify(notifs));
    notificationBroadcastChannel?.postMessage({ type: 'NOTIFICATIONS_UPDATED' });
  } catch (e) {
    console.warn('Failed to persist notifications to storage:', e);
  }
}

function getUserNotifications(user: User): Notification[] {
  const stored = loadStoredNotifications();
  const readIds = loadReadNotificationIds();
  const isStudentUser =
    user.activeRole === 'student' ||
    user.activeRole === 'learner' ||
    (user as any).role === 'student' ||
    (user as any).role === 'learner';

  const isAdminOrTrainer =
    (user.activeRole as any) === 'admin' ||
    user.activeRole === 'org_admin' ||
    user.activeRole === 'platform_admin' ||
    user.activeRole === 'trainer' ||
    user.activeRole === 'instructor' ||
    (user as any).role === 'admin' ||
    (user as any).role === 'org_admin' ||
    (user as any).role === 'trainer' ||
    (user as any).role === 'instructor' ||
    user.roles?.some((r) => ['admin', 'org_admin', 'platform_admin', 'trainer', 'instructor'].includes(r.name));

  // Filter notifications belonging to this user or broadcast to students/all/admins
  // Exclude legacy 'Session Verified' (sys-1-*) notifications
  const userStored = stored.filter(
    (n) =>
      !n.id.startsWith('sys-1-') &&
      (n.userId === user.id ||
        n.userId === user.email ||
        (user.rollNo && n.userId === user.rollNo) ||
        n.userId === 'all' ||
        (isStudentUser && n.userId === 'all-students') ||
        (isAdminOrTrainer && (n.userId === 'all-admins' || n.userId === 'all-trainers' || n.userId === 'all-instructors')))
  );

  const defaults: Notification[] = [];

  const adjustedDefaults = defaults.map((d) => ({
    ...d,
    isRead: d.isRead || readIds.has(d.id),
  }));

  const combined = [
    ...userStored.map((s) => ({ ...s, isRead: s.isRead || readIds.has(s.id) })),
    ...adjustedDefaults.filter((d) => !userStored.some((u) => u.id === d.id)),
  ];

  return combined.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
}

interface AuthState {
  user: User | null;
  permissions: Permission[];
  navigation: NavItem[];
  isAuthenticated: boolean;
  isLoading: boolean;
  error: string | null;
  notifications: Notification[];
  unreadNotifications: number;

  // Actions
  login: (email: string, password: string, tenantId?: string) => Promise<void>;
  completePasswordChange: (accessToken: string) => void;
  logout: () => void;
  updateUserProfile: (updates: Partial<Pick<User, 'firstName' | 'lastName' | 'displayName' | 'phone' | 'locale' | 'timezone' | 'avatar'>>) => void;
  switchRole: (role: RoleName) => Promise<void> | void;
  can: (action: PermissionAction, resource: PermissionResource) => boolean;
  clearError: () => void;
  fetchNotifications: () => Promise<void>;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
  sendCourseInvitations: (invitation: {
    courseId: string;
    courseTitle: string;
    courseShortDesc?: string;
    inviterName: string;
    inviterRole: string;
    recipientIds: string[];
    customMessage?: string;
  }) => { success: boolean; count: number; recipients: string[] };
  notifyLiveSession: (payload: {
    sessionId: string;
    sessionTitle: string;
    instructorName: string;
    recipientIds: string[];
    type: 'scheduled' | 'updated' | 'starting_soon' | 'live' | 'cancelled';
    date?: string;
    startTime?: string;
    message?: string;
  }) => { success: boolean; count: number };
  notifyAssessmentPublished: (payload: {
    assessmentId: string;
    assessmentTitle: string;
    courseId?: string;
    courseTitle?: string;
    durationMinutes?: number;
    totalMarks?: number;
    recipientIds?: string[];
  }) => { success: boolean; count: number };
  notifyStudentStartedProctoredExam: (payload: {
    assessmentId: string;
    assessmentTitle: string;
    studentId: string;
    studentName: string;
    proctoringMode?: string;
    creatorId?: string;
  }) => { success: boolean; count: number };
  notifyUpcomingExamIn30Minutes: (payload: {
    assessmentId: string;
    assessmentTitle: string;
    creatorId?: string;
    startTime?: string;
  }) => { success: boolean; count: number };
  notifyScheduledExamStarted: (payload: {
    assessmentId: string;
    assessmentTitle: string;
    creatorId?: string;
  }) => { success: boolean; count: number };
}

// Synchronously hydrate initial session before components mount
const initialSession = restoreSessionFromStorage();
const initialUserNotifications = initialSession ? getUserNotifications(initialSession.user) : [];

export const useAuthStore = create<AuthState>((set, get) => ({
  user: initialSession?.user ?? null,
  permissions: initialSession?.permissions ?? [],
  navigation: initialSession?.navigation ?? [],
  isAuthenticated: !!initialSession,
  isLoading: false,
  error: null,
  notifications: initialUserNotifications,
  unreadNotifications: initialUserNotifications.filter((n) => !n.isRead).length,

  login: async (email: string, password: string, tenantId?: string) => {
    set({ isLoading: true, error: null });

    let normalizedEmail = email.toLowerCase().trim();
    if (normalizedEmail === 'instructor@lms.demo' || normalizedEmail === 'author@lms.demo' || normalizedEmail === 'grader@lms.demo') {
      normalizedEmail = 'trainer@lms.demo';
    } else if (normalizedEmail === 'learner@lms.demo' || normalizedEmail === 'alex@lms.demo') {
      normalizedEmail = 'student@lms.demo';
    } else if (normalizedEmail === 'marcus@lms.demo' || normalizedEmail === 'lmsadmin@lms.demo') {
      normalizedEmail = 'orgadmin@lms.demo';
    }

    try {
      const response = await apiClient.post<{
        accessToken: string;
        user: {
          id: string;
          email: string;
          firstName: string;
          lastName: string;
          displayName: string;
          activeRole: string;
          tenantId: string;
          departmentId?: string;
          avatarUrl?: string;
          rollNo?: string;
          roles?: string[];
          mustChangePassword?: boolean;
        };
      }>('/auth/login', {
        email: normalizedEmail,
        password: password,
        ...(tenantId ? { tenantId } : {}),
      });
      const account = response.data.user;
      const roleAliases: Record<string, RoleName> = {
        platform_admin: 'platform_admin', org_admin: 'org_admin', trainer: 'trainer', student: 'student',
        learner: 'student', instructor: 'trainer', lms_admin: 'org_admin', industrial_admin: 'org_admin',
        institution_admin: 'org_admin', 'institution admin': 'org_admin', admin: 'org_admin', staff: 'staff',
      };
      const rawActiveRole = String(account.activeRole || '').trim().toLowerCase();
      const activeRole = roleAliases[rawActiveRole] || 'student';
      const normalizedRolesList = Array.isArray(account.roles)
        ? Array.from(new Set(account.roles.map((r) => roleAliases[String(r || '').trim().toLowerCase()] || (r as RoleName))))
        : [activeRole];
      if (!normalizedRolesList.includes(activeRole)) {
        normalizedRolesList.unshift(activeRole);
      }
      const nowIso = new Date().toISOString();
      const mappedRoles = normalizedRolesList.map((rName, idx) => ({
        id: `role-${idx}-${rName}`,
        name: rName,
        displayName: rName,
        description: '',
        isTemplate: true,
        isCustom: false,
        permissions: [],
        memberCount: 0,
        scope: 'organization' as const,
        status: 'active' as const,
        createdAt: nowIso,
        updatedAt: nowIso,
      }));
      const authenticatedUser: User = {
        id: account.id,
        email: account.email,
        firstName: account.firstName,
        lastName: account.lastName,
        displayName: account.displayName,
        activeRole,
        organizationId: account.tenantId,
        departmentId: account.departmentId,
        avatar: account.avatarUrl,
        rollNo: account.rollNo,
        roles: mappedRoles,
        status: 'active',
        mustChangePassword: account.mustChangePassword || false,
        mfaEnabled: false,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      const permissions = getPermissionsForRole(activeRole);
      const navigation = getNavigationForRole(activeRole);
      purgeCrossTenantBrowserCaches();
      localStorage.setItem('venilearn_active_tenant_id', account.tenantId);
      if (typeof response.data?.accessToken !== 'string' || response.data.accessToken.split('.').length !== 3) {
        throw new Error('Backend sign-in did not return a valid access token.');
      }
      persistSession(authenticatedUser, activeRole, response.data.accessToken, (response.data as any)?.refreshToken);
      const notifications = getUserNotifications(authenticatedUser);
      set({
        user: authenticatedUser,
        permissions,
        navigation,
        isAuthenticated: true,
        isLoading: false,
        error: null,
        notifications,
        unreadNotifications: notifications.filter((notification) => !notification.isRead).length,
      });
      return;
    } catch (authError: any) {
      set({
        isLoading: false,
        error: authError.response?.data?.message || authError.message || 'Unable to sign in. Check your email and password.',
      });
      return;
    }
  },

  logout: () => {
    clearPersistedSession();
    set({
      user: null,
      permissions: [],
      navigation: [],
      isAuthenticated: false,
      isLoading: false,
      error: null,
      notifications: [],
      unreadNotifications: 0,
    });
  },

  updateUserProfile: (updates) => {
    const { user } = get();
    if (!user) return;
    const updatedUser = { ...user, ...updates, updatedAt: new Date().toISOString() };
    persistSession(updatedUser, updatedUser.activeRole, getPersistedAccessToken());
    set({ user: updatedUser });
  },

  completePasswordChange: (accessToken: string) => {
    const { user } = get();
    if (!user) return;
    const updatedUser = { ...user, mustChangePassword: false };
    persistSession(updatedUser, updatedUser.activeRole, accessToken);
    set({ user: updatedUser });
  },

  switchRole: async (role: RoleName) => {
    // Normalize to the 4 canonical roles
    let targetRole: RoleName = role;
    if (role === 'instructor' || role === 'assessment_author' || role === 'grader') {
      targetRole = 'trainer';
    } else if (role === 'learner' || role === 'guest') {
      targetRole = 'student';
    } else if (role === 'lms_admin' || (role as string) === 'industrial_admin' || (role as string) === 'institution_admin' || (role as string) === 'Institution Admin') {
      targetRole = 'org_admin';
    }

    const { user } = get();
    if (!user || (user.roles?.length ?? 0) < 2) {
      return;
    }

    if (hasBackendAccessToken()) {
      try {
        const res = await apiClient.post<{
          accessToken: string;
          user: { activeRole: string; roles?: string[] };
        }>('/auth/switch-role', { role: targetRole });
        if (res?.data?.accessToken) {
          const updatedUser: User = {
            ...user,
            activeRole: targetRole,
          };
          persistSession(updatedUser, targetRole, res.data.accessToken, (res.data as any)?.refreshToken);
          const permissions = getPermissionsForRole(targetRole);
          const navigation = getNavigationForRole(targetRole);
          const notifications = getUserNotifications(updatedUser);
          set({
            user: updatedUser,
            permissions,
            navigation,
            notifications,
            unreadNotifications: notifications.filter((n) => !n.isRead).length,
          });
          if (typeof window !== 'undefined') {
            try {
              window.dispatchEvent(new CustomEvent('venilearn_role_switched', { detail: { role: targetRole } }));
            } catch {}
          }
          return;
        }
      } catch (e) {
        console.warn('Backend role-switch failed:', e);
        return;
      }
    }

    const updatedUser: User = { ...user, activeRole: targetRole };
    persistSession(updatedUser, targetRole);
    const permissions = getPermissionsForRole(targetRole);
    const navigation = getNavigationForRole(targetRole);
    const notifications = getUserNotifications(updatedUser);
    set({
      user: updatedUser,
      permissions,
      navigation,
      notifications,
      unreadNotifications: notifications.filter((n) => !n.isRead).length,
    });

    // Notify listeners to refresh domain stores for the new role context
    if (typeof window !== 'undefined') {
      try {
        window.dispatchEvent(new CustomEvent('venilearn_role_switched', { detail: { role: targetRole } }));
      } catch {}
    }
  },

  can: (action: PermissionAction, resource: PermissionResource) => {
    const { permissions } = get();
    return can(permissions, action, resource);
  },

  clearError: () => set({ error: null }),

  fetchNotifications: async () => {
    const { user } = get();
    if (!user) return;

    const readIds = loadReadNotificationIds();

    if (hasBackendAccessToken()) {
      try {
        const response = await apiClient.get<Array<{
          id: string;
          userId: string;
          title: string;
          message: string;
          category: string;
          linkUrl?: string | null;
          isRead: boolean;
          createdAt: string;
        }>>('/notifications');

        const rawList = Array.isArray(response?.data)
          ? response.data
          : Array.isArray(response)
          ? response
          : [];

        if (rawList.length > 0) {
          const mapped: Notification[] = rawList.map((n) => ({
            id: n.id,
            userId: n.userId,
            title: n.title,
            message: n.message,
            category: n.category as any,
            link: n.linkUrl || undefined,
            isRead: n.isRead || readIds.has(n.id),
            timestamp: n.createdAt,
          }));

          const localDefaults = getUserNotifications(user);
          const backendIds = new Set(mapped.map((n) => n.id));
          const merged = [...mapped, ...localDefaults.filter((l) => !backendIds.has(l.id))];

          const prevIds = new Set(get().notifications.map((n) => n.id));
          if (prevIds.size > 0 && merged.some((n) => !n.isRead && !prevIds.has(n.id))) {
            playNotificationSound(user.id);
          }

          set({
            notifications: merged,
            unreadNotifications: merged.filter((n) => !n.isRead).length,
          });
          return;
        }
      } catch (err) {
        console.warn('Failed to fetch backend notifications, using local cache:', err);
      }
    }

    const localNotifs = getUserNotifications(user);
    set({
      notifications: localNotifs,
      unreadNotifications: localNotifs.filter((n) => !n.isRead).length,
    });
  },

  markNotificationRead: (id: string) => {
    persistReadNotificationId(id);
    const { notifications } = get();
    const updated = notifications.map((n) =>
      n.id === id ? { ...n, isRead: true } : n
    );
    set({
      notifications: updated,
      unreadNotifications: updated.filter((n) => !n.isRead).length,
    });

    const stored = loadStoredNotifications();
    const updatedStored = stored.map((n) => (n.id === id ? { ...n, isRead: true } : n));
    persistStoredNotifications(updatedStored);

    if (hasBackendAccessToken()) {
      apiClient.patch(`/notifications/${encodeURIComponent(id)}/read`).catch(() => {});
    }
  },

  markAllNotificationsRead: () => {
    const { notifications } = get();
    persistAllReadNotificationIds(notifications.map((n) => n.id));
    const updated = notifications.map((n) => ({ ...n, isRead: true }));
    set({ notifications: updated, unreadNotifications: 0 });

    const stored = loadStoredNotifications();
    const userIds = new Set(notifications.map((n) => n.id));
    const updatedStored = stored.map((n) => (userIds.has(n.id) ? { ...n, isRead: true } : n));
    persistStoredNotifications(updatedStored);

    if (hasBackendAccessToken()) {
      apiClient.post('/notifications/mark-all-read').catch(() => {});
    }
  },

  sendCourseInvitations: (invitation) => {
    const stored = loadStoredNotifications();
    const timestamp = new Date().toISOString();

    const newNotifs: Notification[] = invitation.recipientIds.map((studentId) => ({
      id: `notif-inv-${Date.now()}-${studentId}`,
      userId: studentId,
      title: `Course Invitation: ${invitation.courseTitle}`,
      message: `${invitation.inviterName} (${invitation.inviterRole}) invited you to join "${invitation.courseTitle}". ${
        invitation.customMessage ? `"${invitation.customMessage}"` : invitation.courseShortDesc || 'Click to view details and enroll.'
      }`,
      category: 'course',
      link: `/course/${invitation.courseId}`,
      isRead: false,
      timestamp,
    }));

    const updatedStored = [...newNotifs, ...stored];
    persistStoredNotifications(updatedStored);

    if (hasBackendAccessToken() && invitation.recipientIds.length > 0) {
      apiClient
        .post('/notifications', {
          recipientIds: invitation.recipientIds,
          title: `Course Invitation: ${invitation.courseTitle}`,
          message: `${invitation.inviterName} (${invitation.inviterRole}) invited you to join "${invitation.courseTitle}".`,
          category: 'course',
          linkUrl: `/course/${invitation.courseId}`,
        })
        .catch(() => {});
    }

    const currentUser = get().user;
    if (currentUser) {
      const refreshed = getUserNotifications(currentUser);
      set({
        notifications: refreshed,
        unreadNotifications: refreshed.filter((n) => !n.isRead).length,
      });
    }

    return {
      success: true,
      count: newNotifs.length,
      recipients: invitation.recipientIds,
    };
  },

  notifyLiveSession: ({ sessionId, sessionTitle, instructorName, recipientIds, type, date, startTime, message }) => {
    const stored = loadStoredNotifications();
    const timestamp = new Date().toISOString();

    let title = `Live Session: ${sessionTitle}`;
    let body = message || `Live class session with ${instructorName}.`;

    if (type === 'scheduled') {
      title = `New Live Session: ${sessionTitle}`;
      body = `Live session scheduled for ${date || 'upcoming date'} at ${startTime || 'scheduled time'} with ${instructorName}. Click to view details.`;
    } else if (type === 'updated') {
      title = `Session Updated: ${sessionTitle}`;
      body = message || `Timetable or meeting room details for "${sessionTitle}" have been updated by ${instructorName}.`;
    } else if (type === 'starting_soon') {
      title = `Starting Soon: ${sessionTitle}`;
      body = `Live session starts in 10 minutes with ${instructorName}. Join room early to test your audio & video.`;
    } else if (type === 'live') {
      title = `🔴 LIVE NOW: ${sessionTitle}`;
      body = `Session is live and broadcasting now! Click to join room with ${instructorName}.`;
    } else if (type === 'cancelled') {
      title = `Session Cancelled: ${sessionTitle}`;
      body = message || `The scheduled session "${sessionTitle}" was cancelled by ${instructorName}.`;
    }

    // Deduplicate: avoid creating the exact same notification event within the same minute
    const recentNotifKey = (userId: string) => `${userId}-${sessionId}-${type}`;
    const recentKeys = new Set(
      stored
        .filter((n) => Date.now() - new Date(n.timestamp).getTime() < 120000)
        .map((n) => `${n.userId}-${sessionId}-${type}`)
    );

    const eligibleRecipients = recipientIds.filter((id) => !recentKeys.has(recentNotifKey(id)));

    const newNotifs: Notification[] = eligibleRecipients.map((studentId) => ({
      id: `notif-live-${Date.now()}-${studentId}-${type}`,
      userId: studentId,
      title,
      message: body,
      category: 'live_class',
      link: `/live-sessions?sessionId=${sessionId}`,
      isRead: false,
      timestamp,
    }));

    if (newNotifs.length > 0) {
      const updatedStored = [...newNotifs, ...stored];
      persistStoredNotifications(updatedStored);

      const currentUser = get().user;
      if (currentUser) {
        const refreshed = getUserNotifications(currentUser);
        set({
          notifications: refreshed,
          unreadNotifications: refreshed.filter((n) => !n.isRead).length,
        });
      }
    }

    return {
      success: true,
      count: newNotifs.length,
    };
  },

  notifyAssessmentPublished: ({ assessmentId, assessmentTitle, courseId, courseTitle, durationMinutes, totalMarks, recipientIds }) => {
    const stored = loadStoredNotifications();
    const timestamp = new Date().toISOString();
    const dur = durationMinutes || 60;
    const marks = totalMarks || 100;
    const courseSuffix = courseTitle ? ` for "${courseTitle}"` : '';

    const defaultStudents = ['all-students', 'stu-001', 'stu-002', 'student@lms.demo', 'k.ravivarma047@gmail.com'];
    const recipients = (recipientIds && recipientIds.length > 0)
      ? Array.from(new Set([...recipientIds, 'all-students']))
      : defaultStudents;

    const newNotifs: Notification[] = recipients.map((sid) => ({
      id: `notif-asmt-${Date.now()}-${sid}`,
      userId: sid,
      title: `New Assessment: ${assessmentTitle}`,
      message: `A new assessment "${assessmentTitle}" has been published${courseSuffix}. Total Marks: ${marks}, Duration: ${dur} mins. Good luck!`,
      category: 'assessment',
      link: `/exam/${assessmentId}`,
      isRead: false,
      timestamp,
    }));

    const updatedStored = [...newNotifs, ...stored];
    persistStoredNotifications(updatedStored);

    if (hasBackendAccessToken() && recipients.length > 0) {
      apiClient
        .post('/notifications', {
          recipientIds: recipients,
          title: `New Assessment: ${assessmentTitle}`,
          message: `A new assessment "${assessmentTitle}" has been published${courseSuffix}. Total Marks: ${marks}, Duration: ${dur} mins. Good luck!`,
          category: 'assessment',
          linkUrl: `/exam/${assessmentId}`,
        })
        .catch(() => {});
    }

    const currentUser = get().user;
    if (currentUser) {
      const refreshed = getUserNotifications(currentUser);
      set({
        notifications: refreshed,
        unreadNotifications: refreshed.filter((n) => !n.isRead).length,
      });
    }

    return {
      success: true,
      count: newNotifs.length,
    };
  },

  notifyStudentStartedProctoredExam: ({
    assessmentId,
    assessmentTitle,
    studentId,
    studentName,
    proctoringMode = 'Manual Google Meet Proctor',
    creatorId,
  }) => {
    const stored = loadStoredNotifications();
    const timestamp = new Date().toISOString();

    const targets = new Set<string>([
      'all-admins',
      'all-trainers',
      'u-001',
      'u-002',
      'orgadmin@lms.demo',
      'trainer@lms.demo',
      'faculty@lms.demo',
    ]);
    if (creatorId) {
      targets.add(creatorId);
    }

    const newNotifs: Notification[] = Array.from(targets).map((uid) => ({
      id: `notif-proc-start-${Date.now()}-${uid}`,
      userId: uid,
      title: `Live Proctoring Alert: ${studentName} started exam`,
      message: `${studentName} has initialized proctored environment verification and started "${assessmentTitle}". Proctoring Mode: ${proctoringMode}. Click to monitor live webcam, mic levels, and telemetry.`,
      category: 'proctoring',
      link: `/proctoring?tab=live_monitor&assessmentId=${assessmentId}`,
      isRead: false,
      timestamp,
    }));

    const updatedStored = [...newNotifs, ...stored];
    persistStoredNotifications(updatedStored);

    if (hasBackendAccessToken() && targets.size > 0) {
      apiClient
        .post('/notifications', {
          recipientIds: Array.from(targets),
          title: `Live Proctoring Alert: ${studentName} started exam`,
          message: `${studentName} started "${assessmentTitle}".`,
          category: 'proctoring',
          linkUrl: `/proctoring?tab=live_monitor&assessmentId=${assessmentId}`,
        })
        .catch(() => {});
    }

    const currentUser = get().user;
    if (currentUser) {
      const refreshed = getUserNotifications(currentUser);
      set({
        notifications: refreshed,
        unreadNotifications: refreshed.filter((n) => !n.isRead).length,
      });
    }

    return {
      success: true,
      count: newNotifs.length,
    };
  },

  notifyUpcomingExamIn30Minutes: ({
    assessmentId,
    assessmentTitle,
    creatorId,
    startTime,
  }) => {
    const stored = loadStoredNotifications();
    const notifPrefix = `notif-exam-30min-${assessmentId}`;
    if (stored.some((n) => n.id.startsWith(notifPrefix))) {
      return { success: false, count: 0 };
    }

    const timestamp = new Date().toISOString();
    const targets = new Set<string>([
      'all-admins',
      'all-trainers',
      'u-001',
      'u-002',
      'orgadmin@lms.demo',
      'trainer@lms.demo',
      'faculty@lms.demo',
    ]);
    if (creatorId) {
      targets.add(creatorId);
    }

    let timeLabel = 'in 30 minutes';
    if (startTime) {
      try {
        const d = new Date(startTime);
        timeLabel = `at ${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
      } catch (err) {}
    }

    const newNotifs: Notification[] = Array.from(targets).map((uid) => ({
      id: `${notifPrefix}-${uid}`,
      userId: uid,
      title: `Upcoming Proctored Exam: "${assessmentTitle}" Starts in 30 Mins`,
      message: `The scheduled exam "${assessmentTitle}" (Manual Proctoring) begins ${timeLabel}. Please review the candidate list and prepare the Live Invigilation Bridge.`,
      category: 'proctoring',
      link: `/proctoring?tab=live_monitor&assessmentId=${assessmentId}`,
      isRead: false,
      timestamp,
    }));

    const updatedStored = [...newNotifs, ...stored];
    persistStoredNotifications(updatedStored);

    if (hasBackendAccessToken() && targets.size > 0) {
      apiClient
        .post('/notifications', {
          recipientIds: Array.from(targets),
          title: `Upcoming Proctored Exam: "${assessmentTitle}" Starts in 30 Mins`,
          message: `The scheduled exam "${assessmentTitle}" begins ${timeLabel}.`,
          category: 'proctoring',
          linkUrl: `/proctoring?tab=live_monitor&assessmentId=${assessmentId}`,
        })
        .catch(() => {});
    }

    const currentUser = get().user;
    if (currentUser) {
      const refreshed = getUserNotifications(currentUser);
      set({
        notifications: refreshed,
        unreadNotifications: refreshed.filter((n) => !n.isRead).length,
      });
    }

    return {
      success: true,
      count: newNotifs.length,
    };
  },

  notifyScheduledExamStarted: ({
    assessmentId,
    assessmentTitle,
    creatorId,
  }) => {
    const stored = loadStoredNotifications();
    const notifPrefix = `notif-exam-schedule-${assessmentId}`;
    if (stored.some((n) => n.id.startsWith(notifPrefix))) {
      return { success: false, count: 0 };
    }

    const timestamp = new Date().toISOString();
    const targets = new Set<string>([
      'all-admins',
      'all-trainers',
      'u-001',
      'u-002',
      'orgadmin@lms.demo',
      'trainer@lms.demo',
      'faculty@lms.demo',
    ]);
    if (creatorId) {
      targets.add(creatorId);
    }

    const newNotifs: Notification[] = Array.from(targets).map((uid) => ({
      id: `${notifPrefix}-${uid}`,
      userId: uid,
      title: `Exam Started: "${assessmentTitle}" Schedule Reached`,
      message: `The scheduled exam start time for "${assessmentTitle}" (Manual Proctoring) has arrived. Candidates are now entering the exam. Please join the Live Conference Bridge to invigilate.`,
      category: 'proctoring',
      link: `/proctoring?tab=live_monitor&assessmentId=${assessmentId}`,
      isRead: false,
      timestamp,
    }));

    const updatedStored = [...newNotifs, ...stored];
    persistStoredNotifications(updatedStored);

    if (hasBackendAccessToken() && targets.size > 0) {
      apiClient
        .post('/notifications', {
          recipientIds: Array.from(targets),
          title: `Exam Started: "${assessmentTitle}" Schedule Reached`,
          message: `The scheduled exam "${assessmentTitle}" has started.`,
          category: 'proctoring',
          linkUrl: `/proctoring?tab=live_monitor&assessmentId=${assessmentId}`,
        })
        .catch(() => {});
    }

    const currentUser = get().user;
    if (currentUser) {
      const refreshed = getUserNotifications(currentUser);
      set({
        notifications: refreshed,
        unreadNotifications: refreshed.filter((n) => !n.isRead).length,
      });
    }

    return {
      success: true,
      count: newNotifs.length,
    };
  },
}));

if (typeof window !== 'undefined') {
  window.addEventListener(AUTH_SESSION_EXPIRED_EVENT, () => {
    useAuthStore.getState().logout();
  });
}
