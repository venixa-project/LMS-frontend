import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { Bot, Send, Trash2, X, ShieldCheck, Sparkles, User as UserIcon } from 'lucide-react';
import { apiClient, hasBackendAccessToken } from '../lib/apiClient';
import { useAuthStore } from '../lib/store';
import { normalizeLanguageCode, AppLanguageCode } from '../i18n/config';

interface ChatMsg {
  id: string;
  sender: 'user' | 'bot';
  text: string;
  inScope?: boolean;
}

interface FaqItem {
  id: string;
  question: string;
}

const NOT_FOUND_MSG: Record<AppLanguageCode, string> = {
  en: 'Not found in VeniLearn LMS. Sorry! I can answer only questions related to the internal VeniLearn LMS application.',
  hi: 'VeniLearn LMS में नहीं मिला। क्षमा करें! मैं केवल VeniLearn LMS एप्लिकेशन से संबंधित प्रश्नों का उत्तर दे सकता हूँ।',
  ta: 'VeniLearn LMS-இல் கண்டறியப்படவில்லை. மன்னிக்கவும்! VeniLearn LMS செயலி தொடர்பான கேள்விகளுக்கு மட்டுமே பதிலளிக்க முடியும்.',
  te: 'VeniLearn LMS లో కనుగొనబడలేదు. క్షమించండి! నేను కేవలం VeniLearn LMS అప్లికేషన్ గురించి మాత్రమే సమాధానం ఇవ్వగలను.',
  kn: 'VeniLearn LMS ನಲ್ಲಿ ಕಂಡುಬಂದಿಲ್ಲ. ಕ್ಷಮಿಸಿ! ನಾನು VeniLearn LMS ಕುರಿತ ಪ್ರಶ್ನೆಗಳಿಗೆ ಮಾತ್ರ ಉತ್ತರಿಸಬಲ್ಲೆ.',
  ml: 'VeniLearn LMS-ൽ കണ്ടെത്തിയില്ല. ക്ഷമിക്കണം! VeniLearn LMS സംബന്ധിച്ച ചോദ്യങ്ങൾക്ക് മാത്രമേ ഉത്തരം നൽകാൻ കഴിയൂ.',
  mr: 'VeniLearn LMS मध्ये आढळले नाही. क्षमस्व! मी फक्त VeniLearn LMS संबंधित प्रश्नांची उत्तरे देऊ शकतो.',
  bn: 'VeniLearn LMS-এ পাওয়া যায়নি। দুঃখিত! আমি শুধুমাত্র VeniLearn LMS সম্পর্কিত প্রশ্নের উত্তর দিতে পারি।',
};

const LMS_KEYWORDS = [
  'lms', 'venilearn', 'course', 'courses', 'enroll', 'assignment', 'submit', 'upload',
  'exam', 'quiz', 'assessment', 'attendance', 'live session', 'recorded', 'recording',
  'certificate', 'grade', 'result', 'planner', 'timetable', 'announcement', 'notification',
  'faculty', 'student', 'admin', 'cohort', 'batch', 'organisation', 'organization', 'management',
  'department', 'curriculum', 'learning path', 'question bank', 'proctor', 'report', 'analytics',
  'language', 'password', 'otp', 'profile', 'onboard', 'material',
  'కోర్సు', 'అసైన్మెంట్', 'పరీక్ష', 'హాజరు', 'భాష', 'పాస్‌వర్డ్',
  'कोर्स', 'असाइनमेंट', 'परीक्षा', 'उपस्थिति', 'भाषा', 'पासवर्ड'
];

