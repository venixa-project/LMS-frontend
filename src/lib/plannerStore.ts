// ============================================================
// VeniLearn LMS - Planner & Activity Store
// Supports LocalStorage persistence, LMS auto-sync, recurrence
// calculation, and reminder checks.
// ============================================================

import {
  PlannerActivity,
  ActivityFilterOptions,
  PlannerActivityType,
  PlannerPriority,
  PlannerStatus,
  PlannerReminderLead,
  PlannerRecurrence,
  PlannerSource
} from '../types/planner';
import { create } from 'zustand';
import { apiClient } from './apiClient';
import { useLiveSessionStore } from './liveSessionStore';
import { useAssessmentStore } from './assessmentStore';


const STORAGE_KEY = 'venilearn_admin_planner_activities_v4';

// Helper to format Date to YYYY-MM-DD in local time
export const getOffsetDate = (days: number): string => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return formatLocalDate(d);
};

export const formatLocalDate = (d: Date = new Date()): string => {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

// Seed realistic Admin Activities for October 2026
const getInitialSeedActivities = (): PlannerActivity[] => {
  return [
    {
      id: 'act-adm-001',
      title: 'Academic Leadership Morning Roll Call & Briefing',
      description: 'Review institutional student and faculty attendance turnouts with Department Heads.',
      type: 'meeting',
      date: getOffsetDate(0),
      startTime: '09:30',
      endTime: '10:15',
      priority: 'high',
      status: 'pending',
      reminder: '10_min',
      recurrence: 'daily',
      source: 'manual',
      relatedLmsType: 'attendance',
      relatedLmsTitle: 'Student Attendance Ledger',
      relatedLmsUrl: '/attendance',
      createdAt: '2026-10-20T08:00:00Z',
      updatedAt: '2026-10-20T08:00:00Z'
    },
    {
      id: 'act-adm-002',
      title: 'Review Q4 2026 Engineering Attendance Ledger',
      description: 'Examine attendance threshold compliance and verify medical leave notes for batch ENG-Q4-26.',
      type: 'task',
      date: getOffsetDate(0),
      startTime: '11:00',
      endTime: '12:00',
      priority: 'high',
      status: 'pending',
      reminder: '30_min',
      recurrence: 'none',
      source: 'manual',
      relatedLmsType: 'cohort',
      relatedLmsId: 'coh-001',
      relatedLmsTitle: 'Q4 2026 Engineering Batch',
      relatedLmsUrl: '/cohorts',
      createdAt: '2026-10-21T09:00:00Z',
      updatedAt: '2026-10-21T09:00:00Z'
    },
    {
      id: 'act-adm-003',
      title: 'Finalize Midterm Exam Proctoring Roster',
      description: 'Audit AI proctoring configuration and assign faculty invigilators for upcoming quizzes.',
      type: 'deadline',
      date: getOffsetDate(0),
      startTime: '15:00',
      endTime: '16:00',
      priority: 'high',
      status: 'pending',
      reminder: '1_hour',
      recurrence: 'none',
      source: 'manual',
      relatedLmsType: 'assessment',
      relatedLmsId: 'asm-001',
      relatedLmsTitle: 'JavaScript Fundamentals Quiz',
      relatedLmsUrl: '/proctoring',
      createdAt: '2026-10-18T10:00:00Z',
      updatedAt: '2026-10-18T10:00:00Z'
    },
    {
      id: 'act-adm-004',
      title: 'Follow-up on Unassigned Grading Submissions',
      description: 'Ensure double-marking stages have allocated graders for React Capstone attempts.',
      type: 'reminder',
      date: getOffsetDate(0),
      startTime: '16:30',
      endTime: '17:00',
      priority: 'medium',
      status: 'pending',
      reminder: '30_min',
      recurrence: 'none',
      source: 'manual',
      relatedLmsType: 'grading',
      relatedLmsTitle: 'Grading Oversight Queue',
      relatedLmsUrl: '/grading',
      createdAt: '2026-10-21T11:00:00Z',
      updatedAt: '2026-10-21T11:00:00Z'
    },
    {
      id: 'act-adm-005',
      title: 'Verify Student Medical Leaves for Oct 20 Session',
      description: 'Overdue task: Dean certification required for excused absence requests.',
      type: 'reminder',
      date: getOffsetDate(-1),
      startTime: '14:00',
      priority: 'high',
      status: 'pending',
      reminder: '1_day',
      recurrence: 'none',
      source: 'manual',
      relatedLmsType: 'attendance',
      relatedLmsTitle: 'Attendance Verification',
      relatedLmsUrl: '/attendance',
      createdAt: '2026-10-19T09:00:00Z',
      updatedAt: '2026-10-19T09:00:00Z'
    },
    {
      id: 'act-adm-006',
      title: 'Bi-Weekly Department Chairs Council',
      description: 'Review accreditation requirements, course publishing pipeline, and faculty allocations.',
      type: 'meeting',
      date: getOffsetDate(1),
      startTime: '10:00',
      endTime: '11:30',
      priority: 'medium',
      status: 'pending',
      reminder: '1_day',
      recurrence: 'weekly',
      source: 'manual',
      relatedLmsType: 'department',
      relatedLmsTitle: 'Academic Departments',
      relatedLmsUrl: '/departments',
      createdAt: '2026-10-15T10:00:00Z',
      updatedAt: '2026-10-15T10:00:00Z'
    },
    {
      id: 'act-adm-007',
      title: 'Review Course Approval: Leadership and Communication',
      description: 'Validate course syllabus and learning outcomes before publishing to the main catalogue.',
      type: 'task',
      date: getOffsetDate(2),
      startTime: '13:00',
      endTime: '14:00',
      priority: 'medium',
      status: 'pending',
      reminder: '30_min',
      recurrence: 'none',
      source: 'manual',
      relatedLmsType: 'course',
      relatedLmsId: 'crs-005',
      relatedLmsTitle: 'Leadership and Communication',
      relatedLmsUrl: '/courses',
      createdAt: '2026-10-16T14:00:00Z',
      updatedAt: '2026-10-16T14:00:00Z'
    },
    {
      id: 'act-adm-008',
      title: 'Cloud Lab Infrastructure Maintenance Verification',
      description: 'Check Docker runner cluster availability before weekend engineering lab work.',
      type: 'reminder',
      date: getOffsetDate(3),
      startTime: '09:00',
      endTime: '09:30',
      priority: 'low',
      status: 'pending',
      reminder: '1_hour',
      recurrence: 'none',
      source: 'manual',
      relatedLmsType: 'general',
      relatedLmsTitle: 'IT Infrastructure Notice',
      relatedLmsUrl: '/notifications',
      createdAt: '2026-10-18T16:00:00Z',
      updatedAt: '2026-10-18T16:00:00Z'
    },
    {
      id: 'act-adm-009',
      title: 'Curriculum Evaluation & Accreditation Audit',
      description: 'Review curriculum syllabus compliance with Faculty Council and Department Heads.',
      type: 'meeting',
      date: getOffsetDate(4),
      startTime: '10:00',
      endTime: '11:30',
      priority: 'high',
      status: 'pending',
      reminder: '30_min',
      recurrence: 'none',
      source: 'manual',
      relatedLmsType: 'department',
      relatedLmsTitle: 'Academic Departments',
      relatedLmsUrl: '/departments',
      createdAt: '2026-10-20T10:00:00Z',
      updatedAt: '2026-10-20T10:00:00Z'
    },
    {
      id: 'act-adm-010',
      title: 'React & Node.js Capstone Submission Deadline',
      description: 'Final repository review, commit audit, and student submission portal closing.',
      type: 'deadline',
      date: getOffsetDate(4),
      startTime: '16:00',
      priority: 'high',
      status: 'pending',
      reminder: '1_hour',
      recurrence: 'none',
      source: 'manual',
      relatedLmsType: 'assessment',
      relatedLmsTitle: 'React Capstone Project',
      relatedLmsUrl: '/assessments',
      createdAt: '2026-10-20T11:00:00Z',
      updatedAt: '2026-10-20T11:00:00Z'
    },
    {
      id: 'act-adm-011',
      title: 'Review Batch ENG-Q4 Attendance Exceptions',
      description: 'Audit medical certificates and verify student excused absence applications.',
      type: 'task',
      date: getOffsetDate(4),
      startTime: '14:00',
      endTime: '15:00',
      priority: 'medium',
      status: 'pending',
      reminder: '30_min',
      recurrence: 'none',
      source: 'manual',
      relatedLmsType: 'attendance',
      relatedLmsTitle: 'Student Attendance Ledger',
      relatedLmsUrl: '/attendance',
      createdAt: '2026-10-21T09:00:00Z',
      updatedAt: '2026-10-21T09:00:00Z'
    }
  ];
};

// Harvest automatically sourced LMS events without duplicating
export const getHarvestedLMSEvents = (): PlannerActivity[] => {
  const harvested: PlannerActivity[] = [];
  try {
    const assessments = useAssessmentStore.getState().assessments || [];
    for (const a of assessments) {
      const anyA = a as any;
      const dueDateVal = anyA.dueDate || anyA.availabilityEnd;
      harvested.push({
        id: `lms-asm-${a.id}`,
        title: `Assessment: ${a.title}`,
        description: anyA.description || anyA.instructions || 'Institutional Assessment Deadline',
        type: 'deadline' as PlannerActivityType,
        date: dueDateVal ? formatLocalDate(new Date(dueDateVal)) : getOffsetDate(2),
        startTime: '18:00',
        endTime: '19:00',
        priority: 'high' as PlannerPriority,
        status: (a.status === 'published' ? 'pending' : 'completed') as PlannerStatus,
        reminder: '1_day' as PlannerReminderLead,
        recurrence: 'none' as PlannerRecurrence,
        source: 'lms_auto' as PlannerSource,
        relatedLmsType: 'assessment' as const,
        relatedLmsId: a.id,
        relatedLmsTitle: a.title,
        relatedLmsUrl: '/assessments',
        createdAt: a.createdAt || new Date().toISOString(),
        updatedAt: a.updatedAt || new Date().toISOString(),
      });
    }
  } catch (e) {
    console.warn('Failed to harvest assessments into planner:', e);
  }

  try {
    const liveSessions = useLiveSessionStore.getState().sessions || [];
    const sessionActivities: PlannerActivity[] = liveSessions.map((s) => ({
      id: `lms-live-${s.id}`,
      title: s.title,
      description: s.description || (s.courseTitle ? `Course: ${s.courseTitle}` : 'Scheduled Live Session'),
      type: 'lms_event' as PlannerActivityType,
      date: s.date || formatLocalDate(new Date()),
      startTime: s.startTime || '10:00',
      endTime: s.endTime || '11:00',
      priority: 'high' as PlannerPriority,
      status: (s.status === 'ended' ? 'completed' : 'pending') as PlannerStatus,
      reminder: '10_min' as PlannerReminderLead,
      recurrence: 'none' as PlannerRecurrence,
      source: 'lms_auto' as PlannerSource,
      relatedLmsType: 'live_session' as const,
      relatedLmsId: s.id,
      relatedLmsTitle: s.title,
      relatedLmsUrl: `/live-sessions?sessionId=${s.id}`,
      createdAt: s.createdAt || new Date().toISOString(),
      updatedAt: s.updatedAt || new Date().toISOString(),
    }));
    harvested.push(...sessionActivities);
  } catch (err) {
    console.warn('Failed to harvest live sessions into planner:', err);
  }
  return harvested;
};

// Load saved manual activities
export const getStoredActivities = (): PlannerActivity[] => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const initial = getInitialSeedActivities();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(initial));
      return initial;
    }
    return JSON.parse(raw);
  } catch (err) {
    console.error('Failed to parse planner activities from localStorage:', err);
    return getInitialSeedActivities();
  }
};

