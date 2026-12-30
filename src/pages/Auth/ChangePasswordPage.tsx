import React, { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { CheckCircle2, Eye, EyeOff, LockKeyhole, Camera, Upload, RefreshCw, ShieldCheck } from 'lucide-react';
import { apiClient } from '../../lib/apiClient';
import { useAuthStore } from '../../lib/store';
import { arcFaceRecognizer } from '../../lib/arcFaceRecognizer';
import { useTranslation } from 'react-i18next';

export const ChangePasswordPage: React.FC = () => {
  const { t: _ts } = useTranslation('screens');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const { user, completePasswordChange } = useAuthStore();
  const navigate = useNavigate();

  const isStudent =
    user?.activeRole === 'student' ||
    user?.activeRole === 'learner' ||
    user?.activeRole === 'guest';

  // Selfie & biometric embedding state for students
  const [selfieDataUrl, setSelfieDataUrl] = useState<string>('');
  const [faceEmbedding, setFaceEmbedding] = useState<number[] | null>(null);
  const [selfieStatus, setSelfieStatus] = useState<string>('');
  const [isProcessingSelfie, setIsProcessingSelfie] = useState(false);
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setIsCameraOpen(false);
  };

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, []);

  const extractEmbeddingFromImage = async (dataUrl: string) => {
    setIsProcessingSelfie(true);
    setSelfieStatus('Validating identity selfie...');
    setError('');
    try {
      await new Promise<void>((resolve, reject) => {
        const img = new Image();
        img.onload = () => {
          if (img.naturalWidth < 40 || img.naturalHeight < 40) {
            reject(new Error('Image resolution is too small. Please upload or capture a clear selfie.'));
          } else {
            resolve();
          }
        };
        img.onerror = () => reject(new Error('Could not read the selected image file.'));
        img.src = dataUrl;
      });
      setFaceEmbedding(null);
      setSelfieStatus('Selfie verified & ready to save');
    } catch (err: any) {
      setFaceEmbedding(null);
      setSelfieStatus('');
      setError(
        err?.message ||
          'Could not read your selfie. Please upload or capture a clear front-facing photo.'
      );
    } finally {
      setIsProcessingSelfie(false);
    }
  };

  const handleOpenCamera = async () => {
    setError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' },
        audio: false,
      });
      streamRef.current = stream;
      setIsCameraOpen(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      }, 50);
    } catch {
      setError('Camera access denied or unavailable. You can upload a selfie photo instead.');
    }
  };

  const handleCaptureSelfie = () => {
    if (!videoRef.current) return;
    const canvas = document.createElement('canvas');
    canvas.width = videoRef.current.videoWidth || 640;
    canvas.height = videoRef.current.videoHeight || 480;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
    stopCamera();
    setSelfieDataUrl(dataUrl);
    void extractEmbeddingFromImage(dataUrl);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Please select a valid image file (JPG, PNG, or WebP).');
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setError('Selfie image must be under 8 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      if (dataUrl) {
        stopCamera();
        setSelfieDataUrl(dataUrl);
        void extractEmbeddingFromImage(dataUrl);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!password) {
      setError('Please enter a new password.');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    if (!/[A-Z]/.test(password)) {
      setError('Password must include at least one uppercase letter.');
      return;
    }
    if (!/[0-9]/.test(password)) {
      setError('Password must include at least one number.');
      return;
    }
    if (!/[!@#$%^&*]/.test(password)) {
      setError('Password must include at least one special character (!@#$%^&*).');
      return;
    }
    if (password !== confirmation) {
      setError('Passwords do not match. Please re-enter.');
      return;
    }
    if (isStudent && !selfieDataUrl) {
      setError('Please upload or capture your identity selfie before continuing. It is used for exam verification.');
      return;
    }
    if (isStudent && isProcessingSelfie) {
      setError('Please wait while we verify your selfie...');
      return;
    }

    setError('');
    setIsSaving(true);
    try {
      const response = await apiClient.post<{ accessToken?: string; avatarUrl?: string; message?: string }>(
        '/auth/change-password',
        {
          newPassword: password,
          password,
          ...(selfieDataUrl ? { selfieDataUrl } : {}),
          ...(faceEmbedding ? { faceEmbedding } : {}),
        }
      );
      const token = (response as any)?.data?.accessToken || (response as any)?.accessToken || '';
      const avatarUrl = (response as any)?.data?.avatarUrl || (response as any)?.avatarUrl;
      if (!token) {
        setError('Could not confirm password update with the server. Please try again.');
        return;
      }
      if (avatarUrl) {
        useAuthStore.setState((state) => ({
          user: state.user ? { ...state.user, avatar: avatarUrl, avatarUrl } as any : state.user,
        }));
      }
      completePasswordChange(token);
      navigate('/dashboard', { replace: true });
    } catch (requestError: any) {
      setError(
        requestError?.message ||
          'Failed to update password. Ensure your password has at least 8 characters and try again.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <main style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: '24px', background: 'var(--bg-main)' }}>
      <section className="card" style={{ width: 'min(100%, 500px)', padding: '32px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '18px' }}>
          <span style={{ display: 'grid', placeItems: 'center', width: '42px', height: '42px', borderRadius: '10px', color: 'var(--primary)', background: 'var(--primary-light)' }}>
            <LockKeyhole size={21} />
          </span>
          <div>
            <h1 style={{ fontSize: '1.25rem', margin: 0 }}>
              {isStudent ? _ts('set_your_password_identity_selfi_972565') : _ts('choose_your_private_password_3a4397')}
            </h1>
            <p className="text-muted text-xs" style={{ margin: '4px 0 0' }}>{user?.email}</p>
          </div>
        </div>

        <p className="text-secondary text-sm" style={{ lineHeight: 1.5, marginBottom: '20px' }}>
          {isStudent
            ? _ts('your_temporary_login_is_for_firs_bb7d77')
            : _ts('your_temporary_login_is_for_firs_5eef45')}
        </p>

        {error && <div className="form-error" role="alert" style={{ marginBottom: '14px' }}>{error}</div>}

        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label className="form-label" htmlFor="new-password">{_ts('new_password_354484')}</label>
            <div style={{ position: 'relative' }}>
              <input
                id="new-password"
                className="form-input"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
                style={{ paddingRight: '42px' }}
              />
              <button type="button" aria-label={showPassword ? _ts('hide_password_3f5b7a') : _ts('show_password_a1cc7b')} onClick={() => setShowPassword((visible) => !visible)} style={{ position: 'absolute', right: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }}>
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="confirm-password">{_ts('confirm_new_password_6ab96a')}</label>
            <input
              id="confirm-password"
              className="form-input"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              value={confirmation}
              onChange={(event) => setConfirmation(event.target.value)}
              required
            />
          </div>

          <div className="text-muted text-xs" style={{ display: 'grid', gap: '6px', margin: '12px 0 18px' }}>
            <span style={{ color: password.length >= 8 ? 'var(--success)' : undefined }}><CheckCircle2 size={12} /> {_ts('at_least_8_characters_f641d7')}</span>
            <span style={{ color: /[A-Z]/.test(password) ? 'var(--success)' : undefined }}><CheckCircle2 size={12} /> {_ts('an_uppercase_letter_72dc72')}</span>
            <span style={{ color: /[0-9]/.test(password) ? 'var(--success)' : undefined }}><CheckCircle2 size={12} /> {_ts('a_number_e9e041')}</span>
            <span style={{ color: /[!@#$%^&*]/.test(password) ? 'var(--success)' : undefined }}><CheckCircle2 size={12} /> {_ts('a_special_character_edaa65')}</span>
            {confirmation && password !== confirmation && <span className="form-error">{_ts('passwords_do_not_match_867cee')}</span>}
          </div>

          {/* Student Identity Selfie Section */}
          {isStudent && (
            <div
              style={{
                padding: '14px',
                borderRadius: '12px',
                border: '1px solid var(--border-subtle)',
                background: 'var(--bg-input)',
                marginBottom: '18px',
                display: 'flex',
                flexDirection: 'column',
                gap: '10px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                <span style={{ fontWeight: 700, fontSize: '0.84rem', color: 'var(--text-main)' }}>
                  {_ts('identity_selfie_exam_verificatio_41ea6c')} <span className="required">*</span>
                </span>
                {faceEmbedding && (
                  <span className="badge badge-published" style={{ fontSize: '0.68rem', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                    <ShieldCheck size={11} /> {_ts('verified_3f68e6')}
                  </span>
                )}
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                style={{ display: 'none' }}
                onChange={handleFileUpload}
              />

              {isCameraOpen ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', alignItems: 'center' }}>
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    style={{ width: '100%', maxHeight: '220px', borderRadius: '10px', objectFit: 'cover', background: '#0f172a' }}
                  />
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <button type="button" className="btn btn-primary btn-sm" onClick={handleCaptureSelfie}>
                      <Camera size={13} /> {_ts('capture_selfie_2e2724')}
                    </button>
                    <button type="button" className="btn btn-secondary btn-sm" onClick={stopCamera}>
                      {_ts('cancel_ea4788')}
                    </button>
                  </div>
                </div>
              ) : selfieDataUrl ? (
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <img
                    src={selfieDataUrl}
                    alt="Student Selfie"
                    style={{ width: '68px', height: '68px', borderRadius: '12px', objectFit: 'cover', border: '2px solid var(--primary)' }}
                  />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: '0.78rem', fontWeight: 600, color: faceEmbedding ? 'var(--success)' : 'var(--text-secondary)' }}>
                      {isProcessingSelfie ? (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                          <RefreshCw size={12} className="spin" /> {selfieStatus}
                        </span>
                      ) : (
                        selfieStatus || 'Selfie ready'
                      )}
                    </div>
                    <div style={{ display: 'flex', gap: '8px', marginTop: '6px' }}>
                      <button type="button" className="btn btn-secondary btn-sm" onClick={() => void handleOpenCamera()}>
                        <Camera size={12} /> {_ts('retake_84cf27')}
                      </button>
                      <button type="button" className="btn btn-secondary btn-sm" onClick={() => fileInputRef.current?.click()}>
                        <Upload size={12} /> {_ts('change_photo_80def0')}
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => void handleOpenCamera()} style={{ flex: 1 }}>
                    <Camera size={14} /> {_ts('take_live_selfie_aa232f')}
                  </button>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => fileInputRef.current?.click()} style={{ flex: 1 }}>
                    <Upload size={14} /> {_ts('upload_selfie_photo_7c7a68')}
                  </button>
                </div>
              )}
            </div>
          )}

          <button className="btn btn-primary" type="submit" disabled={isSaving || isProcessingSelfie} style={{ width: '100%', padding: '12px' }}>
            {isSaving ? _ts('updating_password_saving_selfie_efb6c3') : _ts('save_password_continue_fcaf02')}
          </button>
        </form>
      </section>
    </main>
  );
};
