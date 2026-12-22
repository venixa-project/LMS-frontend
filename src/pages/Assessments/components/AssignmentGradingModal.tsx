import React, { useState, useMemo } from 'react';
import {
  X,
  ExternalLink,
  CheckCircle2,
  Clock,
  Award,
  BookOpen,
  GitBranch,
  FileCode,
  FileArchive,
  Save,
  RotateCcw,
  Sparkles,
  Search,
  Check,
  User,
  AlertCircle,
  Copy
} from 'lucide-react';
import {
  fetchAssignmentSubmissionsApi,
  gradeAssignmentSubmissionApi,
} from '../../../api/assignment.api';
import { useTranslation } from 'react-i18next';

export interface StudentSubmissionRecord {
  id: string;
  studentId: string;
  studentName: string;
  studentEmail: string;
  studentRollNo: string;
  submittedAt: string;
  submissionUrl: string;
  submissionNotes?: string;
  status: 'pending' | 'graded';
  score?: number;
  maxScore: number;
  letterGrade?: string;
  feedback?: string;
  gradedBy?: string;
  gradedAt?: string;
}

export interface CourseAssignment {
  id: string;
  title: string;
  description: string;
  courseId: string;
  cohortId: string;
  dueDate: string;
  totalMarks: number;
  submissionFormat: 'file' | 'repo' | 'text';
  submissionsCount: number;
  gradedCount: number;
  status: 'active' | 'closed' | 'draft';
  learnerStatus?: 'pending' | 'submitted' | 'graded';
  learnerScore?: number;
  learnerFeedback?: string;
  learnerSubmissionUrl?: string;
  learnerSubmittedAt?: string;
  submissions?: StudentSubmissionRecord[];
}

interface AssignmentGradingModalProps {
  assignment: CourseAssignment;
  onClose: () => void;
  onSaveGrade: (
    assignmentId: string,
    submissionId: string,
    score: number,
    letterGrade: string,
    feedback: string
  ) => void;
  currentGraderName?: string;
}

