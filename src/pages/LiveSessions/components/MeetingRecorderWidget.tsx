import React from 'react';
import {
  Radio, Square, Pause, Play, UploadCloud, AlertCircle, X,
  Video, CheckCircle2, Loader2, Sparkles, Volume2, VolumeX
} from 'lucide-react';
import { RecorderState } from '../../../lib/useScreenRecorder';
import { useTranslation } from 'react-i18next';

interface Props {
  state: RecorderState;
  onPause: () => void;
  onResume: () => void;
  onStop: () => void;
  onCancel: () => void;
}

export const MeetingRecorderWidget: React.FC<Props> = ({
  state,
  onPause,
  onResume,
  onStop,
  onCancel,
}) => {
  const { t: _ts } = useTranslation('screens');
  if (!state.isRecording && !state.isUploading) return null;

  const formatDuration = (totalSeconds: number) => {
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const handleStopClick = () => {
    if (state.duration < 10) {
      const ok = window.confirm(
        `Notice: Your recording is only ${state.duration} second(s) long.\n\nIf you were still in the Google Meet lobby ("Getting ready..."), saving now will only record that preview screen.\n\nDo you want to save this short recording anyway? Click Cancel to keep recording.`
      );
      if (!ok) return;
    }
    onStop();
  };

  return (
    <div
      style={{
        position: 'fixed',
        bottom: '24px',
        right: '24px',
        zIndex: 9999,
        background: '#0f172a',
        border: '1.5px solid rgba(239, 68, 68, 0.4)',
        boxShadow: '0 20px 40px rgba(0, 0, 0, 0.6), 0 0 25px rgba(239, 68, 68, 0.25)',
        borderRadius: '14px',
        padding: '14px 20px',
        display: 'flex',
        alignItems: 'center',
        gap: '16px',
        animation: 'slideUp 0.3s ease-out',
        color: '#ffffff',
        backdropFilter: 'blur(12px)',
        maxWidth: '560px',
      }}
    >
      {/* Uploading State */}
      {state.isUploading ? (
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', width: '100%' }}>
          <Loader2 size={24} className="animate-spin" color="var(--primary)" />
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: '0.88rem', fontWeight: 800, color: 'var(--text-main)' }}>
              {_ts('saving_archiving_hd_class_record_91be65')}
            </div>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '2px' }}>
              {_ts('saving_the_hd_recording_to_cloud_891d61')}
            </div>
          </div>
        </div>
      ) : (
        <>
          {/* Pulsing Recording Indicator */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span
              style={{
                width: '12px',
                height: '12px',
                borderRadius: '50%',
                background: state.isPaused ? '#f59e0b' : '#ef4444',
                boxShadow: state.isPaused ? '0 0 8px #f59e0b' : '0 0 12px #ef4444',
                animation: state.isPaused ? 'none' : 'pulse 1.2s infinite',
                flexShrink: 0,
              }}
            />
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ fontSize: '0.74rem', fontWeight: 800, color: state.isPaused ? '#f59e0b' : '#ef4444', letterSpacing: '0.05em' }}>
                  {state.isPaused ? _ts('recording_paused_bdb4ed') : _ts('recording_live_4ed520')}
                </span>
                <span style={{ fontFamily: 'monospace', fontWeight: 800, fontSize: '0.85rem', color: '#ffffff' }}>
                  {formatDuration(state.duration)}
                </span>
                <span
                  style={{
                    fontSize: '0.68rem',
                    fontWeight: 700,
                    padding: '1px 6px',
                    borderRadius: '4px',
                    background: 'rgba(99, 102, 241, 0.25)',
                    color: '#818cf8',
                    border: '1px solid rgba(99, 102, 241, 0.5)',
                  }}
                >
                  {state.recordingQuality === '720p'
                    ? '720p HD'
                    : state.recordingQuality === 'source'
                    ? 'Source resolution'
                    : '720p target'}
                </span>
                <span
                  style={{
                    fontSize: '0.68rem',
                    fontWeight: 700,
                    padding: '1px 6px',
                    borderRadius: '4px',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                    background: state.hasAudio ? 'rgba(34, 197, 94, 0.2)' : 'rgba(239, 68, 68, 0.2)',
                    color: state.hasAudio ? '#4ade80' : '#f87171',
                    border: `1px solid ${state.hasAudio ? 'rgba(34, 197, 94, 0.4)' : 'rgba(239, 68, 68, 0.4)'}`,
                  }}
                  title={state.hasAudio ? _ts('audio_stream_actively_recording_df36b2') : _ts('no_audio_detected_enable_tab_aud_2e4efc')}
                >
                  {state.hasAudio ? <Volume2 size={11} /> : <VolumeX size={11} />}
                  {state.hasAudio ? _ts('audio_on_ded9c4') : _ts('no_sound_c7cfc6')}
                </span>
              </div>
              <div
                style={{
                  fontSize: '0.75rem',
                  color: 'var(--text-secondary)',
                  maxWidth: '220px',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  marginTop: '2px',
                }}
              >
                {state.activeSessionTitle || 'Google Meet Stream'}
              </div>
            </div>
          </div>

          {/* Action Buttons */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            {state.isPaused ? (
              <button
                type="button"
                onClick={onResume}
                className="btn btn-secondary btn-sm"
                title={_ts('resume_recording_d8076c')}
                style={{ padding: '6px 10px', gap: '5px', fontSize: '0.78rem' }}
              >
                <Play size={13} /> {_ts('resume_f1cefe')}
              </button>
            ) : (
              <button
                type="button"
                onClick={onPause}
                className="btn btn-secondary btn-sm"
                title={_ts('pause_recording_afbbe2')}
                style={{ padding: '6px 10px', gap: '5px', fontSize: '0.78rem' }}
              >
                <Pause size={13} /> {_ts('pause_105b29')}
              </button>
            )}

            <button
              type="button"
              onClick={handleStopClick}
              className="btn btn-primary btn-sm"
              title={_ts('stop_and_save_recording_to_recor_69b94c')}
              style={{
                background: 'linear-gradient(135deg, #ef4444 0%, #dc2626 100%)',
                borderColor: '#ef4444',
                padding: '6px 14px',
                gap: '6px',
                fontWeight: 700,
                fontSize: '0.8rem',
              }}
            >
              <Square size={13} fill="#ffffff" />
              <span>{_ts('finish_save_12bfe5')}</span>
            </button>

            <button
              type="button"
              onClick={onCancel}
              className="btn btn-ghost btn-sm"
              title={_ts('cancel_recording_without_saving_303142')}
              style={{ padding: '6px 6px', color: 'var(--text-muted)' }}
            >
              <X size={15} />
            </button>
          </div>
        </>
      )}
    </div>
  );
};