// Save manual activities
export const saveStoredActivities = (activities: PlannerActivity[]): void => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(activities));
  } catch (err) {
    console.error('Failed to save planner activities to localStorage:', err);
  }
};

// Get all combined activities (Manual + LMS Auto-synced)
export const getAllPlannerActivities = (): PlannerActivity[] => {
  const manual = getStoredActivities();
  const lmsEvents = getHarvestedLMSEvents();

  // Combine and deduplicate
  const manualIds = new Set(manual.map((a) => a.id));
  const merged: PlannerActivity[] = [...manual];

  for (const event of lmsEvents) {
    if (!manualIds.has(event.id)) {
      merged.push(event);
    }
  }

  // Sort by date, then startTime
  return merged.sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    const timeA = a.startTime || '00:00';
    const timeB = b.startTime || '00:00';
    return timeA.localeCompare(timeB);
  });
};

// Expand recurring activities within a date range (e.g. for Month or Week view)
export const expandRecurringActivities = (
  activities: PlannerActivity[],
  startDate: string,
  endDate: string
): PlannerActivity[] => {
  const result: PlannerActivity[] = [];
  const start = new Date(`${startDate}T00:00:00`);
  const end = new Date(`${endDate}T23:59:59`);

  for (const act of activities) {
    const actDate = new Date(`${act.date}T00:00:00`);

    // If non-recurring
    if (!act.recurrence || act.recurrence === 'none') {
      if (actDate >= start && actDate <= end) {
        result.push(act);
      }
      continue;
    }

    // For recurring activities: generate virtual occurrences within [startDate, endDate]
    const cur = new Date(actDate);

    // Limit maximum occurrences to prevent infinite loops
    let count = 0;
    const maxOccurrences = 60;

    while (cur <= end && count < maxOccurrences) {
      if (cur >= start) {
        const curDateStr = formatLocalDate(cur);
        if (curDateStr === act.date) {
          result.push(act);
        } else {
          result.push({
            ...act,
            id: `${act.id}-rec-${curDateStr}`,
            date: curDateStr,
            isRecurringInstance: true,
            originalActivityId: act.id
          });
        }
      }

      // Increment according to rule
      if (act.recurrence === 'daily') {
        cur.setDate(cur.getDate() + 1);
      } else if (act.recurrence === 'weekly') {
        cur.setDate(cur.getDate() + 7);
      } else if (act.recurrence === 'monthly') {
        cur.setMonth(cur.getMonth() + 1);
      } else {
        break;
      }
      count++;
    }
  }

  return result.sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    const timeA = a.startTime || '00:00';
    const timeB = b.startTime || '00:00';
    return timeA.localeCompare(timeB);
  });
};

