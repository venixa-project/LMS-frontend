import React, { useState, useEffect } from 'react';
import { ExternalLink, Copy, Check, AlertCircle, Video } from 'lucide-react';
import { validateGoogleMeetUrl } from '../../lib/googleMeet';

interface Props {
  value: string;
  onChange: (val: string) => void;
  required?: boolean;
  label?: string;
  placeholder?: string;
  helperText?: string;
  allowQuickTest?: boolean;
  error?: string;
}

export const GoogleMeetLinkField: React.FC<Props> = ({
  value,
  onChange,
  required = false,
  label = 'Jitsi Meet Link',
  placeholder = 'https://meet.jit.si/venilearn-class-room',
  helperText = 'Paste your Jitsi Meet room link. Participants will open this URL in a new browser tab.',
  allowQuickTest = true,
  error: externalError,
}) => {
  const [internalError, setInternalError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!value || !value.trim()) {
      setInternalError(required ? 'Jitsi Meet link is required.' : null);
      return;
    }
    const res = validateGoogleMeetUrl(value, required);
    setInternalError(res.isValid ? null : res.error || 'Invalid Jitsi Meet URL');
  }, [value, required]);

  const errorMessage = externalError || internalError;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
      <label className="form-label" style={{ display: 'flex', alignItems: 'center', gap: '6px', margin: 0, fontWeight: 700, fontSize: '0.85rem' }}>
        <Video size={15} color="#2563EB" />
        <span>{label}</span>
        {required && <span style={{ color: 'var(--danger)' }}>*</span>}
      </label>
      <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
        <input
          type="text"
          className="form-input"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          style={{ flex: 1, fontFamily: 'monospace', fontSize: '0.84rem' }}
        />
        {value.trim() && (
          <>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                navigator.clipboard?.writeText(value.trim());
                setCopied(true);
                setTimeout(() => setCopied(false), 2000);
              }}
              title="Copy Jitsi link"
            >
              {copied ? <Check size={14} /> : <Copy size={14} />}
            </button>
            {allowQuickTest && (
              <a
                href={value.trim()}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-secondary btn-sm"
                title="Open Jitsi Meet in new tab"
              >
                <ExternalLink size={14} />
              </a>
            )}
          </>
        )}
      </div>
      {errorMessage ? (
        <div style={{ fontSize: '0.74rem', color: 'var(--danger)', display: 'flex', alignItems: 'center', gap: '4px' }}>
          <AlertCircle size={12} /> {errorMessage}
        </div>
      ) : (
        <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>{helperText}</div>
      )}
    </div>
  );
};
