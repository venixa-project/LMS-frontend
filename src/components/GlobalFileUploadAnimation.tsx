import React, { useMemo, useState } from 'react';
import { X, RotateCcw, ChevronDown, ChevronUp, CheckCircle2, AlertCircle } from 'lucide-react';
import {
  useUploadSyncStore,
  formatBytes,
  formatSpeed,
  UploadSyncItem,
} from '../lib/uploadSyncStore';
import { useTranslation } from 'react-i18next';

const RING_RADIUS = 24;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

export const GlobalFileUploadAnimation: React.FC = () => {
  const { t: _ts } = useTranslation('screens');
  const uploads = useUploadSyncStore((state) => state.uploads);
  const cancelUpload = useUploadSyncStore((state) => state.cancelUpload);
  const retryUpload = useUploadSyncStore((state) => state.retryUpload);
  const dismissUpload = useUploadSyncStore((state) => state.dismissUpload);
  const [queueExpanded, setQueueExpanded] = useState(true);

  const primaryUpload = useMemo<UploadSyncItem | null>(() => {
    if (uploads.length === 0) return null;
    const active = uploads.find((u) => u.status === 'uploading');
    if (active) return active;
    const errored = uploads.find((u) => u.status === 'error');
    if (errored) return errored;
    return uploads[uploads.length - 1];
  }, [uploads]);

  if (!primaryUpload) return null;

  const isUploading = primaryUpload.status === 'uploading';
  const isCompleted = primaryUpload.status === 'completed';
  const isError = primaryUpload.status === 'error';
  const isCancelled = primaryUpload.status === 'cancelled';

  const clampedProgress = Math.max(0, Math.min(100, primaryUpload.progress));
  const strokeDashoffset =
    RING_CIRCUMFERENCE - (clampedProgress / 100) * RING_CIRCUMFERENCE;

  const totalSize = primaryUpload.totalBytes || primaryUpload.fileSize;
  const secondaryUploads = uploads.filter((u) => u.id !== primaryUpload.id);

  const ringColor = isCompleted
    ? '#22c55e'
    : isError
      ? '#ef4444'
      : isCancelled
        ? '#64748b'
        : '#38bdf8';

  return (
    <div
      role="status"
      aria-live="polite"
      style={{
        position: 'fixed',
        bottom: '20px',
        right: '20px',
        zIndex: 9999,
        width: 'min(360px, calc(100vw - 32px))',
        pointerEvents: 'auto',
        userSelect: 'none',
      }}
    >
      <div
        style={{
          position: 'relative',
          overflow: 'hidden',
          borderRadius: '16px',
          border: '1px solid rgba(51, 65, 85, 0.8)',
          background: '#111827',
          color: '#f1f5f9',
          boxShadow: '0 20px 50px rgba(0, 0, 0, 0.45)',
        }}
      >
        {/* Top-right controls */}
        <div
          style={{
            position: 'absolute',
            top: '10px',
            right: '10px',
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            zIndex: 10,
          }}
        >
          {uploads.length > 1 && (
            <button
              type="button"
              onClick={() => setQueueExpanded((prev) => !prev)}
              title={_ts('toggle_upload_queue_364701')}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                borderRadius: '999px',
                background: 'rgba(30, 41, 59, 0.9)',
                border: 'none',
                padding: '3px 8px',
                fontSize: '11px',
                fontWeight: 600,
                color: '#cbd5e1',
                cursor: 'pointer',
              }}
            >
              <span>{uploads.length} {_ts('files_45b963')}</span>
              {queueExpanded ? <ChevronDown size={12} /> : <ChevronUp size={12} />}
            </button>
          )}

          {isError && primaryUpload.retryFn && (
            <button
              type="button"
              onClick={() => retryUpload(primaryUpload.id)}
              title={_ts('retry_upload_19fcac')}
              aria-label={_ts('retry_upload_19fcac')}
              style={{
                border: 'none',
                background: 'transparent',
                borderRadius: '8px',
                padding: '4px',
                color: '#38bdf8',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
              }}
            >
              <RotateCcw size={15} />
            </button>
          )}

          <button
            type="button"
            onClick={() =>
              isUploading
                ? cancelUpload(primaryUpload.id)
                : dismissUpload(primaryUpload.id)
            }
            title={isUploading ? _ts('cancel_upload_59af31') : _ts('dismiss_c8a59e')}
            aria-label={isUploading ? _ts('cancel_upload_59af31') : _ts('dismiss_c8a59e')}
            style={{
              border: 'none',
              background: 'transparent',
              borderRadius: '8px',
              padding: '4px',
              color: '#94a3b8',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
            }}
          >
            <X size={15} />
          </button>
        </div>

        {/* Main Card Body */}
        <div
          style={{
            padding: '18px 20px 16px',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            textAlign: 'center',
          }}
        >
          {/* Compact Circular Progress Ring */}
          <div
            style={{
              position: 'relative',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: '60px',
              height: '60px',
              marginBottom: '10px',
            }}
          >
            <svg
              width={60}
              height={60}
              viewBox="0 0 60 60"
              style={{ transform: 'rotate(-90deg)', display: 'block' }}
            >
              <circle
                cx="30"
                cy="30"
                r={RING_RADIUS}
                fill="none"
                stroke="rgba(148, 163, 184, 0.18)"
                strokeWidth="3.5"
              />
              <circle
                cx="30"
                cy="30"
                r={RING_RADIUS}
                fill="none"
                stroke={ringColor}
                strokeWidth="3.5"
                strokeLinecap="round"
                strokeDasharray={RING_CIRCUMFERENCE}
                strokeDashoffset={strokeDashoffset}
                style={{ transition: 'stroke-dashoffset 180ms ease-out, stroke 250ms ease' }}
              />
            </svg>

            <div
              style={{
                position: 'absolute',
                inset: 0,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '12px',
                fontWeight: 700,
                color: ringColor,
              }}
            >
              {isCompleted ? (
                <CheckCircle2 size={22} color="#22c55e" />
              ) : isError ? (
                <AlertCircle size={22} color="#ef4444" />
              ) : (
                `${clampedProgress}%`
              )}
            </div>
          </div>

          {/* File Name & Transfer Metadata */}
          <p
            title={primaryUpload.fileName}
            style={{
              margin: 0,
              width: '100%',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
              fontSize: '13px',
              fontWeight: 600,
              color: '#ffffff',
            }}
          >
            {primaryUpload.fileName}
          </p>

          {isUploading && (
            <p style={{ margin: '4px 0 0', fontSize: '11.5px', color: '#94a3b8' }}>
              {_ts('uploading_3f1c5b')} {clampedProgress}%
              {totalSize > 0 ? ` · ${formatBytes(totalSize)}` : ''}
              {primaryUpload.speedBps > 0 ? ` · ${formatSpeed(primaryUpload.speedBps)}` : ''}
            </p>
          )}

          {isCompleted && (
            <p style={{ margin: '4px 0 0', fontSize: '11.5px', fontWeight: 600, color: '#34d399' }}>
              {_ts('upload_completed_successfully_9d394e')}
              {totalSize > 0 ? ` · ${formatBytes(totalSize)}` : ''}
            </p>
          )}

          {isError && (
            <div style={{ marginTop: '6px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px' }}>
              <p style={{ margin: 0, fontSize: '11.5px', color: '#fb7185' }}>
                {primaryUpload.error || 'Upload failed'}
              </p>
              {primaryUpload.retryFn && (
                <button
                  type="button"
                  onClick={() => retryUpload(primaryUpload.id)}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    borderRadius: '8px',
                    border: 'none',
                    background: 'rgba(244, 63, 94, 0.16)',
                    padding: '4px 10px',
                    fontSize: '11.5px',
                    fontWeight: 600,
                    color: '#fda4af',
                    cursor: 'pointer',
                  }}
                >
                  <RotateCcw size={12} />
                  {_ts('retry_upload_a3b31a')}
                </button>
              )}
            </div>
          )}

          {isCancelled && (
            <p style={{ margin: '4px 0 0', fontSize: '11.5px', color: '#94a3b8' }}>
              {_ts('upload_cancelled_fe927d')}
            </p>
          )}

          {/* Progress Bar */}
          <div
            style={{
              marginTop: '12px',
              width: '100%',
              height: '5px',
              borderRadius: '999px',
              background: '#1e293b',
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                height: '100%',
                width: `${clampedProgress}%`,
                borderRadius: '999px',
                background: ringColor,
                transition: 'width 200ms ease-out',
              }}
            />
          </div>
        </div>

        {/* Multi-file queue list */}
        {secondaryUploads.length > 0 && queueExpanded && (
          <div
            style={{
              borderTop: '1px solid #1e293b',
              background: 'rgba(15, 23, 42, 0.75)',
              padding: '10px 14px',
              maxHeight: '140px',
              overflowY: 'auto',
              display: 'flex',
              flexDirection: 'column',
              gap: '8px',
            }}
          >
            {secondaryUploads.map((item) => (
              <div
                key={item.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '8px',
                  fontSize: '11.5px',
                }}
              >
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    {item.status === 'completed' ? (
                      <CheckCircle2 size={13} color="#34d399" />
                    ) : item.status === 'error' ? (
                      <AlertCircle size={13} color="#fb7185" />
                    ) : (
                      <span
                        style={{
                          width: '7px',
                          height: '7px',
                          borderRadius: '50%',
                          background: '#38bdf8',
                          flexShrink: 0,
                        }}
                      />
                    )}
                    <span
                      style={{
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                        color: '#e2e8f0',
                        fontWeight: 500,
                      }}
                    >
                      {item.fileName}
                    </span>
                  </div>
                </div>

                <span style={{ fontSize: '11px', color: '#94a3b8', flexShrink: 0 }}>
                  {item.progress}%
                </span>

                <button
                  type="button"
                  onClick={() =>
                    item.status === 'uploading'
                      ? cancelUpload(item.id)
                      : dismissUpload(item.id)
                  }
                  title={item.status === 'uploading' ? _ts('cancel_ea4788') : _ts('dismiss_c8a59e')}
                  style={{
                    border: 'none',
                    background: 'transparent',
                    padding: '2px',
                    color: '#64748b',
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                  }}
                >
                  <X size={13} />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
