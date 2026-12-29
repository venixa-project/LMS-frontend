import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useAuthStore } from '../../../lib/store';
import { useLiveSessionStore } from '../../../lib/liveSessionStore';
import { useCohortStore } from '../../../lib/cohortStore';
import { useDepartmentStore } from '../../../lib/departmentStore';
import { useCourseStore } from '../../../lib/courseStore';
import { usePeopleStore } from '../../../lib/peopleStore';
import { LiveSession, User } from '../../../types';
import {
  Video, Calendar, Clock, Users, X, Check, AlertCircle,
  Sparkles, CheckCircle2, Search, ArrowRight, ArrowLeft,
  Copy, BookOpen, GraduationCap, Building2, UserCheck,
  Layers, AlertTriangle, Shield, CheckCheck, Briefcase, Loader2
} from 'lucide-react';

import { GoogleMeetIcon } from '../../../components/GoogleMeet';
import { getLocalTodayStr, isDateInPast, isDateTimeInPast } from '../../../lib/validation';
import { useTranslation } from 'react-i18next';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  sessionToEdit?: LiveSession | null;
  onSuccess?: (msg: string) => void;
}

type StepNumber = 1 | 2 | 3;

const PROVIDERS = [
  { id: 'Jitsi Meet', name: 'Jitsi Meet', desc: 'Instant browser-based Jitsi Meet video room (opens in new tab)' },
  // { id: 'Google Meet', name: 'Google Meet', desc: 'Secure high-definition video meetings hosted on Google Meet' },
  { id: 'VeniLearn Live Classroom (Built-in)', name: 'VeniLearn Live Classroom', desc: 'Interactive browser-based classroom with audio, video, chat & screen share' },
  { id: 'Zoom Meeting', name: 'Zoom Meeting', desc: 'Synced with institutional Zoom Education account' },
  { id: 'Microsoft Teams', name: 'Microsoft Teams', desc: 'Synced with institutional Microsoft 365 tenant' },
];

// Real-time date and time helpers
function getTodayLocalDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getCurrentLocalTime(): string {
  const now = new Date();
  const h = String(now.getHours()).padStart(2, '0');
  const m = String(now.getMinutes()).padStart(2, '0');
  return `${h}:${m}`;
}

function getEndTimeFromStart(start: string, durationMinutes = 90): string {
  const [h, m] = (start || '10:00').split(':').map(Number);
  const totalMins = (h || 0) * 60 + (m || 0) + durationMinutes;
  const endH = Math.floor((totalMins / 60) % 24);
  const endM = totalMins % 60;
  return `${String(endH).padStart(2, '0')}:${String(endM).padStart(2, '0')}`;
}

function getDayOfWeekFromDate(dateStr: string): 'Monday' | 'Tuesday' | 'Wednesday' | 'Thursday' | 'Friday' | 'Saturday' | 'Sunday' {
  const dayNames: Array<'Sunday' | 'Monday' | 'Tuesday' | 'Wednesday' | 'Thursday' | 'Friday' | 'Saturday'> = [
    'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'
  ];
  try {
    const parts = (dateStr || '').slice(0, 10).split('-');
    if (parts.length === 3) {
      const d = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
      return dayNames[d.getDay()] || 'Monday';
    }
    const d = new Date(dateStr).getDay();
    return dayNames[d] || 'Monday';
  } catch {
    return 'Monday';
  }
}

