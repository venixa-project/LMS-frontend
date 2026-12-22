import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Plus,
  Edit2,
  Trash2,
  Upload,
  FileText,
  Eye,
  Download,
  RefreshCw,
  ArrowUp,
  ArrowDown,
  CheckCircle2,
  AlertCircle,
  BookOpen,
  FileQuestion,
  Globe,
  Lock,
  X,
  Link2,
} from 'lucide-react';
import {
  questionBankMaterialsApi,
  QuestionBankLessonItem,
  QuestionBankDocumentItem,
  DocumentCategoryGroup,
  LessonStatus,
  STUDY_MATERIAL_CATEGORIES,
  LONG_QUESTION_CATEGORIES,
  formatFileSize,
} from '../../../lib/questionBankMaterialsApi';
import { useCourseStore } from '../../../lib/courseStore';
import { PdfDocumentViewerModal } from '../../../components/Assessments/PdfDocumentViewerModal';
import { useTranslation } from 'react-i18next';

interface LessonMaterialsPanelProps {
  bankId: string;
  bankName: string;
  bankSubject: string;
  initialCourseId?: string | null;
  onCourseLinked?: (courseId: string | null) => void;
  onSyncBankToServer?: () => Promise<void>;
  onCountsChange?: (lessonCount: number, pdfCount: number) => void;
}

const MAX_PDF_BYTES = 100 * 1024 * 1024; // 100 MB

