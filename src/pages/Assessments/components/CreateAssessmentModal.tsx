// ============================================================
// LMS - Create Quiz & Examination Builder Modal
// Supports:
// 1. Bulk Question Import (XLSX, CSV, structured DOCX, PDF)
// 2. AI Question Generation (Grounded from learning documents)
// 3. Manual Question Entry (Pedagogical custom authoring)
// Enforces 100-question assessment limit, duplicate skipping,
// missing-answer review flagging, and template downloads.
// ============================================================
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { ConfirmationModal } from '../../Courses/components/ConfirmationModal';
import {
  X, Sparkles, PenTool, Upload, FileText, CheckCircle2, AlertTriangle,
  ArrowRight, ArrowLeft, RefreshCw, Trash2, Copy, MoveUp, MoveDown,
  Eye, Check, Shield, Award, Clock, HelpCircle, ChevronRight, Layers, FileCheck,
  FileSpreadsheet, UploadCloud, Download, CheckSquare, Square, Search, Filter,
  AlertCircle, Edit3, Video, FileVideo, Play, Languages, Film, Volume2,
  Users, Mic, Camera, Monitor, Radio, Lock, Calendar, Scissors, ExternalLink
} from 'lucide-react';
import { GoogleMeetIcon } from '../../../components/GoogleMeet';
import { VideoCropModal } from '../../../components/video/VideoCropModal';
import {
  Assessment,
  Question,
  UploadedDocumentInfo,
  AssessmentDifficultySetting,
  AssessmentQuestionTypeSetting,
  ProctoringMode,
  ProctoringSettings,
  ProctoringPolicyLevel,
  VideoCropMetadata
} from '../../../types';
import { useCourseStore } from '../../../lib/courseStore';
import { extractDocumentContent } from '../../../lib/documentParser';
import {
  generateAssessmentQuestions,
  regenerateSingleQuestion,
  getActiveAIProviderInfo,
  GeneratedQuestionSchema,
  validateQuestionSchema,
  convertSchemaToQuestion
} from '../../../lib/aiAssessmentService';
import {
  processVideoForAssessment,
  validateVideoFile,
  checkAIServiceHealth,
  loadSampleVideoFile,
  VideoSegmentItem,
  VideoProcessResponse,
  AI_SERVICE_URL,
  getAiServiceUrl
} from '../../../lib/videoAssessmentService';
import {
  downloadExcelTemplate,
  downloadCsvTemplate,
  downloadReportCsv,
  parseXlsxQuestions,
  parseCsvQuestions,
  parseStructuredDocumentQuestions,
  BulkImportSummary,
  ParsedImportQuestion,
  ImportItemStatus,
  MAX_ASSESSMENT_QUESTIONS,
  normalizeQuestionText
} from '../../../lib/bulkImportService';
import { useAuthStore } from '../../../lib/store';
import { useSignatureStore } from '../../../lib/signatureStore';
import { apiClient } from '../../../lib/apiClient';
import { useTranslation } from 'react-i18next';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onAssessmentSaved: (assessment: Assessment, status: 'published' | 'draft') => Promise<{ success: boolean; error?: string }> | void;
  initialDraft?: Assessment | null;
  defaultCourseId?: string;
}

type CreationMode = 'bulk' | 'ai' | 'manual';
type WizardStep = 'mode_select' | 'ai_config' | 'manual_builder' | 'bulk_import' | 'review_edit' | 'summary_publish';

