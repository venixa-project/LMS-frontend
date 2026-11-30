export interface LegalSection {
  title: string;
  paragraphs: string[];
  bullets?: string[];
  subsections?: Array<{
    subtitle: string;
    paragraphs: string[];
    bullets?: string[];
  }>;
}

export interface LegalDocument {
  title: string;
  effectiveDate: string;
  lastUpdated: string;
  intro: string[];
  sections: LegalSection[];
}

export const TERMS_AND_CONDITIONS: LegalDocument = {
  title: 'VeniLearn – TERMS AND CONDITIONS',
  effectiveDate: '25 November 2026',
  lastUpdated: '25 November 2026',
  intro: [
    'These Terms and Conditions ("Terms") govern access to and use of VeniLearn, including its website, web application, mobile application, Learning Management System (LMS), AI-enabled learning tools, assessments, online proctoring facilities, live classes and associated services.',
    'VeniLearn is owned and operated by Venixa Private Limited, India ("Company", "Venixa", "we", "our" or "us").',
    'By accessing, registering, or using VeniLearn, you agree to comply with these Terms and Conditions. If you do not agree with these Terms, you must discontinue using the platform.',
  ],
  sections: [
    {
      title: '1. About VeniLearn',
      paragraphs: [
        'VeniLearn is an AI-enabled Learning Management System designed to support educational institutions, schools, colleges, universities, businesses and industries in managing learning, training, assessments and learner performance.',
        'Depending on the subscription plan and features available, VeniLearn may provide:',
      ],
      bullets: [
        'Course and learning content management.',
        'Learning material creation and distribution.',
        'AI-powered quiz generation.',
        'AI-based assessment creation.',
        'Online examinations and evaluations.',
        'Online proctoring and examination monitoring.',
        'Live online classes and interactive learning sessions.',
        'Student and employee learning management.',
        'AI-based learning recommendations.',
        'Personalized learning paths.',
        'Learning progress tracking.',
        'Performance monitoring and analytics.',
        'Learning predictions and insights.',
        'Trainer, faculty, and administrator dashboards.',
        'Assignment and assessment management.',
        'Certificates and completion records, where available.',
        'Other learning and training management features introduced by Venixa.',
      ],
    },
    {
      title: '2. Eligibility and Authorized Usage',
      paragraphs: [
        'VeniLearn is designed for use by educational institutions, schools, colleges, universities, corporate organizations, trainers, faculty members, administrators, students and employees. By using the platform, you confirm that:',
      ],
      bullets: [
        'You are legally authorized to access and use the services.',
        'If you are an adult user, you have the legal capacity to accept these Terms.',
        'If you are a student or minor, your access is authorized by your parent, legal guardian, or educational institution, as applicable.',
        'You will provide accurate information.',
        'You will use the platform for legitimate educational, academic, professional, or training purposes.',
        'You will comply with applicable laws and institutional policies.',
        'Organizations registering on behalf of their employees or learners confirm that they have the authority to use the platform and provide the required information.',
      ],
    },
    {
      title: '3. Account Registration and Organization Management',
      paragraphs: [
        'Certain features of VeniLearn may require account registration. Users may be required to provide: Full name, Email address, Mobile number, Institution or organization name, Student or employee identification details (where required), Department, course, class, or designation information, and other information required to configure the learning environment.',
        'VeniLearn may support multiple organizations, departments, branches, classes, and user roles including Institution Administrator, Training Administrator, and Student or Learner. Administrators are responsible for assigning appropriate access permissions and ensuring that information is accessible only to authorized users.',
      ],
    },
    {
      title: '4. Account Security and User Responsibilities',
      paragraphs: ['Users are responsible for maintaining the confidentiality of their login credentials. You agree to:'],
      bullets: [
        'Provide accurate account information.',
        'Maintain the confidentiality of login credentials.',
        'Not share accounts with unauthorized individuals.',
        'Use only accounts assigned to you.',
        'Notify Venixa of suspected unauthorized access.',
        'Follow the security instructions provided by your institution or organization.',
        "Avoid attempting to access another user's information without authorization.",
      ],
    },
    {
      title: '5. Learning Content and Course Management',
      paragraphs: [
        'VeniLearn enables authorized administrators, faculty members, trainers, and organizations to create, upload, manage, and distribute learning materials (documents, presentations, PDFs, videos, recorded sessions, course modules, assignments, assessments and quizzes).',
        'Users are responsible for ensuring uploaded content is accurate, appropriate, does not violate intellectual property or privacy rights, and is authorized for distribution. Venixa reserves the right to restrict or remove content that violates these Terms or applicable law.',
      ],
    },
    {
      title: '6. AI-Powered Features',
      paragraphs: [
        'VeniLearn may use artificial intelligence and machine learning technologies to provide AI-generated quizzes, AI-assisted assessment creation, learning content recommendations, personalized learning suggestions, performance analysis, learning progress predictions, and automated insights.',
      ],
      subsections: [
        {
          subtitle: '6.1 AI-Generated Content',
          paragraphs: [
            'AI-generated quizzes, questions, assessments, recommendations, and other educational materials are provided as learning assistance and may occasionally contain inaccuracies or incomplete information. Teachers, trainers, faculty members, and administrators should review AI-generated materials before using them for formal assessments.',
          ],
        },
        {
          subtitle: '6.2 AI Recommendations',
          paragraphs: [
            'AI-based recommendations are intended to support learning and improve educational engagement and are not guaranteed to produce specific academic or professional outcomes.',
          ],
        },
        {
          subtitle: '6.3 Learning Predictions and Analytics',
          paragraphs: [
            'Learning predictions, performance insights and analytics should not be treated as the sole basis for important academic, employment or other consequential decisions without appropriate human review.',
          ],
        },
        {
          subtitle: '6.4 AI Limitations',
          paragraphs: [
            'Venixa does not guarantee that AI-generated information will always be accurate, unbiased, complete, or suitable for every learning requirement. Users and institutions remain responsible for reviewing and validating AI-generated outputs before relying on them.',
          ],
        },
      ],
    },
    {
      title: '7. Online Assessments and Examinations',
      paragraphs: [
        'Users agree to follow examination instructions, complete assessments independently unless collaboration is permitted, avoid unauthorized assistance, not share examination questions or answers without permission, not manipulate results, not attempt to bypass examination security mechanisms, and not impersonate another learner.',
        'Educational institutions and organizations are responsible for defining examination rules, assessment criteria, evaluation procedures, and academic policies.',
      ],
    },
    {
      title: '8. Online Proctoring and Examination Monitoring',
      paragraphs: [
        'Depending on subscription plan and configuration, online proctoring may involve camera access, microphone access, screen monitoring or sharing, browser activity monitoring, session recording, identity verification, and detection of suspicious activities.',
      ],
      subsections: [
        {
          subtitle: '8.1 User Consent and Authorization',
          paragraphs: [
            'Users must provide required permissions before participating in monitored examinations. For children, applicable parental or lawful guardian consent and safeguards must be implemented as required by law.',
          ],
        },
        {
          subtitle: '8.2 Examination Integrity',
          paragraphs: [
            'Automated flags or monitoring alerts do not necessarily establish academic misconduct. The educational institution or organization is responsible for reviewing flagged incidents and making appropriate decisions through authorized human reviewers.',
          ],
        },
        {
          subtitle: '8.3 Technical Limitations',
          paragraphs: [
            'Camera quality, internet connectivity, device compatibility, and lighting conditions may affect monitoring results. Venixa does not guarantee that automated proctoring will identify every violation.',
          ],
        },
      ],
    },
    {
      title: '9. Live Classes and Online Learning Sessions',
      paragraphs: [
        'Live sessions may include audio and video communication, screen sharing, interactive discussions, attendance tracking, chat and messaging, session recording, and resource sharing. Users must behave respectfully and comply with trainer instructions. Recording or redistributing live sessions without authorization is prohibited.',
      ],
    },
    {
      title: '10. User Content and Intellectual Property',
      paragraphs: [
        'Users and organizations retain ownership of their uploaded content, subject to applicable third-party rights, and grant Venixa a limited, non-exclusive permission to host, store, process, and display that content solely to provide, maintain, and support VeniLearn services.',
        "All rights relating to VeniLearn's software, source code, interface, design, AI tools, platform architecture, branding, logos and proprietary technology remain with Venixa Private Limited or its respective licensors.",
      ],
    },
    {
      title: '11. Employee and Learner Data',
      paragraphs: [
        'VeniLearn may process profile information, course enrollments, learning progress, attendance, assessment scores, quiz responses, assignment submissions, examination records, analytics, and proctoring-related data. Institutions are responsible for ensuring data is collected and processed lawfully.',
      ],
    },
    {
      title: '12. Subscription Plans, Pricing and Payments',
      paragraphs: [
        'VeniLearn may offer free trials, free plans, or paid subscription plans. Certain features may require paid plans, payments may be required in advance, applicable taxes including GST may be charged, and payments may be processed through authorized third-party payment providers.',
      ],
    },
    {
      title: '13. Refund and Cancellation Policy',
      paragraphs: [
        'Subscription payments and refunds are subject to the plan-specific conditions communicated at purchase. Users may contact Venixa support for duplicate payments, payment deduction without activation, incorrect billing, or technical access issues. Nothing in this section limits statutory consumer rights.',
      ],
    },
    {
      title: '14. Acceptable Use Policy',
      paragraphs: [
        'Users must not use VeniLearn for unlawful, fraudulent, abusive, or unauthorized purposes, including impersonation, accessing unauthorized records, manipulating assessment results, cheating, uploading malicious software, violating IP or privacy rights, bypassing proctoring/security, or reverse engineering source code.',
      ],
    },
    {
      title: '15. Third-Party Services and Integrations',
      paragraphs: [
        'VeniLearn may integrate with cloud hosting, video conferencing, payment gateways, communication tools, and authentication services. Such services are subject to their own terms and privacy policies.',
      ],
    },
    {
      title: '16. Service Availability and Maintenance',
      paragraphs: [
        'Venixa aims to provide reliable access, though availability may be affected by scheduled maintenance, software updates, infrastructure failures, connectivity issues, cybersecurity incidents, or events beyond reasonable control.',
      ],
    },
    {
      title: '17. Data Backup and Retention',
      paragraphs: [
        'Venixa may maintain infrastructure backups, however users and organizations should maintain appropriate copies of important academic and training records. Data retention and deletion follow the Privacy Policy, applicable contracts, and applicable laws.',
      ],
    },
    {
      title: '18. Disclaimer of Warranties',
      paragraphs: [
        'VeniLearn is provided on an "as available" basis. To the maximum extent permitted by applicable law, Venixa does not guarantee uninterrupted availability, absolute accuracy of AI-generated content or automated proctoring, or specific academic/professional outcomes.',
      ],
    },
    {
      title: '19. Limitation of Liability',
      paragraphs: [
        'To the maximum extent permitted by applicable law, Venixa shall not be liable for indirect, incidental, special or consequential losses arising from use or inability to use VeniLearn. Nothing in these Terms excludes liability that cannot legally be excluded under applicable law.',
      ],
    },
    {
      title: '20. Suspension and Termination',
      paragraphs: [
        'Venixa may suspend, restrict, or terminate access where a user violates these Terms, engages in fraudulent/unlawful activity, compromises security, or where required by law. Organizations may request account closure by contacting Venixa support.',
      ],
    },
    {
      title: '21. Data Protection and Privacy – DPDP Act Compliance',
      paragraphs: [
        'Venixa is committed to protecting personal data in compliance with the Digital Personal Data Protection Act, 2023 (DPDP Act), the Digital Personal Data Protection Rules, 2025, and applicable Government of India directions.',
      ],
      subsections: [
        {
          subtitle: '21.1 Data Fiduciary and Data Processor Roles',
          paragraphs: [
            'Venixa may act as a Data Fiduciary for its own account management, billing, and security operations, and as a Data Processor when processing learner/employee data on behalf of an institution or organization.',
          ],
        },
        {
          subtitle: '21.4 Children’s Personal Data & 21.5 Data Principal Rights',
          paragraphs: [
            'For individuals under 18 years of age, applicable parental/lawful guardian consent and safeguards under the DPDP Act will be implemented. Individuals may exercise rights of access, correction, erasure, consent withdrawal, grievance redressal, and nomination as provided by law.',
          ],
        },
      ],
    },
    {
      title: '22. Changes to These Terms',
      paragraphs: [
        'Venixa may update these Terms to reflect changes in services, technology, business operations, or applicable laws, with a revised effective date published on the website or application.',
      ],
    },
    {
      title: '23. Governing Law and Jurisdiction',
      paragraphs: [
        'These Terms shall be governed by the laws of India. Subject to applicable consumer protection laws and mandatory legal requirements, courts in Hyderabad, Telangana, India shall have jurisdiction over disputes arising from these Terms.',
      ],
    },
    {
      title: '24. Contact Information',
      paragraphs: [
        'Company: Venixa Private Limited | Product: VeniLearn',
        'Website: https://www.venixa.co.in | Email: support@venixa.co.in | Phone: +91 92819 77100',
      ],
    },
  ],
};

