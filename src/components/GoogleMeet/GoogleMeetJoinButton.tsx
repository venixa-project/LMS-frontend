import React, { useState } from 'react';
import { ExternalLink, Video, AlertCircle } from 'lucide-react';
import { isValidGoogleMeetUrl } from '../../lib/googleMeet';
import { apiClient } from '../../lib/apiClient';
import { useAuthStore } from '../../lib/store';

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
  const { user } = useAuthStore();

  const isConfigured = Boolean(meetingUrl && (isValidGoogleMeetUrl(meetingUrl) || /^https?:\/\//i.test(meetingUrl)));
  const buttonLabel = isGenerating ? 'Opening Jitsi Meet...' : label || (isHost ? 'Open Jitsi Meet' : 'Join Jitsi Meet');

  const appendJitsiRoleConfig = (rawUrl: string, hostMode: boolean): string => {
    if (!rawUrl || /meet\.google\.com/i.test(rawUrl)) return rawUrl;
    const baseUrl = rawUrl.split('#')[0];
    const displayName =
      user?.displayName ||
      `${user?.firstName || ''} ${user?.lastName || ''}`.trim() ||
      (hostMode ? 'Host' : 'Student');
    const formattedName = hostMode ? `${displayName} (Host)` : displayName;
    const hashParams = [
      `userInfo.displayName=${encodeURIComponent(formattedName)}`,
      hostMode ? 'config.prejoinPageEnabled=false' : 'config.startWithAudioMuted=true',
    ].join('&');
    return `${baseUrl}#${hashParams}`;
  };

  const handleClick = async (e: React.MouseEvent) => {
    e.stopPropagation();
    setMissingNotice(null);

    let targetUrl = isConfigured ? String(meetingUrl).trim() : '';

    if (sessionId && isHost) {
      setIsGenerating(true);
      try {
        if (targetUrl) {
          const hostRes = await apiClient.get<{ meetingUrl?: string }>(`/live-sessions/${sessionId}/host-access`);
          if (hostRes?.data?.meetingUrl) {
            targetUrl = hostRes.data.meetingUrl;
          }
        } else {
          const res = await apiClient.post<{ meetingUrl?: string; joinLink?: string }>(
            `/live-sessions/${sessionId}/generate-meet-link`
          );
          targetUrl = res?.data?.meetingUrl || res?.data?.joinLink || '';
        }
      } catch (err: any) {
        if (err?.status === 403) {
          setMissingNotice('Only the session creator can join as host.');
          return;
        }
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

    window.open(appendJitsiRoleConfig(targetUrl, isHost), '_blank', 'noopener,noreferrer');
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
