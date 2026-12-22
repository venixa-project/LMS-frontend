import React, { useState, useEffect } from 'react';
import {
  X, Award, ShieldCheck, CheckCircle2, AlertCircle,
  Sparkles, History, ArrowRight, User
} from 'lucide-react';
import { GAMIFICATION_CONFIG, getRankForPoints } from '../../lib/gamificationConfig';
import { useGamificationStore } from '../../lib/gamificationStore';
import { RankBadge } from './RankBadge';
import { useTranslation } from 'react-i18next';

interface StudentOption {
  id: string;
  name: string;
  email?: string;
}

interface AwardPointsModalProps {
  isOpen: boolean;
  onClose: () => void;
  preselectedStudentId?: string;
  preselectedStudentName?: string;
  authorizedStudents?: StudentOption[];
  awardingRole: 'trainer' | 'admin';
  awardingUserId?: string;
  awardingUserName?: string;
  onAwardSuccess?: (studentId: string, pointsAwarded: number) => void;
}

export const AwardPointsModal: React.FC<AwardPointsModalProps> = ({
  isOpen,
  onClose,
  preselectedStudentId,
  preselectedStudentName,
  authorizedStudents = [],
  awardingRole,
  awardingUserId = 'staff-01',
  awardingUserName = 'Authorized Faculty',
  onAwardSuccess,
}) => {
  const { t: _ts } = useTranslation('screens');
  const { profiles, awardAcademicPoints } = useGamificationStore();

  const [studentId, setStudentId] = useState(preselectedStudentId || '');
  const [points, setPoints] = useState<number>(25);
  const [reason, setReason] = useState<string>(GAMIFICATION_CONFIG.academicReasons[0]);
  const [note, setNote] = useState<string>('');
  const [stage, setStage] = useState<'edit' | 'confirm' | 'success'>('edit');
  const [error, setError] = useState<string>('');
  const [awardedResult, setAwardedResult] = useState<{
    newPoints: number;
    newRank: string;
    rankChanged: boolean;
  } | null>(null);

  // Synchronize student ID on modal open
  useEffect(() => {
    if (isOpen) {
      const initialId = preselectedStudentId || (authorizedStudents.length > 0 ? authorizedStudents[0].id : 'u-007');
      setStudentId(initialId);
      setPoints(25);
      setReason(GAMIFICATION_CONFIG.academicReasons[0]);
      setNote('');
      setStage('edit');
      setError('');
      setAwardedResult(null);
    }
  }, [isOpen, preselectedStudentId, authorizedStudents]);

  if (!isOpen) return null;

  // Selected student profile info from store
  const targetProfile = profiles[studentId] || {
    totalPoints: 0,
    currentRank: 'bronze',
    events: [],
  };

  const currentRankTier = getRankForPoints(targetProfile.totalPoints);
  const projectedPoints = targetProfile.totalPoints + (points > 0 ? points : 0);
  const projectedRankTier = getRankForPoints(projectedPoints);

  const selectedStudentObj = authorizedStudents.find((s) => s.id === studentId);
  const displayName = preselectedStudentName || selectedStudentObj?.name || `Student (${studentId})`;

  const quickPoints = [10, 25, 50, 100];

  const handleProceedToConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!studentId) {
      setError('Please select a student.');
      return;
    }
    if (!points || points <= 0) {
      setError('Points must be a positive integer greater than 0.');
      return;
    }
    if (!reason) {
      setError('Please choose an academic reason.');
      return;
    }
    setError('');
    setStage('confirm');
  };

  const handleConfirmAward = () => {
    const result = awardAcademicPoints({
      studentId,
      points,
      reason,
      awardingRole,
      awardingUserId,
      awardingUserName,
      note: note.trim() || undefined,
    });

    setAwardedResult({
      newPoints: result.newPoints,
      newRank: result.currentRank,
      rankChanged: result.rankChanged,
    });
    setStage('success');

    if (onAwardSuccess) {
      onAwardSuccess(studentId, points);
    }
  };

  return (
    <div
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        background: 'rgba(10, 15, 30, 0.85)',
        backdropFilter: 'blur(8px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 1000,
        padding: '20px',
      }}
    >
      <div
        className="card"
        style={{
          width: '100%',
          maxWidth: '560px',
          background: 'linear-gradient(135deg, rgba(15, 23, 42, 0.98) 0%, rgba(30, 27, 75, 0.95) 100%)',
          border: '1.5px solid rgba(129, 140, 248, 0.35)',
          borderRadius: '24px',
          padding: '28px',
          boxShadow: '0 20px 50px rgba(0, 0, 0, 0.6), 0 0 30px rgba(99, 102, 241, 0.2)',
          position: 'relative',
        }}
      >
        {/* Close Button */}
        <button
          onClick={onClose}
          style={{
            position: 'absolute',
            top: '20px',
            right: '20px',
            background: 'rgba(255, 255, 255, 0.08)',
            border: 'none',
            borderRadius: '50%',
            width: '32px',
            height: '32px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            color: 'var(--text-secondary, #cbd5e1)',
          }}
        >
          <X size={18} />
        </button>

        {/* Modal Header */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '20px' }}>
          <div
            style={{
              width: '44px',
              height: '44px',
              borderRadius: '14px',
              background: awardingRole === 'admin' ? 'rgba(245, 158, 11, 0.15)' : 'rgba(99, 102, 241, 0.18)',
              border: awardingRole === 'admin' ? '1px solid rgba(245, 158, 11, 0.35)' : '1px solid rgba(129, 140, 248, 0.35)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: awardingRole === 'admin' ? '#ffd700' : '#818cf8',
            }}
          >
            <Award size={24} />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <h3 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 800, color: '#fff' }}>
                {_ts('award_learning_points_d9cd2e')}
              </h3>
              <span
                style={{
                  fontSize: '0.65rem',
                  fontWeight: 800,
                  textTransform: 'uppercase',
                  padding: '2px 8px',
                  borderRadius: '999px',
                  background: awardingRole === 'admin' ? 'rgba(245, 158, 11, 0.15)' : 'rgba(99, 102, 241, 0.15)',
                  color: awardingRole === 'admin' ? '#ffd700' : '#818cf8',
                  border: awardingRole === 'admin' ? '1px solid rgba(245, 158, 11, 0.3)' : '1px solid rgba(129, 140, 248, 0.3)',
                }}
              >
                {awardingRole === 'admin' ? _ts('admin_action_e1f16e') : _ts('trainer_action_901c70')}
              </span>
            </div>
            <p style={{ margin: '2px 0 0 0', fontSize: '0.8rem', color: 'var(--text-muted, #94a3b8)' }}>
              {_ts('official_academic_points_directl_38531d')}
            </p>
          </div>
        </div>

        {/* STAGE 1: EDIT FORM */}
        {stage === 'edit' && (
          <form onSubmit={handleProceedToConfirm}>
            {/* Student Selector */}
            <div style={{ marginBottom: '16px' }}>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-secondary, #cbd5e1)', marginBottom: '6px' }}>
                {_ts('recipient_student_f5b6a7')}
              </label>
              {authorizedStudents.length > 0 && !preselectedStudentId ? (
                <select
                  value={studentId}
                  onChange={(e) => setStudentId(e.target.value)}
                  className="input"
                  style={{
                    width: '100%',
                    background: 'rgba(15, 23, 42, 0.8)',
                    borderColor: 'rgba(129, 140, 248, 0.25)',
                    color: '#fff',
                    borderRadius: '10px',
                    padding: '10px 14px',
                  }}
                >
                  {authorizedStudents.map((s) => (
                    <option key={s.id} value={s.id} style={{ background: '#0f172a' }}>
                      {s.name} ({s.email || s.id})
                    </option>
                  ))}
                </select>
              ) : (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    background: 'rgba(15, 23, 42, 0.7)',
                    border: '1px solid rgba(129, 140, 248, 0.2)',
                    borderRadius: '12px',
                    padding: '10px 14px',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <div
                      style={{
                        width: '32px',
                        height: '32px',
                        borderRadius: '50%',
                        background: 'rgba(99, 102, 241, 0.2)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: '#818cf8',
                      }}
                    >
                      <User size={16} />
                    </div>
                    <div>
                      <div style={{ fontSize: '0.9rem', fontWeight: 700, color: '#fff' }}>
                        {displayName}
                      </div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-muted, #94a3b8)' }}>
                        {_ts('id_e0f0b0')} {studentId}
                      </div>
                    </div>
                  </div>

                  {/* Current points & rank preview */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <RankBadge tier={currentRankTier} size="xs" />
                    <span style={{ fontSize: '0.8rem', fontWeight: 800, color: currentRankTier.color }}>
                      {targetProfile.totalPoints.toLocaleString()} {_ts('xp_9b57db')}
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* Points Input & Quick Presets */}
            <div style={{ marginBottom: '16px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                <label style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-secondary, #cbd5e1)' }}>
                  {_ts('points_to_award_098f14')}
                </label>
                <span style={{ fontSize: '0.72rem', color: '#10b981', fontWeight: 600 }}>
                  {_ts('projected_44c027')} {projectedPoints.toLocaleString()} {_ts('xp_ea2342')}{projectedRankTier.name})
                </span>
              </div>

              <div style={{ display: 'flex', gap: '8px', marginBottom: '8px' }}>
                {quickPoints.map((val) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setPoints(val)}
                    style={{
                      flex: 1,
                      padding: '8px 0',
                      background: points === val ? 'rgba(99, 102, 241, 0.3)' : 'rgba(255, 255, 255, 0.05)',
                      border: points === val ? '1.5px solid #818cf8' : '1px solid rgba(255, 255, 255, 0.1)',
                      color: points === val ? '#fff' : 'var(--text-secondary, #cbd5e1)',
                      borderRadius: '8px',
                      fontSize: '0.82rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                      transition: 'all 0.2s ease',
                    }}
                  >
                    +{val} {_ts('pts_8c9a70')}
                  </button>
                ))}
              </div>

              <input
                type="number"
                min="1"
                max="5000"
                value={points || ''}
                onChange={(e) => setPoints(Math.max(1, parseInt(e.target.value) || 0))}
                className="input"
                style={{
                  width: '100%',
                  background: 'rgba(15, 23, 42, 0.8)',
                  borderColor: 'rgba(129, 140, 248, 0.25)',
                  color: '#fff',
                  borderRadius: '10px',
                  padding: '10px 14px',
                  fontSize: '0.95rem',
                  fontWeight: 700,
                }}
                placeholder={_ts('enter_custom_points_amount_d2bae2')}
              />
            </div>

            {/* Academic Reason Selector */}
            <div style={{ marginBottom: '16px' }}>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-secondary, #cbd5e1)', marginBottom: '6px' }}>
                {_ts('academic_reason_recognition_cba806')}
              </label>
              <select
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="input"
                style={{
                  width: '100%',
                  background: 'rgba(15, 23, 42, 0.8)',
                  borderColor: 'rgba(129, 140, 248, 0.25)',
                  color: '#fff',
                  borderRadius: '10px',
                  padding: '10px 14px',
                }}
              >
                {GAMIFICATION_CONFIG.academicReasons.map((r) => (
                  <option key={r} value={r} style={{ background: '#0f172a' }}>
                    {r}
                  </option>
                ))}
              </select>
            </div>

            {/* Optional Note */}
            <div style={{ marginBottom: '20px' }}>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-secondary, #cbd5e1)', marginBottom: '6px' }}>
                {_ts('faculty_note_details_f5903d')} <span style={{ color: 'var(--text-muted)' }}>{_ts('optional_d9e6f3')}</span>
              </label>
              <textarea
                value={note}
                onChange={(e) => setNote(e.target.value)}
                rows={2}
                placeholder={_ts('e_g_demonstrated_exceptional_lea_b54f28')}
                className="input"
                style={{
                  width: '100%',
                  background: 'rgba(15, 23, 42, 0.8)',
                  borderColor: 'rgba(129, 140, 248, 0.25)',
                  color: '#fff',
                  borderRadius: '10px',
                  padding: '10px 14px',
                  fontSize: '0.85rem',
                  resize: 'none',
                }}
              />
            </div>

            {error && (
              <div
                style={{
                  padding: '8px 12px',
                  background: 'rgba(239, 68, 68, 0.15)',
                  border: '1px solid rgba(239, 68, 68, 0.35)',
                  borderRadius: '8px',
                  color: '#f87171',
                  fontSize: '0.78rem',
                  marginBottom: '16px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                }}
              >
                <AlertCircle size={14} />
                {error}
              </div>
            )}

            {/* Actions */}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button
                type="button"
                onClick={onClose}
                className="btn btn-secondary"
                style={{ borderRadius: '10px', padding: '10px 18px' }}
              >
                {_ts('cancel_ea4788')}
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                style={{
                  borderRadius: '10px',
                  padding: '10px 22px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  fontWeight: 700,
                }}
              >
                {_ts('review_confirm_4eec24')} <ArrowRight size={15} />
              </button>
            </div>
          </form>
        )}

        {/* STAGE 2: REVIEW & CONFIRM */}
        {stage === 'confirm' && (
          <div>
            <div
              style={{
                background: 'rgba(15, 23, 42, 0.7)',
                border: '1px solid rgba(129, 140, 248, 0.25)',
                borderRadius: '16px',
                padding: '20px',
                marginBottom: '20px',
              }}
            >
              <h4 style={{ margin: '0 0 14px 0', fontSize: '0.95rem', fontWeight: 800, color: '#fff' }}>
                {_ts('award_summary_38adb6')}
              </h4>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', fontSize: '0.82rem' }}>
                <div>
                  <span style={{ color: 'var(--text-muted, #94a3b8)', display: 'block', fontSize: '0.72rem' }}>
                    {_ts('student_d0c872')}
                  </span>
                  <strong style={{ color: '#fff' }}>{displayName}</strong>
                </div>

                <div>
                  <span style={{ color: 'var(--text-muted, #94a3b8)', display: 'block', fontSize: '0.72rem' }}>
                    {_ts('points_to_award_2d0482')}
                  </span>
                  <strong style={{ color: '#ffd700', fontSize: '1.05rem' }}>+{points} {_ts('learning_points_fd432d')}</strong>
                </div>

                <div>
                  <span style={{ color: 'var(--text-muted, #94a3b8)', display: 'block', fontSize: '0.72rem' }}>
                    {_ts('reason_36eddf')}
                  </span>
                  <span style={{ color: 'var(--text-secondary, #cbd5e1)' }}>{reason}</span>
                </div>

                <div>
                  <span style={{ color: 'var(--text-muted, #94a3b8)', display: 'block', fontSize: '0.72rem' }}>
                    {_ts('awarding_authority_eba848')}
                  </span>
                  <span style={{ color: '#818cf8', fontWeight: 700 }}>
                    {awardingUserName} ({awardingRole.toUpperCase()})
                  </span>
                </div>

                {note && (
                  <div style={{ gridColumn: 'span 2' }}>
                    <span style={{ color: 'var(--text-muted, #94a3b8)', display: 'block', fontSize: '0.72rem' }}>
                      {_ts('note_10de4b')}
                    </span>
                    <span style={{ color: 'var(--text-secondary, #cbd5e1)', fontStyle: 'italic' }}>
                      "{note}"
                    </span>
                  </div>
                )}
              </div>

              {/* Projected Rank Impact */}
              <div
                style={{
                  marginTop: '16px',
                  paddingTop: '14px',
                  borderTop: '1px solid rgba(255, 255, 255, 0.08)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}
              >
                <div>
                  <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{_ts('current_rank_7b8652')}</span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <RankBadge tier={currentRankTier} size="xs" />
                    <span style={{ fontSize: '0.85rem', fontWeight: 700, color: currentRankTier.color }}>
                      {currentRankTier.name} ({targetProfile.totalPoints} {_ts('pts_7c4cea')}
                    </span>
                  </div>
                </div>

                <ArrowRight size={16} color="var(--text-muted)" />

                <div style={{ textAlign: 'right' }}>
                  <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{_ts('new_projected_45a5aa')}</span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <RankBadge tier={projectedRankTier} size="xs" />
                    <span style={{ fontSize: '0.85rem', fontWeight: 700, color: projectedRankTier.color }}>
                      {projectedRankTier.name} ({projectedPoints} {_ts('pts_7c4cea')}
                    </span>
                  </div>
                </div>
              </div>

              {projectedRankTier.id !== currentRankTier.id && (
                <div
                  style={{
                    marginTop: '12px',
                    padding: '8px 12px',
                    borderRadius: '8px',
                    background: 'rgba(245, 158, 11, 0.15)',
                    border: '1px solid rgba(245, 158, 11, 0.35)',
                    color: '#ffd700',
                    fontSize: '0.75rem',
                    fontWeight: 700,
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                  }}
                >
                  <Sparkles size={14} />
                  {_ts('awarding_these_points_will_promo_f820f6')} {displayName} {_ts('from_d98a07')} {currentRankTier.name} {_ts('to_01b6e2')} {projectedRankTier.name}!
                </div>
              )}
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button
                type="button"
                onClick={() => setStage('edit')}
                className="btn btn-secondary"
                style={{ borderRadius: '10px', padding: '10px 18px' }}
              >
                {_ts('back_to_edit_d8d444')}
              </button>
              <button
                type="button"
                onClick={handleConfirmAward}
                className="btn btn-primary"
                style={{
                  borderRadius: '10px',
                  padding: '10px 24px',
                  background: 'linear-gradient(135deg, #4f46e5 0%, #7c3aed 100%)',
                  fontWeight: 800,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                }}
              >
                <CheckCircle2 size={16} /> {_ts('confirm_record_award_17c59b')}
              </button>
            </div>
          </div>
        )}

        {/* STAGE 3: SUCCESS STATE */}
        {stage === 'success' && awardedResult && (
          <div style={{ textAlign: 'center', padding: '10px 0' }}>
            <div
              style={{
                width: '60px',
                height: '60px',
                borderRadius: '50%',
                background: 'rgba(16, 185, 129, 0.15)',
                border: '2px solid #10b981',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                margin: '0 auto 16px auto',
                color: '#10b981',
              }}
            >
              <CheckCircle2 size={32} />
            </div>

            <h3 style={{ margin: '0 0 6px 0', fontSize: '1.25rem', fontWeight: 800, color: '#fff' }}>
              {_ts('points_successfully_awarded_e08374')}
            </h3>
            <p style={{ margin: '0 0 20px 0', fontSize: '0.85rem', color: 'var(--text-secondary, #cbd5e1)' }}>
              +{points} {_ts('learning_points_have_been_record_b0e308')} {displayName}{_ts('s_official_record_b994ec')}
            </p>

            <div
              style={{
                background: 'rgba(15, 23, 42, 0.7)',
                borderRadius: '14px',
                padding: '14px',
                maxWidth: '360px',
                margin: '0 auto 24px auto',
                border: '1px solid rgba(255, 255, 255, 0.08)',
              }}
            >
              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{_ts('updated_scholar_standing_e47fba')}</div>
              <div style={{ fontSize: '1.4rem', fontWeight: 900, color: '#ffd700', margin: '4px 0' }}>
                {awardedResult.newPoints.toLocaleString()} {_ts('total_xp_a43252')}
              </div>
              <div style={{ fontSize: '0.82rem', color: '#818cf8', fontWeight: 700 }}>
                {_ts('current_rank_00ab2d')} {awardedResult.newRank.toUpperCase()}
              </div>
            </div>

            <button
              onClick={onClose}
              className="btn btn-primary"
              style={{ borderRadius: '12px', padding: '10px 30px', fontWeight: 800 }}
            >
              {_ts('done_f92965')}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
