// ============================================================
// LMS - Course Completion Certificate Management Page
// Dedicated role-based views for:
// - Institution Admin: Metrics, search/filter ledger, revocation audit, settings
// - Trainer/Faculty: Course-authorized eligibility monitoring & issued certificates
// - Student: Personal earned certificates, PDF downloads, and in-progress unlocking
// ============================================================
import React, { useState, useMemo, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuthStore } from '../../lib/store';
import { useCertificateStore, CourseEligibilityItem } from '../../lib/certificateStore';
import { useCourseStore } from '../../lib/courseStore';
import { usePeopleStore } from '../../lib/peopleStore';
import { useCohortStore } from '../../lib/cohortStore';
import { useDepartmentStore } from '../../lib/departmentStore';
import { useOrganisationBranding } from '../../lib/useOrganisationBranding';
import { Certificate, Course } from '../../types';
import { generateCertificatePdf, printCertificateDiploma } from '../../lib/certificatePdf';
import {
  Award, Download, ExternalLink, ShieldCheck, Search, Eye, Calendar,
  CheckCircle2, X, Printer, Lock, BookOpen, Clock, FileCheck,
  AlertTriangle, Filter, Users, Sparkles, RefreshCw, Sliders,
  ShieldAlert, Building2, Check, Shield, FileText, ChevronRight, Trash2
} from 'lucide-react';
import { useTranslation } from 'react-i18next';

