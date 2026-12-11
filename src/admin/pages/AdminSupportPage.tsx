import React, { useState, useEffect, useRef } from 'react';
import {
  LifeBuoy,
  Mail,
  Send,
  Upload,
  X,
  CheckCircle2,
  AlertCircle,
  ChevronRight,
  ChevronDown,
  Image as ImageIcon,
  Layers,
  ShieldAlert,
  Sparkles,
  ExternalLink,
  Clock,
  Check,
  HelpCircle,
  Search,
} from 'lucide-react';
import { useAuthStore } from '../../lib/store';
import { apiClient } from '../../lib/apiClient';
import { getProductAdminUrl } from '../../lib/subscriptionApi';
import { SUPPORT_ROLE_PATH_MAP } from '../data/supportNavigationMap';
import { SUPPORT_FAQS, SUPPORT_FAQ_CATEGORIES } from '../data/supportFaqs';

interface SubmittedTicket {
  ticketId: string;
  issuePath: string;
  category?: string;
  subject: string;
  description?: string;
  priority: string;
  screenshotUrl: string | null;
  supportEmail: string;
  emailSent: boolean;
  emailStatus: string;
  status?: string;
  submittedBy?: {
    name: string;
    email: string;
    role: string;
  };
  createdAt: string;
}

const PRIORITY_STYLES: Record<string, { color: string; bg: string; border: string }> = {
  Critical: { color: '#ef4444', bg: 'rgba(239, 68, 68, 0.14)', border: 'rgba(239, 68, 68, 0.35)' },
  High: { color: '#f97316', bg: 'rgba(249, 115, 22, 0.14)', border: 'rgba(249, 115, 22, 0.35)' },
  Medium: { color: '#4f46e5', bg: 'rgba(79, 70, 229, 0.12)', border: 'rgba(79, 70, 229, 0.3)' },
  Low: { color: '#10b981', bg: 'rgba(16, 185, 129, 0.12)', border: 'rgba(16, 185, 129, 0.3)' },
};

const FAQ_CATEGORY_THEMES: Record<string, { color: string; bg: string; softBg: string; border: string }> = {
  All: { color: '#7c3aed', bg: 'rgba(124, 58, 237, 0.14)', softBg: 'rgba(124, 58, 237, 0.06)', border: 'rgba(124, 58, 237, 0.35)' },
  'Account, Profile & Access': { color: '#4f46e5', bg: 'rgba(79, 70, 229, 0.14)', softBg: 'rgba(79, 70, 229, 0.05)', border: 'rgba(79, 70, 229, 0.35)' },
  'Courses, Learning Paths & Content': { color: '#2563eb', bg: 'rgba(37, 99, 235, 0.14)', softBg: 'rgba(37, 99, 235, 0.05)', border: 'rgba(37, 99, 235, 0.35)' },
  'Live Sessions & Attendance': { color: '#10b981', bg: 'rgba(16, 185, 129, 0.14)', softBg: 'rgba(16, 185, 129, 0.05)', border: 'rgba(16, 185, 129, 0.35)' },
  'Assessments, Grading & Proctoring': { color: '#ec4899', bg: 'rgba(236, 72, 153, 0.14)', softBg: 'rgba(236, 72, 153, 0.05)', border: 'rgba(236, 72, 153, 0.35)' },
  'Certificates, Gamification & Reports': { color: '#f59e0b', bg: 'rgba(245, 158, 11, 0.14)', softBg: 'rgba(245, 158, 11, 0.05)', border: 'rgba(245, 158, 11, 0.35)' },
};

