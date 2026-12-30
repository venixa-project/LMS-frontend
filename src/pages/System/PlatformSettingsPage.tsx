import React, { useState } from 'react';
import { useAuthStore } from '../../lib/store';
import { isValidEmail, isValidPhone, sanitizePhoneInput } from '../../lib/validation';

import { AuditEntry } from '../../types';
import {
  Settings, Shield, Activity, Lock, Database, RefreshCw,
  Server, CheckCircle2, AlertTriangle, Save, Sliders, History,
  Building2, GraduationCap, Calendar, Clock, Globe, Mail, Phone, MapPin, Check
} from 'lucide-react';
import { useTranslation } from 'react-i18next';

export const PlatformSettingsPage: React.FC = () => {
  const { t: _ts } = useTranslation('screens');
  const { user } = useAuthStore();

  // Unified Platform Admin tabs
  const [platformTab, setPlatformTab] = useState<'general' | 'institution' | 'academic' | 'status' | 'audit'>('general');

  // Platform settings state (Platform Admin)
  const [platformName, setPlatformName] = useState('Acuity Enterprise LMS');
  const [sessionTimeoutMinutes, setSessionTimeoutMinutes] = useState(60);
  const [enableGamification, setEnableGamification] = useState(true);
  const [enableAiAssistance, setEnableAiAssistance] = useState(true);
  const [enableProctoring, setEnableProctoring] = useState(true);

  // Institution settings state
  const [institutionName, setInstitutionName] = useState('Venixa Technologies');
  const [institutionCode, setInstitutionCode] = useState('ORG-001');
  const [institutionDomain, setInstitutionDomain] = useState('venilearn.demo');
  const [contactEmail, setContactEmail] = useState('admin@venilearn.demo');
  const [phone, setPhone] = useState('+1 (555) 019-2834');
  const [campusAddress, setCampusAddress] = useState('100 Innovation Way, Suite 400, Cambridge, MA 02142');
  const [timezone, setTimezone] = useState('America/New_York (EST)');
  
  // Academic policies
  const [academicYear, setAcademicYear] = useState('AY 2026-2027');
  const [activeTerm, setActiveTerm] = useState('Fall Semester 2026');
  const [termStartDate, setTermStartDate] = useState('2026-08-25');
  const [termEndDate, setTermEndDate] = useState('2026-12-18');
  const [minAttendancePercent, setMinAttendancePercent] = useState(75);
  const [passingGradePercent, setPassingGradePercent] = useState(60);
  const [allowFacultyAttendance, setAllowFacultyAttendance] = useState(true);
  const [autoIssueCertificates, setAutoIssueCertificates] = useState(true);
  const [gracePeriodHours, setGracePeriodHours] = useState(24);

  const [savedSuccess, setSavedSuccess] = useState(false);
  const [saveMessage, setSaveMessage] = useState('');

  const [auditLogs] = useState<AuditEntry[]>([]);

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    if (contactEmail.trim() && !isValidEmail(contactEmail)) {
      setSaveMessage('Please enter a valid administrative contact email.');
      return;
    }
    if (phone.trim() && !isValidPhone(phone)) {
      setSaveMessage('Please enter a valid phone number (7-15 digits, no letters).');
      return;
    }
    setSaveMessage('Platform settings and institutional policies updated successfully!');
    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 4000);
  };

  const handleReset = () => {
    setInstitutionName('Venixa Technologies');
    setAcademicYear('AY 2026-2027');
    setActiveTerm('Fall Semester 2026');
    setMinAttendancePercent(75);
    setPassingGradePercent(60);
  };

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '24px', flexWrap: 'wrap', gap: '16px' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
            <span className="badge badge-error">{_ts('global_platform_scope_117573')}</span>
            <span className="badge badge-primary">{_ts('platform_administrator_2f5582')}</span>
          </div>
          <h1 style={{ fontSize: '1.75rem', marginBottom: '4px' }}>{_ts('platform_settings_system_telemet_651fd4')}</h1>
          <p className="text-secondary text-sm">
            {_ts('unified_governance_console_secur_0dfe1b')}
          </p>
        </div>

        {savedSuccess && (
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
            <span>{saveMessage}</span>
          </div>
        )}
      </div>

      <div className="tabs-nav">
        <button
          className={`tab-btn ${platformTab === 'general' ? 'active' : ''}`}
          onClick={() => setPlatformTab('general')}
        >
          <Sliders size={16} />
          {_ts('global_security_ai_5bc7d5')}
        </button>
        <button
          className={`tab-btn ${platformTab === 'institution' ? 'active' : ''}`}
          onClick={() => setPlatformTab('institution')}
        >
          <Building2 size={16} />
          {_ts('institution_profile_1e75db')}
        </button>
        <button
          className={`tab-btn ${platformTab === 'academic' ? 'active' : ''}`}
          onClick={() => setPlatformTab('academic')}
        >
          <GraduationCap size={16} />
          {_ts('academic_calendar_policies_57f91a')}
        </button>
        <button
          className={`tab-btn ${platformTab === 'status' ? 'active' : ''}`}
          onClick={() => setPlatformTab('status')}
        >
          <Activity size={16} />
          {_ts('system_health_telemetry_1b605d')}
        </button>
        <button
          className={`tab-btn ${platformTab === 'audit' ? 'active' : ''}`}
          onClick={() => setPlatformTab('audit')}
        >
          <History size={16} />
          {_ts('security_audit_trail_cceac2')}{auditLogs.length})
        </button>
      </div>

      {/* TAB 1: Global Security & AI */}
      {platformTab === 'general' && (
        <div className="card" style={{ maxWidth: '820px' }}>
          <h3 style={{ fontSize: '1.15rem', marginBottom: '16px' }}>{_ts('platform_security_policy_control_176fe8')}</h3>

          <form onSubmit={handleSaveSettings}>
            <div className="form-group">
              <label className="form-label">{_ts('platform_display_name_e62026')}</label>
              <input
                type="text"
                className="form-input"
                value={platformName}
                onChange={(e) => setPlatformName(e.target.value)}
              />
              <span className="text-muted text-xs">{_ts('shown_in_navbar_student_portal_h_1caaf1')}</span>
            </div>

            <div className="form-group">
              <label className="form-label">{_ts('admin_session_idle_timeout_minut_becba7')}</label>
              <input
                type="number"
                className="form-input"
                value={sessionTimeoutMinutes}
                onChange={(e) => setSessionTimeoutMinutes(parseInt(e.target.value))}
                min="15"
                max="480"
              />
              <span className="text-muted text-xs">{_ts('inactive_browser_sessions_will_r_65f231')}</span>
            </div>

            <div style={{
              background: 'var(--bg-input)',
              borderRadius: 'var(--radius-md)',
              padding: '16px',
              display: 'flex',
              flexDirection: 'column',
              gap: '14px',
              margin: '20px 0'
            }}>
              <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>{_ts('feature_gate_flags_services_172746')}</div>

              <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer' }}>
                <div>
                  <div style={{ fontWeight: 600, fontSize: '0.85rem' }}>{_ts('enable_student_gamification_engi_ebced4')}</div>
                  <div className="text-muted text-xs">{_ts('xp_point_boosts_levels_scholar_s_c1151c')}</div>
                </div>
                <input
                  type="checkbox"
                  checked={enableGamification}
                  onChange={(e) => setEnableGamification(e.target.checked)}
                  style={{ width: '18px', height: '18px', accentColor: 'var(--primary)' }}
                />
              </label>

              <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer' }}>
                <div>
                  <div style={{ fontWeight: 600, fontSize: '0.85rem' }}>{_ts('ai_learning_grading_assistant_9e2bf7')}</div>
                  <div className="text-muted text-xs">{_ts('automated_grading_recommendation_bfcaa6')}</div>
                </div>
                <input
                  type="checkbox"
                  checked={enableAiAssistance}
                  onChange={(e) => setEnableAiAssistance(e.target.checked)}
                  style={{ width: '18px', height: '18px', accentColor: 'var(--primary)' }}
                />
              </label>

              <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer' }}>
                <div>
                  <div style={{ fontWeight: 600, fontSize: '0.85rem' }}>{_ts('automated_assessment_proctoring__3ca62e')}</div>
                  <div className="text-muted text-xs">{_ts('webcam_verification_tab_switch_t_bb7122')}</div>
                </div>
                <input
                  type="checkbox"
                  checked={enableProctoring}
                  onChange={(e) => setEnableProctoring(e.target.checked)}
                  style={{ width: '18px', height: '18px', accentColor: 'var(--primary)' }}
                />
              </label>
            </div>

            <button type="submit" className="btn btn-primary">
              <Save size={16} /> {_ts('save_security_policies_0f3d79')}
            </button>
          </form>
        </div>
      )}

      {/* TAB 2: Institution Profile & Identity */}
      {platformTab === 'institution' && (
        <div className="card" style={{ maxWidth: '820px' }}>
          <h3 style={{ fontSize: '1.15rem', marginBottom: '16px' }}>{_ts('multi_tenant_institution_profile_4e392f')}</h3>

          <form onSubmit={handleSaveSettings}>
            <div className="grid-2">
              <div className="form-group">
                <label className="form-label">{_ts('institution_campus_legal_name_43cb4f')}</label>
                <input
                  type="text"
                  className="form-input"
                  value={institutionName}
                  onChange={(e) => setInstitutionName(e.target.value)}
                  required
                />
              </div>

              <div className="form-group">
                <label className="form-label">{_ts('institution_code_identifier_9be02c')}</label>
                <input
                  type="text"
                  className="form-input"
                  value={institutionCode}
                  onChange={(e) => setInstitutionCode(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="grid-2">
              <div className="form-group">
                <label className="form-label">{_ts('primary_educational_domain_0d75fb')}</label>
                <div style={{ position: 'relative' }}>
                  <Globe size={16} style={{ position: 'absolute', left: '12px', top: '10px', color: 'var(--text-muted)' }} />
                  <input
                    type="text"
                    className="form-input"
                    style={{ paddingLeft: '36px' }}
                    value={institutionDomain}
                    onChange={(e) => setInstitutionDomain(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div className="form-group">
                <label className="form-label">{_ts('administrative_contact_email_c4f5ff')}</label>
                <div style={{ position: 'relative' }}>
                  <Mail size={16} style={{ position: 'absolute', left: '12px', top: '10px', color: 'var(--text-muted)' }} />
                  <input
                    type="email"
                    className="form-input"
                    style={{ paddingLeft: '36px' }}
                    value={contactEmail}
                    onChange={(e) => setContactEmail(e.target.value)}
                    required
                  />
                </div>
              </div>
            </div>

            <div className="grid-2">
              <div className="form-group">
                <label className="form-label">{_ts('helpline_campus_phone_8cc78d')}</label>
                <div style={{ position: 'relative' }}>
                  <Phone size={16} style={{ position: 'absolute', left: '12px', top: '10px', color: 'var(--text-muted)' }} />
                  <input
                    type="tel"
                    className="form-input"
                    maxLength={18}
                    style={{ paddingLeft: '36px' }}
                    value={phone}
                    onChange={(e) => setPhone(sanitizePhoneInput(e.target.value))}
                  />
                </div>
              </div>

              <div className="form-group">
                <label className="form-label">{_ts('default_campus_timezone_d5ad9a')}</label>
                <select
                  className="form-select"
                  value={timezone}
                  onChange={(e) => setTimezone(e.target.value)}
                >
                  <option value="America/New_York (EST)">{_ts('america_new_york_est_edt_f52184')}</option>
                  <option value="America/Chicago (CST)">{_ts('america_chicago_cst_cdt_583f61')}</option>
                  <option value="America/Los_Angeles (PST)">{_ts('america_los_angeles_pst_pdt_de9a8f')}</option>
                  <option value="Europe/London (GMT)">{_ts('europe_london_gmt_bst_e53e5a')}</option>
                  <option value="Asia/Kolkata (IST)">{_ts('asia_kolkata_ist_a19990')}</option>
                </select>
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">{_ts('campus_physical_address_7df0dc')}</label>
              <div style={{ position: 'relative' }}>
                <MapPin size={16} style={{ position: 'absolute', left: '12px', top: '10px', color: 'var(--text-muted)' }} />
                <input
                  type="text"
                  className="form-input"
                  style={{ paddingLeft: '36px' }}
                  value={campusAddress}
                  onChange={(e) => setCampusAddress(e.target.value)}
                />
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px', marginTop: '24px' }}>
              <button type="button" className="btn btn-secondary" onClick={handleReset}>
                {_ts('reset_to_defaults_679597')}
              </button>
              <button type="submit" className="btn btn-primary">
                <Save size={16} /> {_ts('save_institution_profile_2b4c20')}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* TAB 3: Academic Calendar & Policies */}
      {platformTab === 'academic' && (
        <div className="card" style={{ maxWidth: '820px' }}>
          <h3 style={{ fontSize: '1.15rem', marginBottom: '16px' }}>{_ts('academic_calendar_performance_th_8be6e4')}</h3>

          <form onSubmit={handleSaveSettings}>
            <div className="grid-2">
              <div className="form-group">
                <label className="form-label">{_ts('active_academic_year_ee98c5')}</label>
                <input
                  type="text"
                  className="form-input"
                  value={academicYear}
                  onChange={(e) => setAcademicYear(e.target.value)}
                  placeholder={_ts('e_g_ay_2026_2027_13e234')}
                  required
                />
              </div>

              <div className="form-group">
                <label className="form-label">{_ts('current_term_semester_00050c')}</label>
                <input
                  type="text"
                  className="form-input"
                  value={activeTerm}
                  onChange={(e) => setActiveTerm(e.target.value)}
                  placeholder={_ts('e_g_fall_semester_2026_34191a')}
                  required
                />
              </div>
            </div>

            <div className="grid-2">
              <div className="form-group">
                <label className="form-label">{_ts('term_start_date_245219')}</label>
                <input
                  type="date"
                  className="form-input"
                  value={termStartDate}
                  onChange={(e) => setTermStartDate(e.target.value)}
                />
              </div>

              <div className="form-group">
                <label className="form-label">{_ts('term_end_date_40d4fb')}</label>
                <input
                  type="date"
                  className="form-input"
                  value={termEndDate}
                  onChange={(e) => setTermEndDate(e.target.value)}
                />
              </div>
            </div>

            <div className="grid-2" style={{ marginTop: '12px' }}>
              <div className="form-group">
                <label className="form-label">
                  {_ts('minimum_attendance_for_exam_elig_abcb3f')}{minAttendancePercent}%)
                </label>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <input
                    type="range"
                    min="50"
                    max="95"
                    step="5"
                    value={minAttendancePercent}
                    onChange={(e) => setMinAttendancePercent(parseInt(e.target.value))}
                    style={{ flex: 1 }}
                  />
                  <span className="badge badge-primary" style={{ width: '50px', textAlign: 'center' }}>
                    {minAttendancePercent}%
                  </span>
                </div>
                <span className="text-muted text-xs">{_ts('students_below_this_threshold_tr_ff665a')}</span>
              </div>

              <div className="form-group">
                <label className="form-label">
                  {_ts('passing_grade_benchmark_7f73fb')}{passingGradePercent}%)
                </label>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <input
                    type="range"
                    min="40"
                    max="85"
                    step="5"
                    value={passingGradePercent}
                    onChange={(e) => setPassingGradePercent(parseInt(e.target.value))}
                    style={{ flex: 1 }}
                  />
                  <span className="badge badge-primary" style={{ width: '50px', textAlign: 'center' }}>
                    {passingGradePercent}%
                  </span>
                </div>
                <span className="text-muted text-xs">{_ts('threshold_required_to_earn_compl_d472bd')}</span>
              </div>
            </div>

            {/* Policy Toggles */}
            <div style={{
              background: 'var(--bg-input)',
              borderRadius: 'var(--radius-md)',
              padding: '16px',
              display: 'flex',
              flexDirection: 'column',
              gap: '14px',
              marginTop: '16px',
              marginBottom: '20px'
            }}>
              <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>
                {_ts('institutional_academic_policies__b67e04')}
              </div>

              <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer' }}>
                <div>
                  <div style={{ fontWeight: 600, fontSize: '0.85rem' }}>{_ts('trainer_attendance_self_reportin_5bb704')}</div>
                  <div className="text-muted text-xs">{_ts('permit_course_trainers_to_submit_f615a6')}</div>
                </div>
                <input
                  type="checkbox"
                  checked={allowFacultyAttendance}
                  onChange={(e) => setAllowFacultyAttendance(e.target.checked)}
                  style={{ width: '18px', height: '18px', accentColor: 'var(--primary)' }}
                />
              </label>

              <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer' }}>
                <div>
                  <div style={{ fontWeight: 600, fontSize: '0.85rem' }}>{_ts('auto_issue_verified_certificates_4c926e')}</div>
                  <div className="text-muted text-xs">{_ts('automatically_generate_digitally_c73fc2')}</div>
                </div>
                <input
                  type="checkbox"
                  checked={autoIssueCertificates}
                  onChange={(e) => setAutoIssueCertificates(e.target.checked)}
                  style={{ width: '18px', height: '18px', accentColor: 'var(--primary)' }}
                />
              </label>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <div>
                  <div style={{ fontWeight: 600, fontSize: '0.85rem' }}>{_ts('assessment_late_submission_grace_d5e7e2')}</div>
                  <div className="text-muted text-xs">{_ts('allow_submission_within_a_grace__6be42c')}</div>
                </div>
                <select
                  className="form-select"
                  style={{ width: '140px' }}
                  value={gracePeriodHours}
                  onChange={(e) => setGracePeriodHours(parseInt(e.target.value))}
                >
                  <option value={0}>0 Hours (Strict)</option>
                  <option value={12}>12 Hours</option>
                  <option value={24}>24 Hours</option>
                  <option value={48}>48 Hours</option>
                </select>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px' }}>
              <button type="button" className="btn btn-secondary" onClick={handleReset}>
                {_ts('reset_526d68')}
              </button>
              <button type="submit" className="btn btn-primary">
                <Save size={16} /> {_ts('save_academic_policies_a12303')}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* TAB 4: System Health Telemetry */}
      {platformTab === 'status' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <div className="grid-4">
            <div className="stat-card">
              <span className="stat-label">{_ts('core_api_cluster_3acf33')}</span>
              <span className="stat-val text-success">99.98%</span>
              <span className="text-muted text-xs">12 Pods Active (Multi-region)</span>
            </div>
            <div className="stat-card">
              <span className="stat-label">{_ts('database_primary_8734a9')}</span>
              <span className="stat-val text-success">{_ts('operational_431acc')}</span>
              <span className="text-muted text-xs">{_ts('p99_query_latency_12ms_08ea9b')}</span>
            </div>
            <div className="stat-card">
              <span className="stat-label">{_ts('realtime_websockets_f47218')}</span>
              <span className="stat-val text-primary">{_ts('connected_2ec0d1')}</span>
              <span className="text-muted text-xs">1,842 Active Sessions</span>
            </div>
            <div className="stat-card">
              <span className="stat-label">{_ts('ai_inference_engine_21d67c')}</span>
              <span className="stat-val text-warning">{_ts('degraded_aa9566')}</span>
              <span className="text-muted text-xs">{_ts('fallback_queue_operating_3f840a')}</span>
            </div>
          </div>

          <div className="card">
            <h3 style={{ fontSize: '1.15rem', marginBottom: '16px' }}>{_ts('service_health_breakdown_c2257b')}</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {[
                { name: 'Auth & Identity Provider (OAuth2 / SAML)', latency: '34ms', uptime: '100%', status: 'Healthy' },
                { name: 'PostgreSQL Distributed Database', latency: '8ms', uptime: '99.99%', status: 'Healthy' },
                { name: 'S3 Course Asset & Video Storage', latency: '65ms', uptime: '99.95%', status: 'Healthy' },
                { name: 'Live Streaming WebRTC Gateway', latency: '42ms', uptime: '99.90%', status: 'Healthy' },
                { name: 'AI Proctoring & Vision Pipeline', latency: '310ms', uptime: '98.50%', status: 'Degraded' },
                { name: 'Notification Dispatch Queue', latency: '18ms', uptime: '99.99%', status: 'Healthy' },
              ].map((svc) => (
                <div key={svc.name} className="stat-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>{svc.name}</div>
                    <div className="text-muted text-xs">{_ts('latency_74d351')} {svc.latency} {_ts('uptime_ad5c39')} {svc.uptime}</div>
                  </div>
                  <span className={`badge ${svc.status === 'Healthy' ? 'badge-active' : 'badge-warning'}`}>
                    {svc.status}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: Security Audit Trail */}
      {platformTab === 'audit' && (
        <div className="card">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px', flexWrap: 'wrap', gap: '12px' }}>
            <div>
              <h3 style={{ fontSize: '1.1rem', margin: 0 }}>{_ts('immutable_security_audit_trail_046dc0')}</h3>
              <p className="text-secondary text-sm">
                {_ts('chronological_ledger_of_administ_62f4bb')}
              </p>
            </div>
            <button className="btn btn-secondary btn-sm" onClick={() => alert("Downloading audit log CSV archive...")}>
              {_ts('export_audit_trail_e34358')}
            </button>
          </div>

          <div className="table-container">
            <table className="table" style={{ fontSize: '0.825rem' }}>
              <thead>
                <tr>
                  <th>{_ts('timestamp_a3d5de')}</th>
                  <th>{_ts('actor_1cc846')}</th>
                  <th>{_ts('action_004bf6')}</th>
                  <th>{_ts('resource_target_beab96')}</th>
                  <th>{_ts('outcome_cf73bd')}</th>
                  <th>{_ts('client_ip_user_agent_ba570b')}</th>
                </tr>
              </thead>
              <tbody>
                {auditLogs.map((entry) => (
                  <tr key={entry.id}>
                    <td className="text-muted text-xs">
                      {new Date(entry.timestamp).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}
                    </td>
                    <td>
                      <div style={{ fontWeight: 600 }}>{entry.actorName}</div>
                      <div className="text-muted text-xs">{entry.actorEmail}</div>
                    </td>
                    <td>
                      <code style={{ background: 'var(--bg-input)', padding: '2px 6px', borderRadius: '4px', fontSize: '0.8rem' }}>
                        {entry.action}
                      </code>
                    </td>
                    <td>
                      <div>{entry.resourceType}</div>
                      <div className="text-muted text-xs font-mono">{entry.resourceId}</div>
                    </td>
                    <td>
                      <span className="badge badge-active">{_ts('success_d0749a')}</span>
                    </td>
                    <td className="text-muted text-xs font-mono">
                      192.168.1.42 (Edge-SSL)
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
