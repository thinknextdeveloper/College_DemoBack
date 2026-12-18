const PDFDocument = require('pdfkit');

function buildPdfBuffer(renderFn) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 40 });
    const chunks = [];
    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
    renderFn(doc);
    doc.end();
  });
}

async function generateAdmissionLetterPdf({ college, admission, student }) {
  return buildPdfBuffer((doc) => {
    doc.fontSize(18).font('Helvetica-Bold').text(college?.Name || 'College ERP', { align: 'center' });
    doc.fontSize(10).font('Helvetica').text(college?.Address || '', { align: 'center' });
    doc.moveDown();
    doc.moveTo(40, doc.y).lineTo(555, doc.y).stroke();
    doc.moveDown();
    doc.fontSize(14).font('Helvetica-Bold').text('PROVISIONAL ADMISSION LETTER', { align: 'center' });
    doc.moveDown();

    doc.fontSize(11).font('Helvetica');
    const lines = [
      ['Admission Number', admission.AdmissionNo],
      ['Admission Date', String(admission.AdmissionDate).slice(0, 10)],
      ['Student Name', student.StudentName],
      ['Father / Guardian', student.FatherOrGuardianName || '-'],
      ['Course', admission.CourseName || '-'],
      ['Department', admission.DepartmentName || '-'],
      ['Academic Session', admission.SessionName || '-'],
      ['Class / Section', `${admission.ClassName || '-'} / ${admission.SectionName || '-'}`],
      ['Roll Number', student.RollNo || '-'],
    ];

    for (const [label, val] of lines) {
      doc.font('Helvetica-Bold').text(`${label}: `, { continued: true }).font('Helvetica').text(val || '-');
      doc.moveDown(0.35);
    }

    doc.moveDown(2);
    doc.text('This confirms that the above student has been granted admission subject to verification of original records.');
    doc.moveDown(3);
    doc.font('Helvetica-Bold').text('Authorized Signatory', { align: 'right' });
  });
}

async function generateStudentIdCardPdf({ college, student }) {
  return buildPdfBuffer((doc) => {
    doc.rect(120, 80, 350, 220).stroke();
    doc.rect(120, 80, 350, 48).fill('#1e3a8a');
    doc.fillColor('#ffffff').fontSize(13).font('Helvetica-Bold').text(college?.Name || 'College ID Card', 135, 95, { width: 320, align: 'center' });
    doc.fillColor('#000000').fontSize(10).font('Helvetica-Bold').text('STUDENT IDENTITY CARD', 135, 138, { width: 320, align: 'center' });

    doc.fontSize(10).font('Helvetica');
    let y = 165;
    const rows = [
      ['Name', student.StudentName],
      ['Admission No', student.AdmissionNo],
      ['Roll No', student.RollNo || '-'],
      ['Course', student.CourseName || '-'],
      ['Class / Sec', `${student.ClassName || '-'} ${student.SectionName || ''}`],
      ['Mobile', student.MobileNumber || '-'],
    ];
    for (const [k, v] of rows) {
      doc.font('Helvetica-Bold').text(`${k}:`, 140, y, { width: 95 });
      doc.font('Helvetica').text(v || '-', 240, y, { width: 215 });
      y += 18;
    }
  });
}

async function generateMarksheetPdf({ college, student, sessionName, marks }) {
  return buildPdfBuffer((doc) => {
    doc.fontSize(18).font('Helvetica-Bold').text(college?.Name || 'College Marksheet', { align: 'center' });
    doc.fontSize(12).font('Helvetica-Bold').text(`STATEMENT OF MARKS (${sessionName || ''})`, { align: 'center' });
    doc.moveDown();

    doc.fontSize(10).font('Helvetica');
    doc.text(`Student: ${student.StudentName}   |   Admission No: ${student.AdmissionNo}   |   Roll No: ${student.RollNo || '-'}`);
    doc.text(`Course: ${student.CourseName || '-'}   |   Class: ${student.ClassName || '-'}`);
    doc.moveDown();

    let totalMax = 0;
    let totalObt = 0;
    doc.font('Helvetica-Bold');
    doc.text('Subject', 40, doc.y, { width: 180 });
    doc.text('Exam Type', 225, doc.y - 12, { width: 80 });
    doc.text('Max', 310, doc.y - 12, { width: 60 });
    doc.text('Obtained', 375, doc.y - 12, { width: 70 });
    doc.text('Grade', 455, doc.y - 12, { width: 60 });
    doc.moveDown(0.5);
    doc.moveTo(40, doc.y).lineTo(540, doc.y).stroke();
    doc.moveDown(0.5);

    doc.font('Helvetica');
    for (const m of marks) {
      const y = doc.y;
      doc.text(m.SubjectName || '-', 40, y, { width: 180 });
      doc.text(m.ExamType || '-', 225, y, { width: 80 });
      doc.text(String(m.MaxMarks ?? 0), 310, y, { width: 60 });
      doc.text(m.IsAbsent ? 'AB' : String(m.MarksObtained ?? 0), 375, y, { width: 70 });
      doc.text(m.Grade || '-', 455, y, { width: 60 });
      doc.moveDown(0.4);
      totalMax += Number(m.MaxMarks || 0);
      totalObt += m.IsAbsent ? 0 : Number(m.MarksObtained || 0);
    }

    doc.moveDown();
    doc.font('Helvetica-Bold').text(`Total Marks: ${totalObt} / ${totalMax} (${totalMax > 0 ? ((totalObt / totalMax) * 100).toFixed(2) : '0.00'}%)`);
  });
}

async function generateTableReportPdf({ title, collegeName, columns, rows }) {
  return buildPdfBuffer((doc) => {
    doc.fontSize(16).font('Helvetica-Bold').text(collegeName || 'Multi-College ERP', { align: 'center' });
    doc.fontSize(12).font('Helvetica-Bold').text(title, { align: 'center' });
    doc.fontSize(9).font('Helvetica').text(`Generated: ${new Date().toISOString()}`, { align: 'right' });
    doc.moveDown();

    const colWidth = Math.floor(515 / Math.max(1, columns.length));
    let y = doc.y;
    doc.font('Helvetica-Bold').fontSize(8);
    columns.forEach((c, idx) => {
      doc.text(c.header, 40 + idx * colWidth, y, { width: colWidth - 4 });
    });
    doc.moveDown(0.5);
    doc.moveTo(40, doc.y).lineTo(555, doc.y).stroke();
    doc.moveDown(0.3);

    doc.font('Helvetica').fontSize(8);
    for (const row of rows.slice(0, 200)) {
      if (doc.y > 760) doc.addPage();
      const rowY = doc.y;
      columns.forEach((c, idx) => {
        const val = row[c.key] != null ? String(row[c.key]) : '';
        doc.text(val.slice(0, 35), 40 + idx * colWidth, rowY, { width: colWidth - 4 });
      });
      doc.moveDown(0.4);
    }
  });
}

module.exports = {
  generateAdmissionLetterPdf,
  generateStudentIdCardPdf,
  generateMarksheetPdf,
  generateTableReportPdf,
};