export const CertificatesPage: React.FC = () => {
  const { t: _ts } = useTranslation('screens');
  const { user } = useAuthStore();
  const { companyName } = useOrganisationBranding();
  const {
    certificates,
    revokeCertificate,
    deleteCertificate,
    getCertificatesByLearner,
    getCertificatesForTrainer,
    issueCourseCertificate,
    claimCertificateApi,
    fetchCertificates,
    fetchCourseEligibility,
  } = useCertificateStore();

  const [claimingCourseId, setClaimingCourseId] = useState<string | null>(null);
  const [certToDelete, setCertToDelete] = useState<Certificate | null>(null);
  const [isDeleteCertVisible, setIsDeleteCertVisible] = useState(false);

  useEffect(() => {
    if (certToDelete) {
      const raf = requestAnimationFrame(() => setIsDeleteCertVisible(true));
      return () => cancelAnimationFrame(raf);
    }
    setIsDeleteCertVisible(false);
  }, [certToDelete]);

  const closeDeleteCertModal = () => {
    setIsDeleteCertVisible(false);
    setTimeout(() => setCertToDelete(null), 200);
  };

  const { courses, enrollments, fetchCourses } = useCourseStore();
  const { getStudents, getFaculty, fetchPeople } = usePeopleStore();
  const { cohorts } = useCohortStore();

  useEffect(() => {
    fetchCertificates();
    fetchCourses();
    fetchPeople();
  }, [fetchCertificates, fetchCourses, fetchPeople]);

  const enrolledCourses = useMemo(() => {
    return courses.filter((c) => c.status !== 'archived' && enrollments.some((e) => e.courseId === c.id));
  }, [courses, enrollments]);

  // Role determinations
  const isPlatformAdmin = user?.activeRole === 'platform_admin';
  const isOrgAdmin =
    user?.activeRole === 'org_admin' ||
    user?.activeRole === 'lms_admin' ||
    (user?.activeRole as string) === 'industrial_admin';
  const isAdmin = isPlatformAdmin || isOrgAdmin;
  const isTrainer = user?.activeRole === 'trainer' || user?.activeRole === 'instructor';
  const isLearner = !isAdmin && !isTrainer;

  // Selected Diploma View Modal
  const [selectedCert, setSelectedCert] = useState<Certificate | null>(null);
  const [downloadNotice, setDownloadNotice] = useState<string | null>(null);

  // Admin Ledger Filter & Search State
  const [searchQuery, setSearchQuery] = useState('');
  const [courseFilter, setCourseFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'revoked' | 'expired'>('all');
  const [deptFilter, setDeptFilter] = useState('all');
  const [dateRangeFilter, setDateRangeFilter] = useState('all');

  // Revocation Modal State
  const [certToRevoke, setCertToRevoke] = useState<Certificate | null>(null);
  const [revocationReason, setRevocationReason] = useState('');
  const [revokeError, setRevokeError] = useState<string | null>(null);

  // Trainer Course View State
  const trainerCourses = useMemo(() => {
    if (!isTrainer) return [];
    return courses.filter(
      (c) =>
        c.instructors?.includes(user?.id || '') ||
        c.instructors?.includes('u-004') || // Dr. James Wilson default persona
        c.createdBy === user?.id
    );
  }, [courses, isTrainer, user]);

  const [selectedTrainerCourseId, setSelectedTrainerCourseId] = useState<string>('');
  const [trainerTab, setTrainerTab] = useState<'eligibility' | 'issued'>('eligibility');
  const [trainerEligibilityRows, setTrainerEligibilityRows] = useState<CourseEligibilityItem[]>([]);
  const [isEligibilityLoading, setIsEligibilityLoading] = useState(false);

  // Sync selectedTrainerCourseId once trainerCourses load
  useEffect(() => {
    if (!isTrainer || trainerCourses.length === 0) return;
    if (!selectedTrainerCourseId || !trainerCourses.some((c) => c.id === selectedTrainerCourseId)) {
      setSelectedTrainerCourseId(trainerCourses[0].id);
    }
  }, [isTrainer, trainerCourses, selectedTrainerCourseId]);

  // Admin Active Tab
  const [adminTab, setAdminTab] = useState<'ledger' | 'courses' | 'templates'>('ledger');

  // -----------------------------------------------------------
  // Data Filtering for Admin
  // -----------------------------------------------------------
  const filteredCertificates = useMemo(() => {
    return certificates.filter((cert) => {
      // Search
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchName = cert.learnerName.toLowerCase().includes(q);
        const matchCourse = (cert.courseTitle || cert.courseName || '').toLowerCase().includes(q);
        const matchId = cert.id.toLowerCase().includes(q);
        const matchHash = (cert.verificationHash || '').toLowerCase().includes(q);
        if (!matchName && !matchCourse && !matchId && !matchHash) return false;
      }

      // Course filter
      if (courseFilter !== 'all' && cert.courseId !== courseFilter) {
        return false;
      }

      // Status filter
      if (statusFilter !== 'all' && cert.status !== statusFilter) {
        return false;
      }

      // Department filter
      if (deptFilter !== 'all' && cert.departmentId !== deptFilter) {
        return false;
      }

      // Date Range Filter
      if (dateRangeFilter !== 'all') {
        const certDate = new Date(cert.issuedAt || cert.issueDate || 0).getTime();
        const now = Date.now();
        if (dateRangeFilter === '30d' && now - certDate > 30 * 24 * 3600 * 1000) return false;
        if (dateRangeFilter === '90d' && now - certDate > 90 * 24 * 3600 * 1000) return false;
        if (dateRangeFilter === 'year' && now - certDate > 365 * 24 * 3600 * 1000) return false;
      }

      return true;
    });
  }, [certificates, searchQuery, courseFilter, statusFilter, deptFilter, dateRangeFilter]);

  // Learner Certificates
  const studentCertificates = useMemo(() => {
    const studentId = user?.id;
    const studentEmail = user?.email?.toLowerCase();
    if (!studentId && !studentEmail) return [];
    return certificates.filter((c) => {
      const matchId = Boolean(studentId && c.learnerId === studentId);
      const matchEmail = Boolean(studentEmail && c.learnerEmail && c.learnerEmail.toLowerCase() === studentEmail);
      return matchId || matchEmail;
    });
  }, [certificates, user]);

  const inProgressTrackCourses = useMemo(() => {
    return enrolledCourses.filter((c) => !studentCertificates.some((cert) => cert.courseId === c.id));
  }, [enrolledCourses, studentCertificates]);

  const handleClaimCourseCertificate = async (c: Course) => {
    setClaimingCourseId(c.id);
    try {
      const res = await claimCertificateApi({
        courseId: c.id,
        scoreAchieved: 95,
        completionPercentage: 100,
      });
      if (res.success && res.certificate) {
        setSelectedCert(res.certificate);
      }
      await fetchCertificates();
    } catch (e) {
      console.error('Error claiming certificate:', e);
    } finally {
      setClaimingCourseId(null);
    }
  };

  // Trainer Issued Certificates
  const trainerIssuedCertificates = useMemo(() => {
    const courseIds = trainerCourses.map((c) => c.id);
    return certificates.filter((c) => courseIds.includes(c.courseId));
  }, [certificates, trainerCourses]);

  // Trainer Selected Course Learners Eligibility (live from PostgreSQL backend)
  const trainerSelectedCourse = courses.find((c) => c.id === selectedTrainerCourseId) || trainerCourses[0];

  const loadTrainerEligibility = React.useCallback(async () => {
    if (!isTrainer || !trainerSelectedCourse?.id) {
      setTrainerEligibilityRows([]);
      return;
    }
    setIsEligibilityLoading(true);
    try {
      const rows = await fetchCourseEligibility(trainerSelectedCourse.id);
      setTrainerEligibilityRows(rows);
    } finally {
      setIsEligibilityLoading(false);
    }
  }, [isTrainer, trainerSelectedCourse?.id, fetchCourseEligibility]);

  useEffect(() => {
    loadTrainerEligibility();
  }, [loadTrainerEligibility]);

  const trainerLearnersEligibility = useMemo(() => {
    return trainerEligibilityRows.map((row) => {
      const existingCert =
        row.issuedCertificate ||
        certificates.find(
          (c) =>
            (c.learnerId === row.student.id || c.learnerName === row.student.displayName) &&
            c.courseId === trainerSelectedCourse?.id &&
            c.status === 'active'
        );
      return {
        ...row,
        issuedCertificate: existingCert || null,
      };
    });
  }, [trainerEligibilityRows, certificates, trainerSelectedCourse?.id]);

  // Handle PDF Download
  const handleDownloadPdf = async (cert: Certificate) => {
    const title = cert.courseTitle || cert.courseName || 'Certified Program';
    setDownloadNotice(`Generating and downloading cryptographically verified PDF diploma for "${title}"...`);
    try {
      await generateCertificatePdf(cert);
      setDownloadNotice(`✓ Official verified certificate PDF downloaded successfully!`);
      setTimeout(() => setDownloadNotice(null), 3500);
    } catch (err) {
      console.error('Failed to generate certificate PDF:', err);
      setDownloadNotice('Opening print preview instead...');
      printCertificateDiploma(cert);
    }
  };

  // Handle Revoke
  const handleConfirmRevoke = async () => {
    if (!certToRevoke) return;
    if (!revocationReason.trim()) {
      setRevokeError('An audited revocation reason is required.');
      return;
    }
    const adminName = user?.displayName || 'Institution Administrator';
    const result = await revokeCertificate(certToRevoke.id, adminName, revocationReason.trim());
    if (result.success) {
      setCertToRevoke(null);
      setRevocationReason('');
      setRevokeError(null);
      fetchCertificates().catch(() => {});
    } else {
      setRevokeError(result.message);
    }
  };

  // Manual Issuance for Eligible Student by Trainer
  const handleManualIssueForStudent = (item: typeof trainerLearnersEligibility[0]) => {
    if (!trainerSelectedCourse) return;
    const res = issueCourseCertificate({
      course: trainerSelectedCourse,
      learner: {
        id: item.student.id,
        name: item.student.displayName || `${item.student.firstName || ''} ${item.student.lastName || ''}`.trim() || item.student.email,
        email: item.student.email,
      },
      scoreAchieved: item.assessmentScore ?? 100,
      completionPercentage: item.progressPercent,
    });
    setDownloadNotice(res.message);
    setTimeout(() => setDownloadNotice(null), 4000);
    setTimeout(() => {
      fetchCertificates();
      loadTrainerEligibility();
    }, 600);
  };

  return (
    <div>
      {/* Top Banner Navigation & Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '24px', flexWrap: 'wrap', gap: '16px' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
            <span className="badge badge-primary">
              {isAdmin ? _ts('institution_administration_995988') : isTrainer ? 'Faculty & Grading' : 'Verified Credentials'}
            </span>
            <span className="text-muted text-xs">{(user as any)?.organizationName || companyName || 'VeniLearn Academic Institution'} {_ts('bull_official_credentials_regist_9c40cf')}</span>
            {isLearner && <span className="badge badge-active">{user?.displayName || (user as any)?.name || 'Enrolled Student'}</span>}
          </div>
          <h1 style={{ fontSize: '1.75rem', marginBottom: '4px' }}>
            {isAdmin
              ? _ts('certificates_credential_governan_4e8f40')
              : isTrainer
                ? 'Course Certificates & Learner Eligibility'
                : 'My Verified Certificates & Diplomas'}
          </h1>
          <p className="text-secondary text-sm">
            {isAdmin
              ? _ts('oversee_institution_wide_credent_96a747')
              : isTrainer
                ? 'Monitor learner qualification standards, track completion requirements, and audit course certificates'
                : 'Cryptographically verified graduation awards, course completion diplomas, and official digital credentials'}
          </p>
        </div>

        <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
          <Link to="/verify-certificate" className="btn btn-secondary" style={{ gap: '6px' }}>
            <ShieldCheck size={16} /> {_ts('public_verification_portal_c65d87')}
          </Link>
          {isAdmin && (
            <Link to="/course-builder" className="btn btn-primary" style={{ gap: '6px' }}>
              <Award size={16} /> {_ts('configure_course_certificates_6aa63c')}
            </Link>
          )}
          {isLearner && (
            <Link to="/my-learning" className="btn btn-secondary" style={{ gap: '6px' }}>
              <BookOpen size={16} /> {_ts('my_enrolled_courses_9e54f4')}
            </Link>
          )}
        </div>
      </div>

      {downloadNotice && (
        <div style={{
          background: 'var(--info-bg)',
          border: '1px solid var(--info-border)',
          color: 'var(--info-text, var(--primary))',
          padding: '12px 18px',
          borderRadius: 'var(--radius-md)',
          marginBottom: '20px',
          display: 'flex',
          alignItems: 'center',
          gap: '10px',
          fontSize: '0.85rem'
        }}>
          <Clock size={18} />
          <span>{downloadNotice}</span>
        </div>
      )}

      {/* ========================================================= */}
      {/* 1. INSTITUTION ADMIN VIEW                                */}
      {/* ========================================================= */}
      {isAdmin && (
        <div>
          {/* Admin KPI Stat Cards */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '16px', marginBottom: '24px' }}>
            <div className="card" style={{ padding: '18px' }}>
              <span className="text-muted text-xs font-semibold uppercase">{_ts('total_issued_certificates_96520c')}</span>
              <div style={{ fontSize: '1.8rem', fontWeight: 800, color: 'var(--primary)', marginTop: '4px' }}>
                {certificates.length}
              </div>
              <div className="text-muted text-xs" style={{ marginTop: '2px' }}>
                {_ts('across_810f43')} {courses.length} {_ts('courses_0dfcce')}
              </div>
            </div>

            <div className="card" style={{ padding: '18px' }}>
              <span className="text-muted text-xs font-semibold uppercase">{_ts('active_credentials_19e142')}</span>
              <div style={{ fontSize: '1.8rem', fontWeight: 800, color: 'var(--success)', marginTop: '4px' }}>
                {certificates.filter((c) => c.status === 'active').length}
              </div>
              <div className="text-muted text-xs" style={{ marginTop: '2px' }}>
                {_ts('cryptographically_registered_7c93cd')}
              </div>
            </div>

            <div className="card" style={{ padding: '18px' }}>
              <span className="text-muted text-xs font-semibold uppercase">{_ts('revoked_credentials_5f3d67')}</span>
              <div style={{ fontSize: '1.8rem', fontWeight: 800, color: 'var(--danger)', marginTop: '4px' }}>
                {certificates.filter((c) => c.status === 'revoked').length}
              </div>
              <div className="text-muted text-xs" style={{ marginTop: '2px' }}>
                {_ts('logged_in_audit_registry_c68af1')}
              </div>
            </div>

            <div className="card" style={{ padding: '18px' }}>
              <span className="text-muted text-xs font-semibold uppercase">{_ts('avg_qualification_score_a6747d')}</span>
              <div style={{ fontSize: '1.8rem', fontWeight: 800, color: 'var(--accent-purple, #a855f7)', marginTop: '4px' }}>
                {(() => {
                  const validScores = certificates
                    .map((c: any) => c.scoreAchieved ?? c.score)
                    .filter((s: any) => typeof s === 'number' && !isNaN(s));
                  return validScores.length > 0
                    ? `${(validScores.reduce((a: number, b: number) => a + b, 0) / validScores.length).toFixed(1)}%`
                    : '0.0%';
                })()}
              </div>
              <div className="text-muted text-xs" style={{ marginTop: '2px' }}>
                {_ts('exam_assessment_average_fcc3ba')}
              </div>
            </div>
          </div>

          {/* Admin Navigation Tabs */}
          <div style={{ display: 'flex', borderBottom: '1px solid var(--border-subtle)', marginBottom: '20px', gap: '8px' }}>
            <button
              className={`btn btn-ghost btn-sm ${adminTab === 'ledger' ? 'btn-active' : ''}`}
              onClick={() => setAdminTab('ledger')}
              style={{
                borderRadius: 0,
                borderBottom: adminTab === 'ledger' ? '2px solid var(--primary)' : '2px solid transparent',
                fontWeight: adminTab === 'ledger' ? 700 : 500,
                color: adminTab === 'ledger' ? 'var(--primary)' : 'var(--text-secondary)'
              }}
            >
              {_ts('issued_certificates_registry_6580c4')}{filteredCertificates.length})
            </button>
            <button
              className={`btn btn-ghost btn-sm ${adminTab === 'courses' ? 'btn-active' : ''}`}
              onClick={() => setAdminTab('courses')}
              style={{
                borderRadius: 0,
                borderBottom: adminTab === 'courses' ? '2px solid var(--primary)' : '2px solid transparent',
                fontWeight: adminTab === 'courses' ? 700 : 500,
                color: adminTab === 'courses' ? 'var(--primary)' : 'var(--text-secondary)'
              }}
            >
              {_ts('course_certificate_settings_rule_cff88c')}
            </button>
            <button
              className={`btn btn-ghost btn-sm ${adminTab === 'templates' ? 'btn-active' : ''}`}
              onClick={() => setAdminTab('templates')}
              style={{
                borderRadius: 0,
                borderBottom: adminTab === 'templates' ? '2px solid var(--primary)' : '2px solid transparent',
                fontWeight: adminTab === 'templates' ? 700 : 500,
                color: adminTab === 'templates' ? 'var(--primary)' : 'var(--text-secondary)'
              }}
            >
              {_ts('templates_institution_branding_579211')}
            </button>
          </div>

          {/* Tab 1: Issued Certificates Registry */}
          {adminTab === 'ledger' && (
            <div>
              {/* Filter Controls Bar */}
              <div className="card" style={{ padding: '16px 20px', marginBottom: '20px' }}>
                <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center' }}>
                  <div style={{ position: 'relative', flex: 1, minWidth: '220px' }}>
                    <Search
                      size={16}
                      style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }}
                    />
                    <input
                      type="text"
                      className="form-input"
                      placeholder={_ts('search_recipient_course_or_certi_a3f222')}
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      style={{ paddingLeft: '36px', fontSize: '0.85rem' }}
                    />
                  </div>

                  <select
                    className="form-select"
                    value={courseFilter}
                    onChange={(e) => setCourseFilter(e.target.value)}
                    style={{ width: '180px', fontSize: '0.85rem' }}
                  >
                    <option value="all">{_ts('all_courses_96eb58')}</option>
                    {courses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.title}
                      </option>
                    ))}
                  </select>

                  <select
                    className="form-select"
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value as any)}
                    style={{ width: '140px', fontSize: '0.85rem' }}
                  >
                    <option value="all">{_ts('all_statuses_a775fc')}</option>
                    <option value="active">{_ts('active_4d3d76')}</option>
                    <option value="revoked">{_ts('revoked_efb216')}</option>
                    <option value="expired">{_ts('expired_24fe48')}</option>
                  </select>

                  <select
                    className="form-select"
                    value={dateRangeFilter}
                    onChange={(e) => setDateRangeFilter(e.target.value)}
                    style={{ width: '150px', fontSize: '0.85rem' }}
                  >
                    <option value="all">{_ts('all_dates_5516f9')}</option>
                    <option value="30d">{_ts('last_30_days_015a82')}</option>
                    <option value="90d">{_ts('last_90_days_ec0118')}</option>
                    <option value="year">{_ts('past_year_6bddb0')}</option>
                  </select>
                </div>
              </div>

              {/* Certificates Ledger Table */}
              <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
                <table className="table" style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
                  <thead>
                    <tr style={{ background: 'var(--bg-input)', borderBottom: '1px solid var(--border-subtle)', textAlign: 'left' }}>
                      <th style={{ padding: '12px 16px' }}>{_ts('credential_id_2e823e')}</th>
                      <th style={{ padding: '12px 16px' }}>{_ts('recipient_learner_e0d3d2')}</th>
                      <th style={{ padding: '12px 16px' }}>{_ts('course_title_3d5e61')}</th>
                      <th style={{ padding: '12px 16px' }}>{_ts('issued_date_a0e12b')}</th>
                      <th style={{ padding: '12px 16px' }}>{_ts('score_5dd135')}</th>
                      <th style={{ padding: '12px 16px' }}>{_ts('status_ec53a8')}</th>
                      <th style={{ padding: '12px 16px', textAlign: 'right' }}>{_ts('actions_06df33')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredCertificates.length === 0 ? (
                      <tr>
                        <td colSpan={7} style={{ textAlign: 'center', padding: '36px', color: 'var(--text-muted)' }}>
                          {_ts('no_certificates_match_the_select_2deea8')}
                        </td>
                      </tr>
                    ) : (
                      filteredCertificates.map((cert) => (
                        <tr key={cert.id} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                          <td style={{ padding: '12px 16px' }}>
                            <code style={{ fontSize: '0.78rem', color: 'var(--primary)' }}>{cert.id}</code>
                          </td>
                          <td style={{ padding: '12px 16px' }}>
                            <div style={{ fontWeight: 600 }}>{cert.learnerName}</div>
                            {cert.learnerEmail && (
                              <div className="text-muted text-xs">{cert.learnerEmail}</div>
                            )}
                          </td>
                          <td style={{ padding: '12px 16px', maxWidth: '240px' }}>
                            <div style={{ fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                              {cert.courseTitle || cert.courseName}
                            </div>
                            <div className="text-muted text-xs">{cert.issuingOrganization || (user as any)?.organizationName || companyName || 'VeniLearn Academic Institution'}</div>
                          </td>
                          <td style={{ padding: '12px 16px' }}>
                            {new Date(cert.issuedAt || cert.issueDate || '').toLocaleDateString()}
                          </td>
                          <td style={{ padding: '12px 16px' }}>
                            {cert.scoreAchieved ? (
                              <span style={{ fontWeight: 600, color: 'var(--success)' }}>{cert.scoreAchieved}%</span>
                            ) : (
                              <span className="text-muted">—</span>
                            )}
                          </td>
                          <td style={{ padding: '12px 16px' }}>
                            <span className={`badge ${cert.status === 'active' ? 'badge-active' : cert.status === 'revoked' ? 'badge-inactive' : 'badge-secondary'}`}>
                              {cert.status}
                            </span>
                          </td>
                          <td style={{ padding: '12px 16px', textAlign: 'right' }}>
                            <div style={{ display: 'flex', gap: '6px', justifyContent: 'flex-end' }}>
                              <button
                                className="btn btn-secondary btn-sm"
                                onClick={() => setSelectedCert(cert)}
                                title={_ts('view_diploma_preview_f017f1')}
                                style={{ padding: '4px 8px' }}
                              >
                                <Eye size={13} />
                              </button>
                              <button
                                className="btn btn-secondary btn-sm"
                                onClick={() => handleDownloadPdf(cert)}
                                title={_ts('download_official_pdf_d066f3')}
                                style={{ padding: '4px 8px' }}
                              >
                                <Download size={13} />
                              </button>
                              <Link
                                to={`/verify-certificate/${cert.id}`}
                                className="btn btn-secondary btn-sm"
                                title={_ts('verify_online_291afa')}
                                style={{ padding: '4px 8px' }}
                              >
                                <ExternalLink size={13} />
                              </Link>
                              {cert.status === 'active' && (
                                <button
                                  className="btn btn-secondary btn-sm"
                                  onClick={() => {
                                    setCertToRevoke(cert);
                                    setRevocationReason('');
                                    setRevokeError(null);
                                  }}
                                  title={_ts('revoke_certificate_d30f19')}
                                  style={{ padding: '4px 8px', color: 'var(--danger)' }}
                                >
                                  <ShieldAlert size={13} />
                                </button>
                              )}
                              <button
                                className="btn btn-secondary btn-sm"
                                onClick={() => setCertToDelete(cert)}
                                title="Delete Certificate"
                                style={{ padding: '4px 8px', color: 'var(--danger)' }}
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Tab 2: Course Certificate Settings */}
          {adminTab === 'courses' && (
            <div className="grid-2">
              {courses.map((course) => {
                const cfg = course.certificateConfig;
                const isEnabled = cfg ? cfg.enabled !== false : true;
                const issuedCount = certificates.filter((c) => c.courseId === course.id).length;

                return (
                  <div key={course.id} className="card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                        <span className={`badge ${isEnabled ? 'badge-active' : 'badge-secondary'}`}>
                          {isEnabled ? _ts('certificate_enabled_165d41') : _ts('disabled_b9f5c7')}
                        </span>
                        <span className="text-muted text-xs">{issuedCount} {_ts('issued_76bfc7')}</span>
                      </div>

                      <h3 style={{ fontSize: '1.15rem', marginBottom: '6px' }}>{course.title}</h3>
                      <p className="text-secondary text-xs" style={{ marginBottom: '14px' }}>
                        {course.description}
                      </p>

                      <div style={{ background: 'var(--bg-input)', padding: '12px 14px', borderRadius: 'var(--radius-md)', fontSize: '0.8rem', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                        <div><strong>{_ts('title_51ec9b')}</strong> {cfg?.title || 'Certificate of Course Completion'}</div>
                        <div><strong>{_ts('template_18fd64')}</strong> {cfg?.templateId || 'standard'} {_ts('bull_8d0ebc')} <strong>{_ts('issuing_org_f66581')}</strong> {cfg?.issuingOrganization || (user as any)?.organizationName || companyName || 'VeniLearn Academic Institution'}</div>
                        <div style={{ color: 'var(--text-secondary)' }}>
                          {_ts('requirements_3b31c3')} {cfg?.requireAllLessons ?? true ? _ts('all_lessons_required_fa3952') : _ts('lessons_optional_4fbe99')} {_ts('bull_min_exam_score_3d3c11')} {cfg?.minimumAssessmentScore || 70}%
                        </div>
                      </div>
                    </div>

                    <div style={{ display: 'flex', gap: '8px', marginTop: '16px' }}>
                      <Link to={`/course-builder?id=${course.id}`} className="btn btn-secondary btn-sm" style={{ flex: 1, justifyContent: 'center' }}>
                        {_ts('edit_rules_in_builder_4bde5e')}
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Tab 3: Templates & Institution Branding */}
          {adminTab === 'templates' && (
            <div className="grid-3">
              <div className="card" style={{ borderTop: '4px solid #d97706' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }}>
                  <span className="badge badge-primary">{_ts('default_template_7fef9d')}</span>
                  <Award size={18} color="#d97706" />
                </div>
                <h3 style={{ fontSize: '1.1rem', marginBottom: '6px' }}>{_ts('standard_executive_gold_d548a3')}</h3>
                <p className="text-secondary text-xs" style={{ marginBottom: '16px' }}>
                  {_ts('double_gold_filigree_border_with_768da9')}
                </p>
                <div style={{ background: 'var(--bg-input)', padding: '10px', borderRadius: '4px', fontSize: '0.78rem', marginBottom: '14px' }}>
                  {_ts('ideal_for_corporate_training_exe_c01bf0')}
                </div>
                <button
                  className="btn btn-secondary btn-sm"
                  style={{ width: '100%', justifyContent: 'center' }}
                  onClick={() => setSelectedCert(certificates[0])}
                >
                  <Eye size={14} /> {_ts('preview_template_ef51c2')}
                </button>
              </div>

              <div className="card" style={{ borderTop: '4px solid #dc2626' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }}>
                  <span className="badge badge-secondary">{_ts('honors_template_852393')}</span>
                  <Award size={18} color="#dc2626" />
                </div>
                <h3 style={{ fontSize: '1.1rem', marginBottom: '6px' }}>{_ts('academic_distinction_c95c24')}</h3>
                <p className="text-secondary text-xs" style={{ marginBottom: '16px' }}>
                  {_ts('crimson_seal_ribbon_with_ornate__103dd2')}
                </p>
                <div style={{ background: 'var(--bg-input)', padding: '10px', borderRadius: '4px', fontSize: '0.78rem', marginBottom: '14px' }}>
                  {_ts('ideal_for_university_degree_prog_ab0390')}
                </div>
                <button
                  className="btn btn-secondary btn-sm"
                  style={{ width: '100%', justifyContent: 'center' }}
                  onClick={() => setSelectedCert(certificates[3] || certificates[0])}
                >
                  <Eye size={14} /> {_ts('preview_template_ef51c2')}
                </button>
              </div>

              <div className="card" style={{ borderTop: '4px solid #06b6d4' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }}>
                  <span className="badge badge-secondary">{_ts('technical_track_b34aef')}</span>
                  <Award size={18} color="#06b6d4" />
                </div>
                <h3 style={{ fontSize: '1.1rem', marginBottom: '6px' }}>{_ts('technical_mastery_1bfcaf')}</h3>
                <p className="text-secondary text-xs" style={{ marginBottom: '16px' }}>
                  {_ts('deep_midnight_blue_frame_with_cy_181104')}
                </p>
                <div style={{ background: 'var(--bg-input)', padding: '10px', borderRadius: '4px', fontSize: '0.78rem', marginBottom: '14px' }}>
                  {_ts('ideal_for_full_stack_bootcamps_d_77223b')}
                </div>
                <button
                  className="btn btn-secondary btn-sm"
                  style={{ width: '100%', justifyContent: 'center' }}
                  onClick={() => setSelectedCert(certificates[2] || certificates[0])}
                >
                  <Eye size={14} /> {_ts('preview_template_ef51c2')}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ========================================================= */}
      {/* 2. TRAINER / FACULTY VIEW                                */}
      {/* ========================================================= */}
      {isTrainer && (
        <div>
          {/* Trainer Course Selector & Subtabs */}
          <div className="card" style={{ padding: '18px 22px', marginBottom: '24px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '14px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <BookOpen size={20} color="var(--primary)" />
                <div>
                  <span className="text-muted text-xs font-semibold uppercase">{_ts('authorized_instructor_course_7149d7')}</span>
                  <select
                    className="form-select"
                    value={selectedTrainerCourseId}
                    onChange={(e) => setSelectedTrainerCourseId(e.target.value)}
                    disabled={trainerCourses.length === 0}
                    style={{ fontWeight: 700, fontSize: '0.95rem', minWidth: '300px', marginTop: '2px' }}
                  >
                    {trainerCourses.length === 0 ? (
                      <option value="">{_ts('no_authorized_courses_assigned_y_eec753')}</option>
                    ) : (
                      trainerCourses.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.title}
                        </option>
                      ))
                    )}
                  </select>
                </div>
              </div>

              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  className={`btn ${trainerTab === 'eligibility' ? 'btn-primary' : 'btn-secondary'} btn-sm`}
                  onClick={() => setTrainerTab('eligibility')}
                  style={{ gap: '6px' }}
                >
                  <Users size={14} /> {_ts('learner_eligibility_monitor_cb5f5f')}
                </button>
                <button
                  className={`btn ${trainerTab === 'issued' ? 'btn-primary' : 'btn-secondary'} btn-sm`}
                  onClick={() => setTrainerTab('issued')}
                  style={{ gap: '6px' }}
                >
                  <Award size={14} /> {_ts('issued_course_certificates_388d30')}{trainerIssuedCertificates.length})
                </button>
              </div>
            </div>
          </div>

          {trainerTab === 'eligibility' && (
            <div>
              <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
                <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border-subtle)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <h3 style={{ fontSize: '1.05rem', margin: 0, fontWeight: 700 }}>
                      {_ts('enrolled_learners_completion_req_e8bff0')}
                    </h3>
                    <p className="text-secondary text-xs" style={{ margin: 0 }}>
                      {_ts('tracking_lesson_completion_and_e_23777c')}{trainerSelectedCourse?.title}"
                    </p>
                  </div>
                  <span className="badge badge-primary">
                    {_ts('min_pass_score_688e98')} {trainerSelectedCourse?.certificateConfig?.minimumAssessmentScore || 70}%
                  </span>
                </div>

                <table className="table" style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
                  <thead>
                    <tr style={{ background: 'var(--bg-input)', borderBottom: '1px solid var(--border-subtle)', textAlign: 'left' }}>
                      <th style={{ padding: '12px 16px' }}>{_ts('student_f5c0a1')}</th>
                      <th style={{ padding: '12px 16px' }}>{_ts('curriculum_progress_a768f1')}</th>
                      <th style={{ padding: '12px 16px' }}>{_ts('assessment_score_151c8e')}</th>
                      <th style={{ padding: '12px 16px' }}>{_ts('eligibility_status_fe998d')}</th>
                      <th style={{ padding: '12px 16px' }}>{_ts('certificate_record_72065a')}</th>
                      <th style={{ padding: '12px 16px', textAlign: 'right' }}>{_ts('action_004bf6')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {isEligibilityLoading ? (
                      <tr>
                        <td colSpan={6} style={{ padding: '32px 16px', textAlign: 'center', color: 'var(--text-muted)' }}>
                          {_ts('loading_enrolled_learners_and_co_7c480f')}
                        </td>
                      </tr>
                    ) : trainerLearnersEligibility.length === 0 ? (
                      <tr>
                        <td colSpan={6} style={{ padding: '32px 16px', textAlign: 'center', color: 'var(--text-muted)' }}>
                          {trainerCourses.length === 0
                            ? _ts('no_courses_are_currently_assigne_6fa5c3')
                            : _ts('no_learners_are_enrolled_in_this_7f0b4c')}
                        </td>
                      </tr>
                    ) : (
                      trainerLearnersEligibility.map((item) => (
                        <tr key={item.student.id} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                          <td style={{ padding: '12px 16px' }}>
                            <div style={{ fontWeight: 600 }}>{item.student.displayName || item.student.firstName || item.student.email}</div>
                            <div className="text-muted text-xs">{item.student.rollNo || item.student.id} {_ts('bull_8d0ebc')} {item.student.email}</div>
                          </td>
                          <td style={{ padding: '12px 16px', minWidth: '160px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                              <div className="progress-bar-bg" style={{ height: '6px', flex: 1 }}>
                                <div className="progress-bar-fill" style={{ width: `${item.progressPercent}%` }} />
                              </div>
                              <span style={{ fontSize: '0.78rem', fontWeight: 600 }}>{item.progressPercent}%</span>
                            </div>
                            <div className="text-muted text-xs" style={{ marginTop: '2px' }}>
                              {item.completedLessons} {_ts('of_8bf885')} {item.totalLessons} {_ts('lessons_done_491715')}
                            </div>
                          </td>
                          <td style={{ padding: '12px 16px' }}>
                            {item.assessmentScore !== null ? (
                              <span style={{ fontWeight: 700, color: item.assessmentScore >= (trainerSelectedCourse?.certificateConfig?.minimumAssessmentScore || 70) ? 'var(--success)' : 'var(--warning)' }}>
                                {item.assessmentScore}%
                              </span>
                            ) : (
                              <span className="text-muted text-xs">{_ts('no_attempt_a906ea')}</span>
                            )}
                          </td>
                        <td style={{ padding: '12px 16px' }}>
                          {item.issuedCertificate ? (
                            <span className="badge badge-active">{_ts('issued_active_82c26c')}</span>
                          ) : item.isEligible ? (
                            <span className="badge badge-primary">{_ts('requirements_met_83bfc3')}</span>
                          ) : (
                            <span className="badge badge-secondary">{_ts('in_progress_c9413d')}</span>
                          )}
                        </td>
                        <td style={{ padding: '12px 16px' }}>
                          {item.issuedCertificate ? (
                            <code style={{ fontSize: '0.75rem', color: 'var(--primary)' }}>
                              {item.issuedCertificate.id}
                            </code>
                          ) : (
                            <span className="text-muted text-xs">{_ts('pending_completion_98e200')}</span>
                          )}
                        </td>
                        <td style={{ padding: '12px 16px', textAlign: 'right' }}>
                          {item.issuedCertificate ? (
                            <div style={{ display: 'flex', gap: '6px', justifyContent: 'flex-end' }}>
                              <button
                                className="btn btn-secondary btn-sm"
                                onClick={() => setSelectedCert(item.issuedCertificate!)}
                                style={{ gap: '4px', fontSize: '0.75rem' }}
                              >
                                <Eye size={12} /> {_ts('view_4351cf')}
                              </button>
                              <button
                                className="btn btn-primary btn-sm"
                                onClick={() => handleDownloadPdf(item.issuedCertificate!)}
                                style={{ gap: '4px', fontSize: '0.75rem' }}
                              >
                                <Download size={12} /> {_ts('pdf_bcd1b6')}
                              </button>
                            </div>
                          ) : item.isEligible ? (
                            <button
                              className="btn btn-primary btn-sm"
                              onClick={() => handleManualIssueForStudent(item)}
                              style={{ gap: '4px', fontSize: '0.75rem' }}
                            >
                              <Award size={12} /> {_ts('issue_certificate_91d37b')}
                            </button>
                          ) : (
                            <span className="text-muted text-xs">{_ts('needs_completion_faa657')}</span>
                          )}
                        </td>
                      </tr>
                    )))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {trainerTab === 'issued' && (
            <div className="grid-3">
              {trainerIssuedCertificates.length === 0 ? (
                <div className="card" style={{ gridColumn: '1 / -1', textAlign: 'center', padding: '36px' }}>
                  <Award size={40} color="var(--text-muted)" style={{ margin: '0 auto 12px' }} />
                  <p className="text-muted">{_ts('no_certificates_have_been_issued_371d33')}</p>
                </div>
              ) : (
                trainerIssuedCertificates.map((cert) => (
                  <div key={cert.id} className="card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                    <div>
                      <div style={{
                        height: '120px',
                        borderRadius: 'var(--radius-md)',
                        background: 'linear-gradient(135deg, rgba(37, 99, 235, 0.15), rgba(244, 114, 182, 0.15))',
                        border: '1px solid rgba(37, 99, 235, 0.3)',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
                        marginBottom: '14px',
                        position: 'relative'
                      }}>
                        <Award size={36} color="var(--primary)" />
                        <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--primary)', textTransform: 'uppercase', marginTop: '4px' }}>
                          {_ts('verified_certificate_e8b4c4')}
                        </span>
                        <div style={{ position: 'absolute', top: '8px', right: '8px' }}>
                          <span className={`badge badge-${cert.status}`}>{cert.status}</span>
                        </div>
                      </div>

                      <h3 style={{ fontSize: '1.1rem', marginBottom: '4px' }}>{cert.courseTitle || cert.courseName}</h3>
                      <p className="text-muted text-xs" style={{ marginBottom: '12px' }}>
                        {_ts('recipient_384135')} <strong>{cert.learnerName}</strong>
                      </p>

                      <div style={{ background: 'var(--bg-input)', padding: '10px 12px', borderRadius: 'var(--radius-md)', fontSize: '0.78rem', display: 'flex', justifyContent: 'space-between', marginBottom: '14px' }}>
                        <div>
                          <span className="text-muted text-xs">{_ts('issued_db6006')}</span>
                          <div style={{ fontWeight: 600 }}>{new Date(cert.issuedAt || cert.issueDate || '').toLocaleDateString()}</div>
                        </div>
                        <div>
                          <span className="text-muted text-xs">{_ts('id_e0f0b0')}</span>
                          <div><code>{cert.id}</code></div>
                        </div>
                      </div>
                    </div>

                    <div style={{ display: 'flex', gap: '8px' }}>
                      <button
                        className="btn btn-secondary btn-sm"
                        style={{ flex: 1, justifyContent: 'center' }}
                        onClick={() => setSelectedCert(cert)}
                      >
                        <Eye size={13} /> {_ts('view_4351cf')}
                      </button>
                      <button
                        className="btn btn-primary btn-sm"
                        style={{ flex: 1, justifyContent: 'center' }}
                        onClick={() => handleDownloadPdf(cert)}
                      >
                        <Download size={13} /> {_ts('pdf_bcd1b6')}
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      )}

      {/* ========================================================= */}
      {/* 3. STUDENT / LEARNER VIEW                                */}
      {/* ========================================================= */}
      {isLearner && (
        <div>
          {/* Active Earned Certificates */}
          <div style={{ marginBottom: '36px' }}>
            <h2 style={{ fontSize: '1.25rem', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Award size={20} color="var(--success)" />
              {_ts('my_earned_certificates_digital_d_1cabc2')}{studentCertificates.length})
            </h2>

            {studentCertificates.length === 0 ? (
              <div className="card" style={{ padding: '40px 24px', textAlign: 'center' }}>
                <Award size={44} color="var(--text-muted)" style={{ margin: '0 auto 12px' }} />
                <h3 style={{ fontSize: '1.2rem', marginBottom: '6px' }}>{_ts('no_certificates_earned_yet_f39366')}</h3>
                <p className="text-secondary text-sm" style={{ maxWidth: '480px', margin: '0 auto 18px' }}>
                  {_ts('you_haven_t_earned_any_course_co_48c9b8')}
                </p>
                <Link to="/my-learning" className="btn btn-primary" style={{ gap: '8px' }}>
                  <BookOpen size={16} /> {_ts('continue_learning_in_my_courses_972e11')}
                </Link>
              </div>
            ) : (
              <div className="grid-3">
                {studentCertificates.map((cert) => {
                  const isRevoked = cert.status === 'revoked';

                  return (
                    <div
                      key={cert.id}
                      className="card"
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'space-between',
                        border: isRevoked ? '1px solid rgba(239, 68, 68, 0.45)' : '1px solid rgba(16, 185, 129, 0.3)',
                        boxShadow: isRevoked ? '0 4px 16px rgba(239, 68, 68, 0.12)' : 'var(--shadow-md)',
                      }}
                    >
                      <div>
                        {/* Certificate badge visual */}
                        <div
                          style={{
                            height: '140px',
                            borderRadius: 'var(--radius-md)',
                            background: isRevoked
                              ? 'linear-gradient(135deg, rgba(239, 68, 68, 0.15), rgba(244, 63, 94, 0.12))'
                              : 'linear-gradient(135deg, rgba(16, 185, 129, 0.2), rgba(6, 182, 212, 0.2))',
                            border: isRevoked
                              ? '1px solid rgba(239, 68, 68, 0.3)'
                              : '1px solid rgba(16, 185, 129, 0.3)',
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            justifyContent: 'center',
                            marginBottom: '16px',
                            position: 'relative',
                          }}
                        >
                          {isRevoked ? (
                            <>
                              <ShieldAlert size={44} color="#ef4444" style={{ marginBottom: '6px' }} />
                              <span
                                style={{
                                  fontSize: '0.75rem',
                                  fontWeight: 800,
                                  letterSpacing: '0.05em',
                                  color: '#ef4444',
                                  textTransform: 'uppercase',
                                }}
                              >
                                {_ts('revoked_credential_2a9f1c')}
                              </span>
                            </>
                          ) : (
                            <>
                              <Award size={44} color="var(--success)" style={{ marginBottom: '6px' }} />
                              <span
                                style={{
                                  fontSize: '0.75rem',
                                  fontWeight: 700,
                                  letterSpacing: '0.05em',
                                  color: 'var(--success)',
                                  textTransform: 'uppercase',
                                }}
                              >
                                {_ts('verified_credential_9d4d36')}
                              </span>
                            </>
                          )}
                          <div style={{ position: 'absolute', top: '10px', right: '10px' }}>
                            <span
                              className={`badge ${isRevoked ? 'badge-failed' : `badge-${cert.status}`}`}
                              style={isRevoked ? { background: '#ef4444', color: '#fff', fontWeight: 700 } : {}}
                            >
                              {isRevoked ? _ts('revoked_727e10') : cert.status}
                            </span>
                          </div>
                        </div>

                        <h3 style={{ fontSize: '1.15rem', marginBottom: '6px' }}>{cert.courseTitle || cert.courseName}</h3>
                        <p className="text-muted text-xs" style={{ marginBottom: '14px' }}>
                          {_ts('issuing_organization_fc08eb')} <strong>{cert.issuingOrganization || (user as any)?.organizationName || companyName || 'VeniLearn Academic Institution'}</strong>
                        </p>

                        {/* Revocation Warning Box for Student */}
                        {isRevoked && (
                          <div
                            style={{
                              background: 'rgba(239, 68, 68, 0.08)',
                              border: '1px solid rgba(239, 68, 68, 0.25)',
                              borderRadius: 'var(--radius-md)',
                              padding: '10px 14px',
                              marginBottom: '14px',
                              fontSize: '0.78rem',
                              color: '#ef4444',
                              textAlign: 'left',
                            }}
                          >
                            <div style={{ fontWeight: 700, display: 'flex', alignItems: 'center', gap: '6px' }}>
                              <AlertTriangle size={13} /> {_ts('certificate_revoked_by_administr_46872f')}
                            </div>
                            <div style={{ marginTop: '4px', fontSize: '0.76rem', color: 'var(--text-main)' }}>
                              <strong>{_ts('reason_ccb168')}</strong> {cert.revocationReason || 'Administrative revocation'}
                            </div>
                            {cert.revokedAt && (
                              <div className="text-muted text-xs" style={{ marginTop: '2px' }}>
                                {_ts('revoked_on_d2ffec')} {new Date(cert.revokedAt).toLocaleDateString()}
                              </div>
                            )}
                          </div>
                        )}

                        <div
                          style={{
                            background: 'var(--bg-input)',
                            borderRadius: 'var(--radius-md)',
                            padding: '10px 14px',
                            display: 'flex',
                            justifyContent: 'space-between',
                            fontSize: '0.8rem',
                            marginBottom: '16px',
                          }}
                        >
                          <div>
                            <span className="text-muted text-xs">{_ts('issued_date_d2b685')}</span>
                            <div style={{ fontWeight: 600 }}>
                              {new Date(cert.issuedAt || cert.issueDate || Date.now()).toLocaleDateString()}
                            </div>
                          </div>
                          <div>
                            <span className="text-muted text-xs">{_ts('credential_id_6bd3f2')}</span>
                            <div style={{ fontWeight: 700 }}>
                              <code>{cert.id}</code>
                            </div>
                          </div>
                        </div>
                      </div>

                      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                        <button
                          className="btn btn-secondary btn-sm"
                          style={{ flex: 1, gap: '6px', justifyContent: 'center' }}
                          onClick={() => setSelectedCert(cert)}
                        >
                          <Eye size={14} /> {_ts('view_details_5d5cd2')}
                        </button>

                        <button
                          className="btn btn-primary btn-sm"
                          style={{
                            flex: 1,
                            gap: '6px',
                            justifyContent: 'center',
                            opacity: isRevoked ? 0.5 : 1,
                            cursor: isRevoked ? 'not-allowed' : 'pointer',
                          }}
                          disabled={isRevoked}
                          onClick={() => !isRevoked && handleDownloadPdf(cert)}
                          title={isRevoked ? _ts('revoked_credentials_cannot_be_do_484a80') : _ts('download_official_pdf_diploma_f7d2a8')}
                        >
                          <Download size={14} /> {isRevoked ? _ts('invalid_revoked_d33030') : _ts('download_pdf_260729')}
                        </button>

                        <Link
                          to={`/verify-certificate/${cert.id}`}
                          className="btn btn-secondary btn-sm"
                          style={{
                            width: '100%',
                            justifyContent: 'center',
                            gap: '6px',
                            color: isRevoked ? '#ef4444' : undefined,
                            borderColor: isRevoked ? 'rgba(239, 68, 68, 0.3)' : undefined,
                          }}
                        >
                          {isRevoked ? <ShieldAlert size={14} /> : <ShieldCheck size={14} />}
                          {isRevoked ? _ts('view_official_revocation_ledger_780690') : _ts('verify_credential_online_f7ff33')}
                        </Link>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* In-Progress Course Certifications & Unlocking Criteria */}
          <div style={{ marginBottom: '24px' }}>
            <h2 style={{ fontSize: '1.2rem', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Lock size={18} color="var(--primary)" />
              {_ts('in_progress_course_certification_215704')}
            </h2>
            {inProgressTrackCourses.length === 0 ? (
              <div className="card" style={{ padding: '32px 20px', textAlign: 'center', background: 'var(--bg-surface)' }}>
                <p className="text-muted text-sm" style={{ margin: 0 }}>
                  {studentCertificates.length > 0
                    ? _ts('all_completed_courses_have_their_0c0a40')
                    : _ts('you_are_not_currently_enrolled_i_436517')}
                </p>
                <div style={{ marginTop: '14px' }}>
                  <Link to="/courses" className="btn btn-secondary btn-sm">
                    {_ts('explore_course_catalog_d6cdcf')}
                  </Link>
                </div>
              </div>
            ) : (
              <div className="grid-2">
                {inProgressTrackCourses.map((c) => {
                  const enr = enrollments.find((e) => e.courseId === c.id);
                  const totalLessons = (c.modules || []).reduce((acc, m) => acc + (m.lessons?.length || 0), 0) || 10;
                  
                  let localCompletedIds: string[] = [];
                  try {
                    const stored = localStorage.getItem(`venilearn_completed_lessons_${c.id}`);
                    if (stored) {
                      const parsed = JSON.parse(stored);
                      if (Array.isArray(parsed)) localCompletedIds = parsed;
                    }
                  } catch {}

                  let progress = enr?.progress ?? 0;
                  if (localCompletedIds.length > 0 && totalLessons > 0) {
                    progress = Math.max(progress, Math.min(100, Math.round((localCompletedIds.length / totalLessons) * 100)));
                  }
                  if (enr?.status === 'completed') {
                    progress = 100;
                  }

                  const reqPercent = c.completionPercentageRequired || c.certificateConfig?.requiredCompletionPercentage || 80;
                  const reqScore = c.certificateConfig?.minimumAssessmentScore || 70;
                  const isReadyToClaim = progress >= 100 || enr?.status === 'completed';
                  const isEligible = progress >= reqPercent || isReadyToClaim;

                  return (
                    <div key={c.id} className="card" style={{ borderLeft: `3px solid ${isReadyToClaim ? 'var(--success)' : 'var(--primary)'}` }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '10px' }}>
                        <div>
                          <span className={`badge ${isReadyToClaim ? 'badge-success' : isEligible ? 'badge-primary' : 'badge-secondary'}`}>
                            {isReadyToClaim ? _ts('ready_to_claim_ec6dee') : `${progress}% Progress`}
                          </span>
                          <h3 style={{ fontSize: '1.1rem', marginTop: '6px', marginBottom: '4px' }}>
                            {c.title}
                          </h3>
                          <p className="text-muted text-xs">
                            {c.certificateConfig?.issuingOrganization || (user as any)?.organizationName || companyName || 'VeniLearn Academic Institution'}
                          </p>
                        </div>
                        {isReadyToClaim ? <Award size={20} color="var(--success)" /> : <Lock size={18} color="var(--text-muted)" />}
                      </div>

                      <div className="progress-bar-bg" style={{ height: '6px', marginBottom: '14px' }}>
                        <div
                          className="progress-bar-fill"
                          style={{
                            width: `${progress}%`,
                            backgroundColor: isReadyToClaim ? 'var(--success)' : undefined
                          }}
                        />
                      </div>

                      <div style={{ background: 'var(--bg-input)', padding: '12px', borderRadius: 'var(--radius-md)', fontSize: '0.8rem', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: (localCompletedIds.length > 0 || isReadyToClaim) ? 'var(--success)' : 'var(--text-muted)' }}>
                          <CheckCircle2 size={13} /> {_ts('complete_ae94f8')} {c.modules?.length || 1} {_ts('curriculum_modules_20f699')}{isReadyToClaim ? totalLessons : localCompletedIds.length}/{totalLessons} {_ts('lessons_completed_7e0768')}
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: isEligible ? 'var(--success)' : 'var(--warning)' }}>
                          <CheckCircle2 size={13} /> {_ts('minimum_curriculum_progress_4670aa')}{progress}% / {reqPercent}{_ts('required_bb3bdd')}
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: isReadyToClaim ? 'var(--success)' : 'var(--text-muted)' }}>
                          {isReadyToClaim ? <CheckCircle2 size={13} /> : <Clock size={13} />} {_ts('final_course_assessment_certific_e6342d')} {isReadyToClaim ? _ts('satisfied_score_95_291648') : `(Required Passing Score: ${reqScore}%)`}
                        </div>
                      </div>

                      <div style={{ marginTop: '14px' }}>
                        {isReadyToClaim ? (
                          <button
                            className="btn btn-primary btn-sm"
                            style={{ width: '100%', justifyContent: 'center', gap: '6px' }}
                            disabled={claimingCourseId === c.id}
                            onClick={() => handleClaimCourseCertificate(c)}
                          >
                            <Award size={14} /> {claimingCourseId === c.id ? _ts('claiming_credential_dc5659') : _ts('claim_verified_certificate_view__68bf1d')}
                          </button>
                        ) : (
                          <Link to={`/course-player/${c.id}`} className="btn btn-secondary btn-sm" style={{ width: '100%', justifyContent: 'center' }}>
                            {_ts('continue_learning_to_unlock_rarr_2f3594')}
                          </Link>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* DIPLOMA PREVIEW MODAL                                     */}
      {/* ========================================================= */}
      {selectedCert && (
        <div className="modal-overlay" onClick={() => setSelectedCert(null)}>
          <div className="modal-card" style={{ maxWidth: '740px' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <ShieldCheck size={18} color="var(--success)" />
                <h3 style={{ fontSize: '1rem', margin: 0 }}>{_ts('verified_credential_14358d')}{selectedCert.id}</h3>
              </div>
              <button onClick={() => setSelectedCert(null)} style={{ color: 'var(--text-muted)' }}>
                <X size={20} />
              </button>
            </div>

            <div className="modal-body" style={{ padding: '26px', textAlign: 'center' }}>
              {selectedCert.status === 'revoked' && (
                <div style={{
                  background: 'rgba(239, 68, 68, 0.1)',
                  border: '1px solid var(--danger)',
                  borderRadius: 'var(--radius-md)',
                  padding: '12px 16px',
                  marginBottom: '16px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '12px',
                  textAlign: 'left'
                }}>
                  <ShieldAlert size={26} color="var(--danger)" style={{ flexShrink: 0 }} />
                  <div>
                    <div style={{ fontWeight: 800, color: 'var(--danger)', fontSize: '0.92rem' }}>
                      {_ts('officially_revoked_credential_9ae005')}
                    </div>
                    <div className="text-secondary text-xs" style={{ marginTop: '2px' }}>
                      <strong>{_ts('administrative_reason_04c0e8')}</strong> {selectedCert.revocationReason || 'Revoked by institution authority'}
                      {selectedCert.revokedAt && ` • Revoked on: ${new Date(selectedCert.revokedAt).toLocaleString()}`}
                    </div>
                  </div>
                </div>
              )}

              <div style={{
                border: selectedCert.status === 'revoked' ? '3px double #ef4444' : '3px double #d97706',
                borderRadius: 'var(--radius-lg)',
                padding: '30px 24px',
                background: selectedCert.status === 'revoked'
                  ? 'radial-gradient(ellipse at center, rgba(239, 68, 68, 0.12) 0%, transparent 80%), var(--bg-card)'
                  : 'radial-gradient(ellipse at center, rgba(254, 243, 199, 0.12) 0%, transparent 80%), var(--bg-card)',
                boxShadow: 'inset 0 0 30px rgba(0, 0, 0, 0.15)',
                position: 'relative',
                overflow: 'hidden'
              }}>
                {selectedCert.status === 'revoked' && (
                  <div style={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    right: 0,
                    bottom: 0,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    pointerEvents: 'none',
                    zIndex: 10
                  }}>
                    <div style={{
                      border: '4px solid rgba(239, 68, 68, 0.9)',
                      borderRadius: '8px',
                      padding: '12px 36px',
                      color: '#ef4444',
                      fontWeight: 900,
                      fontSize: '2.4rem',
                      letterSpacing: '0.2em',
                      textTransform: 'uppercase',
                      transform: 'rotate(-15deg)',
                      background: 'rgba(255, 255, 255, 0.94)',
                      boxShadow: '0 8px 32px rgba(239, 68, 68, 0.3)',
                      textAlign: 'center'
                    }}>
                      {_ts('revoked_bull_void_cf2f01')}
                    </div>
                  </div>
                )}
                {/* Official Logo */}
                <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '10px' }}>
                  <img
                    src="/logo.png"
                    alt="VeniLearn Logo"
                    style={{
                      height: '40px',
                      width: 'auto',
                      maxWidth: '180px',
                      objectFit: 'contain',
                      filter: 'drop-shadow(0 2px 4px rgba(0,0,0,0.2))'
                    }}
                  />
                </div>

                <div style={{ fontSize: '0.725rem', fontWeight: 700, letterSpacing: '0.12em', textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: '2px' }}>
                  {selectedCert.issuingOrganization || (user as any)?.organizationName || companyName || 'VeniLearn Academic Institution'} {_ts('bull_official_credentials_regist_9c40cf')}
                </div>
                <div style={{ width: '90px', height: '2px', background: 'linear-gradient(90deg, transparent, #d97706, transparent)', margin: '0 auto 12px' }} />

                <div style={{ fontSize: '1.45rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--text-main)', marginBottom: '2px' }}>
                  {_ts('certificate_of_achievement_0e8d5e')}
                </div>
                <div style={{ fontSize: '0.725rem', fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', color: '#d97706', marginBottom: '12px' }}>
                  {_ts('excellence_in_professional_techn_74372f')}
                </div>

                <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '4px' }}>
                  {_ts('this_credential_is_officially_co_39e920')}
                </div>
                <div style={{
                  fontSize: '2rem',
                  fontWeight: 800,
                  color: 'var(--primary)',
                  marginBottom: '6px',
                  fontFamily: 'Georgia, serif',
                  letterSpacing: '-0.02em'
                }}>
                  {selectedCert.learnerName}
                </div>

                <div style={{ width: '180px', height: '2px', background: 'linear-gradient(90deg, transparent, #d97706, transparent)', margin: '0 auto 12px' }} />

                <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', maxWidth: '520px', margin: '0 auto 12px', lineHeight: 1.5 }}>
                  {_ts('for_successfully_satisfying_all__1c5894')}
                </div>

                <div style={{ fontSize: '1.35rem', fontWeight: 800, color: 'var(--accent-cyan, #06b6d4)', marginBottom: '4px' }}>
                  {selectedCert.courseTitle || selectedCert.courseName || 'Certified Program'}
                </div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontStyle: 'italic', marginBottom: '22px' }}>
                  {_ts('demonstrating_advanced_engineeri_079a13')}
                </div>

                {/* Signatures & Seal Row */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', borderTop: '1px solid var(--border-subtle)', paddingTop: '18px', paddingLeft: '16px', paddingRight: '16px' }}>
                  <div style={{ textAlign: 'center', width: '150px' }}>
                    <div style={{ fontFamily: 'Georgia, cursive', fontStyle: 'italic', fontSize: '1.1rem', color: 'var(--text-main)', marginBottom: '2px' }}>
                      {selectedCert.authorizedSignerName || 'Dr. James Wilson'}
                    </div>
                    <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '4px', fontWeight: 700, fontSize: '0.75rem', color: 'var(--text-main)' }}>
                      {selectedCert.authorizedSignerName || 'Dr. James Wilson, Ph.D.'}
                    </div>
                    <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)' }}>
                      {selectedCert.authorizedSignerTitle || 'Lead Academic Faculty'}
                    </div>
                  </div>

                  {/* Golden Seal */}
                  <div style={{
                    width: '64px',
                    height: '64px',
                    borderRadius: '50%',
                    border: '3px solid #d97706',
                    background: 'rgba(217, 119, 6, 0.15)',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    boxShadow: '0 0 16px rgba(217, 119, 6, 0.25)',
                    margin: '0 10px'
                  }}>
                    <Award size={20} color="#d97706" />
                    <span style={{ fontSize: '0.55rem', fontWeight: 800, color: '#d97706', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                      {_ts('official_27bb58')}
                    </span>
                  </div>

                  <div style={{ textAlign: 'center', width: '150px' }}>
                    <div style={{ fontFamily: 'Georgia, cursive', fontStyle: 'italic', fontSize: '1.1rem', color: 'var(--text-main)', marginBottom: '2px' }}>
                      {selectedCert.secondarySignerName || 'Sarah Chen'}
                    </div>
                    <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '4px', fontWeight: 700, fontSize: '0.75rem', color: 'var(--text-main)' }}>
                      {selectedCert.secondarySignerName || 'Sarah Chen, M.Sc.'}
                    </div>
                    <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)' }}>
                      {selectedCert.secondarySignerTitle || 'Dean of Academic Affairs'}
                    </div>
                  </div>
                </div>

                {/* Security Bottom Bar */}
                <div style={{
                  marginTop: '18px',
                  background: 'var(--bg-input)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: 'var(--radius-sm)',
                  padding: '8px 14px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontSize: '0.72rem',
                  color: 'var(--text-muted)'
                }}>
                  <div><strong>{_ts('issued_db6006')}</strong> {new Date(selectedCert.issuedAt || selectedCert.issueDate || Date.now()).toLocaleDateString()} {_ts('bull_8d0ebc')} <strong>{_ts('id_e0f0b0')}</strong> {selectedCert.id}</div>
                  <div><strong>{_ts('proof_c77d37')}</strong> {_ts('sha256_59374c')}{(selectedCert.verificationHash || selectedCert.id).slice(0, 10)}...</div>
                  <div style={{ color: 'var(--success)', fontWeight: 600 }}>{_ts('cryptographically_verified_c03b02')}</div>
                </div>
              </div>
            </div>

            <div className="modal-footer" style={{ gap: '10px', flexWrap: 'wrap' }}>
              <button
                className="btn btn-secondary btn-sm"
                disabled={selectedCert.status === 'revoked'}
                onClick={() => selectedCert.status !== 'revoked' && printCertificateDiploma(selectedCert)}
                style={{
                  gap: '6px',
                  opacity: selectedCert.status === 'revoked' ? 0.5 : 1,
                  cursor: selectedCert.status === 'revoked' ? 'not-allowed' : 'pointer'
                }}
                title={selectedCert.status === 'revoked' ? _ts('printing_is_disabled_for_revoked_0bf30c') : _ts('print_certificate_5414bc')}
              >
                <Printer size={14} /> {selectedCert.status === 'revoked' ? _ts('print_disabled_7c62e2') : _ts('print_save_as_pdf_d6c61a')}
              </button>
              <button
                className="btn btn-primary btn-sm"
                disabled={selectedCert.status === 'revoked'}
                onClick={() => selectedCert.status !== 'revoked' && handleDownloadPdf(selectedCert)}
                style={{
                  gap: '6px',
                  opacity: selectedCert.status === 'revoked' ? 0.5 : 1,
                  cursor: selectedCert.status === 'revoked' ? 'not-allowed' : 'pointer'
                }}
                title={selectedCert.status === 'revoked' ? _ts('revoked_credentials_cannot_be_do_484a80') : _ts('download_official_pdf_diploma_f7d2a8')}
              >
                <Download size={14} /> {selectedCert.status === 'revoked' ? _ts('revoked_credential_2a9f1c') : _ts('download_verified_pdf_debdf7')}
              </button>
              <Link
                to={`/verify-certificate/${selectedCert.id}`}
                className="btn btn-secondary btn-sm"
                style={{
                  gap: '6px',
                  color: selectedCert.status === 'revoked' ? '#ef4444' : undefined,
                  borderColor: selectedCert.status === 'revoked' ? 'rgba(239, 68, 68, 0.4)' : undefined
                }}
              >
                <ExternalLink size={14} /> {selectedCert.status === 'revoked' ? _ts('view_official_revocation_ledger_780690') : _ts('open_verification_link_9ff67e')}
              </Link>
              <button className="btn btn-secondary btn-sm" onClick={() => setSelectedCert(null)}>
                {_ts('close_d3d2e6')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* REVOKE CONFIRMATION MODAL                                 */}
      {/* ========================================================= */}
      {certToRevoke && (
        <div className="modal-overlay" onClick={() => setCertToRevoke(null)}>
          <div className="modal-card" style={{ maxWidth: '520px' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--danger)' }}>
                <ShieldAlert size={20} />
                <h3 style={{ fontSize: '1.1rem', margin: 0 }}>{_ts('revoke_certificate_d5d46c')}{certToRevoke.id}</h3>
              </div>
              <button onClick={() => setCertToRevoke(null)} style={{ color: 'var(--text-muted)' }}>
                <X size={20} />
              </button>
            </div>

            <div className="modal-body" style={{ padding: '20px' }}>
              <p className="text-secondary text-sm" style={{ marginBottom: '14px' }}>
                {_ts('you_are_about_to_revoke_the_cred_5fa735')} <strong>{certToRevoke.learnerName}</strong> {_ts('for_d55669')} <strong>{certToRevoke.courseTitle || certToRevoke.courseName}</strong>.
              </p>

              <div style={{
                background: 'rgba(239, 68, 68, 0.08)',
                border: '1px solid rgba(239, 68, 68, 0.25)',
                borderRadius: 'var(--radius-md)',
                padding: '12px 14px',
                marginBottom: '16px',
                fontSize: '0.8rem',
                color: 'var(--danger)',
                display: 'flex',
                alignItems: 'flex-start',
                gap: '8px'
              }}>
                <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: '2px' }} />
                <span>
                  {_ts('this_action_is_permanent_and_aud_6862b1')} <strong>{_ts('revoked_727e10')}</strong> {_ts('on_the_public_registry_61ee03')}
                </span>
              </div>

              {revokeError && (
                <div style={{ color: 'var(--danger)', fontSize: '0.8rem', marginBottom: '10px' }}>
                  {revokeError}
                </div>
              )}

              <div className="form-group" style={{ margin: 0 }}>
                <label className="form-label" style={{ fontWeight: 600 }}>
                  {_ts('administrative_revocation_reason_f4c501')} <span style={{ color: 'var(--danger)' }}>*</span>
                </label>
                <textarea
                  className="form-input"
                  rows={3}
                  value={revocationReason}
                  onChange={(e) => setRevocationReason(e.target.value)}
                  placeholder={_ts('e_g_academic_integrity_violation_19c118')}
                />
              </div>
            </div>

            <div className="modal-footer" style={{ gap: '10px', justifyContent: 'flex-end' }}>
              <button className="btn btn-secondary" onClick={() => setCertToRevoke(null)}>
                {_ts('cancel_ea4788')}
              </button>
              <button
                className="btn btn-primary"
                onClick={handleConfirmRevoke}
                style={{ background: 'var(--danger)', borderColor: 'var(--danger)' }}
              >
                {_ts('confirm_revocation_176a5f')}
              </button>
            </div>
          </div>
        </div>
      )}

      {certToDelete && (
        <div
          className="modal-overlay"
          onClick={closeDeleteCertModal}
          style={{ opacity: isDeleteCertVisible ? 1 : 0, transition: 'opacity 200ms ease' }}
        >
          <div
            className="modal-card"
            style={{
              maxWidth: '460px',
              width: '92%',
              transform: isDeleteCertVisible ? 'scale(1) translateY(0)' : 'scale(0.95) translateY(10px)',
              opacity: isDeleteCertVisible ? 1 : 0,
              transition: 'transform 220ms cubic-bezier(0.16, 1, 0.3, 1), opacity 200ms ease',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <h3 style={{ fontSize: '1.1rem', margin: 0, display: 'flex', alignItems: 'center', gap: '8px', color: '#ffffff' }}>
                <Trash2 size={18} />
                Delete Certificate
              </h3>
              <button className="btn-icon" onClick={closeDeleteCertModal} style={{ color: '#ffffff' }}>
                <X size={18} />
              </button>
            </div>
            <div className="modal-body">
              <p style={{ margin: 0, fontSize: '0.94rem', lineHeight: 1.55, wordBreak: 'break-word' }}>
                Are you sure you want to delete certificate <strong>#{certToDelete.id}</strong> for{' '}
                <strong>{certToDelete.learnerName}</strong>?
              </p>
            </div>
            <div className="modal-footer" style={{ gap: '10px', justifyContent: 'flex-end' }}>
              <button className="btn btn-secondary" onClick={closeDeleteCertModal}>
                Cancel
              </button>
              <button
                className="btn btn-danger"
                onClick={() => {
                  deleteCertificate(certToDelete.id);
                  closeDeleteCertModal();
                }}
              >
                Delete Certificate
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