// Top 3 Focus Tasks for the Admin
export const getTopFocusTasks = (referenceDate: string = formatLocalDate(new Date())): PlannerActivity[] => {
  const all = getAllPlannerActivities();

  // Find high priority, pending tasks/deadlines on or around today
  const candidateTasks = all.filter((a) => {
    if (a.status === 'completed') return false;
    return a.priority === 'high' || a.type === 'task' || a.type === 'deadline';
  });

  // Sort candidate tasks: today's tasks first, then by priority (high > medium > low), then time
  candidateTasks.sort((a, b) => {
    const aIsToday = a.date === referenceDate ? 1 : 0;
    const bIsToday = b.date === referenceDate ? 1 : 0;
    if (aIsToday !== bIsToday) return bIsToday - aIsToday;

    const prioScore = (p: PlannerPriority) => (p === 'high' ? 3 : p === 'medium' ? 2 : 1);
    const prioDiff = prioScore(b.priority) - prioScore(a.priority);
    if (prioDiff !== 0) return prioDiff;

    return (a.startTime || '00:00').localeCompare(b.startTime || '00:00');
  });

  return candidateTasks.slice(0, 3);
};

// Overdue Reminders
export const getOverdueReminders = (referenceDate: string = formatLocalDate(new Date())): PlannerActivity[] => {
  const all = getAllPlannerActivities();
  return all.filter((a) => {
    if (a.status === 'completed') return false;
    return a.date < referenceDate;
  });
};

