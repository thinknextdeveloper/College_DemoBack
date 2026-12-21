const asyncHandler = require('../../utils/asyncHandler');
const { sql, executeQuery } = require('../../database/queryExecutor');
const academicRepo = require('../../repositories/academic.repository');
const auditRepo = require('../../repositories/audit.repository');
const { generateExcelBuffer, parseExcelBuffer } = require('../../utils/excel.util');
const { sendSuccess } = require('../../utils/apiResponse');
const { BadRequestError, ForbiddenError } = require('../../utils/appError');
const { MODULE_CODES } = require('../../config/constants');

const EXPORT_CONFIG = {
  sessions: {
    sheetName: 'Academic Sessions',
    columns: [
      { header: 'SessionName', key: 'SessionName' },
      { header: 'StartDate', key: 'StartDate' },
      { header: 'EndDate', key: 'EndDate' },
      { header: 'IsCurrent', key: 'IsCurrent' },
      { header: 'IsActive', key: 'IsActive' },
    ],
    fetch: (cid) => academicRepo.listSessions(cid),
  },
  departments: {
    sheetName: 'Departments',
    columns: [
      { header: 'DepartmentCode', key: 'DepartmentCode' },
      { header: 'DepartmentName', key: 'DepartmentName' },
      { header: 'Description', key: 'Description' },
      { header: 'IsActive', key: 'IsActive' },
    ],
    fetch: (cid, deptId) => academicRepo.listDepartments(cid).then((rows) => (deptId ? rows.filter((r) => r.DepartmentId === deptId) : rows)),
  },
  courses: {
    sheetName: 'Courses',
    columns: [
      { header: 'CourseCode', key: 'CourseCode' },
      { header: 'CourseName', key: 'CourseName' },
      { header: 'DepartmentName', key: 'DepartmentName' },
      { header: 'DurationYears', key: 'DurationYears' },
      { header: 'TotalSemesters', key: 'TotalSemesters' },
      { header: 'IsActive', key: 'IsActive' },
    ],
    fetch: (cid, deptId) => academicRepo.listCourses(cid, { departmentId: deptId || null }),
  },
  classes: {
    sheetName: 'Classes',
    columns: [
      { header: 'ClassCode', key: 'ClassCode' },
      { header: 'ClassName', key: 'ClassName' },
      { header: 'DepartmentName', key: 'DepartmentName' },
      { header: 'CourseCode', key: 'CourseCode' },
      { header: 'SessionName', key: 'SessionName' },
      { header: 'SemesterOrYear', key: 'SemesterOrYear' },
      { header: 'IsActive', key: 'IsActive' },
    ],
    fetch: (cid, deptId) => academicRepo.listClasses(cid, { departmentId: deptId || null }),
  },
  semesters: {
    sheetName: 'Semesters',
    columns: [
      { header: 'SemesterCode', key: 'SemesterCode' },
      { header: 'SemesterName', key: 'SemesterName' },
      { header: 'SemesterNumber', key: 'SemesterNumber' },
      { header: 'CourseName', key: 'CourseName' },
      { header: 'SessionName', key: 'SessionName' },
      { header: 'IsActive', key: 'IsActive' },
    ],
    fetch: (cid) => academicRepo.listSemesters(cid),
  },
  sections: {
    sheetName: 'Sections',
    columns: [
      { header: 'ClassName', key: 'ClassName' },
      { header: 'SectionName', key: 'SectionName' },
      { header: 'Capacity', key: 'Capacity' },
      { header: 'IsActive', key: 'IsActive' },
    ],
    fetch: (cid) => academicRepo.listSections(cid),
  },
  subjects: {
    sheetName: 'Subjects',
    columns: [
      { header: 'SubjectCode', key: 'SubjectCode' },
      { header: 'SubjectName', key: 'SubjectName' },
      { header: 'DepartmentName', key: 'DepartmentName' },
      { header: 'CourseName', key: 'CourseName' },
      { header: 'SubjectType', key: 'SubjectType' },
      { header: 'Credits', key: 'Credits' },
      { header: 'MaxMarks', key: 'MaxMarks' },
      { header: 'PassingMarks', key: 'PassingMarks' },
      { header: 'IsActive', key: 'IsActive' },
    ],
    fetch: (cid, deptId) => academicRepo.listSubjects(cid, { departmentId: deptId || null }),
  },
};

