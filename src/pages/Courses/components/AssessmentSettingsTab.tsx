import React from 'react';
import {
  Clock, Award, Shield, Shuffle, AlertCircle, CheckCircle2,
  Sliders, Layers, Sparkles
} from 'lucide-react';
import { QuizQuestionItem } from '../../../types';
import { useTranslation } from 'react-i18next';

interface Props {
  title: string;
  setTitle: (val: string) => void;
  instructions: string;
  setInstructions: (val: string) => void;
  difficulty: 'easy' | 'medium' | 'hard';
  setDifficulty: (val: 'easy' | 'medium' | 'hard') => void;
  timeLimitMinutes: number;
  setTimeLimitMinutes: (val: number) => void;
  passingPercentage: number;
  setPassingPercentage: (val: number) => void;
  allowedAttempts: number;
  setAllowedAttempts: (val: number) => void;
  negativeMarkingEnabled: boolean;
  setNegativeMarkingEnabled: (val: boolean) => void;
  negativeMarksPerQuestion: number;
  setNegativeMarksPerQuestion: (val: number) => void;
  randomizeQuestions: boolean;
  setRandomizeQuestions: (val: boolean) => void;
  randomQuestionCount: number;
  setRandomQuestionCount: (val: number) => void;
  questions: QuizQuestionItem[];
  onBatchUpdateMarks?: (newMarks: number) => void;
}

