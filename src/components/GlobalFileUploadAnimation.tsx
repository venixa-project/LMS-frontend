import React, { useMemo, useState } from 'react';
import { X, RotateCcw, ChevronDown, ChevronUp, CheckCircle2, AlertCircle } from 'lucide-react';
import {
  useUploadSyncStore,
  formatBytes,
  formatSpeed,
  UploadSyncItem,
} from '../lib/uploadSyncStore';

const RING_RADIUS = 32;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

export const GlobalFileUploadAnimation: React.FC = () => {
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

  return (
    <div
      className="fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-[9999] w-[calc(100vw-2rem)] max-w-[380px] pointer-events-auto select-none"
      role="status"
      aria-live="polite"
    >
      <style>{`
        @keyframes lmsDocLift {
          0% {
            transform: translateY(10px) scale(0.92);
            opacity: 0;
          }
          20% {
            transform: translateY(4px) scale(1);
            opacity: 1;
          }
          70% {
            transform: translateY(-16px) scale(0.95);
            opacity: 0.95;
          }
          100% {
            transform: translateY(-24px) scale(0.8);
            opacity: 0;
          }
        }
        @keyframes lmsSyncDot {
          0% {
            transform: translateY(8px) scale(0.6);
            opacity: 0;
          }
          35% {
            opacity: 1;
            transform: translateY(0px) scale(1.1);
          }
          75% {
            opacity: 0.9;
            transform: translateY(-8px) scale(0.9);
          }
          100% {
            transform: translateY(-14px) scale(0.5);
            opacity: 0;
          }
        }
        @keyframes lmsCheckDraw {
          0% {
            stroke-dashoffset: 28;
            opacity: 0.3;
          }
          100% {
            stroke-dashoffset: 0;
            opacity: 1;
          }
        }
        @keyframes lmsCloudPop {
          0% {
            transform: scale(0.94);
          }
          50% {
            transform: scale(1.06);
          }
          100% {
            transform: scale(1);
          }
        }
        .lms-doc-lift {
          animation: lmsDocLift 1.7s cubic-bezier(0.4, 0, 0.2, 1) infinite;
        }
        .lms-sync-dot-1 {
          animation: lmsSyncDot 1.4s ease-in-out infinite 0s;
        }
        .lms-sync-dot-2 {
          animation: lmsSyncDot 1.4s ease-in-out infinite 0.22s;
        }
        .lms-sync-dot-3 {
          animation: lmsSyncDot 1.4s ease-in-out infinite 0.44s;
        }
        .lms-check-draw {
          stroke-dasharray: 28;
          stroke-dashoffset: 0;
          animation: lmsCheckDraw 0.45s cubic-bezier(0.22, 1, 0.36, 1) forwards;
        }
        .lms-cloud-pop {
          animation: lmsCloudPop 0.45s ease-out;
        }
      `}</style>

      <div className="relative overflow-hidden rounded-2xl border border-slate-700/70 bg-[#111827] text-slate-100 shadow-[0_20px_50px_rgba(0,0,0,0.5)] backdrop-blur-xl">
        {/* Top-right controls */}
        <div className="absolute top-3 right-3 flex items-center gap-1.5 z-10">
          {uploads.length > 1 && (
            <button
              type="button"
              onClick={() => setQueueExpanded((prev) => !prev)}
              className="inline-flex items-center gap-1 rounded-full bg-slate-800/90 px-2 py-0.5 text-[11px] font-medium text-slate-300 hover:bg-slate-700 hover:text-white transition-colors"
              title="Toggle upload queue"
            >
              <span>{uploads.length} files</span>
              {queueExpanded ? (
                <ChevronDown className="w-3 h-3" />
              ) : (
                <ChevronUp className="w-3 h-3" />
              )}
            </button>
          )}

          {isError && primaryUpload.retryFn && (
            <button
              type="button"
              onClick={() => retryUpload(primaryUpload.id)}
              className="rounded-lg p-1.5 text-sky-400 hover:bg-slate-800 hover:text-sky-300 transition-colors"
              title="Retry upload"
              aria-label="Retry upload"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          )}

          <button
            type="button"
            onClick={() =>
              isUploading
                ? cancelUpload(primaryUpload.id)
                : dismissUpload(primaryUpload.id)
            }
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white transition-colors"
            title={isUploading ? 'Cancel upload' : 'Dismiss'}
            aria-label={isUploading ? 'Cancel upload' : 'Dismiss'}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Main Animation Card Body */}
        <div className="px-6 pt-6 pb-5 flex flex-col items-center text-center">
          {/* Cloud + Circular Progress Ring */}
          <div
            className={`relative flex items-center justify-center w-20 h-20 ${
              isCompleted ? 'lms-cloud-pop' : ''
            }`}
          >
            <svg className="w-20 h-20 -rotate-90" viewBox="0 0 80 80">
              {/* Background ring */}
              <circle
                cx="40"
                cy="40"
                r={RING_RADIUS}
                fill="none"
                stroke="rgba(148, 163, 184, 0.14)"
                strokeWidth="3.2"
              />
              {/* Determinate progress arc */}
              <circle
                cx="40"
                cy="40"
                r={RING_RADIUS}
                fill="none"
                stroke={
                  isCompleted
                    ? '#22c55e'
                    : isError
                      ? '#ef4444'
                      : isCancelled
                        ? '#64748b'
                        : '#38bdf8'
                }
                strokeWidth="3.2"
                strokeLinecap="round"
                strokeDasharray={RING_CIRCUMFERENCE}
                strokeDashoffset={strokeDashoffset}
                style={{ transition: 'stroke-dashoffset 180ms ease-out, stroke 250ms ease' }}
              />
            </svg>

            {/* Cloud Icon Centerpiece */}
            <div className="absolute inset-0 flex items-center justify-center">
              <svg
                viewBox="0 0 48 40"
                className="w-11 h-9 overflow-visible"
                fill="none"
              >
                {/* Cloud outline */}
                <path
                  d="M14.5 32H34.5C39.1944 32 43 28.1944 43 23.5C43 19.1674 39.7568 15.5924 35.5637 15.0686C34.2623 9.86588 29.5582 6 23.95 6C17.3502 6 12 11.3502 12 17.95C12 18.2344 12.01 18.5164 12.0296 18.7958C8.62238 19.7267 6.125 22.8434 6.125 26.5417C6.125 29.5562 9.87462 32 14.5 32Z"
                  stroke={
                    isCompleted
                      ? '#34d399'
                      : isError
                        ? '#f87171'
                        : '#cbd5e1'
                  }
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  fill={
                    isCompleted
                      ? 'rgba(16, 185, 129, 0.14)'
                      : isError
                        ? 'rgba(239, 68, 68, 0.12)'
                        : 'rgba(30, 41, 59, 0.65)'
                  }
                />

                {/* Completed green checkmark */}
                {isCompleted && (
                  <path
                    d="M18.5 22.5L22.3 26.3L30 18.2"
                    stroke="#22c55e"
                    strokeWidth="2.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="lms-check-draw"
                  />
                )}

                {/* Error X inside cloud */}
                {isError && (
                  <path
                    d="M20.5 18.5L27.5 25.5M27.5 18.5L20.5 25.5"
                    stroke="#ef4444"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                  />
                )}
              </svg>
            </div>
          </div>

          {/* Sync Dots Column */}
          <div className="h-8 flex flex-col items-center justify-center gap-1.5 my-0.5">
            {isUploading ? (
              <>
                <span className="w-1.5 h-1.5 rounded-full bg-sky-400 lms-sync-dot-3" />
                <span className="w-1.5 h-1.5 rounded-full bg-sky-400/80 lms-sync-dot-2" />
                <span className="w-1.5 h-1.5 rounded-full bg-blue-500/70 lms-sync-dot-1" />
              </>
            ) : (
              <div className="flex flex-col items-center gap-1.5 opacity-40">
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    isCompleted ? 'bg-emerald-400' : isError ? 'bg-rose-400' : 'bg-slate-500'
                  }`}
                />
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    isCompleted ? 'bg-emerald-400/60' : isError ? 'bg-rose-400/60' : 'bg-slate-600'
                  }`}
                />
              </div>
            )}
          </div>

          {/* Document Lifting Off Upload Tray */}
          <div className="relative flex flex-col items-center justify-end h-8 w-20 mb-3">
            {isUploading && (
              <div className="absolute bottom-2 lms-doc-lift">
                <svg viewBox="0 0 24 28" className="w-5 h-6" fill="none">
                  <path
                    d="M4 3.5C4 2.67157 4.67157 2 5.5 2H14.5L20 7.5V24.5C20 25.3284 19.3284 26 18.5 26H5.5C4.67157 26 4 25.3284 4 24.5V3.5Z"
                    fill="#1e293b"
                    stroke="#38bdf8"
                    strokeWidth="1.8"
                  />
                  <path
                    d="M14 2V8H20"
                    stroke="#38bdf8"
                    strokeWidth="1.8"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M8 14H16M8 18H13"
                    stroke="#7dd3fc"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                  />
                </svg>
              </div>
            )}
            {/* Upload Tray */}
            <div className="w-14 h-1.5 rounded-full bg-slate-700/80 border border-slate-600/50" />
          </div>

          {/* File Name & Live Transfer Metadata */}
          <p
            className="w-full truncate text-sm font-semibold text-white tracking-tight"
            title={primaryUpload.fileName}
          >
            {primaryUpload.fileName}
          </p>

          {isUploading && (
            <p className="mt-1 text-xs font-mono text-slate-400 tabular-nums">
              Uploading {clampedProgress}%
              {totalSize > 0 ? ` · ${formatBytes(totalSize)}` : ''}
              {primaryUpload.speedBps > 0
                ? ` · ${formatSpeed(primaryUpload.speedBps)}`
                : ''}
            </p>
          )}

          {isCompleted && (
            <p className="mt-1 text-xs font-medium text-emerald-400">
              Upload Completed Successfully
              {totalSize > 0 ? ` · ${formatBytes(totalSize)}` : ''}
            </p>
          )}

          {isError && (
            <div className="mt-1.5 flex flex-col items-center gap-1.5">
              <p className="text-xs text-rose-400 line-clamp-2">
                {primaryUpload.error || 'Upload failed'}
              </p>
              {primaryUpload.retryFn && (
                <button
                  type="button"
                  onClick={() => retryUpload(primaryUpload.id)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-rose-500/15 px-3 py-1 text-xs font-medium text-rose-300 hover:bg-rose-500/25 transition-colors"
                >
                  <RotateCcw className="w-3 h-3" />
                  Retry Upload
                </button>
              )}
            </div>
          )}

          {isCancelled && (
            <p className="mt-1 text-xs font-medium text-slate-400">
              Upload Cancelled
            </p>
          )}

          {/* Smooth Animated Bottom Progress Bar */}
          <div className="mt-4 w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
            <div
              className={`h-full rounded-full transition-[width] duration-200 ease-out ${
                isCompleted
                  ? 'bg-gradient-to-r from-emerald-400 to-green-500'
                  : isError
                    ? 'bg-rose-500'
                    : isCancelled
                      ? 'bg-slate-600'
                      : 'bg-gradient-to-r from-sky-400 via-blue-500 to-indigo-500'
              }`}
              style={{ width: `${clampedProgress}%` }}
            />
          </div>
        </div>

        {/* Multi-file queue list */}
        {secondaryUploads.length > 0 && queueExpanded && (
          <div className="border-t border-slate-800 bg-slate-900/70 px-4 py-2.5 max-h-40 overflow-y-auto space-y-2">
            {secondaryUploads.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    {item.status === 'completed' ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    ) : item.status === 'error' ? (
                      <AlertCircle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                    ) : (
                      <span className="w-2 h-2 rounded-full bg-sky-400 animate-pulse shrink-0" />
                    )}
                    <span className="truncate text-slate-200 font-medium">
                      {item.fileName}
                    </span>
                  </div>
                  <div className="mt-1 h-1 w-full rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full transition-[width] duration-200 ${
                        item.status === 'completed'
                          ? 'bg-emerald-400'
                          : item.status === 'error'
                            ? 'bg-rose-500'
                            : 'bg-sky-400'
                      }`}
                      style={{ width: `${item.progress}%` }}
                    />
                  </div>
                </div>

                <span className="font-mono text-[11px] text-slate-400 tabular-nums shrink-0">
                  {item.progress}%
                </span>

                {item.status === 'error' && item.retryFn ? (
                  <button
                    type="button"
                    onClick={() => retryUpload(item.id)}
                    className="p-1 text-sky-400 hover:text-sky-300"
                    title="Retry"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      item.status === 'uploading'
                        ? cancelUpload(item.id)
                        : dismissUpload(item.id)
                    }
                    className="p-1 text-slate-500 hover:text-slate-200"
                    title={item.status === 'uploading' ? 'Cancel' : 'Dismiss'}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
