import { create } from 'zustand';

export type UploadSyncStatus = 'uploading' | 'completed' | 'error' | 'cancelled';

export interface UploadSyncItem {
  id: string;
  fileName: string;
  fileSize: number;
  loadedBytes: number;
  totalBytes: number;
  progress: number;
  speedBps: number;
  status: UploadSyncStatus;
  error?: string;
  startedAt: number;
  lastTickAt: number;
  lastTickLoaded: number;
  completedAt?: number;
  abortFn?: () => void;
  retryFn?: () => Promise<unknown> | void;
}

interface StartUploadParams {
  id?: string;
  fileName: string;
  fileSize: number;
  abortFn?: () => void;
  retryFn?: () => Promise<unknown> | void;
}

interface UploadSyncState {
  uploads: UploadSyncItem[];
  startUpload: (params: StartUploadParams) => string;
  setUploadControls: (
    id: string,
    controls: { abortFn?: () => void; retryFn?: () => Promise<unknown> | void }
  ) => void;
  updateProgress: (id: string, loadedBytes: number, totalBytes: number) => void;
  completeUpload: (id: string) => void;
  failUpload: (id: string, error: string) => void;
  cancelUpload: (id: string) => void;
  retryUpload: (id: string) => void;
  dismissUpload: (id: string) => void;
  clearCompleted: () => void;
}

const autoDismissTimers = new Map<string, ReturnType<typeof setTimeout>>();

function clearAutoDismissTimer(id: string) {
  const existing = autoDismissTimers.get(id);
  if (existing) {
    clearTimeout(existing);
    autoDismissTimers.delete(id);
  }
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let value = bytes;
  let unitIndex = 0;
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }
  if (unitIndex === 0) return `${Math.round(value)} B`;
  return `${value >= 100 ? value.toFixed(0) : value.toFixed(1)} ${units[unitIndex]}`;
}

export function formatSpeed(bps: number): string {
  if (!Number.isFinite(bps) || bps <= 0) return '0 KB/s';
  const units = ['B/s', 'KB/s', 'MB/s', 'GB/s'];
  let value = bps;
  let unitIndex = 0;
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }
  if (unitIndex === 0) return `${Math.round(value)} B/s`;
  return `${value >= 100 ? value.toFixed(0) : value.toFixed(1)} ${units[unitIndex]}`;
}

export function extractFileMetaFromFormData(formData: FormData): {
  fileName: string;
  fileSize: number;
} {
  const files: File[] = [];
  let totalBlobSize = 0;

  formData.forEach((value) => {
    if (value instanceof File) {
      files.push(value);
      totalBlobSize += value.size || 0;
    }
  });

  if (files.length === 1) {
    return {
      fileName: files[0].name || 'upload-file',
      fileSize: files[0].size || totalBlobSize,
    };
  }
  if (files.length > 1) {
    return {
      fileName: `${files[0].name} (+${files.length - 1} more)`,
      fileSize: totalBlobSize,
    };
  }

  return {
    fileName: 'Uploading file',
    fileSize: totalBlobSize,
  };
}

