import React, { useState } from 'react';
import { ExternalLink, Video, AlertCircle } from 'lucide-react';
import { isValidGoogleMeetUrl } from '../../lib/googleMeet';
import { apiClient } from '../../lib/apiClient';

interface Props {
  meetingUrl?: string | null;
  sessionId?: string | null;
  onJoined?: () => void;
  label?: string;
  isHost?: boolean;
  isLive?: boolean;
  size?: 'sm' | 'md' | 'lg';
  fullWidth?: boolean;
  variant?: 'primary' | 'secondary' | 'live';
  onLinkMissing?: () => void;
  className?: string;
  style?: React.CSSProperties;
}

export const GoogleMeetJoinButton: React.FC<Props> = ({
  meetingUrl,
  sessionId,
  onJoined,
  label,
  isHost = false,
  isLive = false,
  size = 'md',
  fullWidth = false,
  variant = isLive ? 'live' : 'primary',
  onLinkMissing,
  className = '',
  style,
}) => {
  const [missingNotice, setMissingNotice] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);

  const isConfigured = Boolean(meetingUrl && (isValidGoogleMeetUrl(meetingUrl) || /^https?:\/\//i.test(meetingUrl)));
  const buttonLabel = isGenerating ? 'Opening Jitsi Meet...' : label || (isHost ? 'Open Jitsi Meet' : 'Join Jitsi Meet');

  const handleClick = async (e: React.MouseEvent) => {
    e.stopPropagation();
    setMissingNotice(null);

    let targetUrl = isConfigured ? String(meetingUrl).trim() : '';

    if (!targetUrl && sessionId && isHost) {
      setIsGenerating(true);
      try {
        const res = await apiClient.post<{ meetingUrl?: string; joinLink?: string }>(
          `/live-sessions/${sessionId}/generate-meet-link`
        );
        targetUrl = res?.data?.meetingUrl || res?.data?.joinLink || '';
      } catch {
        // handled below
      } finally {
        setIsGenerating(false);
      }
    }

    if (!targetUrl) {
      setMissingNotice('Jitsi Meet link is not available yet.');
      onLinkMissing?.();
      return;
    }

    if (sessionId) {
      apiClient.post(`/live-sessions/${sessionId}/join`).catch(() => {});
    }

    window.open(targetUrl, '_blank', 'noopener,noreferrer');
    onJoined?.();
  };

  const pad = size === 'sm' ? '6px 12px' : size === 'lg' ? '12px 20px' : '9px 16px';
  const fontSize = size === 'sm' ? '0.78rem' : size === 'lg' ? '0.95rem' : '0.84rem';

  return (
    <div style={{ display: fullWidth ? 'block' : 'inline-block', width: fullWidth ? '100%' : undefined }}>
      <button
        type="button"
        onClick={handleClick}
        disabled={isGenerating}
        className={`btn ${variant === 'secondary' ? 'btn-secondary' : 'btn-primary'} ${className}`}
        style={{
          padding: pad,
          fontSize,
          fontWeight: 700,
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '7px',
          width: fullWidth ? '100%' : undefined,
          background:
            variant === 'live'
              ? 'linear-gradient(135deg, #059669 0%, #0284C7 100%)'
              : variant === 'primary'
              ? 'linear-gradient(135deg, #2563EB 0%, #1D4ED8 100%)'
              : undefined,
          color: variant === 'secondary' ? undefined : '#FFFFFF',
          border: 'none',
          borderRadius: '10px',
          cursor: isGenerating ? 'wait' : 'pointer',
          ...style,
        }}
      >
        <Video size={size === 'sm' ? 14 : 16} />
        <span>{buttonLabel}</span>
        <ExternalLink size={size === 'sm' ? 12 : 14} />
      </button>
      {missingNotice && (
        <div style={{ fontSize: '0.72rem', color: 'var(--danger)', marginTop: '4px', display: 'flex', alignItems: 'center', gap: '4px' }}>
          <AlertCircle size={12} /> {missingNotice}
        </div>
      )}
    </div>
  );
};
