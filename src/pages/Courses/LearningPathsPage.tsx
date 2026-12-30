import React, { useState, useMemo, useEffect } from 'react';
import { useAuthStore } from '../../lib/store';
import { useCourseStore } from '../../lib/courseStore';
import { useCohortStore } from '../../lib/cohortStore';
import { usePeopleStore } from '../../lib/peopleStore';
import {
  useLearningPathStore,
  PATH_TEMPLATE_PRESETS,
  validateCircularPrerequisites,
  PathTemplatePreset,
} from '../../lib/learningPathStore';
import { useDepartmentStore } from '../../lib/departmentStore';
import { useDomainStore } from '../../lib/domainStore';
import {
  LearningPath,
  LearningPathCourse,
  LearningPathInstitutionType,
  LearningPathDifficulty,
  EntityStatus,
  Course,
} from '../../types';
import { Link } from 'react-router-dom';
import { BackToCoursesButton } from '../../components/BackToCoursesButton';
import {
  Route,
  Plus,
  Search,
  BookOpen,
  Clock,
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  ChevronLeft,
  ChevronDown,
  ChevronUp,
  ArrowRight,
  X,
  Award,
  Play,
  Building2,
  GraduationCap,
  School,
  Briefcase,
  Layers,
  Lock,
  ArrowUp,
  ArrowDown,
  Trash2,
  Edit3,
  Eye,
  Archive,
  Users,
  Check,
  Sparkles,
  RefreshCw,
  Sliders,
  CheckCircle,
  FileCheck,
  Info,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';

// Helper to detect institution type from organization name, slug, or profile
export const detectOrganizationType = (orgNameOrSlug?: string): LearningPathInstitutionType => {
  if (!orgNameOrSlug) return 'corporate';
  const lower = orgNameOrSlug.toLowerCase();
  if (lower.includes('school') || lower.includes('k12') || lower.includes('k-12')) return 'school';
  if (lower.includes('university') || lower.includes('college') || lower.includes('campus') || lower.includes('.edu')) return 'higher_ed';
  if (lower.includes('academy') || lower.includes('institute') || lower.includes('bootcamp') || lower.includes('training')) return 'training_institute';
  if (lower.includes('corp') || lower.includes('inc') || lower.includes('company') || lower.includes('enterprise')) return 'corporate';
  return 'corporate';
};

export const LearningPathsPage: React.FC = () => {
  const { t: _ts } = useTranslation('screens');
  const { user } = useAuthStore();
  const { courses, enrollments } = useCourseStore();
  const { cohorts } = useCohortStore();
  const { users: peopleList } = usePeopleStore();
  const {
    paths,
    createPath,
    updatePath,
    deletePath,
    archivePath,
    publishPath,
    unpublishPath,
    assignLearners,
    resetToDefaults,
    fetchPaths,
  } = useLearningPathStore();

  useEffect(() => {
    fetchPaths();
  }, [fetchPaths]);

  const { domains, fetchDomains, getAllCategoryNames } = useDomainStore();
  const { departments, fetchDepartments } = useDepartmentStore();
  useEffect(() => {
    fetchDomains();
    fetchDepartments();
  }, [fetchDomains, fetchDepartments]);

  // Role permissions
  const activeRole = user?.activeRole || 'student';
  const isPlatformAdmin = activeRole === 'platform_admin';
  const isOrgAdmin = activeRole === 'org_admin' || activeRole === 'lms_admin' || (activeRole as string) === 'industrial_admin';
  const isTrainer = activeRole === 'trainer' || activeRole === 'instructor' || activeRole === 'assessment_author';
  const isLearner = activeRole === 'student' || activeRole === 'learner' || activeRole === 'guest';

  // Permission helpers
  const canCreatePath = !isLearner;

  const getStudentPathProgress = (path: LearningPath) => {
    const pathCourses = Array.isArray(path.courses) ? path.courses : [];
    const totalCount = pathCourses.length;
    if (totalCount === 0) {
      return { completedCount: 0, totalCount: 0, overallPercent: 0 };
    }
    let completedCount = 0;
    let sumPct = 0;
    for (const ci of pathCourses) {
      const enr = enrollments.find((e) => e.courseId?.toLowerCase() === ci.courseId?.toLowerCase());
      const pct = enr?.status === 'completed' ? 100 : Math.min(100, Math.max(0, Math.round(Number(enr?.progress ?? 0))));
      if (pct >= 100) completedCount++;
      sumPct += pct;
    }
    return {
      completedCount,
      totalCount,
      overallPercent: Math.round(sumPct / totalCount),
    };
  };
  const canManagePath = (path: LearningPath) => {
    if (isLearner) return false;
    if (isPlatformAdmin) return true;
    if (isOrgAdmin && path.organizationId === (user?.organizationId || 'org-001')) return true;
    if (isTrainer && path.createdBy === user?.id) return true;
    return false;
  };

  // State: Search & Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'published' | 'draft' | 'archived'>('all');
  const [institutionFilter, setInstitutionFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [creatorFilter, setCreatorFilter] = useState<string>('all');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');

  // State: Modals & Drawers
  const [selectedPath, setSelectedPath] = useState<LearningPath | null>(null);
  const [isDetailDrawerOpen, setIsDetailDrawerOpen] = useState(false);
  const [isBuilderOpen, setIsBuilderOpen] = useState(false);
  const [editingPathId, setEditingPathId] = useState<string | null>(null);

  // State: Confirmation Modals
  const [pathToAction, setPathToAction] = useState<LearningPath | null>(null);
  const [isArchiveConfirmOpen, setIsArchiveConfirmOpen] = useState(false);
  const [isDeleteConfirmOpen, setIsDeleteConfirmOpen] = useState(false);
  const [deletingPathIds, setDeletingPathIds] = useState<string[]>([]);

  // Organization detection from active user organization profile
  const userOrg = useMemo(() => {
    return { id: 'org-001', name: 'Institution', slug: 'institution' };
  }, [user]);

  const detectedOrgType: LearningPathInstitutionType = useMemo(() => {
    return detectOrganizationType(userOrg?.name || userOrg?.slug);
  }, [userOrg]);

  // Builder Form State (3 Steps Workflow)
  const [builderStep, setBuilderStep] = useState<1 | 2 | 3>(1);
  const [templateOrgType, setTemplateOrgType] = useState<LearningPathInstitutionType>(detectedOrgType);
  const [suggestionOffset, setSuggestionOffset] = useState<number>(0);
  const [showAllTemplatesModal, setShowAllTemplatesModal] = useState<boolean>(false);
  const [showAdvancedRules, setShowAdvancedRules] = useState<boolean>(false);
  const [assignLearnerSearch, setAssignLearnerSearch] = useState<string>('');

  const [formTitle, setFormTitle] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formObjective, setFormObjective] = useState('');
  const [formInstitutionType, setFormInstitutionType] = useState<LearningPathInstitutionType>('corporate');
  const [formCategory, setFormCategory] = useState('');
  const [formDifficulty, setFormDifficulty] = useState<LearningPathDifficulty>('Beginner');
  const [formTargetGroup, setFormTargetGroup] = useState('Engineering & Technology');
  const [formTargetRole, setFormTargetRole] = useState('Associate Engineer');
  const [formDepartmentId, setFormDepartmentId] = useState('');
  const [formThumbnail, setFormThumbnail] = useState('');
  const [formStatus, setFormStatus] = useState<EntityStatus>('published');

  // Builder Courses State
  const [formCourses, setFormCourses] = useState<LearningPathCourse[]>([]);
  const [courseSearchInput, setCourseSearchInput] = useState('');
  const [courseCategoryFilter, setCourseCategoryFilter] = useState('all');

  // Builder Rules State
  const [formEnforceSequence, setFormEnforceSequence] = useState(true);
  const [formRequireAssessments, setFormRequireAssessments] = useState(true);
  const [formCompletionThreshold, setFormCompletionThreshold] = useState(80);
  const [formCertificateEligible, setFormCertificateEligible] = useState(true);
  const [formCertificateTitle, setFormCertificateTitle] = useState('Verified Learning Path Credential');

  // Builder Assignment State
  const [formCohortIds, setFormCohortIds] = useState<string[]>([]);
  const [formDepartmentIds, setFormDepartmentIds] = useState<string[]>([]);
  const [formUserIds, setFormUserIds] = useState<string[]>([]);

  // Builder Validation & Navigation
  const [selectedTemplateId, setSelectedTemplateId] = useState<string | null>(null);
  const [visitedSteps, setVisitedSteps] = useState<number[]>([1]);
  const [builderErrors, setBuilderErrors] = useState<string[]>([]);

  // Filter presets by templateOrgType
  const relevantTemplates = useMemo(() => {
    return PATH_TEMPLATE_PRESETS.filter((t) => t.institutionType === templateOrgType);
  }, [templateOrgType]);

  // Exactly 3 suggestions displayed at a time (cycles cleanly without repeating until exhausted)
  const currentSuggestions = useMemo(() => {
    if (relevantTemplates.length <= 3) return relevantTemplates;
    const startIndex = suggestionOffset % relevantTemplates.length;
    const result: PathTemplatePreset[] = [];
    for (let i = 0; i < 3; i++) {
      const idx = (startIndex + i) % relevantTemplates.length;
      result.push(relevantTemplates[idx]);
    }
    return result;
  }, [relevantTemplates, suggestionOffset]);

  // Refresh suggestions action
  const handleRefreshSuggestions = () => {
    if (relevantTemplates.length <= 3) return;
    setSuggestionOffset((prev) => (prev + 3) % relevantTemplates.length);
  };

  // Create from scratch action
  const handleSelectCreateFromScratch = () => {
    setSelectedTemplateId('scratch');
    if (PATH_TEMPLATE_PRESETS.some((p) => p.name === formTitle.trim())) {
      setFormTitle('');
    }
    if (PATH_TEMPLATE_PRESETS.some((p) => p.description === formDescription.trim())) {
      setFormDescription('');
    }
    setFormCourses([]);
    setBuilderErrors([]);
  };

  // Courses accessible to current user for builder
  const availableCourses = useMemo(() => {
    return courses.filter((c) => {
      if (isPlatformAdmin || isOrgAdmin) return true;
      if (isTrainer) {
        // Faculty can add courses they authored or that are public within their organization
        const isAuthor = c.createdBy === user?.id || (c.instructors && c.instructors.includes(user?.id || ''));
        const isOrgPublic = c.visibility === 'public';
        return isAuthor || isOrgPublic;
      }
      return c.status === 'published';
    });
  }, [courses, isPlatformAdmin, isOrgAdmin, isTrainer, user]);

  // Filtered Paths for view
  const filteredPaths = useMemo(() => {
    return paths.filter((p) => {
      // 1. Role Boundary: Learners only see published paths assigned or relevant to them
      if (isLearner && p.status !== 'published') {
        return false;
      }
      // Institution Boundary: non-platform admins only see their own org
      const userTenant = (user as any)?.tenantId || (user as any)?.organizationId;
      const pathTenant = (p as any)?.tenantId || p.organizationId;
      if (!isPlatformAdmin && userTenant && pathTenant && userTenant !== 'org-001' && pathTenant !== 'org-001') {
        if (userTenant !== pathTenant && user?.organizationId !== p.organizationId) {
          return false;
        }
      }

      // 2. Status Filter
      if (statusFilter !== 'all' && p.status !== statusFilter) {
        return false;
      }

      // 3. Institution Type Filter
      if (institutionFilter !== 'all') {
        const pType = p.institutionType || 'general';
        if (pType !== institutionFilter) return false;
      }

      // 4. Category Filter
      if (categoryFilter !== 'all' && p.category !== categoryFilter) {
        return false;
      }

      // 5. Creator Filter
      if (creatorFilter === 'me' && p.createdBy !== user?.id) {
        return false;
      }
      if (creatorFilter === 'faculty' && p.creatorRole && !p.creatorRole.toLowerCase().includes('faculty') && !p.creatorRole.toLowerCase().includes('trainer')) {
        return false;
      }
      if (creatorFilter === 'admin' && p.creatorRole && !p.creatorRole.toLowerCase().includes('admin')) {
        return false;
      }

      // 6. Search Query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesTitle = p.title.toLowerCase().includes(q);
        const matchesDesc = (p.description || '').toLowerCase().includes(q);
        const matchesCat = (p.category || '').toLowerCase().includes(q);
        const matchesCreator = (p.creatorName || '').toLowerCase().includes(q);
        const matchesRole = (p.targetRole || '').toLowerCase().includes(q);
        const matchesCourse = (p.courses || []).some((c) => (c.title || '').toLowerCase().includes(q));
        if (!matchesTitle && !matchesDesc && !matchesCat && !matchesCreator && !matchesRole && !matchesCourse) {
          return false;
        }
      }

      return true;
    });
  }, [paths, isLearner, isPlatformAdmin, user, statusFilter, institutionFilter, categoryFilter, creatorFilter, searchQuery]);

  // Categories list extracted dynamically + organization domains
  const uniqueCategories = useMemo(() => {
    const pathCats = paths.map((p) => p.category).filter(Boolean) as string[];
    return getAllCategoryNames(pathCats);
  }, [paths, domains, getAllCategoryNames]);

  // Calculate live hours for a course list
  const calculateTotalDuration = (courseItems: LearningPathCourse[]) => {
    let totalHrs = 0;
    courseItems.forEach((ci) => {
      const c = courses.find((crs) => crs.id === ci.courseId);
      if (c) {
        const hrs = c.durationHours || (c.estimatedDuration ? Math.round(c.estimatedDuration / 60) : 0);
        totalHrs += hrs;
      }
    });
    return totalHrs;
  };

  // Helper for Institution Type formatting & badge
  const renderInstitutionBadge = (type?: LearningPathInstitutionType) => {
    switch (type) {
      case 'school':
        return (
          <span className="badge" style={{ background: 'rgba(59, 130, 246, 0.15)', color: '#60a5fa', border: '1px solid rgba(59, 130, 246, 0.3)', gap: '4px' }}>
            <School size={12} /> {_ts('school_k_12_30f647')}
          </span>
        );
      case 'higher_ed':
        return (
          <span className="badge" style={{ background: 'rgba(139, 92, 246, 0.15)', color: '#c084fc', border: '1px solid rgba(139, 92, 246, 0.3)', gap: '4px' }}>
            <GraduationCap size={12} /> {_ts('university_college_4a136a')}
          </span>
        );
      case 'corporate':
        return (
          <span className="badge" style={{ background: 'rgba(16, 185, 129, 0.15)', color: '#34d399', border: '1px solid rgba(16, 185, 129, 0.3)', gap: '4px' }}>
            <Building2 size={12} /> {_ts('corporate_company_38d267')}
          </span>
        );
      case 'training_institute':
        return (
          <span className="badge" style={{ background: 'rgba(245, 158, 11, 0.15)', color: '#fbbf24', border: '1px solid rgba(245, 158, 11, 0.3)', gap: '4px' }}>
            <Award size={12} /> {_ts('training_institute_690119')}
          </span>
        );
      default:
        return (
          <span className="badge" style={{ background: 'rgba(99, 102, 241, 0.15)', color: '#a5b4fc', border: '1px solid rgba(99, 102, 241, 0.3)', gap: '4px' }}>
            <Route size={12} /> {_ts('general_track_f4a18e')}
          </span>
        );
    }
  };

  // Helper for Status badge
  const renderStatusBadge = (status: EntityStatus) => {
    switch (status) {
      case 'published':
        return <span className="badge badge-success">{_ts('published_9b9d8a')}</span>;
      case 'draft':
        return <span className="badge badge-draft">{_ts('draft_f03ab1')}</span>;
      case 'archived':
        return <span className="badge badge-error">{_ts('archived_7d69b3')}</span>;
      default:
        return <span className="badge badge-secondary">{status}</span>;
    }
  };

  // Open Create Builder
  const handleOpenCreateBuilder = () => {
    setEditingPathId(null);
    setBuilderStep(1);
    setSelectedTemplateId(null);
    setVisitedSteps([1]);
    setTemplateOrgType(detectedOrgType);
    setSuggestionOffset(0);
    setShowAllTemplatesModal(false);
    setShowAdvancedRules(false);
    setFormTitle('');
    setFormDescription('');
    setFormObjective('');
    setFormInstitutionType(detectedOrgType);
    setFormCategory(domains.find((d) => d.status !== 'inactive')?.name || '');
    setFormDifficulty('Beginner');
    setFormTargetGroup('');
    setFormTargetRole('');
    setFormDepartmentId('');
    setFormThumbnail('');
    setFormStatus('published');
    setFormCourses([]);
    setFormEnforceSequence(true);
    setFormRequireAssessments(true);
    setFormCompletionThreshold(80);
    setFormCertificateEligible(true);
    setFormCertificateTitle('Verified Learning Path Credential');
    setFormCohortIds([]);
    setFormDepartmentIds([]);
    setFormUserIds([]);
    setBuilderErrors([]);
    setIsBuilderOpen(true);
  };

  // Open Edit Builder
  const handleOpenEditBuilder = (path: LearningPath) => {
    setEditingPathId(path.id);
    setBuilderStep(1);
    setSelectedTemplateId(null);
    setVisitedSteps([1, 2, 3, 4]);
    setTemplateOrgType(path.institutionType || detectedOrgType);
    setSuggestionOffset(0);
    setShowAllTemplatesModal(false);
    setShowAdvancedRules(false);
    setFormTitle(path.title);
    setFormDescription(path.description || '');
    setFormObjective(path.objective || '');
    setFormInstitutionType(path.institutionType || detectedOrgType);
    setFormCategory(path.category || 'General Curriculum');
    setFormDifficulty(path.difficulty || 'Beginner');
    setFormTargetGroup(path.targetGroup || path.audience || '');
    setFormTargetRole(path.targetRole || '');
    setFormDepartmentId(path.departmentId || '');
    setFormThumbnail(path.thumbnail || '');
    setFormStatus(path.status);
    setFormCourses([...path.courses]);
    setFormEnforceSequence(path.enforceSequence !== false);
    setFormRequireAssessments(path.requirePassingAssessments !== false);
    setFormCompletionThreshold(path.completionThreshold || 80);
    setFormCertificateEligible(path.certificateEligible !== false);
    setFormCertificateTitle(path.certificateTitle || `${path.title} Credential`);
    setFormCohortIds(path.assignedCohortIds || []);
    setFormDepartmentIds(path.assignedDepartmentIds || []);
    setFormUserIds(path.assignedUserIds || []);
    setBuilderErrors([]);
    setIsBuilderOpen(true);
  };

  // Step validation helpers (3-step model)
  const isDuplicateTitle = Boolean(
    formTitle.trim() &&
      paths.some(
        (p) => p.id !== editingPathId && (p.title || '').trim().toLowerCase() === formTitle.trim().toLowerCase()
      )
  );
  const isStep1Valid = Boolean(formTitle.trim()) && !isDuplicateTitle;
  const isStep2Valid = formCourses.length > 0 && !validateCircularPrerequisites(formCourses).hasCycle;
  const isStep3Valid = isStep1Valid && isStep2Valid;
  const isAllRequiredValid = isStep1Valid && isStep2Valid;

  const getStepValidationMessage = (step: number): string | null => {
    if (step === 1) {
      if (!formTitle.trim()) return 'Enter a Learning Path Name to proceed';
      if (isDuplicateTitle) {
        return `A learning path named "${formTitle.trim()}" already exists. Please choose a different name.`;
      }
    }
    if (step === 2) {
      if (formCourses.length === 0) return 'Add at least 1 course to proceed';
      const cycle = validateCircularPrerequisites(formCourses);
      if (cycle.hasCycle) return cycle.message;
    }
    return null;
  };

  const isCurrentStepValid = (step: number): boolean => {
    if (step === 1) return isStep1Valid;
    if (step === 2) return isStep2Valid;
    return true;
  };

  const handleStepNavigation = (targetStep: 1 | 2 | 3) => {
    if (targetStep === builderStep) return;

    // Moving backward is always allowed
    if (targetStep < builderStep) {
      setBuilderStep(targetStep);
      return;
    }

    // Moving forward requires current step validity
    const currentError = getStepValidationMessage(builderStep);
    if (currentError) {
      setBuilderErrors([currentError]);
      return;
    }

    setBuilderErrors([]);
    setVisitedSteps((prev) => (prev.includes(targetStep) ? prev : [...prev, targetStep]));
    setBuilderStep(targetStep);
  };

  // Apply Quick-Start Template
  const handleApplyTemplate = (preset: PathTemplatePreset) => {
    setSelectedTemplateId(preset.id);

    // Only auto-populate title/description/objective if empty or currently matching a template name
    const isTitleEmptyOrTemplate = !formTitle.trim() || PATH_TEMPLATE_PRESETS.some((p) => p.name === formTitle.trim());
    if (isTitleEmptyOrTemplate) {
      setFormTitle(preset.name);
    }
    const isDescEmptyOrTemplate = !formDescription.trim() || PATH_TEMPLATE_PRESETS.some((p) => p.description === formDescription.trim());
    if (isDescEmptyOrTemplate) {
      setFormDescription(preset.description);
    }
    const isObjEmptyOrTemplate = !formObjective.trim() || PATH_TEMPLATE_PRESETS.some((p) => p.objective === formObjective.trim());
    if (isObjEmptyOrTemplate) {
      setFormObjective(preset.objective);
    }

    setFormInstitutionType(preset.institutionType);
    setFormCategory(preset.category);
    setFormDifficulty(preset.difficulty);
    setFormTargetGroup(preset.targetGroup);
    setFormTargetRole(preset.targetRole);
    setFormEnforceSequence(preset.enforceSequence);
    setFormRequireAssessments(preset.requirePassingAssessments);
    setFormCompletionThreshold(preset.completionThreshold);
    setFormCertificateEligible(preset.certificateEligible);
    setFormCertificateTitle(preset.certificateTitle || `${preset.name} Certificate`);

    // Setup sequence if courses are empty or unchanged default seed
    const isDefaultSeedCourses = formCourses.length === 2 && formCourses[0]?.courseId === 'crs-001' && formCourses[1]?.courseId === 'crs-004';
    if (formCourses.length === 0 || isDefaultSeedCourses) {
      const templatedCourses: LearningPathCourse[] = preset.defaultCourseIds.map((cId, idx) => ({
        courseId: cId,
        order: idx + 1,
        isRequired: true,
        prerequisiteCourseIds: idx > 0 ? [preset.defaultCourseIds[idx - 1]] : [],
      }));
      setFormCourses(templatedCourses);
    }

    setBuilderErrors([]);
  };

  // Add course to form
  const handleAddCourseToForm = (courseId: string) => {
    if (formCourses.some((c) => c.courseId === courseId)) {
      setBuilderErrors(['This course is already added to the learning path sequence.']);
      return;
    }
    const newOrder = formCourses.length + 1;
    const newCourseItem: LearningPathCourse = {
      courseId,
      order: newOrder,
      isRequired: true,
      prerequisiteCourseIds: [],
    };
    setFormCourses([...formCourses, newCourseItem]);
    setBuilderErrors([]);
  };

  // Remove course from form
  const handleRemoveCourseFromForm = (courseId: string) => {
    const filtered = formCourses.filter((c) => c.courseId !== courseId);
    // Re-index order and clean up prerequisites that referenced the removed course
    const reindexed = filtered.map((c, idx) => ({
      ...c,
      order: idx + 1,
      prerequisiteCourseIds: (c.prerequisiteCourseIds || []).filter((id) => id !== courseId),
    }));
    setFormCourses(reindexed);
  };

  // Move course up
  const handleMoveCourseUp = (index: number) => {
    if (index <= 0) return;
    const updated = [...formCourses];
    const temp = updated[index];
    updated[index] = updated[index - 1];
    updated[index - 1] = temp;
    // Re-index orders
    const reindexed = updated.map((c, idx) => ({ ...c, order: idx + 1 }));
    setFormCourses(reindexed);
  };

  // Move course down
  const handleMoveCourseDown = (index: number) => {
    if (index >= formCourses.length - 1) return;
    const updated = [...formCourses];
    const temp = updated[index];
    updated[index] = updated[index + 1];
    updated[index + 1] = temp;
    // Re-index orders
    const reindexed = updated.map((c, idx) => ({ ...c, order: idx + 1 }));
    setFormCourses(reindexed);
  };

  // Update prerequisites for a specific course step
  const handleTogglePrerequisite = (courseId: string, prereqId: string) => {
    const updated = formCourses.map((c) => {
      if (c.courseId === courseId) {
        const currentPrereqs = c.prerequisiteCourseIds || [];
        const exists = currentPrereqs.includes(prereqId);
        const newPrereqs = exists
          ? currentPrereqs.filter((id) => id !== prereqId)
          : [...currentPrereqs, prereqId];
        return { ...c, prerequisiteCourseIds: newPrereqs };
      }
      return c;
    });

    const cycleResult = validateCircularPrerequisites(updated);
    if (cycleResult.hasCycle) {
      setBuilderErrors([cycleResult.message]);
    } else {
      setBuilderErrors([]);
    }
    setFormCourses(updated);
  };

  // Save Path (Draft or Published)
  const handleSavePath = async (targetStatus: 'draft' | 'published') => {
    setBuilderErrors([]);

    // Required field & duplicate title validation
    if (!formTitle.trim()) {
      setBuilderErrors(['Learning Path Name is required.']);
      setBuilderStep(1);
      return;
    }
    if (isDuplicateTitle) {
      setBuilderErrors([`A learning path named "${formTitle.trim()}" already exists. Please choose a different name.`]);
      setBuilderStep(1);
      return;
    }

    if (targetStatus === 'published' && formCourses.length === 0) {
      setBuilderErrors(['A published Learning Path must contain at least 1 course. Add courses before publishing.']);
      setBuilderStep(2);
      return;
    }

    // Circular dependency check
    const cycleCheck = validateCircularPrerequisites(formCourses);
    if (cycleCheck.hasCycle) {
      setBuilderErrors([cycleCheck.message]);
      setBuilderStep(2);
      return;
    }

    const calculatedHrs = calculateTotalDuration(formCourses);

    // Calculate realistic learner count from selected cohorts/users
    let totalLearners = 0;
    formCohortIds.forEach((cId) => {
      const coh = cohorts.find((c) => c.id === cId);
      if (coh) totalLearners += coh.learnerCount || (coh.studentIds?.length || 0);
    });
    totalLearners += formUserIds.length;

    if (editingPathId) {
      // Editing existing path
      const existing = paths.find((p) => p.id === editingPathId);
      const res = await updatePath(editingPathId, {
        title: formTitle.trim(),
        description: formDescription.trim(),
        objective: formObjective.trim(),
        institutionType: formInstitutionType,
        category: formCategory,
        difficulty: formDifficulty,
        targetGroup: formTargetGroup,
        targetRole: formTargetRole,
        departmentId: formDepartmentId || formDepartmentIds[0] || '',
        thumbnail: formThumbnail,
        status: targetStatus,
        courses: formCourses,
        courseIds: formCourses.map((c) => c.courseId),
        estimatedHours: calculatedHrs,
        enforceSequence: formEnforceSequence,
        requirePassingAssessments: formRequireAssessments,
        completionThreshold: formCompletionThreshold,
        certificateEligible: formCertificateEligible,
        certificateTitle: formCertificateTitle,
        assignedCohortIds: formCohortIds,
        assignedDepartmentIds: Array.from(
          new Set([...(formDepartmentId ? [formDepartmentId] : []), ...formDepartmentIds])
        ),
        assignedUserIds: formUserIds,
        learnerCount: totalLearners > 0 ? totalLearners : existing?.learnerCount || 0,
      });

      if (!res.success) {
        setBuilderErrors([res.message]);
        return;
      }
      setIsBuilderOpen(false);
      const updated = useLearningPathStore.getState().paths.find((p) => p.id === editingPathId);
      if (updated) setSelectedPath(updated);
    } else {
      // Creating new path
      const creatorRoleString = isTrainer
        ? 'Faculty / Lead Trainer'
        : isOrgAdmin
        ? 'Institution Admin'
        : 'Platform Administrator';

      const newPath: LearningPath = {
        id: `lp-${Date.now()}`,
        title: formTitle.trim(),
        description: formDescription.trim(),
        objective: formObjective.trim(),
        institutionType: formInstitutionType,
        category: formCategory,
        difficulty: formDifficulty,
        targetGroup: formTargetGroup,
        targetRole: formTargetRole,
        departmentId: formDepartmentId || formDepartmentIds[0] || '',
        thumbnail: formThumbnail,
        status: targetStatus,
        organizationId: user?.organizationId || 'org-001',
        createdBy: user?.id || 'u-004',
        creatorName: user?.displayName || 'Faculty Member',
        creatorRole: creatorRoleString,
        courses: formCourses,
        courseIds: formCourses.map((c) => c.courseId),
        prerequisites: [],
        estimatedHours: calculatedHrs,
        enforceSequence: formEnforceSequence,
        requirePassingAssessments: formRequireAssessments,
        completionThreshold: formCompletionThreshold,
        certificateEligible: formCertificateEligible,
        certificateTitle: formCertificateTitle,
        assignedCohortIds: formCohortIds,
        assignedDepartmentIds: Array.from(
          new Set([...(formDepartmentId ? [formDepartmentId] : []), ...formDepartmentIds])
        ),
        assignedUserIds: formUserIds,
        learnerCount: totalLearners > 0 ? totalLearners : 0,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      const res = createPath(newPath);
      if (!res.success) {
        setBuilderErrors([res.message]);
        return;
      }
      setIsBuilderOpen(false);
      setSelectedPath(newPath);
    }
  };

  // Perform Archive Action with confirmation
  const handleArchiveConfirm = () => {
    if (!pathToAction) return;
    archivePath(pathToAction.id);
    setIsArchiveConfirmOpen(false);
    setPathToAction(null);
    if (selectedPath?.id === pathToAction.id) {
      setSelectedPath({ ...selectedPath, status: 'archived' });
    }
  };

  // Perform Delete Action with smooth exit animation & immediate backend DELETE
  const handleDeleteConfirm = async () => {
    if (!pathToAction) return;
    const targetId = pathToAction.id;
    setIsDeleteConfirmOpen(false);
    setPathToAction(null);
    setDeletingPathIds((prev) => (prev.includes(targetId) ? prev : [...prev, targetId]));

    // Start backend DELETE immediately while card animates out
    const deletePromise = deletePath(targetId);

    await new Promise((resolve) => window.setTimeout(resolve, 280));
    setDeletingPathIds((prev) => prev.filter((id) => id !== targetId));

    const res = await deletePromise;
    if (!res.success) {
      alert(res.message || 'Failed to delete Learning Path from server.');
      return;
    }
    if (selectedPath?.id === targetId) {
      setSelectedPath(paths.find((p) => p.id !== targetId) || null);
    }
  };

  // Check if any course in a path is draft/archived
  const getCourseWarningInfo = (courseId: string) => {
    const crs = courses.find((c) => c.id === courseId);
    if (!crs) return { isMissing: true, isDraft: false, status: 'missing' };
    return {
      isMissing: false,
      isDraft: crs.status === 'draft',
      isArchived: crs.status === 'archived',
      status: crs.status,
      title: crs.title,
    };
  };

  return (
    <div className="learning-paths-container" style={{ paddingBottom: '40px' }}>
      {/* Navigation & Header */}
      <div style={{ marginBottom: '16px' }}>
        <BackToCoursesButton />
      </div>

      <style>{`
        @keyframes lpKpiFadeUp {
          from { opacity: 0; transform: translateY(12px); }
          to { opacity: 1; transform: translateY(0); }
        }
        .lp-kpi-card {
          animation: lpKpiFadeUp 0.42s cubic-bezier(0.16, 1, 0.3, 1) both;
          transition: transform 0.24s cubic-bezier(0.16, 1, 0.3, 1), box-shadow 0.24s ease, border-color 0.24s ease;
        }
        .lp-kpi-card:hover {
          transform: translateY(-4px) scale(1.015);
          box-shadow: 0 12px 24px -6px rgba(15, 23, 42, 0.1);
        }
      `}</style>
      {/* Clean Page Header (no gradient background) */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: '20px',
          flexWrap: 'wrap',
          gap: '16px',
        }}
      >
        <div>
          <h1 style={{ fontSize: '1.85rem', fontWeight: 800, margin: 0, letterSpacing: '-0.02em', color: 'var(--text-main)' }}>
            {_ts('learning_paths_a4d4d7')}
          </h1>
          <p className="text-secondary text-sm" style={{ marginTop: '4px', marginBottom: 0 }}>
            {_ts('organize_courses_into_structured_10e311')}
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          {canCreatePath ? (
            <button
              className="btn btn-primary"
              id="create-learning-path-btn"
              onClick={handleOpenCreateBuilder}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', padding: '10px 18px' }}
            >
              <Plus size={16} /> {_ts('create_learning_path_22dadf')}
            </button>
          ) : (
            <Link to="/my-learning" className="btn btn-primary" style={{ gap: '6px' }}>
              <BookOpen size={16} /> {_ts('view_enrolled_courses_9f9c8a')}
            </Link>
          )}
        </div>
      </div>

      {/* Animated KPI Stats Bar */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
          gap: '14px',
          marginBottom: '24px',
        }}
      >
        <div
          className="card lp-kpi-card"
          style={{
            padding: '16px 20px',
            display: 'flex',
            alignItems: 'center',
            gap: '14px',
            animationDelay: '0ms',
          }}
        >
          <div
            style={{
              width: '42px',
              height: '42px',
              borderRadius: 'var(--radius-md)',
              background: 'rgba(99, 102, 241, 0.15)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--primary)',
            }}
          >
            <Route size={22} />
          </div>
          <div>
            <div style={{ fontSize: '1.4rem', fontWeight: 800, color: 'var(--text-main)', lineHeight: 1.1 }}>
              {filteredPaths.length}
            </div>
            <div className="text-muted text-xs font-semibold" style={{ marginTop: '2px' }}>
              {_ts('total_learning_paths_15c1bc')}
            </div>
          </div>
        </div>

        <div className="card lp-kpi-card" style={{ padding: '16px 20px', display: 'flex', alignItems: 'center', gap: '14px', animationDelay: '60ms' }}>
          <div
            style={{
              width: '42px',
              height: '42px',
              borderRadius: 'var(--radius-md)',
              background: 'rgba(16, 185, 129, 0.15)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--success)',
            }}
          >
            <CheckCircle2 size={22} />
          </div>
          <div>
            <div style={{ fontSize: '1.4rem', fontWeight: 800, color: 'var(--text-main)', lineHeight: 1.1 }}>
              {filteredPaths.filter((p) => p.status === 'published').length}
            </div>
            <div className="text-muted text-xs font-semibold" style={{ marginTop: '2px' }}>
              {_ts('active_published_journeys_8a3a5b')}
            </div>
          </div>
        </div>

        <div className="card lp-kpi-card" style={{ padding: '16px 20px', display: 'flex', alignItems: 'center', gap: '14px', animationDelay: '60ms' }}>
          <div
            style={{
              width: '42px',
              height: '42px',
              borderRadius: 'var(--radius-md)',
              background: 'rgba(6, 182, 212, 0.15)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--accent-cyan)',
            }}
          >
            <Layers size={22} />
          </div>
          <div>
            <div style={{ fontSize: '1.4rem', fontWeight: 800, color: 'var(--text-main)', lineHeight: 1.1 }}>
              {courses.length}
            </div>
            <div className="text-muted text-xs font-semibold" style={{ marginTop: '2px' }}>
              {_ts('catalog_courses_available_5b90ef')}
            </div>
          </div>
        </div>

        <div className="card lp-kpi-card" style={{ padding: '16px 20px', display: 'flex', alignItems: 'center', gap: '14px', animationDelay: '60ms' }}>
          <div
            style={{
              width: '42px',
              height: '42px',
              borderRadius: 'var(--radius-md)',
              background: 'rgba(245, 158, 11, 0.15)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--warning)',
            }}
          >
            <Users size={22} />
          </div>
          <div>
            <div style={{ fontSize: '1.4rem', fontWeight: 800, color: 'var(--text-main)', lineHeight: 1.1 }}>
              {filteredPaths.reduce((acc, p) => acc + (p.learnerCount || 0), 0)}
            </div>
            <div className="text-muted text-xs font-semibold" style={{ marginTop: '2px' }}>
              {_ts('active_enrolled_learners_5234e2')}
            </div>
          </div>
        </div>
      </div>

      {/* Filter & Search Toolbar */}
      <div
        className="card"
        style={{
          padding: '16px 20px',
          marginBottom: '20px',
          display: 'flex',
          flexDirection: 'column',
          gap: '12px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap' }}>
          {/* Search Field */}
          <div style={{ position: 'relative', flex: '1 1 280px', maxWidth: '420px' }}>
            <Search
              size={16}
              style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }}
            />
            <input
              type="text"
              className="form-input"
              placeholder={_ts('search_by_title_description_cate_582c33')}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{ paddingLeft: '36px', height: '38px', fontSize: '0.875rem' }}
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                style={{
                  position: 'absolute',
                  right: '10px',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  background: 'none',
                  border: 'none',
                  color: 'var(--text-muted)',
                  cursor: 'pointer',
                }}
              >
                <X size={14} />
              </button>
            )}
          </div>

          {/* Quick Filters */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            {/* Institution Filter */}
            <select
              className="form-input"
              value={institutionFilter}
              onChange={(e) => setInstitutionFilter(e.target.value)}
              style={{ width: 'auto', minWidth: '160px', height: '38px', fontSize: '0.85rem' }}
              aria-label={_ts('filter_by_institution_purpose_d28fc1')}
            >
              <option value="all">{_ts('all_institutions_29cce3')}</option>
              <option value="corporate">{_ts('corporate_companies_8504d4')}</option>
              <option value="higher_ed">{_ts('colleges_universities_62ad1a')}</option>
              <option value="school">{_ts('schools_k_12_afa4f9')}</option>
              <option value="training_institute">{_ts('training_institutes_ea39c7')}</option>
            </select>

            {/* Status Filter */}
            <select
              className="form-input"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as any)}
              style={{ width: 'auto', minWidth: '130px', height: '38px', fontSize: '0.85rem' }}
              aria-label={_ts('filter_by_status_039c2e')}
            >
              <option value="all">{_ts('all_statuses_a775fc')}</option>
              <option value="published">{_ts('published_9b9d8a')}</option>
              <option value="draft">{_ts('draft_f03ab1')}</option>
              <option value="archived">{_ts('archived_7d69b3')}</option>
            </select>

            {/* Category Filter */}
            {uniqueCategories.length > 0 && (
              <select
                className="form-input"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                style={{ width: 'auto', minWidth: '140px', height: '38px', fontSize: '0.85rem' }}
                aria-label={_ts('filter_by_category_29a40f')}
              >
                <option value="all">{_ts('all_categories_a6a2a5')}</option>
                {uniqueCategories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            )}

            {/* Creator Filter (for non-learners) */}
            {!isLearner && (
              <select
                className="form-input"
                value={creatorFilter}
                onChange={(e) => setCreatorFilter(e.target.value)}
                style={{ width: 'auto', minWidth: '140px', height: '38px', fontSize: '0.85rem' }}
                aria-label={_ts('filter_by_creator_7477e1')}
              >
                <option value="all">{_ts('all_creators_d1373d')}</option>
                <option value="me">{_ts('created_by_me_196465')}</option>
                <option value="faculty">{_ts('faculty_trainers_903673')}</option>
                <option value="admin">{_ts('institution_admins_4f92dc')}</option>
              </select>
            )}

            {/* View Mode Toggle */}
            <div
              style={{
                display: 'flex',
                background: 'var(--bg-input)',
                borderRadius: 'var(--radius-md)',
                padding: '2px',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <button
                type="button"
                className={`btn btn-xs ${viewMode === 'grid' ? 'btn-primary' : 'btn-ghost'}`}
                onClick={() => setViewMode('grid')}
                style={{ padding: '6px 10px' }}
                title={_ts('grid_card_view_6766a6')}
              >
                {_ts('grid_5174d1')}
              </button>
              <button
                type="button"
                className={`btn btn-xs ${viewMode === 'list' ? 'btn-primary' : 'btn-ghost'}`}
                onClick={() => setViewMode('list')}
                style={{ padding: '6px 10px' }}
                title={_ts('compact_list_view_2988b2')}
              >
                {_ts('list_4ee29c')}
              </button>
            </div>
          </div>
        </div>

        {/* Active Filters Summary if filtered */}
        {(statusFilter !== 'all' || institutionFilter !== 'all' || categoryFilter !== 'all' || creatorFilter !== 'all' || searchQuery) && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.8rem', color: 'var(--text-muted)', flexWrap: 'wrap' }}>
            <span>{_ts('active_filters_4dec4e')}</span>
            {searchQuery && <span className="badge badge-secondary">{_ts('search_268ed2')}{searchQuery}"</span>}
            {institutionFilter !== 'all' && <span className="badge badge-primary">{_ts('type_e659b5')} {institutionFilter}</span>}
            {statusFilter !== 'all' && <span className="badge badge-secondary">{_ts('status_24a23d')} {statusFilter}</span>}
            {categoryFilter !== 'all' && <span className="badge badge-secondary">{_ts('category_56a8a9')} {categoryFilter}</span>}
            {creatorFilter !== 'all' && <span className="badge badge-secondary">{_ts('creator_889b00')} {creatorFilter}</span>}
            <button
              type="button"
              className="btn btn-ghost btn-xs"
              onClick={() => {
                setSearchQuery('');
                setStatusFilter('all');
                setInstitutionFilter('all');
                setCategoryFilter('all');
                setCreatorFilter('all');
              }}
              style={{ color: 'var(--primary)', cursor: 'pointer', padding: '2px 6px' }}
            >
              {_ts('reset_filters_937d34')}
            </button>
          </div>
        )}
      </div>

      {/* Main Content Area: Cards/List */}
      <div style={{ marginBottom: '32px' }}>
          {filteredPaths.length === 0 ? (
            <div
              className="card"
              style={{
                padding: '48px 24px',
                textAlign: 'center',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Route size={48} color="var(--text-muted)" style={{ marginBottom: '16px', opacity: 0.6 }} />
              <h3 style={{ fontSize: '1.15rem', marginBottom: '8px' }}>{_ts('no_learning_paths_found_e42756')}</h3>
              <p className="text-muted text-sm" style={{ maxWidth: '420px', marginBottom: '20px' }}>
                {_ts('no_learning_paths_match_the_sele_cfc20e')}
              </p>
              {canCreatePath && (
                <button className="btn btn-primary" onClick={handleOpenCreateBuilder}>
                  <Plus size={16} /> {_ts('create_learning_path_22dadf')}
                </button>
              )}
            </div>
          ) : viewMode === 'grid' ? (
            /* Grid View */
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: '16px' }}>
              {filteredPaths.map((p) => {
                const isSelected = selectedPath?.id === p.id;
                const isDeleting = deletingPathIds.includes(p.id);
                const totalHrs = calculateTotalDuration(p.courses) || p.estimatedHours;
                const canManage = canManagePath(p);

                return (
                  <div
                    key={p.id}
                    className="card"
                    onClick={() => {
                      if (isDeleting) return;
                      setSelectedPath(p);
                      setIsDetailDrawerOpen(true);
                    }}
                    style={{
                      padding: '18px',
                      paddingTop: '22px',
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'space-between',
                      borderRadius: 'var(--radius-lg)',
                      overflow: 'hidden',
                      border: isDeleting
                        ? '1px solid var(--danger, #ef4444)'
                        : isSelected
                          ? '2px solid var(--primary)'
                          : '1px solid var(--border-subtle)',
                      background: isSelected ? 'var(--bg-card-hover)' : 'var(--bg-card)',
                      boxShadow: '0 4px 14px rgba(15, 23, 42, 0.04)',
                      cursor: isDeleting ? 'default' : 'pointer',
                      transition: 'all 0.28s cubic-bezier(0.16, 1, 0.3, 1)',
                      opacity: isDeleting ? 0 : 1,
                      transform: isDeleting ? 'scale(0.92) translateY(-8px)' : 'scale(1) translateY(0)',
                      filter: isDeleting ? 'blur(2px)' : 'none',
                      pointerEvents: isDeleting ? 'none' : 'auto',
                      position: 'relative',
                    }}
                  >
                    {/* Top Gradient Accent Strip */}
                    <div
                      style={{
                        position: 'absolute',
                        top: 0,
                        left: 0,
                        right: 0,
                        height: '4px',
                        background:
                          p.status === 'published'
                            ? 'linear-gradient(90deg, #6366F1 0%, #10B981 100%)'
                            : 'linear-gradient(90deg, #94A3B8 0%, #CBD5E1 100%)',
                      }}
                    />
                    <div>
                      {/* Top Row: Category + Status */}
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px', gap: '8px' }}>
                        <span
                          className="badge badge-secondary"
                          style={{
                            maxWidth: '65%',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {p.category || 'Learning Path'}
                        </span>
                        {renderStatusBadge(p.status)}
                      </div>

                      {/* Path Title */}
                      <h3
                        style={{
                          fontSize: '1.05rem',
                          fontWeight: 700,
                          marginBottom: '6px',
                          color: isSelected ? 'var(--primary)' : 'var(--text-main)',
                          lineHeight: 1.3,
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                        title={p.title}
                      >
                        {p.title}
                      </h3>

                      {/* Concise 1-line Description (hidden when empty) */}
                      {(p.description || p.objective) && (
                        <p
                          className="text-secondary text-xs"
                          style={{
                            marginBottom: '12px',
                            lineHeight: 1.45,
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {p.description || p.objective}
                        </p>
                      )}

                      {/* Course Sequence Preview Pills */}
                      {p.courses.length > 0 && (
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '12px' }}>
                          {p.courses.slice(0, 3).map((ci, idx) => {
                            const crsTitle = courses.find((c) => c.id === ci.courseId)?.title || ci.title || `Course ${idx + 1}`;
                            return (
                              <span
                                key={ci.courseId || idx}
                                style={{
                                  fontSize: '0.7rem',
                                  fontWeight: 600,
                                  padding: '3px 8px',
                                  borderRadius: '999px',
                                  background: 'rgba(99, 102, 241, 0.09)',
                                  color: 'var(--primary)',
                                  maxWidth: '130px',
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                  whiteSpace: 'nowrap',
                                }}
                                title={crsTitle}
                              >
                                {idx + 1}. {crsTitle}
                              </span>
                            );
                          })}
                          {p.courses.length > 3 && (
                            <span
                              style={{
                                fontSize: '0.7rem',
                                fontWeight: 600,
                                padding: '3px 8px',
                                borderRadius: '999px',
                                background: 'var(--bg-input)',
                                color: 'var(--text-muted)',
                              }}
                            >
                              +{p.courses.length - 3} more
                            </span>
                          )}
                        </div>
                      )}

                      {/* Student Completion Progress Line */}
                      {isLearner && (() => {
                        const prog = getStudentPathProgress(p);
                        return (
                          <div
                            style={{
                              marginBottom: '12px',
                              padding: '8px 10px',
                              borderRadius: 'var(--radius-md)',
                              background: 'rgba(16, 185, 129, 0.06)',
                              border: '1px solid rgba(16, 185, 129, 0.2)',
                            }}
                          >
                            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.73rem', fontWeight: 700, marginBottom: '5px', color: 'var(--text-main)' }}>
                              <span>Completed {prog.completedCount} of {prog.totalCount} courses</span>
                              <span style={{ color: prog.overallPercent >= 100 ? 'var(--success)' : 'var(--primary)' }}>{prog.overallPercent}%</span>
                            </div>
                            <div style={{ height: '6px', borderRadius: '999px', background: 'rgba(148, 163, 184, 0.22)', overflow: 'hidden' }}>
                              <div
                                style={{
                                  height: '100%',
                                  width: `${prog.overallPercent}%`,
                                  borderRadius: '999px',
                                  background: 'linear-gradient(90deg, #6366F1 0%, #10B981 100%)',
                                  transition: 'width 0.4s ease',
                                }}
                              />
                            </div>
                          </div>
                        );
                      })()}

                      {/* Compact Inline Metrics */}
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '8px',
                          padding: '8px 12px',
                          borderRadius: 'var(--radius-md)',
                          background: 'var(--bg-input)',
                          border: '1px solid var(--border-subtle)',
                          fontSize: '0.76rem',
                          fontWeight: 600,
                          color: 'var(--text-main)',
                          marginBottom: '14px',
                          flexWrap: 'wrap',
                        }}
                      >
                        <span>{p.courses.length} {_ts('courses_389433')}</span>
                        <span style={{ color: 'var(--border-subtle)' }}>•</span>
                        <span>{totalHrs && totalHrs > 0 ? `${totalHrs} hrs` : 'Self-paced'}</span>
                        <span style={{ color: 'var(--border-subtle)' }}>•</span>
                        <span style={{ color: 'var(--primary)' }}>{p.difficulty || 'All Levels'}</span>
                      </div>
                    </div>

                    {/* Footer Actions */}
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '8px',
                        paddingTop: '12px',
                        borderTop: '1px solid var(--border-subtle)',
                      }}
                    >
                      <button
                        type="button"
                        className="btn btn-secondary btn-xs"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedPath(p);
                          setIsDetailDrawerOpen(true);
                        }}
                        style={{ gap: '4px' }}
                      >
                        <Eye size={12} /> {_ts('inspect_35a9db')}
                      </button>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>

                        {canManage && (
                          <>
                            <button
                              type="button"
                              className="btn btn-ghost btn-xs"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleOpenEditBuilder(p);
                              }}
                              style={{ color: 'var(--primary)', gap: '4px' }}
                              title={_ts('edit_learning_path_04864d')}
                            >
                              <Edit3 size={12} /> {_ts('edit_7dce12')}
                            </button>

                            {p.status === 'published' ? (
                              <button
                                type="button"
                                className="btn btn-ghost btn-xs"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  unpublishPath(p.id);
                                }}
                                style={{ color: 'var(--warning)', gap: '4px' }}
                                title={_ts('unpublish_move_to_draft_0ad2da')}
                              >
                                {_ts('draft_f03ab1')}
                              </button>
                            ) : p.status === 'draft' ? (
                              <button
                                type="button"
                                className="btn btn-ghost btn-xs"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  publishPath(p.id);
                                }}
                                style={{ color: 'var(--success)', gap: '4px' }}
                                title={_ts('publish_path_49dd6e')}
                              >
                                {_ts('publish_110a4b')}
                              </button>
                            ) : null}

                            {p.status !== 'archived' && (
                              <button
                                type="button"
                                className="btn btn-ghost btn-xs"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setPathToAction(p);
                                  setIsArchiveConfirmOpen(true);
                                }}
                                style={{ color: 'var(--text-muted)' }}
                                title={_ts('archive_path_ce19e6')}
                              >
                                <Archive size={12} />
                              </button>
                            )}

                            <button
                              type="button"
                              className="btn btn-ghost btn-xs"
                              onClick={(e) => {
                                e.stopPropagation();
                                setPathToAction(p);
                                setIsDeleteConfirmOpen(true);
                              }}
                              style={{ color: 'var(--danger)' }}
                              title={_ts('delete_path_0bf51a')}
                            >
                              <Trash2 size={12} />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            /* List / Table View */
            <div className="card" style={{ padding: '0', overflow: 'hidden' }}>
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.85rem' }}>
                  <thead>
                    <tr style={{ background: 'var(--bg-input)', borderBottom: '1px solid var(--border-subtle)', color: 'var(--text-muted)' }}>
                      <th style={{ padding: '12px 16px', fontWeight: 600 }}>{_ts('learning_path_ef114b')}</th>
                      <th style={{ padding: '12px 16px', fontWeight: 600 }}>{_ts('purpose_category_d932d7')}</th>
                      <th style={{ padding: '12px 16px', fontWeight: 600 }}>{_ts('courses_389433')}</th>
                      <th style={{ padding: '12px 16px', fontWeight: 600 }}>{_ts('creator_ef1d00')}</th>
                      <th style={{ padding: '12px 16px', fontWeight: 600 }}>{_ts('learners_88823f')}</th>
                      <th style={{ padding: '12px 16px', fontWeight: 600 }}>{_ts('status_ec53a8')}</th>
                      <th style={{ padding: '12px 16px', fontWeight: 600, textAlign: 'right' }}>{_ts('actions_06df33')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredPaths.map((p) => {
                      const isSelected = selectedPath?.id === p.id;
                      const isDeleting = deletingPathIds.includes(p.id);
                      const totalHrs = calculateTotalDuration(p.courses) || p.estimatedHours;
                      const canManage = canManagePath(p);

                      return (
                        <tr
                          key={p.id}
                          onClick={() => {
                            if (isDeleting) return;
                            setSelectedPath(p);
                            setIsDetailDrawerOpen(true);
                          }}
                          style={{
                            borderBottom: '1px solid var(--border-subtle)',
                            background: isSelected ? 'var(--bg-card-hover)' : 'transparent',
                            cursor: isDeleting ? 'default' : 'pointer',
                            transition: 'all 0.28s cubic-bezier(0.16, 1, 0.3, 1)',
                            opacity: isDeleting ? 0 : 1,
                            transform: isDeleting ? 'translateX(12px)' : 'translateX(0)',
                            pointerEvents: isDeleting ? 'none' : 'auto',
                          }}
                        >
                          <td style={{ padding: '14px 16px' }}>
                            <div style={{ fontWeight: 700, color: 'var(--text-main)', fontSize: '0.9rem' }}>
                              {p.title}
                            </div>
                            <div className="text-muted text-xs" style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '2px' }}>
                              <span>{p.difficulty || 'All Levels'}</span>
                              {totalHrs && totalHrs > 0 ? <span>{_ts('bull_8d0ebc')} {totalHrs} {_ts('hrs_c76023')}</span> : null}
                            </div>
                          </td>
                          <td style={{ padding: '14px 16px' }}>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', alignItems: 'flex-start' }}>
                              {renderInstitutionBadge(p.institutionType)}
                              <span className="text-secondary text-xs">{p.category || 'General Curriculum'}</span>
                            </div>
                          </td>
                          <td style={{ padding: '14px 16px' }}>
                            <span style={{ fontWeight: 700 }}>{p.courses.length}</span>
                            <span className="text-muted text-xs"> {_ts('sequenced_caa5dc')}</span>
                          </td>
                          <td style={{ padding: '14px 16px' }}>
                            <div style={{ color: 'var(--text-main)', fontWeight: 600 }}>{p.creatorName || 'Faculty Member'}</div>
                            <div className="text-muted text-xs">{p.creatorRole || 'Creator'}</div>
                          </td>
                          <td style={{ padding: '14px 16px' }}>
                            {p.learnerCount !== undefined && p.learnerCount > 0 ? (
                              <span style={{ fontWeight: 600, color: 'var(--text-main)' }}>{p.learnerCount}</span>
                            ) : (
                              <span className="text-muted text-xs">0 assigned</span>
                            )}
                          </td>
                          <td style={{ padding: '14px 16px' }}>{renderStatusBadge(p.status)}</td>
                          <td style={{ padding: '14px 16px', textAlign: 'right' }}>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '6px' }}>
                              <button
                                type="button"
                                className="btn btn-secondary btn-xs"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedPath(p);
                                  setIsDetailDrawerOpen(true);
                                }}
                              >
                                {_ts('view_4351cf')}
                              </button>
                              {canManage && (
                                <button
                                  type="button"
                                  className="btn btn-ghost btn-xs"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleOpenEditBuilder(p);
                                  }}
                                  style={{ color: 'var(--primary)' }}
                                >
                                  {_ts('edit_7dce12')}
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
      </div>

      {/* Slide-Over Drawer: Selected Path Detailed Inspector */}
      {isDetailDrawerOpen && selectedPath && (
        <div
          className="modal-overlay"
          onClick={() => {
            setIsDetailDrawerOpen(false);
            setSelectedPath(null);
          }}
          style={{
            zIndex: 1050,
            justifyContent: 'flex-end',
            background: 'rgba(15, 23, 42, 0.45)',
            backdropFilter: 'blur(3px)',
            position: 'fixed',
            inset: 0,
            display: 'flex',
          }}
        >
          <div
            className="drawer-panel"
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '540px',
              maxWidth: '92vw',
              height: '100vh',
              background: 'var(--bg-card)',
              boxShadow: '-8px 0 30px rgba(0, 0, 0, 0.25)',
              display: 'flex',
              flexDirection: 'column',
              animation: 'slideInRight 0.25s ease-out',
              overflow: 'hidden',
              borderLeft: '1px solid var(--border-subtle)',
            }}
          >
            {/* Drawer Header */}
            <div
              style={{
                padding: '20px 24px',
                borderBottom: '1px solid var(--border-subtle)',
                display: 'flex',
                alignItems: 'flex-start',
                justifyContent: 'space-between',
                gap: '12px',
                background: 'var(--bg-card)',
              }}
            >
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '8px', flexWrap: 'wrap' }}>
                  {renderInstitutionBadge(selectedPath.institutionType)}
                  {renderStatusBadge(selectedPath.status)}
                </div>
                <h2 style={{ fontSize: '1.25rem', fontWeight: 800, margin: 0, lineHeight: 1.3 }}>
                  {selectedPath.title}
                </h2>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => {
                  setIsDetailDrawerOpen(false);
                  setSelectedPath(null);
                }}
                style={{
                  color: 'var(--text-muted)',
                  cursor: 'pointer',
                  padding: '6px',
                  borderRadius: 'var(--radius-md)',
                }}
                title={_ts('close_inspector_cf943f')}
                aria-label={_ts('close_inspector_cf943f')}
              >
                <X size={20} />
              </button>
            </div>

            {/* Scrollable Drawer Body */}
            <div
              style={{
                padding: '20px 24px',
                overflowY: 'auto',
                flex: 1,
                display: 'flex',
                flexDirection: 'column',
                gap: '16px',
              }}
            >
              {/* Description & Objective */}
              <p className="text-secondary text-xs" style={{ lineHeight: 1.5, margin: 0 }}>
                {selectedPath.description || selectedPath.objective || 'No description provided.'}
              </p>

              {/* Path Key Specifications */}
              <div
                style={{
                  background: 'var(--bg-input)',
                  borderRadius: 'var(--radius-md)',
                  padding: '12px',
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr',
                  gap: '10px',
                  fontSize: '0.8rem',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <div>
                  <span className="text-muted" style={{ fontSize: '0.7rem', display: 'block' }}>{_ts('target_audience_3190a8')}</span>
                  <strong style={{ color: 'var(--text-main)' }}>{selectedPath.targetGroup || selectedPath.audience || 'All Eligible'}</strong>
                </div>
                <div>
                  <span className="text-muted" style={{ fontSize: '0.7rem', display: 'block' }}>{_ts('difficulty_level_24fd70')}</span>
                  <strong style={{ color: 'var(--text-main)' }}>{selectedPath.difficulty || 'All Levels'}</strong>
                </div>
                <div>
                  <span className="text-muted" style={{ fontSize: '0.7rem', display: 'block' }}>{_ts('course_sequence_4e0225')}</span>
                  <strong style={{ color: 'var(--text-main)' }}>
                    {selectedPath.enforceSequence !== false ? _ts('strict_sequence_af1da5') : _ts('flexible_order_3dc932')}
                  </strong>
                </div>
                <div>
                  <span className="text-muted" style={{ fontSize: '0.7rem', display: 'block' }}>{_ts('passing_requirement_14d776')}</span>
                  <strong style={{ color: 'var(--text-main)' }}>
                    {selectedPath.completionThreshold || 80}{_ts('completion_8c1d11')}
                  </strong>
                </div>
                <div>
                  <span className="text-muted" style={{ fontSize: '0.7rem', display: 'block' }}>{_ts('creator_author_82cc03')}</span>
                  <strong style={{ color: 'var(--text-main)' }}>{selectedPath.creatorName || 'Faculty Lead'}</strong>
                </div>
                <div>
                  <span className="text-muted" style={{ fontSize: '0.7rem', display: 'block' }}>{_ts('assigned_learners_6f7df8')}</span>
                  <strong style={{ color: 'var(--text-main)' }}>
                    {selectedPath.learnerCount !== undefined && selectedPath.learnerCount > 0
                      ? `${selectedPath.learnerCount} Learners`
                      : _ts('open_unassigned_fbe14d')}
                  </strong>
                </div>
              </div>

              {/* Course Sequence Timeline */}
              <div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }}>
                  <h4 style={{ fontSize: '0.9rem', fontWeight: 700, margin: 0, display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Layers size={14} color="var(--primary)" />
                    {_ts('ordered_curriculum_sequence_0fdbff')}{selectedPath.courses.length})
                  </h4>
                  {selectedPath.enforceSequence !== false ? (
                    <span className="badge badge-primary" style={{ fontSize: '0.65rem' }}>{_ts('sequential_a7e82d')}</span>
                  ) : (
                    <span className="badge badge-secondary" style={{ fontSize: '0.65rem' }}>{_ts('flexible_13b303')}</span>
                  )}
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {selectedPath.courses.map((ci, idx) => {
                    const crs = courses.find((c) => c.id === ci.courseId);
                    const title = crs?.title || ci.title || `Course Module ${idx + 1}`;
                    const category = crs?.category || 'Curriculum';
                    const hrs = crs?.durationHours || (crs?.estimatedDuration ? Math.round(crs.estimatedDuration / 60) : null);
                    const isDraft = crs?.status === 'draft';
                    const isArchived = crs?.status === 'archived';

                    // Real Student Progress from enrollments
                    const courseEnr = enrollments.find((e) => e.courseId?.toLowerCase() === ci.courseId?.toLowerCase());
                    const coursePct = courseEnr?.status === 'completed' ? 100 : Math.min(100, Math.max(0, Math.round(Number(courseEnr?.progress ?? 0))));
                    const prevCourseCompleted =
                      idx === 0 ||
                      (() => {
                        const prevCi = selectedPath.courses[idx - 1];
                        const prevEnr = prevCi && enrollments.find((e) => e.courseId?.toLowerCase() === prevCi.courseId?.toLowerCase());
                        return Boolean(prevEnr && (prevEnr.status === 'completed' || Number(prevEnr.progress ?? 0) >= 100));
                      })();
                    const isStudentCompleted = isLearner && coursePct >= 100;
                    const isStudentInProgress = isLearner && !isStudentCompleted && coursePct > 0;
                    const isStudentLocked = isLearner && !isStudentCompleted && !isStudentInProgress && selectedPath.enforceSequence !== false && !prevCourseCompleted;

                    return (
                      <div
                        key={ci.courseId || idx}
                        style={{
                          padding: '12px',
                          background: 'var(--bg-input)',
                          borderRadius: 'var(--radius-md)',
                          border: '1px solid var(--border-subtle)',
                          display: 'flex',
                          alignItems: 'flex-start',
                          gap: '10px',
                        }}
                      >
                        <div
                          style={{
                            width: '26px',
                            height: '26px',
                            borderRadius: '50%',
                            background: isStudentCompleted
                              ? 'var(--success)'
                              : isStudentLocked
                              ? 'var(--border-light)'
                              : 'var(--primary)',
                            color: '#fff',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontSize: '0.75rem',
                            fontWeight: 700,
                            flexShrink: 0,
                            marginTop: '2px',
                          }}
                        >
                          {isStudentCompleted ? <Check size={14} /> : isStudentLocked ? <Lock size={12} /> : idx + 1}
                        </div>

                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
                            <span
                              style={{
                                fontWeight: 700,
                                fontSize: '0.85rem',
                                color: isStudentLocked ? 'var(--text-muted)' : 'var(--text-main)',
                                whiteSpace: 'nowrap',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                              }}
                            >
                              {title}
                            </span>
                            {hrs && (
                              <span className="text-muted text-xs" style={{ fontSize: '0.7rem', flexShrink: 0 }}>
                                {hrs} {_ts('hrs_c76023')}
                              </span>
                            )}
                          </div>

                          <div className="text-muted text-xs" style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '2px', flexWrap: 'wrap' }}>
                            <span>{category}</span>
                            {ci.prerequisiteCourseIds && ci.prerequisiteCourseIds.length > 0 && (
                              <span style={{ color: 'var(--accent-purple)' }}>
                                {_ts('bull_prerequisite_step_0c06c1')} {idx}
                              </span>
                            )}
                          </div>

                          {/* Warnings if course is unavailable */}
                          {isDraft && (
                            <div style={{ display: 'flex', alignItems: 'center', gap: '4px', color: 'var(--warning)', fontSize: '0.7rem', marginTop: '4px' }}>
                              <AlertTriangle size={11} /> {_ts('course_is_in_draft_unpublished_8bc5f9')}
                            </div>
                          )}
                          {isArchived && (
                            <div style={{ display: 'flex', alignItems: 'center', gap: '4px', color: 'var(--danger)', fontSize: '0.7rem', marginTop: '4px' }}>
                              <AlertTriangle size={11} /> {_ts('course_is_archived_4b94de')}
                            </div>
                          )}

                          {/* Learner Interaction Controls */}
                          {isLearner && (
                            <div style={{ marginTop: '6px' }}>
                              {isStudentCompleted ? (
                                <span className="badge badge-success" style={{ fontSize: '0.7rem', gap: '4px' }}>
                                  <CheckCircle size={10} /> {_ts('completed_07ca50')}
                                </span>
                              ) : isStudentInProgress ? (
                                <Link
                                  to={`/course-player/${ci.courseId}`}
                                  className="btn btn-primary btn-xs"
                                  style={{ gap: '4px', fontSize: '0.7rem' }}
                                >
                                  <Play size={10} /> {_ts('continue_learning_65_ae2e34')}
                                </Link>
                              ) : (
                                <span className="badge badge-draft" style={{ fontSize: '0.7rem', gap: '4px' }}>
                                  <Lock size={10} /> {_ts('complete_previous_step_to_unlock_716c78')}
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Certificate Indicator */}
              {selectedPath.certificateEligible !== false && (
                <div
                  style={{
                    padding: '12px',
                    background: 'rgba(16, 185, 129, 0.1)',
                    border: '1px solid var(--success-border)',
                    borderRadius: 'var(--radius-md)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '10px',
                  }}
                >
                  <Award size={20} color="var(--success)" style={{ flexShrink: 0 }} />
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '0.8rem', color: 'var(--success)' }}>
                      {_ts('verifiable_milestone_credential_83a1e8')}
                    </div>
                    <div className="text-muted text-xs" style={{ fontSize: '0.7rem' }}>
                      {selectedPath.certificateTitle || 'Certificate awarded automatically upon successful path completion.'}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Drawer Footer Actions */}
            {canManagePath(selectedPath) && (
              <div
                style={{
                  padding: '16px 24px',
                  borderTop: '1px solid var(--border-subtle)',
                  background: 'var(--bg-card)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '10px',
                  flexWrap: 'wrap',
                }}
              >
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => {
                    handleOpenEditBuilder(selectedPath);
                    setIsDetailDrawerOpen(false);
                  }}
                  style={{ gap: '6px', flex: 1 }}
                >
                  <Edit3 size={14} /> {_ts('edit_path_2b7e91')}
                </button>

                {selectedPath.status === 'published' ? (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => unpublishPath(selectedPath.id)}
                  >
                    {_ts('unpublish_181e9a')}
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => publishPath(selectedPath.id)}
                  >
                    {_ts('publish_110a4b')}
                  </button>
                )}

                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    setPathToAction(selectedPath);
                    setIsArchiveConfirmOpen(true);
                  }}
                  title={_ts('archive_path_ce19e6')}
                >
                  <Archive size={14} />
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* LEARNING PATH BUILDER MODAL (Create / Edit 5-Step Flow) */}
      {/* ======================================================== */}
      {isBuilderOpen && (
        <div className="modal-overlay" onClick={() => setIsBuilderOpen(false)}>
          <div
            className="modal-card"
            style={{
              maxWidth: '960px',
              width: '95%',
              maxHeight: '90vh',
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden',
              padding: 0,
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header - Pinned */}
            <div
              className="modal-header"
              style={{
                padding: '14px 24px',
                borderBottom: '1px solid var(--border-subtle)',
                background: 'var(--bg-card)',
                flexShrink: 0,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '16px',
              }}
            >
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '2px' }}>
                  <span className="badge badge-primary" style={{ fontSize: '0.725rem', padding: '2px 8px', fontWeight: 700 }}>
                    {editingPathId ? _ts('edit_learning_path_04864d') : _ts('create_learning_path_22dadf')}
                  </span>
                  <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                    {_ts('step_48c7c4')} {builderStep} {_ts('of_3_3f11f2')}
                  </span>
                </div>
                <h3
                  style={{
                    fontSize: '1.25rem',
                    fontWeight: 700,
                    margin: 0,
                    color: 'var(--text-main)',
                    lineHeight: 1.3,
                  }}
                >
                  {formTitle.trim() || (editingPathId ? 'Edit Learning Path' : 'New Learning Path')}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsBuilderOpen(false)}
                aria-label={_ts('close_modal_a20715')}
                style={{
                  background: 'none',
                  border: 'none',
                  color: 'var(--text-muted)',
                  cursor: 'pointer',
                  padding: '6px',
                  borderRadius: 'var(--radius-sm)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <X size={20} />
              </button>
            </div>

            {/* Stepper Tabs Bar - 3 Steps Horizontal Stepper */}
            <div
              role="tablist"
              aria-label={_ts('learning_path_steps_b24a38')}
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
                background: 'var(--bg-input)',
                borderBottom: '1px solid var(--border-subtle)',
                padding: '8px 20px',
                gap: '8px',
                flexShrink: 0,
              }}
            >
              {[
                { step: 1 as const, shortLabel: 'Details', fullName: 'Step 1: Basic Details' },
                { step: 2 as const, shortLabel: 'Courses', fullName: 'Step 2: Add Courses' },
                { step: 3 as const, shortLabel: 'Review & Publish', fullName: 'Step 3: Review & Publish' },
              ].map((item) => {
                const isStepFinished =
                  (builderStep > item.step && (item.step === 1 ? isStep1Valid : item.step === 2 ? isStep2Valid : true)) ||
                  (visitedSteps.includes(item.step) && builderStep !== item.step && (item.step === 1 ? isStep1Valid : item.step === 2 ? isStep2Valid : true));
                const isActive = builderStep === item.step;
                const isUpcoming = !isActive && !isStepFinished;
                const canClick =
                  item.step <= builderStep ||
                  (item.step === builderStep + 1 && isCurrentStepValid(builderStep)) ||
                  visitedSteps.includes(item.step);

                return (
                  <button
                    key={item.step}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    title={item.fullName + (isStepFinished ? ' (Completed - click to revisit)' : isActive ? ' (Current Step)' : '')}
                    disabled={!canClick}
                    onClick={() => handleStepNavigation(item.step)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      padding: '6px 12px',
                      borderRadius: 'var(--radius-md)',
                      border: isActive
                        ? '2px solid var(--primary)'
                        : isStepFinished
                        ? '1px solid rgba(37, 99, 235, 0.35)'
                        : '1px solid var(--border-subtle)',
                      background: isActive
                        ? 'var(--primary-light)'
                        : isStepFinished
                        ? 'rgba(37, 99, 235, 0.06)'
                        : 'var(--bg-card)',
                      color: isActive
                        ? 'var(--text-main)'
                        : isStepFinished
                        ? 'var(--primary)'
                        : 'var(--text-secondary)',
                      cursor: canClick ? 'pointer' : 'not-allowed',
                      opacity: isUpcoming && !canClick ? 0.6 : 1,
                      transition: 'all 0.2s ease',
                      textAlign: 'left',
                      minWidth: 0,
                    }}
                  >
                    {/* Step Number or Completion Checkmark */}
                    <span
                      style={{
                        width: '22px',
                        height: '22px',
                        borderRadius: '50%',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                        fontSize: '0.75rem',
                        fontWeight: 800,
                        background: isActive
                          ? 'var(--primary)'
                          : isStepFinished
                          ? 'var(--primary)'
                          : 'var(--border-subtle)',
                        color: isActive || isStepFinished ? '#ffffff' : 'var(--text-muted)',
                        boxShadow: isActive ? '0 0 0 2px var(--primary-light)' : 'none',
                      }}
                    >
                      {isStepFinished ? <Check size={12} strokeWidth={3} /> : item.step}
                    </span>

                    {/* Step Label and Current Status */}
                    <div style={{ minWidth: 0, overflow: 'hidden' }}>
                      <div
                        style={{
                          fontSize: '0.85rem',
                          fontWeight: isActive ? 700 : isStepFinished ? 600 : 500,
                          whiteSpace: 'nowrap',
                          textOverflow: 'ellipsis',
                          overflow: 'hidden',
                          lineHeight: 1.25,
                        }}
                      >
                        {item.shortLabel}
                      </div>
                      <div
                        style={{
                          fontSize: '0.7rem',
                          color: isActive ? 'var(--primary)' : 'var(--text-muted)',
                          fontWeight: isActive ? 600 : 400,
                          lineHeight: 1.1,
                        }}
                      >
                        {isActive ? _ts('in_progress_c9413d') : isStepFinished ? 'Completed' : 'Upcoming'}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Builder Body - Scrollable Content */}
            <div className="modal-body" style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: '20px 24px' }}>
              {/* Error Banners */}
              {builderErrors.length > 0 && (
                <div
                  style={{
                    padding: '14px 18px',
                    background: 'rgba(239, 68, 68, 0.12)',
                    border: '1px solid var(--danger-border)',
                    borderRadius: 'var(--radius-md)',
                    color: 'var(--danger)',
                    fontSize: '0.9rem',
                    marginBottom: '22px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '12px',
                    lineHeight: 1.45,
                  }}
                >
                  <AlertTriangle size={20} style={{ flexShrink: 0 }} />
                  <div>
                    {builderErrors.map((err, i) => (
                      <div key={i}>{err}</div>
                    ))}
                  </div>
                </div>
              )}

              {/* TAB 1: BASIC DETAILS */}
              {builderStep === 1 && (
                <div>
                  {/* Clean, Prominent Essential Form Fields */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
                    <div className="form-group" style={{ margin: 0 }}>
                      <label
                        className="form-label"
                        style={{
                          fontSize: '0.92rem',
                          fontWeight: 700,
                          marginBottom: '6px',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '4px',
                        }}
                      >
                        {_ts('learning_path_name_f2b7ad')} <span style={{ color: 'var(--danger)', fontWeight: 800 }}>*</span>
                      </label>
                      <input
                        type="text"
                        required
                        autoFocus
                        className="form-input"
                        placeholder={_ts('e_g_full_stack_java_developer_tr_227157')}
                        value={formTitle}
                        onChange={(e) => {
                          setFormTitle(e.target.value);
                          if (builderErrors.length > 0) setBuilderErrors([]);
                        }}
                        style={{
                          fontSize: '0.95rem',
                          padding: '10px 14px',
                          border: ((!formTitle.trim() && builderErrors.length > 0) || isDuplicateTitle) ? '1px solid var(--danger)' : undefined,
                        }}
                      />
                      {isDuplicateTitle ? (
                        <div style={{ color: 'var(--danger)', fontSize: '0.825rem', marginTop: '4px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                          <AlertTriangle size={14} /> {_ts('a_learning_path_named_1da516')}{formTitle.trim()}{_ts('already_exists_please_choose_a_d_369351')}
                        </div>
                      ) : !formTitle.trim() ? (
                        <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: '4px', display: 'block' }}>
                          {_ts('give_this_learning_path_a_clear__90ef0c')}
                        </span>
                      ) : null}
                      {!formTitle.trim() && builderErrors.length > 0 && (
                        <div style={{ color: 'var(--danger)', fontSize: '0.825rem', marginTop: '4px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                          <AlertTriangle size={14} /> {_ts('learning_path_name_is_required_t_810f17')}
                        </div>
                      )}
                    </div>

                    <div className="form-group" style={{ margin: 0 }}>
                      <label className="form-label" style={{ fontSize: '0.92rem', fontWeight: 700, marginBottom: '6px' }}>
                        {_ts('description_objective_optional_e3b25c')}
                      </label>
                      <textarea
                        rows={3}
                        className="form-textarea"
                        placeholder={_ts('describe_the_target_skills_prere_d67e2a')}
                        value={formDescription}
                        onChange={(e) => setFormDescription(e.target.value)}
                        style={{ fontSize: '0.9rem', padding: '10px 14px', lineHeight: 1.5 }}
                      />
                    </div>

                    <div className="form-group" style={{ margin: 0 }}>
                      <label className="form-label" style={{ fontSize: '0.92rem', fontWeight: 700, marginBottom: '6px' }}>
                        {_ts('category_domain_fcf39b')}
                      </label>
                      <select
                        className="form-select"
                        value={formCategory}
                        onChange={(e) => setFormCategory(e.target.value)}
                        style={{ fontSize: '0.9rem', padding: '10px 14px' }}
                      >
                        <option value="">Select Category / Domain...</option>
                        {getAllCategoryNames(formCategory ? [formCategory] : []).map((cat) => (
                          <option key={cat} value={cat}>
                            {cat}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="form-group" style={{ margin: 0 }}>
                      <label className="form-label" style={{ fontSize: '0.92rem', fontWeight: 700, marginBottom: '6px' }}>
                        Department
                      </label>
                      <select
                        className="form-select"
                        value={formDepartmentId}
                        onChange={(e) => setFormDepartmentId(e.target.value)}
                        style={{ fontSize: '0.9rem', padding: '10px 14px' }}
                      >
                        <option value="">All / Select Main Department...</option>
                        {(departments.some((d) => !d.parentId)
                          ? departments.filter((d) => !d.parentId)
                          : departments
                        ).map((dept) => (
                          <option key={dept.id} value={dept.id}>
                            {dept.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    {(() => {
                      const subDepts = formDepartmentId
                        ? departments.filter((d) => d.parentId === formDepartmentId)
                        : departments.filter((d) => Boolean(d.parentId));
                      const listToShow = subDepts.length > 0 ? subDepts : (!formDepartmentId ? departments : []);

                      return (
                        <div className="form-group" style={{ margin: 0, gridColumn: '1 / -1' }}>
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px', gap: '8px' }}>
                            <label className="form-label" style={{ fontSize: '0.92rem', fontWeight: 700, margin: 0 }}>
                              Sub-Departments (Multi-Select){formDepartmentIds.length > 0 ? ` • ${formDepartmentIds.length} selected` : ''}
                            </label>
                            {listToShow.length > 0 && (
                              <div style={{ display: 'flex', gap: '8px' }}>
                                <button
                                  type="button"
                                  className="btn btn-xs btn-ghost"
                                  onClick={() =>
                                    setFormDepartmentIds(
                                      Array.from(new Set([...formDepartmentIds, ...listToShow.map((d) => d.id)]))
                                    )
                                  }
                                  style={{ fontSize: '0.75rem', padding: '2px 8px' }}
                                >
                                  Select All
                                </button>
                                {formDepartmentIds.length > 0 && (
                                  <button
                                    type="button"
                                    className="btn btn-xs btn-ghost"
                                    onClick={() => setFormDepartmentIds([])}
                                    style={{ fontSize: '0.75rem', padding: '2px 8px', color: 'var(--text-muted)' }}
                                  >
                                    Clear
                                  </button>
                                )}
                              </div>
                            )}
                          </div>

                          {listToShow.length === 0 ? (
                            <div
                              style={{
                                fontSize: '0.8rem',
                                color: 'var(--text-muted)',
                                padding: '8px 12px',
                                borderRadius: 'var(--radius-md)',
                                border: '1px dashed var(--border-subtle)',
                              }}
                            >
                              No sub-departments under this department — this learning path will apply to the selected main department.
                            </div>
                          ) : (
                            <div
                              style={{
                                display: 'flex',
                                flexWrap: 'wrap',
                                gap: '8px',
                                maxHeight: '140px',
                                overflowY: 'auto',
                                padding: '10px',
                                borderRadius: 'var(--radius-md)',
                                border: '1px solid var(--border-subtle)',
                                background: 'var(--bg-input)',
                              }}
                            >
                              {listToShow.map((sub) => {
                                const checked = formDepartmentIds.includes(sub.id);
                                return (
                                  <label
                                    key={sub.id}
                                    style={{
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: '6px',
                                      padding: '5px 10px',
                                      borderRadius: '999px',
                                      fontSize: '0.8rem',
                                      fontWeight: checked ? 700 : 500,
                                      cursor: 'pointer',
                                      border: checked ? '1px solid var(--primary)' : '1px solid var(--border-subtle)',
                                      background: checked ? 'rgba(99, 102, 241, 0.12)' : 'var(--bg-card)',
                                      color: checked ? 'var(--primary)' : 'var(--text-main)',
                                      userSelect: 'none',
                                    }}
                                  >
                                    <input
                                      type="checkbox"
                                      checked={checked}
                                      onChange={(e) => {
                                        if (e.target.checked) {
                                          setFormDepartmentIds([...formDepartmentIds, sub.id]);
                                        } else {
                                          setFormDepartmentIds(formDepartmentIds.filter((id) => id !== sub.id));
                                        }
                                      }}
                                      style={{ accentColor: 'var(--primary)' }}
                                    />
                                    <span>{sub.name}</span>
                                  </label>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })()}
                  </div>
                </div>
              )}

              {/* TAB 2: ADD COURSES */}
              {builderStep === 2 && (
                <div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '22px' }}>
                    {/* Left: Available Courses Picker */}
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }}>
                        <label className="form-label" style={{ fontSize: '1rem', fontWeight: 700, margin: 0 }}>
                          {_ts('select_from_course_catalog_d28c7d')}
                        </label>
                        <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                          {availableCourses.length} {_ts('courses_available_032efe')}
                        </span>
                      </div>

                      {/* Filter in picker */}
                      <input
                        type="text"
                        className="form-input"
                        placeholder={_ts('search_courses_by_name_or_catego_9057ec')}
                        value={courseSearchInput}
                        onChange={(e) => setCourseSearchInput(e.target.value)}
                        style={{ marginBottom: '12px', height: '40px', fontSize: '0.9rem' }}
                      />

                      <div
                        style={{
                          maxHeight: '360px',
                          overflowY: 'auto',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '8px',
                          border: '1px solid var(--border-subtle)',
                          borderRadius: 'var(--radius-md)',
                          padding: '10px',
                          background: 'var(--bg-input)',
                        }}
                      >
                        {availableCourses
                          .filter((c) => {
                            if (!courseSearchInput.trim()) return true;
                            const q = courseSearchInput.toLowerCase();
                            return c.title.toLowerCase().includes(q) || c.category.toLowerCase().includes(q);
                          })
                          .map((c) => {
                            const isAdded = formCourses.some((fc) => fc.courseId === c.id);
                            const hrs = c.durationHours || (c.estimatedDuration ? Math.round(c.estimatedDuration / 60) : null);
                            const isDraft = c.status === 'draft';
                            const isArchived = c.status === 'archived';

                            return (
                              <div
                                key={c.id}
                                style={{
                                  padding: '12px 14px',
                                  background: 'var(--bg-card)',
                                  borderRadius: 'var(--radius-sm)',
                                  border: '1px solid var(--border-subtle)',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'space-between',
                                  gap: '12px',
                                }}
                              >
                                <div>
                                  <div style={{ fontWeight: 700, fontSize: '0.925rem', color: 'var(--text-main)', lineHeight: 1.35 }}>
                                    {c.title}
                                  </div>
                                  <div style={{ fontSize: '0.825rem', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '8px', marginTop: '4px' }}>
                                    <span>{c.category}</span>
                                    {hrs && <span>{_ts('bull_8d0ebc')} {hrs} {_ts('hrs_c76023')}</span>}
                                    {isDraft && <span className="badge badge-draft" style={{ fontSize: '0.725rem' }}>{_ts('draft_f03ab1')}</span>}
                                    {isArchived && <span className="badge badge-error" style={{ fontSize: '0.725rem' }}>{_ts('archived_7d69b3')}</span>}
                                  </div>
                                </div>

                                <button
                                  type="button"
                                  disabled={isAdded}
                                  onClick={() => handleAddCourseToForm(c.id)}
                                  className={`btn btn-xs ${isAdded ? 'btn-ghost' : 'btn-primary'}`}
                                  style={{ flexShrink: 0, padding: '6px 14px', fontSize: '0.85rem', fontWeight: 600 }}
                                >
                                  {isAdded ? <Check size={14} /> : <Plus size={14} />} {isAdded ? _ts('added_f29ddb') : _ts('add_ec211f')}
                                </button>
                              </div>
                            );
                          })}
                      </div>
                    </div>

                    {/* Right: Sequenced Path Courses */}
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }}>
                        <label className="form-label" style={{ fontSize: '1rem', fontWeight: 700, margin: 0 }}>
                          {_ts('sequenced_courses_in_path_24d48b')}{formCourses.length})
                        </label>
                        <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>{_ts('reorder_with_controls_ee7992')}</span>
                      </div>

                      {formCourses.length === 0 ? (
                        <div
                          style={{
                            padding: '36px 20px',
                            textAlign: 'center',
                            border: '2px dashed var(--border-subtle)',
                            borderRadius: 'var(--radius-md)',
                            color: 'var(--text-secondary)',
                            fontSize: '0.925rem',
                            lineHeight: 1.5,
                          }}
                        >
                          {_ts('no_courses_in_sequence_yet_selec_719801')}
                          <div style={{ color: 'var(--warning)', fontSize: '0.85rem', marginTop: '8px', fontWeight: 600 }}>
                            {_ts('at_least_1_course_is_required_to_46e501')}
                          </div>
                        </div>
                      ) : (
                        <div
                          style={{
                            maxHeight: '360px',
                            overflowY: 'auto',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '10px',
                          }}
                        >
                          {formCourses.map((ci, idx) => {
                            const crs = courses.find((c) => c.id === ci.courseId);
                            const title = crs?.title || `Course ID: ${ci.courseId}`;
                            const isDraft = crs?.status === 'draft';
                            const hrs = crs?.durationHours || (crs?.estimatedDuration ? Math.round(crs.estimatedDuration / 60) : null);
                            const earlierCourses = formCourses.slice(0, idx);

                            return (
                              <div
                                key={ci.courseId}
                                style={{
                                  padding: '12px 14px',
                                  background: 'var(--bg-card)',
                                  borderRadius: 'var(--radius-md)',
                                  border: '1px solid var(--border-subtle)',
                                }}
                              >
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                    <span
                                      style={{
                                        width: '26px',
                                        height: '26px',
                                        borderRadius: '50%',
                                        background: 'var(--primary)',
                                        color: '#fff',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        fontSize: '0.85rem',
                                        fontWeight: 800,
                                        flexShrink: 0,
                                      }}
                                    >
                                      {idx + 1}
                                    </span>
                                    <div>
                                      <div style={{ fontWeight: 700, fontSize: '0.95rem', color: 'var(--text-main)', lineHeight: 1.35 }}>
                                        {title}
                                      </div>
                                      <div style={{ fontSize: '0.825rem', color: 'var(--text-secondary)', display: 'flex', gap: '8px', marginTop: '3px' }}>
                                        {hrs && <span>{hrs} {_ts('hrs_c76023')}</span>}
                                        {isDraft && <span style={{ color: 'var(--warning)', fontWeight: 600 }}>{_ts('bull_warning_draft_course_060329')}</span>}
                                      </div>
                                    </div>
                                  </div>

                                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                    <button
                                      type="button"
                                      disabled={idx === 0}
                                      onClick={() => handleMoveCourseUp(idx)}
                                      className="btn btn-ghost btn-xs"
                                      style={{ padding: '6px' }}
                                      title={_ts('move_up_3717ca')}
                                    >
                                      <ArrowUp size={14} />
                                    </button>
                                    <button
                                      type="button"
                                      disabled={idx === formCourses.length - 1}
                                      onClick={() => handleMoveCourseDown(idx)}
                                      className="btn btn-ghost btn-xs"
                                      style={{ padding: '6px' }}
                                      title={_ts('move_down_aa8ea8')}
                                    >
                                      <ArrowDown size={14} />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleRemoveCourseFromForm(ci.courseId)}
                                      className="btn btn-ghost btn-xs"
                                      style={{ color: 'var(--danger)', padding: '6px' }}
                                      title={_ts('remove_from_sequence_cde4da')}
                                    >
                                      <Trash2 size={14} />
                                    </button>
                                  </div>
                                </div>

                                {/* Prerequisite Configuration */}
                                {idx > 0 && (
                                  <div style={{ marginTop: '10px', paddingTop: '8px', borderTop: '1px solid var(--border-subtle)', fontSize: '0.825rem' }}>
                                    <span style={{ color: 'var(--text-secondary)', marginRight: '8px', fontWeight: 600 }}>
                                      {_ts('prerequisites_d9a414')}
                                    </span>
                                    <div style={{ display: 'inline-flex', flexWrap: 'wrap', gap: '6px', marginTop: '4px' }}>
                                      {earlierCourses.map((ec, ecIdx) => {
                                        const ecCrs = courses.find((c) => c.id === ec.courseId);
                                        const isSelected = (ci.prerequisiteCourseIds || []).includes(ec.courseId);

                                        return (
                                          <button
                                            key={ec.courseId}
                                            type="button"
                                            onClick={() => handleTogglePrerequisite(ci.courseId, ec.courseId)}
                                            style={{
                                              padding: '4px 10px',
                                              borderRadius: 'var(--radius-sm)',
                                              border: isSelected ? '1px solid var(--primary)' : '1px solid var(--border-subtle)',
                                              background: isSelected ? 'var(--primary-light)' : 'var(--bg-input)',
                                              color: isSelected ? 'var(--primary)' : 'var(--text-secondary)',
                                              fontSize: '0.8rem',
                                              fontWeight: isSelected ? 700 : 500,
                                              cursor: 'pointer',
                                            }}
                                          >
                                            {_ts('step_48c7c4')} {ecIdx + 1}: {ecCrs?.title || ec.courseId}
                                          </button>
                                        );
                                      })}
                                    </div>
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Circular Dependency Check Status */}
                  <div
                    style={{
                      marginTop: '20px',
                      padding: '12px 16px',
                      background: 'var(--bg-input)',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: 'var(--radius-md)',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '10px',
                      fontSize: '0.875rem',
                      color: 'var(--text-secondary)',
                    }}
                  >
                    <CheckCircle2 size={18} color="var(--success)" style={{ flexShrink: 0 }} />
                    <span>{_ts('prerequisites_validator_verified_7bec4c')}</span>
                  </div>
                </div>
              )}

              {/* TAB 3: REVIEW & PUBLISH (WITH VISUAL FLOWCHART) */}
              {builderStep === 3 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '22px' }}>
                  {/* Section 1: Visual Learning Journey Flowchart & Overview */}
                  <div
                    style={{
                      background: 'var(--bg-card)',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: 'var(--radius-lg)',
                      padding: '20px 22px',
                      boxShadow: '0 4px 16px rgba(0, 0, 0, 0.05)',
                    }}
                  >
                    {/* Header Badges & Title */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px', flexWrap: 'wrap' }}>
                      {renderInstitutionBadge(formInstitutionType)}
                      <span className="badge badge-secondary" style={{ fontSize: '0.78rem', padding: '2px 8px' }}>
                        {formDifficulty}
                      </span>
                      <span className="badge badge-primary" style={{ fontSize: '0.78rem', padding: '2px 8px' }}>
                        {formCategory}
                      </span>
                    </div>

                    <h3 style={{ fontSize: '1.35rem', fontWeight: 800, margin: '0 0 6px 0', color: 'var(--text-main)' }}>
                      {formTitle || 'Untitled Learning Journey'}
                    </h3>
                    {formDescription ? (
                      <p style={{ fontSize: '0.875rem', color: 'var(--text-secondary)', lineHeight: 1.5, margin: '0 0 16px 0' }}>
                        {formDescription}
                      </p>
                    ) : null}

                    {/* Compact Metrics Row */}
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '10px', textAlign: 'center', marginBottom: '18px' }}>
                      <div style={{ padding: '8px 10px', background: 'var(--bg-input)', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-subtle)' }}>
                        <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', marginBottom: '2px' }}>{_ts('total_courses_8caaae')}</div>
                        <div style={{ fontWeight: 800, fontSize: '1.1rem', color: 'var(--text-main)' }}>{formCourses.length}</div>
                      </div>
                      <div style={{ padding: '8px 10px', background: 'var(--bg-input)', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-subtle)' }}>
                        <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', marginBottom: '2px' }}>{_ts('total_duration_fd747c')}</div>
                        <div style={{ fontWeight: 800, fontSize: '1.1rem', color: 'var(--text-main)' }}>
                          {calculateTotalDuration(formCourses) || 0} {_ts('hrs_c76023')}
                        </div>
                      </div>
                      <div style={{ padding: '8px 10px', background: 'var(--bg-input)', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-subtle)' }}>
                        <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', marginBottom: '2px' }}>{_ts('completion_req_de0023')}</div>
                        <div style={{ fontWeight: 800, fontSize: '1.1rem', color: 'var(--primary)' }}>
                          {formCompletionThreshold}%
                        </div>
                      </div>
                      <div style={{ padding: '8px 10px', background: 'var(--bg-input)', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-subtle)' }}>
                        <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', marginBottom: '2px' }}>{_ts('certificate_eb0f48')}</div>
                        <div style={{ fontWeight: 800, fontSize: '1.1rem', color: formCertificateEligible ? 'var(--success)' : 'var(--text-muted)' }}>
                          {formCertificateEligible ? _ts('enabled_00d23a') : _ts('disabled_b9f5c7')}
                        </div>
                      </div>
                    </div>

                    {/* VISUAL FLOWCHART */}
                    <div style={{ marginBottom: '6px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px', flexWrap: 'wrap', gap: '8px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <Route size={16} color="var(--primary)" />
                          <span style={{ fontSize: '0.92rem', fontWeight: 700, color: 'var(--text-main)' }}>
                            {_ts('curriculum_flowchart_f976c8')}{formCourses.length} {_ts('stages_54f298')}
                          </span>
                        </div>
                        <span style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
                          {_ts('step_by_step_visual_learning_pat_3c8934')}
                        </span>
                      </div>

                      {formCourses.length === 0 ? (
                        <div style={{ padding: '24px', textAlign: 'center', border: '1px dashed var(--border-subtle)', borderRadius: 'var(--radius-md)', color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
                          {_ts('no_courses_added_yet_go_back_to__4adfa4')}
                        </div>
                      ) : (
                        <div
                          style={{
                            padding: '16px 18px',
                            background: 'var(--bg-input)',
                            border: '1px solid var(--border-subtle)',
                            borderRadius: 'var(--radius-md)',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '12px',
                            overflowX: 'auto',
                            WebkitOverflowScrolling: 'touch',
                          }}
                        >
                          {/* Flowchart Node: START */}
                          <div
                            style={{
                              display: 'flex',
                              flexDirection: 'column',
                              alignItems: 'center',
                              justifyContent: 'center',
                              padding: '12px 14px',
                              background: 'rgba(99, 102, 241, 0.12)',
                              border: '1.5px solid var(--primary)',
                              borderRadius: 'var(--radius-md)',
                              minWidth: '90px',
                              textAlign: 'center',
                              flexShrink: 0,
                            }}
                          >
                            <div style={{ width: '26px', height: '26px', borderRadius: '50%', background: 'var(--primary)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '4px' }}>
                              <Play size={12} fill="#fff" />
                            </div>
                            <span style={{ fontWeight: 800, fontSize: '0.78rem', color: 'var(--primary)' }}>{_ts('start_b078ff')}</span>
                            <span style={{ fontSize: '0.68rem', color: 'var(--text-secondary)' }}>{_ts('enrollment_ac0fb2')}</span>
                          </div>

                          {/* Sequenced Course Nodes with Arrows */}
                          {formCourses.map((ci, idx) => {
                            const crs = courses.find((c) => c.id === ci.courseId);
                            const title = crs?.title || ci.courseId;
                            const hrs = crs?.durationHours || (crs?.estimatedDuration ? Math.round(crs.estimatedDuration / 60) : null);
                            const category = crs?.category || 'General';

                            return (
                              <React.Fragment key={ci.courseId}>
                                {/* Arrow Connector */}
                                <div style={{ display: 'flex', alignItems: 'center', color: 'var(--primary)', flexShrink: 0, opacity: 0.85 }}>
                                  <ArrowRight size={18} strokeWidth={2.5} />
                                </div>

                                {/* Flowchart Course Card */}
                                <div
                                  style={{
                                    display: 'flex',
                                    flexDirection: 'column',
                                    justifyContent: 'space-between',
                                    padding: '12px 14px',
                                    background: 'var(--bg-card)',
                                    border: '1.5px solid var(--border-subtle)',
                                    borderRadius: 'var(--radius-md)',
                                    minWidth: '190px',
                                    maxWidth: '220px',
                                    flexShrink: 0,
                                    boxShadow: '0 2px 8px rgba(0, 0, 0, 0.04)',
                                  }}
                                >
                                  {/* Step Badge & Duration */}
                                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
                                    <span
                                      style={{
                                        fontSize: '0.7rem',
                                        fontWeight: 800,
                                        padding: '2px 8px',
                                        borderRadius: 'var(--radius-full)',
                                        background: 'var(--primary)',
                                        color: '#fff',
                                      }}
                                    >
                                      {_ts('stage_64c6da')} {idx + 1}
                                    </span>
                                    {hrs ? (
                                      <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '3px' }}>
                                        <Clock size={11} /> {hrs}h
                                      </span>
                                    ) : null}
                                  </div>

                                  {/* Course Title */}
                                  <div
                                    style={{
                                      fontWeight: 700,
                                      fontSize: '0.88rem',
                                      color: 'var(--text-main)',
                                      lineHeight: 1.3,
                                      marginBottom: '8px',
                                      whiteSpace: 'nowrap',
                                      overflow: 'hidden',
                                      textOverflow: 'ellipsis',
                                    }}
                                    title={title}
                                  >
                                    {title}
                                  </div>

                                  {/* Discipline / Category Pill */}
                                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                                    <span
                                      style={{
                                        fontSize: '0.7rem',
                                        color: 'var(--text-secondary)',
                                        background: 'var(--bg-input)',
                                        padding: '2px 6px',
                                        borderRadius: '4px',
                                        whiteSpace: 'nowrap',
                                        overflow: 'hidden',
                                        textOverflow: 'ellipsis',
                                        maxWidth: '120px',
                                      }}
                                    >
                                      {category}
                                    </span>
                                    <CheckCircle2 size={13} color="var(--success)" />
                                  </div>
                                </div>
                              </React.Fragment>
                            );
                          })}

                          {/* Final Arrow */}
                          <div style={{ display: 'flex', alignItems: 'center', color: 'var(--success)', flexShrink: 0 }}>
                            <ArrowRight size={18} strokeWidth={2.5} />
                          </div>

                          {/* Completion / Certificate Node */}
                          <div
                            style={{
                              display: 'flex',
                              flexDirection: 'column',
                              alignItems: 'center',
                              justifyContent: 'center',
                              padding: '12px 14px',
                              background: 'rgba(16, 185, 129, 0.1)',
                              border: '1.5px solid var(--success)',
                              borderRadius: 'var(--radius-md)',
                              minWidth: '105px',
                              textAlign: 'center',
                              flexShrink: 0,
                            }}
                          >
                            <div style={{ width: '26px', height: '26px', borderRadius: '50%', background: 'var(--success)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '4px' }}>
                              <Award size={14} />
                            </div>
                            <span style={{ fontWeight: 800, fontSize: '0.78rem', color: 'var(--success)' }}>{_ts('complete_3de442')}</span>
                            <span style={{ fontSize: '0.68rem', color: 'var(--text-secondary)' }}>{_ts('certificate_earned_b2c0e1')}</span>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Ready Validation Badge */}
                    <div style={{ marginTop: '14px' }}>
                      {isAllRequiredValid ? (
                        <div
                          style={{
                            padding: '10px 14px',
                            background: 'rgba(16, 185, 129, 0.1)',
                            border: '1px solid rgba(16, 185, 129, 0.3)',
                            borderRadius: 'var(--radius-md)',
                            color: 'var(--success)',
                            fontSize: '0.825rem',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '8px',
                            fontWeight: 600,
                          }}
                        >
                          <CheckCircle2 size={16} /> {_ts('all_requirements_met_ready_to_pu_6d7b5c')}
                        </div>
                      ) : (
                        <div
                          style={{
                            padding: '10px 14px',
                            background: 'rgba(239, 68, 68, 0.1)',
                            border: '1px solid var(--danger-border)',
                            borderRadius: 'var(--radius-md)',
                            color: 'var(--danger)',
                            fontSize: '0.825rem',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '8px',
                          }}
                        >
                          <AlertTriangle size={16} />
                          <div>
                            {_ts('please_complete_required_items_ab78b9')}
                            {!isStep1Valid && <div>{_ts('bull_learning_path_name_is_requi_44184f')}</div>}
                            {formCourses.length === 0 && <div>{_ts('bull_at_least_1_course_must_be_a_70b917')}</div>}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Section 2: Target Audience Assignment (Optional) */}
                  <div
                    style={{
                      background: 'var(--bg-card)',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: 'var(--radius-lg)',
                      padding: '20px 22px',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px', marginBottom: '10px' }}>
                      <div>
                        <h4 style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--text-main)', margin: 0 }}>
                          {_ts('assign_target_audience_optional_73271d')}
                        </h4>
                        <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', margin: '2px 0 0 0' }}>
                          {_ts('assign_cohort_batches_department_bb8b2f')}
                        </p>
                      </div>

                      {/* Selected Count Indicator */}
                      <span
                        style={{
                          fontSize: '0.78rem',
                          fontWeight: 700,
                          padding: '3px 10px',
                          borderRadius: 'var(--radius-full)',
                          background: 'var(--primary-light)',
                          color: 'var(--primary)',
                        }}
                      >
                        {formCohortIds.length} {_ts('cohorts_cf83ea')} {formDepartmentIds.length} {_ts('depts_6c40ed')} {formUserIds.length} {_ts('learners_3ae41b')}
                      </span>
                    </div>

                    {/* Quick Search across assignments */}
                    <div style={{ marginBottom: '12px' }}>
                      <input
                        type="text"
                        className="form-input"
                        placeholder={_ts('filter_cohorts_departments_or_le_af761d')}
                        value={assignLearnerSearch}
                        onChange={(e) => setAssignLearnerSearch(e.target.value)}
                        style={{ height: '34px', fontSize: '0.85rem' }}
                      />
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '14px' }}>
                      {/* Cohort Batches */}
                      <div>
                        <label className="form-label" style={{ fontSize: '0.85rem', fontWeight: 700, marginBottom: '6px' }}>
                          {_ts('cohort_batches_b893da')}{cohorts.length})
                        </label>
                        <div
                          style={{
                            maxHeight: '180px',
                            overflowY: 'auto',
                            background: 'var(--bg-input)',
                            border: '1px solid var(--border-subtle)',
                            borderRadius: 'var(--radius-md)',
                            padding: '6px',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '4px',
                          }}
                        >
                          {cohorts
                            .filter((coh) => {
                              if (!assignLearnerSearch.trim()) return true;
                              const q = assignLearnerSearch.toLowerCase();
                              return coh.name.toLowerCase().includes(q) || coh.code.toLowerCase().includes(q);
                            })
                            .map((coh) => {
                              const isAssigned = formCohortIds.includes(coh.id);
                              return (
                                <label
                                  key={coh.id}
                                  style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '8px',
                                    padding: '6px 8px',
                                    background: isAssigned ? 'var(--primary-light)' : 'var(--bg-card)',
                                    border: isAssigned ? '1px solid var(--primary)' : '1px solid var(--border-subtle)',
                                    borderRadius: 'var(--radius-sm)',
                                    cursor: 'pointer',
                                    fontSize: '0.82rem',
                                  }}
                                >
                                  <input
                                    type="checkbox"
                                    checked={isAssigned}
                                    onChange={(e) => {
                                      if (e.target.checked) {
                                        setFormCohortIds([...formCohortIds, coh.id]);
                                      } else {
                                        setFormCohortIds(formCohortIds.filter((id) => id !== coh.id));
                                      }
                                    }}
                                    style={{ width: '15px', height: '15px', accentColor: 'var(--primary)', flexShrink: 0 }}
                                  />
                                  <div style={{ minWidth: 0 }}>
                                    <div style={{ fontWeight: 600, color: 'var(--text-main)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                      {coh.name}
                                    </div>
                                    <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
                                      {coh.code} {_ts('bull_8d0ebc')} {coh.learnerCount || 0} {_ts('students_75d37c')}
                                    </div>
                                  </div>
                                </label>
                              );
                            })}
                        </div>
                      </div>

                      {/* Departments */}
                      <div>
                        <label className="form-label" style={{ fontSize: '0.85rem', fontWeight: 700, marginBottom: '6px' }}>
                          {_ts('departments_3e8475')}{useDepartmentStore.getState().departments.length})
                        </label>
                        <div
                          style={{
                            maxHeight: '180px',
                            overflowY: 'auto',
                            background: 'var(--bg-input)',
                            border: '1px solid var(--border-subtle)',
                            borderRadius: 'var(--radius-md)',
                            padding: '6px',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '4px',
                          }}
                        >
                          {useDepartmentStore.getState().departments
                            .filter((dept) => {
                              if (!assignLearnerSearch.trim()) return true;
                              return dept.name.toLowerCase().includes(assignLearnerSearch.toLowerCase());
                            })
                            .map((dept) => {
                              const isAssigned = formDepartmentIds.includes(dept.id);
                              return (
                                <label
                                  key={dept.id}
                                  style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '8px',
                                    padding: '6px 8px',
                                    background: isAssigned ? 'var(--primary-light)' : 'var(--bg-card)',
                                    border: isAssigned ? '1px solid var(--primary)' : '1px solid var(--border-subtle)',
                                    borderRadius: 'var(--radius-sm)',
                                    cursor: 'pointer',
                                    fontSize: '0.82rem',
                                  }}
                                >
                                  <input
                                    type="checkbox"
                                    checked={isAssigned}
                                    onChange={(e) => {
                                      if (e.target.checked) {
                                        setFormDepartmentIds([...formDepartmentIds, dept.id]);
                                      } else {
                                        setFormDepartmentIds(formDepartmentIds.filter((id) => id !== dept.id));
                                      }
                                    }}
                                    style={{ width: '15px', height: '15px', accentColor: 'var(--primary)', flexShrink: 0 }}
                                  />
                                  <div style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontWeight: 600, color: 'var(--text-main)' }}>
                                    {dept.name}
                                  </div>
                                </label>
                              );
                            })}
                        </div>
                      </div>

                      {/* Individual Learners */}
                      <div>
                        <label className="form-label" style={{ fontSize: '0.85rem', fontWeight: 700, marginBottom: '6px' }}>
                          {_ts('individual_learners_a4fadc')}
                        </label>
                        <div
                          style={{
                            maxHeight: '180px',
                            overflowY: 'auto',
                            background: 'var(--bg-input)',
                            border: '1px solid var(--border-subtle)',
                            borderRadius: 'var(--radius-md)',
                            padding: '6px',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '4px',
                          }}
                        >
                          {peopleList
                            .filter((u) => {
                              const isStudent = u.roles?.some((r) => r.name === 'student' || r.name === 'learner') || u.activeRole === 'student';
                              if (!isStudent) return false;
                              if (!assignLearnerSearch.trim()) return true;
                              const q = assignLearnerSearch.toLowerCase();
                              return u.displayName.toLowerCase().includes(q) || u.email.toLowerCase().includes(q);
                            })
                            .slice(0, 20)
                            .map((u) => {
                              const isAssigned = formUserIds.includes(u.id);
                              return (
                                <label
                                  key={u.id}
                                  style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '8px',
                                    padding: '6px 8px',
                                    background: isAssigned ? 'var(--primary-light)' : 'var(--bg-card)',
                                    border: isAssigned ? '1px solid var(--primary)' : '1px solid var(--border-subtle)',
                                    borderRadius: 'var(--radius-sm)',
                                    cursor: 'pointer',
                                    fontSize: '0.82rem',
                                  }}
                                >
                                  <input
                                    type="checkbox"
                                    checked={isAssigned}
                                    onChange={(e) => {
                                      if (e.target.checked) {
                                        setFormUserIds([...formUserIds, u.id]);
                                      } else {
                                        setFormUserIds(formUserIds.filter((id) => id !== u.id));
                                      }
                                    }}
                                    style={{ width: '15px', height: '15px', accentColor: 'var(--primary)', flexShrink: 0 }}
                                  />
                                  <div style={{ minWidth: 0 }}>
                                    <div style={{ fontWeight: 600, color: 'var(--text-main)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                      {u.displayName}
                                    </div>
                                    <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
                                      {u.email}
                                    </div>
                                  </div>
                                </label>
                              );
                            })}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Modal Footer Controls - 4-Step Navigation */}
            <div
              className="modal-footer"
              style={{
                padding: '16px 28px',
                borderTop: '1px solid var(--border-subtle)',
                background: 'var(--bg-card)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '16px',
                flexShrink: 0,
                flexWrap: 'wrap',
                position: 'sticky',
                bottom: 0,
                zIndex: 10,
              }}
            >
              {/* Left: Back button & Step Progress */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                {builderStep > 1 && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => handleStepNavigation((builderStep - 1) as any)}
                    style={{ fontSize: '0.875rem', fontWeight: 600, padding: '7px 14px', display: 'flex', alignItems: 'center', gap: '4px' }}
                  >
                    <ChevronLeft size={16} /> {_ts('back_0557fa')}
                  </button>
                )}

                <div
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    padding: '4px 12px',
                    borderRadius: 'var(--radius-full)',
                    background: 'var(--bg-input)',
                    border: '1px solid var(--border-subtle)',
                    fontSize: '0.85rem',
                    fontWeight: 700,
                    color: 'var(--text-main)',
                  }}
                >
                  {_ts('step_48c7c4')} {builderStep} {_ts('of_3_3f11f2')}
                </div>

                {/* Inline Validation Alert if Next is Blocked */}
                {!isCurrentStepValid(builderStep) && (
                  <span
                    style={{
                      fontSize: '0.825rem',
                      color: 'var(--warning)',
                      fontWeight: 600,
                      display: 'flex',
                      alignItems: 'center',
                      gap: '4px',
                    }}
                  >
                    <AlertTriangle size={14} />
                    {getStepValidationMessage(builderStep)}
                  </span>
                )}
              </div>

              {/* Right: Cancel, Save as Draft, Next / Publish */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setIsBuilderOpen(false)}
                  style={{ fontSize: '0.875rem', padding: '7px 14px' }}
                >
                  {_ts('cancel_ea4788')}
                </button>

                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => handleSavePath('draft')}
                  style={{ fontSize: '0.875rem', fontWeight: 600, padding: '7px 14px' }}
                >
                  {_ts('save_as_draft_ca87ba')}
                </button>

                {builderStep < 3 ? (
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    disabled={!isCurrentStepValid(builderStep)}
                    onClick={() => handleStepNavigation((builderStep + 1) as any)}
                    title={getStepValidationMessage(builderStep) || 'Proceed to next step'}
                    style={{
                      fontSize: '0.875rem',
                      fontWeight: 700,
                      padding: '7px 18px',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px',
                      opacity: !isCurrentStepValid(builderStep) ? 0.6 : 1,
                      cursor: !isCurrentStepValid(builderStep) ? 'not-allowed' : 'pointer',
                    }}
                  >
                    {_ts('next_step_2bb4cb')} <ChevronRight size={16} />
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    disabled={!isAllRequiredValid}
                    onClick={() => handleSavePath('published')}
                    title={!isAllRequiredValid ? _ts('please_resolve_missing_requireme_887d10') : _ts('publish_learning_path_3f56fd')}
                    style={{
                      fontSize: '0.875rem',
                      fontWeight: 700,
                      padding: '7px 20px',
                      background: isAllRequiredValid ? 'var(--success)' : 'var(--text-muted)',
                      borderColor: isAllRequiredValid ? 'var(--success)' : 'var(--border-subtle)',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px',
                      cursor: !isAllRequiredValid ? 'not-allowed' : 'pointer',
                      opacity: !isAllRequiredValid ? 0.6 : 1,
                    }}
                  >
                    <CheckCircle2 size={16} /> {_ts('publish_learning_path_3f56fd')}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* VIEW ALL TEMPLATES MODAL */}
      {showAllTemplatesModal && (
        <div className="modal-overlay" onClick={() => setShowAllTemplatesModal(false)} style={{ zIndex: 120 }}>
          <div
            className="modal-card"
            style={{
              maxWidth: '860px',
              width: '90%',
              maxHeight: '85vh',
              overflow: 'hidden',
              display: 'flex',
              flexDirection: 'column',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="modal-header"
              style={{
                padding: '18px 24px',
                borderBottom: '1px solid var(--border-subtle)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <div>
                <h3 style={{ fontSize: '1.2rem', fontWeight: 800, margin: 0, color: 'var(--text-main)' }}>
                  {_ts('all_recommended_learning_path_te_c4c475')}
                </h3>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: '2px' }}>
                  {_ts('select_any_curriculum_template_t_7a5235')}
                </div>
              </div>
              <button
                type="button"
                className="btn-icon"
                onClick={() => setShowAllTemplatesModal(false)}
                aria-label={_ts('close_templates_modal_9c9257')}
              >
                <X size={20} />
              </button>
            </div>

            {/* Filter Tabs */}
            <div
              style={{
                display: 'flex',
                gap: '8px',
                padding: '12px 24px',
                background: 'var(--bg-input)',
                borderBottom: '1px solid var(--border-subtle)',
                flexWrap: 'wrap',
              }}
            >
              {[
                { type: 'corporate' as const, label: _ts('company_corporate_22d67b') },
                { type: 'higher_ed' as const, label: _ts('college_university_65b1b6') },
                { type: 'school' as const, label: _ts('school_k_12_30f647') },
                { type: 'training_institute' as const, label: _ts('training_institute_690119') },
              ].map((cat) => (
                <button
                  key={cat.type}
                  type="button"
                  onClick={() => setTemplateOrgType(cat.type)}
                  style={{
                    padding: '6px 14px',
                    borderRadius: 'var(--radius-full)',
                    fontSize: '0.825rem',
                    fontWeight: 600,
                    border: templateOrgType === cat.type ? '1px solid var(--primary)' : '1px solid var(--border-subtle)',
                    background: templateOrgType === cat.type ? 'var(--primary-light)' : 'var(--bg-card)',
                    color: templateOrgType === cat.type ? 'var(--primary)' : 'var(--text-secondary)',
                    cursor: 'pointer',
                  }}
                >
                  {cat.label} ({PATH_TEMPLATE_PRESETS.filter((p) => p.institutionType === cat.type).length})
                </button>
              ))}
            </div>

            {/* Templates Grid */}
            <div
              className="modal-body"
              style={{
                padding: '20px 24px',
                overflowY: 'auto',
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))',
                gap: '14px',
              }}
            >
              {relevantTemplates.map((tpl) => {
                const isSelected = selectedTemplateId === tpl.id;
                return (
                  <div
                    key={tpl.id}
                    style={{
                      padding: '16px',
                      background: isSelected ? 'var(--primary-light)' : 'var(--bg-card)',
                      border: isSelected ? '2px solid var(--primary)' : '1px solid var(--border-subtle)',
                      borderRadius: 'var(--radius-md)',
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'space-between',
                      gap: '10px',
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 700, fontSize: '0.95rem', color: isSelected ? 'var(--primary)' : 'var(--text-main)', marginBottom: '4px' }}>
                        {tpl.name}
                      </div>
                      <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginBottom: '8px' }}>
                        {tpl.category} {_ts('bull_8d0ebc')} {tpl.difficulty}
                      </div>
                      <p style={{ fontSize: '0.825rem', color: 'var(--text-secondary)', margin: 0, lineHeight: 1.45 }}>
                        {tpl.description}
                      </p>
                    </div>

                    <button
                      type="button"
                      className={`btn btn-xs ${isSelected ? 'btn-primary' : 'btn-secondary'}`}
                      onClick={() => {
                        handleApplyTemplate(tpl);
                        setShowAllTemplatesModal(false);
                      }}
                      style={{ width: '100%', fontWeight: 700 }}
                    >
                      {isSelected ? _ts('currently_applied_a36c05') : _ts('use_this_template_ac771d')}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Modal: Archive */}
      {isArchiveConfirmOpen && pathToAction && (
        <div className="modal-overlay" onClick={() => setIsArchiveConfirmOpen(false)}>
          <div
            className="modal-card"
            style={{ maxWidth: '440px', padding: '24px' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '14px', color: 'var(--warning)' }}>
              <Archive size={28} />
              <h3 style={{ margin: 0, fontSize: '1.2rem' }}>{_ts('archive_learning_path_2694da')}</h3>
            </div>
            <p className="text-secondary text-sm" style={{ marginBottom: '20px' }}>
              {_ts('are_you_sure_you_want_to_archive_17a717')} <strong>"{pathToAction.title}"</strong>{_ts('archived_paths_are_hidden_from_l_f5479a')}
            </p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setIsArchiveConfirmOpen(false)}
              >
                {_ts('cancel_ea4788')}
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleArchiveConfirm}
                style={{ background: 'var(--warning)', borderColor: 'var(--warning)' }}
              >
                {_ts('archive_path_ce19e6')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Modal: Delete */}
      {isDeleteConfirmOpen && pathToAction && (
        <div className="modal-overlay" onClick={() => setIsDeleteConfirmOpen(false)}>
          <div
            className="modal-card"
            style={{ maxWidth: '440px', padding: '24px' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '14px', color: 'var(--danger)' }}>
              <Trash2 size={28} />
              <h3 style={{ margin: 0, fontSize: '1.2rem' }}>{_ts('delete_learning_path_3ed50d')}</h3>
            </div>
            <p className="text-secondary text-sm" style={{ marginBottom: '20px' }}>
              {_ts('are_you_sure_you_want_to_permane_d93765')} <strong>"{pathToAction.title}"</strong>{_ts('this_will_remove_the_sequence_fr_f63b07')}
            </p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setIsDeleteConfirmOpen(false)}
              >
                {_ts('cancel_ea4788')}
              </button>
              <button
                type="button"
                className="btn btn-danger"
                onClick={handleDeleteConfirm}
              >
                {_ts('delete_path_0bf51a')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