export const ScheduleLiveSessionModal: React.FC<Props> = ({
  isOpen,
  onClose,
  sessionToEdit,
  onSuccess,
}) => {
  const { t: _ts } = useTranslation('screens');
  const { user } = useAuthStore();
  const { sessions, addSession, updateSession } = useLiveSessionStore();
  const { cohorts, fetchCohorts } = useCohortStore();
  const { courses, fetchCourses } = useCourseStore();
  const { departments, fetchDepartments } = useDepartmentStore();
  const { users: peopleUsers, fetchPeople } = usePeopleStore();

  useEffect(() => {
    if (isOpen) {
      if (courses.length === 0) fetchCourses();
      if (departments.length === 0) fetchDepartments();
      if (cohorts.length === 0) fetchCohorts();
      if (peopleUsers.length === 0) fetchPeople();
    }
  }, [isOpen]);

  const isTrainer = user?.activeRole === 'trainer' || user?.activeRole === 'instructor';

  // 3-Step Wizard Navigation
  const [currentStep, setCurrentStep] = useState<StepNumber>(1);
  const [showDiscardConfirm, setShowDiscardConfirm] = useState<boolean>(false);
  const [isSuccessState, setIsSuccessState] = useState<boolean>(false);
  const [createdSessionData, setCreatedSessionData] = useState<LiveSession | null>(null);
  const [isCopied, setIsCopied] = useState<boolean>(false);
  const [isDirty, setIsDirty] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // --------------------------------------------------------------------------
  // STEP 1 — Session Details
  // --------------------------------------------------------------------------
  const [title, setTitle] = useState('');
  const [departmentId, setDepartmentId] = useState('all');
  const [courseId, setCourseId] = useState('');
  const [cohortId, setCohortId] = useState('');
  const [selectedCohortIds, setSelectedCohortIds] = useState<string[]>([]);
  const [description, setDescription] = useState('');
  const [agenda, setAgenda] = useState('');

  // --------------------------------------------------------------------------
  // STEP 2 — Host, Schedule & Participants
  // --------------------------------------------------------------------------
  // Host & Schedule
  const [instructorId, setInstructorId] = useState(user?.id || 'u-004');
  const [date, setDate] = useState(() => getTodayLocalDate());
  const [startTime, setStartTime] = useState(() => getCurrentLocalTime());
  const [endTime, setEndTime] = useState(() => getEndTimeFromStart(getCurrentLocalTime(), 90));
  const [room, setRoom] = useState(sessionToEdit?.room || 'Hall 101');
  const [dayOfWeek, setDayOfWeek] = useState<'Monday' | 'Tuesday' | 'Wednesday' | 'Thursday' | 'Friday' | 'Saturday' | 'Sunday'>(() => {
    if (sessionToEdit?.dayOfWeek) return sessionToEdit.dayOfWeek;
    return getDayOfWeekFromDate(sessionToEdit?.date || getTodayLocalDate());
  });

  // Meeting Provider
  const [provider, setProvider] = useState('Jitsi Meet');
  const [googleMeetUrl, setGoogleMeetUrl] = useState('');

  // Audience 1: Students
  const [includeStudents, setIncludeStudents] = useState<boolean>(true);
  const [studentAudienceType, setStudentAudienceType] = useState<'all_cohort' | 'selected'>('all_cohort');
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>([]);
  const [studentSearch, setStudentSearch] = useState('');

  // Audience 2: Faculty & Staff
  const [includeFaculty, setIncludeFaculty] = useState<boolean>(false);
  const [facultyAudienceType, setFacultyAudienceType] = useState<'all_faculty' | 'selected'>('all_faculty');
  const [selectedStaffIds, setSelectedStaffIds] = useState<string[]>([]);
  const [facultySearch, setFacultySearch] = useState('');
  const [facultyDeptFilter, setFacultyDeptFilter] = useState('all');

  // Policy & Notifications
  const [notifyParticipants, setNotifyParticipants] = useState<boolean>(true);
  const [recordingEnabled, setRecordingEnabled] = useState<boolean>(true);
  const [recordingUrlInput, setRecordingUrlInput] = useState<string>('');

  // Validation State
  const [errors, setErrors] = useState<Record<string, string>>({});

  // --------------------------------------------------------------------------
  // Filtered Options & Eligibility Data
  // --------------------------------------------------------------------------
  // All Trainers & Faculty hosts list (reactive — updates when peopleUsers loads)
  const allTrainers = useMemo(() => {
    const list = peopleUsers.filter(
      (u) =>
        u.status !== 'suspended' &&
        (u.activeRole === 'trainer' ||
          u.activeRole === 'instructor' ||
          (u.activeRole as string) === 'faculty' ||
          u.activeRole === 'org_admin' ||
          u.activeRole === 'platform_admin')
    );
    if (list.length > 0) return list;
    if (user) return [user];
    return [];
  }, [peopleUsers, user]);

  // Synchronize instructorId whenever trainers list changes
  useEffect(() => {
    if (allTrainers.length > 0) {
      if (!instructorId || !allTrainers.some((t) => t.id === instructorId)) {
        setInstructorId(allTrainers[0].id);
      }
    }
  }, [allTrainers, instructorId]);

  // Filtered Courses based on Department
  const departmentCourses = useMemo(() => {
    if (!departmentId || departmentId === 'all') {
      return courses;
    }
    const filtered = courses.filter((c) => c.departmentId === departmentId || !c.departmentId);
    return filtered.length > 0 ? filtered : courses;
  }, [courses, departmentId]);

  // Synchronize selected course when courses load or department changes
  useEffect(() => {
    if (departmentCourses.length > 0) {
      if (!courseId || !departmentCourses.some((c) => c.id === courseId)) {
        setCourseId(departmentCourses[0].id);
      }
    }
  }, [departmentCourses, courseId]);

  // Filtered Cohorts: Admins see all cohorts in department; Trainers see only their assigned cohorts
  const eligibleCohorts = useMemo(() => {
    if (!cohorts || cohorts.length === 0) return [];
    let baseCohorts = cohorts;
    if (isTrainer && user?.id) {
      baseCohorts = cohorts.filter((coh) => {
        const instIds = (coh as any).instructorIds || [];
        const insts = Array.isArray((coh as any).instructors) ? (coh as any).instructors : [];
        const inInstIds = Array.isArray(instIds) && instIds.includes(user.id);
        const inInsts = insts.some((item: any) =>
          typeof item === 'string' ? item === user.id : item?.id === user.id || item?.userId === user.id
        );
        return inInstIds || inInsts || (coh as any).createdBy === user.id;
      });
    }
    if (!departmentId || departmentId === 'all') {
      return baseCohorts;
    }
    const filtered = baseCohorts.filter((coh) => !coh.departmentId || coh.departmentId === departmentId);
    return filtered.length > 0 ? filtered : baseCohorts;
  }, [cohorts, departmentId, isTrainer, user?.id]);

  // Synchronize selected cohorts when eligible cohorts change
  useEffect(() => {
    if (eligibleCohorts.length > 0) {
      setSelectedCohortIds((prev) => {
        const stillValid = prev.filter((id) => eligibleCohorts.some((c) => c.id === id));
        if (stillValid.length > 0) return stillValid;
        // Default to all eligible cohorts in the department
        return eligibleCohorts.map((c) => c.id);
      });
    } else {
      setSelectedCohortIds([]);
    }
  }, [eligibleCohorts]);

  // Selected Cohorts list
  const selectedCohortsList = useMemo(() => {
    return cohorts.filter((c) => selectedCohortIds.includes(c.id));
  }, [cohorts, selectedCohortIds]);

  // Primary active cohort for legacy single-cohort consumers
  const activeCohort = useMemo(() => {
    return selectedCohortsList[0] || eligibleCohorts[0] || cohorts[0];
  }, [selectedCohortsList, eligibleCohorts, cohorts]);

  // Eligible students across all selected cohorts (reactive — updates when peopleUsers loads)
  const cohortStudents = useMemo(() => {
    const studentUsers = peopleUsers.filter(
      (u) =>
        u.status !== 'suspended' &&
        (u.activeRole === 'student' || u.activeRole === 'learner' || !u.activeRole)
    );
    if (studentUsers.length === 0) return [];

    if (selectedCohortIds.length === 0) {
      if (departmentId && departmentId !== 'all') {
        const inDept = studentUsers.filter((u) => u.departmentId === departmentId);
        return inDept.length > 0 ? inDept : studentUsers;
      }
      return studentUsers;
    }

    const targetStudentIdsSet = new Set<string>();
    selectedCohortsList.forEach((c) => {
      if (Array.isArray(c.studentIds)) {
        c.studentIds.forEach((id) => {
          if (id) targetStudentIdsSet.add(id);
        });
      }
      const rawMembers = (c as any).members;
      if (Array.isArray(rawMembers)) {
        rawMembers.forEach((m: any) => {
          const memberId = m?.userId || m?.user?.id || (typeof m === 'string' ? m : undefined);
          if (memberId) targetStudentIdsSet.add(memberId);
        });
      }
    });

    // When batches are selected, strictly return only scholars belonging to those batches
    // (never fall back to returning all institution students).
    return studentUsers.filter(
      (u) =>
        targetStudentIdsSet.has(u.id) ||
        (u.rollNo && targetStudentIdsSet.has(u.rollNo))
    );
  }, [peopleUsers, selectedCohortIds, selectedCohortsList, departmentId]);

  // Filtered Students list by search
  const filteredStudents = useMemo(() => {
    if (!studentSearch.trim()) return cohortStudents;
    const q = studentSearch.toLowerCase().trim();
    return cohortStudents.filter(
      (s) =>
        s.displayName?.toLowerCase().includes(q) ||
        s.email?.toLowerCase().includes(q) ||
        s.rollNo?.toLowerCase().includes(q)
    );
  }, [cohortStudents, studentSearch]);

  // Eligible Faculty & Staff (reactive — updates when peopleUsers loads)
  const eligibleFacultyStaff = useMemo(() => {
    return peopleUsers.filter(
      (u) =>
        u.status !== 'suspended' &&
        (u.activeRole === 'trainer' ||
          u.activeRole === 'instructor' ||
          u.activeRole === 'platform_admin' ||
          u.activeRole === 'org_admin')
    );
  }, [peopleUsers]);

  // Filtered Faculty & Staff by search and department
  const filteredFacultyStaff = useMemo(() => {
    return eligibleFacultyStaff.filter((m) => {
      if (facultyDeptFilter !== 'all' && m.departmentId !== facultyDeptFilter) {
        return false;
      }
      if (facultySearch.trim()) {
        const q = facultySearch.toLowerCase().trim();
        const matchName = m.displayName?.toLowerCase().includes(q);
        const matchEmail = m.email?.toLowerCase().includes(q);
        const matchRole = m.activeRole?.toLowerCase().includes(q);
        const matchSpec = m.specialization?.toLowerCase().includes(q);
        if (!matchName && !matchEmail && !matchRole && !matchSpec) return false;
      }
      return true;
    });
  }, [eligibleFacultyStaff, facultySearch, facultyDeptFilter]);

  // Duration calculation
  const durationInfo = useMemo(() => {
    try {
      const [sh, sm] = startTime.split(':').map(Number);
      const [eh, em] = endTime.split(':').map(Number);
      const diff = eh * 60 + em - (sh * 60 + sm);
      if (diff <= 0) return { minutes: 0, text: 'Invalid time range', isInvalid: true };
      const hours = Math.floor(diff / 60);
      const mins = diff % 60;
      let text = '';
      if (hours > 0) text += `${hours} hr${hours > 1 ? 's' : ''} `;
      if (mins > 0) text += `${mins} min${mins > 1 ? 's' : ''}`;
      return { minutes: diff, text: `${diff} mins (${text.trim()})`, isInvalid: false };
    } catch {
      return { minutes: 60, text: '60 mins', isInvalid: false };
    }
  }, [startTime, endTime]);

  // Trainer / Cohort Schedule Conflict Check
  const trainerConflict = useMemo(() => {
    if (!date || !startTime || !endTime) return null;
    return sessions.find((s) => {
      if (sessionToEdit && s.id === sessionToEdit.id) return false;
      if (s.date !== date) return false;
      if (s.status === 'cancelled' || s.status === 'ended') return false;
      if (!s.startTime) return false;
      const sameInstructor = instructorId && s.instructorId === instructorId;
      const sameCohort = selectedCohortIds.length > 0 && s.cohortId && selectedCohortIds.includes(s.cohortId);
      if (!sameInstructor && !sameCohort) return false;
      const sEnd = s.endTime || s.startTime;
      return startTime < sEnd && endTime > s.startTime;
    });
  }, [sessions, date, startTime, endTime, instructorId, selectedCohortIds, sessionToEdit]);

  // --------------------------------------------------------------------------
  // Form Initialization & Reset
  // --------------------------------------------------------------------------
  useEffect(() => {
    if (!isOpen) return;

    setIsSuccessState(false);
    setCreatedSessionData(null);
    setCurrentStep(1);
    setShowDiscardConfirm(false);
    setIsDirty(false);
    setErrors({});
    setStudentSearch('');
    setFacultySearch('');
    setFacultyDeptFilter('all');

    if (sessionToEdit) {
      setTitle(sessionToEdit.title);
      setDepartmentId(sessionToEdit.departmentId || 'all');
      setCourseId(sessionToEdit.courseId || '');
      let cIds: string[] = [];
      if (Array.isArray(sessionToEdit.materials)) {
        const cMeta = (sessionToEdit.materials as any[]).find((m: any) => m && typeof m === 'object' && m.type === 'cohort_targets');
        if (cMeta && Array.isArray(cMeta.cohortIds)) {
          cIds = cMeta.cohortIds;
        }
      }
      if (cIds.length === 0 && sessionToEdit.cohortId) {
        cIds = [sessionToEdit.cohortId];
      }
      setSelectedCohortIds(cIds.length > 0 ? cIds : cohorts.map((c) => c.id));
      setCohortId(sessionToEdit.cohortId || (cIds[0] || ''));
      setInstructorId(sessionToEdit.instructorId);
      setDate(sessionToEdit.date || new Date().toISOString().split('T')[0]);
      setStartTime(sessionToEdit.startTime || '10:00');
      setEndTime(sessionToEdit.endTime || '11:30');
      setRoom(sessionToEdit.room || 'Hall 101');
      if (sessionToEdit.dayOfWeek) {
        setDayOfWeek(sessionToEdit.dayOfWeek);
      }
      setProvider(sessionToEdit.provider === 'Google Meet' ? 'Jitsi Meet' : (sessionToEdit.provider || 'Jitsi Meet'));
      setGoogleMeetUrl(sessionToEdit.meetingUrl || sessionToEdit.joinLink || '');
      setDescription(sessionToEdit.description || '');
      setAgenda(sessionToEdit.agenda || '');
      setRecordingEnabled(sessionToEdit.recordingEnabled ?? true);
      setRecordingUrlInput(sessionToEdit.recordingUrl || '');

      // Determine audience settings from existing session
      const isFacultyOnly =
        sessionToEdit.audienceScope === 'faculty' ||
        sessionToEdit.targetAudienceType === 'faculty_only' ||
        sessionToEdit.targetAudienceType === 'faculty_all' ||
        sessionToEdit.targetAudienceType === 'faculty_selected';

      const isCombined =
        sessionToEdit.audienceScope === 'both' ||
        sessionToEdit.targetAudienceType === 'combined';

      if (isFacultyOnly) {
        setIncludeStudents(false);
        setIncludeFaculty(true);
        setSelectedStaffIds(sessionToEdit.targetStaffIds || []);
        setFacultyAudienceType(
          sessionToEdit.targetStaffIds && sessionToEdit.targetStaffIds.length > 0 ? 'selected' : 'all_faculty'
        );
      } else if (isCombined) {
        setIncludeStudents(true);
        setIncludeFaculty(true);
        setSelectedStudentIds(sessionToEdit.targetStudentIds || []);
        setSelectedStaffIds(sessionToEdit.targetStaffIds || []);
        setStudentAudienceType(
          sessionToEdit.targetStudentIds && sessionToEdit.targetStudentIds.length > 0 ? 'selected' : 'all_cohort'
        );
        setFacultyAudienceType(
          sessionToEdit.targetStaffIds && sessionToEdit.targetStaffIds.length > 0 ? 'selected' : 'all_faculty'
        );
      } else {
        // Students only (default)
        setIncludeStudents(true);
        setIncludeFaculty(false);
        const hasSelected = sessionToEdit.targetAudienceType === 'selected_students';
        setStudentAudienceType(hasSelected ? 'selected' : 'all_cohort');
        setSelectedStudentIds(sessionToEdit.targetStudentIds || []);
      }
    } else {
      // Default clean values
      setTitle('');
      setDepartmentId('all');
      setCourseId('');
      setSelectedCohortIds(cohorts.map((c) => c.id));
      setCohortId(cohorts[0]?.id || '');
      setDescription('');
      setAgenda('');
      const todayStr = getTodayLocalDate();
      const currentStart = getCurrentLocalTime();
      setDate(todayStr);
      setStartTime(currentStart);
      setEndTime(getEndTimeFromStart(currentStart, 90));
      setDayOfWeek(getDayOfWeekFromDate(todayStr));
      setRoom('Hall 101');
      setProvider('Jitsi Meet');
      setGoogleMeetUrl('');
      setRecordingEnabled(true);
      setRecordingUrlInput('');
      setNotifyParticipants(true);

      setIncludeStudents(true);
      setStudentAudienceType('all_cohort');
      setSelectedStudentIds([]);

      setIncludeFaculty(false);
      setFacultyAudienceType('all_faculty');
      setSelectedStaffIds([]);

      if (isTrainer && user?.id) {
        setInstructorId(user.id);
      } else if (allTrainers.length > 0) {
        setInstructorId(allTrainers[0].id);
      } else if (user?.id) {
        setInstructorId(user.id);
      } else {
        setInstructorId('');
      }
    }
  }, [isOpen, sessionToEdit, isTrainer, user?.id]);

  // Handle department change - directly filters batches!
  const handleDepartmentChange = (newDeptId: string) => {
    setIsDirty(true);
    setDepartmentId(newDeptId);
    if (errors.departmentId) setErrors((prev) => ({ ...prev, departmentId: '' }));
  };

  // Cohort multi-selection helpers
  const handleToggleCohort = (cId: string) => {
    setIsDirty(true);
    setSelectedCohortIds((prev) => {
      const exists = prev.includes(cId);
      const next = exists ? prev.filter((id) => id !== cId) : [...prev, cId];
      return next;
    });
    if (errors.cohorts) setErrors((prev) => ({ ...prev, cohorts: '' }));
  };

  const handleSelectAllCohorts = () => {
    setIsDirty(true);
    if (selectedCohortIds.length === eligibleCohorts.length) {
      setSelectedCohortIds([]);
    } else {
      setSelectedCohortIds(eligibleCohorts.map((c) => c.id));
    }
    if (errors.cohorts) setErrors((prev) => ({ ...prev, cohorts: '' }));
  };

  // Handle course dependency change
  const handleCourseChange = (newCourseId: string) => {
    setIsDirty(true);
    setCourseId(newCourseId);
    const selected = courses.find((c) => c.id === newCourseId);
    if (selected && selected.departmentId && departmentId !== 'all') {
      setDepartmentId(selected.departmentId);
    }
  };

  // Student list helpers
  const handleToggleStudent = (sId: string) => {
    setIsDirty(true);
    setSelectedStudentIds((prev) =>
      prev.includes(sId) ? prev.filter((id) => id !== sId) : [...prev, sId]
    );
  };

  const handleSelectAllStudents = () => {
    setIsDirty(true);
    if (selectedStudentIds.length === cohortStudents.length) {
      setSelectedStudentIds([]);
    } else {
      setSelectedStudentIds(cohortStudents.map((s) => s.id));
    }
  };

  // Faculty list helpers
  const handleToggleStaff = (fId: string) => {
    setIsDirty(true);
    setSelectedStaffIds((prev) =>
      prev.includes(fId) ? prev.filter((id) => id !== fId) : [...prev, fId]
    );
  };

  const handleSelectAllStaff = () => {
    setIsDirty(true);
    if (selectedStaffIds.length === eligibleFacultyStaff.length) {
      setSelectedStaffIds([]);
    } else {
      setSelectedStaffIds(eligibleFacultyStaff.map((f) => f.id));
    }
  };

  // --------------------------------------------------------------------------
  // Step Validations
  // --------------------------------------------------------------------------
  const validateStep = (step: StepNumber): boolean => {
    const errs: Record<string, string> = {};

    if (step === 1) {
      const trimmedTitle = title.trim();
      if (!trimmedTitle) {
        errs.title = 'Session title is required.';
      } else {
        const existingSessions = useLiveSessionStore.getState().sessions || [];
        const duplicateSession = existingSessions.find(
          (s) =>
            s.id !== sessionToEdit?.id &&
            s.status !== 'cancelled' &&
            (s.title || '').trim().toLowerCase() === trimmedTitle.toLowerCase()
        );
        if (duplicateSession) {
          errs.title = `A live session named "${duplicateSession.title}" already exists. Please choose a unique session name.`;
        }
      }
      if (selectedCohortIds.length === 0) {
        errs.cohorts = 'Please select at least one batch / cohort.';
      }
      if (includeStudents && studentAudienceType === 'selected' && selectedStudentIds.length === 0) {
        errs.students = 'Please select at least one student, or choose "All scholars in selected batch(es)".';
      }
    }

    if (step === 2) {
      if (!instructorId) errs.instructorId = 'Session host / lead trainer is required.';
      if (!date) {
        errs.date = 'Session date is required.';
      } else if (!sessionToEdit && isDateInPast(date)) {
        errs.date = 'Cannot schedule a live class on a past date.';
      }
      if (!startTime) {
        errs.startTime = 'Start time is required.';
      } else if (!sessionToEdit && date && isDateTimeInPast(date, startTime)) {
        let isBeyondGrace = true;
        try {
          const [hh, mm] = startTime.split(':').map(Number);
          const selectedDt = new Date(`${date}T${String(hh || 0).padStart(2, '0')}:${String(mm || 0).padStart(2, '0')}:00`);
          if (Date.now() - selectedDt.getTime() <= 3 * 60 * 1000) {
            isBeyondGrace = false;
          }
        } catch {}
        if (isBeyondGrace) {
          errs.startTime = 'Start time cannot be in the past for today.';
        }
      }
      if (!endTime) errs.endTime = 'End time is required.';
      if (durationInfo.isInvalid) {
        errs.endTime = 'End time must be later than start time.';
      } else if (trainerConflict) {
        errs.endTime = `Schedule conflict: "${trainerConflict.title}" is already scheduled from ${trainerConflict.startTime} to ${trainerConflict.endTime || trainerConflict.startTime} on ${date}.`;
      }

      // Participant Scope Validation
      if (!includeStudents && !includeFaculty) {
        errs.audience = 'Please select at least one audience: Students or Faculty & Staff.';
      } else {
        if (includeStudents && studentAudienceType === 'selected' && selectedStudentIds.length === 0) {
          errs.students = 'Please select at least one student, or choose "All eligible students in cohort".';
        }
        if (includeFaculty && facultyAudienceType === 'selected' && selectedStaffIds.length === 0) {
          errs.faculty = 'Please select at least one faculty member, or choose "All eligible faculty & staff".';
        }
      }
    }

    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const modalBodyRef = useRef<HTMLDivElement | null>(null);

  // Step transitions
  const handleNextStep = () => {
    if (validateStep(currentStep)) {
      if (currentStep < 3) {
        setCurrentStep((prev) => (prev + 1) as StepNumber);
        modalBodyRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      }
    } else {
      modalBodyRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handlePrevStep = () => {
    setErrors({});
    if (currentStep > 1) {
      setCurrentStep((prev) => (prev - 1) as StepNumber);
      modalBodyRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  // Close attempt
  const handleAttemptClose = () => {
    if (isDirty && !isSuccessState) {
      setShowDiscardConfirm(true);
    } else {
      onClose();
    }
  };

  // --------------------------------------------------------------------------
  // Final Submission (Schedule or Save as Draft)
  // --------------------------------------------------------------------------
  const handleFinalSubmit = async (asDraft: boolean = false) => {
    if (isSubmitting) return;
    if (!validateStep(1) || !validateStep(2)) {
      return;
    }
    setIsSubmitting(true);

    const hostTrainer = allTrainers.find((t) => t.id === instructorId) || user;

    const finalStudentIds = includeStudents
      ? studentAudienceType === 'all_cohort'
        ? cohortStudents.map((s) => s.id)
        : selectedStudentIds
      : [];

    const finalStaffIds = includeFaculty
      ? facultyAudienceType === 'all_faculty'
        ? eligibleFacultyStaff.map((f) => f.id)
        : selectedStaffIds
      : [];

    const totalParticipants = finalStudentIds.length + finalStaffIds.length;

    const audienceScope: 'students' | 'faculty' | 'both' =
      includeStudents && includeFaculty ? 'both' : includeFaculty ? 'faculty' : 'students';

    const targetAudienceType =
      audienceScope === 'faculty'
        ? facultyAudienceType === 'all_faculty'
          ? 'faculty_all'
          : 'faculty_selected'
        : audienceScope === 'both'
        ? 'combined'
        : studentAudienceType === 'all_cohort'
        ? 'all_cohort'
        : 'selected_students';

    const finalMeetingUrl =
      provider === 'Google Meet'
        ? sessionToEdit
          ? googleMeetUrl.trim()
          : ''
        : provider.includes('Zoom')
        ? googleMeetUrl.trim()
        : provider.includes('Teams')
        ? googleMeetUrl.trim()
        : googleMeetUrl.trim();

    const selectedCohortsList = cohorts.filter((c) => selectedCohortIds.includes(c.id));
    const cohortDisplayTitle =
      selectedCohortsList.length === 0
        ? 'All Batches'
        : selectedCohortsList.length === 1
        ? selectedCohortsList[0].name
        : `${selectedCohortsList.length} Batches (${selectedCohortsList.map((c) => c.name).join(', ')})`;

    const primaryCohortId = selectedCohortIds[0] || undefined;
    const selectedCourseObj = courseId ? courses.find((c) => c.id === courseId) : undefined;
    const finalDepartmentId = departmentId !== 'all' ? departmentId : (selectedCourseObj?.departmentId || undefined);

    const payload = {
      title: title.trim(),
      departmentId: finalDepartmentId,
      courseId: courseId || undefined,
      courseTitle: selectedCourseObj?.title || undefined,
      cohortId: primaryCohortId,
      cohortName: cohortDisplayTitle,
      targetCohortIds: selectedCohortIds,
      materials: [
        {
          type: 'cohort_targets',
          cohortIds: selectedCohortIds,
          cohortNames: selectedCohortsList.map((c) => c.name),
          studentIds: finalStudentIds,
          studentAudienceType,
        },
      ],
      instructorId: hostTrainer?.id || user?.id || 'u-004',
      instructorName: hostTrainer?.displayName || 'Dr. James Wilson',
      date,
      dayOfWeek,
      startTime,
      endTime,
      room: room.trim() || 'Hall 101',
      createdBy: sessionToEdit?.createdBy || user?.id,
      createdRole: sessionToEdit?.createdRole || user?.activeRole,
      duration: durationInfo.minutes,
      durationMinutes: durationInfo.minutes,
      timezone: 'Asia/Kolkata (IST)',
      capacity: activeCohort?.capacity || 35,
      enrolledCount: totalParticipants,
      provider,
      meetingUrl: finalMeetingUrl,
      joinLink: finalMeetingUrl,
      recordingPolicy: recordingEnabled ? 'Cloud Recorded with automated AI transcript' : 'Not recorded',
      recordingEnabled,
      recordingUrl: recordingUrlInput.trim() || undefined,
      description: description.trim(),
      agenda: agenda.trim(),
      targetAudienceType,
      targetStudentIds: finalStudentIds,
      targetStaffIds: finalStaffIds,
      audienceScope,
      status: 'scheduled' as const,
      isDraft: asDraft,
    };

    let result;
    try {
      if (sessionToEdit) {
        result = await updateSession({ ...sessionToEdit, ...payload }, notifyParticipants && !asDraft);
      } else {
        result = await addSession(payload, notifyParticipants && !asDraft);
      }
    } catch (err: any) {
      const msg = err?.message || 'Schedule conflict: Unable to assign trainer at this time.';
      setErrors((prev) => ({ ...prev, endTime: msg }));
      setIsSubmitting(false);
      return;
    }

    setIsSubmitting(false);
    setCreatedSessionData(result.session);
    setIsSuccessState(true);

    if (asDraft) {
      onSuccess?.(`Live session draft "${title}" saved successfully.`);
      onClose();
    } else {
      onSuccess?.(`Live session "${title}" scheduled successfully.`);
    }
  };

  const handleCopyLink = () => {
    if (!createdSessionData?.meetingUrl) return;
    navigator.clipboard.writeText(createdSessionData.meetingUrl);
    setIsCopied(true);
    setTimeout(() => setIsCopied(false), 2000);
  };

  if (!isOpen) return null;

  const selectedDeptObj = useDepartmentStore.getState().departments.find((d) => d.id === departmentId);
  const selectedCourseObj = useCourseStore.getState().courses.find((c) => c.id === courseId);
  const selectedCohortObj = cohorts.find((c) => c.id === cohortId);
  const selectedHostObj = allTrainers.find((t) => t.id === instructorId) || user;

  const totalCalculatedParticipants =
    (includeStudents
      ? studentAudienceType === 'all_cohort'
        ? cohortStudents.length
        : selectedStudentIds.length
      : 0) +
    (includeFaculty
      ? facultyAudienceType === 'all_faculty'
        ? eligibleFacultyStaff.length
        : selectedStaffIds.length
      : 0);

  return (
    <div
      className="modal-overlay"
      onClick={handleAttemptClose}
      style={{
        zIndex: 50,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px',
        background: 'var(--bg-overlay)',
        backdropFilter: 'blur(6px)',
      }}
    >
      <style>{`
        @keyframes slsFadeIn {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        @keyframes slsModalEnter {
          from { opacity: 0; transform: translateY(14px) scale(0.97); }
          to { opacity: 1; transform: translateY(0) scale(1); }
        }
        @keyframes slsStepSlide {
          from { opacity: 0; transform: translateX(12px); }
          to { opacity: 1; transform: translateX(0); }
        }
        @keyframes slsPulseRing {
          0%, 100% { box-shadow: 0 0 0 0 rgba(99, 102, 241, 0.35); }
          50% { box-shadow: 0 0 0 6px rgba(99, 102, 241, 0); }
        }
        @keyframes slsSuccessPop {
          0% { opacity: 0; transform: scale(0.7); }
          65% { opacity: 1; transform: scale(1.08); }
          100% { opacity: 1; transform: scale(1); }
        }
        .sls-overlay-enter {
          animation: slsFadeIn 0.2s ease-out both;
        }
        .sls-modal-enter {
          animation: slsModalEnter 0.28s cubic-bezier(0.16, 1, 0.3, 1) both;
        }
        .sls-step-active {
          animation: slsPulseRing 2s ease-in-out infinite;
          transform: scale(1.06);
        }
        .sls-step-panel {
          animation: slsStepSlide 0.24s cubic-bezier(0.16, 1, 0.3, 1) both;
        }
        .sls-success-pop {
          animation: slsSuccessPop 0.38s cubic-bezier(0.16, 1, 0.3, 1) both;
        }
        .sls-modal-enter .btn {
          transition: transform 0.16s ease, box-shadow 0.16s ease, background 0.2s ease;
        }
        .sls-modal-enter .btn:hover:not(:disabled) {
          transform: translateY(-1px);
        }
        .sls-modal-enter .btn:active:not(:disabled) {
          transform: translateY(0);
        }
      `}</style>
      <div
        className="card sls-modal-enter"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: '860px',
          maxHeight: '90vh',
          display: 'flex',
          flexDirection: 'column',
          background: 'var(--bg-surface)',
          borderRadius: '16px',
          border: '1px solid var(--border-subtle)',
          boxShadow: 'var(--shadow-xl)',
          overflow: 'hidden',
          position: 'relative',
        }}
      >
        {/* ======================================================== */}
        {/* FIXED HEADER: TITLE & 3-STEP PROGRESS INDICATOR          */}
        {/* ======================================================== */}
        <div
          style={{
            padding: '20px 24px 16px',
            borderBottom: '1px solid var(--border-subtle)',
            background: 'linear-gradient(135deg, rgba(84, 71, 255, 0.08) 0%, rgba(236, 72, 153, 0.05) 100%)',
            flexShrink: 0,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    width: '32px',
                    height: '32px',
                    borderRadius: '10px',
                    background: 'linear-gradient(135deg, #5447FF 0%, #EC4899 100%)',
                    color: '#FFFFFF',
                    boxShadow: '0 4px 12px rgba(84, 71, 255, 0.3)',
                  }}
                >
                  <Video size={16} />
                </span>
                <h2 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 800 }}>
                  {sessionToEdit ? _ts('edit_live_session_0ba641') : _ts('schedule_live_session_c8f70f')}
                </h2>
              </div>
              <p style={{ margin: '4px 0 0 42px', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                {_ts('configure_academic_parameters_le_3636b9')}
              </p>
            </div>

            <button
              type="button"
              onClick={handleAttemptClose}
              className="btn btn-secondary btn-sm"
              style={{ padding: '6px', borderRadius: '8px', color: 'var(--text-muted)' }}
              title={_ts('close_dialog_47175f')}
            >
              <X size={18} />
            </button>
          </div>

          {/* 3-STEP PROGRESS STEPPER */}
          {!isSuccessState && (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', position: 'relative' }}>
              {[
                { number: 1, title: _ts('session_details_400f6c'), caption: 'Academic & Batches' },
                { number: 2, title: _ts('host_schedule_0a5fd7'), caption: 'Host, Timing & Platform' },
                { number: 3, title: _ts('review_schedule_95f01b'), caption: 'Summary & Confirmation' },
              ].map((s, idx) => {
                const isActive = currentStep === s.number;
                const isCompleted = currentStep > s.number;

                return (
                  <React.Fragment key={s.number}>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '10px',
                        cursor: isCompleted ? 'pointer' : 'default',
                      }}
                      onClick={() => {
                        if (isCompleted) {
                          setErrors({});
                          setCurrentStep(s.number as StepNumber);
                        }
                      }}
                    >
                      <div
                        className={isActive ? 'sls-step-active' : undefined}
                        style={{
                          width: '32px',
                          height: '32px',
                          borderRadius: '50%',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontWeight: 700,
                          fontSize: '0.85rem',
                          background: isActive
                            ? 'linear-gradient(135deg, #5447FF 0%, #8B5CF6 100%)'
                            : isCompleted
                            ? 'linear-gradient(135deg, #10B981 0%, #059669 100%)'
                            : 'var(--bg-input)',
                          color: isActive || isCompleted ? '#ffffff' : 'var(--text-muted)',
                          border: isActive || isCompleted ? 'none' : '1px solid var(--border-subtle)',
                          transition: 'all 0.25s cubic-bezier(0.16, 1, 0.3, 1)',
                        }}
                      >
                        {isCompleted ? <Check size={16} /> : s.number}
                      </div>
                      <div>
                        <div
                          style={{
                            fontSize: '0.825rem',
                            fontWeight: isActive ? 700 : 600,
                            color: isActive ? 'var(--text-main)' : 'var(--text-secondary)',
                          }}
                        >
                          {s.title}
                        </div>
                        <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>{s.caption}</div>
                      </div>
                    </div>

                    {idx < 2 && (
                      <div
                        style={{
                          flex: 1,
                          height: '2px',
                          margin: '0 16px',
                          background: currentStep > idx + 1 ? 'var(--success)' : 'var(--border-subtle)',
                          transition: 'background 0.35s ease',
                        }}
                      />
                    )}
                  </React.Fragment>
                );
              })}
            </div>
          )}
        </div>

        {/* ======================================================== */}
        {/* SCROLLABLE BODY                                          */}
        {/* ======================================================== */}
        <div
          ref={modalBodyRef}
          style={{
            padding: '24px',
            overflowY: 'auto',
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            gap: '20px',
          }}
        >
          {/* SUCCESS SCREEN */}
          {isSuccessState && createdSessionData ? (
            <div
              className="sls-step-panel"
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                textAlign: 'center',
                padding: '24px 16px',
                gap: '16px',
              }}
            >
              <div
                className="sls-success-pop"
                style={{
                  width: '64px',
                  height: '64px',
                  borderRadius: '50%',
                  background: '#dcfce7',
                  border: '2px solid #22c55e',
                  color: '#16a34a',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  boxShadow: '0 4px 16px rgba(34, 197, 94, 0.25)',
                }}
              >
                <CheckCircle2 size={36} />
              </div>

              <div>
                <h3 style={{ margin: '0 0 6px 0', fontSize: '1.4rem', fontWeight: 800 }}>
                  {_ts('live_session_scheduled_successfu_2a440c')}
                </h3>
                <p style={{ margin: 0, fontSize: '0.875rem', color: 'var(--text-secondary)', maxWidth: '520px' }}>
                  {_ts('the_session_is_now_published_on__4de90e')}
                </p>
              </div>

              {/* Summary Card of Created Session */}
              <div
                style={{
                  width: '100%',
                  maxWidth: '560px',
                  background: 'var(--bg-card)',
                  borderRadius: '12px',
                  border: '1px solid var(--border-subtle)',
                  padding: '18px',
                  textAlign: 'left',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '12px',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <div>
                    <span className="badge badge-primary font-mono" style={{ fontSize: '0.7rem', marginBottom: '4px' }}>
                      {createdSessionData.id}
                    </span>
                    <h4 style={{ margin: '4px 0 0 0', fontSize: '1.05rem', fontWeight: 700 }}>
                      {createdSessionData.title}
                    </h4>
                  </div>
                  <span className="badge badge-active">{_ts('scheduled_2b7dab')}</span>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                  <div><strong>{_ts('date_0d8d58')}</strong> {createdSessionData.date}</div>
                  <div><strong>{_ts('time_421b12')}</strong> {createdSessionData.startTime} – {createdSessionData.endTime}</div>
                  <div><strong>{_ts('host_877bf8')}</strong> {createdSessionData.instructorName}</div>
                  <div><strong>{_ts('provider_6105eb')}</strong> {createdSessionData.provider}</div>
                  <div><strong>{_ts('participants_6d5f18')}</strong> {createdSessionData.enrolledCount} {_ts('invited_0f9642')}</div>
                  <div><strong>{_ts('audience_a1990e')}</strong> {createdSessionData.audienceScope === 'both' ? _ts('students_faculty_3cea9f') : createdSessionData.audienceScope === 'faculty' ? 'Faculty/Staff Only' : 'Students Only'}</div>
                </div>

                {/* Meeting Link Box */}
                {createdSessionData.meetingUrl && (
                  <div
                    style={{
                      marginTop: '6px',
                      padding: '10px 14px',
                      background: 'var(--bg-input)',
                      borderRadius: '8px',
                      border: '1px solid var(--border-subtle)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '10px',
                    }}
                  >
                    <span style={{ fontSize: '0.78rem', color: 'var(--text-main)', fontFamily: 'monospace', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {createdSessionData.meetingUrl}
                    </span>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={handleCopyLink}
                      style={{ gap: '4px', fontSize: '0.72rem', flexShrink: 0 }}
                    >
                      {isCopied ? <CheckCheck size={12} color="var(--success)" /> : <Copy size={12} />}
                      {isCopied ? _ts('copied_a588b1') : _ts('copy_5fb635')}
                    </button>
                  </div>
                )}
              </div>

              <button
                type="button"
                className="btn btn-primary"
                onClick={onClose}
                style={{ padding: '10px 28px', fontWeight: 700, borderRadius: '8px', marginTop: '8px' }}
              >
                {_ts('done_return_to_live_sessions_6a364a')}
              </button>
            </div>
          ) : (
            <>
              {/* ======================================================== */}
              {/* STEP 1: SESSION DETAILS                                  */}
              {/* ======================================================== */}
              {currentStep === 1 && (
                <div key="step-1" className="sls-step-panel" style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                  {/* Session Title */}
                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '6px', color: 'var(--text-main)' }}>
                      {_ts('session_title_b918d6')} <span style={{ color: 'var(--danger)' }}>*</span>
                    </label>
                    <input
                      type="text"
                      className="input"
                      placeholder={_ts('e_g_advanced_architecture_implem_a72c75')}
                      value={title}
                      onChange={(e) => {
                        setIsDirty(true);
                        setTitle(e.target.value);
                        if (errors.title) setErrors((prev) => ({ ...prev, title: '' }));
                      }}
                      style={{ height: '42px', fontSize: '0.9rem', borderColor: errors.title ? 'var(--danger)' : undefined }}
                    />
                    {errors.title && (
                      <span style={{ fontSize: '0.75rem', color: 'var(--danger)', marginTop: '4px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <AlertCircle size={13} /> {errors.title}
                      </span>
                    )}
                  </div>

                  {/* Academic Department (Directly filters Batches) */}
                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '6px', color: 'var(--text-main)' }}>
                      {_ts('academic_department_e14218')} <span style={{ color: 'var(--danger)' }}>*</span>
                    </label>
                    <select
                      className="input"
                      value={departmentId}
                      onChange={(e) => handleDepartmentChange(e.target.value)}
                      style={{ height: '40px', fontSize: '0.85rem' }}
                    >
                      <option value="all">{_ts('all_academic_departments_entire__17e973')}</option>
                      {departments.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name} ({d.code})
                        </option>
                      ))}
                    </select>
                    <span style={{ display: 'block', fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                      {_ts('filters_the_available_batches_an_adadaf')}
                    </span>
                  </div>

                  {/* Cohort / Class / Batch Multi-Selection */}
                  <div
                    style={{
                      background: 'var(--bg-card)',
                      borderRadius: '12px',
                      border: errors.cohorts ? '1px solid var(--danger)' : '1px solid var(--border-subtle)',
                      padding: '16px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '12px',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <Layers size={18} color="var(--primary)" />
                        <div>
                          <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 700, margin: 0, color: 'var(--text-main)' }}>
                            {_ts('target_cohort_s_batch_es_d0380e')} <span style={{ color: 'var(--danger)' }}>*</span>
                          </label>
                          <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                            {_ts('multi_select_one_multiple_or_all_daa90c')}
                          </span>
                        </div>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={handleSelectAllCohorts}
                          style={{ fontSize: '0.72rem', height: '28px', padding: '0 10px' }}
                        >
                          {selectedCohortIds.length === eligibleCohorts.length ? _ts('deselect_all_ddda55') : _ts('select_all_batches_5792b5')}
                        </button>
                        <span
                          className="badge badge-primary font-mono"
                          style={{ fontSize: '0.72rem', padding: '3px 8px' }}
                        >
                          {selectedCohortIds.length} {_ts('of_8bf885')} {eligibleCohorts.length} {_ts('batches_selected_664188')}
                        </span>
                      </div>
                    </div>

                    {errors.cohorts && (
                      <span style={{ fontSize: '0.75rem', color: 'var(--danger)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <AlertCircle size={13} /> {errors.cohorts}
                      </span>
                    )}

                    {/* Batch Selection Cards Grid */}
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))',
                        gap: '10px',
                        maxHeight: '180px',
                        overflowY: 'auto',
                        padding: '2px',
                      }}
                    >
                      {eligibleCohorts.length === 0 ? (
                        <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', padding: '12px', textAlign: 'center', gridColumn: '1 / -1' }}>
                          {_ts('no_cohorts_or_batches_found_in_t_424768')}
                        </div>
                      ) : (
                        eligibleCohorts.map((coh) => {
                          const isSelected = selectedCohortIds.includes(coh.id);
                          const studentCount = coh.learnerCount || (coh.studentIds?.length || 0);
                          const dept = departments.find((d) => d.id === coh.departmentId);
                          return (
                            <div
                              key={coh.id}
                              onClick={() => handleToggleCohort(coh.id)}
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: '10px',
                                padding: '10px 12px',
                                borderRadius: '8px',
                                border: isSelected ? '1px solid var(--primary)' : '1px solid var(--border-subtle)',
                                background: isSelected ? 'rgba(56, 189, 248, 0.08)' : 'var(--bg-surface)',
                                cursor: 'pointer',
                                transition: 'all 0.15s ease',
                              }}
                            >
                              <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={() => {}}
                                style={{ width: '16px', height: '16px', accentColor: 'var(--primary)', cursor: 'pointer', flexShrink: 0 }}
                              />
                              <div style={{ flex: 1, minWidth: 0 }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', overflow: 'hidden' }}>
                                  <span style={{ fontWeight: 700, fontSize: '0.825rem', color: isSelected ? 'var(--primary)' : 'var(--text-main)', whiteSpace: 'nowrap', textOverflow: 'ellipsis', overflow: 'hidden' }}>
                                    {coh.name}
                                  </span>
                                  {coh.code && (
                                    <span style={{ fontSize: '0.68rem', padding: '1px 6px', borderRadius: '4px', background: 'var(--bg-input)', color: 'var(--text-secondary)', border: '1px solid var(--border-subtle)', flexShrink: 0 }}>
                                      {coh.code}
                                    </span>
                                  )}
                                </div>
                                <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: '2px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                                  <span>👥 {studentCount} {_ts('scholars_6aa1a0')}</span>
                                  {dept && departmentId === 'all' && (
                                    <span>{_ts('bull_8d0ebc')} {dept.code || dept.name}</span>
                                  )}
                                </div>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>

                  {/* Student Audience Selection (Directly in Step 1!) */}
                  <div
                    style={{
                      background: 'var(--bg-card)',
                      borderRadius: '12px',
                      border: errors.students ? '1px solid var(--danger)' : '1px solid var(--border-subtle)',
                      padding: '16px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '12px',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <GraduationCap size={18} color="var(--primary)" />
                        <div>
                          <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 700, margin: 0, color: 'var(--text-main)' }}>
                            {_ts('student_audience_selection_ab3baf')} <span style={{ color: 'var(--danger)' }}>*</span>
                          </label>
                          <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                            {_ts('invite_all_scholars_in_the_selec_c7e1b3')}
                          </span>
                        </div>
                      </div>

                      <span
                        className="badge badge-primary font-mono"
                        style={{ fontSize: '0.72rem', padding: '3px 8px' }}
                      >
                        {studentAudienceType === 'all_cohort'
                          ? `All ${cohortStudents.length} Scholars Selected`
                          : `${selectedStudentIds.length} of ${cohortStudents.length} Students Selected`}
                      </span>
                    </div>

                    {/* Radio Options */}
                    <div style={{ display: 'flex', gap: '20px', flexWrap: 'wrap', padding: '4px 0' }}>
                      <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.825rem', cursor: 'pointer', fontWeight: studentAudienceType === 'all_cohort' ? 700 : 500 }}>
                        <input
                          type="radio"
                          name="studentAudienceTypeStep1"
                          checked={studentAudienceType === 'all_cohort'}
                          onChange={() => {
                            setIsDirty(true);
                            setStudentAudienceType('all_cohort');
                            if (errors.students) setErrors((prev) => ({ ...prev, students: '' }));
                          }}
                          style={{ accentColor: 'var(--primary)' }}
                        />
                        <span>{_ts('all_scholars_in_selected_batch_e_a862ab')}{cohortStudents.length})</span>
                      </label>

                      <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.825rem', cursor: 'pointer', fontWeight: studentAudienceType === 'selected' ? 700 : 500 }}>
                        <input
                          type="radio"
                          name="studentAudienceTypeStep1"
                          checked={studentAudienceType === 'selected'}
                          onChange={() => {
                            setIsDirty(true);
                            setStudentAudienceType('selected');
                          }}
                          style={{ accentColor: 'var(--primary)' }}
                        />
                        <span>{_ts('select_specific_students_352311')}</span>
                      </label>
                    </div>

                    {errors.students && (
                      <span style={{ fontSize: '0.75rem', color: 'var(--danger)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <AlertCircle size={13} /> {errors.students}
                      </span>
                    )}

                    {/* Specific Student Selection Box */}
                    {studentAudienceType === 'selected' && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '4px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                          <div style={{ position: 'relative', flex: 1, minWidth: '220px' }}>
                            <Search size={14} style={{ position: 'absolute', left: '10px', top: '10px', color: 'var(--text-muted)' }} />
                            <input
                              type="text"
                              className="input"
                              placeholder={_ts('search_by_student_name_roll_no_o_1d1b33')}
                              value={studentSearch}
                              onChange={(e) => setStudentSearch(e.target.value)}
                              style={{ paddingLeft: '32px', height: '34px', fontSize: '0.8rem' }}
                            />
                          </div>

                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={handleSelectAllStudents}
                              style={{ fontSize: '0.72rem', height: '32px', padding: '0 10px' }}
                            >
                              {selectedStudentIds.length === cohortStudents.length ? _ts('deselect_all_ddda55') : _ts('select_all_45e96c')}
                            </button>
                            <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
                              {selectedStudentIds.length} {_ts('of_8bf885')} {cohortStudents.length} {_ts('selected_ef7de3')}
                            </span>
                          </div>
                        </div>

                        {/* Scrollable Student Items */}
                        <div
                          style={{
                            maxHeight: '190px',
                            overflowY: 'auto',
                            border: '1px solid var(--border-subtle)',
                            borderRadius: '8px',
                            background: 'var(--bg-input)',
                            padding: '4px',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '2px',
                          }}
                        >
                          {filteredStudents.length === 0 ? (
                            <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', padding: '12px', textAlign: 'center' }}>
                              {_ts('no_students_found_matching_your__b4b8af')}
                            </div>
                          ) : (
                            filteredStudents.map((s) => {
                              const isSelected = selectedStudentIds.includes(s.id);
                              return (
                                <div
                                  key={s.id}
                                  onClick={() => handleToggleStudent(s.id)}
                                  style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '10px',
                                    padding: '6px 10px',
                                    borderRadius: '6px',
                                    cursor: 'pointer',
                                    background: isSelected ? 'var(--primary-light)' : 'transparent',
                                    fontSize: '0.8rem',
                                    transition: 'background 0.15s ease',
                                  }}
                                >
                                  <input
                                    type="checkbox"
                                    checked={isSelected}
                                    onChange={() => {}}
                                    style={{ accentColor: 'var(--primary)', cursor: 'pointer' }}
                                  />
                                  <div
                                    style={{
                                      width: '26px',
                                      height: '26px',
                                      borderRadius: '50%',
                                      background: 'var(--primary)',
                                      color: '#fff',
                                      display: 'flex',
                                      alignItems: 'center',
                                      justifyContent: 'center',
                                      fontSize: '0.72rem',
                                      fontWeight: 700,
                                      flexShrink: 0,
                                    }}
                                  >
                                    {(s.displayName || s.firstName || 'S').charAt(0).toUpperCase()}
                                  </div>
                                  <div style={{ flex: 1, minWidth: 0 }}>
                                    <div style={{ fontWeight: 600, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                                      <span>{s.displayName || `${s.firstName} ${s.lastName}`}</span>
                                      {s.rollNo && (
                                        <span className="badge font-mono" style={{ fontSize: '0.65rem', padding: '1px 5px' }}>
                                          {s.rollNo}
                                        </span>
                                      )}
                                    </div>
                                    <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                                      {s.email}
                                    </div>
                                  </div>
                                </div>
                              );
                            })
                          )}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Session Description (Optional) */}
                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '6px', color: 'var(--text-main)' }}>
                      {_ts('session_description_5b7302')} <span style={{ fontWeight: 400, color: 'var(--text-muted)' }}>{_ts('optional_d9e6f3')}</span>
                    </label>
                    <textarea
                      className="input"
                      rows={2}
                      placeholder={_ts('brief_overview_of_lecture_object_a86e46')}
                      value={description}
                      onChange={(e) => {
                        setIsDirty(true);
                        setDescription(e.target.value);
                      }}
                      style={{ fontSize: '0.85rem', resize: 'vertical' }}
                    />
                  </div>

                  {/* Session Agenda (Optional) */}
                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '6px', color: 'var(--text-main)' }}>
                      {_ts('session_agenda_b7cff7')} <span style={{ fontWeight: 400, color: 'var(--text-muted)' }}>{_ts('optional_d9e6f3')}</span>
                    </label>
                    <textarea
                      className="input"
                      rows={2}
                      placeholder="1. Architecture Overview&#10;2. Live Demonstration&#10;3. Interactive Q&A"
                      value={agenda}
                      onChange={(e) => {
                        setIsDirty(true);
                        setAgenda(e.target.value);
                      }}
                      style={{ fontSize: '0.85rem', resize: 'vertical' }}
                    />
                  </div>
                </div>
              )}

              {/* ======================================================== */}
              {/* STEP 2: HOST, SCHEDULE & PARTICIPANTS                    */}
              {/* ======================================================== */}
              {currentStep === 2 && (
                <div key="step-2" className="sls-step-panel" style={{ display: 'flex', flexDirection: 'column', gap: '22px' }}>
                  {/* SUBSECTION A: HOST & SCHEDULE */}
                  <div
                    style={{
                      background: 'var(--bg-card)',
                      borderRadius: '12px',
                      border: '1px solid var(--border-subtle)',
                      padding: '18px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '16px',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <Calendar size={18} color="var(--primary)" />
                        <h3 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 700 }}>{_ts('host_timetable_schedule_b2f162')}</h3>
                      </div>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => {
                          const today = getTodayLocalDate();
                          const currentT = getCurrentLocalTime();
                          setDate(today);
                          setStartTime(currentT);
                          setEndTime(getEndTimeFromStart(currentT, 90));
                          setDayOfWeek(getDayOfWeekFromDate(today));
                          setIsDirty(true);
                        }}
                        style={{ fontSize: '0.74rem', padding: '3px 10px', height: '28px', color: '#38bdf8', borderColor: 'rgba(56, 189, 248, 0.35)', gap: '4px' }}
                        title={_ts('set_to_today_s_date_and_current__f7c261')}
                      >
                        {_ts('set_to_current_time_live_now_3a0bb0')}
                      </button>
                    </div>

                    {/* Lead Host */}
                    <div>
                      <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '6px', color: 'var(--text-main)' }}>
                        {_ts('session_host_lead_trainer_36aaca')} <span style={{ color: 'var(--danger)' }}>*</span>
                      </label>
                      <select
                        className="input"
                        value={instructorId}
                        onChange={(e) => {
                          setIsDirty(true);
                          setInstructorId(e.target.value);
                        }}
                        style={{ height: '40px', fontSize: '0.85rem' }}
                      >
                        {allTrainers.length === 0 && (
                          <option value="">{_ts('no_trainers_available_77d4c7')}</option>
                        )}
                        {allTrainers.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.displayName} ({t.rollNo || (t.activeRole === 'org_admin' ? 'Institution Admin' : 'Lead Faculty')}{_ts('bull_8b949a')} {t.specialization || t.activeRole?.toUpperCase()}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Date and Time Grid */}
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '14px' }}>
                      <div>
                        <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '6px', color: 'var(--text-main)' }}>
                          {_ts('session_date_161a2e')} <span style={{ color: 'var(--danger)' }}>*</span>
                        </label>
                        <input
                          type="date"
                          min={sessionToEdit ? undefined : getLocalTodayStr()}
                          className="input"
                          value={date}
                          onChange={(e) => {
                            setIsDirty(true);
                            const val = e.target.value;
                            setDate(val);
                            if (val) {
                              setDayOfWeek(getDayOfWeekFromDate(val));
                            }
                          }}
                          style={{ height: '40px', fontSize: '0.85rem' }}
                        />
                      </div>

                      <div>
                        <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '6px', color: 'var(--text-main)' }}>
                          {_ts('timetable_weekday_658767')} <span style={{ color: 'var(--primary)' }}>*</span>
                        </label>
                        <select
                          className="input"
                          value={dayOfWeek}
                          onChange={(e) => {
                            setIsDirty(true);
                            setDayOfWeek(e.target.value as any);
                          }}
                          style={{ height: '40px', fontSize: '0.85rem' }}
                        >
                          <option value="Monday">{_ts('monday_6f8522')}</option>
                          <option value="Tuesday">{_ts('tuesday_579231')}</option>
                          <option value="Wednesday">{_ts('wednesday_796c16')}</option>
                          <option value="Thursday">{_ts('thursday_78ae6f')}</option>
                          <option value="Friday">{_ts('friday_c33b13')}</option>
                          <option value="Saturday">{_ts('saturday_8b7051')}</option>
                          <option value="Sunday">{_ts('sunday_9d1a09')}</option>
                        </select>
                      </div>

                      <div>
                        <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '6px', color: 'var(--text-main)' }}>
                          {_ts('start_time_2bbc84')} <span style={{ color: 'var(--danger)' }}>*</span>
                        </label>
                        <input
                          type="time"
                          className="input"
                          value={startTime}
                          onChange={(e) => {
                            setIsDirty(true);
                            setStartTime(e.target.value);
                          }}
                          style={{ height: '40px', fontSize: '0.85rem' }}
                        />
                      </div>

                      <div>
                        <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '6px', color: 'var(--text-main)' }}>
                          {_ts('end_time_c91a57')} <span style={{ color: 'var(--danger)' }}>*</span>
                        </label>
                        <input
                          type="time"
                          className="input"
                          value={endTime}
                          onChange={(e) => {
                            setIsDirty(true);
                            setEndTime(e.target.value);
                          }}
                          style={{ height: '40px', fontSize: '0.85rem', borderColor: errors.endTime ? 'var(--danger)' : undefined }}
                        />
                      </div>

                      <div>
                        <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '6px', color: 'var(--text-main)' }}>
                          {_ts('campus_room_location_6802c4')}
                        </label>
                        <input
                          type="text"
                          className="input"
                          placeholder={_ts('e_g_hall_101_lab_b_virtual_room__f606af')}
                          value={room}
                          onChange={(e) => {
                            setIsDirty(true);
                            setRoom(e.target.value);
                          }}
                          style={{ height: '40px', fontSize: '0.85rem' }}
                        />
                      </div>
                    </div>

                    {/* Calculated Duration & Conflict Notification */}
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', fontSize: '0.8rem' }}>
                      <span style={{ color: durationInfo.isInvalid ? 'var(--danger)' : 'var(--text-secondary)' }}>
                        <strong>{_ts('duration_683115')}</strong> {durationInfo.text} {_ts('bull_scheduled_in_institution_lo_12407f')}
                      </span>

                      {trainerConflict && (
                        <span style={{ color: 'var(--warning)', display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '0.75rem', fontWeight: 600 }}>
                          <AlertTriangle size={13} />
                          {_ts('host_already_has_a_lecture_on_cc8008')} {date} {_ts('at_7d0db3')} {trainerConflict.startTime}
                        </span>
                      )}
                    </div>

                    {errors.endTime && (
                      <span style={{ fontSize: '0.75rem', color: 'var(--danger)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <AlertCircle size={13} /> {errors.endTime}
                      </span>
                    )}
                  </div>

                  {/* SUBSECTION B: AUTOMATIC GOOGLE MEET VIRTUAL CLASSROOM */}
                  <div
                    style={{
                      background: 'linear-gradient(135deg, rgba(0, 172, 71, 0.08) 0%, rgba(59, 130, 246, 0.05) 100%)',
                      borderRadius: '12px',
                      border: '1.5px solid rgba(0, 172, 71, 0.28)',
                      padding: '16px 18px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      flexWrap: 'wrap',
                      gap: '12px',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                      <div
                        style={{
                          width: '40px',
                          height: '40px',
                          borderRadius: '10px',
                          background: 'rgba(0, 172, 71, 0.15)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0,
                        }}
                      >
                        <GoogleMeetIcon size={22} />
                      </div>
                      <div style={{ flex: 1 }}>
                        {provider === 'Jitsi Meet' || provider === 'Google Meet' ? (
                          <>
                            <div style={{ fontWeight: 800, fontSize: '0.92rem', color: 'var(--text-main)' }}>
                              Automatic Jitsi Meet Room
                            </div>
                            <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
                              A unique Jitsi Meet room link will be generated automatically and opens in a new browser tab.
                              {sessionToEdit?.meetingUrl && (
                                <span> {_ts('existing_room_8f5368')} <a href={sessionToEdit.meetingUrl} target="_blank" rel="noreferrer">{sessionToEdit.meetingUrl}</a></span>
                              )}
                            </div>
                          </>
                        ) : (
                          <>
                            <div style={{ fontWeight: 800, fontSize: '0.92rem', color: 'var(--text-main)' }}>
                              {provider} {_ts('room_link_f3ec43')}
                            </div>
                            <div style={{ display: 'flex', gap: '8px', marginTop: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                              <input
                                type="text"
                                className="form-input"
                                placeholder={_ts('enter_the_meeting_url_cc5943')}
                                value={googleMeetUrl}
                                onChange={(e) => {
                                  setGoogleMeetUrl(e.target.value);
                                  setIsDirty(true);
                                }}
                                style={{ flex: 1, minWidth: '220px', fontSize: '0.8rem', padding: '7px 10px' }}
                              />
                            </div>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* SUBSECTION C: PARTICIPANT SCOPE & ACCESS RIGHTS */}
                  <div
                    style={{
                      background: 'var(--bg-card)',
                      borderRadius: '12px',
                      border: '1px solid var(--border-subtle)',
                      padding: '18px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '16px',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <Users size={18} color="var(--primary)" />
                        <div>
                          <h3 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 700 }}>{_ts('participant_scope_access_rights_9cbcd3')}</h3>
                          <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                            {_ts('target_either_or_both_audiences__25011f')}
                          </span>
                        </div>
                      </div>

                      <span
                        className="badge badge-primary font-mono"
                        style={{ fontSize: '0.75rem', fontWeight: 700, padding: '4px 10px' }}
                      >
                        {_ts('total_selected_885fb2')} {totalCalculatedParticipants}
                      </span>
                    </div>

                    {errors.audience && (
                      <div style={{ padding: '8px 12px', background: 'var(--danger-bg)', border: '1px solid var(--danger)', borderRadius: '8px', color: 'var(--danger)', fontSize: '0.78rem', display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <AlertCircle size={14} /> {errors.audience}
                      </div>
                    )}

                    {/* AUDIENCE 1: STUDENTS PANEL */}
                    <div
                      style={{
                        borderRadius: '10px',
                        border: includeStudents ? '1px solid var(--primary)' : '1px solid var(--border-subtle)',
                        background: 'var(--bg-surface)',
                        overflow: 'hidden',
                        transition: 'all 0.2s',
                      }}
                    >
                      {/* Header toggle */}
                      <div
                        style={{
                          padding: '12px 16px',
                          background: includeStudents ? 'var(--primary-light)' : 'var(--bg-card)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          cursor: 'pointer',
                        }}
                        onClick={() => {
                          setIsDirty(true);
                          setIncludeStudents(!includeStudents);
                          if (errors.audience) setErrors((prev) => ({ ...prev, audience: '' }));
                        }}
                      >
                        <label style={{ display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer', margin: 0, fontWeight: 700, fontSize: '0.875rem' }}>
                          <input
                            type="checkbox"
                            checked={includeStudents}
                            onChange={(e) => {
                              setIsDirty(true);
                              setIncludeStudents(e.target.checked);
                            }}
                            style={{ width: '16px', height: '16px', accentColor: 'var(--primary)' }}
                          />
                          <GraduationCap size={18} color="var(--primary)" />
                          <span>1. Students ({cohortStudents.length} {_ts('eligible_across_20f793')} {selectedCohortIds.length} {_ts('batch_d265ae')}{selectedCohortIds.length === 1 ? '' : 'es'})</span>
                        </label>

                        <span style={{ fontSize: '0.75rem', color: includeStudents ? 'var(--primary)' : 'var(--text-muted)', fontWeight: 600 }}>
                          {includeStudents ? (studentAudienceType === 'all_cohort' ? `All ${cohortStudents.length} Students` : `${selectedStudentIds.length} Selected`) : _ts('disabled_b9f5c7')}
                        </span>
                      </div>

                      {includeStudents && (
                        <div style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                          {/* Radio Selection */}
                          <div style={{ display: 'flex', gap: '20px', flexWrap: 'wrap' }}>
                            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.825rem', cursor: 'pointer' }}>
                              <input
                                type="radio"
                                name="studentAudienceType"
                                checked={studentAudienceType === 'all_cohort'}
                                onChange={() => {
                                  setIsDirty(true);
                                  setStudentAudienceType('all_cohort');
                                }}
                                style={{ accentColor: 'var(--primary)' }}
                              />
                              <span>{_ts('all_eligible_students_in_selecte_2fccac')}{cohortStudents.length})</span>
                            </label>

                            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.825rem', cursor: 'pointer' }}>
                              <input
                                type="radio"
                                name="studentAudienceType"
                                checked={studentAudienceType === 'selected'}
                                onChange={() => {
                                  setIsDirty(true);
                                  setStudentAudienceType('selected');
                                }}
                                style={{ accentColor: 'var(--primary)' }}
                              />
                              <span>{_ts('select_specific_students_352311')}</span>
                            </label>
                          </div>

                          {errors.students && (
                            <span style={{ fontSize: '0.75rem', color: 'var(--danger)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                              <AlertCircle size={13} /> {errors.students}
                            </span>
                          )}

                          {/* Specific Student Selection List */}
                          {studentAudienceType === 'selected' && (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '6px' }}>
                              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                                <div style={{ position: 'relative', flex: 1, minWidth: '220px' }}>
                                  <Search size={14} style={{ position: 'absolute', left: '10px', top: '10px', color: 'var(--text-muted)' }} />
                                  <input
                                    type="text"
                                    className="input"
                                    placeholder={_ts('search_by_student_name_roll_no_o_1d1b33')}
                                    value={studentSearch}
                                    onChange={(e) => setStudentSearch(e.target.value)}
                                    style={{ paddingLeft: '32px', height: '34px', fontSize: '0.8rem' }}
                                  />
                                </div>

                                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                  <button
                                    type="button"
                                    className="btn btn-secondary btn-sm"
                                    onClick={handleSelectAllStudents}
                                    style={{ fontSize: '0.72rem', height: '32px' }}
                                  >
                                    {selectedStudentIds.length === cohortStudents.length ? _ts('deselect_all_ddda55') : _ts('select_all_45e96c')}
                                  </button>
                                  <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
                                    {selectedStudentIds.length} {_ts('of_8bf885')} {cohortStudents.length} {_ts('selected_ef7de3')}
                                  </span>
                                </div>
                              </div>

                              {/* Scrollable Student Items */}
                              <div
                                style={{
                                  maxHeight: '180px',
                                  overflowY: 'auto',
                                  border: '1px solid var(--border-subtle)',
                                  borderRadius: '8px',
                                  background: 'var(--bg-input)',
                                  padding: '4px',
                                  display: 'flex',
                                  flexDirection: 'column',
                                  gap: '2px',
                                }}
                              >
                                {filteredStudents.map((s) => {
                                  const isSelected = selectedStudentIds.includes(s.id);
                                  return (
                                    <div
                                      key={s.id}
                                      onClick={() => handleToggleStudent(s.id)}
                                      style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '10px',
                                        padding: '6px 10px',
                                        borderRadius: '6px',
                                        cursor: 'pointer',
                                        background: isSelected ? 'var(--primary-light)' : 'transparent',
                                        fontSize: '0.8rem',
                                      }}
                                    >
                                      <input
                                        type="checkbox"
                                        checked={isSelected}
                                        onChange={() => {}}
                                        style={{ accentColor: 'var(--primary)' }}
                                      />
                                      <div style={{ flex: 1, minWidth: 0 }}>
                                        <div style={{ fontWeight: 600, color: 'var(--text-main)' }}>{s.displayName}</div>
                                        <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                                          {s.rollNo || s.email}
                                        </div>
                                      </div>
                                      <span className="badge badge-secondary" style={{ fontSize: '0.65rem' }}>{_ts('student_f5c0a1')}</span>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    {/* AUDIENCE 2: FACULTY & STAFF PANEL */}
                    <div
                      style={{
                        borderRadius: '10px',
                        border: includeFaculty ? '1px solid var(--primary)' : '1px solid var(--border-subtle)',
                        background: 'var(--bg-surface)',
                        overflow: 'hidden',
                        transition: 'all 0.2s',
                      }}
                    >
                      {/* Header toggle */}
                      <div
                        style={{
                          padding: '12px 16px',
                          background: includeFaculty ? 'var(--primary-light)' : 'var(--bg-card)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          cursor: 'pointer',
                        }}
                        onClick={() => {
                          setIsDirty(true);
                          setIncludeFaculty(!includeFaculty);
                          if (errors.audience) setErrors((prev) => ({ ...prev, audience: '' }));
                        }}
                      >
                        <label style={{ display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer', margin: 0, fontWeight: 700, fontSize: '0.875rem' }}>
                          <input
                            type="checkbox"
                            checked={includeFaculty}
                            onChange={(e) => {
                              setIsDirty(true);
                              setIncludeFaculty(e.target.checked);
                            }}
                            style={{ width: '16px', height: '16px', accentColor: 'var(--primary)' }}
                          />
                          <Briefcase size={18} color="var(--primary)" />
                          <span>2. Faculty & Staff ({eligibleFacultyStaff.length} {_ts('institutional_members_21649d')}</span>
                        </label>

                        <span style={{ fontSize: '0.75rem', color: includeFaculty ? 'var(--primary)' : 'var(--text-muted)', fontWeight: 600 }}>
                          {includeFaculty ? (facultyAudienceType === 'all_faculty' ? `All ${eligibleFacultyStaff.length} Members` : `${selectedStaffIds.length} Selected`) : _ts('disabled_b9f5c7')}
                        </span>
                      </div>

                      {includeFaculty && (
                        <div style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                          {/* Radio Selection */}
                          <div style={{ display: 'flex', gap: '20px', flexWrap: 'wrap' }}>
                            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.825rem', cursor: 'pointer' }}>
                              <input
                                type="radio"
                                name="facultyAudienceType"
                                checked={facultyAudienceType === 'all_faculty'}
                                onChange={() => {
                                  setIsDirty(true);
                                  setFacultyAudienceType('all_faculty');
                                }}
                                style={{ accentColor: 'var(--primary)' }}
                              />
                              <span>{_ts('all_eligible_faculty_staff_39a374')}{eligibleFacultyStaff.length})</span>
                            </label>

                            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.825rem', cursor: 'pointer' }}>
                              <input
                                type="radio"
                                name="facultyAudienceType"
                                checked={facultyAudienceType === 'selected'}
                                onChange={() => {
                                  setIsDirty(true);
                                  setFacultyAudienceType('selected');
                                }}
                                style={{ accentColor: 'var(--primary)' }}
                              />
                              <span>{_ts('select_specific_faculty_staff_56c88e')}</span>
                            </label>
                          </div>

                          {errors.faculty && (
                            <span style={{ fontSize: '0.75rem', color: 'var(--danger)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                              <AlertCircle size={13} /> {errors.faculty}
                            </span>
                          )}

                          {/* Specific Faculty Selection List */}
                          {facultyAudienceType === 'selected' && (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '6px' }}>
                              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                                <div style={{ position: 'relative', flex: 1, minWidth: '180px' }}>
                                  <Search size={14} style={{ position: 'absolute', left: '10px', top: '10px', color: 'var(--text-muted)' }} />
                                  <input
                                    type="text"
                                    className="input"
                                    placeholder={_ts('search_faculty_name_role_3ddb5b')}
                                    value={facultySearch}
                                    onChange={(e) => setFacultySearch(e.target.value)}
                                    style={{ paddingLeft: '32px', height: '34px', fontSize: '0.8rem' }}
                                  />
                                </div>

                                <select
                                  className="input"
                                  value={facultyDeptFilter}
                                  onChange={(e) => setFacultyDeptFilter(e.target.value)}
                                  style={{ height: '34px', fontSize: '0.78rem', width: 'auto' }}
                                >
                                  <option value="all">{_ts('all_departments_148940')}</option>
                                  {useDepartmentStore.getState().departments.map((d) => (
                                    <option key={d.id} value={d.id}>{d.name}</option>
                                  ))}
                                </select>

                                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                  <button
                                    type="button"
                                    className="btn btn-secondary btn-sm"
                                    onClick={handleSelectAllStaff}
                                    style={{ fontSize: '0.72rem', height: '32px' }}
                                  >
                                    {selectedStaffIds.length === eligibleFacultyStaff.length ? _ts('deselect_all_ddda55') : _ts('select_all_45e96c')}
                                  </button>
                                  <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
                                    {selectedStaffIds.length} {_ts('of_8bf885')} {eligibleFacultyStaff.length} {_ts('selected_ef7de3')}
                                  </span>
                                </div>
                              </div>

                              {/* Scrollable Faculty Items */}
                              <div
                                style={{
                                  maxHeight: '180px',
                                  overflowY: 'auto',
                                  border: '1px solid var(--border-subtle)',
                                  borderRadius: '8px',
                                  background: 'var(--bg-input)',
                                  padding: '4px',
                                  display: 'flex',
                                  flexDirection: 'column',
                                  gap: '2px',
                                }}
                              >
                                {filteredFacultyStaff.map((f) => {
                                  const isSelected = selectedStaffIds.includes(f.id);
                                  const dept = useDepartmentStore.getState().departments.find((d) => d.id === f.departmentId);
                                  return (
                                    <div
                                      key={f.id}
                                      onClick={() => handleToggleStaff(f.id)}
                                      style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '10px',
                                        padding: '6px 10px',
                                        borderRadius: '6px',
                                        cursor: 'pointer',
                                        background: isSelected ? 'var(--primary-light)' : 'transparent',
                                        fontSize: '0.8rem',
                                      }}
                                    >
                                      <input
                                        type="checkbox"
                                        checked={isSelected}
                                        onChange={() => {}}
                                        style={{ accentColor: 'var(--primary)' }}
                                      />
                                      <div style={{ flex: 1, minWidth: 0 }}>
                                        <div style={{ fontWeight: 600, color: 'var(--text-main)' }}>{f.displayName}</div>
                                        <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                                          {f.specialization || f.activeRole} {_ts('bull_8d0ebc')} {dept?.name || 'Academic Faculty'}
                                        </div>
                                      </div>
                                      <span className="badge badge-primary" style={{ fontSize: '0.65rem' }}>
                                        {f.activeRole === 'platform_admin' || f.activeRole === 'org_admin' ? _ts('admin_staff_99e48e') : _ts('faculty_837b36')}
                                      </span>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* ======================================================== */}
              {/* STEP 3: REVIEW & SCHEDULE                                */}
              {/* ======================================================== */}
              {currentStep === 3 && (
                <div key="step-3" className="sls-step-panel" style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <Sparkles size={18} color="var(--primary)" />
                    <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 800 }}>{_ts('review_session_specifications_6b8806')}</h3>
                  </div>

                  {/* Summary Grid Card */}
                  <div
                    style={{
                      background: 'var(--bg-card)',
                      borderRadius: '12px',
                      border: '1px solid var(--border-subtle)',
                      padding: '18px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '14px',
                    }}
                  >
                    <div>
                      <span className="badge badge-primary font-mono" style={{ fontSize: '0.7rem', marginBottom: '4px' }}>
                        {_ts('live_class_header_e4d41e')}
                      </span>
                      <h4 style={{ margin: '4px 0 0 0', fontSize: '1.2rem', fontWeight: 800, color: 'var(--text-main)' }}>
                        {title}
                      </h4>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px', fontSize: '0.85rem' }}>
                      <div style={{ padding: '10px 12px', background: 'var(--bg-surface)', borderRadius: '8px', border: '1px solid var(--border-subtle)' }}>
                        <span style={{ display: 'block', fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 600 }}>{_ts('academic_unit_267d54')}</span>
                        <strong>{selectedDeptObj?.name || 'All Academic Departments'}</strong>
                        <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>{selectedCohortIds.length} {_ts('batches_included_87911c')}</div>
                      </div>

                      <div style={{ padding: '10px 12px', background: 'var(--bg-surface)', borderRadius: '8px', border: '1px solid var(--border-subtle)' }}>
                        <span style={{ display: 'block', fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 600 }}>{_ts('cohort_batch_es_83518f')}</span>
                        <strong style={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {selectedCohortsList.length === 0 ? _ts('all_batches_60c48b') : selectedCohortsList.map((c) => c.name).join(', ')}
                        </strong>
                        <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                          {selectedCohortIds.length} {_ts('batch_51ffe9')}{selectedCohortIds.length === 1 ? '' : 'es'} {_ts('bull_8d0ebc')} {cohortStudents.length} {_ts('scholars_6aa1a0')}
                        </div>
                      </div>

                      <div style={{ padding: '10px 12px', background: 'var(--bg-surface)', borderRadius: '8px', border: '1px solid var(--border-subtle)' }}>
                        <span style={{ display: 'block', fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 600 }}>{_ts('lead_trainer_host_f0b9f9')}</span>
                        <strong>{selectedHostObj?.displayName || 'Lead Trainer'}</strong>
                        <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>{selectedHostObj?.email}</div>
                      </div>

                      <div style={{ padding: '10px 12px', background: 'var(--bg-surface)', borderRadius: '8px', border: '1px solid var(--border-subtle)' }}>
                        <span style={{ display: 'block', fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 600 }}>{_ts('date_timetable_f6bc61')}</span>
                        <strong>{date} ({dayOfWeek})</strong>
                        <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>{startTime} – {endTime} ({durationInfo.minutes} {_ts('mins_bull_room_ab180d')} {room || 'Hall 101'}</div>
                      </div>

                      <div style={{ padding: '10px 12px', background: 'var(--bg-surface)', borderRadius: '8px', border: '1px solid var(--border-subtle)' }}>
                        <span style={{ display: 'block', fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 600 }}>{_ts('meeting_provider_23ad09')}</span>
                        <strong>{provider}</strong>
                        <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>{_ts('secure_webrtc_integrated_url_pro_fc4b8d')}</div>
                      </div>

                      <div style={{ padding: '10px 12px', background: 'var(--bg-surface)', borderRadius: '8px', border: '1px solid var(--border-subtle)' }}>
                        <span style={{ display: 'block', fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 600 }}>{_ts('participant_roster_5fbad1')}</span>
                        <strong>{totalCalculatedParticipants} {_ts('total_attendees_cbdc60')}</strong>
                        <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                          {includeStudents ? `${studentAudienceType === 'all_cohort' ? cohortStudents.length : selectedStudentIds.length} Students` : '0 Students'}
                          {' + '}
                          {includeFaculty ? `${facultyAudienceType === 'all_faculty' ? eligibleFacultyStaff.length : selectedStaffIds.length} Faculty` : '0 Faculty'}
                        </div>
                      </div>
                    </div>

                    {/* Description & Agenda Previews */}
                    {(description || agenda) && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', borderTop: '1px solid var(--border-subtle)', paddingTop: '10px', fontSize: '0.8rem' }}>
                        {description && (
                          <div>
                            <strong>{_ts('description_d0042a')}</strong> <span style={{ color: 'var(--text-secondary)' }}>{description}</span>
                          </div>
                        )}
                        {agenda && (
                          <div>
                            <strong>{_ts('agenda_7fd033')}</strong> <pre style={{ margin: '4px 0 0 0', fontFamily: 'inherit', color: 'var(--text-secondary)', whiteSpace: 'pre-wrap' }}>{agenda}</pre>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Notification & Recording Options */}
                  <div
                    style={{
                      background: 'var(--bg-card)',
                      borderRadius: '12px',
                      border: '1px solid var(--border-subtle)',
                      padding: '14px 18px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '10px',
                    }}
                  >
                    <label style={{ display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer', margin: 0, fontSize: '0.825rem' }}>
                      <input
                        type="checkbox"
                        checked={notifyParticipants}
                        onChange={(e) => setNotifyParticipants(e.target.checked)}
                        style={{ accentColor: 'var(--primary)' }}
                      />
                      <span>{_ts('dispatch_automated_in_app_notifi_6892a2')} {totalCalculatedParticipants} {_ts('selected_participants_00bcf0')}</span>
                    </label>

                    <label style={{ display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer', margin: 0, fontSize: '0.825rem' }}>
                      <input
                        type="checkbox"
                        checked={recordingEnabled}
                        onChange={(e) => setRecordingEnabled(e.target.checked)}
                        style={{ accentColor: 'var(--primary)' }}
                      />
                      <span>{_ts('enable_automated_cloud_recording_e37749')}</span>
                    </label>

                    {recordingEnabled && (
                      <div style={{ marginTop: '10px', paddingTop: '10px', borderTop: '1px solid var(--border-subtle)' }}>
                        <label style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', display: 'block', marginBottom: '4px' }}>
                          {_ts('optional_pre_attached_recording__575bc8')}
                        </label>
                        <input
                          type="text"
                          placeholder="https://www.youtube.com/watch?v=... or https://drive.google.com/file/d/..."
                          value={recordingUrlInput}
                          onChange={(e) => setRecordingUrlInput(e.target.value)}
                          className="form-control form-control-sm"
                          style={{ fontSize: '0.8rem', background: 'var(--bg-surface)' }}
                        />
                      </div>
                    )}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* ======================================================== */}
        {/* FIXED FOOTER: BACK, CANCEL, DRAFT, NEXT / SCHEDULE       */}
        {/* ======================================================== */}
        {!isSuccessState && (
          <div
            style={{
              padding: '16px 24px',
              borderTop: '1px solid var(--border-subtle)',
              background: 'var(--bg-card)',
              display: 'flex',
              flexDirection: 'column',
              gap: '10px',
              flexShrink: 0,
            }}
          >
            {Object.keys(errors).length > 0 && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  padding: '8px 12px',
                  borderRadius: '8px',
                  background: 'rgba(239, 68, 68, 0.12)',
                  border: '1px solid rgba(239, 68, 68, 0.35)',
                  color: '#fca5a5',
                  fontSize: '0.78rem',
                  fontWeight: 600,
                }}
              >
                <AlertCircle size={15} color="#ef4444" style={{ flexShrink: 0 }} />
                <span>{Object.values(errors)[0]}</span>
              </div>
            )}

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '12px',
              }}
            >
            {/* Left Action */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              {currentStep > 1 ? (
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={isSubmitting}
                  onClick={handlePrevStep}
                  style={{ gap: '6px', fontSize: '0.85rem' }}
                >
                  <ArrowLeft size={16} /> {_ts('back_0557fa')}
                </button>
              ) : (
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={handleAttemptClose}
                  style={{ fontSize: '0.85rem' }}
                >
                  {_ts('cancel_ea4788')}
                </button>
              )}
            </div>

            {/* Right Actions */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              {currentStep < 3 ? (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={handleNextStep}
                  style={{ gap: '6px', fontSize: '0.85rem', padding: '9px 20px', fontWeight: 700 }}
                >
                  {_ts('next_db5ca4')} {currentStep === 1 ? _ts('host_participants_26e9a8') : _ts('review_schedule_95f01b')} <ArrowRight size={16} />
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    disabled={isSubmitting}
                    onClick={() => handleFinalSubmit(true)}
                    style={{ fontSize: '0.85rem' }}
                  >
                    {isSubmitting ? 'Saving...' : 'Save as Draft'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={isSubmitting}
                    onClick={() => handleFinalSubmit(false)}
                    style={{
                      gap: '8px',
                      fontSize: '0.9rem',
                      padding: '10px 24px',
                      fontWeight: 800,
                      background: 'linear-gradient(135deg, #10b981, #059669)',
                      borderColor: '#059669',
                      color: '#ffffff',
                      boxShadow: '0 4px 14px rgba(16, 185, 129, 0.35)',
                      opacity: isSubmitting ? 0.75 : 1,
                      cursor: isSubmitting ? 'not-allowed' : 'pointer',
                    }}
                  >
                    <CheckCircle2 size={17} /> Schedule Live Session
                  </button>
                </>
              )}
            </div>
            </div>
          </div>
        )}

        {/* ======================================================== */}
        {/* SUB-MODAL: DISCARD UNSAVED CHANGES CONFIRMATION          */}
        {/* ======================================================== */}
        {showDiscardConfirm && (
          <div
            style={{
              position: 'fixed',
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              zIndex: 70,
              background: 'var(--bg-overlay)',
              backdropFilter: 'blur(4px)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '16px',
            }}
            onClick={() => setShowDiscardConfirm(false)}
          >
            <div
              className="card"
              onClick={(e) => e.stopPropagation()}
              style={{
                width: '100%',
                maxWidth: '420px',
                borderRadius: '16px',
                background: 'var(--bg-card)',
                border: '1px solid var(--border-subtle)',
                padding: '24px',
                display: 'flex',
                flexDirection: 'column',
                gap: '14px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div
                  style={{
                    width: '38px',
                    height: '38px',
                    borderRadius: '10px',
                    background: 'var(--warning-bg)',
                    border: '1px solid var(--warning)',
                    color: 'var(--warning)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <AlertTriangle size={20} />
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700 }}>
                    {_ts('discard_unsaved_changes_e294b6')}
                  </h3>
                  <span className="text-secondary text-xs">{_ts('you_have_unsubmitted_live_sessio_3f0c8a')}</span>
                </div>
              </div>

              <p className="text-secondary text-xs" style={{ margin: 0, lineHeight: 1.5 }}>
                {_ts('closing_this_dialog_will_discard_3403cb')}
              </p>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '4px' }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setShowDiscardConfirm(false)}
                >
                  {_ts('keep_editing_219947')}
                </button>
                <button
                  type="button"
                  className="btn btn-danger"
                  onClick={() => {
                    setShowDiscardConfirm(false);
                    onClose();
                  }}
                >
                  {_ts('discard_exit_74cbd5')}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
