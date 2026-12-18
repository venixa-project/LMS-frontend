import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Course } from '../types';
import { useCourseStore } from '../lib/courseStore';
import {
  X, Copy, Check, Link2, ExternalLink, ShieldCheck,
  AlertCircle, Calendar, Users, Sliders, ToggleLeft, ToggleRight,
  BookOpen, Sparkles
} from 'lucide-react';
import { useTranslation } from 'react-i18next';

interface Props {
  course: Course | null;
  isOpen: boolean;
  onClose: () => void;
}

export const ShareCourseModal: React.FC<Props> = ({ course, isOpen, onClose }) => {
  const { t: _ts } = useTranslation('screens');
  const { updateCourseShareSettings } = useCourseStore();
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState(false);

  // Link configuration state initialized from course
  const [linkActive, setLinkActive] = useState<boolean>(course?.shareableLinkEnabled ?? true);
  const [deadline, setDeadline] = useState<string>(course?.enrollmentDeadline || '');
  const [capacity, setCapacity] = useState<number>(course?.enrollmentCapacity || 100);
  const [requiresApproval, setRequiresApproval] = useState<boolean>(course?.enrollmentApprovalRequired ?? false);
  const [savedSettingsNotice, setSavedSettingsNotice] = useState(false);

  useEffect(() => {
    if (course) {
      setLinkActive(course.shareableLinkEnabled ?? true);
      setDeadline(course.enrollmentDeadline || '');
      setCapacity(course.enrollmentCapacity || 100);
      setRequiresApproval(course.enrollmentApprovalRequired ?? false);
    }
  }, [course]);

  if (!isOpen || !course) return null;

  const isPublished = course.status === 'published';
  // Canonical shareable URL matching the LMS route convention
  const shareableUrl = `${window.location.origin}/course/${course.id}`;

  const handleCopyLink = async () => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(shareableUrl);
      } else {
        // Fallback for non-secure contexts
        const textarea = document.createElement('textarea');
        textarea.value = shareableUrl;
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
      }
      setCopied(true);
      setCopyError(false);
      setTimeout(() => setCopied(false), 3000);
    } catch (err) {
      setCopyError(true);
      setTimeout(() => setCopyError(false), 3000);
    }
  };

  const handleSaveSettings = () => {
    updateCourseShareSettings(course.id, {
      shareableLinkEnabled: linkActive,
      enrollmentDeadline: deadline || undefined,
      enrollmentCapacity: capacity,
      enrollmentApprovalRequired: requiresApproval,
    });
    setSavedSettingsNotice(true);
    setTimeout(() => setSavedSettingsNotice(false), 3000);
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal-card"
        style={{ maxWidth: '600px', width: '92%' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div
              style={{
                width: '38px',
                height: '38px',
                borderRadius: '10px',
                background: 'rgba(255, 255, 255, 0.2)',
                color: '#FFFFFF',
                border: '1px solid rgba(255, 255, 255, 0.35)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Link2 size={18} />
            </div>
            <div>
              <h3 style={{ fontSize: '1.15rem', margin: 0, fontWeight: 800, color: '#FFFFFF' }}>
                {_ts('share_course_student_enrollment_90c060')}
              </h3>
              <p style={{ margin: '2px 0 0 0', fontSize: '0.78rem', color: 'rgba(255, 255, 255, 0.85)' }}>
                {_ts('generate_official_shareable_link_b19016')}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            style={{
              padding: '6px',
              borderRadius: '8px',
              color: '#FFFFFF',
              background: 'rgba(255, 255, 255, 0.12)',
              border: 'none',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              transition: 'all 0.15s ease'
            }}
            aria-label={_ts('close_modal_a20715')}
          >
            <X size={18} />
          </button>
        </div>

        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
          {/* Publication Status Notice */}
          {!isPublished ? (
            <div
              style={{
                background: 'var(--warning-bg)',
                border: '1px solid var(--warning-border)',
                color: 'var(--warning)',
                padding: '12px 16px',
                borderRadius: 'var(--radius-md)',
                display: 'flex',
                alignItems: 'flex-start',
                gap: '10px',
                fontSize: '0.85rem',
              }}
            >
              <AlertCircle size={18} style={{ flexShrink: 0, marginTop: '2px' }} />
              <div>
                <strong>{_ts('course_is_currently_in_345b7a')} {course.status} state.</strong>
                <p style={{ margin: '4px 0 0 0', fontSize: '0.8rem' }}>
                  {_ts('only_published_courses_allow_pub_2f14e0')}
                </p>
              </div>
            </div>
          ) : (
            <div
              style={{
                background: 'rgba(16, 185, 129, 0.1)',
                border: '1px solid var(--success-border)',
                color: 'var(--text-main)',
                padding: '10px 14px',
                borderRadius: 'var(--radius-md)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '10px',
                fontSize: '0.825rem',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <ShieldCheck size={16} color="var(--success)" />
                <span>
                  <strong>{_ts('published_enrollment_eligible_e3ac4b')}</strong> {_ts('link_is_ready_to_share_with_stud_5b6c2b')}
                </span>
              </div>
              <span className="badge badge-active" style={{ fontSize: '0.7rem' }}>{_ts('active_4d3d76')}</span>
            </div>
          )}

          {/* Course Summary Card */}
          <div
            style={{
              background: 'var(--bg-input)',
              border: '1px solid var(--border-subtle)',
              borderRadius: 'var(--radius-md)',
              padding: '12px 16px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '4px' }}>
              <span style={{ fontWeight: 700, fontSize: '0.95rem' }}>{course.title}</span>
              <span className="badge badge-primary">{course.category}</span>
            </div>
            <p className="text-muted text-xs" style={{ margin: 0 }}>
              {_ts('id_e0f0b0')} <code>{course.id}</code> {_ts('bull_duration_355dc9')} {course.durationHours || 40} {_ts('hrs_bull_level_c1bf72')} {course.level || 'Intermediate'}
            </p>
          </div>

          {/* Shareable Link Box */}
          <div>
            <label className="form-label" style={{ fontSize: '0.8rem', marginBottom: '6px' }}>
              {_ts('official_shareable_enrollment_ur_deddce')}
            </label>
            <div style={{ display: 'flex', gap: '8px' }}>
              <input
                type="text"
                readOnly
                value={shareableUrl}
                className="form-input"
                style={{
                  fontFamily: 'var(--font-mono)',
                  fontSize: '0.825rem',
                  background: 'var(--bg-card)',
                  color: 'var(--primary)',
                  fontWeight: 600,
                }}
                onClick={(e) => (e.target as HTMLInputElement).select()}
              />
              <button
                type="button"
                className={`btn ${copied ? 'btn-success' : 'btn-primary'}`}
                onClick={handleCopyLink}
                style={{
                  minWidth: '125px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                  boxShadow: copied ? 'none' : '0 2px 8px var(--primary-light)',
                }}
              >
                {copied ? (
                  <>
                    <Check size={15} /> {_ts('copied_6d6db5')}
                  </>
                ) : (
                  <>
                    <Copy size={15} /> {_ts('copy_link_78fc13')}
                  </>
                )}
              </button>
            </div>
            {copyError && (
              <span className="form-error" style={{ marginTop: '4px' }}>
                {_ts('failed_to_copy_to_clipboard_plea_f6b711')}
              </span>
            )}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '6px' }}>
              <span className="text-muted text-xs">
                {_ts('students_opening_this_link_will__ea8920')}
              </span>
              <a
                href={`/course/${course.id}`}
                target="_blank"
                rel="noreferrer"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                  fontSize: '0.75rem',
                  color: 'var(--primary)',
                  fontWeight: 600,
                }}
              >
                <ExternalLink size={12} /> {_ts('test_public_view_c1ea68')}
              </a>
            </div>
          </div>

          {/* Configuration Settings Accordion / Box (Requirement A.8) */}
          <div
            style={{
              background: 'var(--bg-card)',
              border: '1px solid var(--border-subtle)',
              borderRadius: 'var(--radius-md)',
              padding: '16px',
              display: 'flex',
              flexDirection: 'column',
              gap: '14px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Sliders size={16} color="var(--primary)" />
                <span style={{ fontWeight: 700, fontSize: '0.875rem' }}>
                  {_ts('enrollment_access_rules_capacity_c6536d')}
                </span>
              </div>
              <span className="text-muted text-xs">{_ts('admin_controls_41e280')}</span>
            </div>

            {/* Toggle Link Active / Deactivate */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '10px 12px',
                borderRadius: 'var(--radius-sm)',
                background: 'var(--bg-surface)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <div>
                <div style={{ fontWeight: 600, fontSize: '0.85rem' }}>
                  {_ts('link_sharing_active_ce5c6f')}
                </div>
                <div className="text-muted text-xs">
                  {linkActive
                    ? _ts('anyone_with_the_link_can_view_an_81fe71')
                    : _ts('link_is_currently_deactivated_vi_c10402')}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setLinkActive(!linkActive)}
                style={{
                  background: 'none',
                  border: 'none',
                  cursor: 'pointer',
                  color: linkActive ? 'var(--success)' : 'var(--text-muted)',
                  display: 'flex',
                  alignItems: 'center',
                }}
                title={linkActive ? _ts('click_to_deactivate_link_a50aae') : _ts('click_to_activate_link_b0b1ef')}
              >
                {linkActive ? <ToggleRight size={32} /> : <ToggleLeft size={32} />}
              </button>
            </div>

            {/* Controls Grid */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
              <div>
                <label className="form-label" style={{ fontSize: '0.75rem' }}>
                  <Calendar size={13} /> {_ts('enrollment_deadline_bfa5c8')}
                </label>
                <input
                  type="date"
                  className="form-input"
                  value={deadline}
                  onChange={(e) => setDeadline(e.target.value)}
                  style={{ fontSize: '0.825rem' }}
                />
              </div>

              <div>
                <label className="form-label" style={{ fontSize: '0.75rem' }}>
                  <Users size={13} /> {_ts('max_seat_capacity_6755da')}
                </label>
                <input
                  type="number"
                  min="1"
                  max="1000"
                  className="form-input"
                  value={capacity}
                  onChange={(e) => setCapacity(parseInt(e.target.value, 10) || 50)}
                  style={{ fontSize: '0.825rem' }}
                />
              </div>
            </div>

            {/* Approval Mode Toggle */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '8px 12px',
                borderRadius: 'var(--radius-sm)',
                background: 'var(--bg-surface)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <div>
                <div style={{ fontWeight: 600, fontSize: '0.825rem' }}>
                  {_ts('require_admin_approval_79428e')}
                </div>
                <div className="text-muted text-xs">
                  {requiresApproval
                    ? _ts('students_submit_a_request_to_joi_8ec991')
                    : _ts('instant_automatic_enrollment_upo_608246')}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setRequiresApproval(!requiresApproval)}
                style={{
                  background: 'none',
                  border: 'none',
                  cursor: 'pointer',
                  color: requiresApproval ? 'var(--primary)' : 'var(--text-muted)',
                  display: 'flex',
                  alignItems: 'center',
                }}
              >
                {requiresApproval ? <ToggleRight size={28} /> : <ToggleLeft size={28} />}
              </button>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: '10px' }}>
              {savedSettingsNotice && (
                <span style={{ color: 'var(--success)', fontSize: '0.75rem', fontWeight: 600 }}>
                  {_ts('settings_saved_0fcf85')}
                </span>
              )}
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={handleSaveSettings}
              >
                {_ts('update_access_rules_3e29ef')}
              </button>
            </div>
          </div>
        </div>

        <div className="modal-footer" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
          <Link
            to={`/courses/${course.id}/share`}
            onClick={onClose}
            className="btn btn-secondary btn-sm"
            style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--primary)', borderColor: 'var(--primary)' }}
          >
            {_ts('open_dedicated_recipient_notific_f8d5db')}
          </Link>
          <button className="btn btn-primary btn-sm" onClick={onClose}>
            {_ts('done_f92965')}
          </button>
        </div>
      </div>
    </div>
  );
};
