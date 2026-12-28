import React from 'react';
import { Video } from 'lucide-react';
import { GoogleMeetIcon } from './GoogleMeetIcon';
import { useTranslation } from 'react-i18next';

interface Props {
  provider?: string;
  variant?: 'pill' | 'compact' | 'subtle';
  size?: 'sm' | 'md' | 'lg';
  showLabel?: boolean;
  isConfigured?: boolean;
  hasLink?: boolean;
  style?: React.CSSProperties;
  className?: string;
}

export const MeetingProviderBadge: React.FC<Props> = ({
  provider = 'Jitsi Meet',
  variant = 'pill',
  size = 'md',
  showLabel = true,
  isConfigured = true,
  hasLink,
  style,
  className = '',
}) => {
  const { t: _ts } = useTranslation('screens');
  const displayProvider = provider === 'Google Meet' ? 'Jitsi Meet' : (provider || 'Jitsi Meet');
  const configured = hasLink !== undefined ? hasLink : isConfigured;
  const iconSize = size === 'sm' ? 12 : size === 'lg' ? 16 : 13;
  const fontSize = size === 'sm' ? '0.68rem' : size === 'lg' ? '0.8rem' : '0.72rem';
  const padding = size === 'sm' ? '2px 7px' : size === 'lg' ? '4px 12px' : '3px 9px';
  const ProviderIcon = displayProvider === 'Jitsi Meet' ? <Video size={iconSize} /> : <GoogleMeetIcon size={iconSize} />;

  if (variant === 'compact') {
    return (
      <span
        className={className}
        title={configured ? `Provider: ${displayProvider} (Configured)` : `${displayProvider} link not configured`}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '5px',
          fontSize,
          fontWeight: 700,
          color: configured ? '#34d399' : 'var(--text-muted)',
          ...style,
        }}
      >
        {ProviderIcon}
        {showLabel && <span>{displayProvider}</span>}
      </span>
    );
  }

  return (
    <span
      className={`badge ${className}`.trim()}
      title={configured ? `${displayProvider} Conference Provider` : `${displayProvider} link missing`}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '6px',
        padding,
        borderRadius: '999px',
        background: configured ? 'rgba(0, 172, 71, 0.12)' : 'rgba(148, 163, 184, 0.1)',
        border: configured ? '1px solid rgba(0, 172, 71, 0.35)' : '1px solid rgba(148, 163, 184, 0.25)',
        color: configured ? '#22c55e' : 'var(--text-muted)',
        fontSize,
        fontWeight: 700,
        letterSpacing: '0.02em',
        ...style,
      }}
    >
      {ProviderIcon}
      {showLabel && <span>{displayProvider}</span>}
      {!configured && <span style={{ fontSize: '0.65rem', opacity: 0.8 }}>{_ts('no_link_76c067')}</span>}
    </span>
  );
};