export const AssignmentGradingModal: React.FC<AssignmentGradingModalProps> = ({
  assignment,
  onClose,
  onSaveGrade,
  currentGraderName = 'Marcus Johnson (Faculty Grader)',
}) => {
  const { t: _ts } = useTranslation('screens');
  // Only load authentic submissions passed in or fetched from backend
  const initialSubmissions: StudentSubmissionRecord[] = useMemo(() => {
    return Array.isArray(assignment.submissions) ? assignment.submissions : [];
  }, [assignment]);

  const [submissions, setSubmissions] = useState<StudentSubmissionRecord[]>(initialSubmissions);
  const [selectedSubId, setSelectedSubId] = useState<string>(initialSubmissions[0]?.id || '');
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'graded'>('all');
  const [copiedLink, setCopiedLink] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  // Proactively fetch live submissions from PostgreSQL database
  React.useEffect(() => {
    if (assignment.id) {
      fetchAssignmentSubmissionsApi(assignment.id)
        .then((liveSubs) => {
          if (Array.isArray(liveSubs)) {
            setSubmissions(liveSubs);
            if (liveSubs.length > 0 && (!selectedSubId || !liveSubs.some((s) => s.id === selectedSubId))) {
              setSelectedSubId(liveSubs[0].id);
            }
          }
        })
        .catch((err) => {
          console.warn('Could not fetch submissions from PostgreSQL API:', err);
        });
    }
  }, [assignment.id]);

  // Active submission under review
  const activeSub = useMemo(() => {
    return submissions.find((s) => s.id === selectedSubId) || submissions[0];
  }, [submissions, selectedSubId]);

  // Form state for active submission grading - clean empty defaults (no mock 85 or canned review text)
  const [inputScore, setInputScore] = useState<number | ''>(() => {
    return activeSub?.score !== undefined && activeSub?.score !== null ? activeSub.score : '';
  });
  const [inputFeedback, setInputFeedback] = useState<string>(() => {
    return activeSub?.feedback || '';
  });

  // Re-sync form state when activeSub changes
  React.useEffect(() => {
    if (activeSub) {
      setInputScore(activeSub.score !== undefined && activeSub.score !== null ? activeSub.score : '');
      setInputFeedback(activeSub.feedback || '');
    } else {
      setInputScore('');
      setInputFeedback('');
    }
  }, [activeSub?.id]);

  // Helper for letter grade calculation
  const calculateLetterGrade = (scoreVal: number | '', maxScoreVal: number): string => {
    if (scoreVal === '' || isNaN(Number(scoreVal))) return 'Pending Evaluation';
    const num = Number(scoreVal);
    const pct = (num / (maxScoreVal || 1)) * 100;
    if (pct >= 90) return 'A (Outstanding)';
    if (pct >= 80) return 'B (Proficient)';
    if (pct >= 70) return 'C (Satisfactory)';
    if (pct >= 60) return 'D (Marginal)';
    return 'F (Needs Improvement)';
  };

  const letterGrade = useMemo(() => {
    return calculateLetterGrade(inputScore, assignment.totalMarks);
  }, [inputScore, assignment.totalMarks]);

  // Filtered submissions roster
  const filteredSubmissions = useMemo(() => {
    return submissions.filter((s) => {
      const matchesSearch =
        s.studentName.toLowerCase().includes(searchTerm.toLowerCase()) ||
        s.studentRollNo.toLowerCase().includes(searchTerm.toLowerCase()) ||
        s.studentEmail.toLowerCase().includes(searchTerm.toLowerCase());
      const matchesFilter = statusFilter === 'all' || s.status === statusFilter;
      return matchesSearch && matchesFilter;
    });
  }, [submissions, searchTerm, statusFilter]);

  const handlePublishGrade = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSub) return;

    const validatedScore = Math.min(Math.max(0, Number(inputScore) || 0), assignment.totalMarks);
    const calculatedGrade = calculateLetterGrade(validatedScore, assignment.totalMarks);

    const updatedSubmissions = submissions.map((sub) => {
      if (sub.id === activeSub.id) {
        return {
          ...sub,
          status: 'graded' as const,
          score: validatedScore,
          letterGrade: calculatedGrade,
          feedback: inputFeedback.trim(),
          gradedBy: currentGraderName,
          gradedAt: new Date().toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
          }),
        };
      }
      return sub;
    });

    setSubmissions(updatedSubmissions);
    onSaveGrade(assignment.id, activeSub.id, validatedScore, calculatedGrade, inputFeedback.trim());

    // Publish to PostgreSQL API
    gradeAssignmentSubmissionApi(assignment.id, activeSub.id, {
      score: validatedScore,
      letterGrade: calculatedGrade,
      feedback: inputFeedback.trim(),
    }).catch((err) => {
      console.warn('Failed to publish grade to PostgreSQL API:', err);
    });

    setNotice(`Grade (${validatedScore}/${assignment.totalMarks}) published for ${activeSub.studentName}!`);
    setTimeout(() => setNotice(null), 3500);
  };

  const handleCopyLink = () => {
    if (!activeSub?.submissionUrl) return;
    navigator.clipboard.writeText(activeSub.submissionUrl);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const gradedCount = submissions.filter((s) => s.status === 'graded').length;
  const pendingCount = submissions.filter((s) => s.status === 'pending').length;

  return (
    <div className="modal-overlay" onClick={onClose} style={{ zIndex: 10005 }}>
      <div
        className="modal-card"
        style={{
          maxWidth: '1060px',
          width: '95vw',
          maxHeight: '90vh',
          display: 'flex',
          flexDirection: 'column',
          padding: 0,
          overflow: 'hidden',
          borderRadius: '16px',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          style={{
            padding: '18px 24px',
            borderBottom: '1px solid var(--border-subtle)',
            background: 'var(--bg-surface)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '16px',
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div
              style={{
                width: '40px',
                height: '40px',
                borderRadius: '10px',
                background: 'linear-gradient(135deg, #6366f1 0%, #4f46e5 100%)',
                color: '#fff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                boxShadow: '0 4px 12px rgba(99, 102, 241, 0.25)',
              }}
            >
              <BookOpen size={20} />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '2px' }}>
                <span className="badge badge-primary text-xs" style={{ textTransform: 'uppercase' }}>
                  {assignment.submissionFormat === 'repo'
                    ? _ts('git_repository_deliverable_1f249b')
                    : assignment.submissionFormat === 'file'
                    ? 'File Archive Deliverable'
                    : 'Text Submission'}
                </span>
                <span className="badge badge-info text-xs">{_ts('due_5c3ffc')} {assignment.dueDate}</span>
                <span className="badge badge-secondary text-xs">
                  {_ts('max_marks_0b1a0d')} <strong>{assignment.totalMarks} {_ts('points_75dd5f')}</strong>
                </span>
              </div>
              <h3 style={{ fontSize: '1.2rem', fontWeight: 800, margin: 0, color: 'var(--text-main)' }}>
                {assignment.title}
              </h3>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div
              style={{
                background: 'var(--bg-input)',
                padding: '6px 12px',
                borderRadius: '8px',
                fontSize: '0.8rem',
                border: '1px solid var(--border-subtle)',
              }}
            >
              {_ts('graded_07506d')} <strong style={{ color: 'var(--success)' }}>{gradedCount}</strong> /{' '}
              <strong>{submissions.length} {_ts('students_aba064')}</strong>
            </div>
            <button
              onClick={onClose}
              style={{
                background: 'transparent',
                border: 'none',
                color: 'var(--text-muted)',
                cursor: 'pointer',
                padding: '4px',
                borderRadius: '6px',
                display: 'flex',
              }}
              title={_ts('close_modal_8c5b40')}
            >
              <X size={20} />
            </button>
          </div>
        </div>

        {/* Notice Banner */}
        {notice && (
          <div
            style={{
              background: 'var(--success-bg)',
              borderBottom: '1px solid var(--success-border)',
              color: 'var(--success)',
              padding: '10px 24px',
              fontSize: '0.85rem',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              fontWeight: 600,
            }}
          >
            <CheckCircle2 size={16} />
            <span>{notice}</span>
          </div>
        )}

        {/* Modal Main Body: Master-Detail Layout */}
        <div style={{ display: 'flex', flex: 1, overflow: 'hidden', minHeight: '520px' }}>
          {/* Left Column: Student Submissions Roster */}
          <div
            style={{
              width: '340px',
              borderRight: '1px solid var(--border-subtle)',
              background: 'var(--bg-surface)',
              display: 'flex',
              flexDirection: 'column',
              flexShrink: 0,
            }}
          >
            {/* Search and Filters */}
            <div style={{ padding: '14px', borderBottom: '1px solid var(--border-subtle)' }}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  background: 'var(--bg-input)',
                  borderRadius: '8px',
                  border: '1px solid var(--border-subtle)',
                  padding: '6px 10px',
                  gap: '8px',
                  marginBottom: '10px',
                }}
              >
                <Search size={14} className="text-muted" />
                <input
                  type="text"
                  placeholder={_ts('search_candidate_name_or_id_b71ea9')}
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  style={{
                    background: 'transparent',
                    border: 'none',
                    outline: 'none',
                    fontSize: '0.82rem',
                    color: 'var(--text-main)',
                    width: '100%',
                  }}
                />
              </div>

              <div style={{ display: 'flex', gap: '6px' }}>
                <button
                  type="button"
                  className={`btn btn-xs ${statusFilter === 'all' ? 'btn-primary' : 'btn-secondary'}`}
                  style={{ flex: 1, padding: '4px 6px', fontSize: '0.72rem' }}
                  onClick={() => setStatusFilter('all')}
                >
                  {_ts('all_c49d0d')}{submissions.length})
                </button>
                <button
                  type="button"
                  className={`btn btn-xs ${statusFilter === 'pending' ? 'btn-primary' : 'btn-secondary'}`}
                  style={{ flex: 1, padding: '4px 6px', fontSize: '0.72rem' }}
                  onClick={() => setStatusFilter('pending')}
                >
                  {_ts('pending_1554c7')}{pendingCount})
                </button>
                <button
                  type="button"
                  className={`btn btn-xs ${statusFilter === 'graded' ? 'btn-primary' : 'btn-secondary'}`}
                  style={{ flex: 1, padding: '4px 6px', fontSize: '0.72rem' }}
                  onClick={() => setStatusFilter('graded')}
                >
                  {_ts('graded_7f4493')}{gradedCount})
                </button>
              </div>
            </div>

            {/* List */}
            <div style={{ flex: 1, overflowY: 'auto', padding: '10px' }}>
              {filteredSubmissions.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '30px 10px', color: 'var(--text-muted)' }}>
                  <User size={28} style={{ opacity: 0.4, margin: '0 auto 8px' }} />
                  <p style={{ fontSize: '0.82rem', margin: 0 }}>{_ts('no_submissions_found_bb5792')}</p>
                </div>
              ) : (
                filteredSubmissions.map((sub) => {
                  const isSelected = sub.id === activeSub?.id;
                  const initials = sub.studentName
                    .split(' ')
                    .map((n) => n[0])
                    .join('')
                    .slice(0, 2)
                    .toUpperCase();

                  return (
                    <div
                      key={sub.id}
                      onClick={() => setSelectedSubId(sub.id)}
                      style={{
                        padding: '12px',
                        borderRadius: '10px',
                        marginBottom: '8px',
                        cursor: 'pointer',
                        transition: 'all 0.15s ease',
                        border: isSelected
                          ? '1.5px solid var(--primary)'
                          : '1px solid var(--border-subtle)',
                        background: isSelected
                          ? 'rgba(99, 102, 241, 0.08)'
                          : 'var(--bg-card)',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <div
                            style={{
                              width: '28px',
                              height: '28px',
                              borderRadius: '50%',
                              background: isSelected
                                ? 'linear-gradient(135deg, #6366f1 0%, #4f46e5 100%)'
                                : 'rgba(99, 102, 241, 0.15)',
                              color: isSelected ? '#fff' : 'var(--primary)',
                              fontSize: '0.72rem',
                              fontWeight: 700,
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}
                          >
                            {initials}
                          </div>
                          <div>
                            <div style={{ fontWeight: 700, fontSize: '0.85rem', color: 'var(--text-main)' }}>
                              {sub.studentName}
                            </div>
                            <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                              {sub.studentRollNo}
                            </div>
                          </div>
                        </div>

                        {sub.status === 'graded' ? (
                          <span
                            className="badge badge-success text-xs"
                            style={{ padding: '2px 6px', fontSize: '0.7rem' }}
                          >
                            {sub.score}/{sub.maxScore}
                          </span>
                        ) : (
                          <span
                            className="badge badge-warning text-xs"
                            style={{ padding: '2px 6px', fontSize: '0.7rem' }}
                          >
                            {_ts('pending_2d13df')}
                          </span>
                        )}
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                          <Clock size={11} /> {sub.submittedAt.split(' ')[0]}
                        </span>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', color: 'var(--primary)' }}>
                          {assignment.submissionFormat === 'repo' ? <GitBranch size={11} /> : <FileArchive size={11} />}
                          {_ts('deliverable_97c975')}
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Right Column: Active Submission Evaluation & Code Review */}
          {activeSub ? (
            <div
              style={{
                flex: 1,
                overflowY: 'auto',
                padding: '24px',
                background: 'var(--bg-main)',
                display: 'flex',
                flexDirection: 'column',
              }}
            >
              {/* Candidate Info Header */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  paddingBottom: '16px',
                  borderBottom: '1px solid var(--border-subtle)',
                  marginBottom: '20px',
                  flexWrap: 'wrap',
                  gap: '12px',
                }}
              >
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                    <h4 style={{ fontSize: '1.15rem', fontWeight: 800, margin: 0, color: 'var(--text-main)' }}>
                      {activeSub.studentName}
                    </h4>
                    <span className="badge badge-secondary text-xs">{activeSub.studentRollNo}</span>
                    <span className="badge badge-info text-xs">{activeSub.studentEmail}</span>
                  </div>
                  <div className="text-muted text-xs" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span>{_ts('submitted_on_6e9d94')} <strong>{activeSub.submittedAt}</strong></span>
                    <span>{_ts('bull_8d0ebc')}</span>
                    <span style={{ color: 'var(--success)', fontWeight: 600 }}>
                      {_ts('academic_honor_pledge_verified_60d109')}
                    </span>
                  </div>
                </div>

                {activeSub.status === 'graded' ? (
                  <div style={{ textAlign: 'right' }}>
                    <span className="badge badge-success" style={{ fontSize: '0.82rem', padding: '4px 10px' }}>
                      {_ts('graded_3d9fff')} {activeSub.score} / {activeSub.maxScore} {_ts('pts_180404')}{activeSub.letterGrade || 'A'})
                    </span>
                    <div className="text-muted text-xs" style={{ marginTop: '4px' }}>
                      {_ts('graded_by_c41977')} {activeSub.gradedBy || currentGraderName}
                    </div>
                  </div>
                ) : (
                  <span className="badge badge-warning" style={{ fontSize: '0.82rem', padding: '4px 10px' }}>
                    {_ts('awaiting_faculty_scoring_4fc2c3')}
                  </span>
                )}
              </div>

              {/* Submitted Deliverable Card */}
              <div
                style={{
                  background: 'var(--bg-surface)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: '12px',
                  padding: '16px',
                  marginBottom: '20px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.8rem', fontWeight: 700, color: 'var(--primary)', textTransform: 'uppercase' }}>
                    {assignment.submissionFormat === 'repo' ? <GitBranch size={15} /> : <FileCode size={15} />}
                    <span>{_ts('submitted_student_deliverable_ca7db2')}</span>
                  </div>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <button
                      type="button"
                      className="btn btn-secondary btn-xs"
                      onClick={handleCopyLink}
                      style={{ padding: '3px 8px', fontSize: '0.72rem', display: 'flex', alignItems: 'center', gap: '4px' }}
                    >
                      {copiedLink ? <Check size={12} color="var(--success)" /> : <Copy size={12} />}
                      {copiedLink ? _ts('copied_a588b1') : _ts('copy_url_9de711')}
                    </button>
                    <a
                      href={activeSub.submissionUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn btn-primary btn-xs"
                      style={{ padding: '3px 10px', fontSize: '0.72rem', display: 'inline-flex', alignItems: 'center', gap: '4px', textDecoration: 'none' }}
                    >
                      <ExternalLink size={12} /> {_ts('inspect_repository_file_d74024')}
                    </a>
                  </div>
                </div>

                <div
                  style={{
                    background: 'var(--bg-input)',
                    padding: '10px 14px',
                    borderRadius: '8px',
                    fontFamily: 'monospace',
                    fontSize: '0.85rem',
                    color: 'var(--primary)',
                    wordBreak: 'break-all',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  {activeSub.submissionUrl}
                </div>

                {activeSub.submissionNotes && (
                  <div style={{ marginTop: '12px', paddingTop: '10px', borderTop: '1px solid var(--border-subtle)' }}>
                    <span style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', display: 'block', marginBottom: '4px' }}>
                      {_ts('student_notes_for_grader_83e27e')}
                    </span>
                    <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                      {activeSub.submissionNotes}
                    </p>
                  </div>
                )}
              </div>

              {/* Grading Form */}
              <form onSubmit={handlePublishGrade} style={{ display: 'flex', flexDirection: 'column', flex: 1 }}>
                <div
                  style={{
                    background: 'var(--bg-surface)',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: '12px',
                    padding: '20px',
                    marginBottom: '20px',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '16px' }}>
                    <Award size={18} color="var(--primary)" />
                    <h5 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 700, color: 'var(--text-main)' }}>
                      {_ts('faculty_evaluation_score_entry_54108a')}
                    </h5>
                  </div>

                  {/* Marks & Letter Grade Row */}
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginBottom: '16px' }}>
                    <div className="form-group" style={{ margin: 0 }}>
                      <label className="form-label" style={{ fontSize: '0.82rem' }}>
                        {_ts('marks_awarded_max_de3d40')} {assignment.totalMarks} {_ts('points_41571a')} <span className="required">*</span>
                      </label>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <input
                          type="number"
                          min={0}
                          max={assignment.totalMarks}
                          step={1}
                          required
                          value={inputScore}
                          onChange={(e) => setInputScore(e.target.value === '' ? '' : Math.min(assignment.totalMarks, Math.max(0, Number(e.target.value))))}
                          placeholder="e.g. 85"
                          className="form-input"
                          style={{ fontSize: '1rem', fontWeight: 700, padding: '8px 12px' }}
                        />
                        <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                          / {assignment.totalMarks} {_ts('pts_8c9a70')}
                        </span>
                      </div>
                    </div>

                    <div className="form-group" style={{ margin: 0 }}>
                      <label className="form-label" style={{ fontSize: '0.82rem' }}>
                        {_ts('calculated_letter_grade_e35e70')}
                      </label>
                      <div
                        style={{
                          height: '42px',
                          display: 'flex',
                          alignItems: 'center',
                          padding: '0 14px',
                          borderRadius: '8px',
                          background: 'var(--bg-input)',
                          border: '1px solid var(--border-subtle)',
                          fontWeight: 700,
                          fontSize: '0.9rem',
                          color: typeof inputScore === 'number' && inputScore / assignment.totalMarks >= 0.7 ? 'var(--success)' : '#f59e0b',
                        }}
                      >
                        {letterGrade}
                      </div>
                    </div>
                  </div>

                  {/* Feedback / Rubric Notes */}
                  <div className="form-group" style={{ margin: 0 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                      <label className="form-label" style={{ margin: 0, fontSize: '0.82rem' }}>
                        {_ts('faculty_rubric_critique_feedback_cc47ec')} <span className="required">*</span>
                      </label>
                      <span className="text-muted text-xs">{_ts('visible_to_student_611f38')}</span>
                    </div>
                    <textarea
                      rows={4}
                      required
                      value={inputFeedback}
                      onChange={(e) => setInputFeedback(e.target.value)}
                      placeholder={_ts('write_comprehensive_feedback_reg_64d048')}
                      className="form-textarea"
                      style={{ fontSize: '0.85rem', lineHeight: 1.5 }}
                    />
                  </div>

                  {/* Quick Preset Feedback Pills */}
                  <div style={{ marginTop: '10px', display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                    <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', alignSelf: 'center' }}>
                      {_ts('quick_presets_dd804e')}
                    </span>
                    <button
                      type="button"
                      className="btn btn-secondary btn-xs"
                      style={{ fontSize: '0.7rem', padding: '2px 8px' }}
                      onClick={() =>
                        setInputFeedback(
                          'Outstanding code quality and modular architecture. All unit tests passing with thorough documentation. Excellent work!'
                        )
                      }
                    >
                      {_ts('excellent_execution_3740fb')}
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-xs"
                      style={{ fontSize: '0.7rem', padding: '2px 8px' }}
                      onClick={() =>
                        setInputFeedback(
                          'Satisfies core assignment requirements. Solid component separation. Recommendation: Add integration test suites and refine error handling.'
                        )
                      }
                    >
                      {_ts('meets_requirements_44bff6')}
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-xs"
                      style={{ fontSize: '0.7rem', padding: '2px 8px' }}
                      onClick={() =>
                        setInputFeedback(
                          'Deliverable requires revisions. Several boundary conditions and error validations are missing. Please review comments and submit an updated patch.'
                        )
                      }
                    >
                      {_ts('needs_revisions_f97b41')}
                    </button>
                  </div>
                </div>

                {/* Footer Buttons */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 'auto' }}>
                  <div className="text-muted text-xs">
                    {_ts('signatory_85b0d6')} <strong>{currentGraderName}</strong>
                  </div>

                  <div style={{ display: 'flex', gap: '10px' }}>
                    <button type="button" className="btn btn-secondary" onClick={onClose}>
                      {_ts('close_d3d2e6')}
                    </button>
                    <button
                      type="submit"
                      className="btn btn-primary"
                      style={{
                        gap: '6px',
                        background: 'linear-gradient(135deg, #10B981 0%, #059669 100%)',
                        border: 'none',
                        color: '#fff',
                        fontWeight: 700,
                        boxShadow: '0 4px 14px rgba(16, 185, 129, 0.3)',
                      }}
                    >
                      <Save size={15} /> {_ts('publish_grade_feedback_920884')}
                    </button>
                  </div>
                </div>
              </form>
            </div>
          ) : (
            <div
              style={{
                flex: 1,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexDirection: 'column',
                color: 'var(--text-muted)',
                padding: '30px',
                textAlign: 'center',
              }}
            >
              <AlertCircle size={40} style={{ opacity: 0.35, marginBottom: '12px', color: 'var(--primary)' }} />
              <h5 style={{ margin: '0 0 6px 0', fontSize: '1rem', fontWeight: 700, color: 'var(--text-main)' }}>
                {submissions.length === 0 ? _ts('no_submissions_yet_d2ecf5') : _ts('select_a_submission_68006f')}
              </h5>
              <p style={{ margin: 0, fontSize: '0.85rem', maxWidth: '340px', lineHeight: 1.5 }}>
                {submissions.length === 0
                  ? _ts('no_students_have_submitted_deliv_02d2f5')
                  : _ts('select_a_candidate_from_the_rost_ad2778')}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