// Upcoming 7 Days Activities
export const getUpcoming7Days = (referenceDate: string = formatLocalDate(new Date())): PlannerActivity[] => {
  const ref = new Date(`${referenceDate}T00:00:00`);
  const nextWeek = new Date(ref);
  nextWeek.setDate(ref.getDate() + 7);

  const startStr = referenceDate;
  const endStr = formatLocalDate(nextWeek);

  const all = getAllPlannerActivities();
  return expandRecurringActivities(all, startStr, endStr);
};

// Add a new activity
export const addPlannerActivity = (
  activityData: Omit<PlannerActivity, 'id' | 'createdAt' | 'updatedAt' | 'source'>
): PlannerActivity => {
  const current = getStoredActivities();
  const now = new Date().toISOString();
  const newActivity: PlannerActivity = {
    ...activityData,
    id: `act-manual-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
    source: 'manual',
    createdAt: now,
    updatedAt: now
  };

  const updated = [newActivity, ...current];
  saveStoredActivities(updated);
  return newActivity;
};

// Update an existing activity
export const updatePlannerActivity = (
  id: string,
  updates: Partial<PlannerActivity>
): PlannerActivity | null => {
  const current = getStoredActivities();
  const targetId = id.includes('-rec-') ? id.split('-rec-')[0] : id;

  const idx = current.findIndex((a) => a.id === targetId);
  if (idx === -1) {
    // If it's an LMS auto event, create a manual override record
    const lmsEvents = getHarvestedLMSEvents();
    const lmsTarget = lmsEvents.find((e) => e.id === targetId);
    if (lmsTarget) {
      const newOverride: PlannerActivity = {
        ...lmsTarget,
        ...updates,
        source: 'manual',
        updatedAt: new Date().toISOString()
      };
      saveStoredActivities([newOverride, ...current]);
      return newOverride;
    }
    return null;
  }

  const updatedItem: PlannerActivity = {
    ...current[idx],
    ...updates,
    updatedAt: new Date().toISOString()
  };

  current[idx] = updatedItem;
  saveStoredActivities(current);
  return updatedItem;
};

// Delete an activity
export const deletePlannerActivity = (id: string): boolean => {
  const current = getStoredActivities();
  const targetId = id.includes('-rec-') ? id.split('-rec-')[0] : id;
  const filtered = current.filter((a) => a.id !== targetId);

  if (filtered.length !== current.length) {
    saveStoredActivities(filtered);
    return true;
  }
  return false;
};

// Toggle task complete / pending
export const toggleTaskCompleted = (id: string): PlannerActivity | null => {
  const current = getStoredActivities();
  const targetId = id.includes('-rec-') ? id.split('-rec-')[0] : id;
  const target = current.find((a) => a.id === targetId);

  if (target) {
    const nextStatus: PlannerStatus = target.status === 'completed' ? 'pending' : 'completed';
    return updatePlannerActivity(targetId, {
      status: nextStatus,
      completedAt: nextStatus === 'completed' ? new Date().toISOString() : undefined
    });
  } else {
    // Check LMS auto items
    const lmsEvents = getHarvestedLMSEvents();
    const lmsTarget = lmsEvents.find((e) => e.id === targetId);
    if (lmsTarget) {
      const nextStatus: PlannerStatus = lmsTarget.status === 'completed' ? 'pending' : 'completed';
      return updatePlannerActivity(targetId, {
        status: nextStatus,
        completedAt: nextStatus === 'completed' ? new Date().toISOString() : undefined
      });
    }
  }

  return null;
};

// Browser notifications helper
export const requestWebNotificationPermission = async (): Promise<NotificationPermission | 'unsupported'> => {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  try {
    const perm = await Notification.requestPermission();
    return perm;
  } catch (err) {
    console.error('Notification permission request error:', err);
    return 'denied';
  }
};

// Check if browser notifications are currently granted
export const getWebNotificationStatus = (): {
  supported: boolean;
  permission: NotificationPermission | 'unsupported';
} => {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return { supported: false, permission: 'unsupported' };
  }
  return { supported: true, permission: Notification.permission };
};

// Send browser notification if permitted
export const dispatchWebNotification = (title: string, body: string): boolean => {
  if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
    try {
      new Notification(title, {
        body,
        icon: '/favicon.ico'
      });
      return true;
    } catch (e) {
      console.warn('Browser notification dispatch failed:', e);
      return false;
    }
  }
  return false;
};


// ============================================================
// Zustand API-connected Planner Store
// Reads/writes activities to PostgreSQL via backend API.
// Falls back to localStorage if the API is unavailable.
// ============================================================

interface PlannerStoreState {
  activities: PlannerActivity[];
  isLoading: boolean;
  fetchActivities: (startDate?: string, endDate?: string) => Promise<void>;
  createActivity: (data: Omit<PlannerActivity, 'id' | 'createdAt' | 'updatedAt' | 'source'>) => Promise<PlannerActivity | null>;
  editActivity: (id: string, updates: Partial<PlannerActivity>) => Promise<PlannerActivity | null>;
  removeActivity: (id: string) => Promise<boolean>;
  toggleComplete: (id: string) => Promise<PlannerActivity | null>;
}

function mapBackendActivity(item: any): PlannerActivity {
  return {
    id: item.id,
    title: item.title,
    description: item.description || '',
    type: item.type || 'task',
    date: item.date
      ? (typeof item.date === 'string' ? item.date.slice(0, 10) : new Date(item.date).toISOString().slice(0, 10))
      : new Date().toISOString().slice(0, 10),
    startTime: item.startTime || undefined,
    endTime: item.endTime || undefined,
    priority: item.priority || 'medium',
    status: item.status || 'pending',
    reminder: item.reminder || 'none',
    recurrence: item.recurrence || 'none',
    source: item.source || 'manual',
    relatedLmsType: item.relatedLmsType || undefined,
    relatedLmsId: item.relatedLmsId || undefined,
    relatedLmsTitle: item.relatedLmsTitle || undefined,
    relatedLmsUrl: item.relatedLmsUrl || undefined,
    isRecurringInstance: item.isRecurringInstance || false,
    originalActivityId: item.originalActivityId || undefined,
    completedAt: item.completedAt || undefined,
    createdAt: item.createdAt || new Date().toISOString(),
    updatedAt: item.updatedAt || new Date().toISOString(),
  };
}

export const usePlannerStore = create<PlannerStoreState>((set, get) => ({
  activities: getStoredActivities(),
  isLoading: false,

  fetchActivities: async (startDate?: string, endDate?: string) => {
    set({ isLoading: true });
    try {
      const params = new URLSearchParams();
      if (startDate) params.set('startDate', startDate);
      if (endDate) params.set('endDate', endDate);
      const query = params.toString() ? `/planner?${params.toString()}` : '/planner';
      const res = await apiClient.get<any[]>(query);
      if (res && res.data && Array.isArray(res.data)) {
        const mapped = res.data.map(mapBackendActivity);
        set({ activities: mapped, isLoading: false });
        saveStoredActivities(mapped);
        return;
      }
    } catch (e) {
      console.warn('Failed to fetch planner activities from backend:', e);
    }
    set({ activities: getStoredActivities(), isLoading: false });
  },

  createActivity: async (data: Omit<PlannerActivity, "id" | "createdAt" | "updatedAt" | "source">) => {
    try {
      const res = await apiClient.post<any>('/planner', {
        ...data,
        source: 'manual',
      });
      if (res?.data) {
        const created = mapBackendActivity(res.data);
        const updated = [created, ...get().activities];
        set({ activities: updated });
        saveStoredActivities(updated);
        // Also sync to legacy store for compatibility
        addPlannerActivity(data);
        return created;
      }
    } catch (e) {
      console.warn('Failed to create activity in backend, using local fallback:', e);
    }
    // Local fallback
    const local = addPlannerActivity(data);
    set({ activities: getAllPlannerActivities() });
    return local;
  },

  editActivity: async (id: string, updates: Partial<PlannerActivity>) => {
    try {
      const res = await apiClient.put<any>(`/planner/${id}`, updates);
      if (res?.data) {
        const updated = mapBackendActivity(res.data);
        const list = get().activities.map((a: PlannerActivity) => (a.id === id ? updated : a));
        set({ activities: list });
        saveStoredActivities(list);
        updatePlannerActivity(id, updates);
        return updated;
      }
    } catch (e) {
      console.warn('Failed to update activity in backend, using local fallback:', e);
    }
    const local = updatePlannerActivity(id, updates);
    set({ activities: getAllPlannerActivities() });
    return local;
  },

  removeActivity: async (id: string) => {
    const realId = id.includes('-rec-') ? id.split('-rec-')[0] : id;
    try {
      await apiClient.delete(`/planner/${realId}`);
    } catch (e) {
      console.warn('Failed to delete activity in backend:', e);
    }
    const ok = deletePlannerActivity(realId);
    const nextActivities = get().activities.filter((a: PlannerActivity) => a.id !== realId);
    saveStoredActivities(nextActivities);
    set({ activities: nextActivities });
    return ok;
  },

  toggleComplete: async (id: string) => {
    const realId = id.includes('-rec-') ? id.split('-rec-')[0] : id;
    const target = get().activities.find((a: PlannerActivity) => a.id === realId || a.id === id);
    if (!target) return null;
    const nextStatus = target.status === 'completed' ? 'pending' : 'completed';
    return get().editActivity(realId, {
      status: nextStatus,
      completedAt: nextStatus === 'completed' ? new Date().toISOString() : undefined,
    });
  },
}));
