import { apiClient } from '../../lib/apiClient';
import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import { useNavigate, Link, useSearchParams } from 'react-router-dom';
import { useAuthStore } from '../../lib/store';
import { useOrganisationBranding } from '../../lib/useOrganisationBranding';
import { useCourseStore, mapBackendCourseToFrontend, getDefaultCourseCover, resolveCourseCoverUrl } from '../../lib/courseStore';
import { usePeopleStore } from '../../lib/peopleStore';
import { useCohortStore } from '../../lib/cohortStore';
import { useDepartmentStore } from '../../lib/departmentStore';
import {
  Course, CourseModule, Lesson, EntityStatus,
  QuizAssessmentConfig, UploadedDocumentInfo, QuizQuestionItem, VideoLessonInfo
} from '../../types';
import { BackToCoursesButton } from '../../components/BackToCoursesButton';
import { AssessmentConfigModal } from './components/AssessmentConfigModal';
import { ConfirmationModal } from './components/ConfirmationModal';
import { DocumentUploadCard } from './components/DocumentUploadCard';
import { VideoLessonCard } from './components/VideoLessonCard';
import { VideoUploadModal } from './components/VideoUploadModal';
import { FinalAssessmentCard } from './components/FinalAssessmentCard';
import {
  BookOpen, Plus, Trash2, ArrowLeft, ArrowRight, Save, CheckCircle2,
  Video, FileText, HelpCircle, Link as LinkIcon, MoveUp, MoveDown,
  Eye, Check, AlertCircle, Sparkles, Send, Users, UserCheck, Search,
  GraduationCap, Clock, Award, Shield, CheckSquare, Square, X,
  Layers, ExternalLink, Share2, AlertTriangle, UserPlus, Info, Edit2, RefreshCw,
  Calendar, PenTool, Upload
} from 'lucide-react';
import { useSignatureStore } from '../../lib/signatureStore';
import { inferVideoInfo, normalizeVideoUrl } from '../../lib/videoService';
import { listAssessmentsApi, mapBackendResponseToConfig } from '../../api/assessment.api';
import { migrateLocalStorageAssessmentsToPostgres, isAssessmentMigrationCompleted } from '../../lib/assessmentMigration';
import { useTranslation } from 'react-i18next';

