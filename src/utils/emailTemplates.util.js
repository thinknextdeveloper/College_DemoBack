function escapeHtml(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildBrandedLayout({ branding, subject, heading, greeting, paragraphs = [], details = [], note = '' }) {
  const collegeName = branding?.CollegeName || 'Multi-College ERP Platform';
  const brandColor = /^#[0-9a-fA-F]{6}$/.test(branding?.EmailBrandColor || '')
    ? branding.EmailBrandColor
    : '#1e3a8a';
  const footerText = branding?.EmailFooterText
    || `This is an automated notification from ${collegeName}. Please do not share your credentials.`;

  const htmlDetails = details.length
    ? `<table style="width:100%;border-collapse:collapse;margin:16px 0;font-size:14px;">
        ${details
          .map(
            ([label, value]) =>
              `<tr>
                <td style="padding:8px 10px;border:1px solid #e2e8f0;background:#f8fafc;font-weight:600;color:#334155;width:38%;">${escapeHtml(label)}</td>
                <td style="padding:8px 10px;border:1px solid #e2e8f0;color:#0f172a;">${escapeHtml(value ?? '-')}</td>
              </tr>`
          )
          .join('')}
      </table>`
    : '';

  const htmlParagraphs = paragraphs
    .map((p) => `<p style="margin:0 0 12px;line-height:1.6;color:#334155;font-size:14px;">${escapeHtml(p)}</p>`)
    .join('');

  const html = `<!doctype html>
<html>
<head><meta charset="utf-8" /><title>${escapeHtml(subject)}</title></head>
<body style="margin:0;padding:24px;background:#f1f5f9;font-family:Arial,Helvetica,sans-serif;">
  <div style="max-width:600px;margin:0 auto;background:#ffffff;border-radius:10px;overflow:hidden;border:1px solid #e2e8f0;">
    <div style="background:${brandColor};padding:20px 24px;color:#ffffff;">
      <div style="font-size:12px;letter-spacing:1px;text-transform:uppercase;opacity:0.85;">${escapeHtml(branding?.CollegeCode || 'ERP')}</div>
      <div style="font-size:20px;font-weight:700;margin-top:4px;">${escapeHtml(collegeName)}</div>
    </div>
    <div style="padding:24px;">
      <h2 style="margin:0 0 14px;font-size:18px;color:#0f172a;">${escapeHtml(heading)}</h2>
      <p style="margin:0 0 12px;font-size:14px;color:#0f172a;">${escapeHtml(greeting)}</p>
      ${htmlParagraphs}
      ${htmlDetails}
      ${note ? `<p style="margin:14px 0 0;padding:10px 12px;background:#eff6ff;border-left:4px solid ${brandColor};font-size:13px;color:#1e3a8a;">${escapeHtml(note)}</p>` : ''}
    </div>
    <div style="padding:14px 24px;background:#f8fafc;border-top:1px solid #e2e8f0;font-size:12px;color:#64748b;">
      ${escapeHtml(footerText)}
    </div>
  </div>
</body>
</html>`;

  const textParts = [
    collegeName,
    '='.repeat(collegeName.length),
    heading,
    '',
    greeting,
    ...paragraphs,
    ...(details.length ? ['', ...details.map(([k, v]) => `${k}: ${v ?? '-'}`)] : []),
    ...(note ? ['', note] : []),
    '',
    footerText,
  ];

  return {
    subject,
    html,
    text: textParts.join('\n'),
  };
}

const EMAIL_TEMPLATES = {
  REGISTRATION_CONFIRMATION: (data, branding) =>
    buildBrandedLayout({
      branding,
      subject: `Registration Confirmation - ${data.registrationNo}`,
      heading: 'Registration Application Received',
      greeting: `Dear ${data.studentName},`,
      paragraphs: [
        'Your registration has been recorded in our Multi-College ERP portal and is currently under review.',
      ],
      details: [
        ['Registration No', data.registrationNo],
        ['Course', data.courseName],
        ['Academic Session', data.sessionName],
        ['Status', data.status || 'PENDING'],
      ],
    }),

  ADMISSION_CONFIRMATION: (data, branding) =>
    buildBrandedLayout({
      branding,
      subject: `Admission Confirmed - ${data.admissionNo}`,
      heading: 'Provisional Admission Confirmed',
      greeting: `Dear ${data.studentName},`,
      paragraphs: [
        'Congratulations! Your admission application has been approved.',
      ],
      details: [
        ['Admission No', data.admissionNo],
        ['Roll Number', data.rollNo || '-'],
        ['Course', data.courseName || '-'],
        ['Class / Section', `${data.className || '-'} ${data.sectionName || ''}`.trim()],
        ['Admission Date', data.admissionDate || '-'],
      ],
      note: 'You can download your Provisional Admission Letter and Student ID Card from the Student Portal.',
    }),

  STUDENT_ACCOUNT_CREDENTIALS: (data, branding) =>
    buildBrandedLayout({
      branding,
      subject: `Student Portal Login Credentials - ${branding?.CollegeCode || 'ERP'}`,
      heading: 'Your Student Portal Account Is Ready',
      greeting: `Dear ${data.studentName},`,
      paragraphs: [
        'Your student login account has been automatically created upon admission approval.',
      ],
      details: [
        ['College Code', branding?.CollegeCode || data.collegeCode || '-'],
        ['Username', data.username],
        ['Temporary Password', data.temporaryPassword],
        ['Admission No', data.admissionNo],
      ],
      note: 'Please sign in and change your temporary password immediately.',
    }),

  PASSWORD_RESET: (data, branding) =>
    buildBrandedLayout({
      branding,
      subject: 'Password Reset Notification',
      heading: 'Your Password Has Been Reset',
      greeting: `Hello ${data.fullName || data.username},`,
      paragraphs: [
        'An administrator has reset your ERP account password. Use the temporary credentials below to log in.',
      ],
      details: [
        ['Username', data.username],
        ['College Code', branding?.CollegeCode || 'Global / Super Admin'],
        ['Temporary Password', data.temporaryPassword || 'Set by administrator'],
      ],
      note: 'You will be prompted to change your password after signing in.',
    }),

  ATTENDANCE_ALERT: (data, branding) =>
    buildBrandedLayout({
      branding,
      subject: `Low Attendance Alert (${data.percentage}%)`,
      heading: 'Attendance Threshold Alert',
      greeting: `Dear ${data.studentName},`,
      paragraphs: [
        `Your current attendance percentage is ${data.percentage}%, which is below the college requirement of ${data.threshold}%.`,
      ],
      details: [
        ['Roll Number', data.rollNo || '-'],
        ['Classes Attended', `${data.presentCount} / ${data.totalClasses}`],
        ['Required Threshold', `${data.threshold}%`],
      ],
      note: 'Please ensure regular attendance to remain eligible for examinations.',
    }),

  ASSIGNMENT_NOTIFICATION: (data, branding) =>
    buildBrandedLayout({
      branding,
      subject: `Assignment Notification: ${data.title}`,
      heading: data.action === 'GRADED' ? 'Assignment Checked & Graded' : 'New Assignment Assigned',
      greeting: `Dear ${data.studentName || 'Student'},`,
      paragraphs: [
        data.action === 'GRADED'
          ? 'Your assignment submission has been evaluated by your faculty.'
          : 'A new assignment has been published for your class.',
      ],
      details: [
        ['Title', data.title],
        ['Subject', data.subjectName || '-'],
        ['Due Date', data.dueDate || '-'],
        ['Max Marks', data.maxMarks ?? '-'],
        ...(data.marksObtained !== undefined ? [['Marks Obtained', data.marksObtained]] : []),
      ],
    }),

  EXAM_SCHEDULE: (data, branding) =>
    buildBrandedLayout({
      branding,
      subject: `Examination Scheduled: ${data.examName}`,
      heading: 'Upcoming Examination Schedule',
      greeting: `Dear ${data.recipientName || 'Student'},`,
      paragraphs: ['A new examination has been scheduled. Please review the details below.'],
      details: [
        ['Examination', data.examName],
        ['Type', data.examType],
        ['Subject', data.subjectName || '-'],
        ['Exam Date', data.examDate],
        ['Max / Passing Marks', `${data.maxMarks} / ${data.passingMarks}`],
      ],
    }),

  EXAM_RESULT: (data, branding) =>
    buildBrandedLayout({
      branding,
      subject: `Examination Result Published: ${data.examName}`,
      heading: 'Examination Results Published',
      greeting: `Dear ${data.studentName || 'Student'},`,
      paragraphs: ['Your examination result has been published.'],
      details: [
        ['Examination', data.examName],
        ['Subject', data.subjectName || '-'],
        ['Marks Obtained', data.isAbsent ? 'Absent' : `${data.marksObtained} / ${data.maxMarks}`],
        ['Grade', data.grade || '-'],
      ],
    }),

  LEAVE_STATUS: (data, branding) =>
    buildBrandedLayout({
      branding,
      subject: `Leave Application ${data.approvalStatus}`,
      heading: `Leave Application ${data.approvalStatus}`,
      greeting: `Dear ${data.applicantName},`,
      paragraphs: [`Your leave request has been ${String(data.approvalStatus || '').toLowerCase()}.`],
      details: [
        ['From Date', data.fromDate],
        ['To Date', data.toDate],
        ['Status', data.approvalStatus],
        ['Remarks', data.reviewRemarks || '-'],
      ],
    }),

  COLLEGE_ANNOUNCEMENT: (data, branding) =>
    buildBrandedLayout({
      branding,
      subject: `Announcement: ${data.title}`,
      heading: data.title,
      greeting: 'Dear Campus Member,',
      paragraphs: [data.content],
      details: [
        ['Target Audience', data.targetAudience || 'ALL'],
        ['Publish Date', data.publishDate || '-'],
      ],
    }),

  STAFF_NOTIFICATION: (data, branding) =>
    buildBrandedLayout({
      branding,
      subject: data.subject || `Staff Notification - ${branding?.CollegeCode || 'ERP'}`,
      heading: data.heading || 'Staff Portal Notification',
      greeting: `Dear ${data.staffName || 'Faculty Member'},`,
      paragraphs: data.paragraphs || [data.message || 'Please check your Staff Portal for updates.'],
      details: data.details || [],
      note: data.note || '',
    }),

  ADMIN_NOTIFICATION: (data, branding) =>
    buildBrandedLayout({
      branding,
      subject: data.subject || `Administrative Notification - ${branding?.CollegeCode || 'ERP'}`,
      heading: data.heading || 'College Administration Notice',
      greeting: `Dear ${data.adminName || 'Administrator'},`,
      paragraphs: data.paragraphs || [data.message || 'An administrative event occurred in your college workspace.'],
      details: data.details || [],
      note: data.note || '',
    }),
};

function renderEmailTemplate(templateCode, data = {}, branding = null) {
  const builder = EMAIL_TEMPLATES[templateCode];
  if (!builder) {
    throw new Error(`Unknown email template code: ${templateCode}`);
  }
  return builder(data, branding);
}

module.exports = {
  EMAIL_TEMPLATES,
  renderEmailTemplate,
  buildBrandedLayout,
};
