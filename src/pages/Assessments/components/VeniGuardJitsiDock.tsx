import React, { useState } from 'react';
import {
  ExternalLink, Copy, Check, ChevronDown, ChevronUp,
  Mic, Camera, Monitor, Shield
} from 'lucide-react';
import { JitsiProctoringEndpoints, launchJitsiConference, copyJitsiRoomLink } from '../../../lib/jitsiProctoring';
import { GoogleMeetIcon } from '../../../components/GoogleMeet';
import { useTranslation } from 'react-i18next';

interface Props {
  endpoints: JitsiProctoringEndpoints;
  candidateName: string;
  assessmentTitle: string;
  isMicActive: boolean;
  isWebcamActive: boolean;
  isScreenSharing: boolean;
}

export const VeniGuardJitsiDock: React.FC<Props> = ({
  endpoints,
  candidateName,
  assessmentTitle,
  isMicActive,
  isWebcamActive,
  isScreenSharing,
}) => {
  const { t: _ts } = useTranslation('screens');
  const [isExpanded, setIsExpanded] = useState(false);
  const [copied, setCopied] = useState(false);

  const handleOpenWindow = () => {
    launchJitsiConference(endpoints.webUrl);
  };

  const handleCopyLink = async () => {
    const ok = await copyJitsiRoomLink(endpoints.webUrl);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    }
  };

  return (
    <div
      style={{
        background: 'linear-gradient(135deg, rgba(21, 19, 41, 0.95) 0%, rgba(11, 11, 42, 0.95) 100%)',
        border: '1px solid rgba(16, 185, 129, 0.35)',
        borderRadius: 'var(--radius-md)',
        boxShadow: '0 8px 32px rgba(5, 8, 22, 0.65)',
        backdropFilter: 'blur(12px)',
        overflow: 'hidden',
        transition: 'all 0.3s ease',
      }}
    >
      {/* Top Banner / Dock Bar */}
      <div
        style={{
          padding: '10px 16px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '12px',
        }}
      >
        {/* Left: Google Meet Branding & Live Status */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <div
            style={{
              width: '32px',
              height: '32px',
              borderRadius: '8px',
              background: 'rgba(255, 255, 255, 0.08)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 2px 10px rgba(16, 185, 129, 0.25)',
              border: '1px solid rgba(16, 185, 129, 0.3)',
            }}
          >
            <GoogleMeetIcon size={18} />
          </div>

          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ fontWeight: 800, fontSize: '0.88rem', color: '#FFFFFF', letterSpacing: '0.2px' }}>
                {_ts('google_meet_live_proctoring_c9001d')}
              </span>
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  padding: '2px 8px',
                  borderRadius: '12px',
                  background: 'rgba(16, 185, 129, 0.15)',
                  border: '1px solid rgba(16, 185, 129, 0.4)',
                  color: '#10B981',
                  fontSize: '0.68rem',
                  fontWeight: 700,
                }}
              >
                <span
                  style={{
                    width: '6px',
                    height: '6px',
                    borderRadius: '50%',
                    background: '#10B981',
                    boxShadow: '0 0 8px #10B981',
                  }}
                />
                {_ts('live_connected_18c757')}
              </span>
            </div>
            <div style={{ fontSize: '0.74rem', color: '#818CF8', marginTop: '1px' }}>
              {_ts('google_meet_link_81ac9e')}{' '}
              <span style={{ fontFamily: 'monospace', color: '#34D399' }}>
                {endpoints.webUrl}
              </span>
            </div>
          </div>
        </div>

        {/* Center: Stream status pills */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              padding: '3px 8px',
              borderRadius: '6px',
              background: isWebcamActive ? 'rgba(16, 185, 129, 0.12)' : 'rgba(239, 68, 68, 0.12)',
              color: isWebcamActive ? '#10B981' : '#EF4444',
              fontSize: '0.7rem',
              fontWeight: 600,
            }}
          >
            <Camera size={12} /> {_ts('cam_feed_9a43b6')} {isWebcamActive ? _ts('active_4d3d76') : _ts('offline_8d9da4')}
          </span>

          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              padding: '3px 8px',
              borderRadius: '6px',
              background: isMicActive ? 'rgba(16, 185, 129, 0.12)' : 'rgba(239, 68, 68, 0.12)',
              color: isMicActive ? '#10B981' : '#EF4444',
              fontSize: '0.7rem',
              fontWeight: 600,
            }}
          >
            <Mic size={12} /> {_ts('mic_bee637')} {isMicActive ? _ts('transmitting_b5e70f') : _ts('muted_70a51c')}
          </span>

          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              padding: '3px 8px',
              borderRadius: '6px',
              background: isScreenSharing ? 'rgba(16, 185, 129, 0.12)' : 'rgba(239, 68, 68, 0.12)',
              color: isScreenSharing ? '#10B981' : '#EF4444',
              fontSize: '0.7rem',
              fontWeight: 600,
            }}
          >
            <Monitor size={12} /> {_ts('screen_2fc335')} {isScreenSharing ? _ts('shared_a6156e') : _ts('not_shared_d9aa28')}
          </span>
        </div>

        {/* Right: Actions */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={handleOpenWindow}
            title={_ts('open_google_meet_in_a_secure_bro_0e1bb3')}
            style={{
              fontSize: '0.75rem',
              padding: '5px 12px',
              fontWeight: 700,
              gap: '6px',
              background: 'linear-gradient(135deg, #059669 0%, #10B981 100%)',
              border: 'none',
              boxShadow: '0 2px 10px rgba(16, 185, 129, 0.35)',
            }}
          >
            <ExternalLink size={13} />
            <span>{_ts('open_google_meet_994d61')}</span>
          </button>

          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={handleCopyLink}
            title={_ts('copy_meeting_link_cf8c55')}
            style={{
              fontSize: '0.75rem',
              padding: '5px 10px',
              background: 'rgba(255, 255, 255, 0.06)',
              border: '1px solid rgba(255, 255, 255, 0.15)',
              color: '#FFFFFF',
              gap: '4px',
            }}
          >
            {copied ? <Check size={13} color="#10B981" /> : <Copy size={13} />}
            <span>{copied ? _ts('copied_a588b1') : _ts('copy_link_78fc13')}</span>
          </button>

          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setIsExpanded(!isExpanded)}
            style={{
              fontSize: '0.75rem',
              padding: '5px 10px',
              background: isExpanded ? 'rgba(16, 185, 129, 0.25)' : 'rgba(255, 255, 255, 0.06)',
              border: '1px solid rgba(255, 255, 255, 0.15)',
              color: '#FFFFFF',
              gap: '4px',
            }}
          >
            <span>{isExpanded ? _ts('hide_info_2dbc55') : _ts('session_info_22eda6')}</span>
            {isExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          </button>
        </div>
      </div>

      {/* Expandable Proctoring Telemetry Panel */}
      {isExpanded && (
        <div
          style={{
            borderTop: '1px solid rgba(16, 185, 129, 0.2)',
            background: '#050816',
            padding: '16px 20px',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: '12px',
              fontSize: '0.78rem',
              color: 'var(--text-secondary)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Shield size={14} color="#10B981" />
              <span>
                {_ts('google_meet_live_proctoring_brid_9c82ae')}
              </span>
            </div>
            <span style={{ fontSize: '0.75rem', color: '#10B981', fontWeight: 600 }}>
              {_ts('candidate_b710fd')} {candidateName}
            </span>
          </div>

          <div
            style={{
              background: 'rgba(255, 255, 255, 0.03)',
              border: '1px solid rgba(255, 255, 255, 0.08)',
              borderRadius: '8px',
              padding: '16px',
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
              gap: '14px',
            }}
          >
            <div>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>{_ts('assessment_29a992')}</div>
              <div style={{ fontWeight: 600, fontSize: '0.85rem', color: '#FFFFFF', marginTop: '2px' }}>{assessmentTitle}</div>
            </div>
            <div>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>{_ts('meeting_provider_c94216')}</div>
              <div style={{ fontWeight: 600, fontSize: '0.85rem', color: '#10B981', marginTop: '2px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <GoogleMeetIcon size={14} /> {_ts('google_meet_8ecf06')}
              </div>
            </div>
            <div>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>{_ts('configured_link_45c9d3')}</div>
              <div style={{ fontWeight: 600, fontSize: '0.82rem', fontFamily: 'monospace', color: '#34D399', marginTop: '2px' }}>
                {endpoints.webUrl}
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={handleOpenWindow}
                style={{
                  background: 'linear-gradient(135deg, #059669 0%, #10B981 100%)',
                  border: 'none',
                  fontSize: '0.75rem',
                  gap: '5px',
                  fontWeight: 600,
                }}
              >
                <ExternalLink size={12} />
                {_ts('open_in_google_meet_165fab')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