export const CreateAssessmentModal: React.FC<Props> = ({
  isOpen,
  onClose,
  onAssessmentSaved,
  initialDraft,
  defaultCourseId
}) => {
  const { t: _ts } = useTranslation('screens');
  const { user } = useAuthStore();
  const isFaculty = user?.activeRole === 'trainer' || user?.activeRole === 'instructor';
  const isLearner = user?.activeRole === 'student' || user?.activeRole === 'learner';
  const isAdmin = !isFaculty && !isLearner;

  const aiFileInputRef = useRef<HTMLInputElement>(null);
  const videoFileInputRef = useRef<HTMLInputElement>(null);
  const videoPlayerRef = useRef<HTMLVideoElement>(null);
  const bulkFileInputRef = useRef<HTMLInputElement>(null);

  // Wizard Navigation
  const [step, setStep] = useState<WizardStep>('mode_select');
  const [selectedMode, setSelectedMode] = useState<CreationMode>('bulk');

  // AI Source Selection: Document vs Video
  const [aiSourceType, setAiSourceType] = useState<'document' | 'video'>('document');

  // Assessment Settings
  const [title, setTitle] = useState(initialDraft?.title || '');
  const [courseId, setCourseId] = useState(
    initialDraft?.courseId || defaultCourseId || (isAdmin ? 'all' : useCourseStore.getState().courses[0]?.id || 'crs-001')
  );

  // Numeric Form States (Number + Raw String to support uninhibited typing, select-all, backspace, and cursor preservation)
  const initialTargetCount = initialDraft?.questionsData?.length || 10;
  const [targetQuestionCount, setTargetQuestionCount] = useState<number>(initialTargetCount);
  const [rawTargetQuestions, setRawTargetQuestions] = useState<string>(String(initialTargetCount));

  const initialDuration = initialDraft?.durationMinutes || initialDraft?.duration || 45;
  const [durationMinutes, setDurationMinutes] = useState<number>(initialDuration);
  const [rawDuration, setRawDuration] = useState<string>(String(initialDuration));

  const initialTotal = initialDraft?.totalMarks || 100;
  const [totalMarks, setTotalMarks] = useState<number>(initialTotal);
  const [rawTotalMarks, setRawTotalMarks] = useState<string>(String(initialTotal));

  const initialPass = initialDraft?.passingMarks || initialDraft?.passmark || 70;
  const [passingMarks, setPassingMarks] = useState<number>(initialPass);
  const [rawPassMarks, setRawPassMarks] = useState<string>(String(initialPass));

  const initialAttempts = initialDraft?.maxAttempts || 1;
  const [maxAttempts, setMaxAttempts] = useState<number>(initialAttempts);
  const [rawMaxAttempts, setRawMaxAttempts] = useState<string>(String(initialAttempts));

  const [numericErrors, setNumericErrors] = useState<{
    duration?: string;
    totalMarks?: string;
    passMarks?: string;
    maxAttempts?: string;
    targetQuestions?: string;
  }>({});

  const [instructions, setInstructions] = useState(initialDraft?.instructions || 'Read every question carefully. Ensure stable connectivity during the session.');

  // Availability, Completion & Rewards Configuration
  const { getDefaultSignatoryForUser, getApprovedSignatories, hasConfiguredSignature } = useSignatureStore();
  const creatorDefaultSig = getDefaultSignatoryForUser(user);
  const userHasSignature = hasConfiguredSignature(user);
  const approvedSignatories = getApprovedSignatories();

  const [availabilityStart, setAvailabilityStart] = useState<string>(
    initialDraft?.availabilityStart ? initialDraft.availabilityStart.slice(0, 16) : ''
  );
  const [availabilityEnd, setAvailabilityEnd] = useState<string>(
    initialDraft?.availabilityEnd ? initialDraft.availabilityEnd.slice(0, 16) : ''
  );
  const [completionPercentageRequired, setCompletionPercentageRequired] = useState<number | string>(
    initialDraft?.completionPercentageRequired ?? (initialDraft?.certificateConfig?.requiredCompletionPercentage ?? 100)
  );
  const [certificateEnabled, setCertificateEnabled] = useState<boolean>(
    initialDraft?.certificateConfig?.enabled ?? true
  );
  const [completionPoints, setCompletionPoints] = useState<number | string>(
    initialDraft?.completionPoints ?? (initialDraft?.certificateConfig?.completionPoints ?? 50)
  );
  const [publishedSuccessAssessment, setPublishedSuccessAssessment] = useState<Assessment | null>(null);
  const [certTemplateId, setCertTemplateId] = useState<'standard' | 'executive' | 'distinction' | 'technical'>(
    initialDraft?.certificateConfig?.templateId || 'distinction'
  );
  const [selectedSignatoryOption, setSelectedSignatoryOption] = useState<string>(
    initialDraft?.certificateConfig?.authorizedSignerName ? 'custom' : 'creator'
  );
  const [certSignerName, setCertSignerName] = useState<string>(
    initialDraft?.certificateConfig?.authorizedSignerName || creatorDefaultSig.name || 'Authorized Signatory'
  );
  const [certSignerTitle, setCertSignerTitle] = useState<string>(
    initialDraft?.certificateConfig?.authorizedSignerTitle || creatorDefaultSig.designation || 'Lead Evaluator & Department Chair'
  );
  const [certSignerImage, setCertSignerImage] = useState<string>(
    initialDraft?.certificateConfig?.authorizedSignatureImage || creatorDefaultSig.signatureImage || ''
  );
  // Hybrid Proctoring Protocol Configuration
  const [proctoringMode, setProctoringMode] = useState<ProctoringMode>(
    initialDraft?.proctoringMode || (initialDraft?.proctoringRequired === false ? 'none' : 'combined')
  );
  const [proctoringRequired, setProctoringRequired] = useState<boolean>(
    initialDraft?.proctoringRequired ?? (initialDraft?.proctoringMode ? initialDraft.proctoringMode !== 'none' : true)
  );
  const [jitsiRoomId, setJitsiRoomId] = useState<string>(
    (initialDraft as any)?.googleMeetUrl || initialDraft?.jitsiRoomId || ''
  );
  const [copyMeetNotice, setCopyMeetNotice] = useState<boolean>(false);

  const handleGenerateMeetLink = () => {
    const letters = 'abcdefghijklmnopqrstuvwxyz';
    const r = (len: number) => Array.from({ length: len }, () => letters[Math.floor(Math.random() * letters.length)]).join('');
    const code = `${r(3)}-${r(4)}-${r(3)}`;
    const url = `https://meet.google.com/${code}`;
    setJitsiRoomId(url);
    return url;
  };

  useEffect(() => {
    if (
      (proctoringMode === 'manual' || proctoringMode === 'combined') &&
      (!jitsiRoomId || jitsiRoomId.startsWith('vl-exam-'))
    ) {
      handleGenerateMeetLink();
    }
  }, [proctoringMode]);
  const [proctoringSettings, setProctoringSettings] = useState<ProctoringSettings>(
    initialDraft?.proctoringSettings || {
      camera: true,
      mic: true,
      screenShare: false,
      faceDetection: true,
      noiseDetection: true,
      tabSwitchDetection: true,
    }
  );
  // Configurable Auto-Proctoring Warning Interval (default: 120s / 2 minutes)
  const [warningIntervalSeconds, setWarningIntervalSeconds] = useState<number>(() => {
    if (initialDraft?.warningIntervalSeconds !== undefined) {
      return Number(initialDraft.warningIntervalSeconds);
    }
    if (initialDraft?.proctoringSettings?.warningIntervalSeconds !== undefined) {
      return Number(initialDraft.proctoringSettings.warningIntervalSeconds);
    }
    return 120;
  });
  const [isCustomInterval, setIsCustomInterval] = useState<boolean>(() => {
    const current = initialDraft?.warningIntervalSeconds ?? initialDraft?.proctoringSettings?.warningIntervalSeconds ?? 120;
    return ![30, 60, 120, 180, 300, 600].includes(Number(current));
  });
  const [customIntervalValue, setCustomIntervalValue] = useState<number>(() => {
    const current = initialDraft?.warningIntervalSeconds ?? initialDraft?.proctoringSettings?.warningIntervalSeconds ?? 120;
    return Number(current) % 60 === 0 ? Number(current) / 60 : Number(current);
  });
  const [customIntervalUnit, setCustomIntervalUnit] = useState<'minutes' | 'seconds'>(() => {
    const current = initialDraft?.warningIntervalSeconds ?? initialDraft?.proctoringSettings?.warningIntervalSeconds ?? 120;
    return Number(current) % 60 === 0 ? 'minutes' : 'seconds';
  });
  const [proctoringPolicyLevel, setProctoringPolicyLevel] = useState<ProctoringPolicyLevel>(
    initialDraft?.proctoringPolicyLevel || 'monitored'
  );
  const [aiGradingEnabled, setAiGradingEnabled] = useState(initialDraft?.aiGradingEnabled ?? true);

  // AI Document Upload & AI State
  const [uploadedDoc, setUploadedDoc] = useState<UploadedDocumentInfo | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadStageText, setUploadStageText] = useState('');
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);

  // Video AI Upload & Processing State
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoPreviewUrl, setVideoPreviewUrl] = useState<string | null>(null);
  const [videoDuration, setVideoDuration] = useState<number>(0);
  const [videoLanguage, setVideoLanguage] = useState<'auto' | 'en' | 'te'>('auto');
  const [videoTranscript, setVideoTranscript] = useState<string>('');
  const [videoSummary, setVideoSummary] = useState<string>('');
  const [videoSegments, setVideoSegments] = useState<VideoSegmentItem[]>([]);
  const [isVideoProcessing, setIsVideoProcessing] = useState<boolean>(false);
  const [videoStageText, setVideoStageText] = useState<string>('');
  const [videoProgress, setVideoProgress] = useState<number>(0);
  const [videoError, setVideoError] = useState<string | null>(null);
  const [isVideoTranscriptModalOpen, setIsVideoTranscriptModalOpen] = useState<boolean>(false);
  const [isVideoCropModalOpen, setIsVideoCropModalOpen] = useState<boolean>(false);
  const [videoCropMetadata, setVideoCropMetadata] = useState<VideoCropMetadata | null>(null);
  const [aiBackendStatus, setAiBackendStatus] = useState<{
    available: boolean;
    ffmpeg: boolean;
    whisper: boolean;
    ollama: boolean;
    message: string;
    errorDetail?: string;
  } | null>(null);
  const [isPinging, setIsPinging] = useState<boolean>(false);
  const [transcriptSearch, setTranscriptSearch] = useState<string>('');
  const [videoS3Url, setVideoS3Url] = useState<string | null>(null);
  const [isPersisting, setIsPersisting] = useState<boolean>(false);
  const [persistError, setPersistError] = useState<string | null>(null);

  // AI Configuration State
  const [aiDifficulty, setAiDifficulty] = useState<AssessmentDifficultySetting>('mixed');
  const [aiQuestionCount, setAiQuestionCount] = useState<number>(10);
  const [customCountInput, setCustomCountInput] = useState<string>('');
  const [isCustomCount, setIsCustomCount] = useState(false);
  const [selectedQuestionTypes, setSelectedQuestionTypes] = useState<AssessmentQuestionTypeSetting[]>([
    'single_choice',
    'multiple_choice',
    'true_false',
    'short_answer'
  ]);
  const [isGenerating, setIsGenerating] = useState(false);
  const [generationStage, setGenerationStage] = useState('');
  const [generationError, setGenerationError] = useState<string | null>(null);
  const [aiProviderInfo, setAiProviderInfo] = useState(getActiveAIProviderInfo());

  // Bulk Import State
  const [bulkFile, setBulkFile] = useState<File | null>(null);
  const [isBulkParsing, setIsBulkParsing] = useState(false);
  const [bulkProgressText, setBulkProgressText] = useState('');
  const [bulkSummary, setBulkSummary] = useState<BulkImportSummary | null>(null);
  const [bulkError, setBulkError] = useState<string | null>(null);
  const [bulkSelectedIds, setBulkSelectedIds] = useState<Set<string>>(new Set());
  const [bulkStatusFilter, setBulkStatusFilter] = useState<'all' | 'valid' | 'needs_review' | 'duplicate' | 'invalid'>('all');
  const [bulkTypeFilter, setBulkTypeFilter] = useState<string>('all');
  const [bulkDiffFilter, setBulkDiffFilter] = useState<string>('all');
  const [bulkSearchQuery, setBulkSearchQuery] = useState<string>('');
  const [bulkCustomSelectCount, setBulkCustomSelectCount] = useState<string>('');
  const [bulkEditingItem, setBulkEditingItem] = useState<ParsedImportQuestion | null>(null);

  // Assessment Questions List
  const [questions, setQuestions] = useState<GeneratedQuestionSchema[]>([]);
  const [questionToDelete, setQuestionToDelete] = useState<GeneratedQuestionSchema | null>(null);
  const [editingQId, setEditingQId] = useState<string | null>(null);
  const [regeneratingQId, setRegeneratingQId] = useState<string | null>(null);

  // Manual Question Authoring State
  const [mType, setMType] = useState<AssessmentQuestionTypeSetting>('single_choice');
  const [mPrompt, setMPrompt] = useState('');
  const [mDifficulty, setMDifficulty] = useState<'easy' | 'medium' | 'hard'>('medium');
  const [mPoints, setMPoints] = useState(10);
  const [mTopic, setMTopic] = useState('');
  const [mExplanation, setMExplanation] = useState('');
  const [mRubric, setMRubric] = useState('');
  const [mCorrectAnswer, setMCorrectAnswer] = useState('');
  const [mOptions, setMOptions] = useState<{ id: string; text: string; isCorrect: boolean }[]>([
    { id: 'opt-1', text: '', isCorrect: true },
    { id: 'opt-2', text: '', isCorrect: false },
    { id: 'opt-3', text: '', isCorrect: false },
    { id: 'opt-4', text: '', isCorrect: false }
  ]);
  const [manualFormError, setManualFormError] = useState<string | null>(null);

  // Learner Assessment Simulation Preview Modal
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);

  // Initial load when editing a draft
  useEffect(() => {
    if (initialDraft) {
      setTitle(initialDraft.title);
      setCourseId(initialDraft.courseId || defaultCourseId || (isAdmin ? 'all' : useCourseStore.getState().courses[0]?.id || 'crs-001'));
      const dur = initialDraft.durationMinutes || initialDraft.duration || 45;
      setDurationMinutes(dur);
      setRawDuration(String(dur));
      const tot = initialDraft.totalMarks || 100;
      setTotalMarks(tot);
      setRawTotalMarks(String(tot));
      const pass = initialDraft.passingMarks || initialDraft.passmark || 70;
      setPassingMarks(pass);
      setRawPassMarks(String(pass));
      const att = initialDraft.maxAttempts || 1;
      setMaxAttempts(att);
      setRawMaxAttempts(String(att));
      setProctoringRequired(initialDraft.proctoringRequired ?? true);
      setProctoringMode(initialDraft.proctoringMode || (initialDraft.proctoringRequired === false ? 'none' : 'combined'));
      setJitsiRoomId((initialDraft as any).googleMeetUrl || initialDraft.jitsiRoomId || '');
      if (initialDraft.proctoringSettings) setProctoringSettings(initialDraft.proctoringSettings);
      setProctoringPolicyLevel(initialDraft.proctoringPolicyLevel || 'monitored');
      setAiGradingEnabled(initialDraft.aiGradingEnabled ?? true);
      if (initialDraft.instructions) setInstructions(initialDraft.instructions);

      if (initialDraft.questionsData && initialDraft.questionsData.length > 0) {
        const converted: GeneratedQuestionSchema[] = initialDraft.questionsData.map((q) => ({
          id: q.id,
          type: (['single_choice', 'multiple_choice', 'true_false', 'short_answer', 'essay'].includes(q.type)
            ? q.type
            : 'single_choice') as AssessmentQuestionTypeSetting,
          prompt: q.prompt,
          options: q.options?.map((o) => ({ id: o.id, text: o.text, isCorrect: o.isCorrect })),
          correctAnswer: q.correctAnswer,
          explanation: q.explanation || '',
          rubric: q.rubric,
          points: q.points || 5,
          difficulty: q.difficulty || 'medium',
          topic: q.topic || q.tags?.[0]
        }));
        setQuestions(converted);
        setTargetQuestionCount(converted.length);
        setRawTargetQuestions(String(converted.length));
        setStep('review_edit');
      }
    }
  }, [initialDraft]);

  // Interactive Local Python AI service ping handler
  const handleTestPing = useCallback(async () => {
    if (isPinging) return;
    setIsPinging(true);
    try {
      const status = await checkAIServiceHealth();
      setAiBackendStatus(status);
    } catch (err: any) {
      setAiBackendStatus({
        available: false,
        ffmpeg: false,
        whisper: false,
        ollama: false,
        message: err?.message || 'Failed to ping AI service'
      });
    } finally {
      setIsPinging(false);
    }
  }, [isPinging]);

  // Check Local Python AI backend health on mount
  useEffect(() => {
    checkAIServiceHealth().then((status) => {
      setAiBackendStatus(status);
    }).catch((err: any) => {
      setAiBackendStatus({
        available: false,
        ffmpeg: false,
        whisper: false,
        ollama: false,
        message: err?.message || 'Could not connect to local AI service.'
      });
    });
  }, []);

  // Cleanup video object URL on unmount or URL replacement
  useEffect(() => {
    return () => {
      if (videoPreviewUrl) {
        URL.revokeObjectURL(videoPreviewUrl);
      }
    };
  }, [videoPreviewUrl]);

  if (!isOpen) return null;

  // Remaining capacity calculation
  const remainingCapacity = Math.max(0, MAX_ASSESSMENT_QUESTIONS - questions.length);

  // Calculate sum of question marks
  const sumOfQuestionMarks = questions.reduce((acc, q) => acc + (q.points || 0), 0);
  const marksMismatch = questions.length > 0 && sumOfQuestionMarks !== totalMarks;

  // Toggle question types for AI generation
  const toggleQuestionType = (type: AssessmentQuestionTypeSetting) => {
    if (selectedQuestionTypes.includes(type)) {
      if (selectedQuestionTypes.length === 1) return;
      setSelectedQuestionTypes(selectedQuestionTypes.filter((t) => t !== type));
    } else {
      setSelectedQuestionTypes([...selectedQuestionTypes, type]);
    }
  };

  // ==============================================================
  // BULK IMPORT FILE PROCESSING
  // ==============================================================
  const handleBulkFileSelected = async (file?: File) => {
    if (!file) return;
    setBulkError(null);
    setBulkFile(file);
    setIsBulkParsing(true);
    setBulkProgressText(`Analyzing ${file.name} (${(file.size / 1024).toFixed(1)} KB)...`);

    try {
      const fileNameLower = file.name.toLowerCase();
      // Set of existing normalized question texts in current assessment to detect duplicates
      const existingNormalized = new Set<string>(questions.map((q) => normalizeQuestionText(q.prompt)));

      let summary: BulkImportSummary;

      if (fileNameLower.endsWith('.xlsx') || fileNameLower.endsWith('.xls')) {
        setBulkProgressText('Reading Excel spreadsheet worksheets...');
        summary = await parseXlsxQuestions(file, existingNormalized);
      } else if (fileNameLower.endsWith('.csv')) {
        setBulkProgressText('Parsing CSV records and validating columns...');
        summary = await parseCsvQuestions(file, existingNormalized);
      } else if (fileNameLower.endsWith('.docx')) {
        setBulkProgressText('Extracting structured questions from Word DOCX...');
        summary = await parseStructuredDocumentQuestions(file, existingNormalized);
      } else {
        throw new Error(`Unsupported format "${file.name}". Supported formats: XLSX, CSV, and DOCX.`);
      }

      setBulkSummary(summary);
      setIsBulkParsing(false);

      // Default selection: select all valid items up to remaining capacity
      const validIds = new Set<string>();
      for (const item of summary.items) {
        if ((item.status === 'valid' || item.status === 'needs_review') && validIds.size < remainingCapacity) {
          validIds.add(item.id);
        }
      }
      setBulkSelectedIds(validIds);

      // Auto-suggest title if blank
      if (!title.trim()) {
        const base = file.name.replace(/\.[^/.]+$/, '').replace(/[-_]/g, ' ');
        setTitle(`${base.charAt(0).toUpperCase() + base.slice(1)} Assessment`);
      }
    } catch (err: any) {
      setBulkError(err?.message || 'Failed to process file.');
      setIsBulkParsing(false);
    }
  };

  // Select / Deselect All Valid Bulk Questions
  const handleSelectAllValidBulk = () => {
    if (!bulkSummary) return;
    const newSelected = new Set<string>();
    for (const item of bulkSummary.items) {
      if ((item.status === 'valid' || item.status === 'needs_review') && newSelected.size < remainingCapacity) {
        newSelected.add(item.id);
      }
    }
    setBulkSelectedIds(newSelected);
  };

  const handleDeselectAllBulk = () => {
    setBulkSelectedIds(new Set());
  };

  // Select first N questions
  const handleApplyCustomBulkCount = () => {
    if (!bulkSummary) return;
    const count = parseInt(bulkCustomSelectCount);
    if (isNaN(count) || count < 1) return;

    const limit = Math.min(count, remainingCapacity);
    const newSelected = new Set<string>();
    for (const item of bulkSummary.items) {
      if ((item.status === 'valid' || item.status === 'needs_review') && newSelected.size < limit) {
        newSelected.add(item.id);
      }
    }
    setBulkSelectedIds(newSelected);
  };

  // Toggle single item selection
  const handleToggleBulkItem = (id: string) => {
    const updated = new Set(bulkSelectedIds);
    if (updated.has(id)) {
      updated.delete(id);
    } else {
      if (updated.size >= remainingCapacity) {
        alert(`Cannot select more questions. The assessment limit is ${MAX_ASSESSMENT_QUESTIONS} questions. Current assessment has ${questions.length} questions.`);
        return;
      }
      updated.add(id);
    }
    setBulkSelectedIds(updated);
  };

  // Finalize Import of Selected Questions into Assessment
  const handleImportSelectedQuestions = () => {
    if (!bulkSummary) return;
    if (bulkSelectedIds.size === 0) {
      alert('Please select at least one question to import.');
      return;
    }

    if (questions.length + bulkSelectedIds.size > MAX_ASSESSMENT_QUESTIONS) {
      alert(`Cannot import ${bulkSelectedIds.size} questions. Maximum limit is ${MAX_ASSESSMENT_QUESTIONS} questions.`);
      return;
    }

    const selectedQuestions: GeneratedQuestionSchema[] = [];
    bulkSummary.items.forEach((item) => {
      if (bulkSelectedIds.has(item.id)) {
        selectedQuestions.push(item.question);
      }
    });

    const newQuestionsList = [...questions, ...selectedQuestions];
    setQuestions(newQuestionsList);

    // Auto-update total marks and preserve configured pass marks
    const newTotalMarks = newQuestionsList.reduce((sum, q) => sum + (q.points || 0), 0);
    if (newTotalMarks > 0) {
      setTotalMarks(newTotalMarks);
      setRawTotalMarks(String(newTotalMarks));
      const curPass = parseInt(rawPassMarks, 10) || passingMarks;
      const validPass = (curPass >= 1 && curPass <= newTotalMarks)
        ? curPass
        : Math.min(newTotalMarks, Math.max(1, Math.round(newTotalMarks * 0.7)));
      setPassingMarks(validPass);
      setRawPassMarks(String(validPass));
    }

    setStep('review_edit');
  };

  // Download Reports
  const handleDownloadDuplicateReport = () => {
    if (!bulkSummary) return;
    const duplicates = bulkSummary.items.filter((it) => it.isDuplicate);
    const rows = duplicates.map((d) => [
      d.rowNumber,
      d.question.prompt,
      d.question.type,
      d.duplicateReason || 'Duplicate question text detected.'
    ]);
    downloadReportCsv(
      `${bulkSummary.fileName.replace(/\.[^/.]+$/, '')}_Duplicate_Report.csv`,
      ['Row_Number', 'Question_Text', 'Question_Type', 'Skip_Reason'],
      rows
    );
  };

  const handleDownloadErrorReport = () => {
    if (!bulkSummary) return;
    const invalidItems = bulkSummary.items.filter((it) => it.status === 'invalid' || it.status === 'needs_review');
    const rows = invalidItems.map((it) => [
      it.rowNumber,
      it.question.prompt,
      it.question.type,
      it.status,
      it.issues.join('; ')
    ]);
    downloadReportCsv(
      `${bulkSummary.fileName.replace(/\.[^/.]+$/, '')}_Error_Report.csv`,
      ['Row_Number', 'Question_Text', 'Question_Type', 'Status', 'Issues'],
      rows
    );
  };

  // Save changes from inline bulk item editor
  const handleSaveBulkEditingItem = () => {
    if (!bulkEditingItem || !bulkSummary) return;

    // Check if missing answer resolved
    let hasMissing = false;
    const q = bulkEditingItem.question;
    if (q.type === 'single_choice' || q.type === 'true_false') {
      const correctCount = q.options?.filter((o) => o.isCorrect).length || 0;
      if (correctCount !== 1) hasMissing = true;
    } else if (q.type === 'multiple_choice') {
      const correctCount = q.options?.filter((o) => o.isCorrect).length || 0;
      if (correctCount < 1) hasMissing = true;
    } else if (q.type === 'short_answer') {
      if (!q.correctAnswer?.trim()) hasMissing = true;
    }

    const updatedStatus: ImportItemStatus = hasMissing ? 'needs_review' : 'valid';
    const updatedIssues = hasMissing
      ? ['Missing correct answer designation. Please designate the correct option.']
      : [];

    const updatedItems = bulkSummary.items.map((it) =>
      it.id === bulkEditingItem.id
        ? {
            ...it,
            question: q,
            status: updatedStatus,
            hasMissingAnswer: hasMissing,
            issues: updatedIssues
          }
        : it
    );

    // Recompute counts
    let vCount = 0;
    let nrCount = 0;
    let dCount = 0;
    let iCount = 0;
    updatedItems.forEach((it) => {
      if (it.status === 'valid') vCount++;
      else if (it.status === 'needs_review') nrCount++;
      else if (it.status === 'duplicate') dCount++;
      else if (it.status === 'invalid') iCount++;
    });

    setBulkSummary({
      ...bulkSummary,
      validCount: vCount,
      needsReviewCount: nrCount,
      duplicateCount: dCount,
      invalidCount: iCount,
      items: updatedItems
    });

    setBulkEditingItem(null);
  };

  // ==============================================================
  // AI DOCUMENT UPLOAD & GENERATION
  // ==============================================================
  const handleAiFileChange = async (file?: File) => {
    if (!file) return;
    setUploadError(null);
    setIsUploading(true);
    setUploadProgress(5);
    setUploadStageText('Validating document format and security...');

    try {
      const result = await extractDocumentContent(file, (progress, stage, msg) => {
        setUploadProgress(progress);
        setUploadStageText(msg);
      });

      if (!result.success || !result.docInfo) {
        setUploadError(result.error || 'Failed to extract text from document.');
        setIsUploading(false);
        return;
      }

      // Persist document binary directly to AWS S3 storage
      try {
        setUploadStageText('Persisting document to AWS S3 bucket...');
        const formData = new FormData();
        formData.append('file', file);
        const uploadRes = await apiClient.upload<{ url: string; s3Key: string }>('/assessments/upload-media', formData);
        if (uploadRes?.data?.url) {
          result.docInfo.url = uploadRes.data.url;
          (result.docInfo as any).s3Key = uploadRes.data.s3Key;
        }
      } catch (uploadErr) {
        console.warn('Document AWS S3 upload warning (continuing with local text):', uploadErr);
      }

      setUploadedDoc(result.docInfo);
      setIsUploading(false);
      setUploadProgress(100);

      if (!title.trim()) {
        const cleanName = file.name.replace(/\.[^/.]+$/, '').replace(/[-_]/g, ' ');
        const capitalized = cleanName.charAt(0).toUpperCase() + cleanName.slice(1);
        setTitle(`${capitalized} Assessment`);
      }
    } catch (err: any) {
      setUploadError(err?.message || 'Error parsing document.');
      setIsUploading(false);
    }
  };

  const handleGenerateQuestions = async () => {
    if (!uploadedDoc) {
      setGenerationError('Please upload a valid document first.');
      return;
    }

    const count = isCustomCount ? parseInt(customCountInput) || 10 : aiQuestionCount;
    if (count < 1 || count > MAX_ASSESSMENT_QUESTIONS) {
      setGenerationError(`Question count must be between 1 and ${MAX_ASSESSMENT_QUESTIONS}.`);
      return;
    }

    if (questions.length + count > MAX_ASSESSMENT_QUESTIONS) {
      setGenerationError(`Cannot generate ${count} questions. Current assessment has ${questions.length} questions, and maximum capacity is ${MAX_ASSESSMENT_QUESTIONS}.`);
      return;
    }

    if (selectedQuestionTypes.length === 0) {
      setGenerationError('Select at least one question type.');
      return;
    }

    setIsGenerating(true);
    setGenerationError(null);
    setGenerationStage('Connecting to AI service and grounding curriculum context...');

    try {
      const res = await generateAssessmentQuestions({
        documentName: uploadedDoc.name,
        documentText: uploadedDoc.text || '',
        difficulty: aiDifficulty,
        questionCount: count,
        questionTypes: selectedQuestionTypes,
        title,
        courseId
      });

      if (!res.success || !res.questions || res.questions.length === 0) {
        setGenerationError(res.error || 'AI generation failed. Please try again.');
        setIsGenerating(false);
        return;
      }

      // Set verified questions matching exact requested count
      const merged = res.questions;
      setQuestions(merged);

      const totalPoints = merged.reduce((sum, q) => sum + (q.points || 0), 0);
      if (totalPoints > 0) {
        setTotalMarks(totalPoints);
        setRawTotalMarks(String(totalPoints));
        const curPass = parseInt(rawPassMarks, 10) || passingMarks;
        const validPass = (curPass >= 1 && curPass <= totalPoints)
          ? curPass
          : Math.min(totalPoints, Math.max(1, Math.round(totalPoints * 0.7)));
        setPassingMarks(validPass);
        setRawPassMarks(String(validPass));
      }

      setIsGenerating(false);
      setStep('review_edit');
    } catch (err: any) {
      setGenerationError(err?.message || 'Failed to generate questions with AI.');
      setIsGenerating(false);
    }
  };

  const handleRegenerateQuestion = async (q: GeneratedQuestionSchema) => {
    if (!uploadedDoc) return;
    setRegeneratingQId(q.id);
    try {
      const updated = await regenerateSingleQuestion({
        documentText: uploadedDoc.text || '',
        existingQuestion: q,
        type: q.type,
        difficulty: q.difficulty,
        points: q.points
      });
      setQuestions((prev) => prev.map((item) => (item.id === q.id ? updated : item)));
    } catch (err) {
      console.error('Failed to regenerate single question:', err);
    } finally {
      setRegeneratingQId(null);
    }
  };

  // ==============================================================
  // VIDEO AI PROCESSING PIPELINE HANDLERS
  // ==============================================================
  const handleVideoFileChange = (file?: File) => {
    if (!file) return;
    setVideoError(null);
    setVideoCropMetadata(null);
    const validation = validateVideoFile(file);
    if (!validation.valid) {
      setVideoError(validation.error || 'Invalid video file.');
      return;
    }

    if (videoPreviewUrl) {
      URL.revokeObjectURL(videoPreviewUrl);
    }

    const url = URL.createObjectURL(file);
    setVideoPreviewUrl(url);
    setVideoFile(file);
    setVideoTranscript('');
    setVideoSegments([]);

    if (!title.trim()) {
      const cleanName = file.name.replace(/\.[^/.]+$/, '').replace(/[-_]/g, ' ');
      const capitalized = cleanName.charAt(0).toUpperCase() + cleanName.slice(1);
      setTitle(`${capitalized} Video Assessment`);
    }
  };

  const handleApplyVideoCrop = (result: {
    file?: File;
    blobUrl: string;
    durationSeconds: number;
    cropMetadata: VideoCropMetadata;
  }) => {
    if (result.file) {
      setVideoFile(result.file);
    }
    setVideoCropMetadata(result.cropMetadata);
    setVideoPreviewUrl(result.blobUrl);
    if (result.durationSeconds > 0) {
      setVideoDuration(result.durationSeconds);
    }
    setIsVideoCropModalOpen(false);
  };

  const handleLoadSampleVideo = async () => {
    try {
      setVideoError(null);
      setIsVideoProcessing(true);
      setVideoStageText('Loading sample learning video...');
      setVideoProgress(15);
      const file = await loadSampleVideoFile();
      setIsVideoProcessing(false);
      handleVideoFileChange(file);
    } catch (err: any) {
      setIsVideoProcessing(false);
      setVideoError(err?.message || 'Failed to load sample video.');
    }
  };

  const handleRemoveVideo = () => {
    if (videoPreviewUrl) {
      URL.revokeObjectURL(videoPreviewUrl);
    }
    setVideoFile(null);
    setVideoCropMetadata(null);
    setVideoPreviewUrl(null);
    setVideoDuration(0);
    setVideoTranscript('');
    setVideoSegments([]);
    setVideoError(null);
    if (videoFileInputRef.current) {
      videoFileInputRef.current.value = '';
    }
  };

  const handleGenerateFromVideo = async () => {
    if (!videoFile) {
      setVideoError('Please upload or select a learning video first.');
      return;
    }

    const count = isCustomCount ? parseInt(customCountInput) || 10 : aiQuestionCount;
    if (count < 1 || count > MAX_ASSESSMENT_QUESTIONS) {
      setVideoError(`Question count must be between 1 and ${MAX_ASSESSMENT_QUESTIONS}.`);
      return;
    }

    if (questions.length + count > MAX_ASSESSMENT_QUESTIONS) {
      setVideoError(`Cannot generate ${count} questions. Current assessment has ${questions.length} questions, and maximum capacity is ${MAX_ASSESSMENT_QUESTIONS}.`);
      return;
    }

    if (selectedQuestionTypes.length === 0) {
      setVideoError('Select at least one question type.');
      return;
    }

    setIsVideoProcessing(true);
    setVideoError(null);
    setVideoProgress(5);
    setVideoStageText('Uploading video to local AI transcription pipeline...');

    try {
      const res = await processVideoForAssessment({
        file: videoFile,
        questionCount: count,
        difficulty: aiDifficulty,
        questionTypes: selectedQuestionTypes,
        language: videoLanguage,
        onProgress: (stage, percent) => {
          setVideoStageText(stage);
          setVideoProgress(percent);
        }
      });

      if (!res.success || !res.questions || res.questions.length === 0) {
        setVideoError(res.error || 'Video AI question generation failed.');
        setIsVideoProcessing(false);
        return;
      }

      setVideoSummary(res.summary || '');
      setVideoTranscript(res.transcript);
      setVideoSegments(res.segments || []);

      // Persist video to secure AWS S3 storage
      try {
        setVideoStageText('Uploading video to secure AWS S3 bucket...');
        const formData = new FormData();
        formData.append('file', videoFile);
        const uploadRes = await apiClient.upload<{ url: string; s3Key: string }>('/assessments/upload-media', formData);
        if (uploadRes?.data?.url) {
          setVideoS3Url(uploadRes.data.url);
        }
      } catch (s3Err) {
        console.warn('Video AWS S3 upload warning:', s3Err);
      }

      // Set verified questions matching exact requested count
      const merged = res.questions;
      setQuestions(merged);

      const totalPoints = merged.reduce((sum, q) => sum + (q.points || 0), 0);
      if (totalPoints > 0) {
        setTotalMarks(totalPoints);
        setRawTotalMarks(String(totalPoints));
        const curPass = parseInt(rawPassMarks, 10) || passingMarks;
        const validPass = (curPass >= 1 && curPass <= totalPoints)
          ? curPass
          : Math.min(totalPoints, Math.max(1, Math.round(totalPoints * 0.7)));
        setPassingMarks(validPass);
        setRawPassMarks(String(validPass));
      }

      setIsVideoProcessing(false);
      setStep('review_edit');
    } catch (err: any) {
      setVideoError(err?.message || 'Error processing video.');
      setIsVideoProcessing(false);
    }
  };

  // ==============================================================
  // QUESTION LIST ACTIONS
  // ==============================================================
  const confirmDeleteQuestion = () => {
    if (!questionToDelete) return;
    setQuestions((prev) => prev.filter((q) => q.id !== questionToDelete.id));
    setQuestionToDelete(null);
  };

  const handleDuplicateQuestion = (q: GeneratedQuestionSchema) => {
    if (questions.length >= MAX_ASSESSMENT_QUESTIONS) {
      alert(`Cannot duplicate question. Assessment limit of ${MAX_ASSESSMENT_QUESTIONS} questions reached.`);
      return;
    }

    const duplicated: GeneratedQuestionSchema = {
      ...q,
      id: `q-dup-${Date.now()}`,
      prompt: `${q.prompt} (Copy)`,
      options: q.options?.map((o) => ({ ...o, id: `opt-dup-${Date.now()}-${Math.random().toString(36).substring(2, 6)}` }))
    };
    const index = questions.findIndex((item) => item.id === q.id);
    const updated = [...questions];
    updated.splice(index + 1, 0, duplicated);
    setQuestions(updated);
  };

  const handleMoveQuestion = (index: number, direction: 'up' | 'down') => {
    if (direction === 'up' && index === 0) return;
    if (direction === 'down' && index === questions.length - 1) return;
    const targetIdx = direction === 'up' ? index - 1 : index + 1;
    const updated = [...questions];
    const temp = updated[index];
    updated[index] = updated[targetIdx];
    updated[targetIdx] = temp;
    setQuestions(updated);
  };

  // Add Manually Authored Question
  const handleAddManualQuestion = (e: React.FormEvent) => {
    e.preventDefault();
    setManualFormError(null);

    if (questions.length >= MAX_ASSESSMENT_QUESTIONS) {
      setManualFormError(`Assessment has reached the maximum allowed limit of ${MAX_ASSESSMENT_QUESTIONS} questions.`);
      return;
    }

    if (!mPrompt.trim()) {
      setManualFormError('Question prompt cannot be empty.');
      return;
    }

    if (mPoints <= 0) {
      setManualFormError('Marks must be greater than zero.');
      return;
    }

    let finalOptions: { id: string; text: string; isCorrect: boolean }[] | undefined = undefined;

    if (mType === 'single_choice') {
      const validOpts = mOptions.filter((o) => o.text.trim().length > 0);
      if (validOpts.length < 2) {
        setManualFormError('Single Choice (MCQ) requires at least 2 non-empty options.');
        return;
      }
      const correctOpts = validOpts.filter((o) => o.isCorrect);
      if (correctOpts.length !== 1) {
        setManualFormError('Select exactly one correct option for Multiple Choice.');
        return;
      }
      finalOptions = validOpts;
    } else if (mType === 'multiple_choice') {
      const validOpts = mOptions.filter((o) => o.text.trim().length > 0);
      if (validOpts.length < 3) {
        setManualFormError('Multiple Select requires at least 3 options.');
        return;
      }
      const correctOpts = validOpts.filter((o) => o.isCorrect);
      if (correctOpts.length < 1) {
        setManualFormError('Select at least one correct option.');
        return;
      }
      finalOptions = validOpts;
    } else if (mType === 'true_false') {
      finalOptions = [
        { id: 'opt-t', text: 'True', isCorrect: mCorrectAnswer === 'True' },
        { id: 'opt-f', text: 'False', isCorrect: mCorrectAnswer === 'False' }
      ];
    } else if (mType === 'short_answer') {
      if (!mCorrectAnswer.trim() && !mRubric.trim()) {
        setManualFormError('Provide expected answer or evaluation criteria for short answer.');
        return;
      }
    } else if (mType === 'essay') {
      if (!mRubric.trim()) {
        setManualFormError('Provide scoring rubric or sample answer for descriptive evaluation.');
        return;
      }
    }

    const newQ: GeneratedQuestionSchema = {
      id: `manual-q-${Date.now()}`,
      type: mType,
      prompt: mPrompt.trim(),
      difficulty: mDifficulty,
      points: mPoints,
      topic: mTopic.trim() || 'General Knowledge',
      explanation: mExplanation.trim() || 'Instructor authored rationale.',
      options: finalOptions,
      correctAnswer: mCorrectAnswer,
      rubric: mRubric
    };

    setQuestions([...questions, newQ]);

    // Reset manual form fields
    setMPrompt('');
    setMExplanation('');
    setMRubric('');
    setMCorrectAnswer('');
    setMOptions([
      { id: 'opt-1', text: '', isCorrect: true },
      { id: 'opt-2', text: '', isCorrect: false },
      { id: 'opt-3', text: '', isCorrect: false },
      { id: 'opt-4', text: '', isCorrect: false }
    ]);

    setStep('review_edit');
  };

  const handleSyncMarks = () => {
    setTotalMarks(sumOfQuestionMarks);
    setRawTotalMarks(String(sumOfQuestionMarks));
    const curPass = parseInt(rawPassMarks, 10) || passingMarks;
    const validPass = (curPass >= 1 && curPass <= sumOfQuestionMarks)
      ? curPass
      : Math.min(sumOfQuestionMarks, Math.max(1, Math.round(sumOfQuestionMarks * 0.7)));
    setPassingMarks(validPass);
    setRawPassMarks(String(validPass));
    setNumericErrors((prev) => ({ ...prev, totalMarks: undefined, passMarks: undefined }));
  };

  // Final Publish or Save Draft Validation
  const handleFinalizeAssessment = async (publish: boolean) => {
    if (!title.trim()) {
      alert('Assessment title is required.');
      return;
    }

    // Validate numeric fields before saving/publishing
    const durVal = parseInt(rawDuration, 10);
    const totVal = parseInt(rawTotalMarks, 10);
    const passVal = parseInt(rawPassMarks, 10);
    const attVal = parseInt(rawMaxAttempts, 10);
    const qCountVal = parseInt(rawTargetQuestions, 10);

    if (isNaN(durVal) || durVal < 1) {
      alert('Duration must be a positive integer (at least 1 minute).');
      return;
    }
    if (isNaN(totVal) || totVal < 1) {
      alert('Total Marks must be a positive integer (at least 1 mark).');
      return;
    }
    if (isNaN(passVal) || passVal < 1) {
      alert('Pass Marks must be at least 1.');
      return;
    }
    if (passVal > totVal) {
      alert(`Pass Marks (${passVal}) cannot exceed Total Marks (${totVal}).`);
      return;
    }
    if (isNaN(attVal) || attVal < 1) {
      alert('Max Attempts must be at least 1.');
      return;
    }
    if (isNaN(qCountVal) || qCountVal < 1 || qCountVal > MAX_ASSESSMENT_QUESTIONS) {
      alert(`Target Questions Limit must be between 1 and ${MAX_ASSESSMENT_QUESTIONS}.`);
      return;
    }

    if (questions.length === 0) {
      alert('Assessment must contain at least one question.');
      return;
    }

    if (questions.length > MAX_ASSESSMENT_QUESTIONS) {
      alert(`Cannot save assessment: Total questions (${questions.length}) exceeds the maximum limit of ${MAX_ASSESSMENT_QUESTIONS}.`);
      return;
    }

    // Validate availability start/end dates
    if (availabilityStart && availabilityEnd) {
      if (new Date(availabilityEnd) <= new Date(availabilityStart)) {
        alert('Assessment End Date & Time must be later than Start Date & Time.');
        return;
      }
    }

    const effectiveCompletionRate = completionPercentageRequired === '' ? 0 : Number(completionPercentageRequired);
    const effectivePoints = completionPoints === '' ? 0 : Math.max(0, Number(completionPoints));

    if (effectiveCompletionRate < 0 || effectiveCompletionRate > 100) {
      alert('Required completion percentage must be between 0% and 100%.');
      return;
    }

    if (isNaN(effectivePoints) || effectivePoints < 0) {
      alert('Reward points must be a non-negative whole number (e.g. 0 or 50).');
      return;
    }

    if (certificateEnabled && publish) {
      if (!certSignerName.trim()) {
        alert('Please specify an authorized signatory name for the certificate.');
        return;
      }
      if (!certSignerImage && !userHasSignature && selectedSignatoryOption === 'creator') {
        // Automatically formats with formal typographic institutional signature
      }
    }

    // Check for missing answers on objective questions when publishing
    if (publish) {
      const invalidObjective = questions.find((q) => {
        if (q.type === 'single_choice' || q.type === 'true_false') {
          return !q.options || !q.options.some((o) => o.isCorrect);
        }
        if (q.type === 'multiple_choice') {
          return !q.options || !q.options.some((o) => o.isCorrect);
        }
        if (q.type === 'short_answer') {
          return !q.correctAnswer?.trim();
        }
        return false;
      });

      if (invalidObjective) {
        alert(`Cannot publish assessment: Question "${invalidObjective.prompt.slice(0, 50)}..." lacks a designated correct answer. Please edit this question and supply the correct answer, or save the assessment as a draft.`);
        return;
      }
    }

    const assessmentId = initialDraft?.id || `asm-${Date.now()}`;
    const convertedQuestions: Question[] = questions.map((q) =>
      convertSchemaToQuestion(q, assessmentId, 'qb-assessment-builder')
    );

    const difficultyBreakdown = {
      easy: questions.filter((q) => q.difficulty === 'easy').length,
      medium: questions.filter((q) => q.difficulty === 'medium').length,
      hard: questions.filter((q) => q.difficulty === 'hard').length
    };

    const typeBreakdown: Record<string, number> = {};
    questions.forEach((q) => {
      typeBreakdown[q.type] = (typeBreakdown[q.type] || 0) + 1;
    });

    const resolvedMeetUrl = (proctoringMode === 'manual' || proctoringMode === 'combined')
      ? (jitsiRoomId && !jitsiRoomId.startsWith('vl-exam-') ? jitsiRoomId : handleGenerateMeetLink())
      : undefined;

    const effectiveWarningInterval = proctoringMode === 'automated'
      ? (isCustomInterval
          ? Math.max(10, Math.min(3600, customIntervalUnit === 'minutes' ? (customIntervalValue || 2) * 60 : (customIntervalValue || 120)))
          : (warningIntervalSeconds || 120))
      : 0;

    const mergedProctoringSettings: ProctoringSettings = {
      ...proctoringSettings,
      warningIntervalSeconds: effectiveWarningInterval,
      maxProctoringWarnings: proctoringMode === 'automated' ? 3 : 0,
      thirdWarningAction: proctoringMode === 'automated' ? 'auto_submit' : 'flag_review',
    };

    const newAssessment: Assessment = {
      id: assessmentId,
      title: title.trim(),
      instructions,
      courseId,
      cohortId: 'coh-001',
      durationMinutes: durVal,
      duration: durVal,
      totalMarks: totVal,
      passingMarks: passVal,
      passmark: Math.round((passVal / totVal) * 100),
      maxAttempts: attVal,
      proctoringRequired: proctoringRequired || proctoringMode !== 'none',
      proctoringMode,
      jitsiRoomId: resolvedMeetUrl,
      googleMeetUrl: resolvedMeetUrl,
      warningIntervalSeconds: effectiveWarningInterval,
      maxProctoringWarnings: 3,
      thirdWarningAction: 'auto_submit',
      proctoringSettings: mergedProctoringSettings,
      proctoringPolicyLevel: proctoringRequired ? proctoringPolicyLevel : 'basic',
      aiGradingEnabled,
      questionIds: convertedQuestions.map((q) => q.id),
      questions: convertedQuestions.map((q) => q.id),
      questionsData: convertedQuestions,
      creationMode: selectedMode === 'ai' ? 'ai_generated' : 'manual',
      sourceDocument: uploadedDoc
        ? {
            name: uploadedDoc.name,
            size: uploadedDoc.size,
            type: uploadedDoc.type,
            extractedWordCount: uploadedDoc.wordCount || 0,
            url: uploadedDoc.url,
            s3Key: (uploadedDoc as any).s3Key
          }
        : videoFile
        ? {
            name: videoFile.name,
            size: videoFile.size,
            type: 'video/mp4',
            extractedWordCount: videoTranscript ? videoTranscript.split(/\s+/).length : 0,
            url: videoS3Url || undefined
          }
        : undefined,
      mediaUrl: videoS3Url || uploadedDoc?.url,
      videoUrl: videoS3Url || undefined,
      difficultyDistribution: difficultyBreakdown,
      questionTypeDistribution: typeBreakdown,
      availabilityStart: availabilityStart ? new Date(availabilityStart).toISOString() : undefined,
      availabilityEnd: availabilityEnd ? new Date(availabilityEnd).toISOString() : undefined,
      completionPercentageRequired: effectiveCompletionRate,
      completionPoints: effectivePoints,
      certificateConfig: {
        enabled: certificateEnabled,
        title: `${title.trim()} Certificate of Achievement`,
        templateId: certTemplateId,
        minimumScore: passVal,
        requiredCompletionPercentage: effectiveCompletionRate,
        completionPoints: effectivePoints,
        authorizedSignerName: certSignerName.trim(),
        authorizedSignerTitle: certSignerTitle.trim(),
        authorizedSignatureImage: certSignerImage || undefined,
        sourceDocument: uploadedDoc ? {
          name: uploadedDoc.name,
          size: uploadedDoc.size,
          type: uploadedDoc.type,
          url: uploadedDoc.url,
          s3Key: (uploadedDoc as any).s3Key
        } : undefined,
        videoUrl: videoS3Url || undefined,
        mediaUrl: videoS3Url || uploadedDoc?.url,
      },
      status: publish ? 'published' : 'draft',
      createdAt: initialDraft?.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    setIsPersisting(true);
    setPersistError(null);
    try {
      const res = await onAssessmentSaved(newAssessment, publish ? 'published' : 'draft');
      setIsPersisting(false);
      if (res && res.success === false) {
        setPersistError(res.error || 'Failed to save assessment to server database.');
        return;
      }
      if (publish) {
        setPublishedSuccessAssessment(newAssessment);
      } else {
        onClose();
      }
    } catch (err: any) {
      setIsPersisting(false);
      setPersistError(err?.message || 'Server error while persisting assessment to database.');
    }
  };

  // Filter items in Bulk Import preview
  const filteredBulkItems = (bulkSummary?.items || []).filter((item) => {
    // Status filter
    if (bulkStatusFilter !== 'all' && item.status !== bulkStatusFilter) return false;
    // Type filter
    if (bulkTypeFilter !== 'all' && item.question.type !== bulkTypeFilter) return false;
    // Difficulty filter
    if (bulkDiffFilter !== 'all' && item.question.difficulty !== bulkDiffFilter) return false;
    // Search query
    if (bulkSearchQuery.trim()) {
      const q = bulkSearchQuery.toLowerCase();
      const matchText = item.question.prompt.toLowerCase().includes(q);
      const matchTopic = (item.question.topic || '').toLowerCase().includes(q);
      if (!matchText && !matchTopic) return false;
    }
    return true;
  });

  return (
    <div className="modal-overlay" style={{ zIndex: 1200 }}>
      <div
        className="modal-card"
        style={{
          maxWidth: step === 'summary_publish' || step === 'review_edit' || step === 'bulk_import' ? '960px' : '820px',
          width: '95vw',
          maxHeight: '94vh',
          display: 'flex',
          flexDirection: 'column',
          padding: 0,
          overflow: 'hidden'
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className="modal-header"
          style={{
            padding: '18px 24px',
            background: 'linear-gradient(135deg, #2563EB 0%, #5447FF 50%, #EC4899 100%)',
            color: '#FFFFFF',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexShrink: 0,
            borderBottom: 'none'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div
              style={{
                width: '42px',
                height: '42px',
                borderRadius: '12px',
                background: 'rgba(255, 255, 255, 0.18)',
                color: '#FFFFFF',
                backdropFilter: 'blur(4px)',
                border: '1px solid rgba(255, 255, 255, 0.3)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}
            >
              {selectedMode === 'bulk' ? (
                <UploadCloud size={22} />
              ) : selectedMode === 'ai' ? (
                <Sparkles size={22} />
              ) : (
                <PenTool size={22} />
              )}
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <h2 style={{ fontSize: '1.25rem', margin: 0, fontWeight: 800, color: '#FFFFFF', letterSpacing: '-0.2px' }}>
                  {step === 'mode_select'
                    ? _ts('configure_quiz_examination_307c4b')
                    : step === 'bulk_import'
                    ? 'Bulk Question Import (XLSX, CSV, Word)'
                    : step === 'ai_config'
                    ? 'AI Assessment Generation'
                    : step === 'manual_builder'
                    ? 'Manual Question Builder'
                    : step === 'review_edit'
                    ? `Assessment Questions (${questions.length}/${MAX_ASSESSMENT_QUESTIONS})`
                    : 'Assessment Summary & Final Publishing'}
                </h2>
                <span
                  style={{
                    background: 'rgba(255, 255, 255, 0.22)',
                    border: '1px solid rgba(255, 255, 255, 0.35)',
                    color: '#FFFFFF',
                    padding: '2px 10px',
                    borderRadius: '999px',
                    fontSize: '0.72rem',
                    fontWeight: 700
                  }}
                >
                  {selectedMode === 'bulk'
                    ? _ts('method_1_bulk_import_6ffca5')
                    : selectedMode === 'ai'
                    ? 'Method 2: AI Generation'
                    : 'Method 3: Manual Entry'}
                </span>
              </div>
              <p style={{ margin: '3px 0 0 0', fontSize: '0.78rem', color: 'rgba(255, 255, 255, 0.85)' }}>
                {_ts('max_capacity_35333d')} {MAX_ASSESSMENT_QUESTIONS} {_ts('questions_bull_current_ff4ac6')} {questions.length} {_ts('items_bull_available_slots_eabc97')} {remainingCapacity}
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <button
              onClick={onClose}
              style={{
                background: 'rgba(255, 255, 255, 0.12)',
                border: 'none',
                color: '#FFFFFF',
                cursor: 'pointer',
                padding: '6px',
                borderRadius: '8px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                transition: 'all 0.15s ease'
              }}
              title={_ts('close_modal_a20715')}
            >
              <X size={20} />
            </button>
          </div>
        </div>

        {/* Stepper Wizard Bar */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            background: 'var(--bg-input)',
            borderBottom: '1px solid var(--border-subtle)',
            padding: '10px 24px',
            fontSize: '0.8rem',
            gap: '8px',
            overflowX: 'auto',
            flexShrink: 0
          }}
        >
          <div
            onClick={() => setStep('mode_select')}
            style={{
              cursor: 'pointer',
              fontWeight: step === 'mode_select' ? 700 : 500,
              color: step === 'mode_select' ? 'var(--primary)' : 'var(--text-muted)',
              display: 'flex',
              alignItems: 'center',
              gap: '6px'
            }}
          >
            <span>1. Method & Settings</span>
          </div>
          <ChevronRight size={14} color="var(--border-light)" />

          <div
            onClick={() => {
              if (selectedMode === 'bulk') setStep('bulk_import');
              else if (selectedMode === 'ai') setStep('ai_config');
              else setStep('manual_builder');
            }}
            style={{
              cursor: 'pointer',
              fontWeight: step === 'bulk_import' || step === 'ai_config' || step === 'manual_builder' ? 700 : 500,
              color: step === 'bulk_import' || step === 'ai_config' || step === 'manual_builder' ? 'var(--primary)' : 'var(--text-muted)',
              display: 'flex',
              alignItems: 'center',
              gap: '6px'
            }}
          >
            <span>
              {selectedMode === 'bulk'
                ? '2. Bulk Upload & Review'
                : selectedMode === 'ai'
                ? '2. Document & AI Settings'
                : '2. Question Authoring'}
            </span>
          </div>
          <ChevronRight size={14} color="var(--border-light)" />

          <div
            onClick={() => {
              if (questions.length > 0) setStep('review_edit');
            }}
            style={{
              cursor: questions.length > 0 ? 'pointer' : 'not-allowed',
              fontWeight: step === 'review_edit' ? 700 : 500,
              color: step === 'review_edit' ? 'var(--primary)' : questions.length > 0 ? 'var(--text-secondary)' : 'var(--text-muted)',
              display: 'flex',
              alignItems: 'center',
              gap: '6px'
            }}
          >
            <span>3. Review Questions ({questions.length})</span>
          </div>
          <ChevronRight size={14} color="var(--border-light)" />

          <div
            onClick={() => {
              if (questions.length > 0) setStep('summary_publish');
            }}
            style={{
              cursor: questions.length > 0 ? 'pointer' : 'not-allowed',
              fontWeight: step === 'summary_publish' ? 700 : 500,
              color: step === 'summary_publish' ? 'var(--primary)' : 'var(--text-muted)',
              display: 'flex',
              alignItems: 'center',
              gap: '6px'
            }}
          >
            <span>4. Summary & Publish</span>
          </div>
        </div>

        {/* Modal Scrollable Body */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '24px' }}>
          {/* ============================================================== */}
          {/* STEP 1: METHOD SELECTION & CORE ASSESSMENT SETTINGS            */}
          {/* ============================================================== */}
          {step === 'mode_select' && (
            <div>
              {/* Three Method Selection Cards */}
              <div style={{ marginBottom: '24px' }}>
                <label className="form-label" style={{ marginBottom: '10px' }}>
                  {_ts('choose_assessment_creation_metho_94b260')} <span className="required">*</span>
                </label>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '14px' }}>
                  {/* Option 1: Bulk Question Import */}
                  <div
                    onClick={() => setSelectedMode('bulk')}
                    style={{
                      border: selectedMode === 'bulk' ? '2px solid var(--accent-cyan)' : '1px solid var(--border-subtle)',
                      background: selectedMode === 'bulk' ? 'rgba(6, 182, 212, 0.08)' : 'var(--bg-card)',
                      borderRadius: 'var(--radius-lg)',
                      padding: '16px 18px',
                      cursor: 'pointer',
                      transition: 'all 0.2s ease',
                      position: 'relative'
                    }}
                  >
                    {selectedMode === 'bulk' && (
                      <div
                        style={{
                          position: 'absolute',
                          top: '12px',
                          right: '12px',
                          background: 'var(--accent-cyan)',
                          color: '#fff',
                          borderRadius: '50%',
                          width: '20px',
                          height: '20px',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center'
                        }}
                      >
                        <Check size={13} strokeWidth={3} />
                      </div>
                    )}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '6px' }}>
                      <div
                        style={{
                          width: '36px',
                          height: '36px',
                          borderRadius: '10px',
                          background: 'rgba(6, 182, 212, 0.12)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0
                        }}
                      >
                        <UploadCloud size={20} color="var(--accent-cyan)" />
                      </div>
                      <h3 style={{ fontSize: '0.95rem', margin: 0, fontWeight: 700 }}>1. Bulk Question Import</h3>
                    </div>
                    <p className="text-muted text-xs" style={{ lineHeight: '1.4', margin: 0 }}>
                      {_ts('import_questions_from_xlsx_csv_o_740591')}
                    </p>
                  </div>

                  {/* Option 2: AI Question Generation */}
                  <div
                    onClick={() => setSelectedMode('ai')}
                    style={{
                      border: selectedMode === 'ai' ? '2px solid var(--primary)' : '1px solid var(--border-subtle)',
                      background: selectedMode === 'ai' ? 'rgba(99, 102, 241, 0.08)' : 'var(--bg-card)',
                      borderRadius: 'var(--radius-lg)',
                      padding: '16px 18px',
                      cursor: 'pointer',
                      transition: 'all 0.2s ease',
                      position: 'relative'
                    }}
                  >
                    {selectedMode === 'ai' && (
                      <div
                        style={{
                          position: 'absolute',
                          top: '12px',
                          right: '12px',
                          background: 'var(--primary)',
                          color: '#fff',
                          borderRadius: '50%',
                          width: '20px',
                          height: '20px',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center'
                        }}
                      >
                        <Check size={13} strokeWidth={3} />
                      </div>
                    )}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '6px' }}>
                      <div
                        style={{
                          width: '36px',
                          height: '36px',
                          borderRadius: '10px',
                          background: 'rgba(99, 102, 241, 0.12)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0
                        }}
                      >
                        <Sparkles size={20} color="var(--primary)" />
                      </div>
                      <h3 style={{ fontSize: '0.95rem', margin: 0, fontWeight: 700 }}>2. Generate with AI</h3>
                    </div>
                    <p className="text-muted text-xs" style={{ lineHeight: '1.4', margin: 0 }}>
                      {_ts('generate_questions_automatically_c290b8')}
                    </p>
                  </div>

                  {/* Option 3: Manual Question Entry */}
                  <div
                    onClick={() => setSelectedMode('manual')}
                    style={{
                      border: selectedMode === 'manual' ? '2px solid var(--success)' : '1px solid var(--border-subtle)',
                      background: selectedMode === 'manual' ? 'rgba(16, 185, 129, 0.08)' : 'var(--bg-card)',
                      borderRadius: 'var(--radius-lg)',
                      padding: '16px 18px',
                      cursor: 'pointer',
                      transition: 'all 0.2s ease',
                      position: 'relative'
                    }}
                  >
                    {selectedMode === 'manual' && (
                      <div
                        style={{
                          position: 'absolute',
                          top: '12px',
                          right: '12px',
                          background: 'var(--success)',
                          color: '#fff',
                          borderRadius: '50%',
                          width: '20px',
                          height: '20px',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center'
                        }}
                      >
                        <Check size={13} strokeWidth={3} />
                      </div>
                    )}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '6px' }}>
                      <div
                        style={{
                          width: '36px',
                          height: '36px',
                          borderRadius: '10px',
                          background: 'rgba(16, 185, 129, 0.12)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0
                        }}
                      >
                        <PenTool size={20} color="var(--success)" />
                      </div>
                      <h3 style={{ fontSize: '0.95rem', margin: 0, fontWeight: 700 }}>3. Manual Question Entry</h3>
                    </div>
                    <p className="text-muted text-xs" style={{ lineHeight: '1.4', margin: 0 }}>
                      {_ts('author_questions_one_by_one_with_b9cf97')}
                    </p>
                  </div>
                </div>
              </div>

              {/* Core Assessment Settings Card */}
              <div className="card" style={{ padding: '20px', background: 'var(--bg-card)', marginBottom: '20px' }}>
                <h4 style={{ fontSize: '0.95rem', margin: '0 0 16px 0', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <FileText size={16} color="var(--primary)" />
                  {_ts('assessment_identity_administrati_d7f2a1')}
                </h4>

                <div className="form-group">
                  <label className="form-label">
                    {_ts('assessment_title_86e7b2')} <span className="required">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder={_ts('e_g_distributed_systems_architec_9a8cd1')}
                    className="form-input"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                  />
                </div>

                <div className="grid-2" style={{ gap: '16px' }}>
                  <div className="form-group">
                    <label className="form-label" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <span>{_ts('linked_course_45efc9')} <span className="required">*</span></span>
                      {isAdmin ? (
                        <span style={{ fontSize: '0.72rem', color: 'var(--primary)', fontWeight: 600 }}>
                          {_ts('admin_all_students_access_9ba359')}
                        </span>
                      ) : (
                        <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                          {_ts('trainer_course_scope_fafd49')}
                        </span>
                      )}
                    </label>
                    <select className="form-select" value={courseId} onChange={(e) => setCourseId(e.target.value)}>
                      {/* Admin can assign to ALL students across all courses */}
                      {isAdmin && (
                        <option value="all">
                          {_ts('all_courses_all_students_institu_d3dcfb')}
                        </option>
                      )}
                      {useCourseStore.getState().courses.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.title}
                        </option>
                      ))}
                    </select>
                    {!isAdmin && (
                      <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', display: 'block', marginTop: '3px' }}>
                        {_ts('trainers_are_restricted_to_speci_be1fc7')}
                      </span>
                    )}
                  </div>

                  <div className="form-group">
                    <label className="form-label">
                      {_ts('target_questions_limit_1_5eb18d')} {MAX_ASSESSMENT_QUESTIONS}) <span className="required">*</span>
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      className={`form-input ${numericErrors.targetQuestions ? 'input-error' : ''}`}
                      value={rawTargetQuestions}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (/^\d*$/.test(val)) {
                          setRawTargetQuestions(val);
                          if (val !== '') {
                            const num = parseInt(val, 10);
                            if (num >= 1 && num <= MAX_ASSESSMENT_QUESTIONS) {
                              setTargetQuestionCount(num);
                              setNumericErrors((prev) => ({ ...prev, targetQuestions: undefined }));
                            } else if (num < 1) {
                              setNumericErrors((prev) => ({ ...prev, targetQuestions: 'Must be at least 1.' }));
                            } else {
                              setNumericErrors((prev) => ({ ...prev, targetQuestions: `Max limit is ${MAX_ASSESSMENT_QUESTIONS}.` }));
                            }
                          } else {
                            setNumericErrors((prev) => ({ ...prev, targetQuestions: 'Question limit is required.' }));
                          }
                        }
                      }}
                      onBlur={() => {
                        if (rawTargetQuestions === '' || parseInt(rawTargetQuestions, 10) < 1) {
                          setRawTargetQuestions('10');
                          setTargetQuestionCount(10);
                          setNumericErrors((prev) => ({ ...prev, targetQuestions: undefined }));
                        } else {
                          const num = Math.min(MAX_ASSESSMENT_QUESTIONS, Math.max(1, parseInt(rawTargetQuestions, 10)));
                          setTargetQuestionCount(num);
                          setRawTargetQuestions(String(num));
                          setNumericErrors((prev) => ({ ...prev, targetQuestions: undefined }));
                        }
                      }}
                    />
                    {numericErrors.targetQuestions ? (
                      <div style={{ color: 'var(--danger)', fontSize: '0.75rem', marginTop: '4px', fontWeight: 500 }}>
                        {numericErrors.targetQuestions}
                      </div>
                    ) : (
                      <div className="text-muted text-xs" style={{ marginTop: '4px' }}>
                        {_ts('maximum_limit_of_5c099d')} {MAX_ASSESSMENT_QUESTIONS} {_ts('questions_per_assessment_2f80f4')}
                      </div>
                    )}
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '16px' }}>
                  {/* Duration (Mins) */}
                  <div className="form-group">
                    <label className="form-label">{_ts('duration_mins_6a378b')} <span className="required">*</span></label>
                    <input
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      className={`form-input ${numericErrors.duration ? 'input-error' : ''}`}
                      value={rawDuration}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (/^\d*$/.test(val)) {
                          setRawDuration(val);
                          if (val !== '') {
                            const num = parseInt(val, 10);
                            if (num >= 1 && num <= 720) {
                              setDurationMinutes(num);
                              setNumericErrors((prev) => ({ ...prev, duration: undefined }));
                            } else if (num < 1) {
                              setNumericErrors((prev) => ({ ...prev, duration: 'Min 1 minute.' }));
                            } else {
                              setNumericErrors((prev) => ({ ...prev, duration: 'Max 720 minutes.' }));
                            }
                          } else {
                            setNumericErrors((prev) => ({ ...prev, duration: 'Duration is required.' }));
                          }
                        }
                      }}
                      onBlur={() => {
                        if (rawDuration === '' || parseInt(rawDuration, 10) < 1) {
                          setRawDuration('45');
                          setDurationMinutes(45);
                          setNumericErrors((prev) => ({ ...prev, duration: undefined }));
                        } else {
                          const num = Math.min(720, Math.max(1, parseInt(rawDuration, 10)));
                          setDurationMinutes(num);
                          setRawDuration(String(num));
                          setNumericErrors((prev) => ({ ...prev, duration: undefined }));
                        }
                      }}
                    />
                    {numericErrors.duration && (
                      <div style={{ color: 'var(--danger)', fontSize: '0.75rem', marginTop: '4px', fontWeight: 500 }}>
                        {numericErrors.duration}
                      </div>
                    )}
                  </div>

                  {/* Total Marks */}
                  <div className="form-group">
                    <label className="form-label">{_ts('total_marks_cda39a')} <span className="required">*</span></label>
                    <input
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      className={`form-input ${numericErrors.totalMarks ? 'input-error' : ''}`}
                      value={rawTotalMarks}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (/^\d*$/.test(val)) {
                          setRawTotalMarks(val);
                          if (val !== '') {
                            const num = parseInt(val, 10);
                            if (num >= 1) {
                              setTotalMarks(num);
                              const curPass = parseInt(rawPassMarks, 10);
                              if (!isNaN(curPass) && curPass > num) {
                                setNumericErrors((prev) => ({
                                  ...prev,
                                  totalMarks: undefined,
                                  passMarks: `Pass marks (${curPass}) cannot exceed total marks (${num}).`
                                }));
                              } else {
                                setNumericErrors((prev) => ({ ...prev, totalMarks: undefined, passMarks: undefined }));
                              }
                            } else {
                              setNumericErrors((prev) => ({ ...prev, totalMarks: 'Must be at least 1.' }));
                            }
                          } else {
                            setNumericErrors((prev) => ({ ...prev, totalMarks: 'Total marks is required.' }));
                          }
                        }
                      }}
                      onBlur={() => {
                        if (rawTotalMarks === '' || parseInt(rawTotalMarks, 10) < 1) {
                          setRawTotalMarks('100');
                          setTotalMarks(100);
                          setNumericErrors((prev) => ({ ...prev, totalMarks: undefined }));
                        } else {
                          const num = parseInt(rawTotalMarks, 10);
                          setTotalMarks(num);
                          setRawTotalMarks(String(num));
                          setNumericErrors((prev) => ({ ...prev, totalMarks: undefined }));
                        }
                      }}
                    />
                    {numericErrors.totalMarks && (
                      <div style={{ color: 'var(--danger)', fontSize: '0.75rem', marginTop: '4px', fontWeight: 500 }}>
                        {numericErrors.totalMarks}
                      </div>
                    )}
                  </div>

                  {/* Pass Marks */}
                  <div className="form-group">
                    <label className="form-label">{_ts('pass_marks_8918e7')} <span className="required">*</span></label>
                    <input
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      className={`form-input ${numericErrors.passMarks ? 'input-error' : ''}`}
                      value={rawPassMarks}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (/^\d*$/.test(val)) {
                          setRawPassMarks(val);
                          if (val !== '') {
                            const num = parseInt(val, 10);
                            const curTotal = parseInt(rawTotalMarks, 10) || totalMarks;
                            if (num > curTotal) {
                              setNumericErrors((prev) => ({
                                ...prev,
                                passMarks: `Pass marks (${num}) cannot exceed total marks (${curTotal}).`
                              }));
                            } else if (num < 1) {
                              setNumericErrors((prev) => ({ ...prev, passMarks: 'Must be at least 1.' }));
                            } else {
                              setPassingMarks(num);
                              setNumericErrors((prev) => ({ ...prev, passMarks: undefined }));
                            }
                          } else {
                            setNumericErrors((prev) => ({ ...prev, passMarks: 'Pass marks is required.' }));
                          }
                        }
                      }}
                      onBlur={() => {
                        const curTotal = parseInt(rawTotalMarks, 10) || totalMarks;
                        if (rawPassMarks === '' || parseInt(rawPassMarks, 10) < 1) {
                          const defPass = Math.min(curTotal, Math.max(1, Math.round(curTotal * 0.7)));
                          setRawPassMarks(String(defPass));
                          setPassingMarks(defPass);
                          setNumericErrors((prev) => ({ ...prev, passMarks: undefined }));
                        } else {
                          const num = parseInt(rawPassMarks, 10);
                          if (num > curTotal) {
                            setRawPassMarks(String(curTotal));
                            setPassingMarks(curTotal);
                            setNumericErrors((prev) => ({ ...prev, passMarks: undefined }));
                          } else {
                            setPassingMarks(num);
                            setRawPassMarks(String(num));
                            setNumericErrors((prev) => ({ ...prev, passMarks: undefined }));
                          }
                        }
                      }}
                    />
                    {numericErrors.passMarks && (
                      <div style={{ color: 'var(--danger)', fontSize: '0.75rem', marginTop: '4px', fontWeight: 500 }}>
                        {numericErrors.passMarks}
                      </div>
                    )}
                  </div>

                  {/* Max Attempts */}
                  <div className="form-group">
                    <label className="form-label">{_ts('max_attempts_a53a2a')} <span className="required">*</span></label>
                    <input
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      className={`form-input ${numericErrors.maxAttempts ? 'input-error' : ''}`}
                      value={rawMaxAttempts}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (/^\d*$/.test(val)) {
                          setRawMaxAttempts(val);
                          if (val !== '') {
                            const num = parseInt(val, 10);
                            if (num >= 1 && num <= 20) {
                              setMaxAttempts(num);
                              setNumericErrors((prev) => ({ ...prev, maxAttempts: undefined }));
                            } else if (num < 1) {
                              setNumericErrors((prev) => ({ ...prev, maxAttempts: 'Must be at least 1.' }));
                            } else {
                              setNumericErrors((prev) => ({ ...prev, maxAttempts: 'Max 20 attempts.' }));
                            }
                          } else {
                            setNumericErrors((prev) => ({ ...prev, maxAttempts: 'Attempts is required.' }));
                          }
                        }
                      }}
                      onBlur={() => {
                        if (rawMaxAttempts === '' || parseInt(rawMaxAttempts, 10) < 1) {
                          setRawMaxAttempts('1');
                          setMaxAttempts(1);
                          setNumericErrors((prev) => ({ ...prev, maxAttempts: undefined }));
                        } else {
                          const num = Math.min(20, Math.max(1, parseInt(rawMaxAttempts, 10)));
                          setMaxAttempts(num);
                          setRawMaxAttempts(String(num));
                          setNumericErrors((prev) => ({ ...prev, maxAttempts: undefined }));
                        }
                      }}
                    />
                    {numericErrors.maxAttempts && (
                      <div style={{ color: 'var(--danger)', fontSize: '0.75rem', marginTop: '4px', fontWeight: 500 }}>
                        {numericErrors.maxAttempts}
                      </div>
                    )}
                  </div>
                </div>

                {/* Assessment Schedule & Availability Window (Optional) */}
                <div style={{ marginTop: '16px', marginBottom: '16px', paddingTop: '16px', borderTop: '1px dashed var(--border-subtle)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }}>
                    <label className="form-label" style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.85rem', fontWeight: 600 }}>
                      <Calendar size={14} color="var(--primary)" />
                      <span>{_ts('assessment_schedule_window_428a31')}</span>
                      <span className="badge badge-secondary text-xs" style={{ fontWeight: 500, fontSize: '0.7rem', padding: '1px 6px' }}>
                        {_ts('optional_ebb061')}
                      </span>
                    </label>
                    {(availabilityStart || availabilityEnd) && (
                      <button
                        type="button"
                        className="btn btn-ghost btn-xs text-muted"
                        onClick={() => {
                          setAvailabilityStart('');
                          setAvailabilityEnd('');
                        }}
                        style={{ fontSize: '0.72rem', padding: '2px 8px', height: 'auto' }}
                      >
                        {_ts('clear_dates_4804be')}
                      </button>
                    )}
                  </div>

                  <div className="grid-2" style={{ gap: '16px' }}>
                    <div className="form-group" style={{ margin: 0 }}>
                      <label className="form-label text-xs" style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                        <Clock size={12} color="var(--primary)" />
                        <span>{_ts('start_date_time_ab3d48')}</span>
                        <span className="text-muted" style={{ fontWeight: 400 }}>{_ts('optional_d9e6f3')}</span>
                      </label>
                      <input
                        type="datetime-local"
                        className="form-input"
                        value={availabilityStart}
                        onChange={(e) => setAvailabilityStart(e.target.value)}
                        style={{
                          fontSize: '0.85rem',
                          height: '42px',
                          colorScheme: 'dark',
                          background: 'var(--bg-input)',
                          color: 'var(--text-main)',
                          border: '1px solid var(--border-subtle)',
                          borderRadius: 'var(--radius-md)',
                          width: '100%',
                          padding: '0 12px'
                        }}
                      />
                      <span className="text-muted text-xs" style={{ display: 'block', marginTop: '4px', fontSize: '0.72rem' }}>
                        {_ts('students_cannot_start_before_thi_987bb1')}
                      </span>
                    </div>

                    <div className="form-group" style={{ margin: 0 }}>
                      <label className="form-label text-xs" style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                        <Clock size={12} color="var(--primary)" />
                        <span>{_ts('end_date_time_c59fe4')}</span>
                        <span className="text-muted" style={{ fontWeight: 400 }}>{_ts('optional_d9e6f3')}</span>
                      </label>
                      <input
                        type="datetime-local"
                        className="form-input"
                        value={availabilityEnd}
                        onChange={(e) => setAvailabilityEnd(e.target.value)}
                        style={{
                          fontSize: '0.85rem',
                          height: '42px',
                          colorScheme: 'dark',
                          background: 'var(--bg-input)',
                          color: 'var(--text-main)',
                          border: '1px solid var(--border-subtle)',
                          borderRadius: 'var(--radius-md)',
                          width: '100%',
                          padding: '0 12px'
                        }}
                      />
                      <span className="text-muted text-xs" style={{ display: 'block', marginTop: '4px', fontSize: '0.72rem' }}>
                        {_ts('submissions_lock_after_this_dead_fbb9c0')}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label">{_ts('learner_instructions_9b4907')}</label>
                  <textarea
                    rows={2}
                    className="form-input"
                    value={instructions}
                    onChange={(e) => setInstructions(e.target.value)}
                  />
                </div>
              </div>

              {/* Hybrid Proctoring Protocol Configuration */}
              <div
                style={{
                  background: 'var(--bg-card)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: 'var(--radius-lg)',
                  padding: '18px',
                  marginBottom: '24px'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px', flexWrap: 'wrap', gap: '8px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <Shield size={18} color="var(--primary)" />
                    <h4 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 700 }}>
                      {_ts('proctoring_academic_integrity_pr_a68cb9')}
                    </h4>
                  </div>
                  <span className="badge badge-primary text-xs">
                    {proctoringMode === 'combined'
                      ? _ts('automated_manual_google_meet_e9092f')
                      : proctoringMode === 'automated'
                      ? 'Automated Signals Only'
                      : proctoringMode === 'manual'
                      ? 'Manual Google Meet Proctoring'
                      : 'No Proctoring'}
                  </span>
                </div>

                {/* 4 Proctoring Configuration Choices */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '10px', marginBottom: '16px' }}>
                  {/* 1. Combined (Automated + Manual) */}
                  <div
                    onClick={() => {
                      setProctoringMode('combined');
                      setProctoringRequired(true);
                    }}
                    style={{
                      background: proctoringMode === 'combined' ? 'rgba(99, 102, 241, 0.08)' : 'var(--bg-input)',
                      border: proctoringMode === 'combined' ? '2px solid var(--primary)' : '1px solid var(--border-subtle)',
                      borderRadius: 'var(--radius-md)',
                      padding: '12px',
                      cursor: 'pointer',
                      transition: 'all 0.15s ease'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '4px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 700, fontSize: '0.85rem' }}>
                        <Shield size={14} color="var(--primary)" /> {_ts('automated_manual_4f63fd')}
                      </div>
                      <span className="badge badge-completed text-xs" style={{ fontSize: '0.65rem' }}>{_ts('recommended_654866')}</span>
                    </div>
                    <p className="text-muted text-xs" style={{ margin: 0, lineHeight: 1.3 }}>
                      {_ts('ai_telemetry_real_time_live_vide_8c5ac5')}
                    </p>
                  </div>

                  {/* 2. Automated Proctoring */}
                  <div
                    onClick={() => {
                      setProctoringMode('automated');
                      setProctoringRequired(true);
                    }}
                    style={{
                      background: proctoringMode === 'automated' ? 'rgba(99, 102, 241, 0.08)' : 'var(--bg-input)',
                      border: proctoringMode === 'automated' ? '2px solid var(--primary)' : '1px solid var(--border-subtle)',
                      borderRadius: 'var(--radius-md)',
                      padding: '12px',
                      cursor: 'pointer',
                      transition: 'all 0.15s ease'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 700, fontSize: '0.85rem', marginBottom: '4px' }}>
                      <Camera size={14} color="var(--primary)" /> {_ts('automated_only_89be75')}
                    </div>
                    <p className="text-muted text-xs" style={{ margin: 0, lineHeight: 1.3 }}>
                      {_ts('webcam_audio_tab_focus_monitorin_3c80b7')}
                    </p>
                  </div>

                  {/* 3. Manual Proctoring */}
                  <div
                    onClick={() => {
                      setProctoringMode('manual');
                      setProctoringRequired(true);
                    }}
                    style={{
                      background: proctoringMode === 'manual' ? 'rgba(99, 102, 241, 0.08)' : 'var(--bg-input)',
                      border: proctoringMode === 'manual' ? '2px solid var(--primary)' : '1px solid var(--border-subtle)',
                      borderRadius: 'var(--radius-md)',
                      padding: '12px',
                      cursor: 'pointer',
                      transition: 'all 0.15s ease'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 700, fontSize: '0.85rem', marginBottom: '4px' }}>
                      <Video size={14} color="var(--primary)" /> {_ts('manual_live_video_wall_e790a1')}
                    </div>
                    <p className="text-muted text-xs" style={{ margin: 0, lineHeight: 1.3 }}>
                      {_ts('live_30_fps_video_wall_with_dire_daa9e9')}
                    </p>
                  </div>

                  {/* 4. No Proctoring */}
                  <div
                    onClick={() => {
                      setProctoringMode('none');
                      setProctoringRequired(false);
                    }}
                    style={{
                      background: proctoringMode === 'none' ? 'rgba(99, 102, 241, 0.08)' : 'var(--bg-input)',
                      border: proctoringMode === 'none' ? '2px solid var(--primary)' : '1px solid var(--border-subtle)',
                      borderRadius: 'var(--radius-md)',
                      padding: '12px',
                      cursor: 'pointer',
                      transition: 'all 0.15s ease'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 700, fontSize: '0.85rem', marginBottom: '4px' }}>
                      <Lock size={14} color="var(--text-muted)" /> {_ts('no_proctoring_92f473')}
                    </div>
                    <p className="text-muted text-xs" style={{ margin: 0, lineHeight: 1.3 }}>
                      {_ts('standard_unmonitored_evaluation_99c7f3')}
                    </p>
                  </div>
                </div>

                {/* Granular Telemetry Settings (When Automated or Combined is selected) */}
                {(proctoringMode === 'automated' || proctoringMode === 'combined') && (
                  <div
                    style={{
                      background: 'var(--bg-input)',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: 'var(--radius-sm)',
                      padding: '10px 14px',
                      marginBottom: '12px'
                    }}
                  >
                    <div style={{ fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: '6px' }}>
                      {_ts('telemetry_checks_624747')}
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '8px', fontSize: '0.825rem' }}>
                      <label style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>
                        <input
                          type="checkbox"
                          checked={proctoringSettings.camera}
                          onChange={(e) => setProctoringSettings({ ...proctoringSettings, camera: e.target.checked })}
                          style={{ accentColor: 'var(--primary)' }}
                        />
                        <span>{_ts('webcam_presence_105c6b')}</span>
                      </label>

                      <label style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>
                        <input
                          type="checkbox"
                          checked={proctoringSettings.mic}
                          onChange={(e) => setProctoringSettings({ ...proctoringSettings, mic: e.target.checked })}
                          style={{ accentColor: 'var(--primary)' }}
                        />
                        <span>{_ts('microphone_noise_6bcb66')}</span>
                      </label>

                      <label style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>
                        <input
                          type="checkbox"
                          checked={proctoringSettings.tabSwitchDetection}
                          onChange={(e) => setProctoringSettings({ ...proctoringSettings, tabSwitchDetection: e.target.checked })}
                          style={{ accentColor: 'var(--primary)' }}
                        />
                        <span>{_ts('tab_switch_detection_419be0')}</span>
                      </label>

                      <label style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>
                        <input
                          type="checkbox"
                          checked={proctoringSettings.screenShare}
                          onChange={(e) => setProctoringSettings({ ...proctoringSettings, screenShare: e.target.checked })}
                          style={{ accentColor: 'var(--primary)' }}
                        />
                        <span>{_ts('screen_sharing_ea00f6')}</span>
                      </label>
                    </div>

                    {/* Auto-Proctoring Warning Interval (Automated Only Mode) */}
                    {proctoringMode === 'automated' && (
                      <div
                        style={{
                          marginTop: '12px',
                          paddingTop: '10px',
                          borderTop: '1px solid var(--border-subtle)',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px', flexWrap: 'wrap', gap: '6px' }}>
                          <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <AlertTriangle size={14} color="#F59E0B" /> {_ts('warning_interval_time_between_wa_ab65f3')}
                          </span>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <span className="badge badge-secondary" style={{ fontSize: '0.68rem', padding: '2px 8px' }}>
                              {_ts('max_warnings_3_b7086b')}
                            </span>
                            <span className="badge badge-warning" style={{ fontSize: '0.68rem', padding: '2px 8px' }}>
                              {_ts('action_after_3rd_strike_auto_sub_d109ab')}
                            </span>
                          </div>
                        </div>
                        <p className="text-muted text-xs" style={{ margin: '0 0 8px 0', lineHeight: 1.35 }}>
                          {_ts('minimum_cooldown_enforced_betwee_f5eca8')}
                        </p>

                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                          <select
                            className="input input-sm"
                            value={isCustomInterval ? 'custom' : String(warningIntervalSeconds)}
                            onChange={(e) => {
                              const val = e.target.value;
                              if (val === 'custom') {
                                setIsCustomInterval(true);
                              } else {
                                setIsCustomInterval(false);
                                setWarningIntervalSeconds(Number(val));
                              }
                            }}
                            style={{
                              maxWidth: '220px',
                              fontWeight: 600,
                              fontSize: '0.82rem',
                              background: 'var(--bg-card)',
                              borderColor: 'rgba(245, 158, 11, 0.4)',
                            }}
                          >
                            <option value="30">30 Seconds</option>
                            <option value="60">1 Minute</option>
                            <option value="120">2 Minutes (Default)</option>
                            <option value="180">3 Minutes</option>
                            <option value="300">5 Minutes</option>
                            <option value="600">10 Minutes</option>
                            <option value="custom">{_ts('custom_interval_3dd6b4')}</option>
                          </select>

                          {isCustomInterval && (
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                              <input
                                type="number"
                                min={customIntervalUnit === 'minutes' ? 1 : 10}
                                max={customIntervalUnit === 'minutes' ? 60 : 3600}
                                className="input input-sm"
                                value={customIntervalValue}
                                onChange={(e) => {
                                  const num = Math.max(1, parseInt(e.target.value, 10) || 1);
                                  setCustomIntervalValue(num);
                                  const totalSec = customIntervalUnit === 'minutes' ? num * 60 : num;
                                  setWarningIntervalSeconds(Math.max(10, Math.min(3600, totalSec)));
                                }}
                                style={{ width: '85px', fontSize: '0.82rem' }}
                              />
                              <select
                                className="input input-sm"
                                value={customIntervalUnit}
                                onChange={(e) => {
                                  const unit = e.target.value as 'minutes' | 'seconds';
                                  setCustomIntervalUnit(unit);
                                  const totalSec = unit === 'minutes' ? customIntervalValue * 60 : customIntervalValue;
                                  setWarningIntervalSeconds(Math.max(10, Math.min(3600, totalSec)));
                                }}
                                style={{ fontSize: '0.82rem' }}
                              >
                                <option value="minutes">{_ts('minutes_f670ea')}</option>
                                <option value="seconds">{_ts('seconds_8f19a8')}</option>
                              </select>
                              <span className="text-muted text-xs">
                                {_ts('min_10s_max_60m_84daec')}
                              </span>
                            </div>
                          )}
                        </div>
                      </div>
                    )}

                    {/* AI + Manual Supervised Mode Information (No Warning Interval) */}
                    {proctoringMode === 'combined' && (
                      <div
                        style={{
                          marginTop: '12px',
                          padding: '12px 14px',
                          borderRadius: '8px',
                          background: 'rgba(99, 102, 241, 0.08)',
                          border: '1px solid rgba(99, 102, 241, 0.25)',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '6px',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '6px' }}>
                          <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--primary)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <Shield size={15} color="var(--primary)" /> {_ts('supervised_mode_no_warning_inter_cc9b0b')}
                          </span>
                          <span className="badge badge-info" style={{ fontSize: '0.68rem', padding: '2px 8px' }}>
                            {_ts('admin_trainer_control_94ccb9')}
                          </span>
                        </div>
                        <p className="text-muted text-xs" style={{ margin: 0, lineHeight: 1.45 }}>
                          {_ts('in_ai_manual_mode_automated_stud_97bfb5')} <strong>{_ts('admin_trainer_live_proctoring_wa_9a2426')}</strong> {_ts('in_real_time_the_invigilator_rev_bb2a2d')}
                        </p>
                      </div>
                    )}
                  </div>
                )}

                {/* Google Meet Room Assignment (When Manual or Combined is selected) */}
                {(proctoringMode === 'manual' || proctoringMode === 'combined') && (
                  <div
                    style={{
                      background: 'rgba(16, 185, 129, 0.06)',
                      border: '1px solid rgba(16, 185, 129, 0.3)',
                      borderRadius: 'var(--radius-sm)',
                      padding: '14px 16px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '10px',
                      marginBottom: '12px'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                      <div style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <GoogleMeetIcon size={16} /> {_ts('fixed_google_meet_invigilation_r_ad3d65')}
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <button
                          type="button"
                          onClick={() => handleGenerateMeetLink()}
                          className="btn btn-primary btn-xs"
                          style={{
                            fontSize: '0.74rem',
                            padding: '4px 10px',
                            gap: '4px',
                            background: 'linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%)',
                            color: '#fff',
                            fontWeight: 700,
                            border: 'none',
                          }}
                          title={_ts('generate_a_fixed_google_meet_roo_bdf31d')}
                        >
                          <span>⚡</span> {_ts('generate_meet_link_15b6a1')}
                        </button>
                        <a
                          href="https://meet.google.com/new"
                          target="_blank"
                          rel="noreferrer"
                          className="btn btn-secondary btn-xs"
                          style={{ fontSize: '0.72rem', padding: '4px 8px', gap: '4px', textDecoration: 'none' }}
                          title={_ts('create_an_instant_room_in_google_d4461e')}
                        >
                          <ExternalLink size={12} /> {_ts('create_on_google_56825e')}
                        </a>
                      </div>
                    </div>

                    <div style={{ display: 'flex', gap: '8px' }}>
                      <input
                        type="text"
                        className="input"
                        placeholder={_ts('paste_or_click_generate_meet_lin_ee5081')}
                        value={jitsiRoomId.startsWith('vl-exam-') ? '' : jitsiRoomId}
                        onChange={(e) => setJitsiRoomId(e.target.value.trim())}
                        style={{ fontSize: '0.82rem', flex: 1, fontFamily: 'monospace' }}
                      />
                      {jitsiRoomId && !jitsiRoomId.startsWith('vl-exam-') && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard.writeText(jitsiRoomId);
                              setCopyMeetNotice(true);
                              setTimeout(() => setCopyMeetNotice(false), 2000);
                            }}
                            className="btn btn-secondary btn-sm"
                            style={{ padding: '0 10px', fontSize: '0.74rem' }}
                            title={_ts('copy_google_meet_link_7933ca')}
                          >
                            {copyMeetNotice ? <Check size={13} color="#22c55e" /> : <Copy size={13} />}
                            <span>{copyMeetNotice ? _ts('copied_a588b1') : _ts('copy_5fb635')}</span>
                          </button>
                          <a
                            href={jitsiRoomId.startsWith('http') ? jitsiRoomId : `https://meet.google.com/${jitsiRoomId}`}
                            target="_blank"
                            rel="noreferrer"
                            className="btn btn-secondary btn-sm"
                            style={{ padding: '0 10px', fontSize: '0.74rem', textDecoration: 'none' }}
                            title={_ts('test_open_meeting_in_google_meet_727abf')}
                          >
                            <ExternalLink size={13} />
                            <span>{_ts('test_0cbc66')}</span>
                          </a>
                        </>
                      )}
                    </div>

                    <div style={{ fontSize: '0.72rem', color: '#94a3b8', display: 'flex', alignItems: 'center', gap: '6px', lineHeight: 1.4 }}>
                      <span style={{ color: '#22c55e', fontWeight: 600 }}>{_ts('fixed_stored_12fe6a')}</span>
                      {_ts('this_meeting_link_is_permanently_fc9429')}
                    </div>
                  </div>
                )}

                {/* AI Evaluation Assistance Toggle */}
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', marginTop: '8px' }}>
                  <input
                    type="checkbox"
                    checked={aiGradingEnabled}
                    onChange={(e) => setAiGradingEnabled(e.target.checked)}
                    style={{ accentColor: 'var(--primary)' }}
                  />
                  <span style={{ fontWeight: 600, fontSize: '0.85rem' }}>{_ts('enable_ai_assisted_evaluation_su_071c02')}</span>
                </label>
              </div>

              {/* Proceed Action Button */}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px' }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={onClose}
                >
                  {_ts('cancel_ea4788')}
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => {
                    const durVal = parseInt(rawDuration, 10);
                    const totVal = parseInt(rawTotalMarks, 10);
                    const passVal = parseInt(rawPassMarks, 10);
                    const attVal = parseInt(rawMaxAttempts, 10);
                    const qCountVal = parseInt(rawTargetQuestions, 10);

                    if (isNaN(durVal) || durVal < 1) {
                      alert('Duration must be a positive integer (at least 1 minute).');
                      return;
                    }
                    if (isNaN(totVal) || totVal < 1) {
                      alert('Total Marks must be a positive integer.');
                      return;
                    }
                    if (isNaN(passVal) || passVal < 1) {
                      alert('Pass Marks must be at least 1.');
                      return;
                    }
                    if (passVal > totVal) {
                      alert(`Pass Marks (${passVal}) cannot exceed Total Marks (${totVal}).`);
                      return;
                    }
                    if (isNaN(attVal) || attVal < 1) {
                      alert('Max Attempts must be at least 1.');
                      return;
                    }
                    if (isNaN(qCountVal) || qCountVal < 1 || qCountVal > MAX_ASSESSMENT_QUESTIONS) {
                      alert(`Target Questions Limit must be between 1 and ${MAX_ASSESSMENT_QUESTIONS}.`);
                      return;
                    }

                    if (selectedMode === 'bulk') setStep('bulk_import');
                    else if (selectedMode === 'ai') setStep('ai_config');
                    else setStep('manual_builder');
                  }}
                >
                  {_ts('continue_to_question_creation_b9fd3a')} <ArrowRight size={16} />
                </button>
              </div>
            </div>
          )}

          {/* ============================================================== */}
          {/* STEP 2A: BULK QUESTION IMPORT WORKFLOW                         */}
          {/* ============================================================== */}
          {step === 'bulk_import' && (
            <div>
              {/* Template Download Bar */}
              <div
                style={{
                  background: 'rgba(6, 182, 212, 0.08)',
                  border: '1px solid rgba(6, 182, 212, 0.3)',
                  borderRadius: 'var(--radius-lg)',
                  padding: '16px 20px',
                  marginBottom: '20px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: '12px'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <FileSpreadsheet size={24} color="var(--accent-cyan)" />
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '0.95rem' }}>
                      {_ts('standard_question_import_templat_6b7327')}
                    </div>
                    <div className="text-muted text-xs">
                      {_ts('required_columns_question_text_q_fe1738')}
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: '8px' }}>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={downloadExcelTemplate}
                    style={{ gap: '6px' }}
                  >
                    <Download size={14} /> {_ts('download_excel_xlsx_f1607a')}
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={downloadCsvTemplate}
                    style={{ gap: '6px' }}
                  >
                    <Download size={14} /> {_ts('download_csv_csv_5b61e5')}
                  </button>
                </div>
              </div>

              {/* Upload Dropzone */}
              <div className="card" style={{ padding: '20px', background: 'var(--bg-card)', marginBottom: '20px' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px' }}>
                  <h4 style={{ fontSize: '0.95rem', margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <UploadCloud size={18} color="var(--accent-cyan)" />
                    {_ts('upload_questions_file_xlsx_csv_o_a9af86')}
                  </h4>
                  {bulkSummary && (
                    <span className="badge text-xs" style={{ background: 'rgba(6, 182, 212, 0.15)', color: 'var(--accent-cyan)' }}>
                      {bulkSummary.totalDetected} {_ts('questions_detected_adb3c9')}
                    </span>
                  )}
                </div>

                <div
                  onDragOver={(e) => { e.preventDefault(); setIsDragOver(true); }}
                  onDragLeave={() => setIsDragOver(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setIsDragOver(false);
                    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
                      handleBulkFileSelected(e.dataTransfer.files[0]);
                    }
                  }}
                  onClick={() => bulkFileInputRef.current?.click()}
                  style={{
                    border: isDragOver
                      ? '2px dashed var(--accent-cyan)'
                      : bulkSummary
                      ? '2px solid rgba(6, 182, 212, 0.4)'
                      : '2px dashed var(--border-light)',
                    background: isDragOver
                      ? 'rgba(6, 182, 212, 0.08)'
                      : 'var(--bg-input)',
                    borderRadius: 'var(--radius-lg)',
                    padding: '24px 20px',
                    textAlign: 'center',
                    cursor: 'pointer',
                    transition: 'all 0.2s ease'
                  }}
                >
                  <input
                    ref={bulkFileInputRef}
                    type="file"
                    accept=".xlsx,.xls,.csv,.docx"
                    style={{ display: 'none' }}
                    onChange={(e) => {
                      if (e.target.files && e.target.files[0]) {
                        handleBulkFileSelected(e.target.files[0]);
                      }
                    }}
                  />

                  {isBulkParsing ? (
                    <div>
                      <RefreshCw size={28} className="spin" color="var(--accent-cyan)" style={{ margin: '0 auto 10px auto' }} />
                      <div style={{ fontWeight: 600, fontSize: '0.95rem' }}>{bulkProgressText}</div>
                      <div className="text-muted text-xs">{_ts('parsing_question_records_validat_f4f7ef')}</div>
                    </div>
                  ) : bulkSummary ? (
                    <div>
                      <div
                        style={{
                          width: '40px',
                          height: '40px',
                          borderRadius: '50%',
                          background: 'rgba(6, 182, 212, 0.15)',
                          color: 'var(--accent-cyan)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          margin: '0 auto 8px auto'
                        }}
                      >
                        <FileCheck size={22} />
                      </div>
                      <div style={{ fontWeight: 700, fontSize: '1rem', color: 'var(--text-main)', marginBottom: '4px' }}>
                        {bulkSummary.fileName}
                      </div>
                      <div className="text-muted text-xs" style={{ marginBottom: '10px' }}>
                        {(bulkSummary.fileSize / 1024).toFixed(1)} {_ts('kb_bull_48cf26')} {bulkSummary.fileType} {_ts('format_bull_320e9a')} {bulkSummary.totalDetected} {_ts('questions_read_f246ca')}
                      </div>
                      <button
                        type="button"
                        className="btn btn-secondary text-xs"
                        onClick={(e) => {
                          e.stopPropagation();
                          bulkFileInputRef.current?.click();
                        }}
                      >
                        {_ts('choose_different_file_41a094')}
                      </button>
                    </div>
                  ) : (
                    <div>
                      <UploadCloud size={32} color="var(--text-muted)" style={{ margin: '0 auto 8px auto' }} />
                      <div style={{ fontWeight: 600, fontSize: '0.92rem', marginBottom: '4px' }}>
                        {_ts('drag_drop_your_question_spreadsh_961647')} <span style={{ color: 'var(--accent-cyan)' }}>{_ts('browse_beef87')}</span>
                      </div>
                      <div className="text-muted text-xs">
                        {_ts('supports_excel_xlsx_csv_csv_and__9089e9')}
                      </div>
                    </div>
                  )}
                </div>

                {bulkError && (
                  <div
                    style={{
                      marginTop: '14px',
                      padding: '10px 14px',
                      background: 'var(--danger-bg)',
                      border: '1px solid var(--danger-border)',
                      borderRadius: 'var(--radius-md)',
                      color: 'var(--danger)',
                      fontSize: '0.85rem',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px'
                    }}
                  >
                    <AlertTriangle size={16} />
                    <span>{bulkError}</span>
                  </div>
                )}
              </div>

              {/* Summary Stats & Downloadable Reports */}
              {bulkSummary && (
                <div style={{ marginBottom: '20px' }}>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '10px', marginBottom: '14px' }}>
                    <div style={{ padding: '12px', background: 'var(--bg-input)', borderRadius: 'var(--radius-md)', textAlign: 'center' }}>
                      <div className="text-muted text-xs font-semibold">{_ts('total_detected_b91209')}</div>
                      <div style={{ fontSize: '1.3rem', fontWeight: 800 }}>{bulkSummary.totalDetected}</div>
                    </div>

                    <div style={{ padding: '12px', background: 'var(--bg-input)', borderRadius: 'var(--radius-md)', textAlign: 'center' }}>
                      <div className="text-muted text-xs font-semibold" style={{ color: 'var(--success)' }}>{_ts('valid_questions_c0ba34')}</div>
                      <div style={{ fontSize: '1.3rem', fontWeight: 800, color: 'var(--success)' }}>{bulkSummary.validCount}</div>
                    </div>

                    <div style={{ padding: '12px', background: 'var(--bg-input)', borderRadius: 'var(--radius-md)', textAlign: 'center' }}>
                      <div className="text-muted text-xs font-semibold" style={{ color: 'var(--warning)' }}>{_ts('needs_review_994f19')}</div>
                      <div style={{ fontSize: '1.3rem', fontWeight: 800, color: 'var(--warning)' }}>{bulkSummary.needsReviewCount}</div>
                    </div>

                    <div style={{ padding: '12px', background: 'var(--bg-input)', borderRadius: 'var(--radius-md)', textAlign: 'center' }}>
                      <div className="text-muted text-xs font-semibold" style={{ color: 'var(--accent-purple)' }}>{_ts('duplicates_skipped_0c8dbc')}</div>
                      <div style={{ fontSize: '1.3rem', fontWeight: 800, color: 'var(--accent-purple)' }}>{bulkSummary.duplicateCount}</div>
                    </div>

                    <div style={{ padding: '12px', background: 'var(--bg-input)', borderRadius: 'var(--radius-md)', textAlign: 'center' }}>
                      <div className="text-muted text-xs font-semibold" style={{ color: 'var(--danger)' }}>{_ts('invalid_rows_007fbf')}</div>
                      <div style={{ fontSize: '1.3rem', fontWeight: 800, color: 'var(--danger)' }}>{bulkSummary.invalidCount}</div>
                    </div>
                  </div>

                  {/* Report Download Buttons */}
                  <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', marginBottom: '16px' }}>
                    {bulkSummary.duplicateCount > 0 && (
                      <button
                        type="button"
                        className="btn btn-secondary text-xs"
                        onClick={handleDownloadDuplicateReport}
                        style={{ gap: '6px' }}
                      >
                        <Download size={13} /> {_ts('download_skipped_duplicates_repo_37e1fa')}{bulkSummary.duplicateCount})
                      </button>
                    )}
                    {(bulkSummary.invalidCount > 0 || bulkSummary.needsReviewCount > 0) && (
                      <button
                        type="button"
                        className="btn btn-secondary text-xs"
                        onClick={handleDownloadErrorReport}
                        style={{ gap: '6px' }}
                      >
                        <Download size={13} /> {_ts('download_validation_issues_repor_199456')}{bulkSummary.invalidCount + bulkSummary.needsReviewCount})
                      </button>
                    )}
                  </div>

                  {/* Filter & Selection Bar */}
                  <div className="card" style={{ padding: '14px', background: 'var(--bg-card)', marginBottom: '16px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '12px' }}>
                      {/* Status Tabs */}
                      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          className={`btn btn-sm ${bulkStatusFilter === 'all' ? 'btn-primary' : 'btn-secondary'}`}
                          onClick={() => setBulkStatusFilter('all')}
                        >
                          {_ts('all_c49d0d')}{bulkSummary.items.length})
                        </button>
                        <button
                          type="button"
                          className={`btn btn-sm ${bulkStatusFilter === 'valid' ? 'btn-primary' : 'btn-secondary'}`}
                          onClick={() => setBulkStatusFilter('valid')}
                        >
                          {_ts('valid_9c3c9c')}{bulkSummary.validCount})
                        </button>
                        <button
                          type="button"
                          className={`btn btn-sm ${bulkStatusFilter === 'needs_review' ? 'btn-primary' : 'btn-secondary'}`}
                          onClick={() => setBulkStatusFilter('needs_review')}
                        >
                          {_ts('needs_review_ff4f2e')}{bulkSummary.needsReviewCount})
                        </button>
                        <button
                          type="button"
                          className={`btn btn-sm ${bulkStatusFilter === 'duplicate' ? 'btn-primary' : 'btn-secondary'}`}
                          onClick={() => setBulkStatusFilter('duplicate')}
                        >
                          {_ts('duplicates_33dd92')}{bulkSummary.duplicateCount})
                        </button>
                        <button
                          type="button"
                          className={`btn btn-sm ${bulkStatusFilter === 'invalid' ? 'btn-primary' : 'btn-secondary'}`}
                          onClick={() => setBulkStatusFilter('invalid')}
                        >
                          {_ts('invalid_06af99')}{bulkSummary.invalidCount})
                        </button>
                      </div>

                      {/* Search box */}
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: '200px' }}>
                        <Search size={14} color="var(--text-muted)" />
                        <input
                          type="text"
                          placeholder={_ts('search_questions_or_topic_85f546')}
                          className="form-input text-xs"
                          style={{ padding: '6px 10px' }}
                          value={bulkSearchQuery}
                          onChange={(e) => setBulkSearchQuery(e.target.value)}
                        />
                      </div>
                    </div>

                    {/* Secondary Filters & Selection Actions */}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', borderTop: '1px solid var(--border-subtle)', paddingTop: '10px' }}>
                      <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          className="btn btn-secondary text-xs"
                          onClick={handleSelectAllValidBulk}
                        >
                          {_ts('select_all_valid_ecd8f6')}
                        </button>
                        <button
                          type="button"
                          className="btn btn-secondary text-xs"
                          onClick={handleDeselectAllBulk}
                        >
                          {_ts('deselect_all_ddda55')}
                        </button>

                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <span className="text-muted text-xs">{_ts('select_first_d62ed3')}</span>
                          <input
                            type="number"
                            min="1"
                            max={remainingCapacity}
                            placeholder="e.g. 17"
                            className="form-input text-xs"
                            style={{ width: '70px', padding: '4px 8px' }}
                            value={bulkCustomSelectCount}
                            onChange={(e) => setBulkCustomSelectCount(e.target.value)}
                          />
                          <button
                            type="button"
                            className="btn btn-secondary text-xs"
                            onClick={handleApplyCustomBulkCount}
                          >
                            {_ts('apply_9639e3')}
                          </button>
                        </div>
                      </div>

                      <div style={{ fontSize: '0.85rem' }}>
                        {_ts('selected_e8418a')}{' '}
                        <span style={{ fontWeight: 700, color: 'var(--accent-cyan)' }}>
                          {bulkSelectedIds.size}
                        </span>{' '}
                        {_ts('questions_bull_available_assessm_25aa82')}{' '}
                        <strong>{remainingCapacity}</strong>
                      </div>
                    </div>
                  </div>

                  {/* Questions Preview List */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', maxHeight: '420px', overflowY: 'auto', marginBottom: '20px' }}>
                    {filteredBulkItems.length === 0 ? (
                      <div style={{ textAlign: 'center', padding: '24px', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                        {_ts('no_questions_match_the_current_f_5ca39c')}
                      </div>
                    ) : (
                      filteredBulkItems.map((item) => {
                        const isSelected = bulkSelectedIds.has(item.id);
                        const isSelectable = item.status === 'valid' || item.status === 'needs_review';

                        return (
                          <div
                            key={item.id}
                            style={{
                              padding: '14px',
                              borderRadius: 'var(--radius-md)',
                              background: isSelected ? 'rgba(6, 182, 212, 0.05)' : 'var(--bg-card)',
                              border: isSelected
                                ? '1px solid rgba(6, 182, 212, 0.5)'
                                : '1px solid var(--border-subtle)',
                              display: 'flex',
                              gap: '12px',
                              alignItems: 'flex-start',
                              transition: 'all 0.15s ease'
                            }}
                          >
                            <input
                              type="checkbox"
                              checked={isSelected}
                              disabled={!isSelectable}
                              onChange={() => handleToggleBulkItem(item.id)}
                              style={{
                                accentColor: 'var(--accent-cyan)',
                                width: '18px',
                                height: '18px',
                                cursor: isSelectable ? 'pointer' : 'not-allowed',
                                marginTop: '3px'
                              }}
                            />

                            <div style={{ flex: 1 }}>
                              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px', flexWrap: 'wrap', gap: '6px' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                  <span className="badge badge-draft text-xs">{_ts('row_d02434')}{item.rowNumber}</span>
                                  <span className="badge badge-primary text-xs" style={{ textTransform: 'capitalize' }}>
                                    {item.question.type.replace('_', ' ')}
                                  </span>
                                  <span className="badge text-xs" style={{ textTransform: 'capitalize' }}>
                                    {item.question.difficulty}
                                  </span>
                                  <span className="badge badge-draft text-xs">{item.question.points} {_ts('marks_b6e4b1')}</span>
                                  {item.question.topic && (
                                    <span className="text-muted text-xs">{_ts('bull_8d0ebc')} {item.question.topic}</span>
                                  )}
                                </div>

                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                  {item.status === 'valid' && (
                                    <span className="badge badge-success text-xs">
                                      <CheckCircle2 size={12} /> {_ts('valid_3ac705')}
                                    </span>
                                  )}
                                  {item.status === 'needs_review' && (
                                    <span className="badge badge-warning text-xs">
                                      <AlertTriangle size={12} /> {_ts('needs_review_missing_answer_7d7b46')}
                                    </span>
                                  )}
                                  {item.status === 'duplicate' && (
                                    <span className="badge badge-draft text-xs" style={{ color: 'var(--accent-purple)' }}>
                                      {_ts('skipped_duplicate_bab7f7')}
                                    </span>
                                  )}
                                  {item.status === 'invalid' && (
                                    <span className="badge badge-error text-xs">
                                      <AlertTriangle size={12} /> {_ts('invalid_row_658b35')}
                                    </span>
                                  )}

                                  <button
                                    type="button"
                                    onClick={() => setBulkEditingItem(item)}
                                    style={{
                                      background: 'transparent',
                                      border: 'none',
                                      color: 'var(--primary)',
                                      cursor: 'pointer',
                                      padding: '2px 4px'
                                    }}
                                    title={_ts('edit_question_17c75b')}
                                  >
                                    <Edit3 size={14} />
                                  </button>
                                </div>
                              </div>

                              <p style={{ margin: '0 0 8px 0', fontSize: '0.9rem', lineHeight: '1.4' }}>
                                {item.question.prompt}
                              </p>

                              {/* Options */}
                              {item.question.options && item.question.options.length > 0 && (
                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '6px', marginBottom: '8px' }}>
                                  {item.question.options.map((opt, optIdx) => (
                                    <div
                                      key={opt.id}
                                      style={{
                                        fontSize: '0.8rem',
                                        padding: '4px 8px',
                                        borderRadius: 'var(--radius-sm)',
                                        background: opt.isCorrect ? 'rgba(16, 185, 129, 0.12)' : 'var(--bg-input)',
                                        color: opt.isCorrect ? 'var(--success)' : 'var(--text-main)',
                                        border: opt.isCorrect ? '1px solid var(--success-border)' : '1px solid var(--border-subtle)',
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '6px'
                                      }}
                                    >
                                      <strong>{String.fromCharCode(65 + optIdx)}.</strong>
                                      <span>{opt.text}</span>
                                      {opt.isCorrect && <Check size={12} />}
                                    </div>
                                  ))}
                                </div>
                              )}

                              {item.question.correctAnswer && !item.question.options && (
                                <div style={{ fontSize: '0.82rem', color: 'var(--success)', marginBottom: '4px' }}>
                                  <strong>{_ts('expected_answer_80fd2d')}</strong> {item.question.correctAnswer}
                                </div>
                              )}

                              {/* Issues / Duplicate Alert */}
                              {item.issues.length > 0 && (
                                <div
                                  style={{
                                    fontSize: '0.78rem',
                                    color: item.status === 'invalid' ? 'var(--danger)' : 'var(--warning)',
                                    background: item.status === 'invalid' ? 'var(--danger-bg)' : 'var(--warning-bg)',
                                    padding: '4px 8px',
                                    borderRadius: 'var(--radius-sm)',
                                    marginTop: '4px'
                                  }}
                                >
                                  {item.issues.join(' | ')}
                                </div>
                              )}
                              {item.duplicateReason && (
                                <div
                                  style={{
                                    fontSize: '0.78rem',
                                    color: 'var(--accent-purple)',
                                    background: 'rgba(139, 92, 246, 0.12)',
                                    padding: '4px 8px',
                                    borderRadius: 'var(--radius-sm)',
                                    marginTop: '4px'
                                  }}
                                >
                                  {item.duplicateReason}
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              )}

              {/* Bottom Actions */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setStep('mode_select')}
                >
                  <ArrowLeft size={16} /> {_ts('back_to_method_select_4909dc')}
                </button>

                <div style={{ display: 'flex', gap: '10px' }}>
                  {questions.length > 0 && (
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() => setStep('review_edit')}
                    >
                      {_ts('view_current_questions_fb9a79')}{questions.length})
                    </button>
                  )}

                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={!bulkSummary || bulkSelectedIds.size === 0}
                    onClick={handleImportSelectedQuestions}
                  >
                    {_ts('import_selected_1366b0')}{bulkSelectedIds.size}{_ts('questions_990e3b')} <ArrowRight size={16} />
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Inline Edit Modal for Bulk Import Item */}
          {bulkEditingItem && (
            <div
              className="modal-overlay"
              style={{ zIndex: 1400 }}
              onClick={() => setBulkEditingItem(null)}
            >
              <div
                className="modal-card"
                style={{ maxWidth: '640px' }}
                onClick={(e) => e.stopPropagation()}
              >
                <div className="modal-header">
                  <h3 style={{ fontSize: '1.1rem', margin: 0 }}>
                    {_ts('edit_row_d6d410')}{bulkEditingItem.rowNumber} {_ts('question_a97ea5')}
                  </h3>
                  <button onClick={() => setBulkEditingItem(null)} style={{ color: 'var(--text-muted)' }}>
                    <X size={20} />
                  </button>
                </div>

                <div className="modal-body">
                  <div className="form-group">
                    <label className="form-label text-xs">{_ts('question_text_87889e')}</label>
                    <textarea
                      rows={3}
                      className="form-input text-sm"
                      value={bulkEditingItem.question.prompt}
                      onChange={(e) => {
                        const val = e.target.value;
                        setBulkEditingItem({
                          ...bulkEditingItem,
                          question: { ...bulkEditingItem.question, prompt: val }
                        });
                      }}
                    />
                  </div>

                  <div className="grid-2" style={{ gap: '10px', marginBottom: '10px' }}>
                    <div className="form-group" style={{ marginBottom: 0 }}>
                      <label className="form-label text-xs">{_ts('marks_b6e4b1')}</label>
                      <input
                        type="number"
                        min="1"
                        className="form-input text-sm"
                        value={bulkEditingItem.question.points}
                        onChange={(e) => {
                          const val = parseInt(e.target.value) || 5;
                          setBulkEditingItem({
                            ...bulkEditingItem,
                            question: { ...bulkEditingItem.question, points: val }
                          });
                        }}
                      />
                    </div>
                    <div className="form-group" style={{ marginBottom: 0 }}>
                      <label className="form-label text-xs">{_ts('difficulty_7b29ca')}</label>
                      <select
                        className="form-select text-sm"
                        value={bulkEditingItem.question.difficulty}
                        onChange={(e) => {
                          const val = e.target.value as any;
                          setBulkEditingItem({
                            ...bulkEditingItem,
                            question: { ...bulkEditingItem.question, difficulty: val }
                          });
                        }}
                      >
                        <option value="easy">{_ts('easy_7f9439')}</option>
                        <option value="medium">{_ts('medium_87f8a6')}</option>
                        <option value="hard">{_ts('hard_365618')}</option>
                      </select>
                    </div>
                  </div>

                  {/* Options */}
                  {bulkEditingItem.question.options && bulkEditingItem.question.options.length > 0 && (
                    <div style={{ marginBottom: '10px' }}>
                      <label className="form-label text-xs">
                        {_ts('options_designated_correct_answe_11e154')}
                      </label>
                      {bulkEditingItem.question.options.map((opt, optIdx) => (
                        <div key={opt.id} style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
                          <input
                            type={bulkEditingItem.question.type === 'single_choice' || bulkEditingItem.question.type === 'true_false' ? 'radio' : 'checkbox'}
                            name={`edit-bulk-opt-${bulkEditingItem.id}`}
                            checked={opt.isCorrect}
                            onChange={() => {
                              const updated = bulkEditingItem.question.options!.map((o) =>
                                bulkEditingItem.question.type === 'single_choice' || bulkEditingItem.question.type === 'true_false'
                                  ? { ...o, isCorrect: o.id === opt.id }
                                  : o.id === opt.id
                                  ? { ...o, isCorrect: !o.isCorrect }
                                  : o
                              );
                              setBulkEditingItem({
                                ...bulkEditingItem,
                                question: { ...bulkEditingItem.question, options: updated }
                              });
                            }}
                            style={{ accentColor: 'var(--primary)', width: '16px', height: '16px', cursor: 'pointer' }}
                          />
                          <input
                            type="text"
                            className="form-input text-xs"
                            value={opt.text}
                            onChange={(e) => {
                              const val = e.target.value;
                              const updated = bulkEditingItem.question.options!.map((o) => (o.id === opt.id ? { ...o, text: val } : o));
                              setBulkEditingItem({
                                ...bulkEditingItem,
                                question: { ...bulkEditingItem.question, options: updated }
                              });
                            }}
                          />
                        </div>
                      ))}
                    </div>
                  )}

                  {bulkEditingItem.question.type === 'short_answer' && (
                    <div className="form-group">
                      <label className="form-label text-xs">{_ts('expected_correct_answer_543c0e')}</label>
                      <input
                        type="text"
                        className="form-input text-xs"
                        value={bulkEditingItem.question.correctAnswer || ''}
                        onChange={(e) => {
                          const val = e.target.value;
                          setBulkEditingItem({
                            ...bulkEditingItem,
                            question: { ...bulkEditingItem.question, correctAnswer: val }
                          });
                        }}
                      />
                    </div>
                  )}
                </div>

                <div className="modal-footer">
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => setBulkEditingItem(null)}
                  >
                    {_ts('cancel_ea4788')}
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={handleSaveBulkEditingItem}
                  >
                    {_ts('save_changes_resolve_review_72b47c')}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ============================================================== */}
          {/* STEP 2B: OPTION 2 - AI QUESTION GENERATION                     */}
          {/* ============================================================== */}
          {step === 'ai_config' && (
            <div>
              {/* AI Source Selector Tabs: Document vs Video */}
              <div
                style={{
                  display: 'flex',
                  gap: '8px',
                  background: 'var(--bg-input)',
                  padding: '6px',
                  borderRadius: 'var(--radius-lg)',
                  marginBottom: '20px',
                  border: '1px solid var(--border-subtle)'
                }}
              >
                <button
                  type="button"
                  onClick={() => setAiSourceType('document')}
                  style={{
                    flex: 1,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '8px',
                    padding: '10px 16px',
                    borderRadius: 'var(--radius-md)',
                    border: 'none',
                    fontWeight: 600,
                    fontSize: '0.88rem',
                    cursor: 'pointer',
                    background: aiSourceType === 'document' ? 'var(--primary)' : 'transparent',
                    color: aiSourceType === 'document' ? '#ffffff' : 'var(--text-muted)',
                    boxShadow: aiSourceType === 'document' ? '0 2px 8px rgba(99, 102, 241, 0.3)' : 'none',
                    transition: 'all 0.2s ease'
                  }}
                >
                  <FileText size={16} /> {_ts('learning_document_pdf_docx_txt_d6231b')}
                  {uploadedDoc && <CheckCircle2 size={14} color="#ffffff" />}
                </button>

                <button
                  type="button"
                  onClick={() => setAiSourceType('video')}
                  style={{
                    flex: 1,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '8px',
                    padding: '10px 16px',
                    borderRadius: 'var(--radius-md)',
                    border: 'none',
                    fontWeight: 600,
                    fontSize: '0.88rem',
                    cursor: 'pointer',
                    background: aiSourceType === 'video' ? 'var(--primary)' : 'transparent',
                    color: aiSourceType === 'video' ? '#ffffff' : 'var(--text-muted)',
                    boxShadow: aiSourceType === 'video' ? '0 2px 8px rgba(99, 102, 241, 0.3)' : 'none',
                    transition: 'all 0.2s ease'
                  }}
                >
                  <Video size={16} /> {_ts('learning_video_mp4_webm_mov_0d2e23')}
                  <span
                    style={{
                      background: aiSourceType === 'video' ? 'rgba(255,255,255,0.25)' : 'rgba(99, 102, 241, 0.15)',
                      color: aiSourceType === 'video' ? '#ffffff' : 'var(--primary)',
                      fontSize: '0.7rem',
                      padding: '2px 7px',
                      borderRadius: '10px',
                      fontWeight: 700
                    }}
                  >
                    {_ts('local_ai_20d2ce')}
                  </span>
                  {videoFile && <CheckCircle2 size={14} color="#ffffff" />}
                </button>
              </div>

              {/* 1. DOCUMENT UPLOAD CARD (Active when aiSourceType === 'document') */}
              {aiSourceType === 'document' && (
                <div className="card" style={{ padding: '20px', background: 'var(--bg-card)', marginBottom: '20px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px' }}>
                    <h4 style={{ fontSize: '0.95rem', margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <Upload size={18} color="var(--primary)" />
                      {_ts('upload_learning_document_pdf_doc_10bb59')}
                    </h4>
                    {uploadedDoc && (
                      <span className="badge badge-active text-xs">
                        <CheckCircle2 size={12} /> {(uploadedDoc.wordCount || 0).toLocaleString()} {_ts('words_extracted_bd1c36')}
                      </span>
                    )}
                  </div>

                  <div
                    onDragOver={(e) => { e.preventDefault(); setIsDragOver(true); }}
                    onDragLeave={() => setIsDragOver(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setIsDragOver(false);
                      if (e.dataTransfer.files && e.dataTransfer.files[0]) {
                        handleAiFileChange(e.dataTransfer.files[0]);
                      }
                    }}
                    onClick={() => aiFileInputRef.current?.click()}
                    style={{
                      border: isDragOver
                        ? '2px dashed var(--primary)'
                        : uploadedDoc
                        ? '2px solid var(--success-border)'
                        : '2px dashed var(--border-light)',
                      background: isDragOver
                        ? 'rgba(99, 102, 241, 0.08)'
                        : uploadedDoc
                        ? 'rgba(16, 185, 129, 0.05)'
                        : 'var(--bg-input)',
                      borderRadius: 'var(--radius-lg)',
                      padding: '28px 20px',
                      textAlign: 'center',
                      cursor: 'pointer',
                      transition: 'all 0.2s ease'
                    }}
                  >
                    <input
                      ref={aiFileInputRef}
                      type="file"
                      accept=".pdf,.docx,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
                      style={{ display: 'none' }}
                      onChange={(e) => {
                        if (e.target.files && e.target.files[0]) {
                          handleAiFileChange(e.target.files[0]);
                        }
                      }}
                    />

                    {isUploading ? (
                      <div>
                        <RefreshCw size={32} className="spin" color="var(--primary)" style={{ margin: '0 auto 12px auto' }} />
                        <div style={{ fontWeight: 600, fontSize: '0.95rem', marginBottom: '6px' }}>{uploadStageText}</div>
                        <div
                          style={{
                            width: '260px',
                            height: '8px',
                            background: 'var(--border-subtle)',
                            borderRadius: '4px',
                            margin: '8px auto',
                            overflow: 'hidden'
                          }}
                        >
                          <div
                            style={{
                              width: `${uploadProgress}%`,
                              height: '100%',
                              background: 'var(--primary)',
                              transition: 'width 0.3s ease'
                            }}
                          />
                        </div>
                        <span className="text-muted text-xs">{uploadProgress}{_ts('complete_6f316b')}</span>
                      </div>
                    ) : uploadedDoc ? (
                      <div>
                        <div
                          style={{
                            width: '44px',
                            height: '44px',
                            borderRadius: '50%',
                            background: 'rgba(16, 185, 129, 0.15)',
                            color: 'var(--success)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            margin: '0 auto 10px auto'
                          }}
                        >
                          <FileCheck size={24} />
                        </div>
                        <div style={{ fontWeight: 600, fontSize: '1rem', color: 'var(--text-main)', marginBottom: '4px' }}>
                          {uploadedDoc.name}
                        </div>
                        <div className="text-muted text-xs" style={{ marginBottom: '12px' }}>
                          {(uploadedDoc.size / 1024).toFixed(1)} {_ts('kb_bull_48cf26')} {uploadedDoc.type} {_ts('bull_8d0ebc')} {(uploadedDoc.wordCount || 0).toLocaleString()} {_ts('words_bull_86811f')} {uploadedDoc.pageCount ? `${uploadedDoc.pageCount} pages` : _ts('plain_text_stream_2b8bd1')}
                        </div>
                        <button
                          type="button"
                          className="btn btn-secondary text-xs"
                          onClick={(e) => {
                            e.stopPropagation();
                            aiFileInputRef.current?.click();
                          }}
                        >
                          {_ts('change_document_f0c4b9')}
                        </button>
                      </div>
                    ) : (
                      <div>
                        <Upload size={36} color="var(--text-muted)" style={{ margin: '0 auto 10px auto' }} />
                        <div style={{ fontWeight: 600, fontSize: '0.95rem', marginBottom: '4px' }}>
                          {_ts('drag_drop_curriculum_document_or_5b484c')} <span style={{ color: 'var(--primary)' }}>{_ts('browse_beef87')}</span>
                        </div>
                        <div className="text-muted text-xs">
                          {_ts('supports_pdf_pdf_microsoft_word__ccc5b1')}
                        </div>
                      </div>
                    )}
                  </div>

                  {uploadError && (
                    <div
                      style={{
                        marginTop: '12px',
                        padding: '10px 14px',
                        background: 'var(--danger-bg)',
                        border: '1px solid var(--danger-border)',
                        borderRadius: 'var(--radius-md)',
                        color: 'var(--danger)',
                        fontSize: '0.85rem',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px'
                      }}
                    >
                      <AlertTriangle size={16} />
                      <span>{uploadError}</span>
                    </div>
                  )}
                </div>
              )}

              {/* 2. VIDEO UPLOAD & PROCESSING CARD (Active when aiSourceType === 'video') */}
              {aiSourceType === 'video' && (
                <div className="card" style={{ padding: '20px', background: 'var(--bg-card)', marginBottom: '20px' }}>
                  {/* Service Connectivity Banner */}
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '12px 16px',
                      background: aiBackendStatus?.available ? 'rgba(16, 185, 129, 0.08)' : 'rgba(239, 68, 68, 0.08)',
                      border: aiBackendStatus?.available ? '1px solid rgba(16, 185, 129, 0.25)' : '1px solid rgba(239, 68, 68, 0.25)',
                      borderRadius: 'var(--radius-md)',
                      marginBottom: '16px',
                      fontSize: '0.82rem',
                      gap: '12px',
                      flexWrap: 'wrap'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flex: 1, minWidth: '240px' }}>
                      <span
                        style={{
                          width: '10px',
                          height: '10px',
                          borderRadius: '50%',
                          background: aiBackendStatus?.available ? 'var(--success, #10b981)' : 'var(--danger, #ef4444)',
                          boxShadow: aiBackendStatus?.available ? '0 0 10px rgba(16, 185, 129, 0.8)' : 'none',
                          flexShrink: 0
                        }}
                      />
                      <div>
                        <div style={{ fontWeight: 600, color: aiBackendStatus?.available ? 'var(--success, #10b981)' : 'inherit' }}>
                          {aiBackendStatus?.available
                            ? _ts('local_ai_processing_engine_onlin_e360e2')
                            : _ts('local_ai_processing_service_offl_e9ecc0')}
                        </div>
                        <div className="text-muted text-xs" style={{ marginTop: '2px', wordBreak: 'break-word' }}>
                          {aiBackendStatus?.message ? (
                            <span>{aiBackendStatus.message}</span>
                          ) : (
                            <span>{_ts('target_f1a035')} {getAiServiceUrl()} {_ts('bull_ffmpeg_bull_faster_whisper__fbff6c')}</span>
                          )}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      disabled={isPinging}
                      style={{
                        fontSize: '0.75rem',
                        padding: '5px 12px',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '6px',
                        cursor: isPinging ? 'not-allowed' : 'pointer',
                        opacity: isPinging ? 0.7 : 1,
                        flexShrink: 0
                      }}
                      onClick={handleTestPing}
                      title={`Ping health endpoint at ${getAiServiceUrl()}/health`}
                    >
                      <RefreshCw size={13} className={isPinging ? 'spin-animation' : ''} />
                      {isPinging ? 'Pinging...' : _ts('test_ping_21fff2')}
                    </button>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px' }}>
                    <h4 style={{ fontSize: '0.95rem', margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <Video size={18} color="var(--primary)" />
                      {_ts('upload_learning_video_mp4_webm_m_0bb470')}
                    </h4>
                    {videoFile && (
                      <span className="badge badge-active text-xs">
                        <CheckCircle2 size={12} /> {(videoFile.size / (1024 * 1024)).toFixed(1)} {_ts('mb_video_ready_14c9fd')}
                      </span>
                    )}
                  </div>

                  {/* Hidden File Input */}
                  <input
                    ref={videoFileInputRef}
                    type="file"
                    accept=".mp4,.webm,.mov,.mkv,video/mp4,video/webm,video/quicktime,video/x-matroska"
                    style={{ display: 'none' }}
                    onChange={(e) => {
                      if (e.target.files && e.target.files[0]) {
                        handleVideoFileChange(e.target.files[0]);
                      }
                    }}
                  />

                  {/* Video Drag & Drop or Video Player Preview */}
                  {videoFile && videoPreviewUrl ? (
                    <div
                      style={{
                        border: '1px solid var(--border-subtle)',
                        borderRadius: 'var(--radius-lg)',
                        background: 'var(--bg-input)',
                        padding: '16px',
                        marginBottom: '16px'
                      }}
                    >
                      <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap', alignItems: 'flex-start' }}>
                        {/* Video Player */}
                        <div
                          style={{
                            width: '280px',
                            maxHeight: '170px',
                            borderRadius: 'var(--radius-md)',
                            overflow: 'hidden',
                            background: '#000',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            flexShrink: 0
                          }}
                        >
                          <video
                            ref={videoPlayerRef}
                            src={videoPreviewUrl}
                            controls
                            style={{ width: '100%', maxHeight: '170px', objectFit: 'contain' }}
                            onLoadedMetadata={(e) => {
                              const el = e.currentTarget;
                              setVideoDuration(el.duration);
                            }}
                          />
                        </div>

                        {/* Video Info & Controls */}
                        <div style={{ flex: 1, minWidth: '220px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
                            <Film size={18} color="var(--primary)" />
                            <h5 style={{ margin: 0, fontSize: '0.98rem', fontWeight: 700, wordBreak: 'break-all' }}>
                              {videoFile.name}
                            </h5>
                          </div>

                          <div className="text-muted text-xs" style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', marginBottom: '12px' }}>
                            <span>{_ts('size_af6459')} <strong>{(videoFile.size / (1024 * 1024)).toFixed(2)} {_ts('mb_8d8fcc')}</strong></span>
                            <span>{_ts('format_fb2ea7')} <strong>{videoFile.type || 'video/mp4'}</strong></span>
                            {videoDuration > 0 && (
                              <span>{_ts('duration_683115')} <strong>{Math.floor(videoDuration / 60)}m {Math.floor(videoDuration % 60)}s</strong></span>
                            )}
                          </div>

                          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                            <button
                              type="button"
                              className="btn btn-secondary text-xs"
                              disabled={isVideoProcessing}
                              onClick={() => setIsVideoCropModalOpen(true)}
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '5px',
                                color: 'var(--primary, #6366f1)',
                                borderColor: 'var(--primary, #6366f1)',
                                fontWeight: 600,
                              }}
                              title={_ts('trim_duration_crop_aspect_ratio__b15ea6')}
                            >
                              <Scissors size={13} />
                              {_ts('edit_crop_video_11286e')}
                            </button>
                            <button
                              type="button"
                              className="btn btn-secondary text-xs"
                              disabled={isVideoProcessing}
                              onClick={() => videoFileInputRef.current?.click()}
                            >
                              {_ts('replace_video_26e31e')}
                            </button>
                            <button
                              type="button"
                              className="btn btn-secondary text-xs"
                              disabled={isVideoProcessing}
                              onClick={handleRemoveVideo}
                              style={{ color: 'var(--danger)' }}
                            >
                              {_ts('remove_video_9abfff')}
                            </button>
                          </div>

                          {videoCropMetadata && (
                            <div
                              style={{
                                marginTop: '10px',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '6px',
                                padding: '4px 10px',
                                borderRadius: '6px',
                                background: 'rgba(99, 102, 241, 0.12)',
                                border: '1px solid rgba(99, 102, 241, 0.3)',
                                color: 'var(--primary, #6366f1)',
                                fontSize: '0.74rem',
                                fontWeight: 600,
                              }}
                            >
                              <Scissors size={12} />
                              <span>
                                {_ts('cropped_0ea9a2')} {Math.floor(videoCropMetadata.startTime || 0)}s - {Math.floor(videoCropMetadata.endTime || 0)}s ({videoCropMetadata.aspectRatio || 'Original'})
                              </span>
                              <span style={{ color: 'var(--text-muted, #94a3b8)', fontWeight: 400 }}>
                                {_ts('bull_auto_compress_420p_sd_enabl_bc56df')}
                              </span>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div
                      onDragOver={(e) => { e.preventDefault(); setIsDragOver(true); }}
                      onDragLeave={() => setIsDragOver(false)}
                      onDrop={(e) => {
                        e.preventDefault();
                        setIsDragOver(false);
                        if (e.dataTransfer.files && e.dataTransfer.files[0]) {
                          handleVideoFileChange(e.dataTransfer.files[0]);
                        }
                      }}
                      onClick={() => videoFileInputRef.current?.click()}
                      style={{
                        border: isDragOver
                          ? '2px dashed var(--primary)'
                          : '2px dashed var(--border-light)',
                        background: isDragOver
                          ? 'rgba(99, 102, 241, 0.08)'
                          : 'var(--bg-input)',
                        borderRadius: 'var(--radius-lg)',
                        padding: '28px 20px',
                        textAlign: 'center',
                        cursor: 'pointer',
                        transition: 'all 0.2s ease',
                        marginBottom: '16px'
                      }}
                    >
                      <Video size={40} color="var(--primary)" style={{ margin: '0 auto 10px auto' }} />
                      <div style={{ fontWeight: 600, fontSize: '0.98rem', marginBottom: '4px' }}>
                        {_ts('drag_drop_your_lecture_video_her_0eaae4')} <span style={{ color: 'var(--primary)' }}>{_ts('browse_beef87')}</span>
                      </div>
                      <div className="text-muted text-xs" style={{ marginBottom: '14px' }}>
                        {_ts('supported_formats_mp4_mp4_webm_w_b9f262')}
                      </div>

                      <div
                        onClick={(e) => {
                          e.stopPropagation();
                          handleLoadSampleVideo();
                        }}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px',
                          padding: '6px 14px',
                          background: 'rgba(99, 102, 241, 0.12)',
                          color: 'var(--primary)',
                          borderRadius: '20px',
                          fontSize: '0.8rem',
                          fontWeight: 600,
                          cursor: 'pointer',
                          border: '1px solid rgba(99, 102, 241, 0.3)'
                        }}
                      >
                        <Play size={13} /> {_ts('quick_test_load_sample_learning__8178c2')}
                      </div>
                    </div>
                  )}

                  {/* Language Configuration for Speech Transcription */}
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                      gap: '12px',
                      padding: '14px',
                      background: 'var(--bg-input)',
                      borderRadius: 'var(--radius-md)',
                      marginBottom: '14px'
                    }}
                  >
                    <div>
                      <label className="form-label text-xs" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <Languages size={14} color="var(--primary)" />
                        {_ts('lecture_spoken_language_bce342')}
                      </label>
                      <select
                        className="form-select text-xs"
                        value={videoLanguage}
                        onChange={(e) => setVideoLanguage(e.target.value as any)}
                        disabled={isVideoProcessing}
                      >
                        <option value="auto">{_ts('auto_detect_spoken_language_defa_b8872b')}</option>
                        <option value="en">{_ts('english_en_8973a5')}</option>
                        <option value="te">{_ts('telugu_te_e29086')}</option>
                      </select>
                      <div className="text-muted text-xs" style={{ marginTop: '4px' }}>
                        {_ts('faster_whisper_transcribes_audio_6233d5')}
                      </div>
                    </div>

                    <div>
                      <label className="form-label text-xs">{_ts('audio_processing_pipeline_816526')}</label>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                        <span className="badge badge-active text-xs" style={{ width: 'fit-content' }}>
                          {_ts('ffmpeg_16khz_pcm_wav_extraction_bee207')}
                        </span>
                        <span className="badge badge-primary text-xs" style={{ width: 'fit-content' }}>
                          {_ts('faster_whisper_small_model_fc0087')}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Real-time Video Processing Pipeline Progress */}
                  {isVideoProcessing && (
                    <div
                      style={{
                        padding: '16px',
                        background: 'rgba(99, 102, 241, 0.08)',
                        border: '1px solid rgba(99, 102, 241, 0.3)',
                        borderRadius: 'var(--radius-md)',
                        marginBottom: '16px'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <RefreshCw size={16} className="spin" color="var(--primary)" />
                          <span style={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--primary)' }}>
                            {videoStageText || 'Processing video pipeline...'}
                          </span>
                        </div>
                        <span style={{ fontWeight: 700, fontSize: '0.88rem', color: 'var(--primary)' }}>
                          {videoProgress}%
                        </span>
                      </div>

                      {/* Progress Bar */}
                      <div
                        style={{
                          width: '100%',
                          height: '8px',
                          background: 'var(--border-subtle)',
                          borderRadius: '4px',
                          overflow: 'hidden',
                          marginBottom: '12px'
                        }}
                      >
                        <div
                          style={{
                            width: `${videoProgress}%`,
                            height: '100%',
                            background: 'linear-gradient(90deg, var(--primary), var(--accent-cyan))',
                            transition: 'width 0.4s ease'
                          }}
                        />
                      </div>

                      {/* Visual 4-Step Architecture Steps */}
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '6px', textAlign: 'center' }}>
                        {[
                          { num: 1, label: _ts('video_upload_ca2d9a'), active: videoProgress >= 10 },
                          { num: 2, label: _ts('audio_extract_9b44f5'), active: videoProgress >= 30 },
                          { num: 3, label: _ts('whisper_stt_1a6e92'), active: videoProgress >= 60 },
                          { num: 4, label: _ts('question_gen_383edd'), active: videoProgress >= 85 }
                        ].map((s) => (
                          <div
                            key={s.num}
                            style={{
                              padding: '6px 4px',
                              borderRadius: 'var(--radius-sm)',
                              background: s.active ? 'rgba(99, 102, 241, 0.18)' : 'var(--bg-input)',
                              color: s.active ? 'var(--primary)' : 'var(--text-muted)',
                              fontWeight: s.active ? 700 : 500,
                              fontSize: '0.72rem'
                            }}
                          >
                            {s.num}. {s.label}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {videoError && (
                    <div
                      style={{
                        padding: '12px 14px',
                        background: 'var(--danger-bg)',
                        border: '1px solid var(--danger-border)',
                        borderRadius: 'var(--radius-md)',
                        color: 'var(--danger)',
                        fontSize: '0.85rem',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px'
                      }}
                    >
                      <AlertTriangle size={18} />
                      <div style={{ flex: 1 }}>{videoError}</div>
                    </div>
                  )}
                </div>
              )}

              {/* AI Generation Settings Card */}
              <div className="card" style={{ padding: '20px', background: 'var(--bg-card)', marginBottom: '20px' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
                  <h4 style={{ fontSize: '0.95rem', margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <Sparkles size={18} color="var(--primary)" />
                    {_ts('ai_question_generation_settings_f067f2')}
                  </h4>
                  <span className="badge badge-draft text-xs" title={aiProviderInfo.name}>
                    {_ts('provider_6105eb')} {aiProviderInfo.type === 'gemini' ? _ts('gemini_1_5_2ecac7') : aiProviderInfo.type === 'openai' ? 'GPT-4o-mini' : 'Grounded Engine'}
                  </span>
                </div>

                {/* Difficulty Selector */}
                <div className="form-group">
                  <label className="form-label">
                    {_ts('target_difficulty_level_340a93')} <span className="required">*</span>
                  </label>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '10px' }}>
                    {(['easy', 'medium', 'hard', 'mixed'] as AssessmentDifficultySetting[]).map((diff) => (
                      <button
                        key={diff}
                        type="button"
                        onClick={() => setAiDifficulty(diff)}
                        style={{
                          padding: '10px',
                          borderRadius: 'var(--radius-md)',
                          border: aiDifficulty === diff ? '2px solid var(--primary)' : '1px solid var(--border-subtle)',
                          background: aiDifficulty === diff ? 'rgba(99, 102, 241, 0.15)' : 'var(--bg-input)',
                          color: aiDifficulty === diff ? 'var(--primary)' : 'var(--text-main)',
                          fontWeight: aiDifficulty === diff ? 700 : 500,
                          fontSize: '0.85rem',
                          cursor: 'pointer',
                          textTransform: 'capitalize'
                        }}
                      >
                        {diff}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Number of Questions */}
                <div className="form-group">
                  <label className="form-label">
                    {_ts('number_of_questions_to_generate__4d6bf0')} {remainingCapacity}) <span className="required">*</span>
                  </label>
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                    {[5, 10, 15, 20, 30].map((count) => (
                      <button
                        key={count}
                        type="button"
                        onClick={() => {
                          setAiQuestionCount(Math.min(count, remainingCapacity));
                          setIsCustomCount(false);
                        }}
                        style={{
                          padding: '8px 16px',
                          borderRadius: 'var(--radius-md)',
                          border: !isCustomCount && aiQuestionCount === count ? '2px solid var(--primary)' : '1px solid var(--border-subtle)',
                          background: !isCustomCount && aiQuestionCount === count ? 'rgba(99, 102, 241, 0.15)' : 'var(--bg-input)',
                          color: !isCustomCount && aiQuestionCount === count ? 'var(--primary)' : 'var(--text-main)',
                          fontWeight: !isCustomCount && aiQuestionCount === count ? 700 : 500,
                          fontSize: '0.85rem',
                          cursor: 'pointer'
                        }}
                      >
                        {count} {_ts('questions_6ce3bd')}
                      </button>
                    ))}

                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <button
                        type="button"
                        onClick={() => setIsCustomCount(true)}
                        style={{
                          padding: '8px 12px',
                          borderRadius: 'var(--radius-md)',
                          border: isCustomCount ? '2px solid var(--primary)' : '1px solid var(--border-subtle)',
                          background: isCustomCount ? 'rgba(99, 102, 241, 0.15)' : 'var(--bg-input)',
                          color: isCustomCount ? 'var(--primary)' : 'var(--text-main)',
                          fontSize: '0.85rem',
                          cursor: 'pointer'
                        }}
                      >
                        {_ts('custom_fbfb52')}
                      </button>
                      {isCustomCount && (
                        <input
                          type="number"
                          min="1"
                          max={remainingCapacity}
                          placeholder="e.g. 12"
                          className="form-input"
                          style={{ width: '90px', padding: '6px 10px' }}
                          value={customCountInput}
                          onChange={(e) => setCustomCountInput(e.target.value)}
                        />
                      )}
                    </div>
                  </div>
                </div>

                {/* Question Types */}
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label">
                    {_ts('question_types_to_include_eb32e0')} <span className="required">*</span>
                  </label>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '10px' }}>
                    {[
                      { key: 'single_choice', label: _ts('multiple_choice_mcq_cc9d90'), desc: '1 single correct answer' },
                      { key: 'multiple_choice', label: _ts('multiple_select_dce99f'), desc: 'Multiple correct answers' },
                      { key: 'true_false', label: _ts('true_false_4b0a1c'), desc: 'Binary fact validation' },
                      { key: 'short_answer', label: _ts('short_answer_15f539'), desc: 'Concise term or key phrase' },
                      { key: 'essay', label: _ts('descriptive_answer_315b1e'), desc: 'Critical rubric evaluation' }
                    ].map((item) => {
                      const isSelected = selectedQuestionTypes.includes(item.key as AssessmentQuestionTypeSetting);
                      return (
                        <div
                          key={item.key}
                          onClick={() => toggleQuestionType(item.key as AssessmentQuestionTypeSetting)}
                          style={{
                            border: isSelected ? '1px solid var(--primary)' : '1px solid var(--border-subtle)',
                            background: isSelected ? 'rgba(99, 102, 241, 0.08)' : 'var(--bg-input)',
                            borderRadius: 'var(--radius-md)',
                            padding: '10px 12px',
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'flex-start',
                            gap: '10px'
                          }}
                        >
                          <input
                            type="checkbox"
                            checked={isSelected}
                            readOnly
                            style={{ accentColor: 'var(--primary)', marginTop: '2px' }}
                          />
                          <div>
                            <div style={{ fontWeight: 600, fontSize: '0.85rem' }}>{item.label}</div>
                            <div className="text-muted text-xs">{item.desc}</div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {generationError && (
                <div
                  style={{
                    marginBottom: '16px',
                    padding: '12px 16px',
                    background: 'var(--danger-bg)',
                    border: '1px solid var(--danger-border)',
                    borderRadius: 'var(--radius-md)',
                    color: 'var(--danger)',
                    fontSize: '0.85rem',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '10px'
                  }}
                >
                  <AlertTriangle size={18} />
                  <span>{generationError}</span>
                </div>
              )}

              {/* Generate Action Trigger */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setStep('mode_select')}
                >
                  <ArrowLeft size={16} /> {_ts('back_to_method_select_4909dc')}
                </button>

                <div style={{ display: 'flex', gap: '10px' }}>
                  {questions.length > 0 && (
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() => setStep('review_edit')}
                    >
                      {_ts('view_current_questions_fb9a79')}{questions.length})
                    </button>
                  )}
                  {aiSourceType === 'document' ? (
                    <button
                      type="button"
                      className="btn btn-primary"
                      disabled={!uploadedDoc || isUploading || isGenerating || remainingCapacity === 0}
                      onClick={handleGenerateQuestions}
                      style={{ minWidth: '190px' }}
                    >
                      {isGenerating ? (
                        <>
                          <RefreshCw size={16} className="spin" /> {_ts('generating_questions_56c97f')}
                        </>
                      ) : (
                        <>
                          <Sparkles size={16} /> {_ts('generate_questions_with_ai_efef54')}
                        </>
                      )}
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="btn btn-primary"
                      disabled={!videoFile || isVideoProcessing || remainingCapacity === 0}
                      onClick={handleGenerateFromVideo}
                      style={{ minWidth: '220px' }}
                    >
                      {isVideoProcessing ? (
                        <>
                          <RefreshCw size={16} className="spin" /> {_ts('transcribing_generating_dbdbe9')}
                        </>
                      ) : (
                        <>
                          <Sparkles size={16} /> {_ts('generate_questions_from_video_c1468f')}
                        </>
                      )}
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ============================================================== */}
          {/* STEP 2C: OPTION 3 - MANUAL QUESTION BUILDER                    */}
          {/* ============================================================== */}
          {step === 'manual_builder' && (
            <div>
              <form onSubmit={handleAddManualQuestion}>
                <div className="card" style={{ padding: '20px', background: 'var(--bg-card)', marginBottom: '20px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
                    <h4 style={{ fontSize: '0.95rem', margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <PenTool size={18} color="var(--success)" />
                      {_ts('author_question_a46078')}{questions.length + 1} {_ts('of_max_a68ee2')} {MAX_ASSESSMENT_QUESTIONS}
                    </h4>
                    <span className="badge badge-active text-xs">{_ts('zero_ai_required_a2c788')}</span>
                  </div>

                  <div className="grid-2" style={{ gap: '16px', marginBottom: '14px' }}>
                    <div className="form-group">
                      <label className="form-label">{_ts('question_type_a7bf45')}</label>
                      <select
                        className="form-select"
                        value={mType}
                        onChange={(e) => setMType(e.target.value as AssessmentQuestionTypeSetting)}
                      >
                        <option value="single_choice">{_ts('multiple_choice_single_answer_88a90e')}</option>
                        <option value="multiple_choice">{_ts('multiple_select_multiple_answers_ee1477')}</option>
                        <option value="true_false">{_ts('true_false_4b0a1c')}</option>
                        <option value="short_answer">{_ts('short_answer_15f539')}</option>
                        <option value="essay">{_ts('descriptive_answer_essay_996b72')}</option>
                      </select>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                      <div className="form-group">
                        <label className="form-label">{_ts('difficulty_7b29ca')}</label>
                        <select
                          className="form-select"
                          value={mDifficulty}
                          onChange={(e) => setMDifficulty(e.target.value as any)}
                        >
                          <option value="easy">{_ts('easy_7f9439')}</option>
                          <option value="medium">{_ts('medium_87f8a6')}</option>
                          <option value="hard">{_ts('hard_365618')}</option>
                        </select>
                      </div>

                      <div className="form-group">
                        <label className="form-label">{_ts('marks_b6e4b1')}</label>
                        <input
                          type="number"
                          min="1"
                          max="100"
                          className="form-input"
                          value={mPoints}
                          onChange={(e) => setMPoints(parseInt(e.target.value) || 5)}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="form-group">
                    <label className="form-label">
                      {_ts('question_prompt_statement_abaa85')} <span className="required">*</span>
                    </label>
                    <textarea
                      rows={3}
                      required
                      placeholder={_ts('e_g_which_architectural_pattern__840f15')}
                      className="form-input"
                      value={mPrompt}
                      onChange={(e) => setMPrompt(e.target.value)}
                    />
                  </div>

                  {/* Options Builder for Single & Multiple Choice */}
                  {(mType === 'single_choice' || mType === 'multiple_choice') && (
                    <div className="form-group">
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                        <label className="form-label" style={{ margin: 0 }}>
                          {_ts('answer_options_correct_answer_de_40b197')} <span className="required">*</span>
                        </label>
                        <button
                          type="button"
                          className="btn btn-secondary text-xs"
                          onClick={() => {
                            if (mOptions.length < 6) {
                              setMOptions([...mOptions, { id: `opt-${Date.now()}`, text: '', isCorrect: false }]);
                            }
                          }}
                        >
                          {_ts('add_option_364357')}
                        </button>
                      </div>

                      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                        {mOptions.map((opt, idx) => (
                          <div key={opt.id} style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                            <input
                              type={mType === 'single_choice' ? 'radio' : 'checkbox'}
                              name="manual-correct-choice"
                              checked={opt.isCorrect}
                              onChange={() => {
                                if (mType === 'single_choice') {
                                  setMOptions(mOptions.map((o) => ({ ...o, isCorrect: o.id === opt.id })));
                                } else {
                                  setMOptions(mOptions.map((o) => (o.id === opt.id ? { ...o, isCorrect: !o.isCorrect } : o)));
                                }
                              }}
                              style={{ accentColor: 'var(--primary)', width: '18px', height: '18px', cursor: 'pointer' }}
                              title={_ts('mark_as_correct_answer_e3271b')}
                            />
                            <span style={{ fontSize: '0.85rem', fontWeight: 600, width: '24px' }}>
                              {String.fromCharCode(65 + idx)}.
                            </span>
                            <input
                              type="text"
                              required
                              placeholder={`Option ${idx + 1} text`}
                              className="form-input"
                              style={{ flex: 1 }}
                              value={opt.text}
                              onChange={(e) => {
                                const val = e.target.value;
                                setMOptions(mOptions.map((o) => (o.id === opt.id ? { ...o, text: val } : o)));
                              }}
                            />
                            {mOptions.length > 2 && (
                              <button
                                type="button"
                                onClick={() => setMOptions(mOptions.filter((o) => o.id !== opt.id))}
                                style={{ background: 'transparent', border: 'none', color: 'var(--danger)', cursor: 'pointer' }}
                                title={_ts('remove_option_362626')}
                              >
                                <X size={16} />
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* True / False Selector */}
                  {mType === 'true_false' && (
                    <div className="form-group">
                      <label className="form-label">
                        {_ts('designated_correct_answer_4305d9')} <span className="required">*</span>
                      </label>
                      <div style={{ display: 'flex', gap: '16px' }}>
                        {['True', 'False'].map((val) => (
                          <label
                            key={val}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: '8px',
                              padding: '10px 18px',
                              borderRadius: 'var(--radius-md)',
                              background: mCorrectAnswer === val ? 'rgba(99, 102, 241, 0.15)' : 'var(--bg-input)',
                              border: mCorrectAnswer === val ? '2px solid var(--primary)' : '1px solid var(--border-subtle)',
                              cursor: 'pointer',
                              fontWeight: 600
                            }}
                          >
                            <input
                              type="radio"
                              name="tf-correct"
                              checked={mCorrectAnswer === val}
                              onChange={() => setMCorrectAnswer(val)}
                              style={{ accentColor: 'var(--primary)' }}
                            />
                            {val}
                          </label>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Short Answer Expected Response */}
                  {mType === 'short_answer' && (
                    <div className="form-group">
                      <label className="form-label">{_ts('expected_answer_key_phrase_d5edb4')}</label>
                      <input
                        type="text"
                        placeholder={_ts('e_g_idempotent_consumer_pattern_807bd8')}
                        className="form-input"
                        value={mCorrectAnswer}
                        onChange={(e) => setMCorrectAnswer(e.target.value)}
                      />
                    </div>
                  )}

                  {/* Descriptive / Essay Rubric */}
                  {mType === 'essay' && (
                    <div className="form-group">
                      <label className="form-label">{_ts('evaluation_rubric_scoring_criter_4edfdc')}</label>
                      <textarea
                        rows={3}
                        placeholder={_ts('e_g_5_marks_for_architectural_di_072e76')}
                        className="form-input"
                        value={mRubric}
                        onChange={(e) => setMRubric(e.target.value)}
                      />
                    </div>
                  )}

                  <div className="grid-2" style={{ gap: '16px', marginBottom: 0 }}>
                    <div className="form-group">
                      <label className="form-label">{_ts('answer_explanation_rationale_54b0f3')}</label>
                      <input
                        type="text"
                        placeholder={_ts('explain_why_this_is_correct_show_e0176e')}
                        className="form-input"
                        value={mExplanation}
                        onChange={(e) => setMExplanation(e.target.value)}
                      />
                    </div>

                    <div className="form-group">
                      <label className="form-label">{_ts('topic_section_tag_8d82df')}</label>
                      <input
                        type="text"
                        placeholder={_ts('e_g_distributed_consensus_37acdf')}
                        className="form-input"
                        value={mTopic}
                        onChange={(e) => setMTopic(e.target.value)}
                      />
                    </div>
                  </div>
                </div>

                {manualFormError && (
                  <div
                    style={{
                      marginBottom: '16px',
                      padding: '10px 14px',
                      background: 'var(--danger-bg)',
                      border: '1px solid var(--danger-border)',
                      borderRadius: 'var(--radius-md)',
                      color: 'var(--danger)',
                      fontSize: '0.85rem',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px'
                    }}
                  >
                    <AlertTriangle size={16} />
                    <span>{manualFormError}</span>
                  </div>
                )}

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => {
                      if (questions.length > 0) setStep('review_edit');
                      else setStep('mode_select');
                    }}
                  >
                    <ArrowLeft size={16} /> {questions.length > 0 ? _ts('back_to_questions_07cb50') : _ts('back_to_method_select_4909dc')}
                  </button>

                  <div style={{ display: 'flex', gap: '10px' }}>
                    <button type="submit" className="btn btn-primary" disabled={remainingCapacity === 0}>
                      {_ts('add_question_to_assessment_71339d')}
                    </button>
                  </div>
                </div>
              </form>
            </div>
          )}

          {/* ============================================================== */}
          {/* STEP 3: QUESTION EDITOR & REVIEW LIST                          */}
          {/* ============================================================== */}
          {step === 'review_edit' && (
            <div>
              {/* Toolbar */}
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
                <div>
                  <h3 style={{ fontSize: '1.1rem', margin: 0, fontWeight: 700 }}>
                    {_ts('assessment_questions_4893a5')}{questions.length} / {MAX_ASSESSMENT_QUESTIONS} {_ts('max_547b5c')}
                  </h3>
                  <div className="text-muted text-xs">
                    {_ts('total_marks_7f38ee')} <span style={{ fontWeight: 700, color: 'var(--primary)' }}>{sumOfQuestionMarks}</span>{' '}
                    {_ts('target_configured_95ba31')} {totalMarks}{_ts('bull_remaining_capacity_204ebf')} {remainingCapacity} {_ts('slots_a8b727')}
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn btn-secondary text-xs"
                    disabled={remainingCapacity === 0}
                    onClick={() => setStep('manual_builder')}
                  >
                    {_ts('add_question_manually_4e39c3')}
                  </button>

                  <button
                    type="button"
                    className="btn btn-secondary text-xs"
                    disabled={remainingCapacity === 0}
                    onClick={() => setStep('bulk_import')}
                  >
                    <UploadCloud size={14} color="var(--accent-cyan)" /> {_ts('import_more_bulk_0f818d')}
                  </button>

                  {(uploadedDoc || videoFile) && (
                    <button
                      type="button"
                      className="btn btn-secondary text-xs"
                      disabled={remainingCapacity === 0}
                      onClick={() => setStep('ai_config')}
                    >
                      <Sparkles size={14} /> {_ts('ai_settings_add_more_6f8003')}
                    </button>
                  )}

                  {videoSegments.length > 0 && (
                    <button
                      type="button"
                      className="btn btn-secondary text-xs"
                      onClick={() => setIsVideoTranscriptModalOpen(true)}
                      style={{ gap: '6px' }}
                    >
                      <FileText size={14} color="var(--primary)" /> {_ts('view_video_transcript_1ade20')}{videoSegments.length} {_ts('segments_2dd04d')}
                    </button>
                  )}
                </div>
              </div>

              {/* Marks Mismatch Alert Banner */}
              {marksMismatch && (
                <div
                  style={{
                    background: 'var(--warning-bg)',
                    border: '1px solid var(--warning-border)',
                    borderRadius: 'var(--radius-md)',
                    padding: '12px 16px',
                    marginBottom: '18px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '12px'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <AlertTriangle size={18} color="var(--warning)" />
                    <span style={{ fontSize: '0.85rem' }}>
                      {_ts('mark_discrepancy_question_marks__5268f4')} <strong>{sumOfQuestionMarks}</strong>{_ts('but_configured_assessment_total__ac5f83')} <strong>{totalMarks}</strong>.
                    </span>
                  </div>
                  <button
                    type="button"
                    className="btn btn-secondary text-xs"
                    onClick={handleSyncMarks}
                    style={{ whiteSpace: 'nowrap' }}
                  >
                    {_ts('sync_total_to_9f6cf7')} {sumOfQuestionMarks} {_ts('marks_b6e4b1')}
                  </button>
                </div>
              )}

              {/* Questions List */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', marginBottom: '20px' }}>
                {questions.map((q, idx) => {
                  const isEditing = editingQId === q.id;
                  const isRegenerating = regeneratingQId === q.id;

                  // Missing answer check for objective questions
                  const hasMissingCorrect =
                    (q.type === 'single_choice' || q.type === 'true_false' || q.type === 'multiple_choice') &&
                    (!q.options || !q.options.some((o) => o.isCorrect));

                  return (
                    <div
                      key={q.id}
                      className="card"
                      style={{
                        padding: '16px',
                        background: 'var(--bg-card)',
                        border: hasMissingCorrect ? '1px solid var(--warning-border)' : '1px solid var(--border-subtle)',
                        borderRadius: 'var(--radius-md)'
                      }}
                    >
                      {/* Question Card Header */}
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          marginBottom: '10px'
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                          <span style={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--primary)' }}>
                            Q{idx + 1}.
                          </span>
                          <span className="badge badge-primary text-xs" style={{ textTransform: 'capitalize' }}>
                            {q.type.replace('_', ' ')}
                          </span>
                          <span
                            className="badge text-xs"
                            style={{
                              background:
                                q.difficulty === 'hard'
                                  ? 'var(--danger-bg)'
                                  : q.difficulty === 'medium'
                                  ? 'var(--warning-bg)'
                                  : 'var(--success-bg)',
                              color:
                                q.difficulty === 'hard'
                                  ? 'var(--danger)'
                                  : q.difficulty === 'medium'
                                  ? 'var(--warning)'
                                  : 'var(--success)',
                              textTransform: 'capitalize'
                            }}
                          >
                            {q.difficulty}
                          </span>
                          <span className="badge badge-draft text-xs">{q.points} {_ts('marks_b6e4b1')}</span>
                          {q.topic && <span className="text-muted text-xs">{_ts('bull_8d0ebc')} {q.topic}</span>}
                          {q.sourceSegment && (
                            <span
                              className="badge text-xs"
                              style={{
                                background: 'rgba(99, 102, 241, 0.15)',
                                color: 'var(--primary)',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px',
                                border: '1px solid rgba(99, 102, 241, 0.3)'
                              }}
                              title={_ts('verified_source_timestamp_in_vid_bba198')}
                            >
                              <Clock size={11} /> {q.sourceSegment}
                            </span>
                          )}
                          {hasMissingCorrect && (
                            <span className="badge badge-warning text-xs">
                              <AlertTriangle size={11} /> {_ts('missing_correct_answer_a99d8e')}
                            </span>
                          )}
                        </div>

                        {/* Actions */}
                        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => handleMoveQuestion(idx, 'up')}
                            style={{
                              background: 'transparent',
                              border: 'none',
                              color: idx === 0 ? 'var(--border-subtle)' : 'var(--text-muted)',
                              cursor: idx === 0 ? 'default' : 'pointer',
                              padding: '4px'
                            }}
                            title={_ts('move_up_3717ca')}
                          >
                            <MoveUp size={15} />
                          </button>
                          <button
                            type="button"
                            disabled={idx === questions.length - 1}
                            onClick={() => handleMoveQuestion(idx, 'down')}
                            style={{
                              background: 'transparent',
                              border: 'none',
                              color: idx === questions.length - 1 ? 'var(--border-subtle)' : 'var(--text-muted)',
                              cursor: idx === questions.length - 1 ? 'default' : 'pointer',
                              padding: '4px'
                            }}
                            title={_ts('move_down_aa8ea8')}
                          >
                            <MoveDown size={15} />
                          </button>

                          {uploadedDoc && (
                            <button
                              type="button"
                              disabled={isRegenerating}
                              onClick={() => handleRegenerateQuestion(q)}
                              style={{
                                background: 'transparent',
                                border: 'none',
                                color: 'var(--primary)',
                                cursor: 'pointer',
                                padding: '4px'
                              }}
                              title={_ts('regenerate_this_question_with_ai_08942c')}
                            >
                              <RefreshCw size={15} className={isRegenerating ? 'spin' : ''} />
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => handleDuplicateQuestion(q)}
                            style={{
                              background: 'transparent',
                              border: 'none',
                              color: 'var(--text-muted)',
                              cursor: 'pointer',
                              padding: '4px'
                            }}
                            title={_ts('duplicate_question_290748')}
                          >
                            <Copy size={15} />
                          </button>

                          <button
                            type="button"
                            onClick={() => setEditingQId(isEditing ? null : q.id)}
                            style={{
                              background: 'transparent',
                              border: 'none',
                              color: isEditing ? 'var(--primary)' : 'var(--text-muted)',
                              cursor: 'pointer',
                              padding: '4px'
                            }}
                            title={_ts('edit_question_ea72dc')}
                          >
                            <PenTool size={15} />
                          </button>

                          <button
                            type="button"
                            onClick={() => setQuestionToDelete(q)}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              gap: '4px',
                              padding: '5px 10px',
                              borderRadius: 'var(--radius-sm, 6px)',
                              background: 'rgba(239, 68, 68, 0.12)',
                              border: '1px solid rgba(239, 68, 68, 0.35)',
                              color: '#ef4444',
                              cursor: 'pointer',
                              fontWeight: 600,
                              fontSize: '0.75rem',
                              transition: 'all 0.15s ease',
                              flexShrink: 0
                            }}
                            title={_ts('delete_question_4c39be')}
                            aria-label={_ts('delete_question_4c39be')}
                          >
                            <Trash2 size={13} style={{ strokeWidth: 2.2 }} />
                            <span>{_ts('delete_f2a6c4')}</span>
                          </button>
                        </div>
                      </div>

                      {/* Content View / Edit Mode */}
                      {isEditing ? (
                        <div
                          style={{
                            background: 'var(--bg-input)',
                            padding: '14px',
                            borderRadius: 'var(--radius-md)',
                            marginTop: '8px'
                          }}
                        >
                          <div className="form-group">
                            <label className="form-label text-xs">{_ts('prompt_45d74b')}</label>
                            <textarea
                              rows={2}
                              className="form-input text-sm"
                              value={q.prompt}
                              onChange={(e) => {
                                const val = e.target.value;
                                setQuestions(questions.map((item) => (item.id === q.id ? { ...item, prompt: val } : item)));
                              }}
                            />
                          </div>

                          <div className="grid-2" style={{ gap: '10px', marginBottom: '10px' }}>
                            <div className="form-group" style={{ marginBottom: 0 }}>
                              <label className="form-label text-xs">{_ts('marks_points_234992')}</label>
                              <input
                                type="number"
                                min="1"
                                className="form-input text-sm"
                                value={q.points}
                                onChange={(e) => {
                                  const val = parseInt(e.target.value) || 1;
                                  setQuestions(questions.map((item) => (item.id === q.id ? { ...item, points: val } : item)));
                                }}
                              />
                            </div>
                            <div className="form-group" style={{ marginBottom: 0 }}>
                              <label className="form-label text-xs">{_ts('difficulty_7b29ca')}</label>
                              <select
                                className="form-select text-sm"
                                value={q.difficulty}
                                onChange={(e) => {
                                  const val = e.target.value as any;
                                  setQuestions(questions.map((item) => (item.id === q.id ? { ...item, difficulty: val } : item)));
                                }}
                              >
                                <option value="easy">{_ts('easy_7f9439')}</option>
                                <option value="medium">{_ts('medium_87f8a6')}</option>
                                <option value="hard">{_ts('hard_365618')}</option>
                              </select>
                            </div>
                          </div>

                          {/* Options editor */}
                          {q.options && q.options.length > 0 && (
                            <div style={{ marginBottom: '10px' }}>
                              <label className="form-label text-xs">{_ts('options_correct_answer_select_to_266764')}</label>
                              {q.options.map((opt) => (
                                <div key={opt.id} style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
                                  <input
                                    type={q.type === 'single_choice' || q.type === 'true_false' ? 'radio' : 'checkbox'}
                                    name={`edit-opt-${q.id}`}
                                    checked={opt.isCorrect}
                                    onChange={() => {
                                      const updatedOpts = q.options!.map((o) =>
                                        q.type === 'single_choice' || q.type === 'true_false'
                                          ? { ...o, isCorrect: o.id === opt.id }
                                          : o.id === opt.id
                                          ? { ...o, isCorrect: !o.isCorrect }
                                          : o
                                      );
                                      setQuestions(questions.map((item) => (item.id === q.id ? { ...item, options: updatedOpts } : item)));
                                    }}
                                    style={{ accentColor: 'var(--primary)' }}
                                  />
                                  <input
                                    type="text"
                                    className="form-input text-xs"
                                    value={opt.text}
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      const updatedOpts = q.options!.map((o) => (o.id === opt.id ? { ...o, text: val } : o));
                                      setQuestions(questions.map((item) => (item.id === q.id ? { ...item, options: updatedOpts } : item)));
                                    }}
                                  />
                                </div>
                              ))}
                            </div>
                          )}

                          {q.type === 'short_answer' && (
                            <div className="form-group" style={{ marginBottom: '8px' }}>
                              <label className="form-label text-xs">{_ts('expected_correct_answer_543c0e')}</label>
                              <input
                                type="text"
                                className="form-input text-xs"
                                value={q.correctAnswer || ''}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setQuestions(questions.map((item) => (item.id === q.id ? { ...item, correctAnswer: val } : item)));
                                }}
                              />
                            </div>
                          )}

                          <div className="grid-2" style={{ gap: '10px', marginBottom: '8px' }}>
                            <div className="form-group" style={{ marginBottom: 0 }}>
                              <label className="form-label text-xs">{_ts('explanation_rationale_ee49b1')}</label>
                              <input
                                type="text"
                                className="form-input text-xs"
                                value={q.explanation}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setQuestions(questions.map((item) => (item.id === q.id ? { ...item, explanation: val } : item)));
                                }}
                              />
                            </div>
                            <div className="form-group" style={{ marginBottom: 0 }}>
                              <label className="form-label text-xs">{_ts('source_video_segment_citation_249f8c')}</label>
                              <input
                                type="text"
                                className="form-input text-xs"
                                placeholder="e.g. [00:15 - 00:30]"
                                value={q.sourceSegment || ''}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setQuestions(questions.map((item) => (item.id === q.id ? { ...item, sourceSegment: val } : item)));
                                }}
                              />
                            </div>
                          </div>

                          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                            <button
                              type="button"
                              className="btn btn-secondary text-xs"
                              onClick={() => setEditingQId(null)}
                            >
                              {_ts('done_editing_af5866')}
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div>
                          <div style={{ 
                            margin: '0 0 14px 0', 
                            fontSize: '0.94rem', 
                            lineHeight: '1.6',
                            color: 'var(--text-main)',
                            fontWeight: 500
                          }}>
                            {q.prompt}
                          </div>

                          {/* Options View - Clean Vertical MCQ Layout */}
                          {q.options && q.options.length > 0 && (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '12px' }}>
                              {q.options.map((opt, optIdx) => {
                                const letter = String.fromCharCode(65 + optIdx);
                                return (
                                  <div
                                    key={opt.id}
                                    style={{
                                      padding: '10px 14px',
                                      borderRadius: '8px',
                                      background: opt.isCorrect ? 'rgba(16, 185, 129, 0.08)' : 'rgba(255, 255, 255, 0.02)',
                                      border: opt.isCorrect ? '1.5px solid rgba(16, 185, 129, 0.45)' : '1px solid var(--border-subtle)',
                                      display: 'flex',
                                      alignItems: 'center',
                                      gap: '12px',
                                      transition: 'all 0.15s ease'
                                    }}
                                  >
                                    <div
                                      style={{
                                        width: '26px',
                                        height: '26px',
                                        minWidth: '26px',
                                        borderRadius: '50%',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        fontSize: '0.78rem',
                                        fontWeight: 700,
                                        background: opt.isCorrect ? 'rgba(16, 185, 129, 0.22)' : 'rgba(255, 255, 255, 0.06)',
                                        color: opt.isCorrect ? '#10b981' : 'var(--text-muted)',
                                        border: opt.isCorrect ? '1px solid rgba(16, 185, 129, 0.5)' : '1px solid var(--border-subtle)'
                                      }}
                                    >
                                      {letter}
                                    </div>
                                    <div style={{ 
                                      flex: 1, 
                                      fontSize: '0.86rem', 
                                      lineHeight: '1.45',
                                      color: opt.isCorrect ? '#065f46' : 'var(--text-main)',
                                      fontWeight: opt.isCorrect ? 600 : 400
                                    }}>
                                      {opt.text}
                                    </div>
                                    {opt.isCorrect && (
                                      <span
                                        style={{
                                          display: 'inline-flex',
                                          alignItems: 'center',
                                          gap: '5px',
                                          fontSize: '0.74rem',
                                          fontWeight: 600,
                                          padding: '3px 9px',
                                          borderRadius: '12px',
                                          background: 'rgba(16, 185, 129, 0.18)',
                                          color: '#34d399',
                                          border: '1px solid rgba(16, 185, 129, 0.35)',
                                          whiteSpace: 'nowrap'
                                        }}
                                      >
                                        <Check size={13} strokeWidth={2.5} /> {_ts('correct_answer_e0c843')}
                                      </span>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          )}

                          {q.correctAnswer && !q.options && (
                            <div style={{ 
                              fontSize: '0.85rem', 
                              color: 'var(--success)', 
                              marginBottom: '10px',
                              padding: '8px 12px',
                              borderRadius: '6px',
                              background: 'rgba(16, 185, 129, 0.08)',
                              border: '1px solid rgba(16, 185, 129, 0.3)'
                            }}>
                              <strong>{_ts('expected_answer_80fd2d')}</strong> {q.correctAnswer}
                            </div>
                          )}

                          {/* Video Segment (Rationale removed per user request) */}
                          {q.sourceSegment && (
                            <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '8px', display: 'flex', alignItems: 'center' }}>
                              <span
                                className="badge text-xs"
                                style={{
                                  background: 'rgba(99, 102, 241, 0.12)',
                                  color: 'var(--primary)',
                                  border: '1px solid rgba(99, 102, 241, 0.25)',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '4px'
                                }}
                              >
                                <Clock size={11} /> {_ts('video_segment_060372')} {q.sourceSegment}
                              </span>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Navigation Actions */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => {
                    if (selectedMode === 'bulk') setStep('bulk_import');
                    else if (selectedMode === 'ai') setStep('ai_config');
                    else setStep('manual_builder');
                  }}
                >
                  <ArrowLeft size={16} /> {_ts('back_0557fa')}
                </button>

                <div style={{ display: 'flex', gap: '10px' }}>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => handleFinalizeAssessment(false)}
                  >
                    {_ts('save_as_draft_ca87ba')}
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => setStep('summary_publish')}
                  >
                    {_ts('proceed_to_summary_publish_73e052')} <ArrowRight size={16} />
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ============================================================== */}
          {/* STEP 4: ASSESSMENT SUMMARY & FINAL PUBLISHING                  */}
          {/* ============================================================== */}
          {step === 'summary_publish' && (
            <div>
              <div className="card" style={{ padding: '24px', background: 'var(--bg-card)', marginBottom: '20px' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
                  <h3 style={{ fontSize: '1.2rem', margin: 0, fontWeight: 700 }}>
                    {title || 'Untitled Assessment'}
                  </h3>
                  <span className="badge badge-primary">
                    {_ts('course_a3ba97')} {courseId === 'all' ? _ts('all_courses_all_students_institu_5d2559') : (useCourseStore.getState().courses.find((c) => c.id === courseId)?.title || courseId)}
                  </span>
                </div>

                {/* Key Metrics Grid */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '12px', marginBottom: '20px' }}>
                  <div style={{ padding: '12px', background: 'var(--bg-input)', borderRadius: 'var(--radius-md)' }}>
                    <div className="text-muted text-xs">{_ts('total_questions_473d2b')}</div>
                    <div style={{ fontSize: '1.4rem', fontWeight: 700, color: 'var(--text-main)' }}>
                      {questions.length} / {MAX_ASSESSMENT_QUESTIONS}
                    </div>
                  </div>

                  <div style={{ padding: '12px', background: 'var(--bg-input)', borderRadius: 'var(--radius-md)' }}>
                    <div className="text-muted text-xs">{_ts('question_marks_sum_e53d1d')}</div>
                    <div
                      style={{
                        fontSize: '1.4rem',
                        fontWeight: 700,
                        color: marksMismatch ? 'var(--warning)' : 'var(--success)'
                      }}
                    >
                      {sumOfQuestionMarks}
                    </div>
                  </div>

                  <div style={{ padding: '12px', background: 'var(--bg-input)', borderRadius: 'var(--radius-md)' }}>
                    <div className="text-muted text-xs">{_ts('configured_total_31684d')}</div>
                    <div style={{ fontSize: '1.4rem', fontWeight: 700, color: 'var(--primary)' }}>
                      {totalMarks}
                    </div>
                  </div>

                  <div style={{ padding: '12px', background: 'var(--bg-input)', borderRadius: 'var(--radius-md)' }}>
                    <div className="text-muted text-xs">{_ts('pass_marks_8918e7')}</div>
                    <div style={{ fontSize: '1.4rem', fontWeight: 700, color: 'var(--text-main)' }}>
                      {passingMarks} ({Math.round((passingMarks / totalMarks) * 100)}%)
                    </div>
                  </div>

                  <div style={{ padding: '12px', background: 'var(--bg-input)', borderRadius: 'var(--radius-md)' }}>
                    <div className="text-muted text-xs">{_ts('duration_e02d2a')}</div>
                    <div style={{ fontSize: '1.4rem', fontWeight: 700, color: 'var(--text-main)' }}>
                      {durationMinutes}m
                    </div>
                  </div>
                </div>

                {/* Breakdowns */}
                <div className="grid-2" style={{ gap: '16px', marginBottom: '20px' }}>
                  <div style={{ padding: '14px', background: 'var(--bg-input)', borderRadius: 'var(--radius-md)' }}>
                    <div style={{ fontWeight: 600, fontSize: '0.85rem', marginBottom: '10px' }}>
                      {_ts('questions_by_difficulty_level_c03b6e')}
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '0.82rem' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span style={{ color: 'var(--success)' }}>{_ts('bull_easy_83255d')}</span>
                        <span style={{ fontWeight: 600 }}>
                          {questions.filter((q) => q.difficulty === 'easy').length} {_ts('questions_478669')}
                        </span>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span style={{ color: 'var(--warning)' }}>{_ts('bull_medium_3ce727')}</span>
                        <span style={{ fontWeight: 600 }}>
                          {questions.filter((q) => q.difficulty === 'medium').length} {_ts('questions_478669')}
                        </span>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span style={{ color: 'var(--danger)' }}>{_ts('bull_hard_be89dc')}</span>
                        <span style={{ fontWeight: 600 }}>
                          {questions.filter((q) => q.difficulty === 'hard').length} {_ts('questions_478669')}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div style={{ padding: '14px', background: 'var(--bg-input)', borderRadius: 'var(--radius-md)' }}>
                    <div style={{ fontWeight: 600, fontSize: '0.85rem', marginBottom: '10px' }}>
                      {_ts('question_type_distribution_5e1049')}
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '0.82rem' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span>{_ts('multiple_choice_mcq_e7277d')}</span>
                        <span style={{ fontWeight: 600 }}>
                          {questions.filter((q) => q.type === 'single_choice').length}
                        </span>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span>{_ts('multiple_select_7daff5')}</span>
                        <span style={{ fontWeight: 600 }}>
                          {questions.filter((q) => q.type === 'multiple_choice').length}
                        </span>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span>{_ts('true_false_70e78f')}</span>
                        <span style={{ fontWeight: 600 }}>
                          {questions.filter((q) => q.type === 'true_false').length}
                        </span>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span>{_ts('short_descriptive_58cf1f')}</span>
                        <span style={{ fontWeight: 600 }}>
                          {questions.filter((q) => q.type === 'short_answer' || q.type === 'essay').length}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {marksMismatch && (
                  <div
                    style={{
                      background: 'var(--warning-bg)',
                      border: '1px solid var(--warning-border)',
                      borderRadius: 'var(--radius-md)',
                      padding: '12px 16px',
                      marginBottom: '18px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '12px'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <AlertTriangle size={18} color="var(--warning)" />
                      <span style={{ fontSize: '0.85rem' }}>
                        {_ts('warning_question_marks_sum_to_0e43cd')} <strong>{sumOfQuestionMarks}</strong>{_ts('while_assessment_total_mark_is_s_5b6fa8')} <strong>{totalMarks}</strong>.
                      </span>
                    </div>
                    <button
                      type="button"
                      className="btn btn-secondary text-xs"
                      onClick={handleSyncMarks}
                      style={{ whiteSpace: 'nowrap' }}
                    >
                      {_ts('sync_total_to_9f6cf7')} {sumOfQuestionMarks} {_ts('marks_b6e4b1')}
                    </button>
                  </div>
                )}

                <div style={{ textAlign: 'center', margin: '14px 0' }}>
                  <button
                    type="button"
                    className="btn btn-secondary text-xs"
                    onClick={() => setIsPreviewOpen(true)}
                  >
                    <Eye size={14} /> {_ts('preview_full_assessment_as_learn_4bf647')}
                  </button>
                </div>
              </div>

              {/* AVAILABILITY, COMPLETION & REWARDS SECTION */}
              <div
                className="card"
                style={{
                  padding: '24px',
                  background: 'var(--bg-card)',
                  marginBottom: '20px',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: 'var(--radius-lg)'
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
                      <h3 style={{ fontSize: '1.1rem', margin: 0, fontWeight: 700 }}>
                        {_ts('availability_completion_rewards_ae15f3')}
                      </h3>
                      <p className="text-secondary text-xs" style={{ margin: 0 }}>
                        {_ts('configure_assessment_availabilit_51acf2')}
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
                      {_ts('issue_assessment_certificate_9ff2b5')} {certificateEnabled ? _ts('yes_93cba0') : 'No'}
                    </label>
                  </div>
                </div>

                {/* 1. Availability Window */}
                <div style={{ background: 'var(--bg-input)', borderRadius: 'var(--radius-md)', padding: '16px', marginBottom: '16px' }}>
                  <div style={{ fontWeight: 600, fontSize: '0.85rem', marginBottom: '10px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Calendar size={15} color="var(--primary)" /> {_ts('assessment_availability_window_2edd3e')}
                    <span className="text-muted text-xs font-normal">
                      {_ts('institution_timezone_fc632d')} {user?.timezone || 'America/New_York'})
                    </span>
                  </div>
                  <div className="grid-2" style={{ gap: '14px' }}>
                    <div>
                      <label className="form-label text-xs">{_ts('start_date_time_scheduled_openin_473e31')}</label>
                      <input
                        type="datetime-local"
                        className="form-input"
                        value={availabilityStart}
                        onChange={(e) => setAvailabilityStart(e.target.value)}
                        style={{ 
                          fontSize: '0.85rem',
                          height: '42px',
                          colorScheme: 'dark',
                          background: 'var(--bg-input)',
                          color: 'var(--text-main)',
                          border: '1px solid var(--border-subtle)',
                          borderRadius: 'var(--radius-md)',
                          width: '100%',
                          padding: '0 12px'
                        }}
                      />
                      <span className="text-muted text-xs" style={{ display: 'block', marginTop: '4px' }}>
                        {_ts('before_this_time_students_cannot_cb3262')}
                      </span>
                    </div>

                    <div>
                      <label className="form-label text-xs">{_ts('end_date_time_strict_deadline_61ab1f')}</label>
                      <input
                        type="datetime-local"
                        className="form-input"
                        value={availabilityEnd}
                        onChange={(e) => setAvailabilityEnd(e.target.value)}
                        style={{ 
                          fontSize: '0.85rem',
                          height: '42px',
                          colorScheme: 'dark',
                          background: 'var(--bg-input)',
                          color: 'var(--text-main)',
                          border: '1px solid var(--border-subtle)',
                          borderRadius: 'var(--radius-md)',
                          width: '100%',
                          padding: '0 12px'
                        }}
                      />
                      <span className="text-muted text-xs" style={{ display: 'block', marginTop: '4px' }}>
                        {_ts('after_this_time_the_assessment_b_09576c')}
                      </span>
                    </div>
                  </div>
                </div>

                {/* 2. Completion Percentage, Passing Score & Reward Points */}
                <div className="grid-3" style={{ gap: '14px', marginBottom: '16px' }}>
                  <div>
                    <label className="form-label text-xs">{_ts('required_completion_rate_8cc6df')}</label>
                    <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                      <input
                        type="number"
                        min="0"
                        max="100"
                        className="form-input"
                        value={completionPercentageRequired}
                        onWheel={(e) => (e.target as HTMLElement).blur()}
                        onChange={(e) => {
                          const raw = e.target.value;
                          if (raw === '') {
                            setCompletionPercentageRequired('');
                            return;
                          }
                          const clean = raw.length > 1 ? raw.replace(/^0+(?=\d)/, '') : raw;
                          const num = Number(clean);
                          if (!isNaN(num)) {
                            setCompletionPercentageRequired(Math.min(100, Math.max(0, num)));
                          }
                        }}
                        onBlur={() => {
                          if (completionPercentageRequired === '' || isNaN(Number(completionPercentageRequired))) {
                            setCompletionPercentageRequired(0);
                          }
                        }}
                        style={{ 
                          fontSize: '0.9rem', 
                          fontWeight: 600,
                          height: '42px',
                          paddingRight: '36px',
                          background: 'var(--bg-input)',
                          color: 'var(--text-main)',
                          border: '1px solid var(--border-subtle)',
                          borderRadius: 'var(--radius-md)',
                          width: '100%'
                        }}
                      />
                      <span style={{ 
                        position: 'absolute', 
                        right: '12px', 
                        fontSize: '0.88rem', 
                        fontWeight: 700, 
                        color: 'var(--text-muted)',
                        pointerEvents: 'none'
                      }}>%</span>
                    </div>
                    <span className="text-muted text-xs" style={{ display: 'block', marginTop: '4px' }}>
                      {_ts('distinct_from_pass_marks_learner_56db07')}
                    </span>
                  </div>

                  <div>
                    <label className="form-label text-xs" style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span>{_ts('minimum_passing_score_1f1b9f')}</span>
                      <span style={{ color: 'var(--success)', fontWeight: 700 }}>
                        {passingMarks} {_ts('pts_180404')}{Math.round((passingMarks / (totalMarks || 1)) * 100)}%)
                      </span>
                    </label>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <input
                        type="number"
                        min="1"
                        max={totalMarks}
                        className="form-input text-xs"
                        style={{ height: '42px', fontWeight: 700 }}
                        value={rawPassMarks}
                        onChange={(e) => {
                          const val = e.target.value;
                          setRawPassMarks(val);
                          const num = parseInt(val, 10);
                          if (!isNaN(num) && num >= 1 && num <= totalMarks) {
                            setPassingMarks(num);
                          }
                        }}
                        onBlur={() => {
                          const num = parseInt(rawPassMarks, 10);
                          if (isNaN(num) || num < 1) {
                            setRawPassMarks('1');
                            setPassingMarks(1);
                          } else if (num > totalMarks) {
                            setRawPassMarks(String(totalMarks));
                            setPassingMarks(totalMarks);
                          }
                        }}
                      />
                      <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                        / {totalMarks} {_ts('marks_b6e4b1')}
                      </span>
                    </div>
                    <span className="text-muted text-xs" style={{ display: 'block', marginTop: '4px' }}>
                      {_ts('candidate_must_score_at_least_th_b96213')}
                    </span>
                  </div>

                  <div>
                    <label className="form-label text-xs">{_ts('reward_points_on_pass_d6c173')}</label>
                    <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                      <input
                        type="number"
                        min="0"
                        className="form-input"
                        value={completionPoints}
                        onWheel={(e) => (e.target as HTMLElement).blur()}
                        onChange={(e) => {
                          const raw = e.target.value;
                          if (raw === '') {
                            setCompletionPoints('');
                            return;
                          }
                          const clean = raw.length > 1 ? raw.replace(/^0+(?=\d)/, '') : raw;
                          const num = Number(clean);
                          if (!isNaN(num)) {
                            setCompletionPoints(Math.max(0, num));
                          }
                        }}
                        onBlur={() => {
                          if (completionPoints === '' || isNaN(Number(completionPoints))) {
                            setCompletionPoints(0);
                          }
                        }}
                        style={{ 
                          fontSize: '0.9rem', 
                          fontWeight: 600,
                          height: '42px',
                          paddingRight: '42px',
                          background: 'var(--bg-input)',
                          color: 'var(--text-main)',
                          border: '1px solid var(--border-subtle)',
                          borderRadius: 'var(--radius-md)',
                          width: '100%'
                        }}
                      />
                      <span style={{ 
                        position: 'absolute', 
                        right: '12px', 
                        fontSize: '0.82rem', 
                        fontWeight: 600, 
                        color: 'var(--text-muted)',
                        pointerEvents: 'none'
                      }}>{_ts('pts_8c9a70')}</span>
                    </div>
                    <span className="text-muted text-xs" style={{ display: 'block', marginTop: '4px' }}>
                      {_ts('awarded_strictly_once_upon_meeti_aa55ce')}
                    </span>
                  </div>
                </div>

                {/* 3. Certificate Signatory & Template (Shown when Certificate is Enabled) */}
                {certificateEnabled && (
                  <div style={{
                    border: '1px solid rgba(37, 99, 235, 0.25)',
                    borderRadius: 'var(--radius-md)',
                    padding: '16px',
                    background: 'rgba(37, 99, 235, 0.03)'
                  }}>
                    <div style={{ fontWeight: 600, fontSize: '0.85rem', marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <PenTool size={15} color="var(--primary)" /> {_ts('certificate_template_authorized__300755')}
                    </div>

                    <div className="grid-2" style={{ gap: '14px', marginBottom: '14px' }}>
                      <div>
                        <label className="form-label text-xs">{_ts('certificate_template_c92797')}</label>
                        <select
                          className="form-select"
                          value={certTemplateId}
                          onChange={(e) => setCertTemplateId(e.target.value as any)}
                          style={{ 
                            fontSize: '0.85rem',
                            height: '42px',
                            background: 'var(--bg-input)',
                            color: 'var(--text-main)',
                            border: '1px solid var(--border-subtle)',
                            borderRadius: 'var(--radius-md)',
                            width: '100%',
                            padding: '0 12px'
                          }}
                        >
                          <option style={{ background: 'var(--bg-card)', color: 'var(--text-main)' }} value="distinction">{_ts('distinction_honors_venilearn_blu_da663a')}</option>
                        </select>
                      </div>

                      <div>
                        <label className="form-label text-xs">{_ts('authorized_signatory_authority_b49ac4')}</label>
                        <select
                          className="form-select"
                          value={selectedSignatoryOption}
                          onChange={(e) => {
                            const val = e.target.value;
                            setSelectedSignatoryOption(val);
                            if (val === 'creator') {
                              setCertSignerName(creatorDefaultSig.name);
                              setCertSignerTitle(creatorDefaultSig.designation);
                              setCertSignerImage(creatorDefaultSig.signatureImage || '');
                            } else if (val === 'custom') {
                              // keep custom
                            } else {
                              const found = approvedSignatories.find((s) => s.id === val);
                              if (found) {
                                setCertSignerName(found.name);
                                setCertSignerTitle(found.designation);
                                setCertSignerImage(found.signatureImage || '');
                              }
                            }
                          }}
                          style={{ 
                            fontSize: '0.85rem',
                            height: '42px',
                            background: 'var(--bg-input)',
                            color: 'var(--text-main)',
                            border: '1px solid var(--border-subtle)',
                            borderRadius: 'var(--radius-md)',
                            width: '100%',
                            padding: '0 12px'
                          }}
                        >
                          <option style={{ background: 'var(--bg-card)', color: 'var(--text-main)' }} value="creator">
                            {_ts('my_profile_signature_8ff764')}{creatorDefaultSig.name || user?.displayName || 'Creator'})
                          </option>
                          {approvedSignatories.map((sig) => (
                            <option style={{ background: 'var(--bg-card)', color: 'var(--text-main)' }} key={sig.id} value={sig.id}>
                              {sig.name} {_ts('mdash_6c3ae8')} {sig.designation}
                            </option>
                          ))}
                          <option style={{ background: 'var(--bg-card)', color: 'var(--text-main)' }} value="custom">{_ts('custom_signatory_details_4f3f92')}</option>
                        </select>
                      </div>
                    </div>

                    {/* Signatory Name & Designation Inputs */}
                    <div className="grid-2" style={{ gap: '14px', marginBottom: '14px' }}>
                      <div>
                        <label className="form-label text-xs">{_ts('signatory_name_be4f28')}</label>
                        <input
                          type="text"
                          className="form-input"
                          value={certSignerName}
                          onChange={(e) => setCertSignerName(e.target.value)}
                          placeholder={_ts('e_g_dr_james_wilson_ec7840')}
                          style={{ 
                            fontSize: '0.85rem',
                            height: '42px',
                            background: 'var(--bg-input)',
                            color: 'var(--text-main)',
                            border: '1px solid var(--border-subtle)',
                            borderRadius: 'var(--radius-md)',
                            width: '100%',
                            padding: '0 12px'
                          }}
                        />
                      </div>
                      <div>
                        <label className="form-label text-xs">{_ts('signatory_designation_title_43d6ad')}</label>
                        <input
                          type="text"
                          className="form-input"
                          value={certSignerTitle}
                          onChange={(e) => setCertSignerTitle(e.target.value)}
                          placeholder={_ts('e_g_principal_faculty_evaluator_90eb84')}
                          style={{ 
                            fontSize: '0.85rem',
                            height: '42px',
                            background: 'var(--bg-input)',
                            color: 'var(--text-main)',
                            border: '1px solid var(--border-subtle)',
                            borderRadius: 'var(--radius-md)',
                            width: '100%',
                            padding: '0 12px'
                          }}
                        />
                      </div>
                    </div>

                    {/* Signature Status & Warning */}
                    {!userHasSignature && selectedSignatoryOption === 'creator' && !certSignerImage && (
                      <div style={{
                        background: 'rgba(245, 158, 11, 0.1)',
                        border: '1px solid rgba(245, 158, 11, 0.3)',
                        borderRadius: 'var(--radius-md)',
                        padding: '10px 14px',
                        marginBottom: '14px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '10px'
                      }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <AlertTriangle size={16} color="var(--warning)" />
                          <span style={{ fontSize: '0.8rem', color: 'var(--text-main)' }}>
                            {_ts('no_digital_signature_image_is_sa_c97274')}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            window.history.pushState({}, '', '/profile');
                            window.dispatchEvent(new PopStateEvent('popstate'));
                          }}
                          className="btn btn-secondary text-xs"
                          style={{ whiteSpace: 'nowrap', padding: '4px 10px' }}
                        >
                          {_ts('configure_signature_f62706')}
                        </button>
                      </div>
                    )}

                    {/* Live Certificate Signatory Snapshot Preview */}
                    <div style={{
                      background: 'var(--bg-surface)',
                      border: '1px dashed var(--border-subtle)',
                      borderRadius: 'var(--radius-md)',
                      padding: '14px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '16px'
                    }}>
                      <div>
                        <div className="text-muted text-xs font-semibold" style={{ textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                          {_ts('certificate_signatory_snapshot_p_edd3ce')}
                        </div>
                        <div style={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--text-main)', marginTop: '2px' }}>
                          {certSignerName || 'Signatory Name'}
                        </div>
                        <div className="text-secondary text-xs">
                          {certSignerTitle || 'Authorized Signatory Title'}
                        </div>
                      </div>

                      <div style={{
                        width: '150px',
                        height: '50px',
                        borderBottom: '1.5px solid var(--border-subtle)',
                        display: 'flex',
                        alignItems: 'flex-end',
                        justifyContent: 'center',
                        paddingBottom: '4px'
                      }}>
                        {certSignerImage ? (
                          <img
                            src={certSignerImage}
                            alt="Signatory Signature"
                            style={{ maxHeight: '42px', maxWidth: '100%', objectFit: 'contain' }}
                          />
                        ) : (
                          <span style={{ fontFamily: 'Georgia, serif', fontStyle: 'italic', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                            {certSignerName || 'Signature'}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Persist Error Alert Banner */}
              {persistError && (
                <div style={{
                  width: '100%',
                  background: 'var(--danger-bg, #fee2e2)',
                  border: '1px solid var(--danger, #ef4444)',
                  color: 'var(--danger, #dc2626)',
                  padding: '12px 16px',
                  borderRadius: '8px',
                  marginBottom: '16px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '10px',
                  fontSize: '0.875rem'
                }}>
                  <AlertTriangle size={18} style={{ flexShrink: 0 }} />
                  <span style={{ flex: 1, wordBreak: 'break-word' }}>{persistError}</span>
                </div>
              )}

              {/* Publish Action Buttons */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={isPersisting}
                  onClick={() => setStep('review_edit')}
                >
                  <ArrowLeft size={16} /> {_ts('back_to_question_review_f15477')}
                </button>

                <div style={{ display: 'flex', gap: '10px' }}>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    disabled={isPersisting}
                    onClick={() => handleFinalizeAssessment(false)}
                  >
                    {isPersisting ? 'Saving...' : _ts('save_as_draft_ca87ba')}
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={isPersisting}
                    onClick={() => handleFinalizeAssessment(true)}
                  >
                    {isPersisting ? (
                      <>
                        <RefreshCw size={16} className="animate-spin" /> {_ts('persisting_to_database_d137cd')}
                      </>
                    ) : (
                      <>
                        <CheckCircle2 size={16} /> {_ts('publish_assessment_228c05')}
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Learner Preview Modal */}
        {isPreviewOpen && (
          <div
            className="modal-overlay"
            style={{ zIndex: 1300 }}
            onClick={() => setIsPreviewOpen(false)}
          >
            <div
              className="modal-card"
              style={{ maxWidth: '720px', maxHeight: '85vh', overflowY: 'auto' }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="modal-header">
                <div>
                  <h3 style={{ fontSize: '1.15rem', margin: 0 }}>{_ts('learner_assessment_simulation_pr_abae4c')}</h3>
                  <div className="text-muted text-xs">{title} {_ts('bull_8d0ebc')} {durationMinutes} {_ts('minutes_bull_1af425')} {sumOfQuestionMarks} {_ts('marks_b6e4b1')}</div>
                </div>
                <button onClick={() => setIsPreviewOpen(false)} style={{ color: 'var(--text-muted)' }}>
                  <X size={20} />
                </button>
              </div>

              <div className="modal-body">
                <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                  {questions.map((q, idx) => (
                    <div
                      key={q.id}
                      style={{
                        padding: '16px',
                        background: 'var(--bg-card)',
                        border: '1px solid var(--border-subtle)',
                        borderRadius: 'var(--radius-md)'
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
                        <span style={{ fontWeight: 600, fontSize: '0.9rem' }}>{_ts('question_a97ea5')} {idx + 1}</span>
                        <span className="badge badge-draft text-xs">{q.points} {_ts('points_75dd5f')}</span>
                      </div>
                      <p style={{ margin: '0 0 12px 0', fontSize: '0.92rem' }}>{q.prompt}</p>

                      {q.options && q.options.length > 0 && (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                          {q.options.map((opt) => (
                            <label
                              key={opt.id}
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: '10px',
                                padding: '8px 12px',
                                borderRadius: 'var(--radius-sm)',
                                background: 'var(--bg-input)',
                                border: '1px solid var(--border-subtle)',
                                fontSize: '0.85rem',
                                cursor: 'pointer'
                              }}
                            >
                              <input
                                type={q.type === 'single_choice' || q.type === 'true_false' ? 'radio' : 'checkbox'}
                                name={`preview-q-${q.id}`}
                                disabled
                              />
                              <span>{opt.text}</span>
                            </label>
                          ))}
                        </div>
                      )}

                      {q.type === 'short_answer' && (
                        <input
                          type="text"
                          disabled
                          placeholder={_ts('type_answer_here_383203')}
                          className="form-input text-xs"
                          style={{ opacity: 0.8 }}
                        />
                      )}

                      {q.type === 'essay' && (
                        <textarea
                          rows={3}
                          disabled
                          placeholder={_ts('type_descriptive_analysis_respon_dce875')}
                          className="form-input text-xs"
                          style={{ opacity: 0.8 }}
                        />
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setIsPreviewOpen(false)}
                >
                  {_ts('close_preview_33321f')}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Modal: Full Video Transcript & Timestamps Review */}
        {isVideoTranscriptModalOpen && (
          <div
            className="modal-overlay"
            style={{ zIndex: 1500 }}
            onClick={() => setIsVideoTranscriptModalOpen(false)}
          >
            <div
              className="modal-card"
              style={{ maxWidth: '800px', maxHeight: '85vh', display: 'flex', flexDirection: 'column' }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="modal-header">
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <FileText size={20} color="var(--primary)" />
                  <div>
                    <h3 style={{ fontSize: '1.05rem', margin: 0, fontWeight: 700 }}>
                      {_ts('video_lecture_transcript_timesta_e4c244')}
                    </h3>
                    <div className="text-muted text-xs">
                      {videoFile?.name || 'Uploaded Video'} {_ts('bull_transcribed_via_faster_whis_1b212c')} {videoSegments.length} {_ts('segments_1f982d')}
                    </div>
                  </div>
                </div>
                <button
                  onClick={() => setIsVideoTranscriptModalOpen(false)}
                  style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}
                >
                  <X size={20} />
                </button>
              </div>

              <div className="modal-body" style={{ flex: 1, overflowY: 'auto', padding: '16px' }}>
                <div style={{ display: 'flex', gap: '10px', marginBottom: '14px' }}>
                  <div style={{ position: 'relative', flex: 1 }}>
                    <Search
                      size={15}
                      style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }}
                    />
                    <input
                      type="text"
                      className="form-input text-xs"
                      style={{ paddingLeft: '32px' }}
                      placeholder={_ts('search_lecture_words_or_concepts_c42a0a')}
                      value={transcriptSearch}
                      onChange={(e) => setTranscriptSearch(e.target.value)}
                    />
                  </div>
                  <button
                    type="button"
                    className="btn btn-secondary text-xs"
                    onClick={() => {
                      if (videoTranscript) {
                        navigator.clipboard.writeText(videoTranscript);
                        alert('Full transcript copied to clipboard!');
                      }
                    }}
                  >
                    {_ts('copy_transcript_7a4499')}
                  </button>
                </div>

                {videoSummary && !transcriptSearch && (
                  <div
                    style={{
                      background: 'rgba(99, 102, 241, 0.06)',
                      border: '1px solid rgba(99, 102, 241, 0.2)',
                      borderRadius: 'var(--radius-md)',
                      padding: '12px 14px',
                      marginBottom: '14px',
                      fontSize: '0.83rem',
                      lineHeight: 1.5,
                      color: 'var(--text-main)',
                      whiteSpace: 'pre-wrap'
                    }}
                  >
                    <div style={{ fontWeight: 700, marginBottom: '6px', color: 'var(--primary)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <Sparkles size={14} /> {_ts('full_video_executive_summary_dc9d46')}
                    </div>
                    {videoSummary}
                  </div>
                )}

                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {videoSegments
                    .filter((seg) => !transcriptSearch.trim() || seg.text.toLowerCase().includes(transcriptSearch.toLowerCase()))
                    .map((seg) => (
                      <div
                        key={seg.id}
                        style={{
                          display: 'flex',
                          alignItems: 'flex-start',
                          gap: '12px',
                          padding: '10px 12px',
                          borderRadius: 'var(--radius-md)',
                          background: 'var(--bg-input)',
                          border: '1px solid var(--border-subtle)',
                          fontSize: '0.85rem'
                        }}
                      >
                        <span
                          className="badge text-xs"
                          style={{
                            background: 'rgba(99, 102, 241, 0.15)',
                            color: 'var(--primary)',
                            fontFamily: 'monospace',
                            fontWeight: 700,
                            whiteSpace: 'nowrap'
                          }}
                        >
                          {seg.timestampBadge}
                        </span>
                        <div style={{ flex: 1, lineHeight: '1.5' }}>
                          {seg.text}
                        </div>
                      </div>
                    ))}
                  {videoSegments.length === 0 && (
                    <div className="text-muted text-xs" style={{ textAlign: 'center', padding: '30px' }}>
                      {_ts('no_segment_data_available_d617d2')}
                    </div>
                  )}
                </div>
              </div>

              <div className="modal-footer" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span className="text-muted text-xs">
                  {_ts('generated_questions_are_strictly_9f2da5')}
                </span>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => setIsVideoTranscriptModalOpen(false)}
                >
                  {_ts('close_transcript_6ced78')}
                </button>
              </div>
            </div>
          </div>
        )}
            {/* Interactive Video Edit & Crop Modal */}
      {isVideoCropModalOpen && (videoFile || videoPreviewUrl) && (
        <VideoCropModal
          isOpen={isVideoCropModalOpen}
          onClose={() => setIsVideoCropModalOpen(false)}
          videoSrc={videoFile || videoPreviewUrl!}
          initialCrop={videoCropMetadata || undefined}
          onApplyCrop={handleApplyVideoCrop}
        />
      )}

      <ConfirmationModal
        isOpen={Boolean(questionToDelete)}
        title={_ts('delete_question_4c39be')}
        message={`Are you sure you want to permanently delete this question? "${questionToDelete?.prompt?.slice(0, 90)}..." This action cannot be undone.`}
        confirmLabel="Delete Question"
        cancelLabel="Cancel"
        onConfirm={confirmDeleteQuestion}
        onCancel={() => setQuestionToDelete(null)}
        isDestructive={true}
      />

      {/* Published Successfully Confirmation Popup Modal */}
      {publishedSuccessAssessment && (
        <div
          className="modal-overlay"
          style={{
            zIndex: 1300,
            background: 'rgba(0, 0, 0, 0.78)',
            backdropFilter: 'blur(8px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
          onClick={(e) => e.stopPropagation()}
        >
          <div
            className="modal-card"
            style={{
              maxWidth: '520px',
              width: '92vw',
              background: '#181920',
              border: '1px solid rgba(16, 185, 129, 0.45)',
              borderRadius: '16px',
              padding: '28px 24px',
              textAlign: 'center',
              boxShadow: '0 24px 60px rgba(0, 0, 0, 0.75)',
            }}
          >
            {/* Green Success Badge */}
            <div
              style={{
                width: '68px',
                height: '68px',
                borderRadius: '50%',
                background: 'rgba(16, 185, 129, 0.15)',
                color: '#10B981',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                marginBottom: '16px',
                border: '2px solid rgba(16, 185, 129, 0.4)',
                boxShadow: '0 0 25px rgba(16, 185, 129, 0.25)',
              }}
            >
              <CheckCircle2 size={38} />
            </div>

            <h3 style={{ fontSize: '1.35rem', fontWeight: 800, color: '#ffffff', marginBottom: '8px' }}>
              {_ts('assessment_published_successfull_6676ed')}
            </h3>
            <p style={{ fontSize: '0.86rem', color: '#94a3b8', marginBottom: '20px', lineHeight: 1.5 }}>
              <strong style={{ color: '#f8fafc' }}>{publishedSuccessAssessment.title}</strong> {_ts('is_now_live_and_published_for_en_636577')}
            </p>

            {/* Assessment Parameters Overview */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: '10px',
                background: 'rgba(255, 255, 255, 0.03)',
                border: '1px solid rgba(255, 255, 255, 0.08)',
                borderRadius: '10px',
                padding: '14px',
                marginBottom: '22px',
                textAlign: 'left',
              }}
            >
              <div>
                <span style={{ color: '#94a3b8', display: 'block', fontSize: '0.72rem' }}>{_ts('total_questions_473d2b')}</span>
                <strong style={{ color: '#fff', fontSize: '0.88rem' }}>
                  {publishedSuccessAssessment.questionsData?.length || publishedSuccessAssessment.questionIds?.length || 0} {_ts('questions_6ce3bd')}
                </strong>
              </div>
              <div>
                <span style={{ color: '#94a3b8', display: 'block', fontSize: '0.72rem' }}>{_ts('scoring_marks_d83ff4')}</span>
                <strong style={{ color: '#fff', fontSize: '0.88rem' }}>
                  {publishedSuccessAssessment.totalMarks} {_ts('marks_pass_05da8b')} {publishedSuccessAssessment.passingMarks})
                </strong>
              </div>
              <div>
                <span style={{ color: '#94a3b8', display: 'block', fontSize: '0.72rem' }}>{_ts('required_completion_091731')}</span>
                <strong style={{ color: '#38bdf8', fontSize: '0.88rem' }}>
                  {publishedSuccessAssessment.completionPercentageRequired ?? 0}{_ts('rate_9fa441')}
                </strong>
              </div>
              <div>
                <span style={{ color: '#94a3b8', display: 'block', fontSize: '0.72rem' }}>{_ts('reward_points_543d7b')}</span>
                <strong style={{ color: '#fbbf24', fontSize: '0.88rem' }}>
                  {publishedSuccessAssessment.completionPoints ?? 0} {_ts('pts_8c9a70')}
                </strong>
              </div>
            </div>

            {/* Action Buttons */}
            <div style={{ display: 'flex', gap: '10px', justifyContent: 'center' }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  setPublishedSuccessAssessment(null);
                  onClose();
                }}
                style={{
                  fontWeight: 700,
                  padding: '10px 28px',
                  borderRadius: '8px',
                  background: 'linear-gradient(135deg, #10B981 0%, #059669 100%)',
                  border: 'none',
                  color: '#ffffff',
                  boxShadow: '0 4px 16px rgba(16, 185, 129, 0.35)',
                  cursor: 'pointer',
                  fontSize: '0.88rem',
                }}
              >
                {_ts('close_view_assessments_f14a31')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  </div>
  );
};