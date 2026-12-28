import React, { useState } from 'react';
import { ExternalLink, Copy, Check, Video, Mic, Camera, Monitor } from 'lucide-react';
import { JitsiProctoringEndpoints, launchJitsiConference, copyJitsiRoomLink } from '../../../lib/jitsiProctoring';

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
  isMicActive,
  isWebcamActive,
  isScreenSharing,
}) => {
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
        border: '1px solid rgba(37, 99, 235, 0.4)',
        borderRadius: 'var(--radius-md)',
        boxShadow: '0 8px 32px rgba(5, 8, 22, 0.65)',
        padding: '10px 16px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '12px',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
        <div
          style={{
            width: '32px',
            height: '32px',
            borderRadius: '8px',
            background: 'rgba(37, 99, 235, 0.2)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#60A5FA',
          }}
        >
          <Video size={18} />
        </div>
        <div>
          <div style={{ fontSize: '0.84rem', fontWeight: 700, color: '#FFFFFF' }}>
            Jitsi Meet Proctoring Room
          </div>
          <div style={{ fontSize: '0.72rem', color: '#94A3B8', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span>{candidateName}</span>
            <span>•</span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', color: isMicActive ? '#34D399' : '#94A3B8' }}>
              <Mic size={11} /> Mic
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', color: isWebcamActive ? '#34D399' : '#94A3B8' }}>
              <Camera size={11} /> Cam
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', color: isScreenSharing ? '#34D399' : '#94A3B8' }}>
              <Monitor size={11} /> Screen
            </span>
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
        <button
          type="button"
          onClick={handleCopyLink}
          className="btn btn-secondary btn-sm"
          style={{ fontSize: '0.74rem', padding: '5px 10px', gap: '5px' }}
        >
          {copied ? <Check size={13} /> : <Copy size={13} />}
          <span>{copied ? 'Copied' : 'Copy Link'}</span>
        </button>
        <button
          type="button"
          onClick={handleOpenWindow}
          className="btn btn-primary btn-sm"
          style={{ fontSize: '0.74rem', padding: '5px 12px', gap: '5px', background: '#2563EB', border: 'none' }}
        >
          <ExternalLink size={13} />
          <span>Open Jitsi Meet</span>
        </button>
      </div>
    </div>
  );
};