export const CourseBuilderPage: React.FC = () => {
  const { t: _ts } = useTranslation('screens');
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const editingCourseId = searchParams.get('id') || searchParams.get('edit');

  const { user } = useAuthStore();
  const { companyName, companyCode } = useOrganisationBranding();
  const { addCourse, updateCourse, saveCourse, assignStudentsToCourse, courses, enrollments, fetchCourses } = useCourseStore();
  const { getFaculty, getStudents, fetchPeople, isLoading: isPeopleLoading } = usePeopleStore();
  const { cohorts, fetchCohorts, isLoading: isCohortsLoading } = useCohortStore();
  const { departments, fetchDepartments, isLoading: isDeptsLoading } = useDepartmentStore();
  const {
    approvedSignatories: storeApprovedSignatories,
    fetchApprovedSignatories,
    fetchUserSignature,
    getDefaultSignatoryForUser,
    hasConfiguredSignature,
  } = useSignatureStore();

  const isPlatformAdmin = user?.activeRole === 'platform_admin';
  const isOrgAdmin =
    user?.activeRole === 'org_admin' ||
    user?.activeRole === 'lms_admin' ||
    (user?.activeRole as string) === 'industrial_admin';
  const isFaculty = user?.activeRole === 'trainer' || user?.activeRole === 'instructor';
  const isAdmin = isPlatformAdmin || isOrgAdmin || (!isFaculty && user?.activeRole !== 'student');

  // Stepper state (1 to 4)
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);

  useEffect(() => {
    fetchDepartments();
    fetchPeople({ limit: 1000 });
    fetchCohorts();
  }, [fetchDepartments, fetchPeople, fetchCohorts]);

  useEffect(() => {
    if (step === 3) {
      fetchDepartments();
      fetchPeople({ limit: 1000 });
      fetchCohorts();
    }
  }, [step, fetchDepartments, fetchPeople, fetchCohorts]);

  const generateSequentialCourseCode = useCallback(() => {
    const cleanWords = (companyName || '')
      .replace(/[^a-zA-Z0-9\s]/g, ' ')
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    let prefix = '';
    if (cleanWords.length >= 2) {
      prefix = cleanWords
        .map((w) => w[0].toUpperCase())
        .join('')
        .slice(0, 5);
    } else if (cleanWords.length === 1) {
      prefix = cleanWords[0].toUpperCase().slice(0, 4);
    }
    if (!prefix) {
      const codeAlpha = (companyCode || '').replace(/[^a-zA-Z]/g, '').toUpperCase();
      prefix = codeAlpha.slice(0, 4) || 'CRS';
    }

    const escapedPrefix = prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`^${escapedPrefix}-(\\d+)$`, 'i');
    let maxNum = 0;
    for (const c of courses || []) {
      const candidate = String((c as any).code || c.slug || '');
      const match = candidate.match(regex);
      if (match) {
        const num = parseInt(match[1], 10);
        if (Number.isFinite(num) && num > maxNum) maxNum = num;
      }
    }
    const nextNum = Math.max(maxNum + 1, (courses?.length || 0) + 1);
    return `${prefix}-${String(nextNum).padStart(3, '0')}`;
  }, [companyName, companyCode, courses]);

  // -------------------------------------------------------------
  // STEP 1: Basic Information
  // -------------------------------------------------------------
  const hasEditedCourseCodeRef = useRef(false);
  const [title, setTitle] = useState('');
  const [courseCode, setCourseCode] = useState(() => generateSequentialCourseCode());

  useEffect(() => {
    if (!editingCourseId && !hasEditedCourseCodeRef.current) {
      setCourseCode(generateSequentialCourseCode());
    }
  }, [editingCourseId, generateSequentialCourseCode]);
  const [description, setDescription] = useState('');
  const [departmentId, setDepartmentId] = useState<string>('');
  const [category, setCategory] = useState('');
  const [difficultyLevel, setDifficultyLevel] = useState<'beginner' | 'intermediate' | 'advanced' | ''>('');
  const [durationHours, setDurationHours] = useState<number | ''>('');
  const [completionPolicy, setCompletionPolicy] = useState('all_lessons_and_passing_assessment');
  const [thumbnailUrl, setThumbnailUrl] = useState<string>('');
  const [thumbnailError, setThumbnailError] = useState<string | null>(null);
  const [isUploadingThumbnail, setIsUploadingThumbnail] = useState(false);
  const [isDraggingThumbnail, setIsDraggingThumbnail] = useState(false);
  const thumbnailFileInputRef = useRef<HTMLInputElement>(null);
  const thumbnailUploadPromiseRef = useRef<Promise<string | null> | null>(null);

  const handleThumbnailFileSelect = (file: File) => {
    setThumbnailError(null);
    setIsUploadingThumbnail(true);

    // Accept common image formats: PNG, JPG, JPEG, and WebP
    const validMimeTypes = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/svg+xml'];
    const validExtensions = ['.png', '.jpg', '.jpeg', '.webp', '.svg'];
    const ext = '.' + file.name.split('.').pop()?.toLowerCase();

    if (!validMimeTypes.includes(file.type.toLowerCase()) && !validExtensions.includes(ext)) {
      setThumbnailError('Unsupported file format. Please upload a PNG, JPG, JPEG, WebP, or SVG image.');
      setIsUploadingThumbnail(false);
      if (thumbnailFileInputRef.current) thumbnailFileInputRef.current.value = '';
      return;
    }

    // Maximum file size: 10 MB
    const MAX_FILE_SIZE = 10 * 1024 * 1024;
    if (file.size > MAX_FILE_SIZE) {
      const sizeInMb = (file.size / (1024 * 1024)).toFixed(2);
      setThumbnailError(`File size exceeds 10 MB limit (selected: ${sizeInMb} MB). Please choose a smaller image.`);
      setIsUploadingThumbnail(false);
      if (thumbnailFileInputRef.current) thumbnailFileInputRef.current.value = '';
      return;
    }

    // 1. Physically upload to backend S3 / persistent storage
    const formData = new FormData();
    formData.append('thumbnail', file);
    const uploadPromise = apiClient.upload<any>('/courses/upload-thumbnail', formData)
      .then((uploadRes) => {
        setIsUploadingThumbnail(false);
        if (uploadRes?.data?.url) {
          const resolved = resolveCourseCoverUrl(uploadRes.data.url);
          setThumbnailUrl(resolved);
          setThumbnailError(null);
          return resolved;
        }
        return null;
      })
      .catch((uploadErr) => {
        setIsUploadingThumbnail(false);
        console.warn('Thumbnail upload note (falling back to preview):', uploadErr);
        return new Promise<string | null>((resolve) => {
          const reader = new FileReader();
          reader.onload = (e) => {
            const result = e.target?.result as string;
            if (result) {
              setThumbnailUrl(result);
              setThumbnailError(null);
              resolve(result);
            } else {
              resolve(null);
            }
          };
          reader.onerror = () => resolve(null);
          reader.readAsDataURL(file);
        });
      })
      .finally(() => {
        if (thumbnailUploadPromiseRef.current === uploadPromise) {
          thumbnailUploadPromiseRef.current = null;
        }
      });

    thumbnailUploadPromiseRef.current = uploadPromise;

    if (thumbnailFileInputRef.current) thumbnailFileInputRef.current.value = '';
  };

  const handleThumbnailDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingThumbnail(true);
  };

  const handleThumbnailDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingThumbnail(false);
  };

  const handleThumbnailDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingThumbnail(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      handleThumbnailFileSelect(file);
    }
  };

  const handleRemoveThumbnail = () => {
    setThumbnailUrl('');
    setThumbnailError(null);
    if (thumbnailFileInputRef.current) thumbnailFileInputRef.current.value = '';
  };

  const handleResetDefaultThumbnail = () => {
    setThumbnailUrl(getDefaultCourseCover(category, title));
    setThumbnailError(null);
    if (thumbnailFileInputRef.current) thumbnailFileInputRef.current.value = '';
  };

  const [step1Error, setStep1Error] = useState<string | null>(null);

  // Course Availability Window (Start Date & End Date)
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  // -------------------------------------------------------------
  // Completion, Certificate & Rewards State
  // -------------------------------------------------------------
  const [certificateEnabled, setCertificateEnabled] = useState(false);
  const [certTitle, setCertTitle] = useState('Certificate of Course Completion');
  const [certIssuingOrg, setCertIssuingOrg] = useState(companyName || (user as any)?.organizationName || '');
  const [certRequireAllLessons, setCertRequireAllLessons] = useState(true);
  const [certRequireAssessment, setCertRequireAssessment] = useState(true);
  const [certMinScore, setCertMinScore] = useState(70);
  const [certMinPercentage, setCertMinPercentage] = useState(100);
  const [certPoints, setCertPoints] = useState<number>(100);
  const [certTemplateId, setCertTemplateId] = useState<'standard' | 'executive' | 'distinction' | 'technical'>('standard');
  const [certValidityMonths, setCertValidityMonths] = useState<number>(0);

  // Authorized Signatory states
  const currentTenantKey = user?.organizationId || (user as any)?.tenantId || null;
  useEffect(() => {
    if (user?.id) {
      fetchUserSignature(user.id);
    }
    if (currentTenantKey) {
      fetchApprovedSignatories(currentTenantKey);
    }
  }, [user?.id, currentTenantKey, fetchUserSignature, fetchApprovedSignatories]);

  const approvedSignatories = useMemo(
    () => storeApprovedSignatories.filter((sig) => !user?.id || sig.userId !== user.id),
    [storeApprovedSignatories, user?.id]
  );
  const creatorDefaultSig = useMemo(() => getDefaultSignatoryForUser(user), [getDefaultSignatoryForUser, user]);
  const isCreatorSigConfigured = useMemo(() => hasConfiguredSignature(user), [hasConfiguredSignature, user]);

  const [selectedSignatoryOption, setSelectedSignatoryOption] = useState<string>('creator_default');
  const [certSignerName, setCertSignerName] = useState(creatorDefaultSig.name || user?.displayName || 'Lead Instructor');
  const [certSignerTitle, setCertSignerTitle] = useState(creatorDefaultSig.designation || 'Lead Faculty & Curriculum Director');
  const [certSignerSignatureImage, setCertSignerSignatureImage] = useState<string | undefined>(creatorDefaultSig.signatureImage);
  const [showCertPreviewModal, setShowCertPreviewModal] = useState(false);

  useEffect(() => {
    if (selectedSignatoryOption === 'creator_default') {
      setCertSignerName(creatorDefaultSig.name);
      setCertSignerTitle(creatorDefaultSig.designation);
      setCertSignerSignatureImage(creatorDefaultSig.signatureImage);
    }
  }, [selectedSignatoryOption, creatorDefaultSig]);

  // -------------------------------------------------------------
  // STEP 2: Curriculum & Lessons (Fresh Empty Outline in Create Mode)
  // -------------------------------------------------------------
  const [modules, setModules] = useState<CourseModule[]>([]);

  // Section C: Final Course Assessment (Unconfigured in Create Mode)
  const [finalAssessment, setFinalAssessment] = useState<QuizAssessmentConfig | undefined>(undefined);

  const [activeModuleIndex, setActiveModuleIndex] = useState(0);
  const [step2Error, setStep2Error] = useState<string | null>(null);

  // Video Configuration Modal State
  const [videoModalState, setVideoModalState] = useState<{
    isOpen: boolean;
    modIndex: number;
    lessonIndex: number;
    lessonId: string;
    title: string;
    videoInfo?: VideoLessonInfo;
  }>({
    isOpen: false,
    modIndex: 0,
    lessonIndex: 0,
    lessonId: '',
    title: '',
  });

  // Assessment Config Modal State
  const [assessmentModalState, setAssessmentModalState] = useState<{
    isOpen: boolean;
    scope: 'lesson_quiz' | 'module_assessment' | 'final_assessment';
    modIndex: number | null;
    lessonIndex: number | null;
    config?: QuizAssessmentConfig;
  }>({
    isOpen: false,
    scope: 'lesson_quiz',
    modIndex: null,
    lessonIndex: null,
  });

  // Confirmation Modal State
  const [confirmModal, setConfirmModal] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    confirmLabel?: string;
    cancelLabel?: string;
    onConfirm: () => void;
  }>({
    isOpen: false,
    title: '',
    message: '',
    onConfirm: () => { },
  });

  // Dedicated Publication Success Popup state
  const [showPublishSuccessModal, setShowPublishSuccessModal] = useState(false);

  // Resolved existing course for Edit Mode
  const editingCourse = useMemo(() => {
    if (!editingCourseId) return undefined;
    return (courses || []).find((c) => c?.id && c.id.toLowerCase() === editingCourseId.toLowerCase());
  }, [editingCourseId, courses]);

  const isEditing = Boolean(editingCourseId);

  // Helper to populate form when editing an existing course
  const loadCourseIntoForm = useCallback((existing: Course) => {
    if (!existing) return;
    setStep(1);
    setTitle(existing.title || '');
    hasEditedCourseCodeRef.current = true;
    setCourseCode((existing as any).code || existing.slug?.toUpperCase() || generateSequentialCourseCode());
    setDescription(existing.description || '');
    setDepartmentId(existing.departmentId || 'all');
    setCategory(existing.category || '');
    setCertificateEnabled(existing.certificateConfig?.enabled ?? false);
    setDifficultyLevel((existing.level as any) || 'intermediate');
    setDurationHours(existing.durationHours !== undefined ? existing.durationHours : '');
    setThumbnailUrl(resolveCourseCoverUrl(existing.thumbnail) || '');
    setStartDate(existing.startDate || '');
    setEndDate(existing.endDate || '');
    if (existing.completionPolicy) setCompletionPolicy(existing.completionPolicy);

    if (Array.isArray(existing.modules) && existing.modules.length > 0) {
      const sanitizedModules = existing.modules.map((m: any, mIdx: number) => ({
        ...m,
        id: m.id || `mod-${mIdx + 1}`,
        title: m.title || `Module ${mIdx + 1}`,
        order: m.order || mIdx + 1,
        lessons: Array.isArray(m?.lessons) ? m.lessons.map((l: any, lIdx: number) => {
          const resolvedVideo = inferVideoInfo(
            l.videoInfo || (l.contentUrl ? { id: l.id, url: l.contentUrl, title: l.title } : undefined),
            l.title,
            l.durationMinutes
          );
          return {
            ...l,
            id: l.id || `les-${mIdx + 1}-${lIdx + 1}`,
            videoInfo: l.type === 'video' || (!l.type && resolvedVideo) ? resolvedVideo : l.videoInfo,
            quizConfig: l.quizConfig ? {
              ...l.quizConfig,
              questions: Array.isArray(l.quizConfig.questions) ? l.quizConfig.questions : []
            } : undefined
          };
        }) : [],
        assessment: m.assessment ? {
          ...m.assessment,
          questions: Array.isArray(m.assessment.questions) ? m.assessment.questions : []
        } : undefined
      }));
      setModules(sanitizedModules);
      setActiveModuleIndex(0);
    } else {
      setModules([]);
      setActiveModuleIndex(0);
    }

    if (existing.finalAssessment) {
      const parsedFa = JSON.parse(JSON.stringify(existing.finalAssessment));
      if (!Array.isArray(parsedFa.questions)) parsedFa.questions = [];
      setFinalAssessment(parsedFa);
    } else {
      setFinalAssessment(undefined);
    }

    if (existing.certificateConfig) {
      if (existing.certificateConfig.title) setCertTitle(existing.certificateConfig.title);
      if (existing.certificateConfig.issuingOrganization) setCertIssuingOrg(existing.certificateConfig.issuingOrganization);
      if (existing.certificateConfig.requireAllLessons !== undefined) setCertRequireAllLessons(existing.certificateConfig.requireAllLessons);
      if (existing.certificateConfig.requirePassingAssessment !== undefined) setCertRequireAssessment(existing.certificateConfig.requirePassingAssessment);
      if (existing.certificateConfig.minimumAssessmentScore !== undefined) setCertMinScore(existing.certificateConfig.minimumAssessmentScore);
      if (existing.certificateConfig.requiredCompletionPercentage !== undefined) setCertMinPercentage(existing.certificateConfig.requiredCompletionPercentage);
      if (existing.certificateConfig.completionPoints !== undefined) setCertPoints(existing.certificateConfig.completionPoints);
      if (existing.certificateConfig.templateId) setCertTemplateId(existing.certificateConfig.templateId as any);
      if (existing.certificateConfig.validityMonths !== undefined) setCertValidityMonths(existing.certificateConfig.validityMonths);
      if (existing.certificateConfig.authorizedSignerName) setCertSignerName(existing.certificateConfig.authorizedSignerName);
      if (existing.certificateConfig.authorizedSignerTitle) setCertSignerTitle(existing.certificateConfig.authorizedSignerTitle);
      if (existing.certificateConfig.authorizedSignatureImage) setCertSignerSignatureImage(existing.certificateConfig.authorizedSignatureImage);
    }

    if (Array.isArray(existing.instructors) && existing.instructors.length > 0) {
      setSelectedLeadFacultyId(existing.instructors[0]);
    } else {
      setSelectedLeadFacultyId(isFaculty ? (user?.id || '') : '');
    }

    setPublishStatus(existing.status || 'published');

    const enrolledIds = (enrollments || [])
      .filter((e) => e?.courseId && existing?.id && e.courseId.toLowerCase() === existing.id.toLowerCase())
      .map((e) => e.userId);
    setSelectedStudentIds(new Set(enrolledIds));

    setStep1Error(null);
    setStep2Error(null);
    setPublishError(null);
    setPublishedCourse(null);
    setSaveDraftNotice(null);
  }, [enrollments, isFaculty, user]);

  // Helper to reset form to pristine, fresh state for Create Mode
  const resetToEmptyForm = useCallback(() => {
    setStep(1);
    setTitle('');
    hasEditedCourseCodeRef.current = false;
    setCourseCode(generateSequentialCourseCode());
    setDescription('');
    setDepartmentId('');
    setCategory('');
    setDifficultyLevel('');
    setDurationHours('');
    setThumbnailUrl('');
    setStartDate('');
    setEndDate('');
    setCompletionPolicy('all_lessons_and_passing_assessment');
    setModules([]);
    setFinalAssessment(undefined);
    setActiveModuleIndex(0);
    setSelectedStudentIds(new Set());
    setPublishStatus('published');
    setStep1Error(null);
    setStep2Error(null);
    setPublishError(null);
    setPublishedCourse(null);
    setSaveDraftNotice(null);
    setSelectedLeadFacultyId(isFaculty ? (user?.id || '') : '');
    setFacultyDeptFilter('all');
    setStudentDeptFilter('all');
    setSelectedCohortId('all');
    setStudentSearchQuery('');
    setFacultySearchQuery('');
    setCertificateEnabled(false);
    setCertTitle('Certificate of Course Completion');
    setCertIssuingOrg((user as any)?.organizationName || 'VeniLearn Academic Institution');
    setCertRequireAllLessons(true);
    setCertRequireAssessment(true);
    setCertMinScore(70);
    setCertMinPercentage(100);
    setCertPoints(100);
    setCertTemplateId('standard');
    setCertValidityMonths(0);
    setSelectedSignatoryOption('creator_default');
  }, [isFaculty, user]);

  // Track previous editing ID to isolate state between Create and Edit modes
  const prevEditingIdRef = useRef<string | null>(editingCourseId);

  useEffect(() => {
    if (editingCourseId) {
      const existing = (courses || []).find((c) => c?.id && c.id.toLowerCase() === editingCourseId.toLowerCase());
      if (existing) {
        loadCourseIntoForm(existing);
      } else {
        apiClient.get<any>(`/courses/${editingCourseId}`)
          .then((res) => {
            if (res && res.data) {
              const mapped = mapBackendCourseToFrontend(res.data);
              loadCourseIntoForm(mapped);
            }
          })
          .catch((err) => {
            console.warn('Could not fetch course by id:', err);
          });
      }
    } else {
      // Transitioning from Edit mode to Create mode or loading fresh: ensure pristine empty state
      if (prevEditingIdRef.current !== null) {
        resetToEmptyForm();
      }
    }
    prevEditingIdRef.current = editingCourseId;
  }, [editingCourseId, courses, loadCourseIntoForm, resetToEmptyForm]);

  // Synchronize PostgreSQL-persisted assessments and trigger background migration
  useEffect(() => {
    // 1. Safe idempotent migration of legacy localStorage assessments
    if (!isAssessmentMigrationCompleted()) {
      migrateLocalStorageAssessmentsToPostgres().catch((err) => {
        console.warn('Background assessment migration notice:', err);
      });
    }

    // 2. Sync PostgreSQL assessments for this course if editing
    if (editingCourseId) {
      listAssessmentsApi({ courseId: editingCourseId })
        .then((pgAssessments) => {
          if (Array.isArray(pgAssessments) && pgAssessments.length > 0) {
            setModules((prevModules) => {
              let changed = false;
              const next = (prevModules || []).map((mod) => {
                let modChanged = false;
                let modAssessment = mod.assessment;
                const matchingModAsm = pgAssessments.find((a: any) => a.moduleId === mod.id && a.scope === 'module_assessment');
                if (matchingModAsm) {
                  modAssessment = mapBackendResponseToConfig(matchingModAsm);
                  modChanged = true;
                }

                const updatedLessons = (mod.lessons || []).map((lesson) => {
                  const matchingLessonAsm = pgAssessments.find((a: any) => a.lessonId === lesson.id && a.scope === 'lesson_quiz');
                  if (matchingLessonAsm) {
                    modChanged = true;
                    return {
                      ...lesson,
                      quizConfig: mapBackendResponseToConfig(matchingLessonAsm),
                    };
                  }
                  return lesson;
                });

                if (modChanged) {
                  changed = true;
                  return { ...mod, assessment: modAssessment, lessons: updatedLessons };
                }
                return mod;
              });
              return changed ? next : prevModules;
            });

            const matchingFinal = pgAssessments.find((a: any) => a.scope === 'final_assessment');
            if (matchingFinal) {
              setFinalAssessment(mapBackendResponseToConfig(matchingFinal));
            }
          }
        })
        .catch((err) => {
          console.warn('Notice: Could not sync course assessments from PostgreSQL:', err);
        });
    }
  }, [editingCourseId]);

  // -------------------------------------------------------------
  // STEP 3: Assign Faculty & Students
  // -------------------------------------------------------------
  // Lead Faculty selection state
  const [facultyDeptFilter, setFacultyDeptFilter] = useState<string>('all');
  const [facultySearchQuery, setFacultySearchQuery] = useState('');
  const [selectedLeadFacultyId, setSelectedLeadFacultyId] = useState<string>('');

  // Student assignment state (Optional)
  const [studentDeptFilter, setStudentDeptFilter] = useState<string>('all');
  const [studentSearchQuery, setStudentSearchQuery] = useState('');
  const [selectedStudentIds, setSelectedStudentIds] = useState<Set<string>>(new Set());
  const [selectedCohortId, setSelectedCohortId] = useState<string>('all');

  // Synchronize Step 1 department changes without locking Step 3 filters
  const handleDepartmentChange = (newDeptId: string) => {
    setDepartmentId(newDeptId);
  };

  // All faculty members from store
  const allFaculty = useMemo(() => {
    const list = getFaculty();
    return Array.isArray(list) ? list : [];
  }, [getFaculty]);

  // Auto-select lead faculty when faculty list loads if none currently selected
  useEffect(() => {
    if (!selectedLeadFacultyId && Array.isArray(allFaculty) && allFaculty.length > 0) {
      if (isFaculty && user?.id) {
        setSelectedLeadFacultyId(user.id);
      } else {
        setSelectedLeadFacultyId(allFaculty[0].id);
      }
    }
  }, [allFaculty, selectedLeadFacultyId, isFaculty, user]);

  // All students from store
  const allStudents = useMemo(() => {
    const list = getStudents();
    return Array.isArray(list) ? list : [];
  }, [getStudents]);

  // Filtered faculty for Step 3
  const filteredFaculty = useMemo(() => {
    return (allFaculty || []).filter((fac) => {
      if (!fac) return false;
      // Department filter - only filter when specific department selected
      if (facultyDeptFilter && facultyDeptFilter !== 'all') {
        const facDept = fac.departmentId || (fac as any).department?.id;
        if (facDept !== facultyDeptFilter) {
          return false;
        }
      }
      // Search query (name, id, email, rollNo)
      if (facultySearchQuery.trim()) {
        const q = facultySearchQuery.toLowerCase().trim();
        const fullName = `${fac.firstName || ''} ${fac.lastName || ''}`.toLowerCase();
        const displayName = (fac.displayName || '').toLowerCase();
        const email = (fac.email || '').toLowerCase();
        const id = (fac.id || '').toLowerCase();
        const rollNo = ((fac as any).rollNo || '').toLowerCase();
        if (!fullName.includes(q) && !displayName.includes(q) && !email.includes(q) && !id.includes(q) && !rollNo.includes(q)) {
          return false;
        }
      }
      return true;
    });
  }, [allFaculty, facultyDeptFilter, facultySearchQuery]);

  // Selected lead faculty details
  const selectedFacultyMember = useMemo(() => {
    return (allFaculty || []).find((f) => f && f.id === selectedLeadFacultyId);
  }, [allFaculty, selectedLeadFacultyId]);

  // Trainer authorized academic departments
  const trainerAuthorizedDepartments = useMemo(() => {
    const list = Array.isArray(departments) && departments.length > 0 ? departments : [];
    if (!isFaculty) return list;
    const userDeptId = user?.departmentId;
    if (!userDeptId) return list;
    const filtered = list.filter((d) => d && (d.id === userDeptId || (d as any).code === userDeptId));
    return filtered.length > 0 ? filtered : list;
  }, [isFaculty, user, departments]);

  // Trainer authorized cohorts/batches
  const trainerAuthorizedCohorts = useMemo(() => {
    const list = Array.isArray(cohorts) ? cohorts : [];
    if (!isFaculty) return list;
    const trainerId = user?.id || 'u-004';
    return list.filter((coh) => {
      if (!coh) return false;
      if (Array.isArray(coh.instructors) && coh.instructors.includes(trainerId)) return true;
      if (Array.isArray(coh.instructorIds) && coh.instructorIds.includes(trainerId)) return true;
      if (trainerId === 'u-004' && (coh.id === 'coh-001' || coh.id === 'coh-002')) return true;
      if (trainerId === 'u-003' && (coh.id === 'coh-003' || coh.id === 'coh-005')) return true;
      if (trainerId === 'u-005' && coh.id === 'coh-004') return true;
      if (editingCourseId && coh.courseId === editingCourseId) return true;
      return false;
    });
  }, [isFaculty, cohorts, user, editingCourseId]);

  // Trainer authorized student IDs (strictly restricted to assigned cohorts)
  const trainerAuthorizedStudentIds = useMemo(() => {
    if (!isFaculty) return null;
    const ids = new Set<string>();
    (trainerAuthorizedCohorts || []).forEach((c) => {
      if (c && Array.isArray(c.studentIds)) {
        c.studentIds.forEach((stId) => ids.add(stId));
      }
    });
    return ids;
  }, [isFaculty, trainerAuthorizedCohorts]);

  // Already enrolled student IDs (prevents duplicate assignment)
  const alreadyEnrolledStudentIds = useMemo(() => {
    if (!editingCourseId) return new Set<string>();
    const enrolled = (enrollments || [])
      .filter((e) => e?.courseId && e.courseId.toLowerCase() === editingCourseId.toLowerCase())
      .map((e) => e.userId);
    return new Set<string>(enrolled);
  }, [editingCourseId, enrollments]);

  // Filtered students for Step 3
  const filteredStudents = useMemo(() => {
    return (allStudents || []).filter((st) => {
      if (!st) return false;
      const stDept = st.departmentId || (st as any).department?.id;

      // Trainer isolation: must belong to trainer's authorized department & cohorts
      if (isFaculty) {
        if (trainerAuthorizedStudentIds && !trainerAuthorizedStudentIds.has(st.id)) {
          return false;
        }
        if (Array.isArray(trainerAuthorizedDepartments) && trainerAuthorizedDepartments.length > 0 && !trainerAuthorizedDepartments.some((d) => d && d.id === stDept)) {
          return false;
        }
      }

      // Department filter
      if (studentDeptFilter && studentDeptFilter !== 'all' && stDept !== studentDeptFilter) {
        return false;
      }
      // Cohort filter
      if (selectedCohortId && selectedCohortId !== 'all') {
        const targetCohort = (cohorts || []).find((c) => c && c.id === selectedCohortId);
        if (!targetCohort || !Array.isArray(targetCohort.studentIds) || !targetCohort.studentIds.includes(st.id)) {
          return false;
        }
      }
      // Search query (name, id, email, rollNo)
      if (studentSearchQuery.trim()) {
        const q = studentSearchQuery.toLowerCase().trim();
        const fullName = `${st.firstName || ''} ${st.lastName || ''}`.toLowerCase();
        const displayName = (st.displayName || '').toLowerCase();
        const email = (st.email || '').toLowerCase();
        const id = (st.id || '').toLowerCase();
        const rollNo = ((st as any).rollNo || '').toLowerCase();
        if (!fullName.includes(q) && !displayName.includes(q) && !email.includes(q) && !id.includes(q) && !rollNo.includes(q)) {
          return false;
        }
      }
      return true;
    });
  }, [allStudents, isFaculty, trainerAuthorizedStudentIds, trainerAuthorizedDepartments, studentDeptFilter, selectedCohortId, studentSearchQuery, cohorts]);

  // Student selection helpers
  const handleToggleStudent = (studentId: string) => {
    setSelectedStudentIds((prev) => {
      const next = new Set(prev);
      if (next.has(studentId)) {
        next.delete(studentId);
      } else {
        next.add(studentId);
      }
      return next;
    });
  };

  const handleSelectAllFilteredStudents = () => {
    setSelectedStudentIds((prev) => {
      const next = new Set(prev);
      filteredStudents.forEach((st) => {
        // Only select active/eligible students
        if (st.status !== 'suspended' && st.status !== 'deactivated') {
          next.add(st.id);
        }
      });
      return next;
    });
  };

  const handleDeselectAllFilteredStudents = () => {
    setSelectedStudentIds((prev) => {
      const next = new Set(prev);
      filteredStudents.forEach((st) => next.delete(st.id));
      return next;
    });
  };

  // -------------------------------------------------------------
  // STEP 4: Final Preview & Publish
  // -------------------------------------------------------------
  const [publishStatus, setPublishStatus] = useState<EntityStatus>('published');
  const [shareableLinkEnabled, setShareableLinkEnabled] = useState(true);
  const [isDefaultMandatory, setIsDefaultMandatory] = useState(false);
  const [isConfirmModalOpen, setIsConfirmModalOpen] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);
  const [publishError, setPublishError] = useState<string | null>(null);
  const [publishedCourse, setPublishedCourse] = useState<Course | null>(null);
  const [saveDraftNotice, setSaveDraftNotice] = useState<string | null>(null);

  // Helper: Department Name
  const getDepartmentName = (deptId?: string) => {
    if (!deptId || deptId === 'all') return 'All Departments';
    const dept = (departments || []).find((d) => d && (d.id === deptId || (d.name && d.name.toLowerCase() === deptId.toLowerCase())));
    return dept ? dept.name : deptId;
  };

  // Helper: Cohort Name
  const getStudentCohort = (studentId: string) => {
    const ch = (cohorts || []).find((c) => c && Array.isArray(c.studentIds) && c.studentIds.includes(studentId));
    return ch?.name || 'General Batch';
  };

  // Total curriculum statistics
  const totalLessonsCount = useMemo(() => {
    if (!Array.isArray(modules)) return 0;
    return modules.reduce((acc, m) => acc + (Array.isArray(m?.lessons) ? m.lessons.length : 0), 0);
  }, [modules]);

  const totalCurriculumMinutes = useMemo(() => {
    if (!Array.isArray(modules)) return 0;
    return modules.reduce(
      (acc, m) => acc + (Array.isArray(m?.lessons) ? m.lessons.reduce((lAcc, l) => lAcc + (l?.durationMinutes || 0), 0) : 0),
      0
    );
  }, [modules]);

  // Step 1 Validation
  const validateStep1 = (): boolean => {
    setStep1Error(null);
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setStep1Error('Course Title is required.');
      return false;
    }
    const isDuplicateCourse = (courses || []).some(
      (c) => c && c.id !== editingCourseId && (c.title || '').trim().toLowerCase() === trimmedTitle.toLowerCase()
    );
    if (isDuplicateCourse) {
      setStep1Error(`A course named "${trimmedTitle}" already exists. Please choose a different course name.`);
      return false;
    }
    if (!courseCode.trim()) {
      setStep1Error('Course Code is required.');
      return false;
    }
    if (!description.trim()) {
      setStep1Error('Course Description / Summary is required.');
      return false;
    }
    if (!departmentId) {
      setStep1Error('Department selection is required.');
      return false;
    }
    if (!difficultyLevel) {
      setStep1Error('Difficulty Level selection is required.');
      return false;
    }
    if (durationHours === '' || Number(durationHours) < 1) {
      setStep1Error('Estimated Duration in hours is required.');
      return false;
    }
    if (startDate && endDate && new Date(endDate) <= new Date(startDate)) {
      setStep1Error('Course End Date & Time must be later than Start Date & Time.');
      return false;
    }
    if (certificateEnabled) {
      if (certMinPercentage < 1 || certMinPercentage > 100) {
        setStep1Error('Required course completion percentage must be between 1% and 100%.');
        return false;
      }
      if (certPoints < 0 || isNaN(certPoints)) {
        setStep1Error('Reward points on completion must be a non-negative whole number.');
        return false;
      }
      if (!certSignerName.trim()) {
        setStep1Error('An authorized signatory name is required when certificates are enabled.');
        return false;
      }
    }
    return true;
  };

  // Step 2 Validation
  const validateStep2 = (): boolean => {
    setStep2Error(null);
    if (modules.length === 0) {
      setStep2Error('Please add at least one module before proceeding.');
      return false;
    }
    const hasEmptyModule = modules.some((m) => (m.lessons?.length || 0) === 0);
    if (hasEmptyModule) {
      setStep2Error('Each module should contain at least one lesson or assessment.');
      return false;
    }
    return true;
  };

  const handleNextFromStep1 = () => {
    if (validateStep1()) {
      setStep(2);
    }
  };

  const handleNextFromStep2 = () => {
    if (validateStep2()) {
      setStep(3);
    }
  };

  const handleNextFromStep3 = () => {
    setStep(4);
  };

  // Curriculum manipulation handlers
  // Module reordering
  const handleMoveModule = (index: number, direction: 'up' | 'down') => {
    if (direction === 'up' && index === 0) return;
    if (direction === 'down' && index === modules.length - 1) return;

    const targetIdx = direction === 'up' ? index - 1 : index + 1;
    const updated = [...modules];
    const [moved] = updated.splice(index, 1);
    updated.splice(targetIdx, 0, moved);

    const reordered = updated.map((m, idx) => ({ ...m, order: idx + 1 }));
    setModules(reordered);
    setActiveModuleIndex(targetIdx);
  };

  // Lesson reordering
  const handleMoveLesson = (modIndex: number, lessonIndex: number, direction: 'up' | 'down') => {
    const mod = modules[modIndex];
    if (!mod) return;
    if (direction === 'up' && lessonIndex === 0) return;
    if (direction === 'down' && lessonIndex === (mod.lessons?.length || 0) - 1) return;

    const targetIdx = direction === 'up' ? lessonIndex - 1 : lessonIndex + 1;
    const updatedLessons = [...(mod.lessons || [])];
    const [moved] = updatedLessons.splice(lessonIndex, 1);
    updatedLessons.splice(targetIdx, 0, moved);

    const reorderedLessons = updatedLessons.map((l, idx) => ({ ...l, order: idx + 1 }));
    const updatedModules = [...modules];
    updatedModules[modIndex] = {
      ...mod,
      lessons: reorderedLessons
    };
    setModules(updatedModules);
  };

  const handleAddModule = () => {
    const newMod: CourseModule = {
      id: `mod-${Date.now()}`,
      title: `Module ${modules.length + 1}`,
      order: modules.length + 1,
      lessons: []
    };
    setModules([...modules, newMod]);
    setActiveModuleIndex(modules.length);
  };

  const requestDeleteModule = (idx: number) => {
    if (modules.length <= 1) {
      alert('A course must retain at least one module.');
      return;
    }
    const targetModule = modules[idx];
    setConfirmModal({
      isOpen: true,
      title: _ts('delete_module_c84b32'),
      message: `Are you sure you want to delete "${targetModule.title}"? All contained lessons (${targetModule.lessons?.length || 0}) and any attached module assessment will be permanently removed.`,
      onConfirm: () => {
        const updated = modules.filter((_, i) => i !== idx).map((m, i) => ({ ...m, order: i + 1 }));
        setModules(updated);
        if (activeModuleIndex >= updated.length) {
          setActiveModuleIndex(Math.max(0, updated.length - 1));
        }
        setConfirmModal((prev) => ({ ...prev, isOpen: false }));
      }
    });
  };

  const handleAddLesson = (modIndex: number, type: 'video' | 'document' | 'quiz') => {
    const targetMod = modules[modIndex];
    if (!targetMod) return;
    const newLessonIndex = targetMod.lessons?.length || 0;
    const newLesson: Lesson = {
      id: `les-${Date.now()}-${newLessonIndex + 1}`,
      title: `Lesson ${newLessonIndex + 1}: ${type === 'video' ? 'Video Lecture' : type === 'document' ? 'Reading Material' : 'Knowledge Check'
        }`,
      type,
      durationMinutes: type === 'quiz' ? 15 : 20,
      isCompleted: false,
      order: newLessonIndex + 1
    };
    const updated = [...modules];
    updated[modIndex] = {
      ...updated[modIndex],
      lessons: [...(updated[modIndex]?.lessons || []), newLesson]
    };
    setModules(updated);

    if (type === 'video') {
      setVideoModalState({
        isOpen: true,
        modIndex,
        lessonIndex: newLessonIndex,
        lessonId: newLesson.id,
        title: newLesson.title,
        videoInfo: undefined,
      });
    }
  };

  const requestDeleteLesson = (modIndex: number, lessonIdx: number) => {
    const targetLesson = modules[modIndex]?.lessons[lessonIdx];
    if (!targetLesson) return;

    setConfirmModal({
      isOpen: true,
      title: _ts('delete_lesson_21828a'),
      confirmLabel: 'Delete Lesson',
      cancelLabel: 'Cancel',
      message: `Are you sure you want to remove "${targetLesson.title}" from this module? Any uploaded document or quiz configuration will be discarded.`,
      onConfirm: () => {
        const updated = [...modules];
        updated[modIndex] = {
          ...updated[modIndex],
          lessons: (updated[modIndex]?.lessons || []).filter((_, lI) => lI !== lessonIdx).map((l, i) => ({ ...l, order: i + 1 }))
        };
        setModules(updated);
        setConfirmModal((prev) => ({ ...prev, isOpen: false }));
      }
    });
  };

  // Document management in lessons
  const handleLessonDocumentUpload = (modIndex: number, lessonIndex: number, doc: UploadedDocumentInfo) => {
    const updated = [...modules];
    updated[modIndex].lessons[lessonIndex] = {
      ...updated[modIndex].lessons[lessonIndex],
      uploadedDocument: doc,
      contentUrl: doc.url || updated[modIndex].lessons[lessonIndex].contentUrl,
      type: 'document',
    };
    setModules(updated);
  };

  const handleLessonDocumentRemove = (modIndex: number, lessonIndex: number) => {
    const updated = [...modules];
    updated[modIndex].lessons[lessonIndex] = {
      ...updated[modIndex].lessons[lessonIndex],
      uploadedDocument: undefined
    };
    setModules(updated);
  };

  // Video modal triggers and handlers
  const handleOpenVideoModal = (modIndex: number, lessonIndex: number) => {
    const targetLesson = modules[modIndex]?.lessons[lessonIndex];
    if (!targetLesson) return;
    setVideoModalState({
      isOpen: true,
      modIndex,
      lessonIndex,
      lessonId: targetLesson.id,
      title: targetLesson.title,
      videoInfo: targetLesson.videoInfo,
    });
  };

  const handleSaveLessonVideo = (videoInfo: VideoLessonInfo, updatedTitle?: string) => {
    const { modIndex, lessonIndex } = videoModalState;
    if (modules[modIndex]?.lessons[lessonIndex]) {
      const updated = [...modules];
      const targetLesson = updated[modIndex].lessons[lessonIndex];
      const resolved = inferVideoInfo(videoInfo, updatedTitle || targetLesson.title, targetLesson.durationMinutes) || videoInfo;
      targetLesson.videoInfo = resolved;
      if (updatedTitle) targetLesson.title = updatedTitle;
      if (resolved.durationSeconds) {
        targetLesson.durationMinutes = Math.max(1, Math.ceil(resolved.durationSeconds / 60));
      }
      targetLesson.contentUrl = resolved.url || resolved.embedUrl;
      targetLesson.type = 'video';
      setModules(updated);
    }
  };

  const handleRemoveLessonVideo = (modIndex: number, lessonIndex: number) => {
    const updated = [...modules];
    if (updated[modIndex]?.lessons[lessonIndex]) {
      updated[modIndex].lessons[lessonIndex].videoInfo = undefined;
      updated[modIndex].lessons[lessonIndex].contentUrl = undefined;
      setModules(updated);
    }
  };

  // Assessment modal triggers
  const handleOpenLessonQuizModal = (modIndex: number, lessonIndex: number) => {
    const targetLesson = modules[modIndex]?.lessons[lessonIndex];
    if (!targetLesson) return;
    setAssessmentModalState({
      isOpen: true,
      scope: 'lesson_quiz',
      modIndex,
      lessonIndex,
      config: targetLesson.quizConfig
    });
  };

  const handleOpenModuleAssessmentModal = (modIndex: number) => {
    const targetMod = modules[modIndex];
    if (!targetMod) return;
    setAssessmentModalState({
      isOpen: true,
      scope: 'module_assessment',
      modIndex,
      lessonIndex: null,
      config: targetMod.assessment
    });
  };

  const handleOpenFinalAssessmentModal = () => {
    setAssessmentModalState({
      isOpen: true,
      scope: 'final_assessment',
      modIndex: null,
      lessonIndex: null,
      config: finalAssessment
    });
  };

  // Assessment removals with confirmation
  const requestRemoveLessonQuiz = (modIndex: number, lessonIndex: number) => {
    setConfirmModal({
      isOpen: true,
      title: _ts('remove_lesson_quiz_fca8dd'),
      message: _ts('are_you_sure_you_want_to_reset_a_6efbc4'),
      onConfirm: () => {
        const updated = [...modules];
        updated[modIndex].lessons[lessonIndex] = {
          ...updated[modIndex].lessons[lessonIndex],
          quizConfig: undefined
        };
        setModules(updated);
        setConfirmModal((prev) => ({ ...prev, isOpen: false }));
      }
    });
  };

  const requestRemoveModuleAssessment = (modIndex: number) => {
    const targetMod = modules[modIndex];
    setConfirmModal({
      isOpen: true,
      title: _ts('remove_module_assessment_fb33df'),
      message: `Are you sure you want to delete the assessment attached to "${targetMod.title}"?`,
      onConfirm: () => {
        const updated = [...modules];
        updated[modIndex] = {
          ...updated[modIndex],
          assessment: undefined
        };
        setModules(updated);
        setConfirmModal((prev) => ({ ...prev, isOpen: false }));
      }
    });
  };

  const requestRemoveFinalAssessment = () => {
    setConfirmModal({
      isOpen: true,
      title: _ts('remove_final_course_assessment_190566'),
      message: _ts('are_you_sure_you_want_to_remove__e2f86d'),
      onConfirm: () => {
        setFinalAssessment(undefined);
        setConfirmModal((prev) => ({ ...prev, isOpen: false }));
      }
    });
  };

  // Saving assessment from modal
  const handleSaveAssessmentConfig = (savedConfig: QuizAssessmentConfig) => {
    const { scope, modIndex, lessonIndex } = assessmentModalState;

    if (scope === 'lesson_quiz' && modIndex !== null && lessonIndex !== null) {
      const updated = [...modules];
      updated[modIndex].lessons[lessonIndex] = {
        ...updated[modIndex].lessons[lessonIndex],
        quizConfig: savedConfig
      };
      setModules(updated);
    } else if (scope === 'module_assessment' && modIndex !== null) {
      const updated = [...modules];
      updated[modIndex] = {
        ...updated[modIndex],
        assessment: savedConfig
      };
      setModules(updated);
    } else if (scope === 'final_assessment') {
      setFinalAssessment(savedConfig);
    }

    setAssessmentModalState((prev) => ({ ...prev, isOpen: false }));
  };

  // Pre-publish validation check
  const validateForPublish = (): { isValid: boolean; warnings: string[]; errors: string[] } => {
    const errors: string[] = [];
    const warnings: string[] = [];

    if (!title.trim()) errors.push('Course title is required.');
    if (!courseCode.trim()) errors.push('Course code is required.');
    if (modules.length === 0) errors.push('At least one module is required.');

    modules.forEach((m, mIdx) => {
      const lessonsList = Array.isArray(m.lessons) ? m.lessons : [];
      if (lessonsList.length === 0) {
        errors.push(`Module ${mIdx + 1} ("${m.title}") contains no lessons.`);
      }

      lessonsList.forEach((l) => {
        if (l.type === 'quiz' && (!l.quizConfig || !l.quizConfig.questions || l.quizConfig.questions.length === 0)) {
          warnings.push(`Lesson "${l.title}" in Module ${mIdx + 1} is set as Quiz but has no configured questions.`);
        }
      });

      if (m.assessment && (!m.assessment.questions || m.assessment.questions.length === 0)) {
        warnings.push(`Module assessment for "${m.title}" has no questions.`);
      }
    });

    if (startDate && endDate && new Date(endDate) <= new Date(startDate)) {
      errors.push('Course End Date & Time must be strictly later than Start Date & Time.');
    }

    if (certificateEnabled) {
      if (certMinPercentage < 1 || certMinPercentage > 100) {
        errors.push('Required course completion percentage must be between 1% and 100%.');
      }
      if (certPoints < 0 || isNaN(certPoints)) {
        errors.push('Reward points must be a non-negative whole number (0 or more).');
      }
      if (!certSignerName.trim()) {
        errors.push('An authorized certificate signatory is required when certificate issuance is enabled.');
      }
      if (!certSignerSignatureImage) {
        warnings.push('The selected signatory has no digital signature image configured in profile. It is recommended to configure a signature before publishing.');
      }
    }

    return {
      isValid: errors.length === 0,
      errors,
      warnings
    };
  };

  // Aggregated course documents available across all modules
  const allCourseDocuments = useMemo(() => {
    const docs: UploadedDocumentInfo[] = [];
    (modules || []).forEach((m) => {
      if (!m) return;
      (m.lessons || []).forEach((l) => {
        if (l?.uploadedDocument) {
          docs.push(l.uploadedDocument);
        }
      });
    });
    return docs;
  }, [modules]);

  // Overall assessment evaluation statistics
  const evaluationStats = useMemo(() => {
    let lessonQuizzesCount = 0;
    let moduleAssessmentsCount = 0;
    let totalMarks = 0;
    let totalQuestions = 0;

    (modules || []).forEach((m) => {
      if (!m) return;
      if (m.assessment && Array.isArray(m.assessment.questions) && m.assessment.questions.length > 0) {
        moduleAssessmentsCount += 1;
        totalMarks += m.assessment.totalMarks || 0;
        totalQuestions += m.assessment.questions.length;
      }
      (m.lessons || []).forEach((l) => {
        if (!l) return;
        if (l.quizConfig && Array.isArray(l.quizConfig.questions) && l.quizConfig.questions.length > 0) {
          lessonQuizzesCount += 1;
          totalMarks += l.quizConfig.totalMarks || 0;
          totalQuestions += l.quizConfig.questions.length;
        }
      });
    });

    const hasFinal = Boolean(finalAssessment && Array.isArray(finalAssessment.questions) && finalAssessment.questions.length > 0);
    if (hasFinal && finalAssessment && Array.isArray(finalAssessment.questions)) {
      totalMarks += finalAssessment.totalMarks || 0;
      totalQuestions += finalAssessment.questions.length;
    }

    return {
      lessonQuizzesCount,
      moduleAssessmentsCount,
      hasFinal,
      totalAssessments: lessonQuizzesCount + moduleAssessmentsCount + (hasFinal ? 1 : 0),
      totalMarks,
      totalQuestions
    };
  }, [modules, finalAssessment]);

  // Save draft notification and database persistence
  const [isSavingDraft, setIsSavingDraft] = useState(false);
  const handleSaveDraft = async () => {
    const trimmedCourseTitle = title.trim();
    if (trimmedCourseTitle) {
      const hasDuplicate = courses.some(
        (c) =>
          c.id !== editingCourseId &&
          c.title.trim().toLowerCase() === trimmedCourseTitle.toLowerCase()
      );
      if (hasDuplicate) {
        setSaveDraftNotice(`A course named "${trimmedCourseTitle}" already exists. Please use a different course name.`);
        return;
      }
    }
    setIsSavingDraft(true);
    setSaveDraftNotice('Saving course draft to database...');
    try {
      let resolvedThumbnail = thumbnailUrl?.trim();
      if (thumbnailUploadPromiseRef.current) {
        const pendingUrl = await thumbnailUploadPromiseRef.current;
        if (pendingUrl) resolvedThumbnail = pendingUrl.trim();
      }
      const generatedId = editingCourseId || `crs-${courseCode.toLowerCase().replace(/[^a-z0-9]/g, '-')}-${Date.now().toString().slice(-4)}`;
      const assignedInstructors = isFaculty
        ? (user?.id ? [user.id] : [])
        : (selectedLeadFacultyId ? [selectedLeadFacultyId] : (allFaculty.length > 0 ? [allFaculty[0].id] : []));
      const enrolledCount = selectedStudentIds.size;

      const activeOrgId = typeof window !== 'undefined'
        ? (sessionStorage.getItem('venilearn_active_org_id') || localStorage.getItem('venilearn_active_tenant_id') || user?.organizationId || '871abf8a-e563-4d0f-afc7-416d8da3df14')
        : (user?.organizationId || '871abf8a-e563-4d0f-afc7-416d8da3df14');

      const draftCourse: Course = {
        createdBy: user?.id || (isFaculty ? 'u-004' : 'u-001'),
        organizationId: activeOrgId,
        id: generatedId,
        title: title.trim() || 'Untitled Course Draft',
        description: description.trim(),
        shortDescription: description.trim() ? description.trim().slice(0, 140) + '...' : '',
        category: category || 'General',
        departmentId: departmentId && departmentId !== 'all' ? departmentId : undefined,
        level: (difficultyLevel as any) || 'beginner',
        durationHours: Number(durationHours) || 1,
        completionPolicy,
        thumbnail: resolvedThumbnail || getDefaultCourseCover(category, title),
        status: 'draft',
        version: 1,
        modules,
        finalAssessment,
        instructors: assignedInstructors,
        learnerCount: enrolledCount,
        enrolledLearners: enrolledCount,
        completionRate: 0,
        shareableLinkEnabled,
        isDefaultMandatory,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        completionPercentageRequired: certMinPercentage,
        completionPoints: certPoints,
        certificateConfig: {
          enabled: certificateEnabled,
          title: certTitle.trim() || 'Certificate of Course Completion',
          issuingOrganization: certIssuingOrg.trim() || companyName || (user as any)?.organizationName || '',
          templateId: certTemplateId,
          requireAllLessons: certRequireAllLessons,
          requirePassingAssessment: certRequireAssessment,
          minimumAssessmentScore: certMinScore,
          requiredCompletionPercentage: certMinPercentage,
          completionPoints: certPoints,
          validityMonths: certValidityMonths,
          authorizedSignerName: certSignerName.trim() || user?.displayName || 'Authorized Signatory',
          authorizedSignerTitle: certSignerTitle.trim() || 'Lead Instructor & Curriculum Director',
          authorizedSignatureImage: certSignerSignatureImage,
        },
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };

      const res = await saveCourse(draftCourse, Array.from(selectedStudentIds), isEditing);
      if (res.success && res.course) {
        setSaveDraftNotice('Course draft successfully saved and persisted to database.');
        fetchCourses(true);
      } else {
        setSaveDraftNotice(res.error || 'Failed to save draft to database.');
      }
    } catch (err: any) {
      console.error('Draft save error:', err);
      setSaveDraftNotice(err?.message || 'Failed to save draft to database.');
    } finally {
      setIsSavingDraft(false);
      setTimeout(() => setSaveDraftNotice(null), 5000);
    }
  };

  // Final Publish Handler
  const handleConfirmPublish = async () => {
    const preCheck = validateForPublish();
    if (!preCheck.isValid) {
      setPublishError(preCheck.errors.join(' '));
      return;
    }

    setIsPublishing(true);
    setPublishError(null);

    try {
      let resolvedThumbnail = thumbnailUrl?.trim();
      if (thumbnailUploadPromiseRef.current) {
        const pendingUrl = await thumbnailUploadPromiseRef.current;
        if (pendingUrl) resolvedThumbnail = pendingUrl.trim();
      }
      const generatedId = editingCourseId || `crs-${courseCode.toLowerCase().replace(/[^a-z0-9]/g, '-')}-${Date.now().toString().slice(-4)}`;
      const assignedInstructors = isFaculty
        ? (user?.id ? [user.id] : [])
        : (selectedLeadFacultyId ? [selectedLeadFacultyId] : (allFaculty.length > 0 ? [allFaculty[0].id] : []));
      const enrolledCount = selectedStudentIds.size;

      const activeOrgId = (typeof window !== 'undefined'
        ? (sessionStorage.getItem('venilearn_active_org_id') || localStorage.getItem('venilearn_active_tenant_id'))
        : null) || user?.organizationId || '871abf8a-e563-4d0f-afc7-416d8da3df14';

      const newCourse: Course = {
        createdBy: user?.id || (isFaculty ? 'u-004' : 'u-001'),
        organizationId: activeOrgId,
        id: generatedId,
        title: title.trim(),
        description: description.trim(),
        shortDescription: description.trim().slice(0, 140) + '...',
        category: category || 'General',
        departmentId: departmentId && departmentId !== 'all' ? departmentId : undefined,
        level: (difficultyLevel as any) || 'beginner',
        durationHours: Number(durationHours) || 1,
        completionPolicy,
        thumbnail: resolvedThumbnail || getDefaultCourseCover(category, title),
        status: 'published',
        version: 1,
        modules,
        finalAssessment,
        instructors: assignedInstructors,
        learnerCount: enrolledCount,
        enrolledLearners: enrolledCount,
        completionRate: 0,
        shareableLinkEnabled,
        isDefaultMandatory,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        completionPercentageRequired: certMinPercentage,
        completionPoints: certPoints,
        certificateConfig: {
          enabled: certificateEnabled,
          title: certTitle.trim() || 'Certificate of Course Completion',
          issuingOrganization: certIssuingOrg.trim() || companyName || (user as any)?.organizationName || '',
          templateId: certTemplateId,
          requireAllLessons: certRequireAllLessons,
          requirePassingAssessment: certRequireAssessment,
          minimumAssessmentScore: certMinScore,
          requiredCompletionPercentage: certMinPercentage,
          completionPoints: certPoints,
          validityMonths: certValidityMonths,
          authorizedSignerName: certSignerName.trim() || user?.displayName || 'Authorized Signatory',
          authorizedSignerTitle: certSignerTitle.trim() || 'Principal Faculty & Curriculum Lead',
          authorizedSignatureImage: certSignerSignatureImage,
        },
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };

      // 1. Persist course with modules, lessons, and assignments to PostgreSQL backend
      const trimmedTitle = title.trim();
      const duplicateCourse = courses.find(
        (c) =>
          c.id !== editingCourseId &&
          c.title.trim().toLowerCase() === trimmedTitle.toLowerCase()
      );
      if (duplicateCourse) {
        throw new Error(`A course named "${trimmedTitle}" already exists. Please choose a different course name.`);
      }

      const courseSlug = (courseCode || title)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)+/g, '') || `course-${Date.now()}`;

      const courseToPersist: Course = {
        ...newCourse,
        slug: courseSlug,
      };

      const res = await saveCourse(courseToPersist, Array.from(selectedStudentIds), isEditing);
      if (!res.success || !res.course) {
        throw new Error(res.error || 'Database persistence failed. Please verify connection and retry.');
      }

      setPublishStatus('published');
      setPublishedCourse(res.course);
      setIsConfirmModalOpen(false);
      setIsPublishing(false);
      setShowPublishSuccessModal(true);
      fetchCourses(true);
    } catch (err: any) {
      console.error('Publishing error:', err);
let errorMsg = err?.message || 'An unexpected error occurred while publishing the course to the database.';
      if (err?.details && Array.isArray(err.details)) {
        const issues = err.details.map((d: any) => `${d.field ? `${d.field}: ` : ''}${d.message}`).join(', ');
        if (issues) errorMsg = `Validation error: ${issues}`;
      }
      setPublishError(errorMsg);
      setIsPublishing(false);
    }
  };

  // If course was successfully published, show the dedicated Success View
  if (publishedCourse) {
    return (
      <div style={{ maxWidth: '820px', margin: '0 auto', padding: '32px 16px' }}>
        <div
          className="card"
          style={{
            textAlign: 'center',
            padding: '40px 32px',
            borderTop: '5px solid var(--success)'
          }}
        >
          <div
            style={{
              width: '76px',
              height: '76px',
              borderRadius: '50%',
              background: 'var(--success-bg, rgba(16, 185, 129, 0.15))',
              color: 'var(--success)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 20px',
              boxShadow: '0 0 0 10px rgba(16, 185, 129, 0.08)'
            }}
          >
            <CheckCircle2 size={44} />
          </div>

          <span className="badge badge-success" style={{ marginBottom: '12px', fontSize: '0.85rem' }}>
            {_ts('lifecycle_published_active_c25e91')}
          </span>
          <h1 style={{ fontSize: '1.8rem', fontWeight: 800, marginBottom: '10px' }}>
            {_ts('course_published_successfully_0257b5')}
          </h1>
          <p className="text-secondary" style={{ maxWidth: '560px', margin: '0 auto 24px', fontSize: '0.95rem' }}>
            <strong>"{publishedCourse.title}"</strong> ({courseCode}{_ts('is_now_active_in_the_catalog_eli_fda307')}
          </p>

          {/* Quick Metrics Bar */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
              gap: '16px',
              background: 'var(--bg-input)',
              borderRadius: 'var(--radius-lg)',
              padding: '18px 24px',
              marginBottom: '32px',
              textAlign: 'left'
            }}
          >
            <div>
              <div className="text-muted text-xs">{_ts('department_1d17cb')}</div>
              <div style={{ fontWeight: 700, fontSize: '0.95rem' }}>{getDepartmentName(publishedCourse.departmentId)}</div>
            </div>
            <div>
              <div className="text-muted text-xs">{_ts('lead_faculty_68d9a6')}</div>
              <div style={{ fontWeight: 700, fontSize: '0.95rem' }}>
                {selectedFacultyMember ? selectedFacultyMember.displayName || selectedFacultyMember.firstName : _ts('assigned_faculty_974222')}
              </div>
            </div>
            <div>
              <div className="text-muted text-xs">{_ts('pre_enrolled_students_b0a314')}</div>
              <div style={{ fontWeight: 700, fontSize: '0.95rem', color: 'var(--primary)' }}>
                {selectedStudentIds.size > 0 ? `${selectedStudentIds.size} Students Enrolled` : '0 (Open for Enrollment)'}
              </div>
            </div>
            <div>
              <div className="text-muted text-xs">{_ts('curriculum_scope_d49f71')}</div>
              <div style={{ fontWeight: 700, fontSize: '0.95rem' }}>
                {publishedCourse?.modules?.length || 0} {_ts('modules_bull_14ca4b')} {totalLessonsCount} {_ts('lessons_454723')}
              </div>
            </div>
          </div>

          {/* Next Action Buttons */}
          <div style={{ display: 'flex', justifyContent: 'center', gap: '14px', flexWrap: 'wrap' }}>
            <button
              className="btn btn-primary"
              style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '12px 24px' }}
              onClick={() => navigate('/courses')}
            >
              <BookOpen size={16} /> {isFaculty ? _ts('go_to_my_courses_4bfc55') : _ts('view_in_courses_catalog_3a5269')}
            </button>

            <button
              className="btn btn-secondary"
              style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '12px 20px' }}
              onClick={() => navigate(`/courses/${publishedCourse.id}/share`)}
            >
              <Share2 size={16} /> {_ts('share_course_link_bcb603')}
            </button>

            {isAdmin && (
              <button
                className="btn btn-secondary"
                style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '12px 20px' }}
                onClick={() => navigate(`/courses/${publishedCourse.id}/assign-students`)}
              >
                <UserPlus size={16} /> {_ts('assign_more_students_2d4b35')}
              </button>
            )}

            <button
              className="btn btn-secondary"
              style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '12px 18px' }}
              onClick={() => {
                setPublishedCourse(null);
                setStep(1);
                setTitle('');
                hasEditedCourseCodeRef.current = false;
                setCourseCode(generateSequentialCourseCode());
                setDescription('');
                setSelectedStudentIds(new Set());
              }}
            >
              <Plus size={16} /> {_ts('create_another_course_62e94e')}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div style={{ paddingBottom: '60px' }}>
      {/* Top Header Bar */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: '20px',
          flexWrap: 'wrap',
          gap: '12px'
        }}
      >
        <BackToCoursesButton />

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          {saveDraftNotice && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                padding: '6px 12px',
                borderRadius: 'var(--radius-md)',
                background: 'var(--success-bg, rgba(16, 185, 129, 0.15))',
                color: 'var(--success)',
                fontSize: '0.8rem',
                fontWeight: 600
              }}
            >
              <CheckCircle2 size={14} /> {saveDraftNotice}
            </div>
          )}

          {isEditing ? (
            <span className="badge badge-primary" style={{ fontWeight: 600 }}>
              {_ts('edit_mode_87952d')} {editingCourse?.title || editingCourseId}
            </span>
          ) : (
            <span className="badge badge-draft" style={{ fontWeight: 600 }}>
              {_ts('create_mode_bull_new_course_58ba3c')}
            </span>
          )}

          <span className="badge badge-warning" style={{ fontWeight: 600, textTransform: 'capitalize' }}>
            {_ts('lifecycle_6020c7')} {publishStatus} (v{isEditing ? (editingCourse?.version || 1) : '1.0'})
          </span>

          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={handleSaveDraft}
            style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
          >
            <Save size={14} /> {_ts('save_draft_5778e1')}
          </button>
        </div>
      </div>

      {/* 4-STEP PROGRESS INDICATOR */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
          gap: '8px',
          background: 'var(--bg-card)',
          border: '1px solid var(--border-subtle)',
          borderRadius: 'var(--radius-lg)',
          padding: '10px 16px',
          marginBottom: '24px'
        }}
      >
        {[
          { stepNum: 1, title: '1. Basic Information', subtitle: _ts('title_code_department_af2a4d') },
          { stepNum: 2, title: '2. Curriculum & Lessons', subtitle: _ts('modules_lessons_format_5ec362') },
          { stepNum: 3, title: isFaculty ? '3. Assign Students' : '3. Assign Faculty & Students', subtitle: isFaculty ? 'Pre-enroll cohort students' : 'Lead faculty & pre-enroll' },
          { stepNum: 4, title: '4. Preview & Publish', subtitle: _ts('audit_publish_live_9e302f') }
        ].map((s) => {
          const isActive = step === s.stepNum;
          const isCompleted = step > s.stepNum;

          return (
            <button
              key={s.stepNum}
              type="button"
              onClick={() => {
                // Allow navigating backwards freely, or forward if validated
                if (s.stepNum < step) {
                  setStep(s.stepNum as any);
                } else if (s.stepNum === 2 && validateStep1()) {
                  setStep(2);
                } else if (s.stepNum === 3 && validateStep1() && validateStep2()) {
                  setStep(3);
                } else if (s.stepNum === 4 && validateStep1() && validateStep2()) {
                  setStep(4);
                }
              }}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
                padding: '10px 12px',
                borderRadius: 'var(--radius-md)',
                background: isActive ? 'var(--primary-light, rgba(99, 102, 241, 0.1))' : 'transparent',
                border: isActive ? '1px solid var(--primary)' : '1px solid transparent',
                textAlign: 'left',
                cursor: 'pointer',
                transition: 'all 0.2s ease'
              }}
            >
              <div
                style={{
                  width: '28px',
                  height: '28px',
                  borderRadius: '50%',
                  background: isCompleted ? 'var(--success)' : isActive ? 'var(--primary)' : 'var(--bg-input)',
                  color: isCompleted || isActive ? '#fff' : 'var(--text-muted)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '0.8rem',
                  fontWeight: 700,
                  flexShrink: 0
                }}
              >
                {isCompleted ? <Check size={16} /> : s.stepNum}
              </div>
              <div style={{ overflow: 'hidden' }}>
                <div
                  style={{
                    fontWeight: 700,
                    fontSize: '0.85rem',
                    color: isActive ? 'var(--primary)' : isCompleted ? 'var(--text-primary)' : 'var(--text-muted)',
                    whiteSpace: 'nowrap',
                    textOverflow: 'ellipsis'
                  }}
                >
                  {s.title}
                </div>
                <div
                  className="text-muted text-xs"
                  style={{ fontSize: '0.72rem', whiteSpace: 'nowrap', textOverflow: 'ellipsis' }}
                >
                  {s.subtitle}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* ========================================================= */}
      {/* STEP 1: BASIC INFORMATION                                 */}
      {/* ========================================================= */}
      {step === 1 && (
        <div className="card" style={{ maxWidth: '880px', margin: '0 auto' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '8px' }}>
            <span
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '8px',
                background: 'var(--primary-light, rgba(99, 102, 241, 0.15))',
                color: 'var(--primary)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}
            >
              <BookOpen size={18} />
            </span>
            <div>
              <h2 style={{ fontSize: '1.25rem', margin: 0, fontWeight: 700 }}>{_ts('step_1_course_basic_information_ea5d3e')}</h2>
              <p className="text-secondary text-sm" style={{ margin: 0 }}>
                {_ts('define_core_academic_attributes__1b37a2')}
              </p>
            </div>
          </div>

          <hr style={{ border: 'none', borderTop: '1px solid var(--border-subtle)', margin: '16px 0 20px' }} />

          {step1Error && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '12px 16px',
                borderRadius: 'var(--radius-md)',
                background: 'var(--danger-bg, rgba(239, 68, 68, 0.1))',
                border: '1px solid var(--danger, #ef4444)',
                color: 'var(--danger, #ef4444)',
                fontSize: '0.85rem',
                marginBottom: '20px'
              }}
            >
              <AlertCircle size={16} />
              <span>{step1Error}</span>
            </div>
          )}

          <div style={{ marginBottom: '16px' }}>
            <div className="form-group" style={{ margin: 0 }}>
              <label className="form-label" style={{ fontWeight: 600 }}>
                {_ts('course_title_3d5e61')} <span className="required" style={{ color: 'var(--danger)' }}>*</span>
              </label>
              <input
                type="text"
                className="form-input"
                placeholder={_ts('e_g_advanced_microservices_distr_f1f657')}
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  if (step1Error) setStep1Error(null);
                }}
              />
              {title.trim() && (courses || []).some(
                (c) => c && c.id !== editingCourseId && (c.title || '').trim().toLowerCase() === title.trim().toLowerCase()
              ) && (
                <span style={{ color: 'var(--danger, #ef4444)', fontSize: '0.78rem', marginTop: '4px', display: 'block' }}>
                  {_ts('a_course_named_7ce6d1')}{title.trim()}{_ts('already_exists_please_choose_a_d_9ee483')}
                </span>
              )}
            </div>
          </div>

          <div className="form-group" style={{ marginBottom: '16px' }}>
            <label className="form-label" style={{ fontWeight: 600 }}>
              {_ts('course_description_summary_a07724')} <span className="required" style={{ color: 'var(--danger)' }}>*</span>
            </label>
            <textarea
              className="form-textarea"
              rows={3}
              placeholder={_ts('provide_a_clear_description_of_t_e0119b')}
              value={description}
              onChange={(e) => {
                setDescription(e.target.value);
                if (step1Error) setStep1Error(null);
              }}
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '16px', marginBottom: '16px' }}>
            {/* Department Selection - Critical for Step 3 filtering */}
            <div className="form-group" style={{ margin: 0 }}>
              <label className="form-label" style={{ fontWeight: 600 }}>
                {_ts('department_1d17cb')} <span className="required" style={{ color: 'var(--danger)' }}>*</span>
              </label>
              <select
                className="form-select"
                value={departmentId}
                onChange={(e) => {
                  handleDepartmentChange(e.target.value);
                  if (step1Error) setStep1Error(null);
                }}
                style={{ fontWeight: 600 }}
              >
                <option value="">{_ts('select_department_b9c1b9')}</option>
                <option value="all">All Departments (Open to All)</option>
                {(() => {
                  const list = trainerAuthorizedDepartments || [];
                  const idsSet = new Set(list.map((d) => d.id));
                  const mains = list.filter((d) => !d.parentId || !idsSet.has(d.parentId));
                  return mains.map((main) => {
                    const subs = list.filter((d) => d.parentId === main.id);
                    if (subs.length === 0) {
                      return (
                        <option key={main.id} value={main.id}>
                          {main.name}
                        </option>
                      );
                    }
                    return (
                      <optgroup key={main.id} label={main.name}>
                        <option value={main.id}>All {main.name}</option>
                        {subs.map((sub) => (
                          <option key={sub.id} value={sub.id}>
                            &nbsp;&nbsp;{sub.name}
                          </option>
                        ))}
                      </optgroup>
                    );
                  });
                })()}
              </select>
              <span className="text-muted text-xs" style={{ display: 'block', marginTop: '4px' }}>
                {_ts('used_to_filter_and_prioritize_fa_a66614')}
              </span>
            </div>

            {/* Difficulty Level */}
            <div className="form-group" style={{ margin: 0 }}>
              <label className="form-label" style={{ fontWeight: 600 }}>
                {_ts('difficulty_level_24fd70')}
              </label>
              <select
                className="form-select"
                value={difficultyLevel}
                onChange={(e) => {
                  setDifficultyLevel(e.target.value as any);
                  if (step1Error) setStep1Error(null);
                }}
              >
                <option value="">{_ts('select_difficulty_level_498a8e')}</option>
                <option value="beginner">{_ts('beginner_foundational_d0076f')}</option>
                <option value="intermediate">{_ts('intermediate_core_skills_f994ff')}</option>
                <option value="advanced">{_ts('advanced_mastery_78f1bd')}</option>
              </select>
            </div>

            {/* Estimated Duration */}
            <div className="form-group" style={{ margin: 0 }}>
              <label className="form-label" style={{ fontWeight: 600 }}>
                {_ts('estimated_duration_hours_bebfed')}
              </label>
              <input
                type="text"
                inputMode="numeric"
                className="form-input"
                placeholder="e.g. 24"
                value={durationHours}
                onWheel={(e) => e.currentTarget.blur()}
                onChange={(e) => {
                  const digits = e.target.value.replace(/[^\d]/g, '').slice(0, 3);
                  if (digits === '') {
                    setDurationHours('');
                  } else {
                    const num = Math.min(300, Math.max(1, parseInt(digits, 10)));
                    setDurationHours(num);
                  }
                  if (step1Error) setStep1Error(null);
                }}
              />
            </div>
          </div>

          {/* Course Cover / Thumbnail Image Upload (Replaces manual URL & Completion Policy) */}
          <div className="form-group" style={{ marginBottom: '24px' }}>
            <label className="form-label" style={{ fontWeight: 600, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span>{_ts('course_cover_thumbnail_image_6adce2')}</span>
              <span className="text-muted text-xs" style={{ fontWeight: 400 }}>
                {_ts('png_jpg_jpeg_webp_bull_max_5_mb__e8be5a').replace(/&bull;/g, '•')}
              </span>
            </label>

            <input
              type="file"
              ref={thumbnailFileInputRef}
              accept="image/png,image/jpeg,image/jpg,image/webp"
              style={{ display: 'none' }}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleThumbnailFileSelect(file);
              }}
            />

            {thumbnailError && (
              <div
                style={{
                  background: 'rgba(239, 68, 68, 0.1)',
                  border: '1px solid rgba(239, 68, 68, 0.3)',
                  color: 'var(--danger)',
                  padding: '10px 14px',
                  borderRadius: 'var(--radius-md)',
                  fontSize: '0.825rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  marginBottom: '12px',
                }}
              >
                <AlertCircle size={16} style={{ flexShrink: 0 }} />
                <span>{thumbnailError}</span>
              </div>
            )}

            {isUploadingThumbnail && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '10px',
                  padding: '12px 16px',
                  borderRadius: 'var(--radius-md)',
                  background: 'rgba(37, 99, 235, 0.08)',
                  border: '1px solid var(--primary)',
                  marginBottom: '14px',
                  fontSize: '0.85rem',
                  color: 'var(--primary)',
                }}
              >
                <RefreshCw size={16} className="animate-spin" />
                <span>{_ts('uploading_course_cover_image_to__75f72d')}</span>
              </div>
            )}

            {thumbnailUrl ? (
              /* Image Preview Box with Replace & Remove actions */
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: '20px',
                  alignItems: 'center',
                  padding: '16px',
                  borderRadius: 'var(--radius-md)',
                  background: 'var(--bg-input)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <div
                  style={{
                    width: '240px',
                    height: '135px',
                    borderRadius: 'var(--radius-md)',
                    overflow: 'hidden',
                    background: '#0f172a',
                    border: '1px solid var(--border-subtle)',
                    boxShadow: 'var(--shadow-sm)',
                    position: 'relative',
                    flexShrink: 0,
                  }}
                >
                  <img
                    src={resolveCourseCoverUrl(thumbnailUrl)}
                    alt="Course Thumbnail Preview"
                    style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                  />
                  <div
                    style={{
                      position: 'absolute',
                      top: '6px',
                      left: '6px',
                      background: 'rgba(0,0,0,0.65)',
                      color: '#fff',
                      fontSize: '0.65rem',
                      fontWeight: 700,
                      padding: '2px 6px',
                      borderRadius: '4px',
                      backdropFilter: 'blur(2px)',
                    }}
                  >
                    {thumbnailUrl.includes('amazonaws.com') ? _ts('aws_s3_cover_03ffb2') : _ts('live_preview_f5c106')}
                  </div>
                </div>

                <div style={{ flex: 1, minWidth: '240px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span style={{ fontSize: '0.9rem', fontWeight: 700, color: 'var(--text-main)' }}>
                      {_ts('cover_image_active_08b1a8')}
                    </span>
                  </div>
                  <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                    {_ts('this_cover_image_will_be_display_04a9ef')}
                  </p>

                  <div style={{ display: 'flex', gap: '10px', marginTop: '6px', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => thumbnailFileInputRef.current?.click()}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.8rem' }}
                    >
                      <Upload size={14} /> Upload Custom Image
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={handleResetDefaultThumbnail}
                      style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}
                    >
                      {_ts('regenerate_academic_banner_affbc0')}
                    </button>
                    <button
                      type="button"
                      className="btn btn-danger-outline btn-sm"
                      onClick={handleRemoveThumbnail}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        fontSize: '0.8rem',
                        color: 'var(--danger)',
                        border: '1px solid var(--danger)',
                        background: 'transparent',
                        borderRadius: 'var(--radius-sm)',
                        padding: '6px 12px',
                        cursor: 'pointer',
                      }}
                    >
                      <Trash2 size={14} /> {_ts('clear_dc30bc')}
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              /* Drag and Drop Upload Area */
              <div
                onDragOver={handleThumbnailDragOver}
                onDragLeave={handleThumbnailDragLeave}
                onDrop={handleThumbnailDrop}
                onClick={() => thumbnailFileInputRef.current?.click()}
                style={{
                  border: isDraggingThumbnail ? '2px dashed var(--primary)' : '2px dashed var(--border-subtle)',
                  borderRadius: 'var(--radius-md)',
                  padding: '28px 20px',
                  textAlign: 'center',
                  background: isDraggingThumbnail ? 'rgba(37, 99, 235, 0.06)' : 'var(--bg-input)',
                  cursor: 'pointer',
                  transition: 'all 0.18s ease',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '10px',
                }}
              >
                <div
                  style={{
                    width: '48px',
                    height: '48px',
                    borderRadius: '50%',
                    background: 'rgba(37, 99, 235, 0.12)',
                    color: 'var(--primary)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Upload size={22} />
                </div>
                <div>
                  <div style={{ fontWeight: 600, fontSize: '0.92rem', color: 'var(--text-main)', marginBottom: '3px' }}>
                    Upload Course Cover Image, or <span style={{ color: 'var(--primary)', textDecoration: 'underline' }}>{_ts('browse_image_files_2598c0')}</span>
                  </div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                    Supports PNG, JPG, JPEG, WebP, and SVG
                  </div>
                </div>
                <div style={{ display: 'flex', gap: '8px', marginTop: '6px', flexWrap: 'wrap', justifyContent: 'center' }} onClick={(e) => e.stopPropagation()}>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => thumbnailFileInputRef.current?.click()}
                    style={{ fontSize: '0.8rem', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                  >
                    <Upload size={14} /> Upload Image
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={handleResetDefaultThumbnail}
                    style={{ fontSize: '0.8rem', color: 'var(--primary)', fontWeight: 600 }}
                  >
                    {_ts('use_high_res_academic_cover_647c34')}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* ------------------------------------------------------------- */}
          {/* COURSE AVAILABILITY WINDOW                                     */}
          {/* ------------------------------------------------------------- */}
          <div
            style={{
              marginBottom: '24px',
              padding: '22px',
              borderRadius: 'var(--radius-lg)',
              background: 'var(--bg-card)',
              border: '1px solid var(--border-subtle)',
              boxShadow: 'var(--shadow-sm)'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px', flexWrap: 'wrap', gap: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div style={{
                  width: '38px',
                  height: '38px',
                  borderRadius: '10px',
                  background: 'rgba(99, 102, 241, 0.15)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: 'var(--primary)'
                }}>
                  <Clock size={20} />
                </div>
                <div>
                  <h3 style={{ fontSize: '1.05rem', margin: 0, fontWeight: 700 }}>{_ts('course_availability_start_end_da_c573d2')}</h3>
                  <p className="text-secondary text-xs" style={{ margin: 0 }}>
                    {_ts('configure_the_access_schedule_st_2e1447')} <strong>{user?.timezone || 'America/New_York'}</strong>
                  </p>
                </div>
              </div>

              {(startDate || endDate) && (
                <span className="badge badge-primary" style={{ fontSize: '0.75rem' }}>
                  {_ts('scheduled_window_configured_95d2e9')}
                </span>
              )}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '16px', marginBottom: '14px' }}>
              <div className="form-group" style={{ margin: 0 }}>
                <label className="form-label" style={{ fontWeight: 600, fontSize: '0.85rem' }}>
                  {_ts('start_date_time_optional_e06ab4')}
                </label>
                <input
                  type="datetime-local"
                  className="form-input"
                  value={startDate}
                  onChange={(e) => {
                    setStartDate(e.target.value);
                    if (step1Error) setStep1Error(null);
                  }}
                  style={{ width: '100%' }}
                />
                <span className="text-muted text-xs" style={{ display: 'block', marginTop: '4px' }}>
                  {_ts('before_start_date_students_canno_54d9cc')}
                </span>
              </div>

              <div className="form-group" style={{ margin: 0 }}>
                <label className="form-label" style={{ fontWeight: 600, fontSize: '0.85rem' }}>
                  {_ts('end_date_time_optional_c7721d')}
                </label>
                <input
                  type="datetime-local"
                  className="form-input"
                  value={endDate}
                  onChange={(e) => {
                    setEndDate(e.target.value);
                    if (step1Error) setStep1Error(null);
                  }}
                  style={{ width: '100%' }}
                />
                <span className="text-muted text-xs" style={{ display: 'block', marginTop: '4px' }}>
                  {_ts('after_end_date_course_enters_rea_f72beb')}
                </span>
              </div>
            </div>

            <div style={{
              background: 'var(--bg-input)',
              padding: '12px 16px',
              borderRadius: 'var(--radius-md)',
              border: '1px solid var(--border-subtle)',
              fontSize: '0.8rem',
              color: 'var(--text-secondary)',
              lineHeight: 1.5
            }}>
              <strong>{_ts('access_lifecycle_rules_bcb3c6')}</strong>
              <ul style={{ margin: '4px 0 0 16px', padding: 0 }}>
                <li><strong>{_ts('before_start_date_19742e')}</strong> {_ts('students_see_an_informative_open_9f1184')}</li>
                <li><strong>{_ts('between_dates_773d78')}</strong> {_ts('enrolled_students_access_lessons_68bde5')}</li>
                <li><strong>{_ts('after_end_date_f41b6a')}</strong> {_ts('content_remains_available_in_rea_a1f6d7')}</li>
              </ul>
            </div>
          </div>

          {/* ------------------------------------------------------------- */}
          {/* COMPLETION, CERTIFICATE & REWARDS SECTION                     */}
          {/* ------------------------------------------------------------- */}
          <div
            style={{
              marginBottom: '24px',
              padding: '22px',
              borderRadius: 'var(--radius-lg)',
              background: 'var(--bg-card)',
              border: '1px solid var(--border-subtle)',
              boxShadow: 'var(--shadow-sm)'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px', flexWrap: 'wrap', gap: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div style={{
                  width: '38px',
                  height: '38px',
                  borderRadius: '10px',
                  background: certificateEnabled ? 'rgba(37, 99, 235, 0.15)' : 'var(--bg-input)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: certificateEnabled ? 'var(--primary)' : 'var(--text-muted)'
                }}>
                  <Award size={20} />
                </div>
                <div>
                  <h3 style={{ fontSize: '1.05rem', margin: 0, fontWeight: 700 }}>{_ts('completion_certificate_rewards_b3bd28')}</h3>
                  <p className="text-secondary text-xs" style={{ margin: 0 }}>
                    {_ts('configure_certificate_eligibilit_dc223e')}
                  </p>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '0.875rem', fontWeight: 600 }}>
                  <input
                    type="checkbox"
                    checked={certificateEnabled}
                    onChange={(e) => setCertificateEnabled(e.target.checked)}
                    style={{ width: '16px', height: '16px', accentColor: 'var(--primary)' }}
                  />
                  {_ts('issue_certificate_9b0fad')} {certificateEnabled ? _ts('yes_93cba0') : 'No'}
                </label>
                {certificateEnabled && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => setShowCertPreviewModal(true)}
                    style={{ gap: '6px', fontSize: '0.78rem' }}
                  >
                    <Eye size={14} /> {_ts('preview_certificate_9b7fb5')}
                  </button>
                )}
              </div>
            </div>

            {certificateEnabled && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '18px', paddingTop: '16px', borderTop: '1px solid var(--border-subtle)' }}>
                {/* Basic Certificate Attributes */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '16px' }}>
                  <div className="form-group" style={{ margin: 0 }}>
                    <label className="form-label" style={{ fontWeight: 600 }}>
                      {_ts('certificate_title_5a0d4c')}
                    </label>
                    <input
                      type="text"
                      className="form-input"
                      value={certTitle}
                      onChange={(e) => setCertTitle(e.target.value)}
                      placeholder={_ts('certificate_of_course_completion_58db7c')}
                    />
                  </div>

                  <div className="form-group" style={{ margin: 0 }}>
                    <label className="form-label" style={{ fontWeight: 600 }}>
                      {_ts('issuing_organization_39078c')}
                    </label>
                    <input
                      type="text"
                      className="form-input"
                      value={certIssuingOrg}
                      onChange={(e) => setCertIssuingOrg(e.target.value)}
                      placeholder={(user as any)?.organizationName || 'VeniLearn Academic Institution'}
                    />
                  </div>

                  <div className="form-group" style={{ margin: 0 }}>
                    <label className="form-label" style={{ fontWeight: 600 }}>
                      {_ts('certificate_template_c92797')}
                    </label>
                    <select
                      className="form-select"
                      value={certTemplateId}
                      onChange={(e) => setCertTemplateId(e.target.value as any)}
                    >
                      <option value="standard">{_ts('standard_executive_gold_official_b7cf52')}</option>
                      <option value="distinction">{_ts('academic_distinction_crimson_rib_28a5ce')}</option>
                      <option value="technical">{_ts('technical_mastery_cyber_navy_cya_30fa20')}</option>
                      <option value="executive">{_ts('corporate_executive_silver_navy_0bca78')}</option>
                    </select>
                  </div>

                  <div className="form-group" style={{ margin: 0 }}>
                    <label className="form-label" style={{ fontWeight: 600 }}>
                      {_ts('validity_period_1a674f')}
                    </label>
                    <select
                      className="form-select"
                      value={certValidityMonths}
                      onChange={(e) => setCertValidityMonths(parseInt(e.target.value) || 0)}
                    >
                      <option value={0}>{_ts('lifetime_credential_no_expiry_9927af')}</option>
                      <option value={12}>1 Year (12 Months)</option>
                      <option value={24}>2 Years (24 Months)</option>
                      <option value={36}>3 Years (36 Months)</option>
                    </select>
                  </div>
                </div>

                {/* Completion Percentage & Reward Points Panel */}
                <div style={{
                  background: 'var(--bg-input)',
                  padding: '16px 20px',
                  borderRadius: 'var(--radius-md)',
                  border: '1px solid var(--border-subtle)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '14px'
                }}>
                  <div style={{ fontSize: '0.9rem', fontWeight: 700, color: 'var(--text-main)' }}>
                    {_ts('completion_percentage_reward_poi_3bbbe5')}
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '16px' }}>
                    {/* Completion Percentage */}
                    <div className="form-group" style={{ margin: 0 }}>
                      <label className="form-label" style={{ fontWeight: 600, fontSize: '0.85rem' }}>
                        {_ts('required_course_completion_762a96')}
                      </label>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <input
                          type="number"
                          min="1"
                          max="100"
                          value={certMinPercentage}
                          onChange={(e) => setCertMinPercentage(Math.max(1, Math.min(100, parseInt(e.target.value) || 100)))}
                          style={{
                            width: '100px',
                            padding: '6px 12px',
                            borderRadius: 'var(--radius-sm)',
                            border: '1px solid var(--border-subtle)',
                            background: 'var(--bg-card)',
                            color: 'var(--text-main)',
                            fontSize: '0.9rem',
                            fontWeight: 700
                          }}
                        />
                        <span style={{ fontWeight: 700, fontSize: '0.9rem' }}>%</span>
                        <span className="badge badge-secondary" style={{ fontSize: '0.75rem' }}>{_ts('default_100_3c86e8')}</span>
                      </div>
                      <p className="text-muted text-xs" style={{ margin: '4px 0 0', lineHeight: 1.35 }}>
                        {_ts('learner_must_achieve_this_percen_3972fc')}
                      </p>
                    </div>

                    {/* Reward Points */}
                    <div className="form-group" style={{ margin: 0 }}>
                      <label className="form-label" style={{ fontWeight: 600, fontSize: '0.85rem' }}>
                        {_ts('points_on_successful_completion_b9a49c')}
                      </label>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <input
                          type="number"
                          min="0"
                          step="10"
                          value={certPoints}
                          onChange={(e) => setCertPoints(Math.max(0, parseInt(e.target.value) || 0))}
                          style={{
                            width: '120px',
                            padding: '6px 12px',
                            borderRadius: 'var(--radius-sm)',
                            border: '1px solid var(--border-subtle)',
                            background: 'var(--bg-card)',
                            color: 'var(--primary)',
                            fontSize: '0.9rem',
                            fontWeight: 700
                          }}
                        />
                        <span style={{ fontWeight: 700, fontSize: '0.85rem' }}>{_ts('points_75dd5f')}</span>
                        <span className="badge badge-primary" style={{ fontSize: '0.75rem' }}>{_ts('gamification_36673f')}</span>
                      </div>
                      <p className="text-muted text-xs" style={{ margin: '4px 0 0', lineHeight: 1.35 }}>
                        {_ts('these_points_are_awarded_once_wh_3d5ce7')}
                      </p>
                    </div>
                  </div>

                  {/* Assessment Pass Requirement Toggle */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', paddingTop: '10px', borderTop: '1px dashed var(--border-subtle)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
                      <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.85rem', cursor: 'pointer', fontWeight: 600 }}>
                        <input
                          type="checkbox"
                          checked={certRequireAssessment}
                          onChange={(e) => setCertRequireAssessment(e.target.checked)}
                          style={{ accentColor: 'var(--primary)', width: '16px', height: '16px' }}
                        />
                        <span>{_ts('require_passing_course_assessmen_bb839c')}</span>
                      </label>

                      {certRequireAssessment && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>{_ts('minimum_assessment_pass_mark_e9357f')}</span>
                          <input
                            type="number"
                            min="50"
                            max="100"
                            value={certMinScore}
                            onChange={(e) => setCertMinScore(parseInt(e.target.value) || 70)}
                            style={{
                              width: '70px',
                              padding: '4px 8px',
                              borderRadius: '4px',
                              border: '1px solid var(--border-subtle)',
                              background: 'var(--bg-card)',
                              color: 'var(--text-main)',
                              fontSize: '0.85rem',
                              fontWeight: 700
                            }}
                          />
                          <span style={{ fontSize: '0.8rem' }}>%</span>
                        </div>
                      )}
                    </div>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.825rem', cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={certRequireAllLessons}
                        onChange={(e) => setCertRequireAllLessons(e.target.checked)}
                        style={{ accentColor: 'var(--primary)' }}
                      />
                      <span>{_ts('enforce_completion_of_all_mandat_eaeb51')}</span>
                    </label>
                  </div>
                </div>

                {/* Authorized Signatory Section */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <label className="form-label" style={{ fontWeight: 700, fontSize: '0.9rem', margin: 0 }}>
                      {_ts('certificate_signatory_digital_si_50f9d2')}
                    </label>
                    <Link to="/profile" style={{ fontSize: '0.75rem', color: 'var(--primary)', textDecoration: 'none', fontWeight: 600 }}>
                      {_ts('manage_profile_signature_rarr_698e5b').replace('&rarr;', '→')}
                    </Link>
                  </div>

                  {!isCreatorSigConfigured && selectedSignatoryOption === 'creator_default' && (
                    <div style={{
                      background: '#fffbeb',
                      border: '1px solid #fde68a',
                      borderRadius: 'var(--radius-md)',
                      padding: '12px 16px',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '10px',
                      color: '#92400e',
                      fontSize: '0.825rem'
                    }}>
                      <AlertTriangle size={18} style={{ flexShrink: 0 }} />
                      <div>
                        <strong>{_ts('signature_notice_6326b1')}</strong> {_ts('you_have_not_configured_an_autho_6b549e')}
                        {' '}<Link to="/profile" style={{ color: 'var(--primary)', fontWeight: 700 }}>{_ts('click_here_to_configure_your_dig_67281c')}</Link>.
                      </div>
                    </div>
                  )}

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '16px' }}>
                    <div className="form-group" style={{ margin: 0 }}>
                      <label className="form-label" style={{ fontWeight: 600, fontSize: '0.85rem' }}>
                        {_ts('select_signatory_authority_659096')}
                      </label>
                      <select
                        className="form-select"
                        value={selectedSignatoryOption}
                        onChange={(e) => {
                          const val = e.target.value;
                          setSelectedSignatoryOption(val);
                          if (val === 'creator_default') {
                            setCertSignerName(creatorDefaultSig.name);
                            setCertSignerTitle(creatorDefaultSig.designation);
                            setCertSignerSignatureImage(creatorDefaultSig.signatureImage);
                          } else if (val === 'custom') {
                            // keep custom
                          } else {
                            const found = approvedSignatories.find((s) => s.id === val);
                            if (found) {
                              setCertSignerName(found.name);
                              setCertSignerTitle(found.designation);
                              setCertSignerSignatureImage(found.signatureImage);
                            }
                          }
                        }}
                      >
                        <option value="creator_default">
                          {_ts('my_profile_signature_8ff764')}{creatorDefaultSig.name || 'Current Creator'}{_ts('default_915f7b')}
                        </option>
                        {approvedSignatories.map((sig) => (
                          <option key={sig.id} value={sig.id}>
                            {sig.name} • {sig.designation}{sig.department ? ` (${sig.department})` : ''}
                          </option>
                        ))}
                        <option value="custom">{_ts('custom_signatory_manual_entry_4faffb')}</option>
                      </select>
                    </div>

                    <div className="form-group" style={{ margin: 0 }}>
                      <label className="form-label" style={{ fontWeight: 600, fontSize: '0.85rem' }}>
                        {_ts('authorized_signer_name_1536a5')}
                      </label>
                      <input
                        type="text"
                        className="form-input"
                        value={certSignerName}
                        onChange={(e) => {
                          setCertSignerName(e.target.value);
                          if (selectedSignatoryOption !== 'custom') setSelectedSignatoryOption('custom');
                        }}
                        placeholder={_ts('e_g_lead_instructor_name_9c174c')}
                      />
                    </div>

                    <div className="form-group" style={{ margin: 0 }}>
                      <label className="form-label" style={{ fontWeight: 600, fontSize: '0.85rem' }}>
                        {_ts('signer_designation_title_ae3043')}
                      </label>
                      <input
                        type="text"
                        className="form-input"
                        value={certSignerTitle}
                        onChange={(e) => {
                          setCertSignerTitle(e.target.value);
                          if (selectedSignatoryOption !== 'custom') setSelectedSignatoryOption('custom');
                        }}
                        placeholder={_ts('e_g_principal_faculty_curriculum_f68c24')}
                      />
                    </div>
                  </div>

                  {/* Signatory Snapshot Preview Box */}
                  <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '14px 18px',
                    borderRadius: 'var(--radius-md)',
                    background: 'var(--bg-card)',
                    border: '1px solid var(--border-subtle)',
                    flexWrap: 'wrap',
                    gap: '12px'
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                      <div style={{
                        width: '120px',
                        height: '48px',
                        background: '#ffffff',
                        border: '1px dashed var(--border-subtle)',
                        borderRadius: '4px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        overflow: 'hidden',
                        padding: '2px 6px'
                      }}>
                        {certSignerSignatureImage ? (
                          <img
                            src={certSignerSignatureImage}
                            alt="Signature Preview"
                            style={{ maxHeight: '42px', maxWidth: '110px', objectFit: 'contain' }}
                          />
                        ) : (
                          <span style={{ fontFamily: 'Georgia, cursive', fontStyle: 'italic', fontSize: '0.9rem', color: '#1e293b' }}>
                            {certSignerName || 'Signatory'}
                          </span>
                        )}
                      </div>
                      <div>
                        <div style={{ fontWeight: 700, fontSize: '0.875rem' }}>{certSignerName || 'Unassigned Signatory'}</div>
                        <div className="text-muted text-xs">{certSignerTitle || 'Official Title'}</div>
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span className={`badge ${certSignerSignatureImage ? 'badge-success' : 'badge-warning'}`} style={{ fontSize: '0.72rem' }}>
                        {certSignerSignatureImage ? _ts('digital_signature_affixed_7e6062') : _ts('signature_image_pending_216d21')}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Step 1 Actions */}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px', borderTop: '1px solid var(--border-subtle)', paddingTop: '16px' }}>
            <button
              type="button"
              className="btn btn-primary"
              onClick={handleNextFromStep1}
              style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 22px' }}
            >
              {_ts('continue_to_curriculum_builder_5bf09f')} <ArrowRight size={16} />
            </button>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* STEP 2: CURRICULUM & LESSONS                              */}
      {/* ========================================================= */}
      {step === 2 && (
        <div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px', flexWrap: 'wrap', gap: '12px' }}>
            <div>
              <h2 style={{ fontSize: '1.25rem', margin: 0, fontWeight: 700 }}>{_ts('step_2_curriculum_lessons_builde_dc9e4d')}</h2>
              <p className="text-secondary text-sm" style={{ margin: 0 }}>
                {_ts('build_structured_modules_lessons_aecdfc')}
              </p>
            </div>

            <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
              <span className="badge badge-secondary">
                {(modules || []).length} {_ts('modules_bull_14ca4b')} {totalLessonsCount} {_ts('lessons_a24cf1')}{totalCurriculumMinutes} {_ts('mins_e659d9')}
              </span>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={handleAddModule}
                style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
              >
                <Plus size={14} /> {_ts('add_new_module_73eecf')}
              </button>
            </div>
          </div>

          {step2Error && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '12px 16px',
                borderRadius: 'var(--radius-md)',
                background: 'var(--danger-bg, rgba(239, 68, 68, 0.1))',
                border: '1px solid var(--danger, #ef4444)',
                color: 'var(--danger, #ef4444)',
                fontSize: '0.85rem',
                marginBottom: '16px'
              }}
            >
              <AlertCircle size={16} />
              <span>{step2Error}</span>
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(280px, 320px) 1fr', gap: '20px', marginBottom: '24px' }}>
            {/* Left Column: Modules Navigation */}
            <div className="card" style={{ padding: '16px', height: 'fit-content', position: 'sticky', top: '24px' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px' }}>
                <h3 style={{ fontSize: '0.95rem', fontWeight: 700, margin: 0 }}>{_ts('syllabus_modules_206059')}</h3>
                <span className="text-muted text-xs">{(modules || []).length} {_ts('total_fbb44b')}</span>
              </div>

              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '8px',
                  maxHeight: '440px',
                  overflowY: 'auto',
                  paddingRight: '6px',
                  scrollbarWidth: 'thin',
                  scrollbarColor: 'var(--border-subtle) transparent'
                }}
              >
                {(modules || []).map((m, idx) => (
                  <div
                    key={m.id}
                    onClick={() => setActiveModuleIndex(idx)}
                    style={{
                      padding: '12px 14px',
                      borderRadius: 'var(--radius-md)',
                      background: activeModuleIndex === idx ? 'var(--primary-light, rgba(99, 102, 241, 0.12))' : 'var(--bg-input)',
                      border: activeModuleIndex === idx ? '1px solid var(--primary)' : '1px solid var(--border-subtle)',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      transition: 'all 0.15s ease'
                    }}
                  >
                    <div style={{ overflow: 'hidden', flex: 1, marginRight: '8px' }}>
                      <div
                        style={{
                          fontWeight: 600,
                          fontSize: '0.85rem',
                          color: activeModuleIndex === idx ? 'var(--primary)' : 'inherit',
                          whiteSpace: 'nowrap',
                          textOverflow: 'ellipsis',
                          overflow: 'hidden'
                        }}
                      >
                        {m.title}
                      </div>
                      <div className="text-muted text-xs" style={{ display: 'flex', gap: '6px', alignItems: 'center', marginTop: '2px', flexWrap: 'wrap' }}>
                        <span>
                          {m.lessons?.length || 0} {(m.lessons?.length || 0) === 1 ? 'lesson' : 'lessons'} {_ts('bull_8d0ebc')}{' '}
                          {(m.lessons || []).reduce((a, l) => a + (l.durationMinutes || 0), 0)}m
                        </span>
                        {m.assessment && (
                          <span
                            className="badge badge-warning"
                            style={{ fontSize: '0.65rem', padding: '1px 5px' }}
                            title={_ts('module_assessment_attached_e6cbd0')}
                          >
                            {_ts('assessment_83f04b')}{m.assessment.questions?.length || 0} {_ts('qs_20ec41')}
                          </span>
                        )}
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '2px' }} onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() => handleMoveModule(idx, 'up')}
                        disabled={idx === 0}
                        className="btn-icon"
                        title={_ts('move_module_up_50ad48')}
                        style={{ padding: '3px', opacity: idx === 0 ? 0.3 : 1 }}
                      >
                        <MoveUp size={13} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMoveModule(idx, 'down')}
                        disabled={idx === (modules || []).length - 1}
                        className="btn-icon"
                        title={_ts('move_module_down_a1a13a')}
                        style={{ padding: '3px', opacity: idx === (modules || []).length - 1 ? 0.3 : 1 }}
                      >
                        <MoveDown size={13} />
                      </button>
                      <button
                        type="button"
                        onClick={() => requestDeleteModule(idx)}
                        className="btn-icon"
                        title={_ts('delete_module_c84b32')}
                        style={{ color: 'var(--danger, #ef4444)', padding: '3px' }}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={handleAddModule}
                style={{ width: '100%', marginTop: '14px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
              >
                <Plus size={14} /> {_ts('add_another_module_663c61')}
              </button>
            </div>

            {/* Right Column: Active Module Lessons Editor */}
            <div className="card">
              {(modules || []).length === 0 ? (
                <div style={{ textAlign: 'center', padding: '60px 20px' }}>
                  <Layers size={44} style={{ color: 'var(--text-muted)', margin: '0 auto 12px', opacity: 0.6 }} />
                  <h3 style={{ fontSize: '1.1rem', margin: '0 0 8px' }}>{_ts('your_curriculum_is_empty_b2a27a')}</h3>
                  <p className="text-secondary text-sm" style={{ maxWidth: '420px', margin: '0 auto 20px', lineHeight: 1.5 }}>
                    {_ts('start_structuring_your_course_sy_47b89f')}
                  </p>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={handleAddModule}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}
                  >
                    <Plus size={16} /> {_ts('add_first_module_9ee3a9')}
                  </button>
                </div>
              ) : modules[activeModuleIndex] ? (
                <div>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      marginBottom: '16px',
                      flexWrap: 'wrap',
                      gap: '12px'
                    }}
                  >
                    <div style={{ flex: 1, minWidth: '240px' }}>
                      <input
                        type="text"
                        className="form-input"
                        value={modules[activeModuleIndex].title}
                        onChange={(e) => {
                          const updated = [...modules];
                          updated[activeModuleIndex].title = e.target.value;
                          setModules(updated);
                        }}
                        style={{ fontWeight: 700, fontSize: '1.1rem', padding: '6px 10px' }}
                      />
                      <p className="text-muted text-xs" style={{ margin: '4px 0 0 2px' }}>
                        {_ts('manage_lessons_attach_learning_m_c64839')}
                      </p>
                    </div>

                    <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => handleAddLesson(activeModuleIndex, 'video')}
                        style={{ display: 'flex', alignItems: 'center', gap: '4px' }}
                      >
                        <Video size={13} color="var(--primary)" /> {_ts('video_fd8725')}
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => handleAddLesson(activeModuleIndex, 'document')}
                        style={{ display: 'flex', alignItems: 'center', gap: '4px' }}
                      >
                        <FileText size={13} color="var(--accent-cyan, #06b6d4)" /> {_ts('document_950bf1')}
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => handleAddLesson(activeModuleIndex, 'quiz')}
                        style={{ display: 'flex', alignItems: 'center', gap: '4px' }}
                      >
                        <HelpCircle size={13} color="var(--warning, #f59e0b)" /> {_ts('quiz_ba03bf')}
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => handleOpenModuleAssessmentModal(activeModuleIndex)}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '4px',
                          borderColor: 'var(--accent-purple, #a855f7)',
                          color: 'var(--accent-purple, #a855f7)'
                        }}
                      >
                        <Award size={13} /> {modules[activeModuleIndex]?.assessment ? _ts('edit_assessment_35205a') : _ts('module_assessment_66a61d')}
                      </button>
                    </div>
                  </div>

                  {/* Lessons List */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    {(modules[activeModuleIndex]?.lessons || []).map((lesson, lIdx) => (
                      <div
                        key={lesson.id}
                        style={{
                          padding: '14px 16px',
                          borderRadius: 'var(--radius-md)',
                          background: 'var(--bg-input)',
                          border: '1px solid var(--border-subtle)',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '12px'
                        }}
                      >
                        {/* Top row: Lesson info, reordering, delete */}
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flex: 1 }}>
                            {/* Reordering Controls */}
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                              <button
                                type="button"
                                onClick={() => handleMoveLesson(activeModuleIndex, lIdx, 'up')}
                                disabled={lIdx === 0}
                                className="btn-icon"
                                title={_ts('move_lesson_up_e17c6d')}
                                style={{ padding: '2px', opacity: lIdx === 0 ? 0.3 : 1 }}
                              >
                                <MoveUp size={12} />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleMoveLesson(activeModuleIndex, lIdx, 'down')}
                                disabled={lIdx === (modules[activeModuleIndex]?.lessons?.length || 0) - 1}
                                className="btn-icon"
                                title={_ts('move_lesson_down_a4a1f6')}
                                style={{ padding: '2px', opacity: lIdx === (modules[activeModuleIndex]?.lessons?.length || 0) - 1 ? 0.3 : 1 }}
                              >
                                <MoveDown size={12} />
                              </button>
                            </div>

                            <span
                              style={{
                                width: '32px',
                                height: '32px',
                                borderRadius: '6px',
                                background:
                                  lesson.type === 'video'
                                    ? 'rgba(99, 102, 241, 0.12)'
                                    : lesson.type === 'document'
                                      ? 'rgba(6, 182, 212, 0.12)'
                                      : 'rgba(245, 158, 11, 0.12)',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                flexShrink: 0
                              }}
                            >
                              {lesson.type === 'video' && <Video size={16} color="var(--primary)" />}
                              {lesson.type === 'document' && <FileText size={16} color="var(--accent-cyan, #06b6d4)" />}
                              {lesson.type === 'quiz' && <HelpCircle size={16} color="var(--warning, #f59e0b)" />}
                            </span>

                            <div style={{ flex: 1 }}>
                              <input
                                type="text"
                                className="form-input"
                                value={lesson.title}
                                onChange={(e) => {
                                  const updated = [...modules];
                                  updated[activeModuleIndex].lessons[lIdx].title = e.target.value;
                                  setModules(updated);
                                }}
                                style={{ fontWeight: 600, fontSize: '0.88rem', padding: '4px 8px' }}
                              />
                              <div className="text-muted text-xs" style={{ marginTop: '4px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <span>
                                  {_ts('type_e659b5')} <strong style={{ textTransform: 'capitalize' }}>{lesson.type}</strong>
                                </span>
                                {_ts('bull_8d0ebc')}
                                <span>
                                  {_ts('duration_683115')}{' '}
                                  <input
                                    type="number"
                                    min="1"
                                    max="180"
                                    value={lesson.durationMinutes}
                                    onChange={(e) => {
                                      const updated = [...modules];
                                      updated[activeModuleIndex].lessons[lIdx].durationMinutes =
                                        parseInt(e.target.value) || 5;
                                      setModules(updated);
                                    }}
                                    style={{
                                      width: '45px',
                                      padding: '1px 4px',
                                      fontSize: '0.75rem',
                                      borderRadius: '4px',
                                      border: '1px solid var(--border-subtle)',
                                      background: 'var(--bg-surface)'
                                    }}
                                  />{' '}
                                  {_ts('mins_1442a7')}
                                </span>
                              </div>
                            </div>
                          </div>

                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <button
                              type="button"
                              onClick={() => requestDeleteLesson(activeModuleIndex, lIdx)}
                              className="btn-icon"
                              title={_ts('delete_lesson_21828a')}
                              style={{ color: 'var(--danger, #ef4444)' }}
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </div>

                        {/* Video Configuration Area when type === 'video' */}
                        {lesson.type === 'video' && (
                          <div style={{ paddingLeft: '44px' }}>
                            <VideoLessonCard
                              videoInfo={lesson.videoInfo}
                              durationMinutes={lesson.durationMinutes}
                              onEdit={() => handleOpenVideoModal(activeModuleIndex, lIdx)}
                              onRemove={() => handleRemoveLessonVideo(activeModuleIndex, lIdx)}
                            />
                          </div>
                        )}

                        {/* Document Upload Area when type === 'document' */}
                        {lesson.type === 'document' && (
                          <div style={{ paddingLeft: '44px' }}>
                            <DocumentUploadCard
                              document={lesson.uploadedDocument}
                              onUpload={(doc) => handleLessonDocumentUpload(activeModuleIndex, lIdx, doc)}
                              onRemove={() => handleLessonDocumentRemove(activeModuleIndex, lIdx)}
                            />
                          </div>
                        )}

                        {/* Quiz Configuration Panel when type === 'quiz' */}
                        {lesson.type === 'quiz' && (
                          <div style={{ paddingLeft: '44px' }}>
                            {lesson.quizConfig && Array.isArray(lesson.quizConfig.questions) && lesson.quizConfig.questions.length > 0 ? (
                              <div
                                style={{
                                  padding: '12px 14px',
                                  background: 'var(--bg-surface)',
                                  borderRadius: 'var(--radius-md)',
                                  border: '1px solid var(--border-subtle)',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'space-between',
                                  flexWrap: 'wrap',
                                  gap: '10px'
                                }}
                              >
                                <div>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '4px' }}>
                                    <span className="badge badge-success" style={{ fontSize: '0.72rem' }}>
                                      <CheckCircle2 size={11} style={{ marginRight: '3px' }} /> {_ts('quiz_configured_24af63')}
                                    </span>
                                    <span className="badge badge-secondary" style={{ fontSize: '0.7rem', textTransform: 'capitalize' }}>
                                      {lesson.quizConfig.difficulty}
                                    </span>
                                  </div>
                                  <div style={{ fontWeight: 600, fontSize: '0.84rem' }}>{lesson.quizConfig.title}</div>
                                  <div className="text-muted text-xs" style={{ marginTop: '2px' }}>
                                    <strong>{(lesson.quizConfig.questions || []).length} {_ts('questions_6ce3bd')}</strong> {_ts('bull_total_marks_a2de31')} {lesson.quizConfig.totalMarks} {_ts('bull_pass_6a14e5')} {lesson.quizConfig.passingPercentage}{_ts('bull_time_7444bf')} {lesson.quizConfig.timeLimitMinutes}{_ts('m_bull_attempts_3c6ae2')} {lesson.quizConfig.allowedAttempts}
                                  </div>
                                </div>

                                <div style={{ display: 'flex', gap: '6px' }}>
                                  <button
                                    type="button"
                                    className="btn btn-secondary btn-sm"
                                    onClick={() => handleOpenLessonQuizModal(activeModuleIndex, lIdx)}
                                    style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '0.78rem' }}
                                  >
                                    <Edit2 size={13} /> {_ts('edit_quiz_1851fe')}
                                  </button>
                                  <button
                                    type="button"
                                    className="btn btn-secondary btn-sm"
                                    onClick={() => requestRemoveLessonQuiz(activeModuleIndex, lIdx)}
                                    style={{ color: 'var(--danger, #ef4444)', fontSize: '0.78rem' }}
                                    title={_ts('reset_quiz_312c92')}
                                  >
                                    {_ts('reset_526d68')}
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <div
                                style={{
                                  padding: '12px 14px',
                                  background: 'rgba(245, 158, 11, 0.08)',
                                  borderRadius: 'var(--radius-md)',
                                  border: '1px dashed var(--warning, #f59e0b)',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'space-between',
                                  flexWrap: 'wrap',
                                  gap: '10px'
                                }}
                              >
                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                  <AlertCircle size={16} color="var(--warning, #f59e0b)" />
                                  <div>
                                    <div style={{ fontSize: '0.84rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                                      {_ts('quiz_not_yet_configured_50dabb')}
                                    </div>
                                    <div className="text-muted text-xs">
                                      {_ts('generate_questions_with_ai_assis_11c50c')}
                                    </div>
                                  </div>
                                </div>

                                <button
                                  type="button"
                                  className="btn btn-primary btn-sm"
                                  onClick={() => handleOpenLessonQuizModal(activeModuleIndex, lIdx)}
                                  style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.78rem' }}
                                >
                                  <Sparkles size={13} /> {_ts('configure_quiz_ai_manual_043a7d')}
                                </button>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    ))}

                    {(modules[activeModuleIndex]?.lessons?.length || 0) === 0 && (
                      <div
                        style={{
                          textAlign: 'center',
                          padding: '32px 16px',
                          border: '2px dashed var(--border-subtle)',
                          borderRadius: 'var(--radius-md)',
                          color: 'var(--text-muted)'
                        }}
                      >
                        <Layers size={24} style={{ margin: '0 auto 8px', opacity: 0.5 }} />
                        <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>{_ts('no_lessons_in_this_module_yet_9ee188')}</div>
                        <p className="text-xs" style={{ marginTop: '4px' }}>
                          {_ts('click_the_video_document_or_quiz_8959cc')}
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Section B: Module Assessment Card within Active Module */}
                  <div style={{ marginTop: '20px', borderTop: '1px solid var(--border-subtle)', paddingTop: '16px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <Award size={16} color="var(--accent-purple, #a855f7)" />
                        <span style={{ fontWeight: 700, fontSize: '0.92rem' }}>
                          {_ts('module_assessment_checkpoint_810828')}
                        </span>
                      </div>
                      <span className="text-muted text-xs">{_ts('evaluates_all_lessons_in_a62672')} {modules[activeModuleIndex]?.title || 'Active Module'}</span>
                    </div>

                    {modules[activeModuleIndex]?.assessment ? (
                      <div
                        style={{
                          padding: '14px 18px',
                          background: 'linear-gradient(135deg, rgba(168, 85, 247, 0.08), rgba(99, 102, 241, 0.05))',
                          borderRadius: 'var(--radius-md)',
                          border: '1px solid rgba(168, 85, 247, 0.3)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          flexWrap: 'wrap',
                          gap: '12px'
                        }}
                      >
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '4px' }}>
                            <span className="badge badge-primary" style={{ fontSize: '0.72rem', background: 'var(--accent-purple, #a855f7)' }}>
                              {_ts('module_assessment_active_456ef2')}
                            </span>
                            <span className="badge badge-secondary" style={{ fontSize: '0.7rem', textTransform: 'capitalize' }}>
                              {_ts('difficulty_3abaf5')} {modules[activeModuleIndex]?.assessment?.difficulty}
                            </span>
                          </div>
                          <div style={{ fontWeight: 700, fontSize: '0.92rem' }}>
                            {modules[activeModuleIndex]?.assessment?.title}
                          </div>
                          <p className="text-secondary text-xs" style={{ margin: '3px 0 6px', maxWidth: '520px' }}>
                            {modules[activeModuleIndex]?.assessment?.description}
                          </p>
                          <div className="text-muted text-xs">
                            <strong>{modules[activeModuleIndex]?.assessment?.questions?.length || 0} {_ts('questions_6ce3bd')}</strong> {_ts('bull_total_marks_a2de31')} {modules[activeModuleIndex]?.assessment?.totalMarks} {_ts('bull_pass_6a14e5')} {modules[activeModuleIndex]?.assessment?.passingPercentage}{_ts('bull_time_7444bf')} {modules[activeModuleIndex]?.assessment?.timeLimitMinutes}{_ts('m_bull_max_attempts_62fc77')} {modules[activeModuleIndex]?.assessment?.allowedAttempts}
                          </div>
                        </div>

                        <div style={{ display: 'flex', gap: '8px' }}>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => handleOpenModuleAssessmentModal(activeModuleIndex)}
                            style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '0.8rem' }}
                          >
                            <Edit2 size={13} /> {_ts('edit_assessment_35205a')}
                          </button>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => requestRemoveModuleAssessment(activeModuleIndex)}
                            style={{ color: 'var(--danger, #ef4444)', fontSize: '0.8rem' }}
                          >
                            {_ts('remove_1063e3')}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div
                        style={{
                          padding: '14px 16px',
                          borderRadius: 'var(--radius-md)',
                          border: '1px dashed var(--border-subtle)',
                          background: 'var(--bg-input)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          flexWrap: 'wrap',
                          gap: '12px'
                        }}
                      >
                        <div>
                          <div style={{ fontWeight: 600, fontSize: '0.85rem' }}>{_ts('no_module_assessment_configured_2b923e')}</div>
                          <div className="text-muted text-xs">
                            {_ts('attach_a_comprehensive_test_eval_672991')}
                          </div>
                        </div>

                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => handleOpenModuleAssessmentModal(activeModuleIndex)}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '6px',
                            borderColor: 'var(--accent-purple, #a855f7)',
                            color: 'var(--accent-purple, #a855f7)',
                            fontSize: '0.8rem'
                          }}
                        >
                          <Plus size={13} /> {_ts('add_module_assessment_ai_manual_f5b0d8')}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ) : null}

              {/* Navigation buttons */}
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  marginTop: '24px',
                  borderTop: '1px solid var(--border-subtle)',
                  paddingTop: '16px'
                }}
              >
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setStep(1)}
                  style={{ display: 'flex', alignItems: 'center', gap: '8px' }}
                >
                  <ArrowLeft size={16} /> {_ts('back_to_basic_information_5f16b0')}
                </button>

                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={handleNextFromStep2}
                  style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 22px' }}
                >
                  {_ts('continue_to_assign_faculty_stude_5c156c')} <ArrowRight size={16} />
                </button>
              </div>
            </div>
          </div>

          {/* SECTION C: DEDICATED FINAL COURSE ASSESSMENT SECTION */}
          <FinalAssessmentCard
            assessment={finalAssessment}
            courseTitle={title}
            onConfigure={handleOpenFinalAssessmentModal}
            onRemove={requestRemoveFinalAssessment}
          />
        </div>
      )}

      {/* ========================================================= */}
      {/* STEP 3: ASSIGN FACULTY & STUDENTS                         */}
      {/* ========================================================= */}
      {step === 3 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
          {/* Header Banner */}
          <div
            className="card"
            style={{
              padding: '18px 24px',
              background: 'linear-gradient(135deg, rgba(99, 102, 241, 0.08), rgba(59, 130, 246, 0.04))',
              border: '1px solid var(--border-subtle)'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
              <div>
                <span className="badge badge-primary" style={{ marginBottom: '6px' }}>
                  {_ts('target_department_559d8c')} {getDepartmentName(departmentId)}
                </span>
                <h2 style={{ fontSize: '1.3rem', margin: '4px 0', fontWeight: 800 }}>
                  {_ts('step_3_assign_faculty_students_d19ca6')}
                </h2>
                <p className="text-secondary text-sm" style={{ margin: 0 }}>
                  {_ts('assign_the_lead_faculty_member_a_6ae285')}
                </p>
              </div>

              <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
                <div style={{ textAlign: 'right' }}>
                  <div className="text-muted text-xs">{_ts('course_reference_66602a')}</div>
                  <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>{courseCode}</div>
                </div>
              </div>
            </div>
          </div>

          {/* SECTION A: LEAD FACULTY */}
          {!isFaculty ? (
            /* Admin Lead Faculty Selector */
            <div className="card">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px', flexWrap: 'wrap', gap: '12px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <span
                    style={{
                      width: '32px',
                      height: '32px',
                      borderRadius: '8px',
                      background: 'var(--primary-light, rgba(99, 102, 241, 0.15))',
                      color: 'var(--primary)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center'
                    }}
                  >
                    <Award size={18} />
                  </span>
                  <div>
                    <h3 style={{ fontSize: '1.05rem', margin: 0, fontWeight: 700 }}>{_ts('a_select_lead_faculty_5c95ff')}</h3>
                    <p className="text-secondary text-xs" style={{ margin: 0 }}>
                      {_ts('select_one_certified_lead_facult_e17eec')}
                    </p>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <label className="text-xs text-muted" style={{ fontWeight: 600 }}>
                    {_ts('faculty_department_d07cfd')}
                  </label>
                  <select
                    className="form-select"
                    value={facultyDeptFilter}
                    onChange={(e) => setFacultyDeptFilter(e.target.value)}
                    style={{ fontSize: '0.82rem', padding: '5px 10px', minWidth: '180px' }}
                  >
                    {!isFaculty && <option value="all">{_ts('all_departments_5d1f7c')}{(trainerAuthorizedDepartments || []).length})</option>}
                    {(trainerAuthorizedDepartments || []).map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name} {d.id === departmentId ? _ts('course_dept_f43c52') : ''}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div style={{ position: 'relative', marginBottom: '16px' }}>
                <Search
                  size={16}
                  style={{
                    position: 'absolute',
                    left: '12px',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    color: 'var(--text-muted)'
                  }}
                />
                <input
                  type="text"
                  className="form-input"
                  placeholder={_ts('search_faculty_by_name_employee__9cdd83')}
                  value={facultySearchQuery}
                  onChange={(e) => setFacultySearchQuery(e.target.value)}
                  style={{ paddingLeft: '36px' }}
                />
                {facultySearchQuery && (
                  <button
                    type="button"
                    onClick={() => setFacultySearchQuery('')}
                    style={{
                      position: 'absolute',
                      right: '12px',
                      top: '50%',
                      transform: 'translateY(-50%)',
                      background: 'none',
                      border: 'none',
                      cursor: 'pointer',
                      color: 'var(--text-muted)'
                    }}
                  >
                    <X size={14} />
                  </button>
                )}
              </div>

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
                  gap: '12px',
                  maxHeight: '280px',
                  overflowY: 'auto',
                  padding: '4px'
                }}
              >
                {isPeopleLoading ? (
                  <div style={{ textAlign: 'center', padding: '32px', color: 'var(--text-muted)', gridColumn: '1 / -1' }}>
                    <RefreshCw size={22} className="animate-spin" style={{ margin: '0 auto 8px', display: 'block' }} />
                    {_ts('loading_faculty_members_from_dat_27bc4c')}
                  </div>
                ) : (filteredFaculty || []).length === 0 ? (
                  <div style={{ textAlign: 'center', padding: '28px', color: 'var(--text-muted)', gridColumn: '1 / -1' }}>
                    {_ts('no_faculty_members_found_for_the_7202b0')}
                  </div>
                ) : (
                  (filteredFaculty || []).map((fac) => {
                    const isSelected = selectedLeadFacultyId === fac.id;
                    const isInactive = fac.status === 'suspended' || fac.status === 'deactivated';

                    return (
                      <div
                        key={fac.id}
                        onClick={() => {
                          if (!isInactive) {
                            setSelectedLeadFacultyId(fac.id);
                          }
                        }}
                        style={{
                          padding: '12px 14px',
                          borderRadius: 'var(--radius-md)',
                          background: isSelected
                            ? 'var(--primary-light, rgba(99, 102, 241, 0.12))'
                            : isInactive
                              ? 'var(--bg-input)'
                              : 'var(--bg-card)',
                          border: isSelected
                            ? '2px solid var(--primary)'
                            : isInactive
                              ? '1px dashed var(--border-subtle)'
                              : '1px solid var(--border-subtle)',
                          cursor: isInactive ? 'not-allowed' : 'pointer',
                          opacity: isInactive ? 0.6 : 1,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          transition: 'all 0.15s ease'
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                          <div
                            style={{
                              width: '36px',
                              height: '36px',
                              borderRadius: '50%',
                              background: isSelected ? 'var(--primary)' : 'var(--bg-input)',
                              color: isSelected ? '#fff' : 'var(--text-primary)',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              fontWeight: 700,
                              fontSize: '0.85rem'
                            }}
                          >
                            {fac.displayName ? fac.displayName.slice(0, 1) : fac.firstName.slice(0, 1)}
                          </div>
                          <div style={{ minWidth: 0, flex: 1 }}>
                            <div style={{ fontWeight: 700, fontSize: '0.88rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                              {fac.displayName || `${fac.firstName} ${fac.lastName}`}
                            </div>
                            <div className="text-secondary text-xs" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                              {fac.rollNo && !/^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(fac.rollNo)
                                ? `${fac.rollNo} • ${getDepartmentName(fac.departmentId)}`
                                : getDepartmentName(fac.departmentId)}
                            </div>
                            <div className="text-muted text-xs" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{fac.email}</div>
                          </div>
                        </div>

                        {isSelected && (
                          <span
                            style={{
                              width: '24px',
                              height: '24px',
                              borderRadius: '50%',
                              background: 'var(--primary)',
                              color: '#fff',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center'
                            }}
                          >
                            <Check size={14} />
                          </span>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          ) : (
            /* Trainer Workflow: Automatic Appointed Lead Faculty Card (Read-Only) */
            <div className="card">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px', flexWrap: 'wrap', gap: '10px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <span
                    style={{
                      width: '32px',
                      height: '32px',
                      borderRadius: '8px',
                      background: 'var(--primary-light, rgba(99, 102, 241, 0.15))',
                      color: 'var(--primary)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center'
                    }}
                  >
                    <Award size={18} />
                  </span>
                  <div>
                    <h3 style={{ fontSize: '1.05rem', margin: 0, fontWeight: 700 }}>{_ts('a_appointed_lead_faculty_23a8f9')}</h3>
                    <p className="text-secondary text-xs" style={{ margin: 0 }}>
                      {_ts('as_the_course_creator_you_are_au_5905f8')}
                    </p>
                  </div>
                </div>
                <span className="badge badge-active" style={{ fontSize: '0.75rem' }}>
                  {_ts('automatic_lead_assignment_b5d393')}
                </span>
              </div>

              <div
                style={{
                  padding: '16px 20px',
                  borderRadius: 'var(--radius-md)',
                  background: 'var(--primary-light, rgba(99, 102, 241, 0.08))',
                  border: '2px solid var(--primary)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: '16px'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                  <div
                    style={{
                      width: '46px',
                      height: '46px',
                      borderRadius: '50%',
                      background: 'var(--primary)',
                      color: '#fff',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontWeight: 800,
                      fontSize: '1rem',
                      boxShadow: '0 2px 8px rgba(37, 99, 235, 0.3)'
                    }}
                  >
                    <GraduationCap size={22} />
                  </div>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <h4 style={{ fontSize: '1rem', fontWeight: 800, margin: 0, color: 'var(--text-main)' }}>
                        {user?.displayName || `${user?.firstName || 'Dr.'} ${user?.lastName || 'Wilson'}`}
                      </h4>
                      <span className="badge badge-primary" style={{ fontSize: '0.68rem', fontWeight: 700 }}>
                        {_ts('lead_faculty_68d9a6')}
                      </span>
                    </div>
                    <div className="text-secondary text-xs" style={{ marginTop: '2px' }}>
                      <strong>{_ts('faculty_id_bcca04')}</strong> {user?.rollNo || 'FAC-2026-004'} {_ts('bull_8d0ebc')} <strong>{_ts('department_1b2fae')}</strong> {getDepartmentName(departmentId || user?.departmentId)}
                    </div>
                    <div className="text-muted text-xs" style={{ marginTop: '2px' }}>
                      {user?.email} {_ts('bull_8d0ebc')} {user?.specialization || 'Full-Stack Systems & Architecture'}
                    </div>
                  </div>
                </div>

                <div style={{ textAlign: 'right' }}>
                  <div className="badge badge-neutral" style={{ fontSize: '0.72rem', border: '1px solid var(--border-subtle)' }}>
                    {_ts('assigned_scope_authorized_cohort_719f08')}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* SECTION B: SELECT STUDENTS (OPTIONAL) */}
          < div className="card" >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px', flexWrap: 'wrap', gap: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <span
                  style={{
                    width: '32px',
                    height: '32px',
                    borderRadius: '8px',
                    background: 'var(--accent-cyan-light, rgba(6, 182, 212, 0.15))',
                    color: 'var(--accent-cyan, #06b6d4)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center'
                  }}
                >
                  <Users size={18} />
                </span>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <h3 style={{ fontSize: '1.05rem', margin: 0, fontWeight: 700 }}>
                      {_ts('b_select_students_for_initial_pr_98009b')}
                    </h3>
                    <span className="badge badge-secondary" style={{ fontSize: '0.7rem' }}>
                      {_ts('optional_ebb061')}
                    </span>
                  </div>
                  <p className="text-secondary text-xs" style={{ margin: 0 }}>
                    {_ts('select_students_to_enroll_immedi_0d8a6c')}
                  </p>
                </div>
              </div>

              {/* Department & Cohort Filters */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <label className="text-xs text-muted" style={{ fontWeight: 600 }}>
                    {_ts('dept_ab36ed')}
                  </label>
                  <select
                    className="form-select"
                    value={studentDeptFilter}
                    onChange={(e) => setStudentDeptFilter(e.target.value)}
                    style={{ fontSize: '0.82rem', padding: '5px 8px', minWidth: '150px' }}
                  >
                    <option value="all">{_ts('all_departments_5d1f7c')}{(trainerAuthorizedDepartments || []).length})</option>
                    {(trainerAuthorizedDepartments || []).map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name} {d.id === departmentId ? _ts('course_dept_f43c52') : ''}
                      </option>
                    ))}
                  </select>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <label className="text-xs text-muted" style={{ fontWeight: 600 }}>
                    {_ts('cohort_742993')}
                  </label>
                  <select
                    className="form-select"
                    value={selectedCohortId}
                    onChange={(e) => setSelectedCohortId(e.target.value)}
                    style={{ fontSize: '0.82rem', padding: '5px 8px', minWidth: '150px' }}
                  >
                    <option value="all">
                      {isFaculty ? `Authorized Cohorts (${(trainerAuthorizedCohorts || []).length})` : _ts('all_cohorts_batches_f2ea58')}
                    </option>
                    {(trainerAuthorizedCohorts || []).map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {/* Info notice about optionality */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '8px 12px',
                borderRadius: 'var(--radius-md)',
                background: 'rgba(59, 130, 246, 0.06)',
                border: '1px solid rgba(59, 130, 246, 0.15)',
                fontSize: '0.78rem',
                color: 'var(--text-secondary)',
                marginBottom: '14px'
              }}
            >
              <Info size={15} color="var(--primary)" style={{ flexShrink: 0 }} />
              <span>
                <strong>{_ts('note_fc9d3d')}</strong> {_ts('pre_enrollment_is_optional_if_no_5ab56c')} <strong>{_ts('share_course_link_bcb603')}</strong> {_ts('or_the_9f3b67')} <strong>{_ts('assign_students_28f35e')}</strong> roster.
              </span>
            </div>

            {/* Selected Students Summary Chips */}
            {selectedStudentIds.size > 0 && (
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: '6px',
                  marginBottom: '12px',
                  padding: '10px 14px',
                  background: 'var(--bg-input)',
                  borderRadius: 'var(--radius-md)',
                  border: '1px solid var(--border-subtle)',
                  alignItems: 'center'
                }}
              >
                <span className="text-xs text-muted" style={{ fontWeight: 700, marginRight: '4px' }}>
                  {_ts('selected_learners_f2542e')}{selectedStudentIds.size}):
                </span>
                {Array.from(selectedStudentIds).map((sId) => {
                  const st = allStudents.find((s) => s.id === sId);
                  if (!st) return null;
                  return (
                    <span
                      key={st.id}
                      className="badge badge-secondary"
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        fontSize: '0.74rem',
                        padding: '3px 8px'
                      }}
                    >
                      <span>{st.displayName || `${st.firstName} ${st.lastName}`}</span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleToggleStudent(st.id);
                        }}
                        style={{
                          background: 'none',
                          border: 'none',
                          padding: 0,
                          cursor: 'pointer',
                          color: 'var(--text-muted)',
                          display: 'flex',
                          alignItems: 'center'
                        }}
                        title={`Remove ${st.displayName || st.firstName}`}
                      >
                        <X size={12} />
                      </button>
                    </span>
                  );
                })}
              </div>
            )}

            {/* Student Search & Bulk Selection Toolbar */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '12px',
                marginBottom: '12px',
                flexWrap: 'wrap'
              }}
            >
              <div style={{ position: 'relative', flex: 1, minWidth: '240px' }}>
                <Search
                  size={15}
                  style={{
                    position: 'absolute',
                    left: '10px',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    color: 'var(--text-muted)'
                  }}
                />
                <input
                  type="text"
                  className="form-input"
                  placeholder={_ts('search_students_by_name_roll_no__cc39cd')}
                  value={studentSearchQuery}
                  onChange={(e) => setStudentSearchQuery(e.target.value)}
                  style={{ paddingLeft: '32px', fontSize: '0.85rem', padding: '6px 32px' }}
                />
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={handleSelectAllFilteredStudents}
                  style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '0.78rem' }}
                >
                  <CheckSquare size={13} /> {_ts('select_all_eligible_acfcab')}{(filteredStudents || []).length})
                </button>

                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={handleDeselectAllFilteredStudents}
                  style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '0.78rem' }}
                >
                  <Square size={13} /> {_ts('deselect_all_ddda55')}
                </button>

                <span
                  className="badge badge-primary"
                  style={{ fontWeight: 700, fontSize: '0.8rem', padding: '4px 10px' }}
                >
                  {selectedStudentIds.size} {_ts('selected_91b442')}
                </span>
              </div>
            </div>

            {/* Student Table */}
            <div
              style={{
                maxHeight: '340px',
                overflowY: 'auto',
                border: '1px solid var(--border-subtle)',
                borderRadius: 'var(--radius-md)'
              }}
            >
              <table className="table" style={{ margin: 0, width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr style={{ background: 'var(--bg-input)', fontSize: '0.78rem', textTransform: 'uppercase' }}>
                    <th style={{ width: '40px', textAlign: 'center', padding: '8px' }}></th>
                    <th style={{ padding: '8px 12px' }}>{_ts('student_name_1f517a')}</th>
                    <th style={{ padding: '8px 12px' }}>{_ts('student_id_d40041')}</th>
                    <th style={{ padding: '8px 12px' }}>{_ts('email_ce8ae9')}</th>
                    <th style={{ padding: '8px 12px' }}>{_ts('department_1d17cb')}</th>
                    <th style={{ padding: '8px 12px' }}>{_ts('cohort_batch_3cf85e')}</th>
                    <th style={{ padding: '8px 12px', textAlign: 'center' }}>{_ts('eligibility_b13387')}</th>
                  </tr>
                </thead>
                <tbody>
                  {isPeopleLoading ? (
                    <tr>
                      <td colSpan={7} style={{ textAlign: 'center', padding: '36px', color: 'var(--text-muted)' }}>
                        <RefreshCw size={22} className="animate-spin" style={{ margin: '0 auto 8px', display: 'block' }} />
                        {_ts('loading_student_roster_from_data_22b435')}
                      </td>
                    </tr>
                  ) : (filteredStudents || []).length === 0 ? (
                    <tr>
                      <td colSpan={7} style={{ textAlign: 'center', padding: '28px', color: 'var(--text-muted)' }}>
                        {_ts('no_eligible_students_found_for_t_5c2c77')}
                      </td>
                    </tr>
                  ) : (
                    filteredStudents.map((st) => {
                      const isAlreadyEnrolled = alreadyEnrolledStudentIds.has(st.id);
                      const isChecked = selectedStudentIds.has(st.id);
                      const isInactive = st.status === 'suspended' || st.status === 'deactivated';
                      const isDisabled = isInactive || isAlreadyEnrolled;

                      return (
                        <tr
                          key={st.id}
                          onClick={() => {
                            if (!isDisabled) handleToggleStudent(st.id);
                          }}
                          style={{
                            background: isChecked ? 'var(--primary-light, rgba(99, 102, 241, 0.08))' : 'transparent',
                            cursor: isDisabled ? 'not-allowed' : 'pointer',
                            opacity: isInactive ? 0.6 : 1,
                            borderBottom: '1px solid var(--border-subtle)',
                            fontSize: '0.85rem'
                          }}
                        >
                          <td style={{ textAlign: 'center', padding: '8px' }}>
                            <input
                              type="checkbox"
                              checked={isChecked || isAlreadyEnrolled}
                              disabled={isDisabled}
                              onClick={(e) => e.stopPropagation()}
                              onChange={() => !isDisabled && handleToggleStudent(st.id)}
                              style={{ accentColor: 'var(--primary)', cursor: isDisabled ? 'not-allowed' : 'pointer' }}
                            />
                          </td>
                          <td style={{ padding: '8px 12px', fontWeight: 600 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                              <div
                                style={{
                                  width: '26px',
                                  height: '26px',
                                  borderRadius: '50%',
                                  background: 'var(--bg-input)',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  fontSize: '0.72rem',
                                  fontWeight: 700
                                }}
                              >
                                {st.displayName ? st.displayName.slice(0, 1) : st.firstName.slice(0, 1)}
                              </div>
                              <span>{st.displayName || `${st.firstName} ${st.lastName}`}</span>
                            </div>
                          </td>
                          <td style={{ padding: '8px 12px', fontFamily: 'monospace', fontSize: '0.8rem' }}>
                            {st.rollNo || st.id}
                          </td>
                          <td style={{ padding: '8px 12px', color: 'var(--text-muted)' }}>{st.email}</td>
                          <td style={{ padding: '8px 12px' }}>
                            <span className="badge badge-secondary" style={{ fontSize: '0.7rem' }}>
                              {getDepartmentName(st.departmentId)}
                            </span>
                          </td>
                          <td style={{ padding: '8px 12px', fontSize: '0.8rem' }}>{getStudentCohort(st.id)}</td>
                          <td style={{ padding: '8px 12px', textAlign: 'center' }}>
                            {isAlreadyEnrolled ? (
                              <span className="badge badge-primary" style={{ fontSize: '0.68rem' }}>
                                {_ts('already_enrolled_135f52')}
                              </span>
                            ) : isInactive ? (
                              <span className="badge badge-danger" style={{ fontSize: '0.68rem' }}>
                                {_ts('suspended_8bf906')}
                              </span>
                            ) : (
                              <span className="badge badge-active" style={{ fontSize: '0.68rem' }}>
                                {_ts('eligible_435887')}
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div >

          {/* SECTION C: ASSIGNMENT SUMMARY CARD */}
          < div
            className="card"
            style={{
              background: 'var(--bg-input)',
              border: '1px solid var(--border-subtle)',
              padding: '16px 20px'
            }}
          >
            <h3 style={{ fontSize: '0.95rem', fontWeight: 700, margin: '0 0 10px' }}>{_ts('assignment_configuration_summary_b5e1b6')}</h3>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                gap: '14px',
                fontSize: '0.85rem'
              }}
            >
              <div>
                <span className="text-muted text-xs">{_ts('target_course_a99bd3')}</span>
                <div style={{ fontWeight: 700 }}>
                  {title} ({courseCode})
                </div>
              </div>
              <div>
                <span className="text-muted text-xs">{_ts('department_1b2fae')}</span>
                <div style={{ fontWeight: 700 }}>{getDepartmentName(departmentId)}</div>
              </div>
              <div>
                <span className="text-muted text-xs">{_ts('lead_faculty_b30681')}</span>
                <div style={{ fontWeight: 700, color: 'var(--primary)' }}>
                  {selectedFacultyMember ? selectedFacultyMember.displayName || selectedFacultyMember.firstName : _ts('unassigned_3476bf')}
                </div>
              </div>
              <div>
                <span className="text-muted text-xs">{_ts('pre_enrolled_students_236645')}</span>
                <div style={{ fontWeight: 700, color: 'var(--success)' }}>
                  {selectedStudentIds.size > 0 ? `${selectedStudentIds.size} Students Selected` : _ts('none_optional_dfedc8')}
                </div>
              </div>
            </div>

            {/* Selected student name preview pills */}
            {
              selectedStudentIds.size > 0 && (
                <div style={{ marginTop: '12px', borderTop: '1px solid var(--border-subtle)', paddingTop: '10px' }}>
                  <span className="text-muted text-xs" style={{ display: 'block', marginBottom: '6px' }}>
                    {_ts('selected_students_preview_008dbc')}
                  </span>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', maxHeight: '70px', overflowY: 'auto' }}>
                    {Array.from(selectedStudentIds).map((sId) => {
                      const st = allStudents.find((s) => s.id === sId);
                      if (!st) return null;
                      return (
                        <span
                          key={st.id}
                          className="badge badge-secondary"
                          style={{
                            fontSize: '0.72rem',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '4px',
                            padding: '2px 8px'
                          }}
                        >
                          {st.displayName || st.firstName} ({st.rollNo || st.id})
                          <button
                            type="button"
                            onClick={() => handleToggleStudent(st.id)}
                            style={{
                              background: 'none',
                              border: 'none',
                              cursor: 'pointer',
                              padding: 0,
                              color: 'inherit',
                              marginLeft: '2px'
                            }}
                          >
                            {_ts('times_789e4f')}
                          </button>
                        </span>
                      );
                    })}
                  </div>
                </div>
              )
            }
          </div >

          {/* Step 3 Action Navigation */}
          < div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              borderTop: '1px solid var(--border-subtle)',
              paddingTop: '16px'
            }}
          >
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setStep(2)}
              style={{ display: 'flex', alignItems: 'center', gap: '8px' }}
            >
              <ArrowLeft size={16} /> {_ts('back_to_curriculum_28e1c2')}
            </button>

            <button
              type="button"
              className="btn btn-primary"
              onClick={handleNextFromStep3}
              style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 24px' }}
            >
              {_ts('continue_to_preview_publish_440792')} <ArrowRight size={16} />
            </button>
          </div >
        </div >
      )}

      {/* ========================================================= */}
      {/* STEP 4: FINAL PREVIEW & PUBLISH                           */}
      {/* ========================================================= */}
      {
        step === 4 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
            {/* Header */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '12px'
              }}
            >
              <div>
                <span className="badge badge-primary" style={{ marginBottom: '6px' }}>
                  {_ts('step_4_of_4_final_review_4cae02')}
                </span>
                <h2 style={{ fontSize: '1.35rem', margin: '4px 0', fontWeight: 800 }}>{_ts('preview_publish_course_dc0af5')}</h2>
                <p className="text-secondary text-sm" style={{ margin: 0 }}>
                  {_ts('perform_the_final_governance_aud_bc19dc')}
                </p>
              </div>

              <div style={{ display: 'flex', gap: '10px' }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setStep(1)}
                  style={{ fontSize: '0.78rem' }}
                >
                  {_ts('edit_basic_info_5664e9')}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setStep(2)}
                  style={{ fontSize: '0.78rem' }}
                >
                  {_ts('edit_curriculum_e648e2')}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setStep(3)}
                  style={{ fontSize: '0.78rem' }}
                >
                  {_ts('edit_assignments_bf3904')}
                </button>
              </div>
            </div>

            {publishError && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  padding: '12px 16px',
                  borderRadius: 'var(--radius-md)',
                  background: 'var(--danger-bg, rgba(239, 68, 68, 0.1))',
                  border: '1px solid var(--danger, #ef4444)',
                  color: 'var(--danger, #ef4444)',
                  fontSize: '0.85rem'
                }}
              >
                <AlertCircle size={16} />
                <span>{publishError}</span>
              </div>
            )}

            {/* Full Course Preview Card */}
            <div
              className="card"
              style={{
                padding: 0,
                overflow: 'hidden',
                border: '1px solid var(--border-light)'
              }}
            >
              {/* Hero Banner with Thumbnail and Metadata */}
              <div
                style={{
                  padding: '28px',
                  background: 'linear-gradient(135deg, rgba(99, 102, 241, 0.15), rgba(59, 130, 246, 0.1))',
                  borderBottom: '1px solid var(--border-subtle)',
                  display: 'grid',
                  gridTemplateColumns: thumbnailUrl ? '180px 1fr' : '1fr',
                  gap: '24px',
                  alignItems: 'center'
                }}
              >
                {thumbnailUrl && (
                  <div
                    style={{
                      width: '100%',
                      height: '120px',
                      borderRadius: 'var(--radius-lg)',
                      overflow: 'hidden',
                      background: 'var(--bg-input)',
                      boxShadow: 'var(--shadow-md)'
                    }}
                  >
                    <img
                      src={thumbnailUrl}
                      alt={title}
                      style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                      onError={(e) => {
                        (e.target as any).style.display = 'none';
                      }}
                    />
                  </div>
                )}

                <div>
                  <div style={{ display: 'flex', gap: '8px', marginBottom: '8px', flexWrap: 'wrap' }}>
                    <span className="badge badge-primary">{category}</span>
                    <span className="badge badge-secondary" style={{ textTransform: 'capitalize' }}>
                      {_ts('level_07ad81')} {difficultyLevel}
                    </span>
                    <span className="badge badge-secondary">{_ts('dept_ab36ed')} {getDepartmentName(departmentId)}</span>
                  </div>

                  <h1 style={{ fontSize: '1.6rem', fontWeight: 800, margin: '0 0 8px' }}>
                    {title} <span style={{ fontSize: '1rem', color: 'var(--text-muted)' }}>({courseCode})</span>
                  </h1>
                  <p className="text-secondary text-sm" style={{ margin: 0, maxWidth: '780px' }}>
                    {description}
                  </p>

                  <div
                    style={{
                      display: 'flex',
                      gap: '16px',
                      marginTop: '14px',
                      fontSize: '0.82rem',
                      color: 'var(--text-muted)',
                      flexWrap: 'wrap'
                    }}
                  >
                    <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                      <Clock size={14} /> {durationHours} {_ts('hours_duration_831d41')}
                    </span>
                    <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                      <Layers size={14} /> {(modules || []).length} {_ts('modules_bull_14ca4b')} {totalLessonsCount} {_ts('lessons_454723')}
                    </span>
                    <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                      <Award size={14} /> {_ts('certificate_eligible_a782d2')}
                    </span>
                  </div>
                </div>
              </div>

              {/* Evaluation Metrics Summary Bar */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
                  gap: '12px',
                  padding: '16px 24px',
                  background: 'var(--bg-input)',
                  borderBottom: '1px solid var(--border-subtle)'
                }}
              >
                <div>
                  <span className="text-muted text-xs">{_ts('curriculum_units_80f6f6')}</span>
                  <div style={{ fontWeight: 700, fontSize: '0.92rem', display: 'flex', alignItems: 'center', gap: '6px', marginTop: '2px' }}>
                    <Layers size={14} color="var(--primary)" />
                    {(modules || []).length} {_ts('modules_bull_14ca4b')} {totalLessonsCount} {_ts('lessons_454723')}
                  </div>
                </div>

                <div>
                  <span className="text-muted text-xs">{_ts('evaluative_assessments_2c8d9b')}</span>
                  <div style={{ fontWeight: 700, fontSize: '0.92rem', display: 'flex', alignItems: 'center', gap: '6px', marginTop: '2px' }}>
                    <HelpCircle size={14} color="var(--warning, #f59e0b)" />
                    {evaluationStats.totalAssessments} {_ts('total_03543c')}{evaluationStats.lessonQuizzesCount} {_ts('quizzes_c84d9b')} {evaluationStats.moduleAssessmentsCount} {_ts('mod_734cd8')}
                  </div>
                </div>

                <div>
                  <span className="text-muted text-xs">{_ts('final_course_capstone_6876ab')}</span>
                  <div style={{ fontWeight: 700, fontSize: '0.92rem', display: 'flex', alignItems: 'center', gap: '6px', marginTop: '2px' }}>
                    <Award size={14} color="var(--accent-purple, #a855f7)" />
                    {evaluationStats.hasFinal ? _ts('configured_active_a047fa') : _ts('none_configured_17c8df')}
                  </div>
                </div>

                <div>
                  <span className="text-muted text-xs">{_ts('total_evaluative_marks_8f39e2')}</span>
                  <div style={{ fontWeight: 700, fontSize: '0.92rem', color: 'var(--primary)', display: 'flex', alignItems: 'center', gap: '6px', marginTop: '2px' }}>
                    <Sparkles size={14} />
                    {evaluationStats.totalMarks} {_ts('marks_b32537')}{evaluationStats.totalQuestions} {_ts('qs_20ec41')}
                  </div>
                </div>
              </div>

              {/* Split Details: Left Syllabus, Right Governance & Roster */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '24px', padding: '24px' }}>
                {/* Left Column: Syllabus Breakdown with Assessments */}
                <div>
                  <h3 style={{ fontSize: '1.05rem', fontWeight: 700, marginBottom: '14px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <BookOpen size={16} color="var(--primary)" /> {_ts('course_syllabus_evaluation_bluep_e456f7')}
                  </h3>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                    {modules.map((m) => (
                      <div
                        key={m.id}
                        style={{
                          background: 'var(--bg-input)',
                          borderRadius: 'var(--radius-md)',
                          padding: '14px',
                          border: '1px solid var(--border-subtle)'
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                          <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>
                            {m.title}
                          </div>
                          <span className="text-muted text-xs">
                            {m.lessons?.length || 0} {(m.lessons?.length || 0) === 1 ? 'lesson' : 'lessons'}
                          </span>
                        </div>

                        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                          {(m.lessons || []).map((l) => (
                            <div
                              key={l.id}
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                fontSize: '0.82rem',
                                padding: '5px 8px',
                                background: 'var(--bg-surface)',
                                borderRadius: '4px',
                                border: '1px solid var(--border-subtle)'
                              }}
                            >
                              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', overflow: 'hidden' }}>
                                {l.type === 'video' && <Video size={13} color="var(--primary)" />}
                                {l.type === 'document' && <FileText size={13} color="var(--accent-cyan, #06b6d4)" />}
                                {l.type === 'quiz' && <HelpCircle size={13} color="var(--warning, #f59e0b)" />}
                                <span style={{ fontWeight: 500, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                  {l.title}
                                </span>
                              </div>

                              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                                {l.type === 'quiz' && l.quizConfig && (
                                  <span className="badge badge-warning" style={{ fontSize: '0.68rem', padding: '1px 6px' }}>
                                    {l.quizConfig.questions?.length || 0} {_ts('qs_bull_a0991d')} {l.quizConfig.totalMarks} {_ts('marks_b6e4b1')}
                                  </span>
                                )}
                                {l.type === 'document' && l.uploadedDocument && (
                                  <span className="badge badge-secondary" style={{ fontSize: '0.68rem', padding: '1px 6px' }}>
                                    {_ts('pdf_doc_attached_f2df3c')}
                                  </span>
                                )}
                                <span className="text-muted text-xs">{l.durationMinutes}m</span>
                              </div>
                            </div>
                          ))}
                        </div>

                        {/* Attached Module Assessment in preview */}
                        {m.assessment && (
                          <div
                            style={{
                              marginTop: '10px',
                              padding: '10px 12px',
                              borderRadius: 'var(--radius-md)',
                              background: 'rgba(168, 85, 247, 0.08)',
                              border: '1px solid rgba(168, 85, 247, 0.25)',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              flexWrap: 'wrap',
                              gap: '8px',
                              fontSize: '0.8rem'
                            }}
                          >
                            <div>
                              <div style={{ fontWeight: 700, color: 'var(--accent-purple, #a855f7)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                                <Award size={13} /> {_ts('module_assessment_3732ef')} {m.assessment.title}
                              </div>
                              <div className="text-muted text-xs" style={{ marginTop: '2px' }}>
                                <strong>{m.assessment.questions?.length || 0} {_ts('questions_6ce3bd')}</strong> {_ts('bull_total_marks_a2de31')} {m.assessment.totalMarks} {_ts('bull_pass_6a14e5')} {m.assessment.passingPercentage}{_ts('bull_time_7444bf')} {m.assessment.timeLimitMinutes}{_ts('m_bull_attempts_3c6ae2')} {m.assessment.allowedAttempts}
                              </div>
                            </div>
                            <span className="badge badge-secondary" style={{ fontSize: '0.68rem', textTransform: 'capitalize' }}>
                              {m.assessment.difficulty}
                            </span>
                          </div>
                        )}
                      </div>
                    ))}

                    {/* Final Course Assessment Preview Card in Syllabus */}
                    {finalAssessment ? (
                      <div
                        style={{
                          padding: '14px 16px',
                          borderRadius: 'var(--radius-md)',
                          background: 'linear-gradient(135deg, rgba(99, 102, 241, 0.1), rgba(168, 85, 247, 0.08))',
                          border: '1px solid var(--primary)',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '6px'
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                          <span className="badge badge-primary" style={{ fontSize: '0.72rem' }}>
                            {_ts('final_course_capstone_exam_3d6cb4')}
                          </span>
                          <span className="badge badge-secondary" style={{ fontSize: '0.7rem', textTransform: 'capitalize' }}>
                            {_ts('difficulty_3abaf5')} {finalAssessment.difficulty}
                          </span>
                        </div>
                        <div style={{ fontWeight: 700, fontSize: '0.92rem' }}>{finalAssessment.title}</div>
                        <p className="text-secondary text-xs" style={{ margin: 0 }}>
                          {finalAssessment.description}
                        </p>
                        <div className="text-muted text-xs" style={{ marginTop: '4px' }}>
                          <strong>{finalAssessment.questions?.length || 0} {_ts('questions_6ce3bd')}</strong> {_ts('bull_total_marks_a2de31')} {finalAssessment.totalMarks} {_ts('bull_passing_score_d868ab')} {finalAssessment.passingPercentage}{_ts('bull_time_limit_cead0c')} {finalAssessment.timeLimitMinutes} {_ts('mins_bull_allowed_attempts_261751')} {finalAssessment.allowedAttempts}
                        </div>
                      </div>
                    ) : (
                      <div
                        style={{
                          padding: '12px 14px',
                          borderRadius: 'var(--radius-md)',
                          border: '1px dashed var(--border-subtle)',
                          background: 'var(--bg-input)',
                          fontSize: '0.82rem',
                          color: 'var(--text-muted)'
                        }}
                      >
                        {_ts('no_final_course_assessment_confi_ae048e')}
                      </div>
                    )}
                  </div>
                </div>

                {/* Right Column: Faculty & Enrollment Summary */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
                  {/* Lead Faculty Card */}
                  <div
                    style={{
                      background: 'var(--bg-input)',
                      borderRadius: 'var(--radius-md)',
                      padding: '16px',
                      border: '1px solid var(--border-subtle)'
                    }}
                  >
                    <h4 style={{ fontSize: '0.9rem', fontWeight: 700, margin: '0 0 10px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <Award size={15} color="var(--primary)" /> {_ts('assigned_lead_faculty_287848')}
                    </h4>

                    {selectedFacultyMember ? (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                        <div
                          style={{
                            width: '40px',
                            height: '40px',
                            borderRadius: '50%',
                            background: 'var(--primary)',
                            color: '#fff',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontWeight: 700
                          }}
                        >
                          {selectedFacultyMember.displayName
                            ? selectedFacultyMember.displayName.slice(0, 2).toUpperCase()
                            : selectedFacultyMember.firstName.slice(0, 1)}
                        </div>
                        <div>
                          <div style={{ fontWeight: 700, fontSize: '0.92rem' }}>
                            {selectedFacultyMember.displayName || `${selectedFacultyMember.firstName} ${selectedFacultyMember.lastName}`}
                          </div>
                          <div className="text-muted text-xs">
                            {_ts('id_e0f0b0')} <strong style={{ color: 'var(--text-primary)' }}>{selectedFacultyMember.rollNo || selectedFacultyMember.id}</strong> {_ts('bull_8d0ebc')}{' '}
                            {getDepartmentName(selectedFacultyMember.departmentId)}
                          </div>
                          <div className="text-muted text-xs">{selectedFacultyMember.email}</div>
                        </div>
                      </div>
                    ) : (
                      <div className="text-muted text-xs">{_ts('no_faculty_member_assigned_a_def_161536')}</div>
                    )}
                  </div>

                  {/* Pre-Enrolled Students Summary */}
                  <div
                    style={{
                      background: 'var(--bg-input)',
                      borderRadius: 'var(--radius-md)',
                      padding: '16px',
                      border: '1px solid var(--border-subtle)'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                      <h4 style={{ fontSize: '0.9rem', fontWeight: 700, margin: 0, display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <Users size={15} color="var(--accent-cyan, #06b6d4)" /> {_ts('pre_enrolled_learners_173586')}
                      </h4>
                      <span className="badge badge-primary" style={{ fontSize: '0.75rem' }}>
                        {selectedStudentIds.size} {_ts('enrolled_a5b739')}
                      </span>
                    </div>

                    {selectedStudentIds.size > 0 ? (
                      <div>
                        <p className="text-secondary text-xs" style={{ margin: '0 0 10px' }}>
                          {_ts('these_students_will_be_registere_5fe962')}
                        </p>
                        <div
                          style={{
                            maxHeight: '120px',
                            overflowY: 'auto',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '6px'
                          }}
                        >
                          {Array.from(selectedStudentIds).map((sId) => {
                            const st = allStudents.find((s) => s.id === sId);
                            if (!st) return null;
                            return (
                              <div
                                key={st.id}
                                style={{
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'space-between',
                                  fontSize: '0.8rem',
                                  padding: '4px 8px',
                                  background: 'var(--bg-surface)',
                                  borderRadius: '4px'
                                }}
                              >
                                <span style={{ fontWeight: 600 }}>{st.displayName || st.firstName}</span>
                                <span className="text-muted text-xs">{st.rollNo || st.id} {_ts('bull_8d0ebc')} {getDepartmentName(st.departmentId)}</span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ) : (
                      <div style={{ padding: '8px 0', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                        {_ts('no_students_pre_assigned_the_cou_10fd0c')} <strong>{_ts('share_course_95f7db')}</strong> {_ts('or_the_9f3b67')} <strong>{_ts('assign_students_28f35e')}</strong> roster.
                      </div>
                    )}
                  </div>

                  {/* Completion, Certificate & Rewards Review Card */}
                  <div
                    style={{
                      borderRadius: 'var(--radius-md)',
                      padding: '16px',
                      border: certificateEnabled ? '1px solid rgba(16, 185, 129, 0.4)' : '1px dashed var(--border-subtle)',
                      background: certificateEnabled ? 'rgba(16, 185, 129, 0.05)' : 'var(--bg-input)'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                      <h4 style={{ fontSize: '0.9rem', fontWeight: 700, margin: 0, display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <Award size={15} color={certificateEnabled ? _ts('var_success_ad364d') : _ts('var_text_muted_6ad669')} /> {_ts('completion_certificate_rewards_b3bd28')}
                      </h4>
                      <span className={`badge ${certificateEnabled ? 'badge-active' : 'badge-secondary'}`} style={{ fontSize: '0.75rem' }}>
                        {certificateEnabled ? _ts('certificate_enabled_165d41') : _ts('no_certificate_8dba8c')}
                      </span>
                    </div>

                    <div style={{ fontSize: '0.8rem', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      <div>
                        <strong>{_ts('availability_window_342b1f')}</strong>{' '}
                        {startDate || endDate ? (
                          <span>
                            {startDate ? new Date(startDate).toLocaleString() : _ts('immediate_43f661')} {_ts('rarr_2ee55a')}{' '}
                            {endDate ? new Date(endDate).toLocaleString() : _ts('open_no_end_date_1aaecc')}{' '}
                            <span className="text-muted text-xs">({user?.timezone || 'America/New_York'})</span>
                          </span>
                        ) : (
                          <span className="text-muted">{_ts('open_access_no_date_restrictions_8a5f52')}</span>
                        )}
                      </div>

                      <div>
                        <strong>{_ts('completion_rule_400431')}</strong>{' '}
                        <span style={{ color: 'var(--primary)', fontWeight: 700 }}>{certMinPercentage}{_ts('progress_1b46cf')}</span>
                        {certRequireAllLessons ? ' • All Lessons Mandatory' : ''}
                      </div>

                      <div>
                        <strong>{_ts('assessment_requirement_2d4aef')}</strong>{' '}
                        {certRequireAssessment ? `Examination Passed (>=${certMinScore}%)` : _ts('none_required_0276f5')}
                      </div>

                      <div>
                        <strong>{_ts('gamification_reward_7b244f')}</strong>{' '}
                        <span style={{ fontWeight: 700, color: 'var(--primary)' }}>{certPoints} {_ts('points_75dd5f')}</span>{' '}
                        <span className="text-muted text-xs">{_ts('awarded_once_upon_completion_c726c3')}</span>
                      </div>

                      {certificateEnabled && (
                        <>
                          <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '6px', marginTop: '2px' }}>
                            <strong>{_ts('template_18fd64')}</strong> <span style={{ textTransform: 'capitalize' }}>{certTemplateId}</span> {_ts('bull_8d0ebc')} <strong>{_ts('issuing_org_f66581')}</strong> {certIssuingOrg}
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                            <div>
                              <strong>{_ts('signatory_85b0d6')}</strong> {certSignerName} ({certSignerTitle})
                            </div>
                            <span className={`badge ${certSignerSignatureImage ? 'badge-success' : 'badge-warning'}`} style={{ fontSize: '0.68rem' }}>
                              {certSignerSignatureImage ? _ts('signature_attached_58c084') : _ts('pending_2d13df')}
                            </span>
                          </div>
                          <div style={{ marginTop: '6px' }}>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => setShowCertPreviewModal(true)}
                              style={{ gap: '6px', width: '100%', justifyContent: 'center', fontSize: '0.78rem' }}
                            >
                              <Eye size={14} /> {_ts('preview_certificate_diploma_959de8')}
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Governance & Publication Settings */}
                  <div
                    style={{
                      background: 'var(--bg-input)',
                      borderRadius: 'var(--radius-md)',
                      padding: '16px',
                      border: '1px solid var(--border-subtle)'
                    }}
                  >
                    <h4 style={{ fontSize: '0.9rem', fontWeight: 700, margin: '0 0 10px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <Shield size={15} color="var(--success)" /> {_ts('publication_enrollment_settings_4cb624')}
                    </h4>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '0.85rem' }}>
                      <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                        <input
                          type="radio"
                          name="publishStatus"
                          checked={publishStatus === 'published'}
                          onChange={() => setPublishStatus('published')}
                          style={{ accentColor: 'var(--primary)' }}
                        />
                        <div>
                          <strong>{_ts('publish_immediately_live_in_cata_47d20f')}</strong>
                          <div className="text-muted text-xs">{_ts('visible_to_enrolled_students_and_a8b0e0')}</div>
                        </div>
                      </label>

                      <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                        <input
                          type="radio"
                          name="publishStatus"
                          checked={publishStatus === 'draft'}
                          onChange={() => setPublishStatus('draft')}
                          style={{ accentColor: 'var(--primary)' }}
                        />
                        <div>
                          <strong>{_ts('save_as_private_draft_bfb2a4')}</strong>
                          <div className="text-muted text-xs">{_ts('keeps_materials_private_for_cont_162bfd')}</div>
                        </div>
                      </label>

                      <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '10px', marginTop: '4px' }}>
                        <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                          <input
                            type="checkbox"
                            checked={shareableLinkEnabled}
                            onChange={(e) => setShareableLinkEnabled(e.target.checked)}
                            style={{ accentColor: 'var(--primary)' }}
                          />
                          <span>{_ts('enable_instant_public_shareable__6aa21c')}</span>
                        </label>
                        <label style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', cursor: 'pointer', marginTop: '10px' }}>
                          <input
                            type="checkbox"
                            checked={isDefaultMandatory}
                            onChange={(e) => setIsDefaultMandatory(e.target.checked)}
                            style={{ accentColor: 'var(--primary)', marginTop: '3px' }}
                          />
                          <div>
                            <strong style={{ display: 'block' }}>Default Mandatory Course</strong>
                            <span className="text-muted text-xs">
                              Students must complete this course first after login before accessing other courses.
                            </span>
                          </div>
                        </label>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Bottom Actions Bar */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '20px 24px',
                  borderTop: '1px solid var(--border-subtle)',
                  background: 'var(--bg-input)',
                  flexWrap: 'wrap',
                  gap: '12px'
                }}
              >
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setStep(3)}
                  style={{ display: 'flex', alignItems: 'center', gap: '8px' }}
                >
                  <ArrowLeft size={16} /> {_ts('back_to_faculty_students_1d3ea0')}
                </button>

                <div style={{ display: 'flex', gap: '12px' }}>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => {
                      setPublishStatus('published');
                      setIsConfirmModalOpen(true);
                    }}
                  >
                    {_ts('save_as_draft_ca87ba')}
                  </button>

                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => {
                      setPublishStatus('published');
                      setIsConfirmModalOpen(true);
                    }}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      padding: '12px 28px',
                      fontWeight: 700,
                      fontSize: '0.95rem'
                    }}
                  >
                    <Send size={16} /> {_ts('publish_course_f3f301')}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )
      }

      {/* ========================================================= */}
      {/* PUBLISH CONFIRMATION DIALOG MODAL                         */}
      {/* ========================================================= */}
      {
        isConfirmModalOpen && (
          <div
            style={{
              position: 'fixed',
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              background: 'rgba(0, 0, 0, 0.65)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              zIndex: 9999,
              padding: '16px'
            }}
          >
            <div
              className="card"
              style={{
                maxWidth: '520px',
                width: '100%',
                padding: '28px',
                boxShadow: 'var(--shadow-xl)',
                animation: 'modalSlideUp 0.2s ease-out'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '16px' }}>
                <div
                  style={{
                    width: '44px',
                    height: '44px',
                    borderRadius: '50%',
                    background: 'var(--primary-light, rgba(99, 102, 241, 0.15))',
                    color: 'var(--primary)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0
                  }}
                >
                  <Send size={22} />
                </div>

                <div>
                  <h3 style={{ fontSize: '1.2rem', fontWeight: 800, margin: 0 }}>
                    {_ts('publish_course_f3f301')}
                  </h3>
                  <p className="text-secondary text-xs" style={{ margin: 0 }}>
                    {_ts('please_confirm_publishing_detail_03f088')}
                  </p>
                </div>
              </div>

              <div
                style={{
                  background: 'var(--bg-input)',
                  borderRadius: 'var(--radius-md)',
                  padding: '14px 16px',
                  marginBottom: '20px',
                  fontSize: '0.85rem',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '8px'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span className="text-muted">{_ts('course_title_7daf8d')}</span>
                  <strong>{title}</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span className="text-muted">{_ts('course_code_0c1788')}</span>
                  <strong>{courseCode}</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span className="text-muted">{_ts('department_1b2fae')}</span>
                  <strong>{getDepartmentName(departmentId)}</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span className="text-muted">{_ts('lead_faculty_b30681')}</span>
                  <strong>
                    {selectedFacultyMember ? selectedFacultyMember.displayName || selectedFacultyMember.firstName : _ts('unassigned_3476bf')}
                  </strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span className="text-muted">{_ts('pre_enrolled_students_236645')}</span>
                  <strong style={{ color: selectedStudentIds.size > 0 ? 'var(--primary)' : 'inherit' }}>
                    {selectedStudentIds.size > 0 ? `${selectedStudentIds.size} Students` : _ts('none_optional_dfedc8')}
                  </strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span className="text-muted">{_ts('curriculum_content_60b4d9')}</span>
                  <strong>{(modules || []).length} {_ts('modules_bull_14ca4b')} {totalLessonsCount} {_ts('lessons_454723')}</strong>
                </div>
              </div>

              {publishError && (
                <div
                  style={{
                    background: 'var(--danger-bg, rgba(239, 68, 68, 0.12))',
                    border: '1px solid var(--danger, #ef4444)',
                    color: 'var(--danger, #ef4444)',
                    padding: '12px 16px',
                    borderRadius: 'var(--radius-md)',
                    fontSize: '0.85rem',
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: '10px',
                    marginBottom: '18px',
                    textAlign: 'left'
                  }}
                >
                  <AlertCircle size={18} style={{ flexShrink: 0, marginTop: '2px' }} />
                  <div>
                    <strong>{_ts('publication_failed_8f2139')}</strong>
                    <div style={{ marginTop: '2px' }}>{publishError}</div>
                  </div>
                </div>
              )}

              <p className="text-secondary text-xs" style={{ marginBottom: '24px' }}>
                {_ts('once_published_the_course_will_b_9f1dd9')}
              </p>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px' }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={isPublishing}
                  onClick={() => setIsConfirmModalOpen(false)}
                >
                  {_ts('cancel_ea4788')}
                </button>

                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={isPublishing}
                  onClick={handleConfirmPublish}
                  style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 24px' }}
                >
                  {isPublishing ? (
                    <span>Publishing...</span>
                  ) : (
                    <>
                      <CheckCircle2 size={16} /> {_ts('confirm_publish_f6096f')}
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        )
      }



      {/* ========================================================= */}
      {/* REUSABLE ASSESSMENT CONFIGURATION MODAL (AI / MANUAL)      */}
      {/* ========================================================= */}
      {
        assessmentModalState.isOpen && (
          <AssessmentConfigModal
            isOpen={assessmentModalState.isOpen}
            onClose={() => setAssessmentModalState((prev) => ({ ...prev, isOpen: false }))}
            scope={assessmentModalState.scope}
            courseTitle={title}
            courseId={editingCourseId || undefined}
            moduleId={assessmentModalState.modIndex !== null ? modules[assessmentModalState.modIndex]?.id : undefined}
            lessonId={
              assessmentModalState.modIndex !== null && assessmentModalState.lessonIndex !== null
                ? modules[assessmentModalState.modIndex]?.lessons[assessmentModalState.lessonIndex]?.id
                : undefined
            }
            moduleTitle={
              assessmentModalState.modIndex !== null ? modules[assessmentModalState.modIndex]?.title : ''
            }
            lessonTitle={
              assessmentModalState.modIndex !== null && assessmentModalState.lessonIndex !== null
                ? modules[assessmentModalState.modIndex]?.lessons[assessmentModalState.lessonIndex]?.title
                : ''
            }
            category={category}
            availableDocuments={
              assessmentModalState.scope === 'lesson_quiz' &&
                assessmentModalState.modIndex !== null &&
                assessmentModalState.lessonIndex !== null
                ? modules[assessmentModalState.modIndex]?.lessons?.[assessmentModalState.lessonIndex]?.uploadedDocument?.name
                  ? [modules[assessmentModalState.modIndex]!.lessons![assessmentModalState.lessonIndex]!.uploadedDocument!]
                  : allCourseDocuments
                : assessmentModalState.scope === 'module_assessment' && assessmentModalState.modIndex !== null
                  ? (modules[assessmentModalState.modIndex]?.lessons || [])
                    .filter((l) => Boolean(l.uploadedDocument && l.uploadedDocument.name))
                    .map((l) => l.uploadedDocument!)
                  : allCourseDocuments
            }
            initialConfig={assessmentModalState.config}
            onSave={handleSaveAssessmentConfig}
          />
        )
      }

      {/* ========================================================= */}
      {/* REUSABLE DELETION & RESET CONFIRMATION MODAL              */}
      {/* ========================================================= */}
      {/* Video Configuration Modal */}
      <VideoUploadModal
        isOpen={videoModalState.isOpen}
        onClose={() => setVideoModalState((prev) => ({ ...prev, isOpen: false }))}
        onSave={handleSaveLessonVideo}
        courseId={editingCourseId || 'course-default'}
        lessonId={videoModalState.lessonId}
        initialTitle={videoModalState.title}
        initialVideo={videoModalState.videoInfo}
      />

      <ConfirmationModal
        isOpen={confirmModal.isOpen}
        title={confirmModal.title}
        message={confirmModal.message}
        confirmLabel={confirmModal.confirmLabel || (confirmModal.title.includes('Lesson') ? 'Delete Lesson' : 'Delete')}
        cancelLabel={confirmModal.cancelLabel || 'Cancel'}
        onConfirm={confirmModal.onConfirm}
        onCancel={() => setConfirmModal((prev) => ({ ...prev, isOpen: false }))}
        isDestructive={true}
      />

      {/* ========================================================= */}
      {/* CERTIFICATE PREVIEW MODAL                                 */}
      {/* ========================================================= */}
      {showCertPreviewModal && (
        <div className="modal-overlay" onClick={() => setShowCertPreviewModal(false)}>
          <div className="modal-card" style={{ maxWidth: '780px' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Award size={20} color="var(--primary)" />
                <h3 style={{ fontSize: '1.1rem', margin: 0 }}>{_ts('certificate_preview_cd74fe')} {certTitle}</h3>
              </div>
              <button onClick={() => setShowCertPreviewModal(false)} style={{ color: 'var(--text-muted)' }}>
                <X size={20} />
              </button>
            </div>

            <div className="modal-body" style={{ padding: '24px', textAlign: 'center' }}>
              <div style={{
                border: '3px double #d97706',
                borderRadius: 'var(--radius-lg)',
                padding: '30px 24px',
                background: 'radial-gradient(ellipse at center, rgba(254, 243, 199, 0.15) 0%, transparent 80%), var(--bg-card)',
                boxShadow: 'inset 0 0 24px rgba(0, 0, 0, 0.2)',
                position: 'relative'
              }}>
                <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '8px' }}>
                  <img
                    src="/logo.png"
                    alt="VeniLearn"
                    style={{ height: '38px', objectFit: 'contain' }}
                  />
                </div>
                <div style={{ fontSize: '0.72rem', fontWeight: 700, letterSpacing: '0.12em', textTransform: 'uppercase', color: 'var(--text-muted)' }}>
                  {certIssuingOrg} {_ts('bull_official_credentials_regist_9c40cf')}
                </div>
                <div style={{ width: '80px', height: '2px', background: 'linear-gradient(90deg, transparent, #d97706, transparent)', margin: '8px auto 14px' }} />

                <div style={{ fontSize: '1.35rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--text-main)' }}>
                  {certTitle}
                </div>
                <div style={{ fontSize: '0.72rem', fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: '#d97706', marginBottom: '14px' }}>
                  {_ts('template_18fd64')} {certTemplateId.toUpperCase()} {_ts('bull_verified_academic_credentia_0114e1')}
                </div>

                <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  {_ts('this_credential_is_officially_co_39e920')}
                </div>
                <div style={{ fontSize: '1.9rem', fontWeight: 800, color: 'var(--primary)', fontFamily: 'Georgia, serif', margin: '6px 0 10px' }}>
                  {_ts('alex_thompson_learner_name_previ_df979c')}
                </div>

                <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', maxWidth: '540px', margin: '0 auto 12px', lineHeight: 1.5 }}>
                  {_ts('for_successfully_satisfying_all__43aea8')}
                </div>

                <div style={{ fontSize: '1.3rem', fontWeight: 800, color: 'var(--accent-cyan)', marginBottom: '4px' }}>
                  {title || 'Course Title Preview'}
                </div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontStyle: 'italic', marginBottom: '22px' }}>
                  {_ts('demonstrating_advanced_engineeri_079a13')}
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', borderTop: '1px solid var(--border-subtle)', paddingTop: '16px', paddingLeft: '20px', paddingRight: '20px' }}>
                  <div style={{ textAlign: 'center', width: '160px' }}>
                    {certSignerSignatureImage ? (
                      <div style={{ height: '36px', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '2px' }}>
                        <img src={certSignerSignatureImage} alt="Signature" style={{ maxHeight: '34px', maxWidth: '140px', objectFit: 'contain' }} />
                      </div>
                    ) : (
                      <div style={{ fontFamily: 'Georgia, cursive', fontStyle: 'italic', fontSize: '1.1rem', color: 'var(--text-main)', marginBottom: '2px' }}>
                        {certSignerName}
                      </div>
                    )}
                    <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '4px', fontWeight: 700, fontSize: '0.75rem', color: 'var(--text-main)' }}>
                      {certSignerName}
                    </div>
                    <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)' }}>{certSignerTitle}</div>
                  </div>

                  <div style={{
                    width: '60px',
                    height: '60px',
                    borderRadius: '50%',
                    border: '3px solid #d97706',
                    background: 'rgba(217, 119, 6, 0.15)',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    margin: '0 10px'
                  }}>
                    <Award size={18} color="#d97706" />
                    <span style={{ fontSize: '0.5rem', fontWeight: 800, color: '#d97706', textTransform: 'uppercase' }}>{_ts('official_27bb58')}</span>
                  </div>

                  <div style={{ textAlign: 'center', width: '160px' }}>
                    <div style={{ fontFamily: 'Georgia, cursive', fontStyle: 'italic', fontSize: '1.1rem', color: 'var(--text-main)', marginBottom: '2px' }}>
                      {_ts('sarah_chen_094c0a')}
                    </div>
                    <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '4px', fontWeight: 700, fontSize: '0.75rem', color: 'var(--text-main)' }}>
                      {_ts('sarah_chen_m_sc_6c1c32')}
                    </div>
                    <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)' }}>{_ts('dean_of_academic_affairs_a290c8')}</div>
                  </div>
                </div>
              </div>
            </div>

            <div className="modal-footer" style={{ justifyContent: 'flex-end' }}>
              <button className="btn btn-secondary" onClick={() => setShowCertPreviewModal(false)}>
                {_ts('close_preview_33321f')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