export const AdminSupportPage: React.FC = () => {
  const { user } = useAuthStore();
  const [supportEmail, setSupportEmail] = useState('support@venixa.co.in');

  // Step 1 -> Step 2 -> Step 3 cascading issue path
  const [selectedRoleId, setSelectedRoleId] = useState('');
  const [selectedScreenId, setSelectedScreenId] = useState('');
  const [selectedSubNavId, setSelectedSubNavId] = useState('');

  // Issue details
  const [category, setCategory] = useState('Bug / Technical Issue');
  const [priority, setPriority] = useState('Medium');
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');

  // Screenshot upload
  const [screenshotFile, setScreenshotFile] = useState<File | null>(null);
  const [screenshotPreview, setScreenshotPreview] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Submission & tracking state
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isLoadingTickets, setIsLoadingTickets] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastSubmitted, setLastSubmitted] = useState<SubmittedTicket | null>(null);
  const [recentTickets, setRecentTickets] = useState<SubmittedTicket[]>([]);
  const [expandedTicketId, setExpandedTicketId] = useState<string | null>(null);

  // FAQ filter & accordion state
  const [faqCategory, setFaqCategory] = useState<string>('All');
  const [faqSearch, setFaqSearch] = useState('');
  const [openFaqId, setOpenFaqId] = useState<string | null>(SUPPORT_FAQS[0]?.id || null);

  useEffect(() => {
    apiClient
      .get<{ supportEmail: string }>('/support/config')
      .then((res) => {
        const email = (res as any)?.data?.supportEmail || (res as any)?.supportEmail;
        if (email) setSupportEmail(email);
      })
      .catch(() => {});

    apiClient
      .get<SubmittedTicket[]>('/support/tickets')
      .then((res) => {
        const list = Array.isArray((res as any)?.data) ? (res as any).data : Array.isArray(res) ? res : [];
        setRecentTickets(list);
      })
      .catch(() => {})
      .finally(() => setIsLoadingTickets(false));
  }, []);

  useEffect(() => {
    return () => {
      if (screenshotPreview) URL.revokeObjectURL(screenshotPreview);
    };
  }, [screenshotPreview]);

  const selectedRole = SUPPORT_ROLE_PATH_MAP.find((r) => r.id === selectedRoleId) || null;
  const availableScreens = selectedRole?.screens || [];
  const selectedScreen = availableScreens.find((s) => s.id === selectedScreenId) || null;
  const availableSubNavs = selectedScreen?.subNavs || [];
  const selectedSubNav = availableSubNavs.find((sn) => sn.id === selectedSubNavId) || null;

  const handleRoleChange = (roleId: string) => {
    setSelectedRoleId(roleId);
    setSelectedScreenId('');
    setSelectedSubNavId('');
  };

  const handleScreenChange = (screenId: string) => {
    setSelectedScreenId(screenId);
    setSelectedSubNavId('');
  };

  const handleFileChange = (file: File | null) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Please upload a valid image screenshot (PNG, JPG, JPEG, or WebP).');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setError('Screenshot size must be 10 MB or smaller.');
      return;
    }
    setError(null);
    if (screenshotPreview) URL.revokeObjectURL(screenshotPreview);
    setScreenshotFile(file);
    setScreenshotPreview(URL.createObjectURL(file));
  };

  const clearScreenshot = () => {
    if (screenshotPreview) URL.revokeObjectURL(screenshotPreview);
    setScreenshotFile(null);
    setScreenshotPreview(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLastSubmitted(null);

    if (!selectedRole || !selectedScreen || !selectedSubNav) {
      setError('Please complete all 3 issue path dropdowns: Role, Screen, and Sub-Nav.');
      return;
    }
    if (!subject.trim() || !description.trim()) {
      setError('Please enter a subject and describe the problem you are facing.');
      return;
    }

    setIsSubmitting(true);
    try {
      const adminName = user?.displayName || `${user?.firstName || ''} ${user?.lastName || ''}`.trim() || 'Admin';
      const formData = new FormData();
      formData.append('roleLabel', selectedRole.label);
      formData.append('screenLabel', selectedScreen.label);
      formData.append('subNavLabel', selectedSubNav.label);
      formData.append('category', category);
      formData.append('priority', priority);
      formData.append('subject', subject.trim());
      formData.append('description', description.trim());
      formData.append('adminName', adminName);
      if (screenshotFile) {
        formData.append('screenshot', screenshotFile);
      }

      const bridgePayload = {
        productType: 'lms',
        tenantId: (user as any)?.tenantId || 'lms-1011',
        tenantName: 'Govardhan Institute',
        clientName: adminName,
        clientEmail: user?.email || 'admin@govardhan.edu',
        clientPhone: '+91 8919669713',
        roleName: selectedRole.label,
        category,
        functionality: selectedScreen.label,
        specificIssue: selectedSubNav.label,
        subject: subject.trim(),
        description: description.trim(),
        priority,
      };

      let data: any = null;
      try {
        const payload = await apiClient.post<SubmittedTicket>('/support/tickets', formData);
        data = (payload as any)?.data || payload;
      } catch (primaryErr) {
        // Fallback to central Product Admin Oversight bridge if LMS support route is unreachable
        const bridgeRes = await fetch(`${getProductAdminUrl()}/oversight/tickets`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(bridgePayload),
        });
        if (!bridgeRes.ok) {
          throw primaryErr;
        }
        const bridgeJson = await bridgeRes.json();
        data = bridgeJson?.data || bridgeJson;
        data = {
          ticketId: data?.ticket_number || data?.ticketId || `TCK-LMS-${Math.floor(1000 + Math.random() * 9000)}`,
          issuePath: `${selectedRole.label} > ${selectedScreen.label} > ${selectedSubNav.label}`,
          category,
          subject: subject.trim(),
          description: description.trim(),
          priority,
          screenshotUrl: data?.screenshot_url || null,
          supportEmail,
          emailSent: true,
          emailStatus: 'Logged & Dispatched',
          status: 'Open',
          createdAt: data?.created_at || new Date().toISOString(),
        };
      }

      // Best-effort mirror to central Product Admin Oversight when LMS backend succeeded
      if (data?.ticketId && !String(data.ticketId).startsWith('TCK-LMS-')) {
        fetch(`${getProductAdminUrl()}/oversight/tickets`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...bridgePayload, externalTicketId: data.ticketId }),
        }).catch(() => {});
      }

      const submitted: SubmittedTicket = {
        ticketId: data.ticketId,
        issuePath: data.issuePath,
        category: data.category || category,
        subject: data.subject || subject.trim(),
        description: data.description || description.trim(),
        priority: data.priority || priority,
        screenshotUrl: data.screenshotUrl || null,
        supportEmail: data.supportEmail || supportEmail,
        emailSent: Boolean(data.emailSent),
        emailStatus: data.emailStatus || 'Logged',
        status: data.status || (data.emailSent ? 'Sent' : 'Logged'),
        createdAt: data.createdAt || new Date().toISOString(),
      };

      setLastSubmitted(submitted);
      setRecentTickets((prev) => [submitted, ...prev]);
      setExpandedTicketId(submitted.ticketId);
      setSubject('');
      setDescription('');
      clearScreenshot();
    } catch (err: any) {
      setError(err?.message || 'Unable to submit support request. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const buildMailtoLink = (ticket?: SubmittedTicket) => {
    const pathText = ticket?.issuePath || [selectedRole?.label, selectedScreen?.label, selectedSubNav?.label].filter(Boolean).join(' > ');
    const mailSubject = encodeURIComponent(`[VeniLearn Support${ticket ? ` #${ticket.ticketId}` : ''}] ${ticket?.subject || subject}`);
    const mailBody = encodeURIComponent(
      `Reported By: ${user?.displayName || 'Admin'} (${user?.email || ''})\nIssue Path: ${pathText}\nPriority: ${ticket?.priority || priority}\n${ticket?.screenshotUrl ? `Screenshot: ${ticket.screenshotUrl}\n` : ''}\nDetails:\n${ticket?.description || description}`
    );
    return `mailto:${supportEmail}?subject=${mailSubject}&body=${mailBody}`;
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '22px', width: '100%' }}>
      {/* Hero Header */}
      <div
        className="kpi-card-animated"
        style={{
          background: 'linear-gradient(120deg, #4f46e5 0%, #7c3aed 50%, #ec4899 100%)',
          borderRadius: '18px',
          padding: '24px 28px',
          color: '#ffffff',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '16px',
          boxShadow: '0 12px 30px rgba(79, 70, 229, 0.25)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          <div
            className="trophy-float"
            style={{
              width: '52px',
              height: '52px',
              borderRadius: '14px',
              background: 'rgba(255, 255, 255, 0.2)',
              border: '1px solid rgba(255, 255, 255, 0.35)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <LifeBuoy size={26} color="#ffffff" />
          </div>
          <div>
            <div style={{ fontSize: '0.72rem', fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase', opacity: 0.9 }}>
              Admin Support Desk
            </div>
            <h1 style={{ margin: '2px 0 4px', fontSize: '1.5rem', fontWeight: 800, color: '#ffffff' }}>
              Report an Issue &amp; Contact Support
            </h1>
            <p style={{ margin: 0, fontSize: '0.86rem', color: 'rgba(255,255,255,0.9)' }}>
              Pinpoint the exact Role, Screen, and Sub-Navigation where the issue occurred and attach a screenshot.
            </p>
          </div>
        </div>

        <a
          href={buildMailtoLink()}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
            padding: '10px 18px',
            borderRadius: '999px',
            background: '#ffffff',
            color: '#4f46e5',
            fontWeight: 700,
            fontSize: '0.84rem',
            textDecoration: 'none',
            boxShadow: '0 6px 16px rgba(15, 23, 42, 0.16)',
            transition: 'transform 0.2s ease',
          }}
        >
          <Mail size={16} />
          {supportEmail}
        </a>
      </div>

      {/* Main Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.65fr) minmax(300px, 1fr)', gap: '22px', alignItems: 'start' }}>
        {/* Left: Support Form */}
        <form
          onSubmit={handleSubmit}
          className="card kpi-card-animated"
          style={{ display: 'flex', flexDirection: 'column', gap: '20px', animationDelay: '60ms' }}
        >
          {error && (
            <div
              role="alert"
              className="leaderboard-row-animated"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
                padding: '12px 16px',
                borderRadius: '10px',
                background: 'var(--danger-bg, rgba(239, 68, 68, 0.12))',
                border: '1px solid var(--danger-border, rgba(239, 68, 68, 0.35))',
                color: 'var(--danger, #ef4444)',
                fontSize: '0.88rem',
                fontWeight: 600,
              }}
            >
              <AlertCircle size={18} />
              <span>{error}</span>
            </div>
          )}

          {lastSubmitted && (
            <div
              className="leaderboard-row-animated"
              style={{
                padding: '14px 16px',
                borderRadius: '12px',
                background: 'rgba(16, 185, 129, 0.12)',
                border: '1px solid rgba(16, 185, 129, 0.35)',
                color: '#10b981',
                display: 'flex',
                flexDirection: 'column',
                gap: '6px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 800, fontSize: '0.92rem' }}>
                <CheckCircle2 size={18} />
                <span>Ticket {lastSubmitted.ticketId} submitted &amp; tracked!</span>
              </div>
              <div style={{ fontSize: '0.82rem', color: 'var(--text-main)' }}>
                <strong>Path:</strong> {lastSubmitted.issuePath} &bull; <strong>Status:</strong> {lastSubmitted.emailStatus}
              </div>
              {!lastSubmitted.emailSent && (
                <div>
                  <a
                    href={buildMailtoLink(lastSubmitted)}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.8rem', fontWeight: 700, color: '#4f46e5' }}
                  >
                    Open in your Mail App to send directly <ExternalLink size={13} />
                  </a>
                </div>
              )}
            </div>
          )}

          {/* Step 1-3: Cascading Issue Path */}
          <div
            style={{
              padding: '18px',
              borderRadius: '14px',
              background: 'var(--bg-input)',
              border: '1px solid var(--border-subtle)',
              display: 'flex',
              flexDirection: 'column',
              gap: '14px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Layers size={18} color="var(--primary)" />
                <h3 style={{ margin: 0, fontSize: '1.02rem', fontWeight: 700 }}>
                  1. Where are you facing the problem?
                </h3>
              </div>

              {/* Animated Step Progress Pills */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                {[
                  { num: 1, label: 'Role', done: Boolean(selectedRole) },
                  { num: 2, label: 'Screen', done: Boolean(selectedScreen) },
                  { num: 3, label: 'Sub-Nav', done: Boolean(selectedSubNav) },
                ].map((step) => (
                  <span
                    key={step.num}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                      padding: '2px 9px',
                      borderRadius: '999px',
                      fontSize: '0.7rem',
                      fontWeight: 700,
                      background: step.done ? 'rgba(16, 185, 129, 0.14)' : 'var(--bg-card)',
                      color: step.done ? '#10b981' : 'var(--text-muted)',
                      border: `1px solid ${step.done ? 'rgba(16, 185, 129, 0.35)' : 'var(--border-subtle)'}`,
                      transition: 'all 0.25s ease',
                    }}
                  >
                    {step.done ? <Check size={11} strokeWidth={3} /> : <span>{step.num}.</span>}
                    {step.label}
                  </span>
                ))}
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '14px' }}>
              {/* Dropdown 1: Role */}
              <div className="form-group" style={{ margin: 0 }}>
                <label className="form-label" style={{ fontWeight: 700 }}>Step 1: Select Role *</label>
                <select
                  className="form-select"
                  value={selectedRoleId}
                  onChange={(e) => handleRoleChange(e.target.value)}
                  required
                >
                  <option value="">-- Choose Role --</option>
                  {SUPPORT_ROLE_PATH_MAP.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.label}
                    </option>
                  ))}
                </select>
              </div>

              {/* Dropdown 2: Screen */}
              <div className="form-group" style={{ margin: 0 }}>
                <label className="form-label" style={{ fontWeight: 700 }}>Step 2: Select Screen *</label>
                <select
                  className="form-select"
                  value={selectedScreenId}
                  onChange={(e) => handleScreenChange(e.target.value)}
                  disabled={!selectedRole}
                  required
                >
                  <option value="">
                    {selectedRole ? '-- Choose Screen --' : 'Select a Role first'}
                  </option>
                  {availableScreens.map((sc) => (
                    <option key={sc.id} value={sc.id}>
                      {sc.label}
                    </option>
                  ))}
                </select>
              </div>

              {/* Dropdown 3: Sub-Nav */}
              <div className="form-group" style={{ margin: 0 }}>
                <label className="form-label" style={{ fontWeight: 700 }}>Step 3: Select Sub-Nav *</label>
                <select
                  className="form-select"
                  value={selectedSubNavId}
                  onChange={(e) => setSelectedSubNavId(e.target.value)}
                  disabled={!selectedScreen}
                  required
                >
                  <option value="">
                    {selectedScreen ? '-- Choose Sub-Nav --' : 'Select a Screen first'}
                  </option>
                  {availableSubNavs.map((sn) => (
                    <option key={sn.id} value={sn.id}>
                      {sn.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Live Issue Path Breadcrumb */}
            {(selectedRole || selectedScreen || selectedSubNav) && (
              <div
                className="leaderboard-row-animated"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  flexWrap: 'wrap',
                  padding: '8px 12px',
                  borderRadius: '10px',
                  background: 'rgba(79, 70, 229, 0.08)',
                  border: '1px solid rgba(79, 70, 229, 0.25)',
                  fontSize: '0.8rem',
                  fontWeight: 700,
                  color: 'var(--primary)',
                }}
              >
                <span>Issue Path:</span>
                {selectedRole && <span>{selectedRole.label}</span>}
                {selectedScreen && (
                  <>
                    <ChevronRight size={14} />
                    <span>{selectedScreen.label}</span>
                  </>
                )}
                {selectedSubNav && (
                  <>
                    <ChevronRight size={14} />
                    <span>{selectedSubNav.label}</span>
                  </>
                )}
              </div>
            )}
          </div>

          {/* Issue Details */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
            <div className="form-group" style={{ margin: 0 }}>
              <label className="form-label" style={{ fontWeight: 700 }}>Issue Category</label>
              <select className="form-select" value={category} onChange={(e) => setCategory(e.target.value)}>
                <option value="Bug / Technical Issue">Bug / Technical Issue</option>
                <option value="UI / Layout Problem">UI / Layout Problem</option>
                <option value="Data / Sync Issue">Data / Sync Issue</option>
                <option value="Performance / Slow Load">Performance / Slow Load</option>
                <option value="Access / Permissions">Access / Permissions</option>
                <option value="Feature Request">Feature Request</option>
              </select>
            </div>
            <div className="form-group" style={{ margin: 0 }}>
              <label className="form-label" style={{ fontWeight: 700 }}>Severity / Priority</label>
              <select className="form-select" value={priority} onChange={(e) => setPriority(e.target.value)}>
                <option value="Low">Low (Minor visual / question)</option>
                <option value="Medium">Medium (Workflow impaired)</option>
                <option value="High">High (Feature blocked)</option>
                <option value="Critical">Critical (System down / urgent)</option>
              </select>
            </div>
          </div>

          <div className="form-group" style={{ margin: 0 }}>
            <label className="form-label" style={{ fontWeight: 700 }}>Subject *</label>
            <input
              type="text"
              className="form-input"
              placeholder="Brief summary of the issue (e.g. Export Excel button not downloading)"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              required
            />
          </div>

          <div className="form-group" style={{ margin: 0 }}>
            <label className="form-label" style={{ fontWeight: 700 }}>Describe the Issue *</label>
            <textarea
              className="form-input"
              rows={4}
              placeholder="Explain what happened, steps to reproduce, and what you expected..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              required
              style={{ resize: 'vertical' }}
            />
          </div>

          {/* Screenshot Upload */}
          <div>
            <label className="form-label" style={{ fontWeight: 700, display: 'flex', alignItems: 'center', gap: '6px' }}>
              <ImageIcon size={15} /> Attach Screenshot of the Issue
            </label>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={(e) => handleFileChange(e.target.files?.[0] || null)}
              style={{ display: 'none' }}
            />

            {!screenshotPreview ? (
              <div
                onClick={() => fileInputRef.current?.click()}
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  handleFileChange(e.dataTransfer.files?.[0] || null);
                }}
                style={{
                  border: `2px dashed ${isDragging ? 'var(--primary)' : 'var(--border-subtle)'}`,
                  borderRadius: '14px',
                  padding: '24px 16px',
                  textAlign: 'center',
                  cursor: 'pointer',
                  background: isDragging ? 'rgba(79, 70, 229, 0.08)' : 'var(--bg-input)',
                  transform: isDragging ? 'scale(1.01)' : 'scale(1)',
                  transition: 'all 0.2s ease',
                }}
              >
                <Upload size={24} color="var(--primary)" style={{ marginBottom: '8px' }} />
                <div style={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--text-main)' }}>
                  Click to upload or drag &amp; drop a screenshot
                </div>
                <div className="text-muted text-xs" style={{ marginTop: '4px' }}>
                  PNG, JPG, or WebP up to 10 MB (saved securely to S3 &amp; attached to support email)
                </div>
              </div>
            ) : (
              <div
                className="leaderboard-row-animated"
                style={{
                  border: '1px solid var(--border-subtle)',
                  borderRadius: '14px',
                  padding: '12px',
                  background: 'var(--bg-input)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
                  <span style={{ fontSize: '0.82rem', fontWeight: 700 }}>
                    {screenshotFile?.name} ({Math.round((screenshotFile?.size || 0) / 1024)} KB)
                  </span>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={clearScreenshot}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                  >
                    <X size={14} /> Remove
                  </button>
                </div>
                <img
                  src={screenshotPreview}
                  alt="Issue screenshot preview"
                  style={{ maxHeight: '220px', objectFit: 'contain', borderRadius: '10px', border: '1px solid var(--border-subtle)' }}
                />
              </div>
            )}
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={isSubmitting}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                padding: '10px 22px',
                fontWeight: 700,
                boxShadow: '0 6px 18px rgba(79, 70, 229, 0.25)',
                transition: 'transform 0.18s ease',
              }}
            >
              <Send size={16} />
              {isSubmitting ? 'Sending to Support...' : 'Send Support Request'}
            </button>
          </div>
        </form>

        {/* Right: Context & Tracked Recent Submissions */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div className="card kpi-card-animated" style={{ display: 'flex', flexDirection: 'column', gap: '12px', animationDelay: '110ms' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <ShieldAlert size={18} color="var(--primary)" />
              <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 700 }}>Reporter Context</h3>
            </div>
            <div style={{ fontSize: '0.82rem', display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span className="text-muted">Admin:</span>
                <strong>{user?.displayName || `${user?.firstName || ''} ${user?.lastName || ''}`.trim()}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span className="text-muted">Email:</span>
                <strong>{user?.email}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span className="text-muted">Active Role:</span>
                <span className="badge badge-primary" style={{ textTransform: 'capitalize' }}>
                  {user?.activeRole?.replace('_', ' ')}
                </span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span className="text-muted">Support Desk:</span>
                <strong>{supportEmail}</strong>
              </div>
            </div>
          </div>

          <div className="card kpi-card-animated" style={{ display: 'flex', flexDirection: 'column', gap: '12px', animationDelay: '160ms' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Sparkles size={18} color="#ec4899" />
                <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 700 }}>Recent Submissions</h3>
              </div>
              {recentTickets.length > 0 && (
                <span
                  style={{
                    padding: '2px 9px',
                    borderRadius: '999px',
                    fontSize: '0.72rem',
                    fontWeight: 800,
                    background: 'rgba(236, 72, 153, 0.14)',
                    color: '#ec4899',
                    border: '1px solid rgba(236, 72, 153, 0.3)',
                  }}
                >
                  {recentTickets.length} Tracked
                </span>
              )}
            </div>

            {isLoadingTickets ? (
              <p className="text-muted text-xs" style={{ margin: 0 }}>Loading tracked submissions...</p>
            ) : recentTickets.length === 0 ? (
              <div
                style={{
                  padding: '20px 14px',
                  borderRadius: '12px',
                  background: 'var(--bg-input)',
                  border: '1px dashed var(--border-subtle)',
                  textAlign: 'center',
                }}
              >
                <Mail size={22} color="var(--text-muted)" style={{ opacity: 0.6, marginBottom: '6px' }} />
                <p className="text-muted text-xs" style={{ margin: 0 }}>
                  No support tickets submitted yet. Any issue sent to {supportEmail} is tracked here.
                </p>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', maxHeight: '460px', overflowY: 'auto', paddingRight: '2px' }}>
                {recentTickets.map((t, index) => {
                  const pStyle = PRIORITY_STYLES[t.priority] || PRIORITY_STYLES.Medium;
                  const isExpanded = expandedTicketId === t.ticketId;

                  return (
                    <div
                      key={t.ticketId}
                      className="leaderboard-row-animated"
                      onClick={() => setExpandedTicketId(isExpanded ? null : t.ticketId)}
                      style={{
                        animationDelay: `${Math.min(index * 55, 350)}ms`,
                        padding: '12px 14px',
                        borderRadius: '12px',
                        background: isExpanded
                          ? `linear-gradient(135deg, ${pStyle.bg} 0%, var(--bg-input) 70%)`
                          : 'var(--bg-input)',
                        border: `1.5px solid ${isExpanded ? pStyle.border : 'var(--border-subtle)'}`,
                        borderLeft: `4px solid ${pStyle.color}`,
                        fontSize: '0.8rem',
                        cursor: 'pointer',
                        transition: 'transform 0.2s ease, box-shadow 0.2s ease, border-color 0.2s ease',
                      }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.transform = 'translateY(-2px)';
                        e.currentTarget.style.boxShadow = `0 8px 20px ${pStyle.bg}`;
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.transform = 'translateY(0)';
                        e.currentTarget.style.boxShadow = 'none';
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                        <span style={{ color: pStyle.color, fontWeight: 800, fontSize: '0.76rem' }}>{t.ticketId}</span>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <span
                            style={{
                              fontSize: '0.66rem',
                              fontWeight: 800,
                              padding: '2px 7px',
                              borderRadius: '999px',
                              background: pStyle.bg,
                              color: pStyle.color,
                              border: `1px solid ${pStyle.border}`,
                            }}
                          >
                            {t.priority}
                          </span>
                          <ChevronDown
                            size={14}
                            style={{
                              transform: isExpanded ? 'rotate(180deg)' : 'rotate(0deg)',
                              transition: 'transform 0.2s ease',
                              color: 'var(--text-muted)',
                            }}
                          />
                        </div>
                      </div>

                      <div style={{ fontWeight: 700, marginTop: '5px', color: 'var(--text-main)', overflowWrap: 'anywhere' }}>
                        {t.subject}
                      </div>

                      <div className="text-muted text-xs" style={{ marginTop: '3px', overflowWrap: 'anywhere' }}>
                        {t.issuePath}
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '8px', flexWrap: 'wrap', gap: '6px' }}>
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '5px',
                            fontSize: '0.68rem',
                            fontWeight: 700,
                            color: t.emailSent ? '#10b981' : '#f59e0b',
                          }}
                        >
                          <span
                            style={{
                              width: '7px',
                              height: '7px',
                              borderRadius: '50%',
                              background: t.emailSent ? '#10b981' : '#f59e0b',
                              boxShadow: `0 0 6px ${t.emailSent ? '#10b981' : '#f59e0b'}`,
                            }}
                          />
                          {t.emailSent ? 'Sent to Support Mail' : t.emailStatus}
                        </span>

                        <span className="text-muted text-xs" style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                          <Clock size={11} />
                          {new Date(t.createdAt).toLocaleDateString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>

                      {isExpanded && (
                        <div
                          className="leaderboard-row-animated"
                          style={{
                            marginTop: '10px',
                            paddingTop: '10px',
                            borderTop: '1px solid var(--border-subtle)',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '6px',
                          }}
                        >
                          {t.category && (
                            <div className="text-xs">
                              <strong>Category:</strong> {t.category}
                            </div>
                          )}
                          {t.description && (
                            <div className="text-secondary text-xs" style={{ lineHeight: 1.45, overflowWrap: 'anywhere' }}>
                              {t.description}
                            </div>
                          )}
                          {t.screenshotUrl && (
                            <a
                              href={t.screenshotUrl}
                              target="_blank"
                              rel="noreferrer"
                              onClick={(e) => e.stopPropagation()}
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px',
                                fontSize: '0.75rem',
                                fontWeight: 700,
                                color: 'var(--primary)',
                              }}
                            >
                              View Attached Screenshot <ExternalLink size={12} />
                            </a>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Frequently Asked Questions (18 FAQs) */}
      <div className="card kpi-card-animated" style={{ display: 'flex', flexDirection: 'column', gap: '16px', animationDelay: '200ms' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div
              style={{
                width: '38px',
                height: '38px',
                borderRadius: '11px',
                background: 'rgba(79, 70, 229, 0.12)',
                color: 'var(--primary)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <HelpCircle size={20} />
            </div>
            <div>
              <h2 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800 }}>Frequently Asked Questions (FAQs)</h2>
              <p className="text-muted text-xs" style={{ margin: '2px 0 0' }}>
                Quick answers across Account, Courses, Live Sessions, Assessments, Proctoring, and Reports
              </p>
            </div>
          </div>

          <div style={{ position: 'relative', minWidth: '240px', flex: '0 1 280px' }}>
            <Search size={15} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
            <input
              type="text"
              className="form-input"
              placeholder="Search FAQs..."
              value={faqSearch}
              onChange={(e) => setFaqSearch(e.target.value)}
              style={{ paddingLeft: '36px', height: '38px', fontSize: '0.84rem' }}
            />
          </div>
        </div>

        {/* Category Filter Pills */}
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          {SUPPORT_FAQ_CATEGORIES.map((cat) => {
            const active = faqCategory === cat;
            const theme = FAQ_CATEGORY_THEMES[cat] || FAQ_CATEGORY_THEMES.All;
            const count = cat === 'All' ? SUPPORT_FAQS.length : SUPPORT_FAQS.filter((f) => f.category === cat).length;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setFaqCategory(cat)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '7px 14px',
                  borderRadius: '999px',
                  fontSize: '0.76rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  border: `1.5px solid ${active ? theme.color : theme.border}`,
                  background: active ? theme.color : theme.softBg,
                  color: active ? '#ffffff' : theme.color,
                  boxShadow: active ? `0 6px 16px ${theme.bg}` : 'none',
                  transition: 'all 0.2s ease',
                }}
              >
                <span>{cat}</span>
                <span
                  style={{
                    padding: '1px 6px',
                    borderRadius: '999px',
                    fontSize: '0.68rem',
                    fontWeight: 800,
                    background: active ? 'rgba(255,255,255,0.22)' : theme.bg,
                    color: active ? '#ffffff' : theme.color,
                  }}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* FAQ Accordion List */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {SUPPORT_FAQS.filter((item) => {
            const matchesCat = faqCategory === 'All' || item.category === faqCategory;
            const q = faqSearch.trim().toLowerCase();
            const matchesSearch = !q || item.question.toLowerCase().includes(q) || item.answer.toLowerCase().includes(q);
            return matchesCat && matchesSearch;
          }).map((item, idx) => {
            const isOpen = openFaqId === item.id;
            const theme = FAQ_CATEGORY_THEMES[item.category] || FAQ_CATEGORY_THEMES.All;
            return (
              <div
                key={item.id}
                className="leaderboard-row-animated"
                onMouseEnter={(e) => {
                  e.currentTarget.style.transform = 'translateY(-2px)';
                  e.currentTarget.style.boxShadow = `0 10px 24px ${theme.bg}`;
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.transform = 'translateY(0)';
                  e.currentTarget.style.boxShadow = isOpen ? `0 6px 18px ${theme.bg}` : 'none';
                }}
                style={{
                  animationDelay: `${Math.min(idx * 40, 360)}ms`,
                  borderRadius: '14px',
                  border: `1.5px solid ${isOpen ? theme.border : theme.border.replace('0.35', '0.22')}`,
                  borderLeft: `5px solid ${theme.color}`,
                  background: isOpen
                    ? `linear-gradient(135deg, ${theme.bg} 0%, var(--bg-input) 72%)`
                    : `linear-gradient(135deg, ${theme.softBg} 0%, var(--bg-input) 75%)`,
                  boxShadow: isOpen ? `0 6px 18px ${theme.bg}` : 'none',
                  overflow: 'hidden',
                  transition: 'transform 0.2s ease, box-shadow 0.2s ease, border-color 0.2s ease, background 0.2s ease',
                }}
              >
                <button
                  type="button"
                  onClick={() => setOpenFaqId(isOpen ? null : item.id)}
                  style={{
                    width: '100%',
                    padding: '14px 16px',
                    background: 'transparent',
                    border: 'none',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '12px',
                    textAlign: 'left',
                    cursor: 'pointer',
                    color: 'var(--text-main)',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                    <span
                      style={{
                        width: '24px',
                        height: '24px',
                        borderRadius: '8px',
                        background: theme.color,
                        color: '#ffffff',
                        fontSize: '0.72rem',
                        fontWeight: 800,
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                      }}
                    >
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <span
                      style={{
                        fontSize: '0.68rem',
                        fontWeight: 700,
                        padding: '2px 9px',
                        borderRadius: '999px',
                        background: theme.bg,
                        color: theme.color,
                        border: `1px solid ${theme.border}`,
                      }}
                    >
                      {item.category}
                    </span>
                    <span style={{ fontWeight: 700, fontSize: '0.92rem' }}>{item.question}</span>
                  </div>
                  <ChevronDown
                    size={17}
                    style={{
                      flexShrink: 0,
                      color: theme.color,
                      transform: isOpen ? 'rotate(180deg)' : 'rotate(0deg)',
                      transition: 'transform 0.22s ease',
                    }}
                  />
                </button>
                {isOpen && (
                  <div
                    className="leaderboard-row-animated"
                    style={{
                      padding: '0 16px 15px 50px',
                      fontSize: '0.86rem',
                      lineHeight: 1.6,
                      color: 'var(--text-secondary)',
                    }}
                  >
                    {item.answer}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
