import { useState, useRef, useCallback, useEffect } from 'react';
import { apiClient } from './apiClient';

export interface RecorderState {
  isRecording: boolean;
  isPaused: boolean;
  duration: number; // in seconds
  activeSessionId: string | null;
  activeSessionTitle: string | null;
  isUploading: boolean;
  uploadProgress: number;
  error: string | null;
  hasAudio: boolean;
  recordingQuality: '720p' | 'source' | null;
}

export function useScreenRecorder() {
  const [state, setState] = useState<RecorderState>({
    isRecording: false,
    isPaused: false,
    duration: 0,
    activeSessionId: null,
    activeSessionTitle: null,
    isUploading: false,
    uploadProgress: 0,
    error: null,
    hasAudio: false,
    recordingQuality: null,
  });

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const combinedStreamRef = useRef<MediaStream | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const timerIntervalRef = useRef<any>(null);
  const durationRef = useRef<number>(0);
  const originalTitleRef = useRef<string | null>(null);

  // Sync browser tab title while recording so host sees status from Google Meet tab
  useEffect(() => {
    if (state.isRecording) {
      if (originalTitleRef.current === null) {
        originalTitleRef.current = document.title;
      }
      const mins = Math.floor(state.duration / 60).toString().padStart(2, '0');
      const secs = (state.duration % 60).toString().padStart(2, '0');
      document.title = `${state.isPaused ? 'PAUSED' : 'REC'} ${mins}:${secs} — ${state.activeSessionTitle || 'Live Class'}`;
    } else if (originalTitleRef.current !== null) {
      document.title = originalTitleRef.current;
      originalTitleRef.current = null;
    }
  }, [state.isRecording, state.isPaused, state.duration, state.activeSessionTitle]);

  // Clean up timer on unmount
  useEffect(() => {
    return () => {
      if (originalTitleRef.current !== null) {
        document.title = originalTitleRef.current;
      }
      if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
      if (combinedStreamRef.current) {
        combinedStreamRef.current.getTracks().forEach((t) => t.stop());
      }
      if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
        audioContextRef.current.close().catch(() => {});
      }
    };
  }, []);

  const getSupportedMimeType = (): string => {
    const types = [
      'video/webm;codecs=vp9,opus',
      'video/webm;codecs=vp8,opus',
      'video/webm',
      'video/mp4;codecs=avc1,mp4a.40.2',
      'video/mp4',
    ];
    for (const t of types) {
      if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(t)) {
        return t;
      }
    }
    return '';
  };

  /**
   * Start recording the Google Meet tab / screen and optional microphone audio
   * Capture up to 720p HD at 30fps with synchronized audio mixing
   */
  const startRecording = useCallback(
    async (session: { id: string; title: string; withMic?: boolean }) => {
      try {
        setState((prev) => ({ ...prev, error: null }));
        durationRef.current = 0;

        if (!window.isSecureContext || !navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) {
          throw new Error(
            `Screen recording is blocked on ${window.location.origin} because browsers require HTTPS or http://localhost. Please open the LMS over HTTPS to record.`
          );
        }

        // 1. Capture Google Meet tab / screen stream constrained to 720p HD resolution (1280x720)
        const screenStream = await navigator.mediaDevices.getDisplayMedia({
          video: {
            displaySurface: 'browser',
            width: { ideal: 1280, max: 1280 },
            height: { ideal: 720, max: 720 },
            frameRate: { ideal: 30, max: 30 },
          } as any,
          audio: true, // Captures tab audio (Google Meet voices)
        });

        // 2. Optionally capture microphone to mix instructor voice
        let micStream: MediaStream | null = null;
        if (session.withMic !== false) {
          try {
            micStream = await navigator.mediaDevices.getUserMedia({
              audio: {
                echoCancellation: true,
                noiseSuppression: true,
                autoGainControl: true,
              },
            });
          } catch (micErr) {
            console.warn('[ScreenRecorder] Mic access skipped or rejected:', micErr);
          }
        }

        // 3. Audio Mixing using Web Audio API with explicit AudioContext resume
        const audioTracks: MediaStreamTrack[] = [];
        const hasScreenAudio = screenStream.getAudioTracks().length > 0;
        const hasMicAudio = Boolean(micStream && micStream.getAudioTracks().length > 0);
        let audioActive = false;

        if (hasScreenAudio || hasMicAudio) {
          try {
            const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
            const audioCtx = new AudioCtx();
            // Resume suspended context (modern Chromium autoplay policy requirement)
            if (audioCtx.state === 'suspended') {
              await audioCtx.resume();
            }
            audioContextRef.current = audioCtx;
            const destination = audioCtx.createMediaStreamDestination();

            if (hasScreenAudio) {
              const screenSource = audioCtx.createMediaStreamSource(screenStream);
              screenSource.connect(destination);
            }
            if (hasMicAudio && micStream) {
              const micSource = audioCtx.createMediaStreamSource(micStream);
              micSource.connect(destination);
            }

            const mixedTrack = destination.stream.getAudioTracks()[0];
            if (mixedTrack) {
              audioTracks.push(mixedTrack);
              audioActive = true;
            }
          } catch (mixErr) {
            console.warn('[ScreenRecorder] AudioContext mixing fallback to direct tracks:', mixErr);
            if (hasScreenAudio) {
              audioTracks.push(screenStream.getAudioTracks()[0]);
              audioActive = true;
            } else if (hasMicAudio && micStream) {
              audioTracks.push(micStream.getAudioTracks()[0]);
              audioActive = true;
            }
          }
        }

        // 4. Combine 720p Video + Mixed Audio
        const videoTrack = screenStream.getVideoTracks()[0];
        const recordingQuality = (videoTrack.getSettings().height || 0) >= 720 ? '720p' : 'source';
        const combinedStream = new MediaStream([videoTrack, ...audioTracks]);
        combinedStreamRef.current = combinedStream;

        // 5. Setup MediaRecorder with an HD target bitrate and synchronized audio
        const mimeType = getSupportedMimeType();
        const options: MediaRecorderOptions = {
          ...(mimeType ? { mimeType } : {}),
          videoBitsPerSecond: 3000000,
          audioBitsPerSecond: 128000,  // 128 kbps stereo audio
        };
        const mediaRecorder = new MediaRecorder(combinedStream, options);
        mediaRecorderRef.current = mediaRecorder;
        recordedChunksRef.current = [];

        mediaRecorder.ondataavailable = (event) => {
          if (event.data && event.data.size > 0) {
            recordedChunksRef.current.push(event.data);
          }
        };

        // Handle user clicking "Stop Sharing" on Chrome's floating bar
        videoTrack.onended = () => {
          if (mediaRecorder.state !== 'inactive') {
            stopRecording();
          }
        };

        mediaRecorder.start(1000); // chunk every 1 second

        // Start timer
        if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
        timerIntervalRef.current = setInterval(() => {
          durationRef.current += 1;
          setState((prev) => ({ ...prev, duration: prev.duration + 1 }));
        }, 1000);

        setState({
          isRecording: true,
          isPaused: false,
          duration: 0,
          activeSessionId: session.id,
          activeSessionTitle: session.title,
          isUploading: false,
          uploadProgress: 0,
          error: null,
          hasAudio: audioActive,
          recordingQuality,
        });

        return { success: true, hasAudio: audioActive };
      } catch (err: any) {
        if (err.name === 'NotAllowedError') {
          console.log('[ScreenRecorder] User cancelled screen selection dialog.');
          return { success: false, cancelled: true };
        }
        console.error('[ScreenRecorder] Failed to start screen recording:', err);
        setState((prev) => ({ ...prev, error: err.message || 'Failed to start screen recording' }));
        return { success: false, error: err.message };
      }
    },
    []
  );

  /**
   * Pause recording
   */
  const pauseRecording = useCallback(() => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      mediaRecorderRef.current.pause();
      if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
      setState((prev) => ({ ...prev, isPaused: true }));
    }
  }, []);

  /**
   * Resume recording
   */
  const resumeRecording = useCallback(() => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'paused') {
      mediaRecorderRef.current.resume();
      if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = setInterval(() => {
        durationRef.current += 1;
        setState((prev) => ({ ...prev, duration: prev.duration + 1 }));
      }, 1000);
      setState((prev) => ({ ...prev, isPaused: false }));
    }
  }, []);

  /**
   * Stop recording, compile video blob, and upload to the session backend
   */
  const stopRecording = useCallback(async (): Promise<{ success: boolean; recordingUrl?: string; error?: string }> => {
    if (timerIntervalRef.current) {
      clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }

    const currentSessionId = state.activeSessionId;
    const currentSessionTitle = state.activeSessionTitle || 'Live Session';

    return new Promise((resolve) => {
      const recorder = mediaRecorderRef.current;
      if (!recorder || recorder.state === 'inactive') {
        resolve({ success: false, error: 'No active recording found' });
        return;
      }

      recorder.onstop = async () => {
        try {
          setState((prev) => ({ ...prev, isUploading: true, uploadProgress: 15 }));

          // Stop all media tracks
          if (combinedStreamRef.current) {
            combinedStreamRef.current.getTracks().forEach((t) => t.stop());
            combinedStreamRef.current = null;
          }
          if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
            audioContextRef.current.close().catch(() => {});
            audioContextRef.current = null;
          }

          const mimeType = recorder.mimeType || 'video/webm';
          const blob = new Blob(recordedChunksRef.current, { type: mimeType });
          if (blob.size === 0) {
            setState((prev) => ({
              ...prev,
              isRecording: false,
              isUploading: false,
              error: 'Recorded video was empty. Please ensure screen/tab sharing was active.',
              recordingQuality: null,
            }));
            resolve({ success: false, error: 'Recorded video was empty' });
            return;
          }
          const extension = mimeType.includes('mp4') ? 'mp4' : 'webm';
          const sanitizedTitle = currentSessionTitle.replace(/[^a-zA-Z0-9_-]/g, '_');
          const fileName = `${sanitizedTitle}_${Date.now()}.${extension}`;
          const file = new File([blob], fileName, { type: mimeType });

          // Automatically save a local backup copy directly onto the host's device (Downloads)
          try {
            const localUrl = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.style.display = 'none';
            a.href = localUrl;
            a.download = `Lecture_Recording_${sanitizedTitle}_${new Date().toISOString().slice(0, 10)}.${extension}`;
            document.body.appendChild(a);
            a.click();
            setTimeout(() => {
              if (document.body.contains(a)) document.body.removeChild(a);
              URL.revokeObjectURL(localUrl);
            }, 1000);
          } catch (dlErr) {
            console.warn('[ScreenRecorder] Device auto-download fallback:', dlErr);
          }

          if (!currentSessionId) {
            setState((prev) => ({ ...prev, isRecording: false, isUploading: false, hasAudio: false }));
            resolve({ success: false, error: 'No session linked to recording' });
            return;
          }

          setState((prev) => ({ ...prev, uploadProgress: 45 }));

          const durationSec = durationRef.current || state.duration || 0;
          const durationMin = Math.max(1, Math.round(durationSec / 60));

          const buildUploadForm = () => {
            const fd = new FormData();
            fd.append('video', file);
            fd.append('durationSeconds', String(durationSec));
            fd.append('durationMinutes', String(durationMin));
            fd.append('recordingQuality', state.recordingQuality || 'source');
            return fd;
          };

          // Upload to LMS backend with automatic retry on transient network/5xx/401 errors
          let res: any = null;
          let lastUploadErr: any = null;
          for (let attempt = 0; attempt < 3; attempt++) {
            try {
              res = await apiClient.upload<any>(
                `/live-sessions/${currentSessionId}/recording-upload`,
                buildUploadForm()
              );
              lastUploadErr = null;
              break;
            } catch (err: any) {
              lastUploadErr = err;
              const status = err?.statusCode ?? err?.status ?? 0;
              if (status >= 400 && status < 500 && status !== 401 && status !== 408 && status !== 429) {
                break;
              }
              if (attempt < 2) {
                await new Promise((r) => setTimeout(r, 1000 * (attempt + 1)));
              }
            }
          }
          if (lastUploadErr) {
            throw lastUploadErr;
          }

          setState((prev) => ({
            ...prev,
            isRecording: false,
            isPaused: false,
            isUploading: false,
            uploadProgress: 100,
            activeSessionId: null,
            activeSessionTitle: null,
            hasAudio: false,
            recordingQuality: null,
          }));

          const recordingUrl = res?.data?.recordingUrl || res?.data?.session?.recordingUrl;
          resolve({ success: true, recordingUrl });
        } catch (uploadErr: any) {
          console.error('[ScreenRecorder] Upload failed:', uploadErr);
          setState((prev) => ({
            ...prev,
            isRecording: false,
            isUploading: false,
            error: uploadErr?.message || 'Failed to upload recorded video',
            recordingQuality: null,
          }));
          resolve({ success: false, error: uploadErr?.message || 'Upload failed' });
        }
      };

      recorder.stop();
    });
  }, [state.activeSessionId, state.activeSessionTitle, state.recordingQuality]);

  const cancelRecording = useCallback(() => {
    if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
    if (combinedStreamRef.current) {
      combinedStreamRef.current.getTracks().forEach((t) => t.stop());
      combinedStreamRef.current = null;
    }
    if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
      audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    mediaRecorderRef.current = null;
    recordedChunksRef.current = [];
    durationRef.current = 0;
    setState({
      isRecording: false,
      isPaused: false,
      duration: 0,
      activeSessionId: null,
      activeSessionTitle: null,
      isUploading: false,
      uploadProgress: 0,
      error: null,
      hasAudio: false,
      recordingQuality: null,
    });
  }, []);

  return {
    state,
    startRecording,
    pauseRecording,
    resumeRecording,
    stopRecording,
    cancelRecording,
  };
}

