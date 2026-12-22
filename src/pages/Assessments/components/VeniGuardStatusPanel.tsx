import React, { useState } from 'react';
import { ProctoringPolicy } from '../../../types';
import {
  Shield, Monitor, Mic, Camera, Wifi, WifiOff,
  Radio, HelpCircle, CheckCircle2, AlertCircle, X, LifeBuoy,
  Video, User, ExternalLink
} from 'lucide-react';
import { GoogleMeetIcon } from '../../../components/GoogleMeet';
import { useTranslation } from 'react-i18next';

interface Props {
  policy: ProctoringPolicy;
  candidateName?: string;
  candidateId?: string;
  isScreenSharing: boolean;
  isMicActive: boolean;
  isWebcamActive: boolean;
  isOnline: boolean;
  recordingSeconds: number;
  jitsiRoomName?: string;
  meetUrl?: string;
  onOpenJitsi?: () => void;
  onReportIncident?: () => void;
}

export const VeniGuardStatusPanel: React.FC<Props> = ({
  policy,
  candidateName,
  candidateId,
  isScreenSharing,
  isMicActive,
  isWebcamActive,
  isOnline,
  recordingSeconds,
  jitsiRoomName,
  meetUrl,
  onOpenJitsi,
  onReportIncident,
}) => {
  const { t: _ts } = useTranslation('screens');
  const [showSupportModal, setShowSupportModal] = useState(false);

  const formatRecDuration = (sec: number) => {
    const mins = Math.floor(sec / 60);
    const s = sec % 60;
    return `${mins.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  return (
    <>
      <div
        style={{
          background: 'var(--bg-card)',
          border: '1px solid var(--border-subtle)',
          borderRadius: 'var(--radius-md)',
          padding: '8px 16px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '12px',
          boxShadow: '0 2px 8px rgba(0,0,0,0.2)',
        }}
      >
        {/* Left: Branding & Student Identification */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <Shield size={16} color="#3B82F6" />
            <span style={{ fontWeight: 800, fontSize: '0.88rem', letterSpacing: '0.3px', color: 'var(--text-main)' }}>
              {_ts('veniguard_3287ef')}
            </span>
          </div>

          {/* Student Name & ID Chip on Top */}
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '3px 10px',
              borderRadius: '6px',
              background: 'rgba(59, 130, 246, 0.08)',
              border: '1px solid rgba(59, 130, 246, 0.25)',
              fontSize: '0.78rem',
            }}
          >
            <User size={13} color="#3B82F6" />
            <span style={{ fontWeight: 700, color: 'var(--text-main)' }}>
              {candidateName || 'Student'}
            </span>
            {candidateId && (
              <span style={{ color: 'var(--text-secondary)', fontSize: '0.72rem', fontFamily: 'monospace' }}>
                {_ts('id_816c02')} {candidateId})
              </span>
            )}
          </div>
        </div>

        {/* Center: Live Monitoring Status Chips */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap' }}>
          {/* Screen */}
          {policy.requireScreenShare && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '5px',
                fontSize: '0.75rem',
                color: isScreenSharing ? 'var(--text-main)' : 'var(--danger)',
                fontWeight: 500,
              }}
              title={isScreenSharing ? _ts('screen_capture_active_8915bf') : _ts('screen_share_interrupted_248ff4')}
            >
              <Monitor size={14} color={isScreenSharing ? '#3B82F6' : _ts('var_danger_263e90')} />
              <span>{_ts('screen_4e6faa')}</span>
              <span style={{ fontWeight: 700, color: isScreenSharing ? 'var(--success)' : 'var(--danger)' }}>
                {isScreenSharing ? _ts('active_4d3d76') : _ts('offline_8d9da4')}
              </span>
            </div>
          )}

          {/* Mic */}
          {policy.requireMicrophone && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '5px',
                fontSize: '0.75rem',
                color: isMicActive ? 'var(--text-main)' : 'var(--danger)',
                fontWeight: 500,
              }}
            >
              <Mic size={14} color={isMicActive ? '#818CF8' : _ts('var_danger_263e90')} />
              <span>{_ts('mic_e90fc6')}</span>
              <span style={{ fontWeight: 700, color: isMicActive ? 'var(--success)' : 'var(--danger)' }}>
                {isMicActive ? _ts('active_4d3d76') : _ts('offline_8d9da4')}
              </span>
            </div>
          )}

          {/* Cam */}
          {policy.requireWebcam && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '5px',
                fontSize: '0.75rem',
                color: isWebcamActive ? 'var(--text-main)' : 'var(--danger)',
                fontWeight: 500,
              }}
            >
              <Camera size={14} color={isWebcamActive ? '#EC4899' : _ts('var_danger_263e90')} />
              <span>{_ts('cam_c79519')}</span>
              <span style={{ fontWeight: 700, color: isWebcamActive ? 'var(--success)' : 'var(--danger)' }}>
                {isWebcamActive ? _ts('active_4d3d76') : _ts('offline_8d9da4')}
              </span>
            </div>
          )}

          {/* Network */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '5px',
              fontSize: '0.75rem',
              color: isOnline ? 'var(--text-main)' : 'var(--danger)',
              fontWeight: 500,
            }}
          >
            {isOnline ? <Wifi size={14} color="var(--success)" /> : <WifiOff size={14} color="var(--danger)" />}
            <span>{_ts('sync_7ad69b')}</span>
            <span style={{ fontWeight: 700, color: isOnline ? 'var(--success)' : 'var(--danger)' }}>
              {isOnline ? _ts('online_54f664') : 'Reconnecting...'}
            </span>
          </div>
        </div>

        {/* Right: Keep REC to a side + Technical Support */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          {/* Recording active badge (kept to a side) */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              padding: '3px 10px',
              borderRadius: '12px',
              background: 'rgba(239, 68, 68, 0.12)',
              border: '1px solid rgba(239, 68, 68, 0.3)',
              color: '#F472B6',
              fontSize: '0.72rem',
              fontWeight: 700,
            }}
          >
            <span
              style={{
                width: '7px',
                height: '7px',
                borderRadius: '50%',
                background: '#EF4444',
                animation: 'pulse 1.5s infinite',
              }}
            />
            <span>{_ts('rec_d6d269')} {formatRecDuration(recordingSeconds)}</span>
          </div>

          {meetUrl && (
            <a
              href={meetUrl.startsWith('http') ? meetUrl : `https://meet.google.com/${meetUrl}`}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-primary btn-sm"
              style={{
                fontSize: '0.72rem',
                padding: '4px 10px',
                gap: '5px',
                background: '#2563eb',
                color: '#fff',
                textDecoration: 'none',
              }}
              title={_ts('open_google_meet_proctored_call_aa0bb7')}
            >
              <GoogleMeetIcon size={14} />
              <span>{_ts('meet_call_b7bd8e')}</span>
            </a>
          )}

          <button
            className="btn btn-secondary btn-sm"
            onClick={() => setShowSupportModal(true)}
            style={{ fontSize: '0.72rem', padding: '4px 10px', gap: '5px' }}
          >
            <LifeBuoy size={13} color="#3B82F6" />
            {_ts('technical_support_fec5f9')}
          </button>
        </div>
      </div>

      {/* Technical Support Modal */}
      {showSupportModal && (
        <div className="modal-overlay" onClick={() => setShowSupportModal(false)}>
          <div className="modal-card" style={{ maxWidth: '480px' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 style={{ fontSize: '1.1rem', margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
                <LifeBuoy size={18} color="#3B82F6" />
                {_ts('veniguard_technical_incident_sup_d59017')}
              </h3>
              <button onClick={() => setShowSupportModal(false)} style={{ color: 'var(--text-muted)' }}>
                <X size={18} />
              </button>
            </div>
            <div className="modal-body" style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', lineHeight: 1.6 }}>
              <div style={{ background: 'var(--bg-input)', padding: '12px', borderRadius: 'var(--radius-md)', marginBottom: '14px' }}>
                <div style={{ fontWeight: 700, color: 'var(--text-main)', marginBottom: '4px' }}>
                  {_ts('your_answers_are_protected_cab87e')}
                </div>
                {_ts('venilearn_continuously_autosaves_b2537d')}
              </div>

              <div style={{ marginBottom: '12px' }}>
                <strong>{_ts('if_you_experience_a_technical_in_b6705f')}</strong>
                <ol style={{ margin: '6px 0 0 16px', padding: 0 }}>
                  <li>{_ts('do_not_panic_accidental_interrup_66391f')}</li>
                  <li>{_ts('click_316853')} <em>{_ts('resume_screen_sharing_4cecbb')}</em> {_ts('or_e81c4e')} <em>{_ts('test_connection_49ab5a')}</em> {_ts('on_the_recovery_screen_7392b2')}</li>
                  <li>{_ts('after_submission_you_can_submit__efbd85')} <strong>{_ts('my_proctoring_report_202f41')}</strong> page.</li>
                </ol>
              </div>

              <p style={{ margin: 0, fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                {_ts('emergency_desk_3b9928')} <strong>{_ts('support_venilearn_org_c81852')}</strong> {_ts('ref_aacbd8')} {policy.name})
              </p>
            </div>
            <div className="modal-footer">
              <button className="btn btn-primary btn-sm" onClick={() => setShowSupportModal(false)}>
                {_ts('return_to_assessment_e34bdc')}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