export const AssessmentSettingsTab: React.FC<Props> = ({
  title,
  setTitle,
  instructions,
  setInstructions,
  difficulty,
  setDifficulty,
  timeLimitMinutes,
  setTimeLimitMinutes,
  passingPercentage,
  setPassingPercentage,
  allowedAttempts,
  setAllowedAttempts,
  negativeMarkingEnabled,
  setNegativeMarkingEnabled,
  negativeMarksPerQuestion,
  setNegativeMarksPerQuestion,
  randomizeQuestions,
  setRandomizeQuestions,
  randomQuestionCount,
  setRandomQuestionCount,
  questions,
  onBatchUpdateMarks
}) => {
  const { t: _ts } = useTranslation('screens');
  const [batchMarksVal, setBatchMarksVal] = React.useState(5);

  const totalCalculatedMarks = questions.reduce((sum, q) => sum + (q.points || 0), 0);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Parameters Header */}
      <div
        style={{
          padding: '14px 18px',
          background: 'linear-gradient(135deg, rgba(99, 102, 241, 0.08), rgba(59, 130, 246, 0.05))',
          borderRadius: 'var(--radius-md)',
          border: '1px solid var(--border-subtle)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '12px'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <Sliders size={20} color="var(--primary)" />
          <div>
            <div style={{ fontWeight: 700, fontSize: '0.92rem' }}>
              {_ts('assessment_evaluation_rules_scor_2ae567')}
            </div>
            <p className="text-secondary text-xs" style={{ margin: '2px 0 0' }}>
              {_ts('configure_passing_score_criteria_bffdac')}
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '8px' }}>
          <span className="badge badge-primary">
            {questions.length} {_ts('questions_bull_a1beae')} {totalCalculatedMarks} {_ts('total_marks_cda39a')}
          </span>
        </div>
      </div>

      {/* Basic Title & Instructions */}
      <div className="card" style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <h4 style={{ margin: 0, fontSize: '0.92rem', fontWeight: 700 }}>{_ts('general_information_bf1c03')}</h4>

        <div className="form-group" style={{ margin: 0 }}>
          <label className="form-label" style={{ fontWeight: 600, fontSize: '0.82rem' }}>
            {_ts('assessment_title_86e7b2')} <span style={{ color: 'var(--danger)' }}>*</span>
          </label>
          <input
            type="text"
            className="form-input"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={_ts('e_g_module_2_kafka_messaging_ass_11852c')}
          />
        </div>

        <div className="form-group" style={{ margin: 0 }}>
          <label className="form-label" style={{ fontWeight: 600, fontSize: '0.82rem' }}>
            {_ts('instructions_candidate_briefing_9c921a')}
          </label>
          <textarea
            className="form-input"
            rows={2}
            value={instructions}
            onChange={(e) => setInstructions(e.target.value)}
            placeholder={_ts('instructions_for_students_before_022d4b')}
          />
        </div>
      </div>

      {/* Constraints: Timing, Pass %, Attempts */}
      <div className="card" style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <h4 style={{ margin: 0, fontSize: '0.92rem', fontWeight: 700 }}>{_ts('grading_criteria_constraints_94f9fb')}</h4>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '14px' }}>
          <div className="form-group" style={{ margin: 0 }}>
            <label className="form-label" style={{ fontWeight: 600, fontSize: '0.82rem' }}>
              {_ts('target_difficulty_level_340a93')}
            </label>
            <select
              className="form-select"
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value as any)}
            >
              <option value="easy">{_ts('easy_foundational_0c13a6')}</option>
              <option value="medium">{_ts('medium_intermediate_4b9c61')}</option>
              <option value="hard">{_ts('hard_advanced_capstone_e4653f')}</option>
            </select>
          </div>

          <div className="form-group" style={{ margin: 0 }}>
            <label className="form-label" style={{ fontWeight: 600, fontSize: '0.82rem' }}>
              {_ts('time_limit_minutes_7e8551')}
            </label>
            <input
              type="number"
              min="1"
              max="360"
              className="form-input"
              value={timeLimitMinutes}
              onChange={(e) => setTimeLimitMinutes(Math.max(1, parseInt(e.target.value) || 15))}
            />
          </div>

          <div className="form-group" style={{ margin: 0 }}>
            <label className="form-label" style={{ fontWeight: 600, fontSize: '0.82rem' }}>
              {_ts('passing_threshold_b42b5e')}
            </label>
            <input
              type="number"
              min="0"
              max="100"
              className="form-input"
              value={passingPercentage}
              onChange={(e) => setPassingPercentage(Math.min(100, Math.max(0, parseInt(e.target.value) || 0)))}
            />
          </div>

          <div className="form-group" style={{ margin: 0 }}>
            <label className="form-label" style={{ fontWeight: 600, fontSize: '0.82rem' }}>
              {_ts('allowed_attempts_c95a44')}
            </label>
            <select
              className="form-select"
              value={allowedAttempts}
              onChange={(e) => setAllowedAttempts(parseInt(e.target.value))}
            >
              <option value={1}>1 Attempt Only</option>
              <option value={2}>2 Attempts</option>
              <option value={3}>3 Attempts</option>
              <option value={5}>5 Attempts</option>
              <option value={0}>{_ts('unlimited_retakes_f7297c')}</option>
            </select>
          </div>
        </div>

        {/* Quick Batch Marks Tool */}
        {onBatchUpdateMarks && questions.length > 0 && (
          <div
            style={{
              padding: '12px 14px',
              background: 'var(--bg-input)',
              borderRadius: 'var(--radius-md)',
              border: '1px solid var(--border-subtle)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '10px'
            }}
          >
            <div>
              <div style={{ fontWeight: 600, fontSize: '0.82rem' }}>{_ts('batch_normalize_question_marks_2107f1')}</div>
              <div className="text-muted text-xs">{_ts('set_equal_points_to_all_7aba41')} {questions.length} {_ts('questions_in_this_assessment_2bf9a3')}</div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <input
                type="number"
                min="1"
                max="100"
                value={batchMarksVal}
                onChange={(e) => setBatchMarksVal(Math.max(1, parseInt(e.target.value) || 5))}
                style={{ width: '60px', padding: '4px 6px', fontSize: '0.8rem', borderRadius: '4px', border: '1px solid var(--border-subtle)', background: 'var(--bg-surface)' }}
              />
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => onBatchUpdateMarks(batchMarksVal)}
                style={{ fontSize: '0.78rem' }}
              >
                {_ts('apply_to_all_4a5ebb')}{questions.length * batchMarksVal} {_ts('total_0ec16f')}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Advanced Grading Policies: Negative Marking & Randomization */}
      <div className="card" style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <h4 style={{ margin: 0, fontSize: '0.92rem', fontWeight: 700 }}>{_ts('advanced_governance_randomizatio_3eb01a')}</h4>

        {/* Negative Marking */}
        <div
          style={{
            padding: '12px 14px',
            borderRadius: 'var(--radius-md)',
            background: negativeMarkingEnabled ? 'rgba(239, 68, 68, 0.05)' : 'var(--bg-input)',
            border: negativeMarkingEnabled ? '1px solid var(--danger, #ef4444)' : '1px solid var(--border-subtle)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '12px'
          }}
        >
          <div>
            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', margin: 0 }}>
              <input
                type="checkbox"
                checked={negativeMarkingEnabled}
                onChange={(e) => setNegativeMarkingEnabled(e.target.checked)}
                style={{ accentColor: 'var(--danger)', cursor: 'pointer' }}
              />
              <span style={{ fontWeight: 600, fontSize: '0.85rem' }}>{_ts('enable_negative_marking_penalty_22cc71')}</span>
            </label>
            <p className="text-muted text-xs" style={{ margin: '2px 0 0 24px' }}>
              {_ts('deducts_fractional_marks_for_inc_089125')}
            </p>
          </div>

          {negativeMarkingEnabled && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span className="text-xs text-muted">{_ts('penalty_per_wrong_answer_2d785a')}</span>
              <select
                className="form-select"
                value={negativeMarksPerQuestion}
                onChange={(e) => setNegativeMarksPerQuestion(parseFloat(e.target.value))}
                style={{ fontSize: '0.78rem', padding: '4px 8px', width: '130px' }}
              >
                <option value={0.25}>{_ts('0_25_marks_25_e39814')}</option>
                <option value={0.33}>{_ts('0_33_marks_33_f1c3c7')}</option>
                <option value={0.5}>{_ts('0_50_marks_50_5a55bc')}</option>
                <option value={1.0}>{_ts('1_00_mark_full_6b5534')}</option>
              </select>
            </div>
          )}
        </div>

        {/* Question Randomization from Bank / Pool */}
        <div
          style={{
            padding: '12px 14px',
            borderRadius: 'var(--radius-md)',
            background: randomizeQuestions ? 'var(--primary-light, rgba(99, 102, 241, 0.08))' : 'var(--bg-input)',
            border: randomizeQuestions ? '1px solid var(--primary)' : '1px solid var(--border-subtle)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '12px'
          }}
        >
          <div>
            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', margin: 0 }}>
              <input
                type="checkbox"
                checked={randomizeQuestions}
                onChange={(e) => setRandomizeQuestions(e.target.checked)}
                style={{ accentColor: 'var(--primary)', cursor: 'pointer' }}
              />
              <span style={{ fontWeight: 600, fontSize: '0.85rem' }}>{_ts('randomize_shuffle_questions_for__334432')}</span>
            </label>
            <p className="text-muted text-xs" style={{ margin: '2px 0 0 24px' }}>
              {_ts('serves_a_randomized_subset_or_sh_03b9ad')}
            </p>
          </div>

          {randomizeQuestions && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span className="text-xs text-muted">{_ts('subset_question_count_c37db0')}</span>
              <input
                type="number"
                min="1"
                max={Math.max(questions.length, 50)}
                value={randomQuestionCount}
                onChange={(e) => setRandomQuestionCount(Math.max(1, parseInt(e.target.value) || 10))}
                style={{
                  width: '60px',
                  padding: '4px 6px',
                  fontSize: '0.8rem',
                  borderRadius: '4px',
                  border: '1px solid var(--border-subtle)',
                  background: 'var(--bg-surface)'
                }}
              />
              <span className="text-xs text-muted">{_ts('of_8bf885')} {questions.length} {_ts('total_fbb44b')}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
