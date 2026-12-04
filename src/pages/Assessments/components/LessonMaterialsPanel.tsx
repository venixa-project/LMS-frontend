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
            <h3 style={{ margin: '0 0 6px' }}>Syncing "{bankName}" with Database...</h3>
            <p className="text-secondary text-xs" style={{ maxWidth: '460px', margin: '0 auto' }}>
              Preparing your PostgreSQL repository for lesson-wise PDF uploads.
            </p>
          </>
        ) : (
          <>
            <AlertCircle size={32} color="#f59e0b" style={{ marginBottom: '10px' }} />
            <h3 style={{ margin: '0 0 6px' }}>Sync Question Bank with Server</h3>
            <p className="text-secondary text-xs" style={{ maxWidth: '460px', margin: '0 auto 14px' }}>
              {syncError || `"${bankName}" is currently stored locally. Sync it to PostgreSQL to enable lesson-wise PDF uploads.`}
            </p>
            {onSyncBankToServer && (
              <button type="button" className="btn btn-primary btn-sm" onClick={() => void handleSyncBank()}>
                <RefreshCw size={13} /> Sync Now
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
            Assigned Course:
          </span>
          <select
            className="form-select"
            value={linkedCourseId}
            disabled={isLinkingCourse}
            onChange={(e) => void handleLinkCourseChange(e.target.value)}
            style={{ minWidth: '220px', width: 'auto', fontSize: '0.8rem', padding: '6px 10px' }}
          >
            <option value="">Auto-match by subject ({bankSubject || bankName})</option>
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
          </select>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <span className="badge badge-primary" style={{ fontSize: '0.75rem', padding: '5px 10px' }}>
            {lessons.length} {lessons.length === 1 ? 'Lesson' : 'Lessons'}
          </span>
          <span className="badge badge-published" style={{ fontSize: '0.75rem', padding: '5px 10px' }}>
            {lessons.reduce((sum, l) => sum + (l.documents?.length || 0), 0)}{' '}
            {lessons.reduce((sum, l) => sum + (l.documents?.length || 0), 0) === 1 ? 'PDF' : 'PDFs'}
          </span>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={openCreateLesson}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
          >
            <Plus size={14} /> Add Lesson
          </button>
        </div>
      </div>

      {/* Main Split: Lessons List (Left) & Lesson PDFs (Right) */}
      {isLoading ? (
        <div style={{ padding: '48px', textAlign: 'center', color: 'var(--text-muted)' }}>
          <RefreshCw size={24} className="spin" style={{ marginBottom: '8px' }} />
          <div className="text-sm">Loading lessons and PDF documents...</div>
        </div>
      ) : error ? (
        <div className="empty-state" style={{ padding: '36px' }}>
          <AlertCircle size={28} color="#ef4444" style={{ marginBottom: '8px' }} />
          <div style={{ fontWeight: 700, marginBottom: '6px' }}>Could not load Lesson Materials</div>
          <p className="text-secondary text-xs" style={{ marginBottom: '14px' }}>{error}</p>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => void loadLessons()}>
            <RefreshCw size={13} /> Retry
          </button>
        </div>
      ) : lessons.length === 0 ? (
        <div className="empty-state" style={{ padding: '44px 20px' }}>
          <BookOpen size={34} color="var(--primary)" style={{ marginBottom: '10px', opacity: 0.85 }} />
          <h3 style={{ margin: '0 0 6px' }}>No Lessons Created Yet</h3>
          <p className="text-secondary text-xs" style={{ maxWidth: '460px', margin: '0 auto 16px' }}>
            Organize <strong>{bankName}</strong> into lessons (e.g., Lesson 1 – Introduction, Lesson 2 – Core Concepts)
            and upload Study Materials or Long Question PDFs for students.
          </p>
          <button type="button" className="btn btn-primary btn-sm" onClick={openCreateLesson}>
            <Plus size={14} /> Add First Lesson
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
                        Lesson {lesson.lessonOrder}
                      </div>
                      <div style={{ fontWeight: 700, fontSize: '0.88rem', color: 'var(--text-main)' }}>
                        {lesson.title}
                      </div>
                    </div>
                    <span
                      className={`badge ${lesson.status === 'published' ? 'badge-published' : 'badge-warning'}`}
                      style={{ fontSize: '0.65rem', flexShrink: 0 }}
                    >
                      {lesson.status === 'published' ? 'Published' : 'Draft'}
                    </span>
                  </div>

                  {lesson.description && (
                    <div className="text-muted text-xs" style={{ lineHeight: 1.35 }}>
                      {lesson.description}
                    </div>
                  )}

                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '4px', paddingTop: '4px', borderTop: '1px solid var(--border-subtle)' }}>
                    <span className="text-muted text-xs" style={{ fontWeight: 600 }}>
                      {lesson.documents.length} PDF{lesson.documents.length === 1 ? '' : 's'}
                    </span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '2px' }} onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        disabled={idx === 0}
                        onClick={() => void handleMoveLesson(idx, -1)}
                        title="Move up"
                        style={{ padding: '3px' }}
                      >
                        <ArrowUp size={13} />
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        disabled={idx === lessons.length - 1}
                        onClick={() => void handleMoveLesson(idx, 1)}
                        title="Move down"
                        style={{ padding: '3px' }}
                      >
                        <ArrowDown size={13} />
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => void handleToggleLessonPublish(lesson)}
                        title={lesson.status === 'published' ? 'Unpublish lesson' : 'Publish lesson'}
                        style={{ padding: '3px' }}
                      >
                        {lesson.status === 'published' ? <Globe size={13} color="#10b981" /> : <Lock size={13} color="#f59e0b" />}
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => openEditLesson(lesson)}
                        title="Edit lesson"
                        style={{ padding: '3px' }}
                      >
                        <Edit2 size={13} />
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => setLessonToDelete(lesson)}
                        title="Delete lesson"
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
                      Upload PDF to Lesson {selectedLesson.lessonOrder}: {selectedLesson.title}
                    </h4>
                    <p className="text-muted text-xs" style={{ margin: '2px 0 0' }}>
                      Supports Study Materials and Long/Descriptive Question PDFs (up to 100 MB each, multiple files allowed)
                    </p>
                  </div>
                </div>

                {/* Category & Metadata Inputs */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px', marginBottom: '12px' }}>
                  <div>
                    <label className="form-label" style={{ marginBottom: '4px' }}>
                      Document Group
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
                      <option value="study_materials">Study Materials</option>
                      <option value="long_questions">Long Questions</option>
                    </select>
                  </div>

                  <div>
                    <label className="form-label" style={{ marginBottom: '4px' }}>
                      Category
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
                      Document Title (Optional for multi-upload)
                    </label>
                    <input
                      type="text"
                      className="form-input"
                      value={docTitle}
                      onChange={(e) => setDocTitle(e.target.value)}
                      placeholder="e.g. Java OOP Long Questions"
                    />
                  </div>

                  <div>
                    <label className="form-label" style={{ marginBottom: '4px' }}>
                      Visibility
                    </label>
                    <select
                      className="form-select"
                      value={docStatus}
                      onChange={(e) => setDocStatus(e.target.value as LessonStatus)}
                    >
                      <option value="published">Publish Immediately</option>
                      <option value="draft">Save as Draft (Preview first)</option>
                    </select>
                  </div>
                </div>

                <div style={{ marginBottom: '12px' }}>
                  <input
                    type="text"
                    className="form-input"
                    value={docDesc}
                    onChange={(e) => setDocDesc(e.target.value)}
                    placeholder="Document description or instructions for students (optional)..."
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
                      : 'Drag & drop PDF files here, or click to browse'}
                  </div>
                  <div className="text-muted text-xs" style={{ marginTop: '3px' }}>
                    Original PDFs are stored directly — no template conversion required
                  </div>
                </div>

                {/* Progress & Validation Error */}
                {isUploading && (
                  <div style={{ marginTop: '10px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', marginBottom: '4px' }}>
                      <span>Uploading PDF(s) to storage...</span>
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
                        <RefreshCw size={12} /> Retry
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
                      Clear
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
                    Lesson Documents ({selectedLesson.documents.length})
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
                    No PDFs uploaded in this lesson yet. Use the upload box above to add Study Materials or Long Questions.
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
                                  {isLongQ ? 'Long Questions' : 'Study Material'} &bull; {doc.category}
                                </span>
                                <span
                                  className={`badge ${doc.status === 'published' ? 'badge-published' : 'badge-warning'}`}
                                  style={{ fontSize: '0.66rem', whiteSpace: 'nowrap' }}
                                >
                                  {doc.status === 'published' ? 'Published' : 'Draft'}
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
                              <span>&bull;</span>
                              <span style={{ fontWeight: 600 }}>{formatFileSize(doc.fileSize)}</span>
                              <span>&bull;</span>
                              <span>Uploaded {new Date(doc.createdAt).toLocaleDateString()}</span>
                              {doc.uploadedByName && (
                                <>
                                  <span>&bull;</span>
                                  <span>by {doc.uploadedByName}</span>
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
                              title="Preview PDF"
                            >
                              <Eye size={13} /> Preview
                            </button>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() =>
                                void questionBankMaterialsApi
                                  .downloadDocument(doc.id, doc.originalFileName)
                                  .catch((err) => showNotice('error', err?.message || 'Download failed'))
                              }
                              title="Download original PDF"
                            >
                              <Download size={13} /> Download
                            </button>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => void handleToggleDocPublish(doc)}
                              title={doc.status === 'published' ? 'Unpublish' : 'Publish'}
                            >
                              {doc.status === 'published' ? 'Unpublish' : 'Publish'}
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
                              title="Replace PDF file"
                            >
                              <RefreshCw size={13} /> Replace
                            </button>
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              onClick={() => openEditDoc(doc)}
                              title="Edit metadata"
                            >
                              <Edit2 size={13} /> Edit
                            </button>
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              style={{ color: 'var(--danger)' }}
                              onClick={() => setDocToDelete(doc)}
                              title="Delete PDF"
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
                {editingLesson ? `Edit Lesson ${editingLesson.lessonOrder}` : 'Add New Lesson'}
              </h3>
              <button
                type="button"
                onClick={() => setLessonModalOpen(false)}
                aria-label="Close modal"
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
                    Lesson Title <span className="required">*</span>
                  </label>
                  <input
                    type="text"
                    className="form-input"
                    required
                    value={lessonTitle}
                    onChange={(e) => setLessonTitle(e.target.value)}
                    placeholder="e.g. Introduction to Java"
                  />
                </div>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label">Description</label>
                  <textarea
                    className="form-textarea"
                    rows={3}
                    value={lessonDesc}
                    onChange={(e) => setLessonDesc(e.target.value)}
                    placeholder="Brief summary of topics covered in this lesson..."
                  />
                </div>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label">Publication Status</label>
                  <select
                    className="form-select"
                    value={lessonStatus}
                    onChange={(e) => setLessonStatus(e.target.value as LessonStatus)}
                  >
                    <option value="published">Published (Visible to enrolled students)</option>
                    <option value="draft">Draft (Hidden from students)</option>
                  </select>
                </div>
              </div>
              <div className="modal-footer" style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setLessonModalOpen(false)}>
                  Cancel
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
                Edit Document Details
              </h3>
              <button
                type="button"
                onClick={() => setEditingDoc(null)}
                aria-label="Close modal"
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
                    Document Title <span className="required">*</span>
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
                    <label className="form-label">Document Group</label>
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
                      <option value="study_materials">Study Materials</option>
                      <option value="long_questions">Long Questions</option>
                    </select>
                  </div>
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label">Category</label>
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
                  <label className="form-label">Description</label>
                  <textarea
                    className="form-textarea"
                    rows={3}
                    value={editDocDesc}
                    onChange={(e) => setEditDocDesc(e.target.value)}
                  />
                </div>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label">Publication Status</label>
                  <select
                    className="form-select"
                    value={editDocStatus}
                    onChange={(e) => setEditDocStatus(e.target.value as LessonStatus)}
                  >
                    <option value="published">Published</option>
                    <option value="draft">Draft</option>
                  </select>
                </div>
              </div>
              <div className="modal-footer" style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setEditingDoc(null)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={isSavingDoc}>
                  {isSavingDoc ? 'Saving...' : 'Save Document'}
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
              <h3 style={{ margin: 0, fontSize: '1rem', color: 'var(--danger)' }}>Delete Lesson?</h3>
              <button type="button" onClick={() => setLessonToDelete(null)}>
                <X size={18} />
              </button>
            </div>
            <div className="modal-body">
              <p className="text-secondary text-sm" style={{ margin: 0 }}>
                Are you sure you want to delete <strong>Lesson {lessonToDelete.lessonOrder}: {lessonToDelete.title}</strong>?
                All {lessonToDelete.documents.length} PDF document(s) inside this lesson will also be removed.
              </p>
            </div>
            <div className="modal-footer" style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
              <button type="button" className="btn btn-secondary" onClick={() => setLessonToDelete(null)}>
                Cancel
              </button>
              <button type="button" className="btn btn-danger" onClick={() => void confirmDeleteLesson()}>
                Delete Lesson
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
              <h3 style={{ margin: 0, fontSize: '1rem', color: 'var(--danger)' }}>Delete PDF Document?</h3>
              <button type="button" onClick={() => setDocToDelete(null)}>
                <X size={18} />
              </button>
            </div>
            <div className="modal-body">
              <p className="text-secondary text-sm" style={{ margin: 0 }}>
                Are you sure you want to delete <strong>{docToDelete.title}</strong> ({docToDelete.originalFileName})?
                This removes the PDF from storage and hides it from students immediately.
              </p>
            </div>
            <div className="modal-footer" style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
              <button type="button" className="btn btn-secondary" onClick={() => setDocToDelete(null)}>
                Cancel
              </button>
              <button type="button" className="btn btn-danger" onClick={() => void confirmDeleteDoc()}>
                Delete PDF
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
