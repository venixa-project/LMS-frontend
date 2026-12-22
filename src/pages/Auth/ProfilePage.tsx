import React, { useState, useRef, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuthStore } from '../../lib/store';
import { useThemeStore, ThemePreference } from '../../lib/themeStore';
import { useSignatureStore } from '../../lib/signatureStore';
import {
  User, Mail, Phone, Globe, Clock, Shield, Bell,
  Sliders, Save, KeyRound, CheckCircle2, Lock,
  Sun, Moon, Check, Sparkles, CheckCheck,
  PenTool, RotateCcw, Upload, AlertTriangle, CheckCircle,
  Trophy, Pencil, X, Volume2
} from 'lucide-react';
import { AnimatedAvatar } from '../../components/AnimatedAvatar';
import { useUserAvatar } from '../../lib/avatarStore';
import { apiClient } from '../../lib/apiClient';
import { isValidPhone, sanitizePhoneInput } from '../../lib/validation';
import {
  getNotificationPreferences,
  saveNotificationPreferences,
  playNotificationSound,
} from '../../lib/notificationPrefs';

export const ProfilePage: React.FC = () => {
  const { user, updateUserProfile } = useAuthStore();
  const { preference, resolvedTheme, setTheme } = useThemeStore();
  const { avatarId, setAvatar, avatarMeta, allArchetypes } = useUserAvatar();
  const { getUserSignature, fetchUserSignature, getDefaultSignatoryForUser, saveUserSignature } = useSignatureStore();
  const [searchParams] = useSearchParams();
  const initialTab = searchParams.get('tab') === 'security' ? 'security' : 'general';
  const [activeTab, setActiveTab] = useState<'general' | 'security' | 'preferences' | 'signature'>(initialTab);
  const [avatarSuccess, setAvatarSuccess] = useState(false);
  const [showAvatarModal, setShowAvatarModal] = useState(false);

  // Password Management states
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSuccess, setPasswordSuccess] = useState<string | null>(null);
  const [isUpdatingPassword, setIsUpdatingPassword] = useState(false);
  const { completePasswordChange } = useAuthStore();

  // Portal Switch Passwords (same email -> trainer/student portal)
  const [allowedPortalRoles, setAllowedPortalRoles] = useState<('trainer' | 'student')[]>([]);
  const [baseRoleLabel, setBaseRoleLabel] = useState<string>('');
  const [currentSessionRole, setCurrentSessionRole] = useState<string>('');
  const [configuredPortals, setConfiguredPortals] = useState<{ trainer: boolean; student: boolean }>({
    trainer: false,
    student: false,
  });
  const [selectedPortalRole, setSelectedPortalRole] = useState<'trainer' | 'student'>('student');
  const [portalCurrentPassword, setPortalCurrentPassword] = useState('');
  const [portalNewPassword, setPortalNewPassword] = useState('');
  const [portalConfirmPassword, setPortalConfirmPassword] = useState('');
  const [portalError, setPortalError] = useState<string | null>(null);
  const [portalSuccess, setPortalSuccess] = useState<string | null>(null);
  const [isUpdatingPortal, setIsUpdatingPortal] = useState(false);

  useEffect(() => {
    let cancelled = false;
    apiClient
      .get<{
        baseRole: string;
        currentSessionRole: string;
        allowedPortalRoles: ('trainer' | 'student')[];
        configuredPortals: { trainer: boolean; student: boolean };
      }>('/auth/portal-passwords')
      .then(({ data }) => {
        if (cancelled || !data) return;
        setBaseRoleLabel(data.baseRole || '');
        setCurrentSessionRole(data.currentSessionRole || '');
        const roles = data.allowedPortalRoles || [];
        setAllowedPortalRoles(roles);
        setConfiguredPortals(data.configuredPortals || { trainer: false, student: false });
        if (roles.length > 0 && !roles.includes(selectedPortalRole)) {
          setSelectedPortalRole(roles[0]);
        }
      })
      .catch(() => {
        // Fallback if backend offline or student account
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError(null);
    setPasswordSuccess(null);

    if (!newPassword) {
      setPasswordError('Please enter a new password.');
      return;
    }
    if (newPassword.length < 8) {
      setPasswordError('New password must be at least 8 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('New password and confirmation do not match.');
      return;
    }

    setIsUpdatingPassword(true);
    try {
      const res = await apiClient.post<{ message?: string; accessToken?: string }>('/auth/change-password', {
        currentPassword: currentPassword || undefined,
        newPassword,
        password: newPassword,
      });
      const token = (res as any)?.data?.accessToken || (res as any)?.accessToken;
      if (token) {
        completePasswordChange(token);
      }
      setPasswordSuccess('Password updated in database! Your new password is now active for login.');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err: any) {
      setPasswordError(err?.message || 'Unable to update password. Please verify your current password.');
    } finally {
      setIsUpdatingPassword(false);
    }
  };

  const handleSavePortalPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPortalError(null);
    setPortalSuccess(null);

    if (!portalCurrentPassword) {
      setPortalError('Enter your primary account password to authorize portal password changes.');
      return;
    }
    if (!portalNewPassword || portalNewPassword.length < 8) {
      setPortalError('Portal password must be at least 8 characters long.');
      return;
    }
    if (portalNewPassword !== portalConfirmPassword) {
      setPortalError('Portal password and confirmation do not match.');
      return;
    }

    setIsUpdatingPortal(true);
    try {
      const res = await apiClient.put<{
        configuredPortals?: { trainer: boolean; student: boolean };
      }>('/auth/portal-passwords', {
        portalRole: selectedPortalRole,
        currentPassword: portalCurrentPassword,
        newPassword: portalNewPassword,
      });
      if (res.data?.configuredPortals) {
        setConfiguredPortals(res.data.configuredPortals);
      }
      setPortalSuccess(
        res.message ||
        `${selectedPortalRole === 'trainer' ? 'Faculty / Trainer' : 'Student'} portal password saved! Sign in on the login page using ${user?.email} and this password.`
      );
      setPortalCurrentPassword('');
      setPortalNewPassword('');
      setPortalConfirmPassword('');
    } catch (err: any) {
      setPortalError(err?.message || 'Unable to save portal password.');
    } finally {
      setIsUpdatingPortal(false);
    }
  };

  const handleRemovePortalPassword = async (roleToRemove: 'trainer' | 'student') => {
    setPortalError(null);
    setPortalSuccess(null);
    if (!portalCurrentPassword) {
      setPortalError('Enter your primary account password first to remove a portal switch password.');
      return;
    }
    setIsUpdatingPortal(true);
    try {
      const res = await apiClient.post<{
        configuredPortals?: { trainer: boolean; student: boolean };
      }>('/auth/portal-passwords/remove', {
        portalRole: roleToRemove,
        currentPassword: portalCurrentPassword,
      });
      if (res.data?.configuredPortals) {
        setConfiguredPortals(res.data.configuredPortals);
      }
      setPortalSuccess(res.message || 'Portal switch password removed.');
      setPortalCurrentPassword('');
    } catch (err: any) {
      setPortalError(err?.message || 'Unable to remove portal password.');
    } finally {
      setIsUpdatingPortal(false);
    }
  };

  // Role check: Only students/learners have animated scholar personas & avatar gallery
  const isStudent = user?.activeRole === 'student' || user?.activeRole === 'learner';

  // Form states
  const [firstName, setFirstName] = useState(user?.firstName || 'Sarah');
  const [lastName, setLastName] = useState(user?.lastName || 'Chen');
  const [phone, setPhone] = useState(user?.phone || '+1 555-0101');
  const [timezone, setTimezone] = useState(user?.timezone || 'America/New_York');
  const [locale, setLocale] = useState(user?.locale || 'en-US');
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [isProfileLoading, setIsProfileLoading] = useState(true);
  const [isProfileSaving, setIsProfileSaving] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    apiClient.get<{
      firstName: string;
      lastName: string;
      displayName: string;
      phone: string | null;
      timezone: string;
      locale: string;
      avatarUrl: string | null;
    }>('/auth/me').then(({ data }) => {
      if (cancelled) return;
      setFirstName(data.firstName);
      setLastName(data.lastName);
      setPhone(data.phone || '');
      setTimezone(data.timezone);
      setLocale(data.locale);
      updateUserProfile({
        firstName: data.firstName,
        lastName: data.lastName,
        displayName: data.displayName,
        phone: data.phone || undefined,
        timezone: data.timezone,
        locale: data.locale,
        avatar: data.avatarUrl || undefined,
      });
    }).catch((error: unknown) => {
      if (!cancelled) {
        setProfileError(error instanceof Error ? error.message : 'Unable to load your profile.');
      }
    }).finally(() => {
      if (!cancelled) setIsProfileLoading(false);
    });

    return () => {
      cancelled = true;
    };
  }, [updateUserProfile, user?.id]);

  // Digital Signature States
  const existingSig = user ? getUserSignature(user.id) : undefined;
  const defaultSig = getDefaultSignatoryForUser(user);
  const [signatoryName, setSignatoryName] = useState(existingSig?.signatoryName || defaultSig.name || '');
  const [designationTitle, setDesignationTitle] = useState(existingSig?.designationTitle || defaultSig.designation || '');
  const [signatureImage, setSignatureImage] = useState<string | undefined>(existingSig?.signatureImage || defaultSig.signatureImage);
  const [sigMode, setSigMode] = useState<'draw' | 'upload' | 'type'>('type');
  const [typedSigText, setTypedSigText] = useState(existingSig?.signatoryName || defaultSig.name || '');
  const [typedSigFont, setTypedSigFont] = useState<'cursive' | 'serif' | 'formal'>('cursive');
  const [sigSavedSuccess, setSigSavedSuccess] = useState(false);
  const [isDrawing, setIsDrawing] = useState(false);
  const [penColor, setPenColor] = useState<'#0f172a' | '#1e3a8a'>('#0f172a');
  const [penSize, setPenSize] = useState<2 | 3 | 4.5>(3);
  const [strokeCount, setStrokeCount] = useState(0);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const strokesRef = useRef<
    Array<{ color: string; width: number; points: Array<{ x: number; y: number; t: number }> }>
  >([]);
  const activeStrokeRef = useRef<{
    color: string;
    width: number;
    points: Array<{ x: number; y: number; t: number }>;
  } | null>(null);

  // Notification Preferences
  const initialNotifPrefs = getNotificationPreferences(user?.id);
  const [emailAlerts, setEmailAlerts] = useState(initialNotifPrefs.emailAlerts);
  const [inAppAlerts, setInAppAlerts] = useState(initialNotifPrefs.inAppAlerts);
  const [notifPrefsSaved, setNotifPrefsSaved] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    apiClient.get<{ emailAlerts: boolean; inAppAlerts: boolean }>('/auth/notification-preferences')
      .then((res) => {
        if (cancelled) return;
        const prefs = (res as any)?.data || res;
        if (typeof prefs?.emailAlerts === 'boolean' && typeof prefs?.inAppAlerts === 'boolean') {
          setEmailAlerts(prefs.emailAlerts);
          setInAppAlerts(prefs.inAppAlerts);
          saveNotificationPreferences(prefs, user?.id);
        }
      })
      .catch(() => {
        // Fallback to localStorage cached preferences
      });
    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  const handleToggleNotificationPref = async (key: 'emailAlerts' | 'inAppAlerts', nextValue: boolean) => {
    const nextPrefs = {
      emailAlerts: key === 'emailAlerts' ? nextValue : emailAlerts,
      inAppAlerts: key === 'inAppAlerts' ? nextValue : inAppAlerts,
    };
    if (key === 'emailAlerts') setEmailAlerts(nextValue);
    if (key === 'inAppAlerts') setInAppAlerts(nextValue);

    saveNotificationPreferences(nextPrefs, user?.id);
    if (key === 'inAppAlerts' && nextValue) {
      playNotificationSound(user?.id);
    }

    try {
      await apiClient.put('/auth/notification-preferences', nextPrefs);
      setNotifPrefsSaved(
        key === 'emailAlerts'
          ? nextValue
            ? `Email alerts enabled for ${user?.email || 'your account'}`
            : 'Email notifications paused'
          : nextValue
            ? 'In-app alerts & notification sound enabled'
            : 'In-app notification sound muted'
      );
      setTimeout(() => setNotifPrefsSaved(null), 3000);
    } catch {
      setNotifPrefsSaved('Saved locally');
      setTimeout(() => setNotifPrefsSaved(null), 2500);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (phone.trim() && !isValidPhone(phone)) {
      setProfileError('Enter a valid phone number (7-15 digits, no letters).');
      return;
    }
    setIsProfileSaving(true);
    setProfileError(null);
    try {
      const response = await apiClient.patch<{
        firstName: string;
        lastName: string;
        displayName: string;
        phone: string | null;
        timezone: string;
        locale: string;
        avatarUrl: string | null;
      }>('/auth/profile', {
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        displayName: `${firstName.trim()} ${lastName.trim()}`.trim(),
        phone,
        timezone,
        locale,
      });
      updateUserProfile({
        firstName: response.data.firstName,
        lastName: response.data.lastName,
        displayName: response.data.displayName,
        phone: response.data.phone || undefined,
        timezone: response.data.timezone,
        locale: response.data.locale,
        avatar: response.data.avatarUrl || undefined,
      });
      setFirstName(response.data.firstName);
      setLastName(response.data.lastName);
      setSavedSuccess(true);
      window.setTimeout(() => setSavedSuccess(false), 3000);
    } catch (error) {
      setProfileError(error instanceof Error ? error.message : 'Unable to save your profile.');
    } finally {
      setIsProfileSaving(false);
    }
  };

  // Drawing canvas logic (HiDPI + Quadratic Bezier smoothing)
  const redrawSignatureCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    const cssWidth = canvas.width / dpr;
    const cssHeight = canvas.height / dpr;
    ctx.clearRect(0, 0, cssWidth, cssHeight);

    const allStrokes = activeStrokeRef.current
      ? [...strokesRef.current, activeStrokeRef.current]
      : strokesRef.current;

    for (const stroke of allStrokes) {
      const pts = stroke.points;
      if (pts.length === 0) continue;

      ctx.strokeStyle = stroke.color;
      ctx.fillStyle = stroke.color;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      if (pts.length === 1) {
        ctx.beginPath();
        ctx.arc(pts[0].x, pts[0].y, stroke.width / 2, 0, Math.PI * 2);
        ctx.fill();
        continue;
      }

      ctx.lineWidth = stroke.width;
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length - 1; i += 1) {
        const midX = (pts[i].x + pts[i + 1].x) / 2;
        const midY = (pts[i].y + pts[i + 1].y) / 2;
        ctx.quadraticCurveTo(pts[i].x, pts[i].y, midX, midY);
      }
      const last = pts[pts.length - 1];
      ctx.lineTo(last.x, last.y);
      ctx.stroke();
    }
  };

  const syncCanvasResolution = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const dpr = typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 3) : 1;
    const targetW = Math.round(rect.width * dpr);
    const targetH = Math.round(rect.height * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    redrawSignatureCanvas();
  };

  useEffect(() => {
    if (sigMode !== 'draw') return;
    const rafId = requestAnimationFrame(() => syncCanvasResolution());
    const handleResize = () => syncCanvasResolution();
    window.addEventListener('resize', handleResize);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', handleResize);
    };
  }, [sigMode, activeTab]);

  const exportTrimmedSignaturePng = (): string | undefined => {
    const canvas = canvasRef.current;
    if (!canvas || strokesRef.current.length === 0) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return canvas.toDataURL('image/png');

    const { width, height } = canvas;
    const pixels = ctx.getImageData(0, 0, width, height).data;
    let minX = width;
    let minY = height;
    let maxX = -1;
    let maxY = -1;

    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        if (pixels[(y * width + x) * 4 + 3] > 0) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }

    if (maxX < minX || maxY < minY) return undefined;

    const pad = 16;
    const sx = Math.max(0, minX - pad);
    const sy = Math.max(0, minY - pad);
    const sw = Math.min(width - sx, maxX - minX + 1 + pad * 2);
    const sh = Math.min(height - sy, maxY - minY + 1 + pad * 2);

    const out = document.createElement('canvas');
    out.width = sw;
    out.height = sh;
    const outCtx = out.getContext('2d');
    if (!outCtx) return canvas.toDataURL('image/png');
    outCtx.drawImage(canvas, sx, sy, sw, sh, 0, 0, sw, sh);
    return out.toDataURL('image/png');
  };

  const getPointerPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
      t: Date.now(),
    };
  };

  const startDrawing = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    syncCanvasResolution();
    canvas.setPointerCapture?.(e.pointerId);
    const pt = getPointerPoint(e);
    activeStrokeRef.current = {
      color: penColor,
      width: penSize,
      points: [pt],
    };
    setIsDrawing(true);
    redrawSignatureCanvas();
  };

  const draw = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawing || !activeStrokeRef.current) return;
    const pt = getPointerPoint(e);
    const pts = activeStrokeRef.current.points;
    const prev = pts[pts.length - 1];
    if (prev && Math.hypot(pt.x - prev.x, pt.y - prev.y) < 1.5) return;
    pts.push(pt);
    redrawSignatureCanvas();
  };

  const stopDrawing = (e?: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawing) return;
    if (e && canvasRef.current?.hasPointerCapture?.(e.pointerId)) {
      canvasRef.current.releasePointerCapture(e.pointerId);
    }
    setIsDrawing(false);
    if (activeStrokeRef.current && activeStrokeRef.current.points.length > 0) {
      strokesRef.current.push(activeStrokeRef.current);
      setStrokeCount(strokesRef.current.length);
    }
    activeStrokeRef.current = null;
    redrawSignatureCanvas();
    const exported = exportTrimmedSignaturePng();
    if (exported) {
      setSignatureImage(exported);
    }
  };

  const undoStroke = () => {
    if (strokesRef.current.length === 0) return;
    strokesRef.current.pop();
    setStrokeCount(strokesRef.current.length);
    redrawSignatureCanvas();
    setSignatureImage(exportTrimmedSignaturePng());
  };

  const clearCanvas = () => {
    strokesRef.current = [];
    activeStrokeRef.current = null;
    setStrokeCount(0);
    redrawSignatureCanvas();
    setSignatureImage(undefined);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (uploadEvent) => {
      if (typeof uploadEvent.target?.result === 'string') {
        setSignatureImage(uploadEvent.target.result);
      }
    };
    reader.readAsDataURL(file);
  };

  useEffect(() => {
    if (!user?.id) return;
    fetchUserSignature(user.id).then((sig) => {
      if (sig) {
        if (sig.signatoryName) {
          setSignatoryName(sig.signatoryName);
          setTypedSigText(sig.signatoryName);
        }
        if (sig.designationTitle) setDesignationTitle(sig.designationTitle);
        if (sig.signatureImage) setSignatureImage(sig.signatureImage);
      }
    });
  }, [user?.id]);

  const generateTypedSignature = (): string | undefined => {
    if (!typedSigText.trim()) return undefined;
    // Generate clean SVG signature
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="70" viewBox="0 0 240 70">
      <text x="50%" y="65%" text-anchor="middle" font-family="${typedSigFont === 'cursive' ? 'Brush Script MT, cursive' : typedSigFont === 'serif' ? 'Playfair Display, Georgia, serif' : 'Great Vibes, cursive'}" font-size="32" font-style="italic" fill="#0f172a">${typedSigText.trim()}</text>
    </svg>`;
    const encoded = `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
    setSignatureImage(encoded);
    return encoded;
  };

  const handleSaveSignature = (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const resolvedSignatureImage =
      signatureImage || (sigMode === 'type' && typedSigText.trim() ? generateTypedSignature() : undefined);
    saveUserSignature(user.id, {
      signatoryName: signatoryName.trim() || `${user.firstName} ${user.lastName}`,
      designationTitle: designationTitle.trim() || (user.activeRole === 'trainer' ? 'Lead Faculty' : 'Course Creator'),
      signatureImage: resolvedSignatureImage || undefined,
      isConfigured: Boolean((signatoryName.trim() || user.displayName) && resolvedSignatureImage),
    });
    setSigSavedSuccess(true);
    setTimeout(() => setSigSavedSuccess(false), 3500);
  };

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '24px' }}>
        <div>
          <h1 style={{ fontSize: '1.75rem', marginBottom: '4px' }}>Profile & Account Settings</h1>
          <p className="text-secondary text-sm">Manage your personal credentials, security keys, authorized digital signature, and accessibility preferences</p>
        </div>

        {(savedSuccess || sigSavedSuccess) && (
          <div style={{
            background: 'var(--success-bg)',
            border: '1px solid var(--success-border)',
            color: 'var(--success)',
            padding: '8px 16px',
            borderRadius: 'var(--radius-md)',
            fontSize: '0.85rem',
            display: 'flex',
            alignItems: 'center',
            gap: '8px'
          }}>
            <CheckCircle2 size={16} />
            <span>{sigSavedSuccess ? 'Authorized digital signature configured successfully!' : 'Profile settings updated successfully!'}</span>
          </div>
        )}
      </div>

      {/* Tabs */}
      <div className="tabs-nav">
        <button
          className={`tab-btn ${activeTab === 'general' ? 'active' : ''}`}
          onClick={() => setActiveTab('general')}
        >
          <User size={16} />
          General Profile
        </button>
        <button
          className={`tab-btn ${activeTab === 'security' ? 'active' : ''}`}
          onClick={() => setActiveTab('security')}
        >
          <Shield size={16} />
          Password & Security
        </button>
        <button
          className={`tab-btn ${activeTab === 'preferences' ? 'active' : ''}`}
          onClick={() => setActiveTab('preferences')}
        >
          <Sliders size={16} />
          Theme & Notifications
        </button>
        <button
          className={`tab-btn ${activeTab === 'signature' ? 'active' : ''}`}
          onClick={() => setActiveTab('signature')}
        >
          <PenTool size={16} />
          Authorized Signature
        </button>
      </div>

      {activeTab === 'general' && (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: '24px' }}>
            {/* User identity card */}
            <div className="card" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center' }}>
              <div style={{ marginBottom: '12px', position: 'relative' }}>
                <AnimatedAvatar
                  size={96}
                  isCurrentUser={isStudent}
                  interactive={true}
                  name={`${firstName} ${lastName}`}
                />
              </div>
              {isStudent && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setShowAvatarModal(true)}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    marginBottom: '12px',
                    borderRadius: '999px',
                    padding: '4px 12px',
                    fontSize: '0.75rem',
                    fontWeight: 700,
                  }}
                >
                  <Pencil size={12} />
                  Edit Avatar
                </button>
              )}
              <h3 style={{ fontSize: '1.25rem', fontWeight: 800, marginBottom: '2px', color: '#fff' }}>
                {firstName} {lastName}
              </h3>
              {isStudent && (
                <div style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '3px 12px',
                  borderRadius: '999px',
                  background: 'rgba(56, 189, 248, 0.12)',
                  border: '1px solid rgba(56, 189, 248, 0.35)',
                  color: '#38bdf8',
                  fontSize: '0.74rem',
                  fontWeight: 700,
                  marginTop: '4px',
                  marginBottom: '10px'
                }}>
                  <Sparkles size={12} color="#38bdf8" />
                  <span>{avatarMeta.name} &bull; {avatarMeta.title}</span>
                </div>
              )}
              <p className="text-muted text-xs" style={{ marginBottom: '12px', marginTop: isStudent ? '0' : '6px' }}>{user?.email}</p>
              <span className="badge badge-primary" style={{ textTransform: 'capitalize' }}>
                {user?.activeRole.replace('_', ' ')}
              </span>

              <div style={{
                marginTop: '24px',
                width: '100%',
                borderTop: '1px solid var(--border-subtle)',
                paddingTop: '16px',
                textAlign: 'left',
                fontSize: '0.8rem',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px'
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span className="text-muted">Account Status:</span>
                  <span className="badge badge-active">{user?.status || 'Active'}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span className="text-muted">Member Since:</span>
                  <span>Jan 2026</span>
                </div>
              </div>

              {/* Leaderboard Standing Card for Students */}
              {(user?.activeRole === 'student' || user?.activeRole === 'learner' || user?.activeRole === 'guest') && (
                <div
                  style={{
                    marginTop: '16px',
                    width: '100%',
                    background: 'linear-gradient(135deg, rgba(245, 158, 11, 0.12) 0%, rgba(15, 23, 42, 0.85) 100%)',
                    border: '1.5px solid rgba(255, 215, 0, 0.35)',
                    borderRadius: '16px',
                    padding: '18px 16px',
                    textAlign: 'center',
                    boxShadow: '0 8px 24px rgba(0, 0, 0, 0.25)',
                  }}
                >
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', color: '#ffd700', fontSize: '0.75rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '8px' }}>
                    <Trophy size={15} color="#ffd700" />
                    <span>Academy Leaderboard Standing</span>
                  </div>

                  <div style={{ fontSize: '1.75rem', fontWeight: 900, color: '#ffd700', lineHeight: 1.1, marginBottom: '4px' }}>
                    Learner
                  </div>

                  <div style={{ fontSize: '0.82rem', fontWeight: 700, color: '#38bdf8', marginBottom: '8px' }}>
                    0 XP &bull; Active Scholar
                  </div>

                  <p className="text-muted text-xs" style={{ margin: '0 0 14px 0', lineHeight: 1.4 }}>
                    Complete assignments and lessons to earn badges and standing.
                  </p>

                  <button
                    type="button"
                    onClick={() => window.dispatchEvent(new CustomEvent('open-student-leaderboard-popup'))}
                    className="btn btn-primary"
                    style={{
                      width: '100%',
                      background: 'linear-gradient(135deg, #f59e0b, #d97706)',
                      color: '#0f172a',
                      fontWeight: 800,
                      border: 'none',
                      borderRadius: '10px',
                      padding: '10px 14px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '8px',
                      boxShadow: '0 4px 12px rgba(245, 158, 11, 0.3)',
                    }}
                  >
                    <Trophy size={15} />
                    <span>View Leaderboard Pop-Up</span>
                  </button>
                </div>
              )}
            </div>

            {/* Edit form */}
            <div className="card">
              <h3 style={{ fontSize: '1.1rem', marginBottom: '16px' }}>Personal Information</h3>
              {profileError && (
                <div role="alert" className="text-sm" style={{ color: 'var(--danger)', marginBottom: '12px' }}>
                  {profileError}
                </div>
              )}
              <form onSubmit={handleSave}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
                  <div className="form-group">
                    <label className="form-label">First Name</label>
                    <input
                      type="text"
                      className="form-input"
                      value={firstName}
                      onChange={(e) => setFirstName(e.target.value)}
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Last Name</label>
                    <input
                      type="text"
                      className="form-input"
                      value={lastName}
                      onChange={(e) => setLastName(e.target.value)}
                    />
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
                  <div className="form-group">
                    <label className="form-label">
                      <Mail size={14} /> Email Address
                    </label>
                    <input
                      type="email"
                      disabled
                      className="form-input"
                      value={user?.email || 'admin@lms.demo'}
                      style={{ opacity: 0.7, cursor: 'not-allowed' }}
                    />
                    <span className="form-helper">Managed by organizational SSO / directory</span>
                  </div>
                  <div className="form-group">
                    <label className="form-label">
                      <Phone size={14} /> Phone Number
                    </label>
                    <input
                      type="tel"
                      className="form-input"
                      value={phone}
                      onChange={(e) => setPhone(sanitizePhoneInput(e.target.value))}
                    />
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
                  <div className="form-group">
                    <label className="form-label">
                      <Globe size={14} /> Language / Locale
                    </label>
                    <select
                      className="form-select"
                      value={locale}
                      onChange={(e) => setLocale(e.target.value)}
                    >
                      <option value="en-US">English (United States)</option>
                      <option value="en-GB">English (United Kingdom)</option>
                      <option value="es-ES">Español (Spanish)</option>
                      <option value="fr-FR">Français (French)</option>
                      <option value="de-DE">Deutsch (German)</option>
                    </select>
                  </div>
                  <div className="form-group">
                    <label className="form-label">
                      <Clock size={14} /> Timezone
                    </label>
                    <select
                      className="form-select"
                      value={timezone}
                      onChange={(e) => setTimezone(e.target.value)}
                    >
                      <option value="America/New_York">Eastern Time (US & Canada)</option>
                      <option value="America/Chicago">Central Time (US & Canada)</option>
                      <option value="America/Los_Angeles">Pacific Time (US & Canada)</option>
                      <option value="Europe/London">London (GMT+0 / BST)</option>
                      <option value="Asia/Kolkata">India Standard Time (IST)</option>
                      <option value="Asia/Tokyo">Tokyo (JST)</option>
                    </select>
                  </div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '16px' }}>
                  <button type="submit" className="btn btn-primary" disabled={isProfileLoading || isProfileSaving}>
                    <Save size={16} />
                    {isProfileLoading ? 'Loading Profile…' : isProfileSaving ? 'Saving…' : 'Save Changes'}
                  </button>
                </div>
              </form>
            </div>
          </div>

          {/* Animated Avatar Selector Modal - Only shown when user clicks Edit Avatar */}
          {isStudent && showAvatarModal && (
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Choose Your Animated Profile Avatar"
              onClick={() => setShowAvatarModal(false)}
              style={{
                position: 'fixed',
                inset: 0,
                background: 'rgba(2, 6, 23, 0.72)',
                backdropFilter: 'blur(6px)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '20px',
                zIndex: 1000,
              }}
            >
              <div
                className="card kpi-card-animated"
                onClick={(e) => e.stopPropagation()}
                style={{
                  width: '100%',
                  maxWidth: '900px',
                  maxHeight: '85vh',
                  overflowY: 'auto',
                  margin: 0,
                  boxShadow: '0 24px 60px rgba(0, 0, 0, 0.45)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px', flexWrap: 'wrap', gap: '10px' }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <Sparkles size={18} color="var(--primary)" />
                      <h3 style={{ fontSize: '1.15rem', margin: 0, fontWeight: 800 }}>
                        Choose Your Animated Profile Avatar
                      </h3>
                      <span className="badge badge-primary" style={{ fontSize: '0.7rem' }}>
                        Live Persona
                      </span>
                    </div>
                    <p className="text-secondary text-xs" style={{ margin: '4px 0 0' }}>
                      Select an animated vector scholar archetype. Your selection immediately syncs to your personal profile, navigation header, sidebar, and the leaderboard podium.
                    </p>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    {avatarSuccess && (
                      <div
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px',
                          background: 'rgba(16, 185, 129, 0.15)',
                          border: '1px solid rgba(16, 185, 129, 0.4)',
                          color: '#10b981',
                          padding: '4px 12px',
                          borderRadius: '999px',
                          fontSize: '0.75rem',
                          fontWeight: 700,
                        }}
                      >
                        <CheckCheck size={14} />
                        <span>Avatar Synced Everywhere!</span>
                      </div>
                    )}
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => setShowAvatarModal(false)}
                      aria-label="Close avatar selector"
                      style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                    >
                      <X size={14} /> Done
                    </button>
                  </div>
                </div>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fill, minmax(185px, 1fr))',
                    gap: '14px',
                  }}
                >
                  {allArchetypes.map((arch) => {
                    const isSelected = arch.id === avatarId;
                    return (
                      <div
                        key={arch.id}
                        onClick={() => {
                          setAvatar(arch.id);
                          setAvatarSuccess(true);
                          setTimeout(() => setAvatarSuccess(false), 2500);
                        }}
                        style={{
                          background: isSelected
                            ? 'linear-gradient(180deg, rgba(56, 189, 248, 0.15) 0%, rgba(15, 23, 42, 0.9) 100%)'
                            : 'var(--bg-input)',
                          border: isSelected
                            ? '2px solid #38bdf8'
                            : '1.5px solid var(--border-subtle)',
                          borderRadius: '16px',
                          padding: '16px 12px',
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          textAlign: 'center',
                          cursor: 'pointer',
                          transition: 'all 0.25s cubic-bezier(0.16, 1, 0.3, 1)',
                          boxShadow: isSelected
                            ? '0 0 20px rgba(56, 189, 248, 0.3), 0 8px 20px rgba(0,0,0,0.4)'
                            : '0 4px 12px rgba(0,0,0,0.15)',
                          position: 'relative',
                          overflow: 'hidden',
                        }}
                        onMouseEnter={(e) => {
                          if (!isSelected) {
                            e.currentTarget.style.borderColor = 'rgba(56, 189, 248, 0.5)';
                            e.currentTarget.style.transform = 'translateY(-3px)';
                          }
                        }}
                        onMouseLeave={(e) => {
                          if (!isSelected) {
                            e.currentTarget.style.borderColor = 'var(--border-subtle)';
                            e.currentTarget.style.transform = 'translateY(0)';
                          }
                        }}
                      >
                        <AnimatedAvatar
                          avatarId={arch.id}
                          size={60}
                          interactive={true}
                          ringVariant={isSelected ? 'cyan' : 'auto'}
                        />

                        <div style={{ fontWeight: 800, fontSize: '0.92rem', color: isSelected ? '#38bdf8' : '#fff', marginTop: '12px' }}>
                          {arch.name}
                        </div>
                        <div style={{ fontSize: '0.72rem', color: isSelected ? '#93c5fd' : 'var(--text-muted)', marginTop: '2px', lineHeight: 1.3 }}>
                          {arch.title}
                        </div>
                        <div style={{ fontSize: '0.66rem', color: 'var(--text-muted)', marginTop: '6px', minHeight: '32px' }}>
                          {arch.flavor}
                        </div>

                        <div style={{ marginTop: '10px' }}>
                          {isSelected ? (
                            <span
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px',
                                background: 'linear-gradient(135deg, #0284c7, #2563eb)',
                                color: '#fff',
                                fontWeight: 800,
                                fontSize: '0.68rem',
                                padding: '3px 10px',
                                borderRadius: '999px',
                              }}
                            >
                              <Check size={12} strokeWidth={2.5} /> Active Avatar
                            </span>
                          ) : (
                            <span
                              className="btn btn-secondary btn-sm"
                              style={{
                                fontSize: '0.7rem',
                                padding: '2px 10px',
                                borderRadius: '999px',
                              }}
                            >
                              Select
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {activeTab === 'security' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <div className="card">
            <h3 style={{ fontSize: '1.1rem', marginBottom: '8px' }}>Password Management</h3>
            <p className="text-secondary text-sm" style={{ marginBottom: '16px' }}>
              Update your account password or configure single sign-on synchronization.
            </p>

            {passwordError && (
              <div style={{ background: 'var(--danger-bg)', border: '1px solid var(--danger-border)', color: 'var(--danger)', padding: '10px 14px', borderRadius: 'var(--radius-sm)', marginBottom: '16px', fontSize: '0.85rem' }}>
                {passwordError}
              </div>
            )}

            {passwordSuccess && (
              <div style={{ background: 'rgba(16, 185, 129, 0.1)', border: '1px solid rgba(16, 185, 129, 0.3)', color: 'var(--success, #10b981)', padding: '10px 14px', borderRadius: 'var(--radius-sm)', marginBottom: '16px', fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <CheckCircle2 size={16} />
                <span>{passwordSuccess}</span>
              </div>
            )}

            <form onSubmit={handleUpdatePassword}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '16px', marginBottom: '16px' }}>
                <div className="form-group">
                  <label className="form-label">Current Password</label>
                  <input
                    type="password"
                    placeholder="••••••••"
                    className="form-input"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                  />
                  <span className="text-muted text-xs">Optional if first time updating temporary password.</span>
                </div>
                <div className="form-group">
                  <label className="form-label">New Password</label>
                  <input
                    type="password"
                    placeholder="••••••••"
                    className="form-input"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Confirm New Password</label>
                  <input
                    type="password"
                    placeholder="••••••••"
                    className="form-input"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                  />
                </div>
              </div>

              <button
                type="submit"
                className="btn btn-primary btn-sm"
                disabled={isUpdatingPassword}
                style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
              >
                <KeyRound size={14} />
                {isUpdatingPassword ? 'Updating Password...' : 'Update Password'}
              </button>
            </form>
          </div>

          {
            allowedPortalRoles.length > 0 && (
              <div className="card">
                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px', marginBottom: '12px' }}>
                  <div>
                    <h3 style={{ fontSize: '1.1rem', margin: '0 0 4px 0', display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <Shield size={17} color="var(--primary)" />
                      Portal Switch Passwords (Same Email)
                    </h3>
                    <p className="text-secondary text-sm" style={{ margin: 0 }}>
                      Sign in on the login page using <strong>{user?.email}</strong> with a separate portal password to enter another portal directly.
                      {currentSessionRole && baseRoleLabel && currentSessionRole !== baseRoleLabel && (
                        <span> (Currently active in <strong>{currentSessionRole}</strong> session; base role: <strong>{baseRoleLabel}</strong>)</span>
                      )}
                    </p>
                  </div>
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    {allowedPortalRoles.includes('trainer') && (
                      <span className={`badge ${configuredPortals.trainer ? 'badge-active' : 'badge-draft'}`}>
                        Trainer Portal: {configuredPortals.trainer ? 'Configured' : 'Not Set'}
                      </span>
                    )}
                    {allowedPortalRoles.includes('student') && (
                      <span className={`badge ${configuredPortals.student ? 'badge-active' : 'badge-draft'}`}>
                        Student Portal: {configuredPortals.student ? 'Configured' : 'Not Set'}
                      </span>
                    )}
                  </div>
                </div>

                {portalSuccess && (
                  <div style={{ background: 'rgba(16, 185, 129, 0.1)', border: '1px solid rgba(16, 185, 129, 0.3)', color: 'var(--success, #10b981)', padding: '10px 14px', borderRadius: 'var(--radius-sm)', marginBottom: '16px', fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <CheckCircle2 size={16} />
                    <span>{portalSuccess}</span>
                  </div>
                )}

                <form onSubmit={handleSavePortalPassword}>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '16px', marginBottom: '16px' }}>
                    <div className="form-group">
                      <label className="form-label">Target Portal</label>
                      <select
                        className="form-input"
                        value={selectedPortalRole}
                        onChange={(e) => setSelectedPortalRole(e.target.value as 'trainer' | 'student')}
                      >
                        {allowedPortalRoles.includes('trainer') && (
                          <option value="trainer">Faculty / Trainer Portal</option>
                        )}
                        {allowedPortalRoles.includes('student') && (
                          <option value="student">Student Portal</option>
                        )}
                      </select>
                    </div>

                    <div className="form-group">
                      <label className="form-label">Primary Account Password *</label>
                      <input
                        type="password"
                        placeholder="Verify primary password"
                        className="form-input"
                        value={portalCurrentPassword}
                        onChange={(e) => setPortalCurrentPassword(e.target.value)}
                      />
                    </div>

                    <div className="form-group">
                      <label className="form-label">
                        {selectedPortalRole === 'trainer' ? 'Trainer Portal Password *' : 'Student Portal Password *'}
                      </label>
                      <input
                        type="password"
                        placeholder="Min 8 chars (must differ)"
                        className="form-input"
                        value={portalNewPassword}
                        onChange={(e) => setPortalNewPassword(e.target.value)}
                      />
                    </div>

                    <div className="form-group">
                      <label className="form-label">Confirm Portal Password *</label>
                      <input
                        type="password"
                        placeholder="Repeat portal password"
                        className="form-input"
                        value={portalConfirmPassword}
                        onChange={(e) => setPortalConfirmPassword(e.target.value)}
                      />
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
                    <button
                      type="submit"
                      className="btn btn-primary btn-sm"
                      disabled={isUpdatingPortal}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                    >
                      <Lock size={14} />
                      {isUpdatingPortal
                        ? 'Saving Portal Password...'
                        : configuredPortals[selectedPortalRole]
                          ? `Update ${selectedPortalRole === 'trainer' ? 'Trainer' : 'Student'} Password`
                          : `Set ${selectedPortalRole === 'trainer' ? 'Trainer' : 'Student'} Password`}
                    </button>

                    {configuredPortals[selectedPortalRole] && (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        disabled={isUpdatingPortal}
                        onClick={() => handleRemovePortalPassword(selectedPortalRole)}
                      >
                        Disable {selectedPortalRole === 'trainer' ? 'Trainer' : 'Student'} Login
                      </button>
                    )}
                  </div>
                </form>
              </div>
            )
          }
        </div>
      )}

      {
        activeTab === 'preferences' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            {/* Interface Theme Selection */}
            <div className="card">
              <h3 style={{ fontSize: '1.1rem', marginBottom: '4px' }}>Interface Theme</h3>
              <p className="text-secondary text-sm" style={{ marginBottom: '16px' }}>
                Choose your preferred appearance for the LMS platform
              </p>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '14px' }}>
                {[
                  {
                    id: 'light' as ThemePreference,
                    label: 'Light Theme',
                    description: 'Clean, high-visibility daylight appearance',
                    icon: Sun,
                    color: 'var(--warning)'
                  },
                  {
                    id: 'dark' as ThemePreference,
                    label: 'Dark Theme',
                    description: 'Eye-comfort dark palette for low-light environments',
                    icon: Moon,
                    color: 'var(--primary)'
                  }
                ].map((opt) => {
                  const IconComp = opt.icon;
                  const isSelected = preference === opt.id;
                  return (
                    <div
                      key={opt.id}
                      onClick={() => setTheme(opt.id)}
                      style={{
                        background: isSelected ? 'var(--primary-light)' : 'var(--bg-input)',
                        border: `2px solid ${isSelected ? 'var(--primary)' : 'var(--border-subtle)'}`,
                        borderRadius: 'var(--radius-md)',
                        padding: '16px',
                        cursor: 'pointer',
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'space-between',
                        gap: '12px',
                        transition: 'all 0.15s ease'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <div style={{
                          width: '36px',
                          height: '36px',
                          borderRadius: 'var(--radius-sm)',
                          background: 'var(--bg-card)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center'
                        }}>
                          <IconComp size={20} color={opt.color} />
                        </div>
                        {isSelected && (
                          <span className="badge badge-primary" style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', fontSize: '0.7rem' }}>
                            <Check size={11} /> Active
                          </span>
                        )}
                      </div>

                      <div>
                        <div style={{ fontWeight: 700, fontSize: '0.95rem', color: isSelected ? 'var(--primary)' : 'var(--text-main)', marginBottom: '2px' }}>
                          {opt.label}
                        </div>
                        <p className="text-muted text-xs" style={{ margin: 0, lineHeight: 1.35 }}>
                          {opt.description}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="card">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px', flexWrap: 'wrap', gap: '8px' }}>
                <h3 style={{ fontSize: '1.1rem', margin: 0 }}>Notification Preferences</h3>
                {notifPrefsSaved && (
                  <span style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    fontSize: '0.75rem',
                    fontWeight: 700,
                    color: '#10b981',
                    background: 'rgba(16, 185, 129, 0.12)',
                    border: '1px solid rgba(16, 185, 129, 0.35)',
                    padding: '3px 10px',
                    borderRadius: '999px',
                  }}>
                    <CheckCircle2 size={13} /> {notifPrefsSaved}
                  </span>
                )}
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 0', borderBottom: '1px solid var(--border-subtle)', cursor: 'pointer' }}>
                  <div>
                    <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>Email Notifications</div>
                    <div className="text-muted text-xs">
                      Course enrollments, graded submissions, live session invites &amp; announcements sent to <strong>{user?.email}</strong>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={emailAlerts}
                    onChange={(e) => handleToggleNotificationPref('emailAlerts', e.target.checked)}
                    style={{ width: '18px', height: '18px', accentColor: 'var(--primary)', cursor: 'pointer' }}
                  />
                </label>

                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 0', gap: '12px' }}>
                  <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flex: 1, cursor: 'pointer' }}>
                    <div>
                      <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>In-App Alerts &amp; Sound</div>
                      <div className="text-muted text-xs">
                        {inAppAlerts
                          ? 'Play notification chime and show badge indicators for incoming updates'
                          : 'Notification sounds are muted'}
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={inAppAlerts}
                      onChange={(e) => handleToggleNotificationPref('inAppAlerts', e.target.checked)}
                      style={{ width: '18px', height: '18px', accentColor: 'var(--primary)', cursor: 'pointer' }}
                    />
                  </label>
                  {inAppAlerts && (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => playNotificationSound(user?.id)}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', flexShrink: 0 }}
                    >
                      <Volume2 size={14} /> Test Sound
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        )
      }

      {
        activeTab === 'signature' && (
          <div style={{ display: 'grid', gridTemplateColumns: '1.4fr 1fr', gap: '24px' }}>
            {/* Signature Configuration Form */}
            <div className="card">
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '16px' }}>
                <div style={{
                  width: '36px',
                  height: '36px',
                  borderRadius: '8px',
                  background: 'var(--primary-subtle)',
                  color: 'var(--primary)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}>
                  <PenTool size={18} />
                </div>
                <div>
                  <h3 style={{ fontSize: '1.15rem', margin: 0 }}>Authorized Digital Signature</h3>
                  <p className="text-secondary text-xs" style={{ margin: 0 }}>
                    Configure your authorized signatory identity for Course and Assessment certificates
                  </p>
                </div>
              </div>

              <form onSubmit={handleSaveSignature} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
                  <div>
                    <label className="form-label" style={{ fontWeight: 600, fontSize: '0.85rem', display: 'block', marginBottom: '6px' }}>
                      Signatory Full Name *
                    </label>
                    <input
                      type="text"
                      className="form-control"
                      value={signatoryName}
                      onChange={(e) => setSignatoryName(e.target.value)}
                      placeholder="e.g. Dr. James Wilson"
                      required
                      style={{ width: '100%', padding: '8px 12px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-subtle)' }}
                    />
                  </div>
                  <div>
                    <label className="form-label" style={{ fontWeight: 600, fontSize: '0.85rem', display: 'block', marginBottom: '6px' }}>
                      Designation / Official Title *
                    </label>
                    <input
                      type="text"
                      className="form-control"
                      value={designationTitle}
                      onChange={(e) => setDesignationTitle(e.target.value)}
                      placeholder="e.g. Principal Faculty & Curriculum Director"
                      required
                      style={{ width: '100%', padding: '8px 12px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-subtle)' }}
                    />
                  </div>
                </div>

                {/* Mode switch */}
                <div>
                  <label className="form-label" style={{ fontWeight: 600, fontSize: '0.85rem', display: 'block', marginBottom: '6px' }}>
                    Signature Method
                  </label>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <button
                      type="button"
                      className={`btn btn-sm ${sigMode === 'type' ? 'btn-primary' : 'btn-outline'}`}
                      onClick={() => { setSigMode('type'); if (!typedSigText) setTypedSigText(signatoryName); }}
                      style={{ flex: 1 }}
                    >
                      Type Stylized Signature
                    </button>
                    <button
                      type="button"
                      className={`btn btn-sm ${sigMode === 'draw' ? 'btn-primary' : 'btn-outline'}`}
                      onClick={() => setSigMode('draw')}
                      style={{ flex: 1 }}
                    >
                      Draw on Screen
                    </button>
                    <button
                      type="button"
                      className={`btn btn-sm ${sigMode === 'upload' ? 'btn-primary' : 'btn-outline'}`}
                      onClick={() => setSigMode('upload')}
                      style={{ flex: 1 }}
                    >
                      Upload Image
                    </button>
                  </div>
                </div>

                {/* Method 1: Type */}
                {sigMode === 'type' && (
                  <div style={{
                    padding: '16px',
                    background: 'var(--bg-elevated)',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: 'var(--radius-md)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '12px'
                  }}>
                    <div>
                      <label className="form-label text-xs" style={{ display: 'block', marginBottom: '4px' }}>
                        Signatory Text
                      </label>
                      <input
                        type="text"
                        className="form-control"
                        value={typedSigText}
                        onChange={(e) => setTypedSigText(e.target.value)}
                        placeholder="Type your signature name"
                        style={{ width: '100%', padding: '8px 12px' }}
                      />
                    </div>
                    <div>
                      <label className="form-label text-xs" style={{ display: 'block', marginBottom: '4px' }}>
                        Script Style
                      </label>
                      <div style={{ display: 'flex', gap: '8px' }}>
                        {(['cursive', 'serif', 'formal'] as const).map((font) => (
                          <button
                            key={font}
                            type="button"
                            onClick={() => setTypedSigFont(font)}
                            className={`btn btn-sm ${typedSigFont === font ? 'btn-primary' : 'btn-outline'}`}
                            style={{
                              flex: 1,
                              textTransform: 'capitalize',
                              fontFamily: font === 'cursive' ? 'Brush Script MT, cursive' : font === 'serif' ? 'Georgia, serif' : 'cursive',
                              fontSize: '1rem'
                            }}
                          >
                            {font}
                          </button>
                        ))}
                      </div>
                    </div>
                    <button
                      type="button"
                      className="btn btn-sm btn-outline"
                      onClick={generateTypedSignature}
                      style={{ alignSelf: 'flex-start' }}
                    >
                      Generate Signature Mark
                    </button>
                  </div>
                )}

                {/* Method 2: Draw */}
                {sigMode === 'draw' && (
                  <div style={{
                    padding: '16px',
                    background: 'var(--bg-elevated)',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: 'var(--radius-md)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '10px'
                  }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        {/* Ink Color */}
                        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                          {([
                            { color: '#0f172a' as const, label: 'Obsidian' },
                            { color: '#1e3a8a' as const, label: 'Royal Navy' },
                          ]).map((ink) => (
                            <button
                              key={ink.color}
                              type="button"
                              onClick={() => setPenColor(ink.color)}
                              title={`${ink.label} ink`}
                              style={{
                                width: '20px',
                                height: '20px',
                                borderRadius: '50%',
                                background: ink.color,
                                border: penColor === ink.color ? '2px solid var(--primary)' : '2px solid transparent',
                                outline: penColor === ink.color ? '2px solid rgba(99,102,241,0.35)' : 'none',
                                cursor: 'pointer',
                                padding: 0,
                              }}
                            />
                          ))}
                        </div>
                        {/* Pen Thickness */}
                        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                          {([
                            { size: 2 as const, label: 'Fine' },
                            { size: 3 as const, label: 'Med' },
                            { size: 4.5 as const, label: 'Bold' },
                          ]).map((p) => (
                            <button
                              key={p.label}
                              type="button"
                              onClick={() => setPenSize(p.size)}
                              className={`btn btn-xs ${penSize === p.size ? 'btn-primary' : 'btn-outline'}`}
                              style={{ fontSize: '0.7rem', padding: '2px 7px' }}
                            >
                              {p.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <button
                          type="button"
                          onClick={undoStroke}
                          disabled={strokeCount === 0}
                          className="btn btn-xs btn-outline"
                          style={{ display: 'flex', alignItems: 'center', gap: '4px', opacity: strokeCount === 0 ? 0.5 : 1 }}
                        >
                          Undo
                        </button>
                        <button
                          type="button"
                          onClick={clearCanvas}
                          className="btn btn-xs btn-outline"
                          style={{ display: 'flex', alignItems: 'center', gap: '4px' }}
                        >
                          <RotateCcw size={12} /> Clear Pad
                        </button>
                      </div>
                    </div>

                    <div style={{ position: 'relative', width: '100%', height: '165px', background: '#ffffff', borderRadius: 'var(--radius-sm)', border: '1.5px solid var(--border-subtle)', overflow: 'hidden' }}>
                      {/* Subtle signing baseline (excluded from exported PNG) */}
                      <div
                        style={{
                          position: 'absolute',
                          left: '24px',
                          right: '24px',
                          bottom: '34px',
                          borderBottom: '1px dashed rgba(148, 163, 184, 0.55)',
                          pointerEvents: 'none',
                        }}
                      />
                      {strokeCount === 0 && (
                        <div
                          style={{
                            position: 'absolute',
                            inset: 0,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            color: '#94a3b8',
                            fontSize: '0.82rem',
                            pointerEvents: 'none',
                          }}
                        >
                          Sign smoothly above the line (mouse, touch, or stylus)
                        </div>
                      )}
                      <canvas
                        ref={canvasRef}
                        onPointerDown={startDrawing}
                        onPointerMove={draw}
                        onPointerUp={stopDrawing}
                        onPointerCancel={stopDrawing}
                        style={{
                          width: '100%',
                          height: '100%',
                          display: 'block',
                          cursor: 'crosshair',
                          touchAction: 'none',
                        }}
                      />
                    </div>
                  </div>
                )}

                {/* Method 3: Upload */}
                {sigMode === 'upload' && (
                  <div style={{
                    padding: '20px',
                    background: 'var(--bg-elevated)',
                    border: '2px dashed var(--border-subtle)',
                    borderRadius: 'var(--radius-md)',
                    textAlign: 'center'
                  }}>
                    <Upload size={24} style={{ color: 'var(--primary)', marginBottom: '8px' }} />
                    <p className="text-xs" style={{ margin: '0 0 8px 0', fontWeight: 600 }}>
                      Upload transparent PNG or SVG signature image
                    </p>
                    <p className="text-muted text-xs" style={{ margin: '0 0 12px 0' }}>
                      Recommended size: 400x120px with transparent background
                    </p>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/svg+xml"
                      onChange={handleFileUpload}
                      style={{ fontSize: '0.85rem' }}
                    />
                  </div>
                )}

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '8px' }}>
                  <button type="submit" className="btn btn-primary" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <Save size={16} /> Save Authorized Signature
                  </button>
                </div>
              </form>
            </div>

            {/* Signature Preview Card */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div className="card" style={{ background: '#fdfbf7', border: '2px solid #e2e8f0', color: '#0f172a' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
                  <span style={{ fontSize: '0.75rem', fontWeight: 700, letterSpacing: '0.05em', textTransform: 'uppercase', color: '#d97706' }}>
                    Official Certificate Preview
                  </span>
                  <span className={`badge ${signatureImage ? 'badge-success' : 'badge-warning'}`} style={{ fontSize: '0.75rem' }}>
                    {signatureImage ? 'Configured & Active' : 'Unconfigured'}
                  </span>
                </div>

                <div style={{
                  background: '#ffffff',
                  border: '1px solid #e2e8f0',
                  borderRadius: '8px',
                  padding: '24px 20px',
                  textAlign: 'center',
                  boxShadow: '0 2px 8px rgba(0,0,0,0.04)',
                  minHeight: '180px',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'flex-end',
                  alignItems: 'center'
                }}>
                  {signatureImage ? (
                    <div style={{ marginBottom: '8px', height: '60px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <img
                        src={signatureImage}
                        alt="Authorized Signature"
                        style={{ maxHeight: '55px', maxWidth: '220px', objectFit: 'contain' }}
                      />
                    </div>
                  ) : (
                    <div style={{
                      marginBottom: '16px',
                      padding: '8px 12px',
                      borderRadius: '6px',
                      background: '#fffbeb',
                      border: '1px dashed #f59e0b',
                      color: '#92400e',
                      fontSize: '0.8rem',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px'
                    }}>
                      <AlertTriangle size={14} />
                      <span>No signature image uploaded or drawn yet</span>
                    </div>
                  )}

                  {/* Signature Line */}
                  <div style={{ width: '180px', height: '1.5px', background: '#94a3b8', marginBottom: '6px' }} />

                  <div style={{ fontWeight: 800, fontSize: '0.95rem', color: '#0f172a' }}>
                    {signatoryName || 'Authorized Signatory'}
                  </div>
                  <div style={{ fontSize: '0.75rem', color: '#64748b' }}>
                    {designationTitle || 'Lead Faculty & Curriculum Director'}
                  </div>
                  <div style={{ fontSize: '0.65rem', color: '#94a3b8', marginTop: '2px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                    Authorized Signatory
                  </div>
                </div>

                <div style={{ marginTop: '16px', fontSize: '0.75rem', color: '#64748b', lineHeight: 1.4 }}>
                  <strong>VeniLearn Credential Integrity:</strong> When you publish a course or assessment with certificate issuance, this signatory snapshot is affixed to all credentials issued to qualifying learners.
                </div>
              </div>

              <div className="card" style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)' }}>
                <h4 style={{ fontSize: '0.9rem', marginBottom: '6px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <CheckCircle size={15} style={{ color: 'var(--success)' }} />
                  Signatory Requirements
                </h4>
                <ul style={{ margin: 0, paddingLeft: '18px', fontSize: '0.8rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                  <li>Course and assessment certificates require an approved signatory.</li>
                  <li>Admins can select another approved institutional signatory where authorized.</li>
                  <li>Signatory snapshots are frozen at issuance time and persist permanently.</li>
                </ul>
              </div>
            </div>
          </div>
        )
      }
    </div >
  );
};