export const LmsFaqChatbotWidget: React.FC = () => {
  const { user } = useAuthStore();
  const { t, i18n } = useTranslation(['chatbot', 'common']);
  const lang = normalizeLanguageCode(i18n.language);

  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [faqs, setFaqs] = useState<FaqItem[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  const loadData = useCallback(async () => {
    if (!hasBackendAccessToken()) {
      setMessages([{ id: 'welcome-msg', sender: 'bot', text: t('welcome'), inScope: true }]);
      return;
    }
    try {
      const [faqRes, histRes] = await Promise.all([
        apiClient.get<FaqItem[]>(`/chatbot/faqs?language=${encodeURIComponent(lang)}`).catch(() => null),
        apiClient.get<ChatMsg[]>('/chatbot/history').catch(() => null),
      ]);
      if (faqRes?.success && Array.isArray(faqRes.data)) {
        setFaqs(faqRes.data);
      }
      if (histRes?.success && Array.isArray(histRes.data) && histRes.data.length > 0) {
        setMessages(histRes.data);
      } else {
        setMessages([{ id: 'welcome-msg', sender: 'bot', text: t('welcome'), inScope: true }]);
      }
    } catch {
      setMessages([{ id: 'welcome-msg', sender: 'bot', text: t('welcome'), inScope: true }]);
    }
  }, [lang, t]);

  useEffect(() => {
    if (open) loadData();
  }, [open, loadData]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, sending, open]);

  const sendQuestion = async (rawText?: string) => {
    const text = (rawText ?? input).trim();
    if (!text || sending) return;
    if (!rawText) setInput('');

    setMessages((prev) => [
      ...prev.filter((m) => m.id !== 'welcome-msg' || prev.length > 1),
      { id: `u-${Date.now()}`, sender: 'user', text },
    ]);
    setSending(true);

    try {
      const res = await apiClient.post<{ reply?: string; inScope?: boolean }>('/chatbot/ask', {
        message: text,
        language: lang,
      });
      if (res?.success && res.data?.reply) {
        setMessages((prev) => [
          ...prev,
          { id: `b-${Date.now()}`, sender: 'bot', text: res.data.reply!, inScope: res.data.inScope !== false },
        ]);
        return;
      }
    } catch {
      // Fallback below
    } finally {
      setSending(false);
    }

    const lower = text.toLowerCase().trim().replace(/organization/g, 'organisation');
    if (/^(hi+|hello+|hey+|hlo|namaste|namaskaram|vanakkam|good\s*(morning|afternoon|evening)|help|start)[\s!?.]*$/i.test(lower)) {
      setMessages((prev) => [
        ...prev,
        { id: `b-hi-${Date.now()}`, sender: 'bot', text: (() => { const r = String(user?.activeRole || 'student').toLowerCase(); return r.includes('admin')
    ? 'Welcome to VeniLearn LMS! Step-by-Step Admin Guide:\n\nStep 1 — Organisation Setup: Organisation Management -> Company Profile, Departments, Cohorts & Onboard Faculty/Students.\nStep 2 — Courses & Enrollments: Curriculum & Teaching -> Course Catalogue ("+" for 4-Step Course Builder) & Enrollments Roster.\nStep 3 — Live Sessions: Schedule & Attendance -> Live Sessions (Google Meet), approve Student Ask-to-Join & Recorded Classes.\nStep 4 — Assessments & Reports: AI Quiz Generator (PDF/Video), Proctoring Center, Certificates & Reports.\nStep 5 — Language & Alerts: Switch 8 languages in the header & broadcast Announcements.'
    : r.includes('trainer') || r.includes('faculty') || r.includes('instructor')
    ? 'Welcome to VeniLearn LMS! Step-by-Step Faculty Guide:\n\nStep 1 — Courses & Materials: Teaching & Curriculum -> My Courses & Course Builder (Modules, Lessons, PDF/Video).\nStep 2 — Live Sessions: Schedule & Attendance -> Live Sessions, join as host, approve Student Ask-to-Join & Recorded Classes.\nStep 3 — Quizzes & Assignments: Assessments & Evaluation -> AI Quiz Generator (PDF/Video), Question Banks & Student Assignments.\nStep 4 — Grade & Monitor: Review submissions in AI Evaluation Queue, Proctoring Center & Student Progress.'
    : 'Welcome to VeniLearn LMS! Step-by-Step Student Guide:\n\nStep 1 — Explore & Enroll: Academics & Learning -> Course Catalog to browse and enroll.\nStep 2 — Study & Track: My Enrolled Courses, Learning Paths, Momentum & Leaderboard.\nStep 3 — Live & Recorded Classes: Live Sessions ("Ask to Join" for host approval) & Recorded Classes.\nStep 4 — Assignments & Exams: Submit My Assignments (File / GitHub URL), Quizzes & Exams, and view Results & Certificates.\nStep 5 — Language & Password: Switch 8 languages in the header or reset password via Access Code (OTP).'; })(), inScope: true },
      ]);
      return;
    }
    const isLms = LMS_KEYWORDS.some((kw) => lower.includes(kw));
    if (!isLms) {
      setMessages((prev) => [
        ...prev,
        { id: `b-nf-${Date.now()}`, sender: 'bot', text: NOT_FOUND_MSG[lang] || NOT_FOUND_MSG.en, inScope: false },
      ]);
      return;
    }

    const role = String(user?.activeRole || 'student').toLowerCase();
    const isAdmin = role.includes('admin');
    const isFaculty = role.includes('trainer') || role.includes('faculty') || role.includes('instructor');
    let fallbackReply = '';

    if (lower.includes('organis') || lower.includes('department') || lower.includes('cohort') || lower.includes('onboard') || lower.includes('faculty')) {
      fallbackReply = isAdmin || isFaculty
        ? `1. ${t('common:nav.mod_organisation', { defaultValue: 'Organisation Management' })} -> ${t('common:nav.company_profile', { defaultValue: 'Company Profile' })}\n2. ${t('common:nav.people_directory', { defaultValue: 'People & Faculty' })} -> ${t('admin:onboardPerson', { defaultValue: 'Onboard Person' })}`
        : t('restrictedRole', {
            defaultValue:
              'This feature is restricted to Organisation Admin or Faculty accounts. Please contact your administrator.',
          });
    } else if (lower.includes('assignment') || lower.includes('submit') || lower.includes('upload')) {
      fallbackReply = isFaculty
        ? `1. ${t('common:nav.mod_trainer_assessments', { defaultValue: 'Assessments & Evaluation' })} -> ${t('common:nav.trainer_assignments', { defaultValue: 'Student Assignments' })}\n2. ${t('common:nav.grading_queue', { defaultValue: 'AI Evaluation / Grading' })}`
        : `1. ${t('common:nav.mod_student_assessments', { defaultValue: 'Assessments & Quizzes' })} -> ${t('common:nav.student_assignments', { defaultValue: 'My Assignments' })}\n2. ${t('student:submitAssignment', { defaultValue: 'Submit Assignment' })} (File Upload or GitHub URL)`;
    } else if (lower.includes('live') || lower.includes('attendance') || lower.includes('record')) {
      fallbackReply = isAdmin || isFaculty
        ? `1. ${t('common:nav.mod_schedule', { defaultValue: 'Schedule & Attendance' })} -> ${t('common:nav.admin_live_sessions', { defaultValue: 'Live Sessions' })}\n2. Approve Student "Ask to Join" requests and manage Attendance.`
        : `1. ${t('common:nav.mod_student_schedule', { defaultValue: 'Schedule & Attendance' })} -> ${t('common:nav.student_live', { defaultValue: 'Live Sessions' })} (Ask to Join)\n2. ${t('common:nav.recordings_archive', { defaultValue: 'Recorded Classes' })}`;
    } else {
      const hint = isAdmin
        ? `${t('common:nav.mod_organisation', { defaultValue: 'Organisation Management' })} • ${t('common:nav.mod_curriculum', { defaultValue: 'Curriculum & Teaching' })} • ${t('common:nav.mod_schedule', { defaultValue: 'Schedule & Attendance' })}`
        : isFaculty
        ? `${t('common:nav.mod_teaching', { defaultValue: 'Teaching & Curriculum' })} • ${t('common:nav.mod_trainer_assessments', { defaultValue: 'Assessments & Evaluation' })}`
        : `${t('common:nav.mod_academics', { defaultValue: 'Academics & Learning' })} • ${t('common:nav.mod_student_assessments', { defaultValue: 'Assessments & Quizzes' })}`;
      fallbackReply = `${t('welcome')}\n\n• ${hint}`;
    }

    setMessages((prev) => [
      ...prev,
      { id: `b-loc-${Date.now()}`, sender: 'bot', text: fallbackReply, inScope: true },
    ]);
  };

  const handleClear = async () => {
    await apiClient.delete('/chatbot/history').catch(() => {});
    setMessages([{ id: 'welcome-msg', sender: 'bot', text: t('welcome'), inScope: true }]);
  };

  return (
    <>
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label={t('title', { defaultValue: 'VeniLearn LMS Assistant' })}
          style={{
            position: 'fixed',
            bottom: '24px',
            right: '24px',
            width: '54px',
            height: '54px',
            borderRadius: '50%',
            border: '2px solid rgba(255,255,255,0.45)',
            background: 'linear-gradient(135deg, #2563EB 0%, #6D28D9 55%, #EC4899 100%)',
            color: '#FFFFFF',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: '0 10px 28px rgba(109, 40, 217, 0.42)',
            cursor: 'pointer',
            zIndex: 9990,
          }}
        >
          <Bot size={24} />
        </button>
      )}

      {open && (
        <div
          style={{
            position: 'fixed',
            bottom: '24px',
            right: '24px',
            width: 'min(390px, calc(100vw - 28px))',
            height: 'min(560px, calc(100vh - 80px))',
            borderRadius: '20px',
            background: 'var(--bg-surface, #FFFFFF)',
            border: '1px solid var(--border-subtle, #E2E8F0)',
            boxShadow: '0 24px 60px rgba(15, 23, 42, 0.28)',
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
            zIndex: 9995,
          }}
        >
          <div
            style={{
              background: 'linear-gradient(135deg, #0F1123 0%, #1E1B4B 50%, #4C1D95 100%)',
              color: '#FFFFFF',
              padding: '12px 14px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '10px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
              <div
                style={{
                  width: '34px',
                  height: '34px',
                  borderRadius: '10px',
                  background: 'rgba(255,255,255,0.16)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <Bot size={18} />
              </div>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 800, fontSize: '0.92rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {t('title')}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '0.72rem', color: '#A7F3D0', fontWeight: 600 }}>
                  <ShieldCheck size={12} />
                  <span>{t('lmsOnlyBadge')}</span>
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <button
                type="button"
                onClick={handleClear}
                title={t('clearHistory')}
                style={{ background: 'rgba(255,255,255,0.14)', border: 'none', color: '#E2E8F0', width: '30px', height: '30px', borderRadius: '8px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
              >
                <Trash2 size={15} />
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                title={t('common:close', { defaultValue: 'Close' })}
                style={{ background: 'rgba(255,255,255,0.14)', border: 'none', color: '#FFFFFF', width: '30px', height: '30px', borderRadius: '8px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
              >
                <X size={16} />
              </button>
            </div>
          </div>

          <div
            ref={scrollRef}
            style={{
              flex: 1,
              overflowY: 'auto',
              padding: '14px',
              display: 'flex',
              flexDirection: 'column',
              gap: '10px',
              background: 'var(--bg-main, #F8FAFC)',
            }}
          >
            {messages.map((m) => {
              const isUser = m.sender === 'user';
              return (
                <div
                  key={m.id}
                  style={{
                    display: 'flex',
                    justifyContent: isUser ? 'flex-end' : 'flex-start',
                    alignItems: 'flex-end',
                    gap: '6px',
                  }}
                >
                  {!isUser && (
                    <div style={{ width: '24px', height: '24px', borderRadius: '8px', background: '#EDE9FE', color: '#6D28D9', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                      <Bot size={13} />
                    </div>
                  )}
                  <div
                    style={{
                      maxWidth: '80%',
                      padding: '9px 12px',
                      borderRadius: '14px',
                      fontSize: '0.84rem',
                      lineHeight: 1.5,
                      whiteSpace: 'pre-wrap',
                      background: isUser
                        ? 'linear-gradient(135deg, #2563EB, #6D28D9)'
                        : m.inScope === false
                        ? '#FEF2F2'
                        : '#FFFFFF',
                      color: isUser ? '#FFFFFF' : '#0F172A',
                      border: isUser ? 'none' : m.inScope === false ? '1px solid #FECACA' : '1px solid #E2E8F0',
                    }}
                  >
                    {m.text}
                  </div>
                  {isUser && (
                    <div style={{ width: '24px', height: '24px', borderRadius: '8px', background: '#6D28D9', color: '#FFFFFF', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                      <UserIcon size={13} />
                    </div>
                  )}
                </div>
              );
            })}
            {sending && (
              <div style={{ fontSize: '0.8rem', color: '#64748B', fontStyle: 'italic' }}>{t('typing')}</div>
            )}
          </div>

          {faqs.length > 0 && (
            <div style={{ padding: '8px 12px', borderTop: '1px solid #E2E8F0', background: '#FFFFFF' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '0.72rem', fontWeight: 700, color: '#6D28D9', marginBottom: '6px' }}>
                <Sparkles size={12} />
                <span>{t('suggestedQuestions')}</span>
              </div>
              <div style={{ display: 'flex', gap: '6px', overflowX: 'auto', paddingBottom: '2px' }}>
                {faqs.map((faq) => (
                  <button
                    key={faq.id}
                    type="button"
                    onClick={() => sendQuestion(faq.question)}
                    style={{
                      flexShrink: 0,
                      maxWidth: '220px',
                      padding: '5px 10px',
                      borderRadius: '999px',
                      border: '1px solid #DDD6FE',
                      background: '#F5F3FF',
                      color: '#5B21B6',
                      fontSize: '0.74rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                  >
                    {faq.question}
                  </button>
                ))}
              </div>
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendQuestion();
            }}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              padding: '10px 12px',
              borderTop: '1px solid #E2E8F0',
              background: '#FFFFFF',
            }}
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={t('placeholder')}
              style={{
                flex: 1,
                height: '38px',
                padding: '0 12px',
                borderRadius: '10px',
                border: '1px solid #CBD5E1',
                fontSize: '0.85rem',
                color: '#0F172A',
                outline: 'none',
              }}
            />
            <button
              type="submit"
              disabled={!input.trim() || sending}
              style={{
                width: '38px',
                height: '38px',
                borderRadius: '10px',
                border: 'none',
                background: input.trim() && !sending ? 'linear-gradient(135deg, #2563EB, #6D28D9)' : '#CBD5E1',
                color: '#FFFFFF',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: input.trim() && !sending ? 'pointer' : 'not-allowed',
              }}
            >
              <Send size={16} />
            </button>
          </form>
        </div>
      )}
    </>
  );
};
