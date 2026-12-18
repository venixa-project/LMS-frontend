import React from 'react';
import { Award, Sparkles, Clock, CheckCircle2, Trash2, Edit2, Plus, Shield } from 'lucide-react';
import { QuizAssessmentConfig } from '../../../types';
import { useTranslation } from 'react-i18next';

interface Props {
  assessment?: QuizAssessmentConfig;
  courseTitle: string;
  onConfigure: () => void;
  onRemove: () => void;
}

export const FinalAssessmentCard: React.FC<Props> = ({
  assessment,
  courseTitle,
  onConfigure,
  onRemove,
}) => {
  const { t: _ts } = useTranslation('screens');
  return (
    <div
      style={{
        marginTop: '28px',
        padding: '20px 24px',
        borderRadius: 'var(--radius-lg)',
        background: 'linear-gradient(135deg, rgba(99, 102, 241, 0.08), rgba(239, 68, 68, 0.04))',
        border: '1.5px solid var(--border-subtle)',
        borderLeft: '4px solid var(--primary)',
        boxShadow: 'var(--shadow-sm)',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '12px',
          marginBottom: '12px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <span
            style={{
              width: '40px',
              height: '40px',
              borderRadius: '10px',
              background: 'var(--primary-light, rgba(99, 102, 241, 0.15))',
              color: 'var(--primary)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <Award size={22} />
          </span>

          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <h3 style={{ fontSize: '1.1rem', margin: 0, fontWeight: 800 }}>
                {_ts('section_c_final_course_assessmen_f2e625')}
              </h3>
              <span className="badge badge-primary" style={{ fontSize: '0.72rem' }}>
                {_ts('course_wide_capstone_79a383')}
              </span>
              {assessment && (
                <span className="badge badge-success" style={{ fontSize: '0.72rem', display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                  <CheckCircle2 size={11} /> {_ts('configured_ready_6a8a53')}
                </span>
              )}
            </div>
            <p className="text-secondary text-xs" style={{ margin: '3px 0 0' }}>
              {_ts('a_comprehensive_final_examinatio_e0b279')}
            </p>
          </div>
        </div>

        <div>
          {assessment ? (
            <div style={{ display: 'flex', gap: '8px' }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={onConfigure}
                style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.8rem' }}
              >
                <Edit2 size={13} /> {_ts('edit_final_assessment_559409')}
              </button>
              <button
                type="button"
                className="btn-icon"
                onClick={onRemove}
                title={_ts('remove_final_assessment_d91113')}
                style={{ color: 'var(--danger)', padding: '6px' }}
              >
                <Trash2 size={15} />
              </button>
            </div>
          ) : (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={onConfigure}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                fontWeight: 700,
                fontSize: '0.82rem',
                padding: '8px 16px',
              }}
            >
              <Sparkles size={14} /> {_ts('configure_final_assessment_ai_or_6c008c')}
            </button>
          )}
        </div>
      </div>

      {assessment ? (
        <div
          style={{
            background: 'var(--bg-card)',
            borderRadius: 'var(--radius-md)',
            padding: '14px 18px',
            border: '1px solid var(--border-subtle)',
            marginTop: '12px',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '10px' }}>
            <div>
              <div style={{ fontWeight: 700, fontSize: '0.95rem' }}>{assessment.title}</div>
              {assessment.description && (
                <p className="text-secondary text-xs" style={{ margin: '3px 0 8px' }}>
                  {assessment.description}
                </p>
              )}
            </div>

            <span className="badge badge-secondary" style={{ textTransform: 'capitalize', fontSize: '0.72rem' }}>
              {_ts('difficulty_3abaf5')} {assessment.difficulty}
            </span>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))',
              gap: '12px',
              fontSize: '0.82rem',
              marginTop: '6px',
              borderTop: '1px solid var(--border-subtle)',
              paddingTop: '10px',
            }}
          >
            <div>
              <span className="text-muted text-xs">{_ts('questions_80280a')}</span>
              <div style={{ fontWeight: 700 }}>{assessment?.questions?.length || 0} {_ts('items_9dea40')}</div>
            </div>
            <div>
              <span className="text-muted text-xs">{_ts('total_marks_7f38ee')}</span>
              <div style={{ fontWeight: 700, color: 'var(--primary)' }}>{assessment.totalMarks} {_ts('points_75dd5f')}</div>
            </div>
            <div>
              <span className="text-muted text-xs">{_ts('passing_requirement_fb0dcc')}</span>
              <div style={{ fontWeight: 700, color: 'var(--success)' }}>{assessment.passingPercentage}{_ts('minimum_176384')}</div>
            </div>
            <div>
              <span className="text-muted text-xs">{_ts('time_limit_87e054')}</span>
              <div style={{ fontWeight: 700 }}>{assessment.timeLimitMinutes} {_ts('minutes_f670ea')}</div>
            </div>
            <div>
              <span className="text-muted text-xs">{_ts('max_attempts_7e860a')}</span>
              <div style={{ fontWeight: 700 }}>
                {assessment.allowedAttempts === 0 ? _ts('unlimited_545f6c') : `${assessment.allowedAttempts} Allowed`}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div
          style={{
            background: 'rgba(255, 255, 255, 0.02)',
            border: '1px dashed var(--border-subtle)',
            borderRadius: 'var(--radius-md)',
            padding: '12px 16px',
            fontSize: '0.82rem',
            color: 'var(--text-muted)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '8px',
          }}
        >
          <span>
            {_ts('no_final_course_assessment_confi_54f61d')}
          </span>
          <span style={{ fontSize: '0.75rem', color: 'var(--primary)', fontWeight: 600 }}>
            {_ts('supports_ai_questions_synthesize_981b4f')}
          </span>
        </div>
      )}
    </div>
  );
};
