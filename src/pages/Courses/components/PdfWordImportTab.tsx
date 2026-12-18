import React, { useState, useRef } from 'react';
import {
  FileText, Upload, AlertCircle, CheckCircle2, Trash2, Edit2,
  AlertTriangle, Check, RefreshCw, X, HelpCircle, Layers,
  ChevronDown, ChevronUp, Eye, Sparkles, Filter, Info
} from 'lucide-react';
import { QuizQuestionItem, QuizOption } from '../../../types';
import { extractDocumentContent } from '../../../lib/documentParser';
import { generateAssessmentQuestionsViaGateway } from '../../../lib/aiAssessmentService';
import { ConfirmationModal } from './ConfirmationModal';
import { useTranslation } from 'react-i18next';

interface Props {
  existingQuestions: QuizQuestionItem[];
  onImportQuestions: (importedQuestions: QuizQuestionItem[]) => void;
  courseTitle: string;
  moduleTitle?: string;
  lessonTitle?: string;
}

export const PdfWordImportTab: React.FC<Props> = ({
  existingQuestions,
  onImportQuestions,
  courseTitle,
  moduleTitle,
  lessonTitle
}) => {
  const { t: _ts } = useTranslation('screens');
  const [file, setFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [processingStage, setProcessingStage] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Extracted questions state
  const [extractedQuestions, setExtractedQuestions] = useState<
    (QuizQuestionItem & { selected: boolean })[]
  >([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [filterNeedsReviewOnly, setFilterNeedsReviewOnly] = useState(false);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [questionToDelete, setQuestionToDelete] = useState<QuizQuestionItem | null>(null);
  const [processingStatusText, setProcessingStatusText] = useState<string>('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const processingStages = [
    'Reading document binary & font streams...',
    'Detecting headings, sections & paragraphs...',
    'Analyzing document semantics & extracting facts...',
    'Synthesizing curriculum questions via LMS AI Gateway...'
  ];

  const handleProcessDocument = async (uploadedFile: File) => {
    setErrorMessage(null);
    if (!uploadedFile.name.match(/\.(docx|doc|txt)$/i)) {
      setErrorMessage('Unsupported document type. Please upload a Word (.docx, .doc) or Text (.txt) file.');
      return;
    }

    if (uploadedFile.size > 25 * 1024 * 1024) {
      setErrorMessage('File size exceeds the 25MB limit.');
      return;
    }

    setFile(uploadedFile);
    setIsProcessing(true);
    setProcessingStage(0);
    setProcessingStatusText(`Extracting text from "${uploadedFile.name}"...`);

    try {
      // 1. Real document text extraction (PDF via pdfjs-dist / DOCX via JSZip / TXT)
      const parseResult = await extractDocumentContent(uploadedFile, (progress, stage, msg) => {
        setProcessingStatusText(msg);
        if (progress < 25) setProcessingStage(0);
        else if (progress < 50) setProcessingStage(1);
        else if (progress < 75) setProcessingStage(2);
        else setProcessingStage(3);
      });

      if (!parseResult.success || !parseResult.docInfo?.text) {
        setErrorMessage(parseResult.error || 'Failed to extract text from the document.');
        setIsProcessing(false);
        return;
      }

      setProcessingStage(3);
      setProcessingStatusText(`Synthesizing grounded questions from "${uploadedFile.name}" via LMS AI Gateway...`);
      const cleanTopic = lessonTitle || moduleTitle || courseTitle || uploadedFile.name.replace(/\.[^/.]+$/, '');

      // 2. Pass actual extracted document text to AI Gateway / Grounded Engine
      const genResult = await generateAssessmentQuestionsViaGateway({
        documentName: uploadedFile.name,
        documentText: parseResult.docInfo.text,
        topic: cleanTopic,
        count: 6,
        difficulty: 'medium',
        types: ['single_choice', 'multiple_choice', 'true_false', 'short_answer'],
        pointsPerQuestion: 5,
        allowGroundedFallback: true,
      });

      if (!genResult.success || genResult.questions.length === 0) {
        setErrorMessage(genResult.error || 'No questions could be formulated from this document.');
        setIsProcessing(false);
        return;
      }

      const questionsWithSelection = genResult.questions.map((q) => ({
        ...q,
        source: 'pdf_word' as const,
        selected: true,
      }));

      setExtractedQuestions(questionsWithSelection);
    } catch (err: any) {
      setErrorMessage(err?.message || 'An error occurred while processing the document.');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleToggleSelectQuestion = (id: string) => {
    setExtractedQuestions(
      extractedQuestions.map((q) => (q.id === id ? { ...q, selected: !q.selected } : q))
    );
  };

  const handleSelectAll = (select: boolean) => {
    setExtractedQuestions(extractedQuestions.map((q) => ({ ...q, selected: select })));
  };

  const handleUpdateQuestion = (id: string, updates: Partial<QuizQuestionItem>) => {
    setExtractedQuestions(
      extractedQuestions.map((q) => (q.id === id ? { ...q, ...updates, needsReview: false } : q))
    );
  };

  const confirmDeleteQuestion = () => {
    if (questionToDelete) {
      setExtractedQuestions((prev) => prev.filter((q) => q.id !== questionToDelete.id));
      setQuestionToDelete(null);
    }
  };

  const selectedCount = extractedQuestions.filter((q) => q.selected).length;
  const needsReviewCount = extractedQuestions.filter((q) => q.needsReview).length;

  const displayedQuestions = filterNeedsReviewOnly
    ? extractedQuestions.filter((q) => q.needsReview)
    : extractedQuestions;

  const triggerImport = () => {
    const toImport = extractedQuestions.filter((q) => q.selected);
    if (toImport.length === 0) {
      alert('Please select at least one question to import.');
      return;
    }

    const cleaned: QuizQuestionItem[] = toImport.map((q) => {
      const { selected, ...rest } = q;
      return rest;
    });

    onImportQuestions(cleaned);
    setFile(null);
    setExtractedQuestions([]);
    setShowConfirmModal(false);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      {/* Header Banner */}
      <div
        style={{
          padding: '14px 18px',
          background: 'linear-gradient(135deg, rgba(6, 182, 212, 0.08), rgba(99, 102, 241, 0.06))',
          borderRadius: 'var(--radius-md)',
          border: '1px solid var(--border-subtle)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '12px'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div
            style={{
              width: '40px',
              height: '40px',
              borderRadius: '8px',
              background: 'rgba(6, 182, 212, 0.15)',
              color: 'var(--accent-cyan, #06b6d4)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0
            }}
          >
            <FileText size={20} />
          </div>
          <div>
            <div style={{ fontWeight: 700, fontSize: '0.92rem' }}>
              {_ts('import_questions_from_word_text__c0d614')}
            </div>
            <p className="text-secondary text-xs" style={{ margin: '2px 0 0' }}>
              {_ts('extract_questions_answer_choices_5a0e92')}
            </p>
          </div>
        </div>

        <span className="badge badge-secondary" style={{ fontSize: '0.72rem' }}>
          {_ts('supports_docx_doc_txt_max_25mb_69f3fc')}
        </span>
      </div>

      {/* Upload Drop Zone */}
      {!file && (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
              handleProcessDocument(e.dataTransfer.files[0]);
            }
          }}
          onClick={() => fileInputRef.current?.click()}
          style={{
            border: isDragging ? '2px dashed var(--accent-cyan, #06b6d4)' : '2px dashed var(--border-subtle)',
            borderRadius: 'var(--radius-lg)',
            padding: '36px 20px',
            textAlign: 'center',
            background: isDragging ? 'rgba(6, 182, 212, 0.08)' : 'var(--bg-input)',
            cursor: 'pointer',
            transition: 'all 0.2s ease'
          }}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".docx, .doc, .txt, application/vnd.openxmlformats-officedocument.wordprocessingml.document, application/msword, text/plain"
            style={{ display: 'none' }}
            onChange={(e) => {
              if (e.target.files && e.target.files[0]) {
                handleProcessDocument(e.target.files[0]);
              }
            }}
          />

          <div
            style={{
              width: '48px',
              height: '48px',
              borderRadius: '50%',
              background: 'rgba(6, 182, 212, 0.12)',
              color: 'var(--accent-cyan, #06b6d4)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 12px'
            }}
          >
            <Upload size={22} />
          </div>

          <div style={{ fontWeight: 700, fontSize: '0.95rem', marginBottom: '4px' }}>
            {_ts('click_to_upload_or_drag_drop_a_w_04f39b')}
          </div>
          <p className="text-secondary text-xs" style={{ margin: 0 }}>
            {_ts('ideal_for_existing_question_shee_767553')}
          </p>

          <div
            style={{
              marginTop: '16px',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '6px 12px',
              borderRadius: 'var(--radius-md)',
              background: 'var(--bg-surface)',
              border: '1px solid var(--border-subtle)',
              fontSize: '0.75rem',
              color: 'var(--text-muted)'
            }}
          >
            <Sparkles size={13} color="var(--accent-cyan, #06b6d4)" />
            <span>{_ts('document_grounded_question_extra_c87de9')}</span>
          </div>
        </div>
      )}

      {/* Error Alert */}
      {errorMessage && (
        <div
          style={{
            padding: '12px 14px',
            borderRadius: 'var(--radius-md)',
            background: 'var(--danger-bg, rgba(239, 68, 68, 0.1))',
            border: '1px solid var(--danger, #ef4444)',
            color: 'var(--danger, #ef4444)',
            fontSize: '0.85rem',
            display: 'flex',
            alignItems: 'center',
            gap: '8px'
          }}
        >
          <AlertCircle size={16} />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Processing Animation */}
      {isProcessing && (
        <div
          style={{
            padding: '30px 20px',
            borderRadius: 'var(--radius-md)',
            background: 'var(--bg-input)',
            border: '1px solid var(--border-subtle)',
            textAlign: 'center'
          }}
        >
          <RefreshCw size={26} className="spin" style={{ margin: '0 auto 12px', color: 'var(--accent-cyan, #06b6d4)', animation: 'spin 1s linear infinite' }} />
          <div style={{ fontWeight: 700, fontSize: '0.95rem', marginBottom: '6px' }}>
            {_ts('processing_868540')}{file?.name}"
          </div>
          <p className="text-secondary text-xs" style={{ margin: '0 auto 16px', maxWidth: '420px' }}>
            {processingStatusText || processingStages[processingStage]}
          </p>

          {/* Stepper Dots */}
          <div style={{ display: 'flex', justifyContent: 'center', gap: '8px' }}>
            {processingStages.map((_, i) => (
              <div
                key={i}
                style={{
                  width: i === processingStage ? '24px' : '8px',
                  height: '8px',
                  borderRadius: '4px',
                  background: i <= processingStage ? 'var(--accent-cyan, #06b6d4)' : 'var(--border-subtle)',
                  transition: 'all 0.3s ease'
                }}
              />
            ))}
          </div>
        </div>
      )}

      {/* Extracted Questions Preview */}
      {file && !isProcessing && extractedQuestions.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          {/* Summary Strip & Filter Toolbar */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '12px 16px',
              background: 'var(--bg-input)',
              borderRadius: 'var(--radius-md)',
              border: '1px solid var(--border-subtle)',
              flexWrap: 'wrap',
              gap: '12px'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <span className="text-sm font-semibold">{file.name}</span>
              <span className="badge badge-primary" style={{ fontSize: '0.75rem' }}>
                {extractedQuestions.length} {_ts('extracted_adc9d8')}
              </span>
              <span className="badge badge-success" style={{ fontSize: '0.75rem' }}>
                {selectedCount} {_ts('selected_for_import_f8d7fa')}
              </span>
              {needsReviewCount > 0 && (
                <span className="badge badge-warning" style={{ fontSize: '0.75rem' }}>
                  <AlertTriangle size={11} style={{ marginRight: '3px' }} /> {needsReviewCount} {_ts('needs_review_994f19')}
                </span>
              )}
            </div>

            <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
              <button
                type="button"
                onClick={() => setFilterNeedsReviewOnly(!filterNeedsReviewOnly)}
                style={{
                  padding: '4px 10px',
                  borderRadius: 'var(--radius-sm)',
                  fontSize: '0.75rem',
                  border: '1px solid var(--border-subtle)',
                  background: filterNeedsReviewOnly ? 'var(--warning)' : 'var(--bg-surface)',
                  color: filterNeedsReviewOnly ? '#fff' : 'var(--text-secondary)',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px'
                }}
              >
                <Filter size={11} /> {filterNeedsReviewOnly ? _ts('showing_needs_review_3d6bca') : _ts('filter_needs_review_500d39')}
              </button>

              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => handleSelectAll(selectedCount !== extractedQuestions.length)}
                style={{ fontSize: '0.75rem', padding: '4px 8px' }}
              >
                {selectedCount === extractedQuestions.length ? _ts('deselect_all_ddda55') : _ts('select_all_45e96c')}
              </button>

              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  setFile(null);
                  setExtractedQuestions([]);
                }}
                style={{ fontSize: '0.75rem', padding: '4px 8px' }}
              >
                {_ts('upload_different_file_3dbcd5')}
              </button>
            </div>
          </div>

          {/* Transparent Notice */}
          <div
            style={{
              padding: '8px 12px',
              borderRadius: 'var(--radius-md)',
              background: 'rgba(6, 182, 212, 0.06)',
              border: '1px solid rgba(6, 182, 212, 0.2)',
              fontSize: '0.78rem',
              color: 'var(--text-secondary)',
              display: 'flex',
              alignItems: 'center',
              gap: '6px'
            }}
          >
            <Info size={14} color="var(--accent-cyan, #06b6d4)" style={{ flexShrink: 0 }} />
            <span>
              <strong>{_ts('document_review_notice_e61c8a')}</strong> {_ts('items_badged_with_ae7ff5')} <strong>{_ts('needs_review_994f19')}</strong> {_ts('had_missing_or_ambiguous_answer__17a568')}
            </span>
          </div>

          {/* Extracted Questions List */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', maxHeight: '420px', overflowY: 'auto' }}>
            {displayedQuestions.map((q, idx) => {
              const isEditing = editingId === q.id;

              return (
                <div
                  key={q.id}
                  style={{
                    padding: '14px 16px',
                    borderRadius: 'var(--radius-md)',
                    background: q.selected ? 'var(--bg-surface)' : 'var(--bg-input)',
                    border: q.needsReview
                      ? '1px solid var(--warning, #f59e0b)'
                      : q.selected
                      ? '1px solid var(--primary)'
                      : '1px solid var(--border-subtle)',
                    opacity: q.selected ? 1 : 0.65,
                    transition: 'all 0.15s ease',
                    width: '100%',
                    boxSizing: 'border-box',
                    overflow: 'hidden',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '12px', width: '100%', minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px', flex: 1, minWidth: 0 }}>
                      <input
                        type="checkbox"
                        checked={q.selected}
                        onChange={() => handleToggleSelectQuestion(q.id)}
                        style={{ accentColor: 'var(--primary)', marginTop: '4px', cursor: 'pointer', flexShrink: 0 }}
                        title={_ts('include_in_import_e9bd67')}
                      />

                      <div style={{ flex: 1, minWidth: 0, overflow: 'hidden' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '4px', flexWrap: 'wrap' }}>
                          <span className="badge badge-secondary" style={{ fontSize: '0.68rem', textTransform: 'capitalize' }}>
                            {q.type.replace('_', ' ')}
                          </span>
                          <span className="badge badge-secondary" style={{ fontSize: '0.68rem', textTransform: 'capitalize' }}>
                            {q.difficulty}
                          </span>
                          <span className="badge badge-primary" style={{ fontSize: '0.68rem' }}>
                            {q.points} {_ts('marks_b6e4b1')}
                          </span>
                          {q.needsReview && (
                            <span className="badge badge-warning" style={{ fontSize: '0.68rem' }}>
                              <AlertTriangle size={10} style={{ marginRight: '3px' }} /> {_ts('needs_review_994f19')}
                            </span>
                          )}
                          {q.topic && (
                            <span className="text-muted text-xs" style={{ wordBreak: 'break-word' }}>{_ts('topic_bf4c5a')} {q.topic}</span>
                          )}
                        </div>

                        {/* Question Text (editable if in edit mode) */}
                        {isEditing ? (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '6px' }}>
                            <input
                              type="text"
                              value={q.prompt}
                              onChange={(e) => handleUpdateQuestion(q.id, { prompt: e.target.value })}
                              className="form-input"
                              style={{ fontSize: '0.85rem', fontWeight: 600 }}
                            />

                            <div style={{ display: 'flex', gap: '10px' }}>
                              <div style={{ flex: 1 }}>
                                <label className="text-muted text-xs">{_ts('difficulty_7b29ca')}</label>
                                <select
                                  value={q.difficulty}
                                  onChange={(e) => handleUpdateQuestion(q.id, { difficulty: e.target.value as any })}
                                  className="form-select"
                                  style={{ fontSize: '0.78rem' }}
                                >
                                  <option value="easy">{_ts('easy_7f9439')}</option>
                                  <option value="medium">{_ts('medium_87f8a6')}</option>
                                  <option value="hard">{_ts('hard_365618')}</option>
                                </select>
                              </div>

                              <div style={{ width: '80px' }}>
                                <label className="text-muted text-xs">{_ts('marks_b6e4b1')}</label>
                                <input
                                  type="number"
                                  min="1"
                                  value={q.points}
                                  onChange={(e) => handleUpdateQuestion(q.id, { points: Number(e.target.value) || 5 })}
                                  className="form-input"
                                  style={{ fontSize: '0.78rem' }}
                                />
                              </div>
                            </div>
                          </div>
                        ) : (
                          <div style={{
                            fontWeight: 600,
                            fontSize: '0.88rem',
                            margin: '4px 0',
                            wordBreak: 'break-word',
                            overflowWrap: 'break-word',
                            lineHeight: 1.5,
                            color: 'var(--text-main)',
                          }}>
                            {q.prompt}
                          </div>
                        )}

                        {/* Options */}
                        {q.type !== 'short_answer' && (
                          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '6px', marginTop: '8px' }}>
                            {q.options.map((opt, oIdx) => (
                              <div
                                key={opt.id}
                                onClick={() => {
                                  // Toggle correct state
                                  const updatedOptions = q.options.map((o) =>
                                    q.type === 'single_choice' || q.type === 'true_false'
                                      ? { ...o, isCorrect: o.id === opt.id }
                                      : o.id === opt.id
                                      ? { ...o, isCorrect: !o.isCorrect }
                                      : o
                                  );
                                  handleUpdateQuestion(q.id, { options: updatedOptions });
                                }}
                                style={{
                                  padding: '5px 8px',
                                  borderRadius: 'var(--radius-sm)',
                                  background: opt.isCorrect ? 'var(--success-bg, rgba(16, 185, 129, 0.12))' : 'var(--bg-input)',
                                  border: opt.isCorrect ? '1px solid var(--success)' : '1px solid var(--border-subtle)',
                                  fontSize: '0.78rem',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'space-between',
                                  cursor: 'pointer',
                                  wordBreak: 'break-word',
                                  overflowWrap: 'break-word',
                                }}
                              >
                                <span style={{ wordBreak: 'break-word', overflowWrap: 'break-word', minWidth: 0 }}>
                                  <strong>{['A', 'B', 'C', 'D'][oIdx] || oIdx + 1}.</strong> {opt.text}
                                </span>
                                {opt.isCorrect && <Check size={12} color="var(--success)" style={{ flexShrink: 0, marginLeft: '4px' }} />}
                              </div>
                            ))}
                          </div>
                        )}

                        {q.type === 'short_answer' && (
                          <div style={{ marginTop: '6px', fontSize: '0.78rem', background: 'var(--bg-input)', padding: '6px 10px', borderRadius: '4px' }}>
                            <span className="text-muted">{_ts('expected_answer_80fd2d')} </span>
                            {isEditing ? (
                              <input
                                type="text"
                                value={q.correctAnswerText || ''}
                                onChange={(e) => handleUpdateQuestion(q.id, { correctAnswerText: e.target.value })}
                                className="form-input"
                                style={{ fontSize: '0.78rem', marginTop: '4px' }}
                              />
                            ) : (
                              <strong style={{ wordBreak: 'break-word' }}>{q.correctAnswerText}</strong>
                            )}
                          </div>
                        )}

                        {q.explanation && (
                          <div className="text-muted text-xs" style={{ marginTop: '6px', wordBreak: 'break-word' }}>
                            <em>{_ts('explanation_0bf1d6')} {q.explanation}</em>
                          </div>
                        )}
                      </div>
                    </div>

                    <div style={{ display: 'flex', gap: '4px', alignItems: 'center', flexShrink: 0 }}>
                      <button
                        type="button"
                        onClick={() => setEditingId(isEditing ? null : q.id)}
                        className="btn-icon"
                        title={isEditing ? _ts('done_editing_04e6de') : _ts('edit_question_text_options_108685')}
                        style={{ color: isEditing ? 'var(--primary)' : 'var(--text-secondary)' }}
                      >
                        <Edit2 size={13} />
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
                          flexShrink: 0,
                        }}
                        title={_ts('delete_question_4c39be')}
                        aria-label={_ts('delete_question_4c39be')}
                      >
                        <Trash2 size={13} style={{ strokeWidth: 2.2 }} />
                        <span>{_ts('delete_f2a6c4')}</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Bottom Confirmation Bar */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '14px 16px',
              background: 'var(--bg-input)',
              borderRadius: 'var(--radius-md)',
              border: '1px solid var(--border-subtle)',
              flexWrap: 'wrap',
              gap: '12px'
            }}
          >
            <div className="text-xs text-secondary">
              {_ts('selected_questions_will_be_conve_ec2963')}
            </div>

            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                if (selectedCount > 15) {
                  setShowConfirmModal(true);
                } else {
                  triggerImport();
                }
              }}
              disabled={selectedCount === 0}
              style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.85rem' }}
            >
              <CheckCircle2 size={15} /> {_ts('import_72d6d7')} {selectedCount} {_ts('selected_questions_c32d35')}
            </button>
          </div>
        </div>
      )}

      {/* Confirmation Dialog */}
      {showConfirmModal && (
        <div
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: 'rgba(0, 0, 0, 0.6)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 10000,
            padding: '16px'
          }}
        >
          <div className="card" style={{ maxWidth: '440px', width: '100%', padding: '24px' }}>
            <h4 style={{ margin: '0 0 10px', fontSize: '1.05rem', fontWeight: 700 }}>{_ts('confirm_document_import_d85245')}</h4>
            <p className="text-secondary text-sm" style={{ margin: '0 0 16px' }}>
              {_ts('import_72d6d7')} <strong>{selectedCount} {_ts('questions_478669')}</strong> {_ts('extracted_from_c46198')} <strong>{file?.name}</strong> {_ts('into_this_assessment_105f30')}
            </p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setShowConfirmModal(false)}
              >
                {_ts('cancel_ea4788')}
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={triggerImport}
              >
                {_ts('confirm_import_542ef0')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Question Delete Confirmation Dialog */}
      <ConfirmationModal
        isOpen={Boolean(questionToDelete)}
        title={_ts('delete_question_4c39be')}
        message={`Are you sure you want to delete this question? "${questionToDelete?.prompt?.slice(0, 90)}..." This action cannot be undone.`}
        confirmLabel="Delete Question"
        cancelLabel="Cancel"
        onConfirm={confirmDeleteQuestion}
        onCancel={() => setQuestionToDelete(null)}
        isDestructive={true}
      />
    </div>
  );
};
