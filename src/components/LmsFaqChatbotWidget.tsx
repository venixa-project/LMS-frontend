import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { Send, Trash2, X, ShieldCheck, Sparkles, User as UserIcon } from 'lucide-react';
import { apiClient, hasBackendAccessToken } from '../lib/apiClient';
import { useAuthStore } from '../lib/store';
import { normalizeLanguageCode, AppLanguageCode } from '../i18n/config';

const LmsAiBotIcon: React.FC<{ size?: number; color?: string; strokeWidth?: number }> = ({
  size = 24,
  color = '#FFFFFF',
  strokeWidth = 2,
}) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path
      d="M12 4.5C10.5 3.6 8.3 4.2 7.6 5.8C5.9 6.1 4.8 7.7 5.2 9.4C4.2 10.6 4.4 12.6 5.6 13.6C5.1 15.2 6.1 16.9 7.8 17.3C8.5 19.1 10.6 19.8 12 19V4.5Z"
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M8.6 8.2C9.5 8.2 10.1 8.8 10.1 9.6C10.1 10.4 9.3 11 8.4 11M7.9 13.6C8.8 13.6 9.6 14.2 9.6 15.1"
      stroke={color}
      strokeWidth={strokeWidth * 0.85}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M12 8.2H15.2L17.2 6.2"
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path d="M12 12H16.2" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
    <path
      d="M12 15.8H15.2L17.2 17.8"
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <circle cx="18.2" cy="5.5" r="1.25" fill={color} />
    <circle cx="17.5" cy="12" r="1.25" fill={color} />
    <circle cx="18.2" cy="18.5" r="1.25" fill={color} />
  </svg>
);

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
  en: "I'm sorry, but I couldn't find information related to your question in VeniLearn LMS.\n\nI'm here to help you with VeniLearn LMS features, functionality, and application-related queries.\n\nPlease ask a question related to VeniLearn LMS, and I'll be happy to assist you!",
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
  'language', 'password', 'otp', 'profile', 'onboard', 'material', 'ticket', 'support',
  'కోర్సు', 'అసైన్మెంట్', 'అసైన్‌మెంట్', 'పరీక్ష', 'హాజరు', 'భాష', 'పాస్‌వర్డ్', 'లైవ్', 'సర్టిఫికెట్', 'టికెట్', 'సంస్థ',
  'कोर्स', 'असाइनमेंट', 'परीक्षा', 'उपस्थिति', 'भाषा', 'पासवर्ड', 'लाइव', 'प्रमाणपत्र', 'टिकट', 'संस्थान',
  'अभ्यासक्रम', 'नोंदणी', 'हजेरी', 'संस्था',
  'பாடநெறி', 'தேர்வு', 'மொழி', 'கடவுச்சொல்', 'சான்றிதழ்', 'நேரலை', 'நிறுவனம்',
  'ಕೋರ್ಸ್', 'ಪರೀಕ್ಷೆ', 'ಭಾಷೆ', 'ಹಾಜರಾತಿ', 'ಪ್ರಮಾಣಪತ್ರ', 'ಸಂಸ್ಥೆ',
  'കോഴ്സ്', 'പരീക്ഷ', 'ഭാഷ', 'സർട്ടിഫിക്കറ്റ്', 'സ്ഥാപനം',
  'কোর্স', 'পরীক্ষা', 'ভাষা', 'পাসওয়ার্ড', 'সার্টিফিকেট', 'প্রতিষ্ঠান',
];

