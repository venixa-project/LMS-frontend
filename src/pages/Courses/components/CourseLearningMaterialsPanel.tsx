import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  BookOpen,
  FileText,
  FileQuestion,
  Search,
  Eye,
  Download,
  RefreshCw,
  AlertCircle,
  FolderOpen,
} from 'lucide-react';
import {
  questionBankMaterialsApi,
  QuestionBankLessonItem,
  QuestionBankDocumentItem,
  formatFileSize,
} from '../../../lib/questionBankMaterialsApi';
import { PdfDocumentViewerModal } from '../../../components/Assessments/PdfDocumentViewerModal';
import { useTranslation } from 'react-i18next';

interface CourseLearningMaterialsPanelProps {
  courseId: string;
  courseTitle: string;
}

export const CourseLearningMaterialsPanel: React.FC<CourseLearningMaterialsPanelProps> = ({
  courseId,
  courseTitle,
}) => {
  const { t: _ts } = useTranslation('screens');
  const [lessons, setLessons] = useState<QuestionBankLessonItem[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<'all' | 'study_materials' | 'long_questions'>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [previewDoc, setPreviewDoc] = useState<QuestionBankDocumentItem | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  const fetchMaterials = useCallback(async () => {
    if (!courseId) return;
    setIsLoading(true);
    setError(null);
    try {
      const res = await questionBankMaterialsApi.getStudentCourseMaterials(courseId);
      setLessons(Array.isArray(res?.lessons) ? res.lessons : []);
    } catch (err: any) {
      setError(err?.message || 'Unable to load learning materials.');
    } finally {
      setIsLoading(false);
    }
  }, [courseId]);

  useEffect(() => {
    void fetchMaterials();
  }, [fetchMaterials]);

  const filteredLessons = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return lessons
      .map((lesson) => {
        const docs = (lesson.documents || []).filter((doc) => {
          if (categoryFilter !== 'all' && doc.categoryGroup !== categoryFilter) {
            return false;
          }
          if (q) {
            const matchTitle = doc.title.toLowerCase().includes(q);
            const matchFile = doc.originalFileName.toLowerCase().includes(q);
            const matchCat = doc.category.toLowerCase().includes(q);
            if (!matchTitle && !matchFile && !matchCat) return false;
          }
          return true;
        });
        return { ...lesson, documents: docs };
      })
      .filter((lesson) => lesson.documents.length > 0);
  }, [lessons, categoryFilter, searchQuery]);

  const totalDocs = lessons.reduce((sum, l) => sum + (l.documents?.length || 0), 0);

  return (
    <div className="card" style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <div
            style={{
              width: '36px',
              height: '36px',
              borderRadius: '10px',
              background: 'rgba(37, 99, 235, 0.12)',
              color: '#2563eb',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <BookOpen size={18} />
          </div>
          <div>
            <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700 }}>
              {courseTitle} {_ts('ndash_learning_materials_5514b1')}
            </h3>
            <p className="text-muted text-xs" style={{ margin: '2px 0 0' }}>
              {_ts('lesson_wise_study_materials_and__a007d2')}{totalDocs} {_ts('published_2f2307')}
            </p>
          </div>
        </div>

        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => void fetchMaterials()}
          disabled={isLoading}
          style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}
        >
          <RefreshCw size={13} className={isLoading ? 'spin' : undefined} /> {_ts('refresh_63a6a8')}
        </button>
      </div>

      {/* Category Filter Pills + Search */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
          {[
            { key: 'all', label: _ts('all_documents_8b8660') },
            { key: 'study_materials', label: _ts('study_materials_677b1a') },
            { key: 'long_questions', label: _ts('long_questions_a67b23') },
          ].map((tab) => (
            <button
              key={tab.key}
              type="button"
              className={`btn btn-sm ${categoryFilter === tab.key ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setCategoryFilter(tab.key as any)}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div style={{ position: 'relative', minWidth: '220px', flex: '0 1 280px' }}>
          <Search
            size={14}
            style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }}
          />
          <input
            type="text"
            className="form-input"
            style={{ paddingLeft: '32px', fontSize: '0.82rem' }}
            placeholder={_ts('search_by_document_title_8f8070')}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
      </div>

      {downloadError && (
        <div
          style={{
            padding: '8px 12px',
            borderRadius: '6px',
            background: 'rgba(239, 68, 68, 0.1)',
            border: '1px solid rgba(239, 68, 68, 0.3)',
            color: '#ef4444',
            fontSize: '0.78rem',
          }}
        >
          {downloadError}
        </div>
      )}

      {/* Body */}
      {isLoading ? (
        <div style={{ padding: '28px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.84rem' }}>
          {_ts('loading_published_lesson_materia_3dcac3')}
        </div>
      ) : error ? (
        <div style={{ padding: '24px', textAlign: 'center' }}>
          <AlertCircle size={24} color="#ef4444" style={{ marginBottom: '6px' }} />
          <div className="text-secondary text-xs" style={{ marginBottom: '10px' }}>{error}</div>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => void fetchMaterials()}>
            <RefreshCw size={13} /> {_ts('retry_6327b4')}
          </button>
        </div>
      ) : filteredLessons.length === 0 ? (
        <div
          style={{
            padding: '28px',
            borderRadius: '10px',
            border: '1px dashed var(--border-subtle)',
            textAlign: 'center',
            color: 'var(--text-muted)',
          }}
        >
          <FolderOpen size={28} style={{ marginBottom: '8px', opacity: 0.6 }} />
          <div style={{ fontWeight: 600, fontSize: '0.88rem', color: 'var(--text-main)' }}>
            {totalDocs === 0 ? _ts('no_published_learning_materials__5e1e04') : _ts('no_matching_documents_found_b50d2f')}
          </div>
          <div className="text-xs" style={{ marginTop: '4px' }}>
            {totalDocs === 0
              ? _ts('published_study_notes_and_long_q_964a97')
              : _ts('try_clearing_your_search_or_sele_363606')}
          </div>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          {filteredLessons.map((lesson) => (
            <div
              key={lesson.id}
              style={{
                border: '1px solid var(--border-subtle)',
                borderRadius: '10px',
                overflow: 'hidden',
                background: 'var(--bg-input)',
              }}
            >
              <div
                style={{
                  padding: '10px 14px',
                  borderBottom: '1px solid var(--border-subtle)',
                  background: 'var(--bg-card)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '8px',
                }}
              >
                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--text-main)' }}>
                    {_ts('lesson_c88f4d')} {lesson.lessonOrder} {_ts('ndash_47a744')} {lesson.title}
                  </div>
                  {lesson.description && (
                    <div className="text-muted text-xs" style={{ marginTop: '2px' }}>
                      {lesson.description}
                    </div>
                  )}
                </div>
                <span className="badge badge-primary" style={{ fontSize: '0.7rem' }}>
                  {lesson.documents.length} {_ts('pdf_bcd1b6')}{lesson.documents.length === 1 ? '' : 's'}
                </span>
              </div>

              <div style={{ padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {lesson.documents.map((doc) => {
                  const isLongQ = doc.categoryGroup === 'long_questions';
                  return (
                    <div
                      key={doc.id}
                      style={{
                        padding: '10px 12px',
                        borderRadius: '8px',
                        background: 'var(--bg-card)',
                        border: '1px solid var(--border-subtle)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '10px',
                        flexWrap: 'wrap',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0, flex: 1 }}>
                        <div
                          style={{
                            width: '34px',
                            height: '34px',
                            borderRadius: '8px',
                            background: isLongQ ? 'rgba(139, 92, 246, 0.14)' : 'rgba(239, 68, 68, 0.12)',
                            color: isLongQ ? '#8b5cf6' : '#ef4444',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            flexShrink: 0,
                          }}
                        >
                          {isLongQ ? <FileQuestion size={17} /> : <FileText size={17} />}
                        </div>

                        <div style={{ minWidth: 0 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                            <span style={{ fontWeight: 700, fontSize: '0.86rem', color: 'var(--text-main)' }}>
                              {doc.title}
                            </span>
                            <span
                              className={`badge ${isLongQ ? 'badge-primary' : 'badge-published'}`}
                              style={{ fontSize: '0.66rem' }}
                            >
                              {doc.category}
                            </span>
                          </div>
                          <div className="text-muted text-xs" style={{ marginTop: '2px' }}>
                            {formatFileSize(doc.fileSize)} {_ts('bull_uploaded_d01477')} {new Date(doc.createdAt).toLocaleDateString()}
                          </div>
                        </div>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => setPreviewDoc(doc)}
                        >
                          <Eye size={13} /> {_ts('preview_31fde7')}
                        </button>
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() => {
                            setDownloadError(null);
                            void questionBankMaterialsApi
                              .downloadDocument(doc.id, doc.originalFileName)
                              .catch((err) => setDownloadError(err?.message || 'Failed to download PDF.'));
                          }}
                        >
                          <Download size={13} /> {_ts('download_801ab2')}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      <PdfDocumentViewerModal documentItem={previewDoc} onClose={() => setPreviewDoc(null)} />
    </div>
  );
};