function resolveHodDeptId(req) {
  if (req.user?.userType !== 'HOD') return null;
  if (!req.user.departmentId) {
    throw new ForbiddenError('HOD account is not assigned to a department');
  }
  return req.user.departmentId;
}

const exportAcademicExcel = asyncHandler(async (req, res) => {
  const entity = String(req.params.entity || '').toLowerCase();
  const cfg = EXPORT_CONFIG[entity];
  if (!cfg) {
    throw new BadRequestError(`Unsupported export entity "${entity}". Allowed: ${Object.keys(EXPORT_CONFIG).join(', ')}`);
  }

  const hodDeptId = resolveHodDeptId(req);
  const rows = await cfg.fetch(req.tenant.collegeId, hodDeptId);
  const buffer = await generateExcelBuffer({
    sheetName: cfg.sheetName,
    columns: cfg.columns,
    rows,
  });

  await auditRepo.logActivity({
    collegeId: req.tenant.collegeId,
    userId: req.user.userId,
    moduleCode: MODULE_CODES.ACADEMIC,
    actionType: 'EXPORT_ACADEMIC_EXCEL',
    entityType: entity,
    newValues: { rowCount: rows.length },
    ipAddress: req.ip,
    userAgent: req.get('user-agent'),
  }).catch(() => {});

  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="academic-${entity}.xlsx"`);
  return res.send(buffer);
});

const bulkImportAcademicExcel = asyncHandler(async (req, res) => {
  const entity = String(req.params.entity || '').toLowerCase();
  if (!['departments', 'courses', 'subjects'].includes(entity)) {
    throw new BadRequestError('Bulk import currently supports: departments, courses, subjects');
  }
  if (!req.file?.buffer) {
    throw new BadRequestError('Please upload an .xlsx Excel file using form field "file"');
  }

  const hodDeptId = resolveHodDeptId(req);
  if (hodDeptId && entity === 'departments') {
    throw new ForbiddenError('HOD users cannot bulk import departments');
  }

  const collegeId = req.tenant.collegeId;
  const rows = await parseExcelBuffer(req.file.buffer);
  if (!rows.length) {
    throw new BadRequestError('The uploaded Excel file contains no data rows');
  }

  const [deptsRes, coursesRes] = await Promise.all([
    executeQuery(`SELECT DepartmentId, DepartmentCode, DepartmentName FROM dbo.Departments WHERE CollegeId = @CollegeId AND IsDeleted = 0`, [
      { name: 'CollegeId', type: sql.Int, value: collegeId },
    ]),
    executeQuery(`SELECT CourseId, CourseCode, CourseName, DepartmentId FROM dbo.Courses WHERE CollegeId = @CollegeId AND IsDeleted = 0`, [
      { name: 'CollegeId', type: sql.Int, value: collegeId },
    ]),
  ]);

  const deptByCode = new Map(deptsRes.recordset.map((d) => [d.DepartmentCode.toUpperCase(), d.DepartmentId]));
  const deptByName = new Map(deptsRes.recordset.map((d) => [d.DepartmentName.toLowerCase(), d.DepartmentId]));
  const courseByCode = new Map(coursesRes.recordset.map((c) => [c.CourseCode.toUpperCase(), c]));
  const courseByName = new Map(coursesRes.recordset.map((c) => [c.CourseName.toLowerCase(), c]));

  let createdCount = 0;
  let skippedDuplicatesCount = 0;
  let failedCount = 0;
  const errors = [];

  for (let i = 0; i < rows.length; i += 1) {
    const row = rows[i];
    const rowNum = i + 2; // Excel row index (header = row 1)
    try {
      if (entity === 'departments') {
        const code = String(row.DepartmentCode || '').trim().toUpperCase();
        const name = String(row.DepartmentName || '').trim();
        if (!code || !name) {
          failedCount += 1;
          errors.push({ row: rowNum, reason: 'DepartmentCode and DepartmentName are required' });
          continue;
        }
        if (deptByCode.has(code)) {
          skippedDuplicatesCount += 1;
          continue;
        }
        const created = await academicRepo.createDepartment(collegeId, {
          departmentCode: code,
          departmentName: name,
          description: row.Description || null,
          isActive: true,
        });
        deptByCode.set(code, created.DepartmentId);
        deptByName.set(name.toLowerCase(), created.DepartmentId);
        createdCount += 1;
      } else if (entity === 'courses') {
        const code = String(row.CourseCode || '').trim().toUpperCase();
        const name = String(row.CourseName || '').trim();
        if (!code || !name) {
          failedCount += 1;
          errors.push({ row: rowNum, reason: 'CourseCode and CourseName are required' });
          continue;
        }
        if (courseByCode.has(code)) {
          skippedDuplicatesCount += 1;
          continue;
        }
        const deptKeyCode = String(row.DepartmentCode || '').trim().toUpperCase();
        const deptKeyName = String(row.DepartmentName || '').trim().toLowerCase();
        const resolvedDeptId = hodDeptId || deptByCode.get(deptKeyCode) || deptByName.get(deptKeyName) || null;
        const created = await academicRepo.createCourse(collegeId, {
          departmentId: resolvedDeptId,
          courseCode: code,
          courseName: name,
          durationYears: row.DurationYears ? Number(row.DurationYears) : 3,
          totalSemesters: row.TotalSemesters ? Number(row.TotalSemesters) : 6,
          isActive: true,
        });
        courseByCode.set(code, created);
        courseByName.set(name.toLowerCase(), created);
        createdCount += 1;
      } else if (entity === 'subjects') {
        const code = String(row.SubjectCode || '').trim().toUpperCase();
        const name = String(row.SubjectName || '').trim();
        if (!code || !name) {
          failedCount += 1;
          errors.push({ row: rowNum, reason: 'SubjectCode and SubjectName are required' });
          continue;
        }
        const dupSub = await executeQuery(
          `SELECT TOP 1 SubjectId FROM dbo.Subjects WHERE CollegeId = @CollegeId AND SubjectCode = @Code AND IsDeleted = 0`,
          [
            { name: 'CollegeId', type: sql.Int, value: collegeId },
            { name: 'Code', type: sql.NVarChar(30), value: code },
          ]
        );
        if (dupSub.recordset.length) {
          skippedDuplicatesCount += 1;
          continue;
        }
        const deptKeyCode = String(row.DepartmentCode || '').trim().toUpperCase();
        const deptKeyName = String(row.DepartmentName || '').trim().toLowerCase();
        const resolvedDeptId = hodDeptId || deptByCode.get(deptKeyCode) || deptByName.get(deptKeyName) || null;
        const crsCode = String(row.CourseCode || '').trim().toUpperCase();
        const crsName = String(row.CourseName || '').trim().toLowerCase();
        const courseObj = courseByCode.get(crsCode) || courseByName.get(crsName) || null;
        const rawType = String(row.SubjectType || 'THEORY').trim().toUpperCase();
        const subjectType = ['THEORY', 'PRACTICAL', 'BOTH'].includes(rawType) ? rawType : 'THEORY';

        await academicRepo.createSubject(collegeId, {
          departmentId: resolvedDeptId || courseObj?.DepartmentId || null,
          courseId: courseObj?.CourseId || null,
          subjectCode: code,
          subjectName: name,
          subjectType,
          credits: row.Credits ? Number(row.Credits) : 4,
          maxMarks: row.MaxMarks ? Number(row.MaxMarks) : 100,
          passingMarks: row.PassingMarks ? Number(row.PassingMarks) : 40,
          isActive: true,
        });
        createdCount += 1;
      }
    } catch (err) {
      failedCount += 1;
      errors.push({ row: rowNum, reason: err.message || 'Invalid row data' });
    }
  }

  await auditRepo.logActivity({
    collegeId,
    userId: req.user.userId,
    moduleCode: MODULE_CODES.ACADEMIC,
    actionType: 'BULK_IMPORT_ACADEMIC',
    entityType: entity,
    newValues: { totalRows: rows.length, createdCount, skippedDuplicatesCount, failedCount },
    ipAddress: req.ip,
    userAgent: req.get('user-agent'),
  }).catch(() => {});

  return sendSuccess(res, {
    message: `Imported ${createdCount} ${entity} (${skippedDuplicatesCount} duplicates skipped, ${failedCount} failed)`,
    data: { entity, totalRows: rows.length, createdCount, skippedDuplicatesCount, failedCount, errors },
  });
});

module.exports = {
  exportAcademicExcel,
  bulkImportAcademicExcel,
};