function detectWebQuestionLang(text: string, fallback: AppLanguageCode): AppLanguageCode {
  if (/[\u0C00-\u0C7F]/.test(text)) return 'te';
  if (/[\u0B80-\u0BFF]/.test(text)) return 'ta';
  if (/[\u0C80-\u0CFF]/.test(text)) return 'kn';
  if (/[\u0D00-\u0D7F]/.test(text)) return 'ml';
  if (/[\u0980-\u09FF]/.test(text)) return 'bn';
  if (/[\u0900-\u097F]/.test(text)) {
    return fallback === 'mr' || /(?:कसे|माझे|तुम्ही|आहे|करावे|नोंदणी|अभ्यासक्रम)/.test(text) ? 'mr' : 'hi';
  }
  return fallback;
}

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
  const [btnPos, setBtnPos] = useState<{ left: number; top: number } | null>(() => {
    try {
      const saved = localStorage.getItem('venilearn_chatbot_btn_pos');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (typeof parsed?.left === 'number' && typeof parsed?.top === 'number') {
          return parsed;
        }
      }
    } catch {}
    return null;
  });
  const [isDragging, setIsDragging] = useState(false);
  const dragStateRef = useRef<{
    startX: number;
    startY: number;
    origLeft: number;
    origTop: number;
    moved: boolean;
  } | null>(null);

  const clampBotPos = useCallback((left: number, top: number) => {
    const defaultLeft = Math.max(12, window.innerWidth - 78);
    const defaultTop = Math.max(12, window.innerHeight - 78);
    const maxMoveW = Math.round(5 * 37.8); // 5cm in CSS px (~189px)
    const maxMoveH = Math.round(7 * 37.8); // 7cm in CSS px (~265px)
    const minLeft = Math.max(12, defaultLeft - maxMoveW);
    const maxLeft = Math.min(window.innerWidth - 66, defaultLeft + 12);
    const minTop = Math.max(12, defaultTop - maxMoveH);
    const maxTop = Math.min(window.innerHeight - 66, defaultTop + 12);
    return {
      left: Math.min(Math.max(minLeft, left), maxLeft),
      top: Math.min(Math.max(minTop, top), maxTop),
    };
  }, []);

  useEffect(() => {
    const handleResize = () => {
      setBtnPos((prev) => (prev ? clampBotPos(prev.left, prev.top) : prev));
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [clampBotPos]);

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
  }, [lang, t, user?.activeRole]);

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
        const cleanReply = res.data.reply
          .replace(/^#{1,6}\s+/gm, '')
          .replace(/\*\*([^*]+)\*\*/g, '$1')
          .replace(/`([^`]+)`/g, '$1')
          .trim();
        setMessages((prev) => [
          ...prev,
          { id: `b-${Date.now()}`, sender: 'bot', text: cleanReply, inScope: res.data.inScope !== false },
        ]);
        return;
      }
    } catch {
      // Fallback below
    } finally {
      setSending(false);
    }

    const effectiveLang = detectWebQuestionLang(text, lang);
    const lower = text.toLowerCase().trim().replace(/organization/g, 'organisation');
    if (/^(hi+|hello+|hey+|hlo|namaste|namaskaram|vanakkam|namaskara|namaskar|nomoshkar|good\s*(morning|afternoon|evening)|help|start|హాయ్|హలో|నమస్కారం|నమస్తే|हाय|हेलो|नमस्ते|नमस्कार|வணக்கம்|ஹாய்|ನಮಸ್ಕಾರ|നമസ്കാരം|নমস্কার)[\s!?.]*$/i.test(lower)) {
      setMessages((prev) => [
        ...prev,
        { id: `b-hi-${Date.now()}`, sender: 'bot', text: t('welcome', { lng: effectiveLang, defaultValue: 'Welcome to VeniLearn LMS! How can I help you with your LMS modules today?' }), inScope: true },
      ]);
      return;
    }
    if (/^(?:what is (?:a |an )?(?:lms|venilearn|venilearn lms)|about lms|tell me about lms|about venilearn|explain lms|lms overview|overview of lms)[\s?]*$/i.test(lower)) {
      setMessages((prev) => [
        ...prev,
        { id: `b-about-${Date.now()}`, sender: 'bot', text: 'VeniLearn LMS is a Learning Management System that connects Platform Admins, Organisation Admins, Faculty, and Students across Web and Mobile to manage courses, live classes, assignments, assessments, proctoring, and certificates.', inScope: true },
      ]);
      return;
    }
    if (/(why we use lms|why use lms|purpose of lms|benefits of lms|advantages of lms)/i.test(lower)) {
      setMessages((prev) => [
        ...prev,
        { id: `b-why-${Date.now()}`, sender: 'bot', text: 'We use VeniLearn LMS to:\n1. Centralize courses, learning paths, PDFs, and recorded classes.\n2. Host Google Meet live sessions with Ask-to-Join approval and attendance tracking.\n3. Run AI-generated quizzes, assignments, and proctored exams.\n4. Track learner progress, issue verified certificates, and switch across 8 languages.', inScope: true },
      ]);
      return;
    }
    if (/(features of lms|lms features|what can lms do|what does lms do|venilearn features|modules in lms|lms modules|roles in lms|who can use lms|how lms works|how does lms work)/i.test(lower)) {
      setMessages((prev) => [
        ...prev,
        { id: `b-feat-${Date.now()}`, sender: 'bot', text: 'VeniLearn LMS supports 4 roles (Platform Admin, Organisation Admin, Faculty, and Student) with Courses, Learning Paths, Live Sessions, Attendance, Assignments, Assessments & Proctoring, Reports, Certificates, and an 8-language AI Assistant.', inScope: true },
      ]);
      return;
    }

    const isLms = LMS_KEYWORDS.some((kw) => lower.includes(kw));
    if (!isLms) {
      setMessages((prev) => [
        ...prev,
        { id: `b-nf-${Date.now()}`, sender: 'bot', text: NOT_FOUND_MSG[effectiveLang] || NOT_FOUND_MSG.en, inScope: false },
      ]);
      return;
    }

    const role = String(user?.activeRole || 'student').toLowerCase();
    const isAdmin = role.includes('admin');
    const isFaculty = role.includes('trainer') || role.includes('faculty') || role.includes('instructor');
    let fallbackReply = '';

    if (lower.includes('course') || lower.includes('enroll') || lower.includes('catalog')) {
      fallbackReply = isAdmin
        ? `1. ${t('common:nav.mod_curriculum', { defaultValue: 'Curriculum & Teaching' })} -> ${t('common:nav.admin_courses', { defaultValue: 'Course Catalogue' })} (Course Builder)\n2. ${t('common:nav.admin_enrollments', { defaultValue: 'Enrollments Roster' })} -> Enroll Student`
        : isFaculty
        ? `1. ${t('common:nav.mod_teaching', { defaultValue: 'Teaching & Curriculum' })} -> ${t('common:nav.trainer_courses', { defaultValue: 'My Courses' })}\n2. Use Course Builder to add modules, lessons, and PDF/video materials.`
        : `1. ${t('common:nav.mod_academics', { defaultValue: 'Academics & Learning' })} -> ${t('common:nav.student_courses', { defaultValue: 'My Enrolled Courses' })}\n2. Browse ${t('common:nav.student_catalog', { defaultValue: 'Course Catalog' })} & ${t('common:nav.student_learning_paths', { defaultValue: 'Learning Paths' })}`;
    } else if (lower.includes('organis') || lower.includes('department') || lower.includes('cohort') || lower.includes('onboard') || lower.includes('faculty')) {
      fallbackReply = isAdmin || isFaculty
        ? `1. ${t('common:nav.mod_organisation', { defaultValue: 'Organisation Management' })} -> ${t('common:nav.company_profile', { defaultValue: 'Organization Profile' })}\n2. ${t('common:nav.people_directory', { defaultValue: 'People & Faculty' })} -> ${t('admin:onboardPerson', { defaultValue: 'Onboard Person' })}`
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
          onPointerDown={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            e.currentTarget.setPointerCapture(e.pointerId);
            dragStateRef.current = {
              startX: e.clientX,
              startY: e.clientY,
              origLeft: rect.left,
              origTop: rect.top,
              moved: false,
            };
            setIsDragging(true);
          }}
          onPointerMove={(e) => {
            const ds = dragStateRef.current;
            if (!ds) return;
            const dx = e.clientX - ds.startX;
            const dy = e.clientY - ds.startY;
            if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
              ds.moved = true;
            }
            if (ds.moved) {
              setBtnPos(clampBotPos(ds.origLeft + dx, ds.origTop + dy));
            }
          }}
          onPointerUp={(e) => {
            const ds = dragStateRef.current;
            dragStateRef.current = null;
            setIsDragging(false);
            if (e.currentTarget.hasPointerCapture(e.pointerId)) {
              e.currentTarget.releasePointerCapture(e.pointerId);
            }
            if (ds?.moved) {
              setBtnPos((cur) => {
                if (cur) {
                  try {
                    localStorage.setItem('venilearn_chatbot_btn_pos', JSON.stringify(cur));
                  } catch {}
                }
                return cur;
              });
            } else {
              setOpen(true);
            }
          }}
          onPointerCancel={() => {
            dragStateRef.current = null;
            setIsDragging(false);
          }}
          title="Drag to move • Click to open assistant"
          aria-label={t('title', { defaultValue: 'VeniLearn LMS Assistant' })}
          style={{
            position: 'fixed',
            ...(btnPos
              ? (() => {
                  const c = clampBotPos(btnPos.left, btnPos.top);
                  return { left: `${c.left}px`, top: `${c.top}px` };
                })()
              : { bottom: '24px', right: '24px' }),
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
            cursor: isDragging ? 'grabbing' : 'grab',
            touchAction: 'none',
            userSelect: 'none',
            zIndex: 9990,
          }}
        >
          <LmsAiBotIcon size={26} color="#FFFFFF" strokeWidth={2} />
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
                <LmsAiBotIcon size={20} color="#FFFFFF" strokeWidth={2} />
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
                      <LmsAiBotIcon size={15} color="#6D28D9" strokeWidth={2} />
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