export const LessonMaterialsPanel: React.FC<LessonMaterialsPanelProps> = ({
  bankId,
  bankName,
  bankSubject,
  initialCourseId,
  onCourseLinked,
  onSyncBankToServer,
  onCountsChange,
}) => {
  const { t: _ts } = useTranslation('screens');
  const { courses, fetchCourses } = useCourseStore();
  const [linkedCourseId, setLinkedCourseId] = useState<string>(initialCourseId || '');
  const [isLinkingCourse, setIsLinkingCourse] = useState(false);
  const [isSyncingBank, setIsSyncingBank] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);

  const [lessons, setLessons] = useState<QuestionBankLessonItem[]>([]);
  const [selectedLessonId, setSelectedLessonId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Add/Edit Lesson Modal
  const [lessonModalOpen, setLessonModalOpen] = useState(false);
  const [editingLesson, setEditingLesson] = useState<QuestionBankLessonItem | null>(null);
  const [lessonTitle, setLessonTitle] = useState('');
  const [lessonDesc, setLessonDesc] = useState('');
  const [lessonStatus, setLessonStatus] = useState<LessonStatus>('published');
  const [isSavingLesson, setIsSavingLesson] = useState(false);

  // Upload PDF State
  const fileInputRef = useRef<HTMLInputElement>(null);
  const replaceInputRef = useRef<HTMLInputElement>(null);
  const [replaceTargetDocId, setReplaceTargetDocId] = useState<string | null>(null);

  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [docTitle, setDocTitle] = useState('');
  const [docDesc, setDocDesc] = useState('');
  const [docCategoryGroup, setDocCategoryGroup] = useState<DocumentCategoryGroup>('study_materials');
  const [docCategory, setDocCategory] = useState<string>(STUDY_MATERIAL_CATEGORIES[0]);
  const [docStatus, setDocStatus] = useState<LessonStatus>('published');
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  // Edit Document Metadata Modal
  const [editingDoc, setEditingDoc] = useState<QuestionBankDocumentItem | null>(null);
  const [editDocTitle, setEditDocTitle] = useState('');
  const [editDocDesc, setEditDocDesc] = useState('');
  const [editDocGroup, setEditDocGroup] = useState<DocumentCategoryGroup>('study_materials');
  const [editDocCategory, setEditDocCategory] = useState<string>(STUDY_MATERIAL_CATEGORIES[0]);
  const [editDocStatus, setEditDocStatus] = useState<LessonStatus>('published');
  const [isSavingDoc, setIsSavingDoc] = useState(false);

  // Delete Confirmations
  const [lessonToDelete, setLessonToDelete] = useState<QuestionBankLessonItem | null>(null);
  const [docToDelete, setDocToDelete] = useState<QuestionBankDocumentItem | null>(null);

  // Preview Modal
  const [previewDoc, setPreviewDoc] = useState<QuestionBankDocumentItem | null>(null);

  const isUuid = (val: string) =>
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val);

  useEffect(() => {
    fetchCourses().catch(() => {});
  }, [fetchCourses]);

  useEffect(() => {
    setLinkedCourseId(initialCourseId || '');
  }, [initialCourseId, bankId]);

  const showNotice = (type: 'success' | 'error', text: string) => {
    setToastMsg({ type, text });
    setTimeout(() => setToastMsg(null), 4500);
  };

  const loadLessons = useCallback(async () => {
    if (!bankId || !isUuid(bankId)) {
      setLessons([]);
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    setError(null);
    try {
      const data = await questionBankMaterialsApi.listLessons(bankId);
      setLessons(data);
      const totalPdfs = data.reduce((sum, l) => sum + (l.documents?.length || 0), 0);
      onCountsChange?.(data.length, totalPdfs);
      setSelectedLessonId((prev) => {
        if (prev && data.some((l) => l.id === prev)) return prev;
        return data[0]?.id || null;
      });
    } catch (err: any) {
      setError(err?.message || 'Failed to load lessons for this Question Bank.');
    } finally {
      setIsLoading(false);
    }
  }, [bankId]);

  useEffect(() => {
    void loadLessons();
  }, [loadLessons]);

  const selectedLesson = lessons.find((l) => l.id === selectedLessonId) || null;

  const handleLinkCourseChange = async (newCourseId: string) => {
    setLinkedCourseId(newCourseId);
    if (!isUuid(bankId)) return;
    setIsLinkingCourse(true);
    try {
      await questionBankMaterialsApi.linkCourse(bankId, newCourseId || null);
      onCourseLinked?.(newCourseId || null);
      showNotice('success', newCourseId ? 'Question Bank linked to selected course.' : 'Course link removed.');
    } catch (err: any) {
      showNotice('error', err?.message || 'Failed to update course link.');
    } finally {
      setIsLinkingCourse(false);
    }
  };

  // --- Lesson CRUD ---
  const openCreateLesson = () => {
    setEditingLesson(null);
    setLessonTitle('');
    setLessonDesc('');
    setLessonStatus('published');
    setLessonModalOpen(true);
  };

  const openEditLesson = (lesson: QuestionBankLessonItem) => {
    setEditingLesson(lesson);
    setLessonTitle(lesson.title);
    setLessonDesc(lesson.description || '');
    setLessonStatus(lesson.status);
    setLessonModalOpen(true);
  };

  const handleSaveLesson = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lessonTitle.trim()) return;
    setIsSavingLesson(true);
    try {
      if (editingLesson) {
        await questionBankMaterialsApi.updateLesson(bankId, editingLesson.id, {
          title: lessonTitle.trim(),
          description: lessonDesc.trim(),
          status: lessonStatus,
        });
        showNotice('success', 'Lesson updated.');
      } else {
        const created = await questionBankMaterialsApi.createLesson(bankId, {
          title: lessonTitle.trim(),
          description: lessonDesc.trim(),
          status: lessonStatus,
        });
        setSelectedLessonId(created.id);
        showNotice('success', 'Lesson created.');
      }
      setLessonModalOpen(false);
      await loadLessons();
    } catch (err: any) {
      showNotice('error', err?.message || 'Failed to save lesson.');
    } finally {
      setIsSavingLesson(false);
    }
  };

  const handleToggleLessonPublish = async (lesson: QuestionBankLessonItem) => {
    const nextStatus: LessonStatus = lesson.status === 'published' ? 'draft' : 'published';
    try {
      await questionBankMaterialsApi.updateLesson(bankId, lesson.id, { status: nextStatus });
      showNotice('success', `Lesson ${nextStatus === 'published' ? 'published' : 'moved to draft'}.`);
      await loadLessons();
    } catch (err: any) {
      showNotice('error', err?.message || 'Failed to update lesson status.');
    }
  };

  const handleMoveLesson = async (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= lessons.length) return;
    const reordered = [...lessons];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIdx, 0, moved);
    setLessons(reordered);
    try {
      const updated = await questionBankMaterialsApi.reorderLessons(
        bankId,
        reordered.map((l) => l.id)
      );
      setLessons(updated);
    } catch (err: any) {
      showNotice('error', err?.message || 'Failed to reorder lessons.');
      await loadLessons();
    }
  };

  const confirmDeleteLesson = async () => {
    if (!lessonToDelete) return;
    try {
      await questionBankMaterialsApi.deleteLesson(bankId, lessonToDelete.id);
      setLessonToDelete(null);
      showNotice('success', 'Lesson and its PDF documents deleted.');
      await loadLessons();
    } catch (err: any) {
      showNotice('error', err?.message || 'Failed to delete lesson.');
    }
  };

  // --- PDF Upload ---
  const validateAndStageFiles = (fileList: FileList | File[]) => {
    setUploadError(null);
    const arr = Array.from(fileList);
    const valid: File[] = [];
    for (const f of arr) {
      const isPdf = f.name.toLowerCase().endsWith('.pdf') || f.type === 'application/pdf';
      if (!isPdf) {
        setUploadError(`"${f.name}" is not a valid PDF file. Only .pdf files are supported.`);
        return;
      }
      if (f.size <= 0) {
        setUploadError(`"${f.name}" is empty (0 bytes).`);
        return;
      }
      if (f.size > MAX_PDF_BYTES) {
        setUploadError(`"${f.name}" exceeds the 100 MB per-file limit.`);
        return;
      }
      valid.push(f);
    }
    setPendingFiles(valid);
    if (valid.length === 1 && !docTitle.trim()) {
      setDocTitle(valid[0].name.replace(/\.pdf$/i, ''));
    }
  };

  const handleUploadPdfs = async () => {
    if (!selectedLesson || pendingFiles.length === 0) return;
    setIsUploading(true);
    setUploadError(null);
    setUploadProgress(5);
    try {
      const uploaded = await questionBankMaterialsApi.uploadDocumentsWithProgress(
        bankId,
        selectedLesson.id,
        pendingFiles,
        {
          title: docTitle.trim() || undefined,
          description: docDesc.trim() || undefined,
          categoryGroup: docCategoryGroup,
          category: docCategory,
          status: docStatus,
        },
        (pct) => setUploadProgress(pct)
      );
      setPendingFiles([]);
      setDocTitle('');
      setDocDesc('');
      setUploadProgress(0);
      if (fileInputRef.current) fileInputRef.current.value = '';
      showNotice('success', `${uploaded.length} PDF document(s) uploaded to "${selectedLesson.title}".`);
      await loadLessons();
    } catch (err: any) {
      setUploadError(err?.message || 'Upload failed. You can retry without re-selecting your files.');
    } finally {
      setIsUploading(false);
    }
  };

  // --- Document Actions ---
  const openEditDoc = (doc: QuestionBankDocumentItem) => {
    setEditingDoc(doc);
    setEditDocTitle(doc.title);
    setEditDocDesc(doc.description || '');
    setEditDocGroup(doc.categoryGroup);
    setEditDocCategory(doc.category);
    setEditDocStatus(doc.status);
  };

  const handleSaveDocMetadata = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingDoc || !editDocTitle.trim()) return;
    setIsSavingDoc(true);
    try {
      await questionBankMaterialsApi.updateDocument(editingDoc.id, {
        title: editDocTitle.trim(),
        description: editDocDesc.trim(),
        categoryGroup: editDocGroup,
        category: editDocCategory,
        status: editDocStatus,
      });
      setEditingDoc(null);
      showNotice('success', 'Document metadata updated.');
      await loadLessons();
    } catch (err: any) {
      showNotice('error', err?.message || 'Failed to update document.');
    } finally {
      setIsSavingDoc(false);
    }
  };

  const handleToggleDocPublish = async (doc: QuestionBankDocumentItem) => {
    const nextStatus: LessonStatus = doc.status === 'published' ? 'draft' : 'published';
    try {
      await questionBankMaterialsApi.updateDocument(doc.id, { status: nextStatus });
      showNotice('success', `Document ${nextStatus === 'published' ? 'published to students' : 'unpublished'}.`);
      await loadLessons();
    } catch (err: any) {
      showNotice('error', err?.message || 'Failed to update document status.');
    }
  };

  const handleReplaceFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const targetId = replaceTargetDocId;
    e.target.value = '';
    if (!file || !targetId) return;
    if (!file.name.toLowerCase().endsWith('.pdf')) {
      showNotice('error', 'Replacement file must be a .pdf document.');
      return;
    }
    if (file.size > MAX_PDF_BYTES) {
      showNotice('error', 'Replacement file exceeds the 100 MB limit.');
      return;
    }
    try {
      await questionBankMaterialsApi.replaceDocumentFileWithProgress(targetId, file);
      showNotice('success', 'PDF file replaced successfully.');
      await loadLessons();
    } catch (err: any) {
      showNotice('error', err?.message || 'Failed to replace PDF file.');
    } finally {
      setReplaceTargetDocId(null);
    }
  };

  const confirmDeleteDoc = async () => {
    if (!docToDelete) return;
    try {
      await questionBankMaterialsApi.deleteDocument(docToDelete.id);
      setDocToDelete(null);
      showNotice('success', 'PDF document deleted.');
      await loadLessons();
    } catch (err: any) {
      showNotice('error', err?.message || 'Failed to delete document.');
    }
  };

  const handleSyncBank = useCallback(async () => {
    if (!onSyncBankToServer) return;
    setIsSyncingBank(true);
    setSyncError(null);
    try {
      await onSyncBankToServer();
    } catch (err: any) {
      setSyncError(err?.message || 'Failed to sync Question Bank with server.');
    } finally {
      setIsSyncingBank(false);
    }
  }, [onSyncBankToServer]);

  useEffect(() => {
    if (bankId && !isUuid(bankId) && onSyncBankToServer) {
      void handleSyncBank();
    }
  }, [bankId]);

  if (!isUuid(bankId)) {
    return (
      <div className="empty-state" style={{ padding: '40px 24px' }}>
        {isSyncingBank ? (
          <>
            <RefreshCw size={30} className="spin" color="var(--primary)" style={{ marginBottom: '10px' }} />
            <h3 style={{ margin: '0 0 6px' }}>{_ts('syncing_16dda8')}{bankName}{_ts('with_database_81ec78')}</h3>
            <p className="text-secondary text-xs" style={{ maxWidth: '460px', margin: '0 auto' }}>
              {_ts('preparing_your_postgresql_reposi_847623')}
            </p>
          </>
        ) : (
          <>
            <AlertCircle size={32} color="#f59e0b" style={{ marginBottom: '10px' }} />
            <h3 style={{ margin: '0 0 6px' }}>{_ts('sync_question_bank_with_server_e77e65')}</h3>
            <p className="text-secondary text-xs" style={{ maxWidth: '460px', margin: '0 auto 14px' }}>
              {syncError || `"${bankName}" is currently stored locally. Sync it to PostgreSQL to enable lesson-wise PDF uploads.`}
            </p>
            {onSyncBankToServer && (
              <button type="button" className="btn btn-primary btn-sm" onClick={() => void handleSyncBank()}>
                <RefreshCw size={13} /> {_ts('sync_now_82f471')}
              </button>
            )}
          </>
        )}
      </div>
    );
  }

  const activeCategoryOptions =
    docCategoryGroup === 'long_questions' ? LONG_QUESTION_CATEGORIES : STUDY_MATERIAL_CATEGORIES;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      {/* Notification Banner */}
      {toastMsg && (
        <div
          style={{
            padding: '10px 14px',
            borderRadius: '8px',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            fontSize: '0.82rem',
            fontWeight: 600,
            background: toastMsg.type === 'success' ? 'rgba(16, 185, 129, 0.12)' : 'rgba(239, 68, 68, 0.12)',
            border: `1px solid ${toastMsg.type === 'success' ? 'rgba(16, 185, 129, 0.35)' : 'rgba(239, 68, 68, 0.35)'}`,
            color: toastMsg.type === 'success' ? '#10b981' : '#ef4444',
          }}
        >
          {toastMsg.type === 'success' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
          <span>{toastMsg.text}</span>
        </div>
      )}

      {/* Course Link & Add Lesson Header Bar */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '12px',
          padding: '12px 14px',
          borderRadius: '10px',
          background: 'var(--bg-input)',
          border: '1px solid var(--border-subtle)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <Link2 size={15} color="var(--primary)" />
          <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-main)' }}>
            {_ts('assigned_course_fe793c')}
          </span>
          <select
            className="form-select"
            value={linkedCourseId}
            disabled={isLinkingCourse}
            onChange={(e) => void handleLinkCourseChange(e.target.value)}
            style={{ minWidth: '220px', width: 'auto', fontSize: '0.8rem', padding: '6px 10px' }}
          >
            <option value="">{_ts('auto_match_by_subject_cefaad')}{bankSubject || bankName})</option>
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
          </select>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <span className="badge badge-primary" style={{ fontSize: '0.75rem', padding: '5px 10px' }}>
            {lessons.length} {lessons.length === 1 ? _ts('lesson_c88f4d') : _ts('lessons_454723')}
          </span>
          <span className="badge badge-published" style={{ fontSize: '0.75rem', padding: '5px 10px' }}>
            {lessons.reduce((sum, l) => sum + (l.documents?.length || 0), 0)}{' '}
            {lessons.reduce((sum, l) => sum + (l.documents?.length || 0), 0) === 1 ? 'PDF' : _ts('pdfs_76663c')}
          </span>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={openCreateLesson}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
          >
            <Plus size={14} /> {_ts('add_lesson_82ec46')}
          </button>
        </div>
      </div>

      {/* Main Split: Lessons List (Left) & Lesson PDFs (Right) */}
      {isLoading ? (
        <div style={{ padding: '48px', textAlign: 'center', color: 'var(--text-muted)' }}>
          <RefreshCw size={24} className="spin" style={{ marginBottom: '8px' }} />
          <div className="text-sm">{_ts('loading_lessons_and_pdf_document_25aad5')}</div>
        </div>
      ) : error ? (
        <div className="empty-state" style={{ padding: '36px' }}>
          <AlertCircle size={28} color="#ef4444" style={{ marginBottom: '8px' }} />
          <div style={{ fontWeight: 700, marginBottom: '6px' }}>{_ts('could_not_load_lesson_materials_678883')}</div>
          <p className="text-secondary text-xs" style={{ marginBottom: '14px' }}>{error}</p>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => void loadLessons()}>
            <RefreshCw size={13} /> {_ts('retry_6327b4')}
          </button>
        </div>
      ) : lessons.length === 0 ? (
        <div className="empty-state" style={{ padding: '44px 20px' }}>
          <BookOpen size={34} color="var(--primary)" style={{ marginBottom: '10px', opacity: 0.85 }} />
          <h3 style={{ margin: '0 0 6px' }}>{_ts('no_lessons_created_yet_ea8b1c')}</h3>
          <p className="text-secondary text-xs" style={{ maxWidth: '460px', margin: '0 auto 16px' }}>
            {_ts('organize_cc47cd')} <strong>{bankName}</strong> {_ts('into_lessons_e_g_lesson_1_introd_7ef3f7')}
          </p>
          <button type="button" className="btn btn-primary btn-sm" onClick={openCreateLesson}>
            <Plus size={14} /> {_ts('add_first_lesson_761ec8')}
          </button>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(220px, 260px) minmax(0, 1fr)', gap: '16px', alignItems: 'start' }}>
          {/* Left: Lessons List */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', minWidth: 0 }}>
            {lessons.map((lesson, idx) => {
              const isSelected = lesson.id === selectedLesson?.id;
              return (
                <div
                  key={lesson.id}
                  onClick={() => setSelectedLessonId(lesson.id)}
                  style={{
                    padding: '13px 14px',
                    borderRadius: '12px',
                    border: isSelected ? '1.5px solid var(--primary)' : '1px solid var(--border-subtle)',
                    background: isSelected ? 'var(--primary-light)' : 'var(--bg-input)',
                    boxShadow: isSelected ? '0 6px 18px rgba(37, 99, 235, 0.12)' : '0 1px 4px rgba(0, 0, 0, 0.04)',
                    cursor: 'pointer',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '8px',
                    transition: 'all 0.2s cubic-bezier(0.16, 1, 0.3, 1)',
                    animation: 'fadeIn 0.25s ease',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '6px' }}>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--primary)', textTransform: 'uppercase' }}>
                        {_ts('lesson_c88f4d')} {lesson.lessonOrder}
                      </div>
                      <div style={{ fontWeight: 700, fontSize: '0.88rem', color: 'var(--text-main)' }}>
                        {lesson.title}
                      </div>
                    </div>
                    <span
                      className={`badge ${lesson.status === 'published' ? 'badge-published' : 'badge-warning'}`}
                      style={{ fontSize: '0.65rem', flexShrink: 0 }}
                    >
                      {lesson.status === 'published' ? _ts('published_9b9d8a') : _ts('draft_f03ab1')}
                    </span>
                  </div>

                  {lesson.description && (
                    <div className="text-muted text-xs" style={{ lineHeight: 1.35 }}>
                      {lesson.description}
                    </div>
                  )}

                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '4px', paddingTop: '4px', borderTop: '1px solid var(--border-subtle)' }}>
                    <span className="text-muted text-xs" style={{ fontWeight: 600 }}>
                      {lesson.documents.length} {_ts('pdf_bcd1b6')}{lesson.documents.length === 1 ? '' : 's'}
                    </span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '2px' }} onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        disabled={idx === 0}
                        onClick={() => void handleMoveLesson(idx, -1)}
                        title={_ts('move_up_f77af7')}
                        style={{ padding: '3px' }}
                      >
                        <ArrowUp size={13} />
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        disabled={idx === lessons.length - 1}
                        onClick={() => void handleMoveLesson(idx, 1)}
                        title={_ts('move_down_dd9f0c')}
                        style={{ padding: '3px' }}
                      >
                        <ArrowDown size={13} />
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => void handleToggleLessonPublish(lesson)}
                        title={lesson.status === 'published' ? _ts('unpublish_lesson_0aa5b0') : _ts('publish_lesson_faf7f6')}
                        style={{ padding: '3px' }}
                      >
                        {lesson.status === 'published' ? <Globe size={13} color="#10b981" /> : <Lock size={13} color="#f59e0b" />}
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => openEditLesson(lesson)}
                        title={_ts('edit_lesson_536a13')}
                        style={{ padding: '3px' }}
                      >
                        <Edit2 size={13} />
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => setLessonToDelete(lesson)}
                        title={_ts('delete_lesson_a40983')}
                        style={{ padding: '3px', color: 'var(--danger)' }}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Right: Selected Lesson PDF Upload & Documents */}
          {selectedLesson && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', minWidth: 0 }}>
              {/* Upload PDF Box */}
              <div
                style={{
                  border: '1px solid var(--border-subtle)',
                  borderRadius: '12px',
                  padding: '16px',
                  background: 'var(--bg-card)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
                  <div>
                    <h4 style={{ margin: 0, fontSize: '0.98rem', fontWeight: 700 }}>
                      {_ts('upload_pdf_to_lesson_930b69')} {selectedLesson.lessonOrder}: {selectedLesson.title}
                    </h4>
                    <p className="text-muted text-xs" style={{ margin: '2px 0 0' }}>
                      {_ts('supports_study_materials_and_lon_436f6a')}
                    </p>
                  </div>
                </div>

                {/* Category & Metadata Inputs */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px', marginBottom: '12px' }}>
                  <div>
                    <label className="form-label" style={{ marginBottom: '4px' }}>
                      {_ts('document_group_8be997')}
                    </label>
                    <select
                      className="form-select"
                      value={docCategoryGroup}
                      onChange={(e) => {
                        const grp = e.target.value as DocumentCategoryGroup;
                        setDocCategoryGroup(grp);
                        setDocCategory(grp === 'long_questions' ? LONG_QUESTION_CATEGORIES[0] : STUDY_MATERIAL_CATEGORIES[0]);
                      }}
                    >
                      <option value="study_materials">{_ts('study_materials_677b1a')}</option>
                      <option value="long_questions">{_ts('long_questions_a67b23')}</option>
                    </select>
                  </div>

                  <div>
                    <label className="form-label" style={{ marginBottom: '4px' }}>
                      {_ts('category_3adbdb')}
                    </label>
                    <select
                      className="form-select"
                      value={docCategory}
                      onChange={(e) => setDocCategory(e.target.value)}
                    >
                      {activeCategoryOptions.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="form-label" style={{ marginBottom: '4px' }}>
                      {_ts('document_title_optional_for_mult_0d4344')}
                    </label>
                    <input
                      type="text"
                      className="form-input"
                      value={docTitle}
                      onChange={(e) => setDocTitle(e.target.value)}
                      placeholder={_ts('e_g_java_oop_long_questions_20758e')}
                    />
                  </div>

                  <div>
                    <label className="form-label" style={{ marginBottom: '4px' }}>
                      {_ts('visibility_1729a5')}
                    </label>
                    <select
                      className="form-select"
                      value={docStatus}
                      onChange={(e) => setDocStatus(e.target.value as LessonStatus)}
                    >
                      <option value="published">{_ts('publish_immediately_6fa7c0')}</option>
                      <option value="draft">{_ts('save_as_draft_preview_first_7d1a28')}</option>
                    </select>
                  </div>
                </div>

                <div style={{ marginBottom: '12px' }}>
                  <input
                    type="text"
                    className="form-input"
                    value={docDesc}
                    onChange={(e) => setDocDesc(e.target.value)}
                    placeholder={_ts('document_description_or_instruct_092e00')}
                  />
                </div>

                {/* Drag & Drop Zone */}
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragging(true);
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setIsDragging(false);
                    if (e.dataTransfer.files?.length) {
                      validateAndStageFiles(e.dataTransfer.files);
                    }
                  }}
                  onClick={() => fileInputRef.current?.click()}
                  style={{
                    border: `2px dashed ${isDragging ? 'var(--primary)' : 'var(--border-subtle)'}`,
                    borderRadius: '10px',
                    padding: '18px',
                    textAlign: 'center',
                    background: isDragging ? 'var(--primary-light)' : 'var(--bg-input)',
                    cursor: 'pointer',
                    transition: 'all 0.2s ease',
                  }}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="application/pdf,.pdf"
                    multiple
                    style={{ display: 'none' }}
                    onChange={(e) => {
                      if (e.target.files?.length) validateAndStageFiles(e.target.files);
                    }}
                  />
                  <Upload size={22} color="var(--primary)" style={{ marginBottom: '6px' }} />
                  <div style={{ fontWeight: 700, fontSize: '0.85rem', color: 'var(--text-main)' }}>
                    {pendingFiles.length > 0
                      ? `${pendingFiles.length} PDF file(s) selected: ${pendingFiles.map((f) => f.name).join(', ')}`
                      : _ts('drag_drop_pdf_files_here_or_clic_4ea52e')}
                  </div>
                  <div className="text-muted text-xs" style={{ marginTop: '3px' }}>
                    {_ts('original_pdfs_are_stored_directl_a1851a')}
                  </div>
                </div>

                {/* Progress & Validation Error */}
                {isUploading && (
                  <div style={{ marginTop: '10px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', marginBottom: '4px' }}>
                      <span>{_ts('uploading_pdf_s_to_storage_b13656')}</span>
                      <span>{uploadProgress}%</span>
                    </div>
                    <div style={{ height: '6px', background: 'var(--bg-input)', borderRadius: '999px', overflow: 'hidden' }}>
                      <div style={{ width: `${uploadProgress}%`, height: '100%', background: 'var(--primary)', transition: 'width 0.15s linear' }} />
                    </div>
                  </div>
                )}

                {uploadError && (
                  <div
                    style={{
                      marginTop: '10px',
                      padding: '8px 12px',
                      borderRadius: '6px',
                      background: 'rgba(239, 68, 68, 0.1)',
                      border: '1px solid rgba(239, 68, 68, 0.3)',
                      color: '#ef4444',
                      fontSize: '0.78rem',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '8px',
                    }}
                  >
                    <span>{uploadError}</span>
                    {pendingFiles.length > 0 && (
                      <button type="button" className="btn btn-secondary btn-sm" onClick={() => void handleUploadPdfs()}>
                        <RefreshCw size={12} /> {_ts('retry_6327b4')}
                      </button>
                    )}
                  </div>
                )}

                {pendingFiles.length > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '12px' }}>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      disabled={isUploading}
                      onClick={() => {
                        setPendingFiles([]);
                        setUploadError(null);
                        if (fileInputRef.current) fileInputRef.current.value = '';
                      }}
                    >
                      {_ts('clear_dc30bc')}
                    </button>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      disabled={isUploading}
                      onClick={() => void handleUploadPdfs()}
                    >
                      <Upload size={13} /> {isUploading ? 'Uploading...' : `Upload ${pendingFiles.length} PDF${pendingFiles.length > 1 ? 's' : ''}`}
                    </button>
                  </div>
                )}
              </div>

              {/* Hidden File Input for Replacing PDF */}
              <input
                ref={replaceInputRef}
                type="file"
                accept="application/pdf,.pdf"
                style={{ display: 'none' }}
                onChange={(e) => void handleReplaceFileSelected(e)}
              />

              {/* Uploaded PDFs List */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <h4 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 700 }}>
                    {_ts('lesson_documents_71b275')}{selectedLesson.documents.length})
                  </h4>
                </div>

                {selectedLesson.documents.length === 0 ? (
                  <div
                    style={{
                      padding: '28px',
                      borderRadius: '10px',
                      border: '1px dashed var(--border-subtle)',
                      textAlign: 'center',
                      color: 'var(--text-muted)',
                      fontSize: '0.82rem',
                    }}
                  >
                    {_ts('no_pdfs_uploaded_in_this_lesson__93693c')}
                  </div>
                ) : (
                  selectedLesson.documents.map((doc, docIdx) => {
                    const isLongQ = doc.categoryGroup === 'long_questions';
                    return (
                      <div
                        key={doc.id}
                        className="stat-card-link"
                        style={{
                          padding: '14px 16px',
                          borderRadius: '12px',
                          border: '1px solid var(--border-subtle)',
                          background: 'var(--bg-card)',
                          boxShadow: '0 2px 10px rgba(15, 23, 42, 0.05)',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '12px',
                          transition: 'transform 0.2s ease, box-shadow 0.2s ease, border-color 0.2s ease',
                          animation: 'scaleUp 0.24s cubic-bezier(0.16, 1, 0.3, 1) both',
                          animationDelay: `${docIdx * 45}ms`,
                        }}
                      >
                        {/* Top Row: Icon + Title + Badges */}
                        <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px', minWidth: 0 }}>
                          <div
                            style={{
                              width: '40px',
                              height: '40px',
                              borderRadius: '10px',
                              background: isLongQ
                                ? 'linear-gradient(135deg, rgba(139, 92, 246, 0.16) 0%, rgba(99, 102, 241, 0.16) 100%)'
                                : 'linear-gradient(135deg, rgba(239, 68, 68, 0.14) 0%, rgba(244, 63, 94, 0.14) 100%)',
                              color: isLongQ ? '#7c3aed' : '#ef4444',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              flexShrink: 0,
                              border: `1px solid ${isLongQ ? 'rgba(139, 92, 246, 0.25)' : 'rgba(239, 68, 68, 0.22)'}`,
                            }}
                          >
                            {isLongQ ? <FileQuestion size={20} /> : <FileText size={20} />}
                          </div>

                          <div style={{ minWidth: 0, flex: 1 }}>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                              <span
                                style={{
                                  fontWeight: 700,
                                  fontSize: '0.95rem',
                                  color: 'var(--text-main)',
                                  wordBreak: 'break-word',
                                }}
                              >
                                {doc.title}
                              </span>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                                <span
                                  className={`badge ${isLongQ ? 'badge-primary' : 'badge-published'}`}
                                  style={{ fontSize: '0.68rem', whiteSpace: 'nowrap' }}
                                >
                                  {isLongQ ? _ts('long_questions_a67b23') : _ts('study_material_89d364')} {_ts('bull_8d0ebc')} {doc.category}
                                </span>
                                <span
                                  className={`badge ${doc.status === 'published' ? 'badge-published' : 'badge-warning'}`}
                                  style={{ fontSize: '0.66rem', whiteSpace: 'nowrap' }}
                                >
                                  {doc.status === 'published' ? _ts('published_9b9d8a') : _ts('draft_f03ab1')}
                                </span>
                              </div>
                            </div>

                            {doc.description && (
                              <div className="text-secondary text-xs" style={{ marginTop: '4px', lineHeight: 1.45 }}>
                                {doc.description}
                              </div>
                            )}

                            <div
                              className="text-muted text-xs"
                              style={{
                                marginTop: '6px',
                                display: 'flex',
                                alignItems: 'center',
                                flexWrap: 'wrap',
                                gap: '6px',
                              }}
                            >
                              <span
                                style={{
                                  maxWidth: '280px',
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                  whiteSpace: 'nowrap',
                                  display: 'inline-block',
                                  verticalAlign: 'bottom',
                                }}
                                title={doc.originalFileName}
                              >
                                {doc.originalFileName}
                              </span>
                              <span>{_ts('bull_8d0ebc')}</span>
                              <span style={{ fontWeight: 600 }}>{formatFileSize(doc.fileSize)}</span>
                              <span>{_ts('bull_8d0ebc')}</span>
                              <span>{_ts('uploaded_fe8d58')} {new Date(doc.createdAt).toLocaleDateString()}</span>
                              {doc.uploadedByName && (
                                <>
                                  <span>{_ts('bull_8d0ebc')}</span>
                                  <span>{_ts('by_df3f07')} {doc.uploadedByName}</span>
                                </>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Bottom Action Toolbar */}
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: '8px',
                            flexWrap: 'wrap',
                            paddingTop: '10px',
                            borderTop: '1px solid var(--border-subtle)',
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => setPreviewDoc(doc)}
                              title={_ts('preview_pdf_dd07bc')}
                            >
                              <Eye size={13} /> {_ts('preview_31fde7')}
                            </button>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() =>
                                void questionBankMaterialsApi
                                  .downloadDocument(doc.id, doc.originalFileName)
                                  .catch((err) => showNotice('error', err?.message || 'Download failed'))
                              }
                              title={_ts('download_original_pdf_65aed6')}
                            >
                              <Download size={13} /> {_ts('download_801ab2')}
                            </button>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => void handleToggleDocPublish(doc)}
                              title={doc.status === 'published' ? _ts('unpublish_181e9a') : _ts('publish_110a4b')}
                            >
                              {doc.status === 'published' ? _ts('unpublish_181e9a') : _ts('publish_110a4b')}
                            </button>
                          </div>

                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              onClick={() => {
                                setReplaceTargetDocId(doc.id);
                                replaceInputRef.current?.click();
                              }}
                              title={_ts('replace_pdf_file_a8939f')}
                            >
                              <RefreshCw size={13} /> {_ts('replace_0ebe6d')}
                            </button>
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              onClick={() => openEditDoc(doc)}
                              title={_ts('edit_metadata_468645')}
                            >
                              <Edit2 size={13} /> {_ts('edit_7dce12')}
                            </button>
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              style={{ color: 'var(--danger)' }}
                              onClick={() => setDocToDelete(doc)}
                              title={_ts('delete_pdf_dac7f9')}
                            >
                              <Trash2 size={13} />
                            </button>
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
      )}

      {/* Modal: Add / Edit Lesson */}
      {lessonModalOpen && (
        <div
          className="modal-overlay"
          onClick={() => setLessonModalOpen(false)}
          style={{ zIndex: 1200, animation: 'fadeIn 0.2s ease' }}
        >
          <div
            className="modal-card"
            style={{
              maxWidth: '500px',
              width: '94%',
              animation: 'scaleUp 0.24s cubic-bezier(0.16, 1, 0.3, 1)',
              boxShadow: '0 24px 48px rgba(15, 23, 42, 0.25)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <h3 style={{ margin: 0, fontSize: '1.1rem', display: 'flex', alignItems: 'center', gap: '8px', color: '#ffffff' }}>
                <BookOpen size={18} />
                {editingLesson ? `Edit Lesson ${editingLesson.lessonOrder}` : _ts('add_new_lesson_f9062f')}
              </h3>
              <button
                type="button"
                onClick={() => setLessonModalOpen(false)}
                aria-label={_ts('close_modal_a20715')}
                style={{
                  color: '#ffffff',
                  background: 'rgba(255, 255, 255, 0.16)',
                  border: 'none',
                  borderRadius: '8px',
                  width: '30px',
                  height: '30px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                }}
              >
                <X size={16} />
              </button>
            </div>
            <form onSubmit={(e) => void handleSaveLesson(e)}>
              <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label">
                    {_ts('lesson_title_caa7b3')} <span className="required">*</span>
                  </label>
                  <input
                    type="text"
                    className="form-input"
                    required
                    value={lessonTitle}
                    onChange={(e) => setLessonTitle(e.target.value)}
                    placeholder={_ts('e_g_introduction_to_java_2e4972')}
                  />
                </div>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label">{_ts('description_b5a7ad')}</label>
                  <textarea
                    className="form-textarea"
                    rows={3}
                    value={lessonDesc}
                    onChange={(e) => setLessonDesc(e.target.value)}
                    placeholder={_ts('brief_summary_of_topics_covered__9a70ec')}
                  />
                </div>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label">{_ts('publication_status_7a9e7c')}</label>
                  <select
                    className="form-select"
                    value={lessonStatus}
                    onChange={(e) => setLessonStatus(e.target.value as LessonStatus)}
                  >
                    <option value="published">{_ts('published_visible_to_enrolled_st_28d179')}</option>
                    <option value="draft">{_ts('draft_hidden_from_students_dc5976')}</option>
                  </select>
                </div>
              </div>
              <div className="modal-footer" style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setLessonModalOpen(false)}>
                  {_ts('cancel_ea4788')}
                </button>
                <button type="submit" className="btn btn-primary" disabled={isSavingLesson}>
                  {isSavingLesson ? 'Saving...' : editingLesson ? 'Save Changes' : 'Create Lesson'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Edit Document Metadata */}
      {editingDoc && (
        <div
          className="modal-overlay"
          onClick={() => setEditingDoc(null)}
          style={{ zIndex: 1200, animation: 'fadeIn 0.2s ease' }}
        >
          <div
            className="modal-card"
            style={{
              maxWidth: '520px',
              width: '94%',
              animation: 'scaleUp 0.24s cubic-bezier(0.16, 1, 0.3, 1)',
              boxShadow: '0 24px 48px rgba(15, 23, 42, 0.25)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <h3 style={{ margin: 0, fontSize: '1.1rem', display: 'flex', alignItems: 'center', gap: '8px', color: '#ffffff' }}>
                <Edit2 size={16} />
                {_ts('edit_document_details_b4f030')}
              </h3>
              <button
                type="button"
                onClick={() => setEditingDoc(null)}
                aria-label={_ts('close_modal_a20715')}
                style={{
                  color: '#ffffff',
                  background: 'rgba(255, 255, 255, 0.16)',
                  border: 'none',
                  borderRadius: '8px',
                  width: '30px',
                  height: '30px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                }}
              >
                <X size={16} />
              </button>
            </div>
            <form onSubmit={(e) => void handleSaveDocMetadata(e)}>
              <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label">
                    {_ts('document_title_16e3b8')} <span className="required">*</span>
                  </label>
                  <input
                    type="text"
                    className="form-input"
                    required
                    value={editDocTitle}
                    onChange={(e) => setEditDocTitle(e.target.value)}
                  />
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label">{_ts('document_group_8be997')}</label>
                    <select
                      className="form-select"
                      value={editDocGroup}
                      onChange={(e) => {
                        const grp = e.target.value as DocumentCategoryGroup;
                        setEditDocGroup(grp);
                        setEditDocCategory(
                          grp === 'long_questions' ? LONG_QUESTION_CATEGORIES[0] : STUDY_MATERIAL_CATEGORIES[0]
                        );
                      }}
                    >
                      <option value="study_materials">{_ts('study_materials_677b1a')}</option>
                      <option value="long_questions">{_ts('long_questions_a67b23')}</option>
                    </select>
                  </div>
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label">{_ts('category_3adbdb')}</label>
                    <select
                      className="form-select"
                      value={editDocCategory}
                      onChange={(e) => setEditDocCategory(e.target.value)}
                    >
                      {(editDocGroup === 'long_questions' ? LONG_QUESTION_CATEGORIES : STUDY_MATERIAL_CATEGORIES).map(
                        (cat) => (
                          <option key={cat} value={cat}>
                            {cat}
                          </option>
                        )
                      )}
                    </select>
                  </div>
                </div>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label">{_ts('description_b5a7ad')}</label>
                  <textarea
                    className="form-textarea"
                    rows={3}
                    value={editDocDesc}
                    onChange={(e) => setEditDocDesc(e.target.value)}
                  />
                </div>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label">{_ts('publication_status_7a9e7c')}</label>
                  <select
                    className="form-select"
                    value={editDocStatus}
                    onChange={(e) => setEditDocStatus(e.target.value as LessonStatus)}
                  >
                    <option value="published">{_ts('published_9b9d8a')}</option>
                    <option value="draft">{_ts('draft_f03ab1')}</option>
                  </select>
                </div>
              </div>
              <div className="modal-footer" style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setEditingDoc(null)}>
                  {_ts('cancel_ea4788')}
                </button>
                <button type="submit" className="btn btn-primary" disabled={isSavingDoc}>
                  {isSavingDoc ? 'Saving...' : _ts('save_document_d93120')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirmation: Delete Lesson */}
      {lessonToDelete && (
        <div className="modal-overlay" onClick={() => setLessonToDelete(null)} style={{ zIndex: 1200 }}>
          <div className="modal-card" style={{ maxWidth: '420px' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 style={{ margin: 0, fontSize: '1rem', color: 'var(--danger)' }}>{_ts('delete_lesson_def241')}</h3>
              <button type="button" onClick={() => setLessonToDelete(null)}>
                <X size={18} />
              </button>
            </div>
            <div className="modal-body">
              <p className="text-secondary text-sm" style={{ margin: 0 }}>
                {_ts('are_you_sure_you_want_to_delete_05fd7d')} <strong>{_ts('lesson_c88f4d')} {lessonToDelete.lessonOrder}: {lessonToDelete.title}</strong>{_ts('all_aca147')} {lessonToDelete.documents.length} {_ts('pdf_document_s_inside_this_lesso_cdae51')}
              </p>
            </div>
            <div className="modal-footer" style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
              <button type="button" className="btn btn-secondary" onClick={() => setLessonToDelete(null)}>
                {_ts('cancel_ea4788')}
              </button>
              <button type="button" className="btn btn-danger" onClick={() => void confirmDeleteLesson()}>
                {_ts('delete_lesson_21828a')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation: Delete Document */}
      {docToDelete && (
        <div className="modal-overlay" onClick={() => setDocToDelete(null)} style={{ zIndex: 1200 }}>
          <div className="modal-card" style={{ maxWidth: '420px' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 style={{ margin: 0, fontSize: '1rem', color: 'var(--danger)' }}>{_ts('delete_pdf_document_30ada1')}</h3>
              <button type="button" onClick={() => setDocToDelete(null)}>
                <X size={18} />
              </button>
            </div>
            <div className="modal-body">
              <p className="text-secondary text-sm" style={{ margin: 0 }}>
                {_ts('are_you_sure_you_want_to_delete_05fd7d')} <strong>{docToDelete.title}</strong> ({docToDelete.originalFileName}{_ts('this_removes_the_pdf_from_storag_9704a7')}
              </p>
            </div>
            <div className="modal-footer" style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
              <button type="button" className="btn btn-secondary" onClick={() => setDocToDelete(null)}>
                {_ts('cancel_ea4788')}
              </button>
              <button type="button" className="btn btn-danger" onClick={() => void confirmDeleteDoc()}>
                {_ts('delete_pdf_dac7f9')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* In-App PDF Viewer Modal */}
      <PdfDocumentViewerModal documentItem={previewDoc} onClose={() => setPreviewDoc(null)} />
    </div>
  );
};