export const PRIVACY_POLICY: LegalDocument = {
  title: 'VeniLearn – PRIVACY POLICY',
  effectiveDate: '25 November 2026',
  lastUpdated: '25 November 2026',
  intro: [
    'Venixa Private Limited ("Company", "Venixa", "we", "our" or "us") respects the privacy and security of individuals and organizations using VeniLearn.',
    'This Privacy Policy explains how we collect, use, store, process, share, and protect personal information when users access our website, web application, mobile application, Learning Management System (LMS), AI-powered learning tools, assessments, online proctoring facilities, and associated services.',
    'By accessing or using VeniLearn, you acknowledge that you have read this Privacy Policy.',
  ],
  sections: [
    {
      title: '1. Information We Collect',
      paragraphs: ['Depending on the features used and institutional configuration, we may collect:'],
      bullets: [
        '1.1 Personal Information: Full name, email address, mobile number, date of birth (where required), profile information, and institution name.',
        '1.2 Institution & Organization Information: Organization name, address, departments, courses, classes/batches, administrator/faculty details, subscription and billing details.',
        '1.3 Employee & Learner Information: Names, emails, mobile numbers, IDs, enrollment records, attendance, assessment scores, submissions, and certificates.',
        '1.4 Learning Content & Academic Information: Course materials, documents, videos, assignments, quiz questions/responses, and evaluation records.',
        '1.5 Assessment & Examination Information: Questions, responses, scores, timestamps, duration, attempt history, and activity logs.',
        '1.6 Online Proctoring Information: Where enabled, webcam images/recordings, microphone audio, screen monitoring/sharing, session recordings, identity verification, browser/device activity, and proctoring alerts.',
        '1.7 Live Class Information: Audio/video (where enabled), attendance, chat messages, participation records, screen sharing, and session recordings.',
        '1.8 AI & Learning Analytics: Quiz generation inputs, learning progress, engagement, performance analytics, and recommendations.',
        '1.9 Device & Technical Information: Device type, OS, browser, IP address, app version, login timestamps, access logs, and diagnostics.',
        '1.10 Payment Information: Transaction reference numbers, payment confirmations, and billing metadata processed via authorized payment providers.',
      ],
    },
    {
      title: '2. How We Use Information',
      paragraphs: [
        'We use collected information to create and manage accounts, configure organizations, deliver LMS courses, manage enrollments, conduct live classes and assessments, generate AI quizzes and recommendations, support proctoring, track attendance and analytics, provide support, maintain security, process payments, and comply with legal obligations.',
      ],
    },
    {
      title: '3. AI Processing and Automated Learning Features',
      paragraphs: [
        'AI technologies may be used to generate quizzes, recommend courses, identify learning gaps, and analyze performance. Teachers and administrators should review AI-generated content before formal use, and predictions should not be the sole basis for consequential decisions without human review.',
        'We do not authorize the use of customer or learner personal data for training general-purpose AI models unless separately disclosed and lawfully authorized.',
      ],
    },
    {
      title: '4. Online Proctoring and Monitoring Privacy',
      paragraphs: [
        'Proctoring data is used solely to verify participation, support identity verification, monitor sessions, and support institutional examination integrity. Automated alerts do not automatically establish misconduct; human reviewers make final decisions. Retention follows institutional policies and applicable law.',
      ],
    },
    {
      title: '5. Live Classes and Recording Privacy',
      paragraphs: [
        'Where recording is enabled, participants are notified and recordings are used for learning, revision, training, and authorized review. Users must not record or redistribute live sessions without authorization.',
      ],
    },
    {
      title: "6. Children's Personal Data and Student Privacy",
      paragraphs: [
        'Where VeniLearn processes data of students below 18 years of age, safeguards are implemented under Indian data protection laws, including verifiable parental or lawful guardian consent where required, strict access controls, and no targeted advertising or unauthorized behavioural monitoring of children.',
      ],
    },
    {
      title: '7. Data Sharing and Disclosure',
      paragraphs: [
        'Venixa does not sell personal information to third parties. Information may be shared only with authorized institutional personnel, contracted service providers (cloud hosting, databases, AI infrastructure, video, payments, email, security), legal/regulatory authorities when required by law, or in connection with business transfers subject to safeguards.',
      ],
    },
    {
      title: '8. Data Fiduciary and Data Processor Responsibilities',
      paragraphs: [
        'Venixa acts as a Data Fiduciary for its own registration, billing, security, and support operations, and as a Data Processor when processing student/employee data on behalf of institutions acting as Data Fiduciaries.',
      ],
    },
    {
      title: '9. Data Storage and Retention',
      paragraphs: [
        'Personal and institutional information is retained only as long as necessary to provide services, maintain academic/assessment records, fulfill contractual obligations, maintain security, and meet legal requirements, after which appropriate deletion or anonymization measures are taken.',
      ],
    },
    {
      title: '10. Data Security',
      paragraphs: [
        'Venixa implements authentication mechanisms, role-based access controls, secure communication protocols, infrastructure safeguards, security logging, and backup/recovery measures.',
      ],
    },
    {
      title: '11. User Rights and Choices',
      paragraphs: [
        'Subject to applicable laws, individuals may request access, correction, updating, deletion (where permissible), withdrawal of consent, grievance redressal, or nomination as provided by law.',
      ],
    },
    {
      title: '12. Cookies & 13. Third-Party Services & 14. International Data Processing',
      paragraphs: [
        'We use cookies/local storage for sessions, preferences, security, and analytics. Third-party integrations are governed by their own policies and contractual safeguards. Any international data transfers comply with applicable Indian data protection laws.',
      ],
    },
    {
      title: '15. Communication and Marketing',
      paragraphs: [
        'We send essential service, security, enrollment, class, and assessment notifications. Users may opt out of any marketing communications via preferences or by contacting us.',
      ],
    },
    {
      title: '16. Digital Personal Data Protection Act, 2023 (DPDP Act) Compliance',
      paragraphs: [
        'Venixa complies with India’s Digital Personal Data Protection Act, 2023 (DPDP Act) and Digital Personal Data Protection Rules, 2025, ensuring lawful processing, clear notice and consent, Data Principal rights (Access, Correction, Erasure, Consent Withdrawal, Grievance Redressal, Nomination), children’s data safeguards, security safeguards, and breach notification.',
      ],
    },
    {
      title: '17. Changes & 18. Grievance Redressal & 19. Applicable Law',
      paragraphs: [
        'This Privacy Policy is governed by the laws of India, including the DPDP Act 2023, DPDP Rules 2025, and Information Technology Act, 2000.',
        'For privacy requests or grievances, contact: Venixa Private Limited | Website: https://www.venixa.co.in | Email: support@venixa.co.in | Phone: +91 92819 77100',
      ],
    },
  ],
};
