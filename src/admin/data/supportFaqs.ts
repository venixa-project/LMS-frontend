export interface SupportFaqItem {
  id: string;
  category:
    | 'Account, Profile & Access'
    | 'Courses, Learning Paths & Content'
    | 'Live Sessions & Attendance'
    | 'Assessments, Grading & Proctoring'
    | 'Certificates, Gamification & Reports';
  question: string;
  answer: string;
}

export const SUPPORT_FAQ_CATEGORIES = [
  'All',
  'Account, Profile & Access',
  'Courses, Learning Paths & Content',
  'Live Sessions & Attendance',
  'Assessments, Grading & Proctoring',
  'Certificates, Gamification & Reports',
] as const;

export const SUPPORT_FAQS: SupportFaqItem[] = [
  {
    id: 'faq-1',
    category: 'Account, Profile & Access',
    question: 'How do I update my password or recover access if I forget it?',
    answer:
      'Go to Profile & Account Settings → Password & Security, enter your current password and a new password (minimum 8 characters), and click Update Password. If you are locked out, use Forgot Password on the login screen or contact your Institution Administrator to resend your credentials.',
  },
  {
    id: 'faq-2',
    category: 'Account, Profile & Access',
    question: 'How do I switch between roles (e.g., Institution Admin, Trainer, Student)?',
    answer:
      'Click your profile menu in the top-right header and select Switch Role. You will immediately see only the portals, dashboards, and permissions assigned to that active role.',
  },
  {
    id: 'faq-3',
    category: 'Account, Profile & Access',
    question: 'How do I customize my profile avatar and interface theme?',
    answer:
      'Students can click Edit Avatar on Profile & Account Settings → General Profile to choose an animated scholar persona. All users can switch between Light Theme and Dark Theme under Theme & Notifications (or using the header theme toggle).',
  },
  {
    id: 'faq-4',
    category: 'Account, Profile & Access',
    question: 'What is an Authorized Digital Signature and how is it used?',
    answer:
      'Admins and Trainers can configure a typed, drawn, or uploaded signature under Profile & Account Settings → Authorized Signature. Once saved, it is automatically applied to official course and assessment certificates issued under your authority.',
  },
  {
    id: 'faq-5',
    category: 'Courses, Learning Paths & Content',
    question: 'How do I enroll in a course or join via an invitation link?',
    answer:
      'Open Course Catalog to browse available courses, or click the direct course invitation link shared by your instructor or administrator. Once enrolled, the course appears in your My Learning / Courses dashboard.',
  },
  {
    id: 'faq-6',
    category: 'Courses, Learning Paths & Content',
    question: 'What types of learning materials are supported inside a course?',
    answer:
      'Courses are organized into modules and lessons supporting HD video lectures, downloadable documents (PDF, DOCX, PPTX, spreadsheets), interactive assignments, AI lesson summaries, and graded assessments.',
  },
  {
    id: 'faq-7',
    category: 'Courses, Learning Paths & Content',
    question: 'Can I track my lesson completion and study progress?',
    answer:
      'Yes. As you watch videos, review materials, and complete lessons, your progress percentage updates automatically in your Student Dashboard, Course Player, and Momentum tracker.',
  },
  {
    id: 'faq-8',
    category: 'Courses, Learning Paths & Content',
    question: 'What are Learning Paths and how do they differ from individual courses?',
    answer:
      'Learning Paths group multiple related courses into a structured sequence or curriculum track so learners can complete multi-course programs in a guided order.',
  },
  {
    id: 'faq-9',
    category: 'Live Sessions & Attendance',
    question: 'How do I join a scheduled Live Session?',
    answer:
      'Navigate to Schedule & Attendance → Live Sessions. Active or upcoming sessions display a Join Session button that connects you to the configured live classroom (such as Google Meet or the integrated live room).',
  },
  {
    id: 'faq-10',
    category: 'Live Sessions & Attendance',
    question: 'How is attendance recorded for Live Sessions?',
    answer:
      'Attendance is tracked automatically when you join and participate in a scheduled live session, and instructors/admins can review or export detailed attendance records in the Attendance Ledger.',
  },
  {
    id: 'faq-11',
    category: 'Assessments, Grading & Proctoring',
    question: 'What happens during a proctored exam or assessment?',
    answer:
      "Depending on the assessment's proctoring policy, the exam player may monitor webcam presence, audio levels, full-screen focus, tab switches, or unauthorized devices. Proctoring incidents are logged for instructor or admin review.",
  },
  {
    id: 'faq-12',
    category: 'Assessments, Grading & Proctoring',
    question: 'What should I do if my camera, microphone, or screen check fails before an exam?',
    answer:
      'Ensure browser permissions for Camera and Microphone are set to Allow, close other apps using your webcam, and refresh the pre-exam system check. If issues persist, contact your instructor before the availability window closes.',
  },
  {
    id: 'faq-13',
    category: 'Assessments, Grading & Proctoring',
    question: 'How are assessments graded and when will I see my results?',
    answer:
      'Objective questions (such as multiple choice) are scored automatically, while descriptive or file-submission tasks are evaluated by trainers using rubrics (with optional AI grading assistance). Results appear once the trainer releases grades.',
  },
  {
    id: 'faq-14',
    category: 'Assessments, Grading & Proctoring',
    question: 'Can I review or appeal a proctoring warning or incident?',
    answer:
      "Yes. Proctoring flags are reviewed by your institution's proctoring team in the Proctoring Center & Incident Review. Contact your instructor or Institution Admin with your assessment name and timestamp if you experienced a technical interruption.",
  },
  {
    id: 'faq-15',
    category: 'Certificates, Gamification & Reports',
    question: 'How do I earn and download my completion certificate?',
    answer:
      'Once you meet the completion or passing criteria for a course or assessment, your certificate is generated automatically and available under My Certificates as a downloadable PDF.',
  },
  {
    id: 'faq-16',
    category: 'Certificates, Gamification & Reports',
    question: 'How can employers or institutions verify a VeniLearn certificate?',
    answer:
      'Every issued certificate includes a unique verification ID/hash and QR/verification link. Anyone can validate its authenticity without logging in via the Public Certificate Verification page.',
  },
  {
    id: 'faq-17',
    category: 'Certificates, Gamification & Reports',
    question: 'How do XP points, ranks, and the Leaderboard work?',
    answer:
      'Students earn XP by completing lessons, passing assessments, and maintaining study momentum. Your standing and rank update dynamically on the Gamification & Leaderboard across your institution.',
  },
  {
    id: 'faq-18',
    category: 'Certificates, Gamification & Reports',
    question: 'How can Admins and Trainers export analytics and reports?',
    answer:
      'Use the Export Filtered Data button on the Dashboard or visit Institution Reports to download real-time Excel/CSV reports for enrollments, completions, attendance, and learner performance.',
  },
];
