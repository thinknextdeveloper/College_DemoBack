const { sql, executeQuery } = require('../database/queryExecutor');

const TABLE_MAP = {
  ENQUIRY: { table: 'dbo.Enquiries', col: 'EnquiryNo', settingCol: 'EnquiryNoFormat', defaultFmt: 'ENQ-{YYYY}-{SEQ}' },
  REGISTRATION: { table: 'dbo.Registrations', col: 'RegistrationNo', settingCol: 'RegistrationNoFormat', defaultFmt: 'REG-{YYYY}-{SEQ}' },
  ADMISSION: { table: 'dbo.Admissions', col: 'AdmissionNo', settingCol: 'AdmissionNoFormat', defaultFmt: 'ADM-{YYYY}-{SEQ}' },
  STUDENT_ADM: { table: 'dbo.Students', col: 'AdmissionNo', settingCol: 'AdmissionNoFormat', defaultFmt: 'ADM-{YYYY}-{SEQ}' },
  STAFF: { table: 'dbo.Staff', col: 'StaffCode', settingCol: 'StaffIdFormat', defaultFmt: 'STF-{YYYY}-{SEQ}' },
  ROLLNO: { table: 'dbo.Students', col: 'RollNo', settingCol: 'RollNoFormat', defaultFmt: '{COURSE}-{YEAR}-{SEQ}' },
};

async function generateNextNumber(collegeId, type, tokens = {}, txReq = null) {
  const cfg = TABLE_MAP[type];
  if (!cfg) throw new Error(`Unknown numbering type: ${type}`);

  const settingsRes = await executeQuery(
    `SELECT TOP 1 ${cfg.settingCol} AS FormatTemplate FROM dbo.CollegeSettings WHERE CollegeId = @CollegeId`,
    [{ name: 'CollegeId', type: sql.Int, value: collegeId }],
    txReq
  );
  const template = settingsRes.recordset[0]?.FormatTemplate || cfg.defaultFmt;

  const countSql =
    type === 'ADMISSION' || type === 'STUDENT_ADM'
      ? `SELECT ((SELECT COUNT(*) FROM dbo.Admissions WHERE CollegeId = @CollegeId) + (SELECT COUNT(*) FROM dbo.Students WHERE CollegeId = @CollegeId AND AdmissionId IS NULL) + 1) AS NextSeq`
      : `SELECT COUNT(*) + 1 AS NextSeq FROM ${cfg.table} WHERE CollegeId = @CollegeId`;

  const countRes = await executeQuery(
    countSql,
    [{ name: 'CollegeId', type: sql.Int, value: collegeId }],
    txReq
  );

  let nextNum = Number(countRes.recordset[0]?.NextSeq || 1);
  const year = String(new Date().getFullYear());
  const formatVal = (n) =>
    template
      .replace(/\{YYYY\}|\{YEAR\}/g, year)
      .replace(/\{SEQ\}/g, String(n).padStart(4, '0'))
      .replace(/\{COURSE\}/g, String(tokens.courseCode || 'GEN').toUpperCase())
      .replace(/\{COLLEGE\}/g, String(tokens.collegeCode || 'CLG').toUpperCase());

  if (type === 'ADMISSION' || type === 'STUDENT_ADM') {
    for (let attempt = 0; attempt < 15; attempt += 1) {
      const candidate = formatVal(nextNum + attempt);
      const dupCheck = await executeQuery(
        `SELECT TOP 1 1 AS ExistsFlag FROM dbo.Students WHERE CollegeId = @CollegeId AND AdmissionNo = @Val AND IsDeleted = 0
         UNION ALL
         SELECT TOP 1 1 AS ExistsFlag FROM dbo.Admissions WHERE CollegeId = @CollegeId AND AdmissionNo = @Val AND IsDeleted = 0`,
        [
          { name: 'CollegeId', type: sql.Int, value: collegeId },
          { name: 'Val', type: sql.NVarChar(50), value: candidate },
        ],
        txReq
      );
      if (!dupCheck.recordset.length) return candidate;
    }
  }

  return formatVal(nextNum);
}

module.exports = { generateNextNumber };
