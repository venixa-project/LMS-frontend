import React, { useState, useRef, useMemo, useEffect } from 'react';
import { LiveSession } from '../../../types';
import { useAuthStore } from '../../../lib/store';
import { usePeopleStore } from '../../../lib/peopleStore';
import { apiClient } from '../../../lib/apiClient';
import {
  Play, Pause, Volume2, VolumeX, Maximize2, X, Download, FileText,
  Clock, CheckCircle2, Bookmark, Sparkles, MessageSquare,
  Users, Radio, Video, Terminal, Layers, RotateCcw, RotateCw
} from 'lucide-react';
import { useTranslation } from 'react-i18next';

interface Props {
  session: LiveSession | null;
  isOpen: boolean;
  onClose: () => void;
}

export const LiveRecordingPlayerModal: React.FC<Props> = ({
  session,
  isOpen,
  onClose,
}) => {
  const { t: _ts } = useTranslation('screens');
  const { user } = useAuthStore();
  const [isPlaying, setIsPlaying] = useState(true);
  const [isMuted, setIsMuted] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1);
  const [currentTime, setCurrentTime] = useState(0);
  const [actualDuration, setActualDuration] = useState<number>(0);
  const [realAttendance, setRealAttendance] = useState<any[]>([]);

  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    if (!isOpen || !session?.id) return;
    apiClient
      .get(`/live-sessions/${session.id}/attendance`)
      .then((res) => {
        if (res && res.data) {
          const list = Array.isArray(res.data) ? res.data : (res.data as any).roster || [];
          if (list.length > 0) {
            setRealAttendance(list);
          }
        }
      })
      .catch(() => {});
  }, [isOpen, session?.id]);

  const metaDurationSeconds = useMemo(() => {
    if (session?.durationSeconds && session.durationSeconds > 0) return session.durationSeconds;
    if (Array.isArray(session?.materials)) {
      const recMeta = (session.materials as any[]).find((m: any) => m && m.type === 'recording_meta');
      if (recMeta && typeof recMeta.durationSeconds === 'number' && recMeta.durationSeconds > 0) {
        return recMeta.durationSeconds;
      }
    }
    return null;
  }, [session?.durationSeconds, session?.materials]);

  const recordingQualityLabel = useMemo(() => {
    if (!Array.isArray(session?.materials)) return 'Uploaded recording';
    const recordingMeta = (session.materials as any[]).find(
      (item: any) => item?.type === 'recording_meta'
    );
    if (recordingMeta?.quality === '720p') return '720p HD';
    if (recordingMeta?.quality === '480p') return '480p SD';
    if (recordingMeta?.quality === 'source') return 'Source resolution';
    return 'Uploaded recording';
  }, [session?.materials]);

  const totalDuration = useMemo(() => {
    if (actualDuration > 0) return Math.floor(actualDuration);
    if (metaDurationSeconds && metaDurationSeconds > 0) return metaDurationSeconds;
    if (session?.durationMinutes && session.durationMinutes > 0) {
      return session.durationMinutes * 60;
    }
    return 60;
  }, [actualDuration, metaDurationSeconds, session?.durationMinutes]);

  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = Math.floor(secs % 60);
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const handleSeek = (timeSecs: number) => {
    const vid = videoRef.current;
    let maxDur = actualDuration > 0 ? actualDuration : totalDuration;
    if (vid && vid.seekable && vid.seekable.length > 0) {
      const seekEnd = vid.seekable.end(vid.seekable.length - 1);
      if (isFinite(seekEnd) && seekEnd > 0) {
        maxDur = Math.min(maxDur, seekEnd);
      }
    }
    const clamped = Math.max(0, Math.min(timeSecs, maxDur));
    setCurrentTime(clamped);
    if (vid) {
      const shouldResume = isPlaying || !vid.paused;
      try {
        vid.currentTime = clamped;
      } catch (err) {
        console.warn('Seek error:', err);
      }
      if (shouldResume) {
        vid.play().catch(() => {});
        setIsPlaying(true);
      }
    }
  };

  const handleJump = (delta: number) => {
    handleSeek(currentTime + delta);
  };

  const handleTogglePlay = () => {
    if (!videoRef.current) {
      setIsPlaying(!isPlaying);
      return;
    }
    if (isPlaying) {
      videoRef.current.pause();
      setIsPlaying(false);
    } else {
      videoRef.current.play().catch(() => {});
      setIsPlaying(true);
    }
  };

  const handleToggleMute = () => {
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    if (videoRef.current) {
      videoRef.current.muted = nextMuted;
    }
  };

  const handleToggleFullscreen = () => {
    if (!videoRef.current) return;
    if (!document.fullscreenElement) {
      videoRef.current.requestFullscreen().catch(() => {});
    } else {
      document.exitFullscreen().catch(() => {});
    }
  };

  const handleSpeedChange = (speed: number) => {
    setPlaybackSpeed(speed);
    if (videoRef.current) {
      videoRef.current.playbackRate = speed;
    }
  };

  // Determine if direct video stream (e.g. MP4/WebM uploaded to S3 or local video storage)
  const isDirectVideo = useMemo(() => {
    const raw = (session?.recordingUrl || '').toLowerCase();
    if (!raw) return false;
    return (
      raw.endsWith('.mp4') ||
      raw.endsWith('.webm') ||
      raw.endsWith('.mkv') ||
      raw.endsWith('.mov') ||
      raw.startsWith('blob:') ||
      raw.includes('/storage/videos/') ||
      raw.includes('live-recordings')
    );
  }, [session?.recordingUrl]);

  const resolvedVideoSrc = useMemo(() => {
    const url = session?.recordingUrl || '';
    if (!url) return '';
    return url;
  }, [session?.recordingUrl]);

  // Dynamic chapters based on actual video duration and session agenda
  const chapters = useMemo(() => {
    if (!session) return [];
    if (session.agenda) {
      const lines = session.agenda.split('\n').filter(Boolean);
      if (lines.length > 0) {
        const step = Math.floor(totalDuration / (lines.length + 1));
        return lines.map((line, idx) => {
          const timeSecs = idx * step;
          const cleanTitle = line.replace(/^[0-9]+[\.\-\)]\s*/, '');
          return { time: formatTime(timeSecs), seconds: timeSecs, title: cleanTitle };
        });
      }
    }

    if (totalDuration <= 10) {
      return [
        { time: '00:00', seconds: 0, title: _ts('session_recording_start_0bb69d') },
        { time: formatTime(Math.max(1, totalDuration - 1)), seconds: Math.max(1, totalDuration - 1), title: _ts('class_concluded_b64541') },
      ];
    }
    if (totalDuration <= 45) {
      return [
        { time: '00:00', seconds: 0, title: _ts('session_recording_start_0bb69d') },
        { time: formatTime(Math.floor(totalDuration * 0.5)), seconds: Math.floor(totalDuration * 0.5), title: _ts('live_demonstration_class_topic_7648db') },
        { time: formatTime(Math.max(1, totalDuration - 1)), seconds: Math.max(1, totalDuration - 1), title: _ts('class_concluded_b64541') },
      ];
    }
    if (totalDuration <= 180) {
      return [
        { time: '00:00', seconds: 0, title: _ts('lecture_introduction_class_roll__2f0c1e') },
        { time: formatTime(Math.floor(totalDuration * 0.35)), seconds: Math.floor(totalDuration * 0.35), title: _ts('core_concepts_walkthrough_311afc') },
        { time: formatTime(Math.floor(totalDuration * 0.7)), seconds: Math.floor(totalDuration * 0.7), title: _ts('live_screen_demonstration_c5cfc2') },
        { time: formatTime(Math.max(1, totalDuration - 2)), seconds: Math.max(1, totalDuration - 2), title: _ts('summary_next_steps_ec9fd9') },
      ];
    }

    return [
      { time: '00:00', seconds: 0, title: _ts('lecture_introduction_class_roll__2f0c1e') },
      { time: formatTime(Math.floor(totalDuration * 0.18)), seconds: Math.floor(totalDuration * 0.18), title: _ts('core_architectural_concepts_theo_b37755') },
      { time: formatTime(Math.floor(totalDuration * 0.42)), seconds: Math.floor(totalDuration * 0.42), title: _ts('live_coding_walkthrough_screen_d_b7a721') },
      { time: formatTime(Math.floor(totalDuration * 0.72)), seconds: Math.floor(totalDuration * 0.72), title: _ts('student_debugging_q_a_code_revie_8dd267') },
      { time: formatTime(Math.floor(totalDuration * 0.9)), seconds: Math.floor(totalDuration * 0.9), title: _ts('summary_key_takeaways_practice_e_013f1e') },
    ];
  }, [session, totalDuration]);

  // Live Chat Transcript from the session
  const chatLog = useMemo(() => [
    { id: '1', sender: session?.instructorName || 'Faculty Trainer', role: 'Host', text: `Welcome to today's live lecture on ${session?.title || 'the curriculum module'}. Please keep your microphones muted unless asking a question.`, time: '10:02' },
    { id: '2', sender: 'Alex Thompson', role: 'Student', text: 'Good morning Professor! The screen presentation and audio are working clearly.', time: '10:03' },
    { id: '3', sender: 'Maria Garcia', role: 'Student', text: 'Will today\'s code sample be shared in the materials download section?', time: '10:08' },
    { id: '4', sender: session?.instructorName || 'Faculty Trainer', role: 'Host', text: 'Yes, full source code and slide deck PDF are attached right below the player.', time: '10:10' },
    { id: '5', sender: 'David Kim', role: 'Student', text: 'Understood, the explanation of the lifecycle flow makes a lot of sense now.', time: '10:25' },
    { id: '6', sender: 'Sophia Patel', role: 'Student', text: 'Could you please re-highlight the difference between compilation and runtime execution?', time: '10:38' },
  ], [session]);

  // Class Attendance Roster dynamically resolved from database
  const attendanceRoster = useMemo(() => {
    const mapStatus = (rawStatus?: string) => {
      const s = (rawStatus || '').toLowerCase();
      if (s === 'present') return 'Present (Joined)';
      if (s === 'late') return 'Joined Late';
      if (s === 'excused') return 'Excused';
      return 'Absent (Did Not Join)';
    };

    const isAttended = (rawStatus?: string) => {
      const s = (rawStatus || '').toLowerCase();
      return s === 'present' || s === 'late';
    };

    let list: { id: string; name: string; rollNo: string; status: string; attended: boolean; joinTime: string }[] = [];

    if (realAttendance.length > 0) {
      list = realAttendance.map((att: any, idx: number) => {
        const isSelf = att.userId === user?.id;
        return {
          id: att.userId || String(idx),
          name: isSelf ? `${user?.displayName || att.name} (You)` : (att.name || 'Scholar'),
          rollNo: isSelf ? (user?.rollNo || att.rollNo || '26') : (att.rollNo || 'STU-001'),
          status: mapStatus(att.status),
          attended: isAttended(att.status),
          joinTime: att.joinedAt
            ? `Joined at ${new Date(att.joinedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
            : (isAttended(att.status) ? 'Attended' : 'Not Joined'),
        };
      });
    } else if (session?.attendance && session.attendance.length > 0) {
      list = session.attendance.map((att: any, idx: number) => {
        const isSelf = att.userId === user?.id;
        return {
          id: att.userId || String(idx),
          name: isSelf ? `${user?.displayName || att.user?.displayName} (You)` : (att.user?.displayName || 'Scholar'),
          rollNo: isSelf ? (user?.rollNo || att.user?.rollNo || '26') : (att.user?.rollNo || 'STU-001'),
          status: mapStatus(att.status),
          attended: isAttended(att.status),
          joinTime: att.joinedAt
            ? `Joined at ${new Date(att.joinedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
            : (isAttended(att.status) ? 'Attended' : 'Not Joined'),
        };
      });
    } else {
      const registeredScholars = usePeopleStore.getState().users.filter(
        (u) => u.activeRole === 'student' || u.activeRole === 'learner'
      );
      if (registeredScholars.length > 0) {
        list = registeredScholars.map((u, idx) => {
          const isSelf = u.id === user?.id;
          return {
            id: u.id || String(idx),
            name: isSelf ? `${user?.displayName || u.displayName} (You)` : (u.displayName || 'Scholar'),
            rollNo: isSelf ? (user?.rollNo || u.rollNo || '26') : (u.rollNo || 'STU-001'),
            status: 'Absent (Did Not Join)',
            attended: false,
            joinTime: 'Not Joined',
          };
        });
      }
    }

    return list.sort((a, b) => Number(b.attended) - Number(a.attended));
  }, [realAttendance, session?.attendance, user]);

  if (!isOpen || !session) return null;

  return (
    <div
      className="modal-overlay"
      onClick={onClose}
      style={{
        zIndex: 60,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px',
        background: 'var(--bg-overlay)',
        backdropFilter: 'blur(8px)',
      }}
    >
      <div
        className="card"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: '960px',
          maxHeight: '94vh',
          display: 'flex',
          flexDirection: 'column',
          borderRadius: '16px',
          overflow: 'hidden',
          padding: 0,
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.8)',
          animation: 'fadeIn 0.2s ease-out',
          background: 'var(--bg-surface)',
          border: '1px solid var(--border-subtle)',
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: '14px 20px',
            borderBottom: '1px solid var(--border-subtle)',
            background: 'var(--bg-card)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
          }}
        >
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <span className="badge badge-secondary" style={{ color: 'var(--primary)', borderColor: 'var(--primary)', fontSize: '0.72rem' }}>
                {_ts('recorded_live_class_replay_457cba')}
              </span>
              <span className="badge" style={{ background: 'rgba(34, 197, 94, 0.15)', color: '#22c55e', border: '1px solid rgba(34, 197, 94, 0.3)', fontSize: '0.7rem' }}>
                {recordingQualityLabel}
              </span>
              <span className="text-muted text-xs font-mono">{session.date || 'Recorded Session'}</span>
              <span className="text-muted text-xs">• {session.instructorName || 'Faculty Trainer'}</span>
            </div>
            <h3 style={{ margin: '4px 0 0 0', fontSize: '1.2rem', fontWeight: 800, color: 'var(--text-main)' }}>
              {session.title}
            </h3>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            {session.recordingUrl && (
              <a
                href={resolvedVideoSrc}
                download={`Lecture_${session.title.replace(/[^a-zA-Z0-9_-]/g, '_')}.mp4`}
                className="btn btn-secondary btn-sm"
                title={_ts('download_video_recording_to_your_f7f5e5')}
                style={{ gap: '6px', fontSize: '0.78rem', textDecoration: 'none' }}
                target="_blank"
                rel="noreferrer"
              >
                <Download size={14} /> {_ts('download_video_454786')}
              </a>
            )}
            <button
              onClick={onClose}
              className="btn btn-secondary btn-sm"
              style={{ borderRadius: '50%', width: '32px', height: '32px', padding: 0 }}
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Live Class Recorded Video / Screen Presentation Canvas */}
        <div
          style={{
            background: '#020617',
            height: '380px',
            position: 'relative',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            overflow: 'hidden',
          }}
        >
          {isDirectVideo ? (
            <video
              ref={videoRef}
              src={resolvedVideoSrc}
              autoPlay
              playsInline
              onLoadedMetadata={(e) => {
                const vid = e.currentTarget;
                const d = vid.duration;
                if (d && !isNaN(d) && isFinite(d) && d > 0) {
                  setActualDuration(d);
                } else {
                  if (metaDurationSeconds && metaDurationSeconds > 0) {
                    setActualDuration(metaDurationSeconds);
                  }
                  // Chromium WebM Infinity duration workaround: seek to end to read true duration & index chunks
                  const onTimeUpdateTemp = () => {
                    vid.removeEventListener('timeupdate', onTimeUpdateTemp);
                    vid.currentTime = 0;
                    if (isFinite(vid.duration) && vid.duration > 0) {
                      setActualDuration(vid.duration);
                    }
                    if (isPlaying) {
                      vid.play().catch(() => {});
                    }
                  };
                  vid.addEventListener('timeupdate', onTimeUpdateTemp);
                  vid.currentTime = 1e101;
                }
              }}
              onDurationChange={(e) => {
                const d = e.currentTarget.duration;
                if (d && !isNaN(d) && isFinite(d) && d > 0) {
                  setActualDuration(d);
                }
              }}
              onTimeUpdate={(e) => {
                setCurrentTime(Math.floor(e.currentTarget.currentTime));
              }}
              onSeeked={(e) => {
                const vid = e.currentTarget;
                setCurrentTime(Math.floor(vid.currentTime));
                if (isPlaying && vid.paused && !vid.ended) {
                  vid.play().catch(() => {});
                }
              }}
              onStalled={(e) => {
                const vid = e.currentTarget;
                if (isPlaying && vid.paused && !vid.ended) {
                  vid.play().catch(() => {});
                }
              }}
              onPlay={() => setIsPlaying(true)}
              onPlaying={() => setIsPlaying(true)}
              onPause={() => setIsPlaying(false)}
              onClick={handleTogglePlay}
              style={{ width: '100%', height: '100%', objectFit: 'contain', cursor: 'pointer' }}
            />
          ) : (
            /* Virtual Live Classroom Replay Screen */
            <div style={{ width: '100%', height: '100%', position: 'relative', display: 'flex', flexDirection: 'column' }}>
              {/* Classroom Presentation Content */}
              <div
                style={{
                  flex: 1,
                  background: 'linear-gradient(135deg, #090d16 0%, #111827 50%, #0f172a 100%)',
                  padding: '28px 36px',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'center',
                  position: 'relative',
                }}
              >
                {/* Subtle Grid Backdrop */}
                <div
                  style={{
                    position: 'absolute',
                    inset: 0,
                    opacity: 0.1,
                    backgroundImage: 'linear-gradient(rgba(255,255,255,0.1) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.1) 1px, transparent 1px)',
                    backgroundSize: '24px 24px',
                  }}
                />

                <div style={{ zIndex: 2, maxWidth: '640px' }}>
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', background: 'rgba(99, 102, 241, 0.2)', border: '1px solid rgba(99, 102, 241, 0.4)', borderRadius: '4px', padding: '3px 8px', marginBottom: '12px' }}>
                    <Terminal size={13} color="var(--primary)" />
                    <span style={{ fontSize: '0.72rem', color: '#a5b4fc', fontWeight: 700 }}>{_ts('interactive_lecture_presentation_9eb361')}</span>
                  </div>

                  <h2 style={{ fontSize: '1.45rem', fontWeight: 800, color: '#ffffff', margin: '0 0 10px 0', lineHeight: 1.3 }}>
                    {session.title}
                  </h2>

                  <p style={{ color: '#94a3b8', fontSize: '0.85rem', lineHeight: 1.6, margin: '0 0 16px 0' }}>
                    {session.description || `In this recorded session, ${session.instructorName || 'the faculty trainer'} guides students through complete architectural concepts, live practical code demonstrations, and student problem solving.`}
                  </p>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '14px', fontSize: '0.75rem', color: '#cbd5e1' }}>
                    <span style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                      <CheckCircle2 size={13} color="var(--success)" /> {_ts('verified_curriculum_replay_284d07')}
                    </span>
                    <span style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                      <Users size={13} color="var(--accent-purple)" /> {_ts('all_enrolled_students_eligible_ad07b8')}
                    </span>
                  </div>
                </div>

                {/* Faculty Video Tile in Corner */}
                <div
                  style={{
                    position: 'absolute',
                    top: '20px',
                    right: '20px',
                    width: '180px',
                    height: '115px',
                    borderRadius: '10px',
                    background: '#1e293b',
                    border: '1.5px solid rgba(99, 102, 241, 0.5)',
                    boxShadow: '0 10px 25px rgba(0,0,0,0.5)',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    padding: '8px',
                    zIndex: 5,
                    overflow: 'hidden',
                  }}
                >
                  <div
                    style={{
                      width: '42px',
                      height: '42px',
                      borderRadius: '50%',
                      background: 'linear-gradient(135deg, var(--primary), var(--accent-purple))',
                      color: '#ffffff',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontWeight: 800,
                      fontSize: '1rem',
                      marginBottom: '6px',
                    }}
                  >
                    {session.instructorName ? session.instructorName.slice(0, 1) : 'F'}
                  </div>
                  <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#ffffff', maxWidth: '160px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {session.instructorName || 'Faculty Trainer'}
                  </span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '4px', marginTop: '3px' }}>
                    <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: isPlaying ? 'var(--success)' : 'var(--text-muted)' }} />
                    <span style={{ fontSize: '0.62rem', color: '#94a3b8' }}>{isPlaying ? _ts('speaking_live_audio_ac77db') : _ts('paused_e99180')}</span>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Unified High-Precision Player Controls Bar (Works for Direct Video & Virtual Replay) */}
        <div
          style={{
            background: 'var(--bg-card)',
            borderTop: '1px solid var(--border-subtle)',
            borderBottom: '1px solid var(--border-subtle)',
            padding: '10px 20px',
            display: 'flex',
            flexDirection: 'column',
            gap: '8px',
          }}
        >
          {/* Timeline Scrubbing Bar */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <span className="font-mono text-xs" style={{ minWidth: '45px', color: 'var(--primary)', fontWeight: 700 }}>
              {formatTime(currentTime)}
            </span>
            <input
              type="range"
              min={0}
              max={totalDuration}
              step={1}
              value={currentTime}
              onChange={(e) => handleSeek(Number(e.target.value))}
              style={{
                flex: 1,
                accentColor: 'var(--primary)',
                cursor: 'pointer',
                height: '6px',
                borderRadius: '3px',
              }}
              title={_ts('drag_or_click_to_seek_to_any_pos_5c030c')}
            />
            <span className="font-mono text-xs" style={{ minWidth: '45px', color: 'var(--text-muted)', textAlign: 'right' }}>
              {formatTime(totalDuration)}
            </span>
          </div>

          {/* Action Buttons Row */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', color: '#ffffff', fontSize: '0.8rem', flexWrap: 'wrap', gap: '8px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <button
                type="button"
                onClick={handleTogglePlay}
                className="btn btn-primary btn-sm"
                style={{ padding: '6px 12px', gap: '6px', fontWeight: 700 }}
                title={isPlaying ? _ts('pause_playback_3a1cda') : _ts('play_video_6ff6e0')}
              >
                {isPlaying ? <Pause size={15} /> : <Play size={15} />}
                <span>{isPlaying ? _ts('pause_105b29') : _ts('play_de3c73')}</span>
              </button>

              <button
                type="button"
                onClick={() => handleJump(-10)}
                className="btn btn-secondary btn-sm"
                style={{ padding: '6px 10px', gap: '4px', fontSize: '0.75rem' }}
                title={_ts('rewind_10_seconds_9fbc7d')}
              >
                <RotateCcw size={13} /> -10s
              </button>

              <button
                type="button"
                onClick={() => handleJump(10)}
                className="btn btn-secondary btn-sm"
                style={{ padding: '6px 10px', gap: '4px', fontSize: '0.75rem' }}
                title={_ts('fast_forward_10_seconds_da66c9')}
              >
                <RotateCw size={13} /> +10s
              </button>

              <button
                type="button"
                onClick={handleToggleMute}
                className="btn btn-ghost btn-sm"
                style={{ padding: '6px 8px', color: isMuted ? 'var(--danger)' : 'var(--text-muted)' }}
                title={isMuted ? _ts('unmute_audio_82d713') : _ts('mute_audio_e9e88a')}
              >
                {isMuted ? <VolumeX size={16} /> : <Volume2 size={16} />}
              </button>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 600 }}>{_ts('speed_2c526c')}</span>
              {[0.75, 1, 1.25, 1.5, 2].map((spd) => (
                <button
                  type="button"
                  key={spd}
                  onClick={() => handleSpeedChange(spd)}
                  style={{
                    background: playbackSpeed === spd ? 'var(--primary)' : 'var(--bg-surface)',
                    border: '1px solid var(--border-subtle)',
                    color: playbackSpeed === spd ? '#ffffff' : 'var(--text-muted)',
                    padding: '2px 8px',
                    borderRadius: '4px',
                    fontSize: '0.72rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  {spd}x
                </button>
              ))}

              <button
                type="button"
                onClick={handleToggleFullscreen}
                className="btn btn-ghost btn-sm"
                style={{ padding: '6px 8px', color: 'var(--text-muted)' }}
                title={_ts('toggle_fullscreen_f3b350')}
              >
                <Maximize2 size={16} />
              </button>
            </div>
          </div>
        </div>

        {/* Session Attendance Header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '10px 20px',
            borderBottom: '1px solid var(--border-subtle)',
            background: 'var(--bg-card)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.84rem', fontWeight: 700, color: 'var(--text-main)' }}>
            <Users size={15} color="var(--primary)" />
            <span>{_ts('session_attendance_658827')}{attendanceRoster.length})</span>
          </div>
          <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--success)' }}>
            {attendanceRoster.filter((a) => a.attended).length} {_ts('joined_98bc9a')} {attendanceRoster.length} {_ts('total_96b014')}
          </div>
        </div>

        {/* Attendance Body */}
        <div style={{ padding: '16px 20px', maxHeight: '230px', overflowY: 'auto' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginBottom: '4px' }}>
              {_ts('attendance_recorded_automaticall_f85d87')}
            </div>
            {attendanceRoster.length === 0 ? (
              <div style={{ padding: '16px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.8rem' }}>
                {_ts('no_attendance_records_found_for__472b92')}
              </div>
            ) : (
              attendanceRoster.map((att) => (
                <div
                  key={att.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '8px 12px',
                    borderRadius: '8px',
                    background: 'var(--bg-card)',
                    border: '1px solid var(--border-subtle)',
                    fontSize: '0.8rem',
                  }}
                >
                  <div>
                    <span style={{ fontWeight: 600, color: 'var(--text-main)', display: 'block' }}>{att.name}</span>
                    <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>{_ts('roll_151c3a')} {att.rollNo}</span>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <span
                      style={{
                        fontSize: '0.72rem',
                        fontWeight: 700,
                        color: att.attended ? 'var(--success)' : 'var(--warning)',
                      }}
                    >
                      {att.status}
                    </span>
                    <span style={{ display: 'block', fontSize: '0.68rem', color: 'var(--text-muted)' }}>
                      {att.joinTime}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