export const useUploadSyncStore = create<UploadSyncState>((set, get) => ({
  uploads: [],

  startUpload: ({ id, fileName, fileSize, abortFn, retryFn }) => {
    const uploadId =
      id || `upload_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    clearAutoDismissTimer(uploadId);

    const now = Date.now();
    const newItem: UploadSyncItem = {
      id: uploadId,
      fileName: fileName || 'Uploading file',
      fileSize: Math.max(0, fileSize || 0),
      loadedBytes: 0,
      totalBytes: Math.max(0, fileSize || 0),
      progress: 0,
      speedBps: 0,
      status: 'uploading',
      startedAt: now,
      lastTickAt: now,
      lastTickLoaded: 0,
      abortFn,
      retryFn,
    };

    set((state) => ({
      uploads: [...state.uploads.filter((u) => u.id !== uploadId), newItem],
    }));

    return uploadId;
  },

  setUploadControls: (id, controls) => {
    set((state) => ({
      uploads: state.uploads.map((item) =>
        item.id === id
          ? {
              ...item,
              abortFn: controls.abortFn ?? item.abortFn,
              retryFn: controls.retryFn ?? item.retryFn,
            }
          : item
      ),
    }));
  },

  updateProgress: (id, loadedBytes, totalBytes) => {
    const now = Date.now();
    set((state) => ({
      uploads: state.uploads.map((item) => {
        if (item.id !== id || item.status !== 'uploading') return item;

        const effectiveTotal = totalBytes > 0 ? totalBytes : item.totalBytes || item.fileSize;
        const safeLoaded = Math.max(0, loadedBytes);
        const rawPercent =
          effectiveTotal > 0 ? Math.round((safeLoaded / effectiveTotal) * 100) : 0;
        // Cap at 99% until server confirms completion
        const progress = Math.min(99, Math.max(item.progress, rawPercent));

        const deltaMs = Math.max(1, now - item.lastTickAt);
        const deltaBytes = Math.max(0, safeLoaded - item.lastTickLoaded);
        let speedBps = item.speedBps;

        if (deltaMs >= 120 || item.speedBps === 0) {
          const instantSpeed = (deltaBytes / deltaMs) * 1000;
          speedBps =
            item.speedBps > 0
              ? item.speedBps * 0.45 + instantSpeed * 0.55
              : instantSpeed;
        }

        const totalElapsedMs = Math.max(1, now - item.startedAt);
        if (speedBps <= 0 && safeLoaded > 0) {
          speedBps = (safeLoaded / totalElapsedMs) * 1000;
        }

        return {
          ...item,
          loadedBytes: safeLoaded,
          totalBytes: effectiveTotal,
          fileSize: item.fileSize > 0 ? item.fileSize : effectiveTotal,
          progress,
          speedBps,
          lastTickAt: deltaMs >= 120 ? now : item.lastTickAt,
          lastTickLoaded: deltaMs >= 120 ? safeLoaded : item.lastTickLoaded,
        };
      }),
    }));
  },

  completeUpload: (id) => {
    clearAutoDismissTimer(id);
    set((state) => ({
      uploads: state.uploads.map((item) =>
        item.id === id
          ? {
              ...item,
              progress: 100,
              loadedBytes: item.totalBytes || item.fileSize,
              status: 'completed',
              completedAt: Date.now(),
              abortFn: undefined,
            }
          : item
      ),
    }));

    const timer = setTimeout(() => {
      autoDismissTimers.delete(id);
      const current = get().uploads.find((u) => u.id === id);
      if (current && current.status === 'completed') {
        get().dismissUpload(id);
      }
    }, 4000);
    autoDismissTimers.set(id, timer);
  },

  failUpload: (id, error) => {
    clearAutoDismissTimer(id);
    set((state) => ({
      uploads: state.uploads.map((item) =>
        item.id === id
          ? {
              ...item,
              status: 'error',
              error: error || 'Upload failed. Please try again.',
              abortFn: undefined,
            }
          : item
      ),
    }));
  },

  cancelUpload: (id) => {
    clearAutoDismissTimer(id);
    const target = get().uploads.find((item) => item.id === id);
    if (target?.abortFn) {
      try {
        target.abortFn();
      } catch {
        // ignore abort errors
      }
    }
    set((state) => ({
      uploads: state.uploads.map((item) =>
        item.id === id
          ? {
              ...item,
              status: 'cancelled',
              abortFn: undefined,
            }
          : item
      ),
    }));

    const timer = setTimeout(() => {
      autoDismissTimers.delete(id);
      const current = get().uploads.find((u) => u.id === id);
      if (current && current.status === 'cancelled') {
        get().dismissUpload(id);
      }
    }, 2000);
    autoDismissTimers.set(id, timer);
  },

  retryUpload: (id) => {
    const target = get().uploads.find((item) => item.id === id);
    if (!target?.retryFn) return;
    const retry = target.retryFn;
    get().dismissUpload(id);
    void retry();
  },

  dismissUpload: (id) => {
    clearAutoDismissTimer(id);
    set((state) => ({
      uploads: state.uploads.filter((item) => item.id !== id),
    }));
  },

  clearCompleted: () => {
    const completed = get().uploads.filter((u) => u.status === 'completed');
    completed.forEach((u) => clearAutoDismissTimer(u.id));
    set((state) => ({
      uploads: state.uploads.filter((u) => u.status !== 'completed'),
    }));
  },
}));
