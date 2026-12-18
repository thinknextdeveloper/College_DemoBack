const { sql, executeQuery } = require('../database/queryExecutor');
const { BadRequestError, ForbiddenError } = require('./appError');

const ALLOWED_TENANT_TABLES = {
  Users: { table: 'dbo.Users', idCol: 'UserId' },
  Students: { table: 'dbo.Students', idCol: 'StudentId' },
  Staff: { table: 'dbo.Staff', idCol: 'StaffId' },
  Departments: { table: 'dbo.Departments', idCol: 'DepartmentId' },
  Courses: { table: 'dbo.Courses', idCol: 'CourseId' },
  AcademicSessions: { table: 'dbo.AcademicSessions', idCol: 'SessionId' },
  Classes: { table: 'dbo.Classes', idCol: 'ClassId' },
  Semesters: { table: 'dbo.Semesters', idCol: 'SemesterId' },
  Sections: { table: 'dbo.Sections', idCol: 'SectionId' },
  Subjects: { table: 'dbo.Subjects', idCol: 'SubjectId' },
  FileAttachments: { table: 'dbo.FileAttachments', idCol: 'FileId' },
  Specializations: { table: 'dbo.Specializations', idCol: 'SpecializationId' },
  Batches: { table: 'dbo.Batches', idCol: 'BatchId' },
  Curriculums: { table: 'dbo.Curriculums', idCol: 'CurriculumId' },
  AcademicRegulations: { table: 'dbo.AcademicRegulations', idCol: 'RegulationId' },
  Shifts: { table: 'dbo.Shifts', idCol: 'ShiftId' },
  Designations: { table: 'dbo.Designations', idCol: 'DesignationId' },
  FacultyTypes: { table: 'dbo.FacultyTypes', idCol: 'FacultyTypeId' },
  FacultyCategories: { table: 'dbo.FacultyCategories', idCol: 'FacultyCategoryId' },
  ClassCoordinators: { table: 'dbo.ClassCoordinators', idCol: 'CoordinatorId' },
  HodAssignments: { table: 'dbo.HodAssignments', idCol: 'HodAssignmentId' },
  AdmissionTypes: { table: 'dbo.AdmissionTypes', idCol: 'AdmissionTypeId' },
  StudentCategories: { table: 'dbo.StudentCategories', idCol: 'StudentCategoryId' },
  StudentStatusMasters: { table: 'dbo.StudentStatusMasters', idCol: 'StatusMasterId' },
  DocumentTypes: { table: 'dbo.DocumentTypes', idCol: 'DocumentTypeId' },
  StudentHouses: { table: 'dbo.StudentHouses', idCol: 'HouseId' },
  Buildings: { table: 'dbo.Buildings', idCol: 'BuildingId' },
  Classrooms: { table: 'dbo.Classrooms', idCol: 'ClassroomId' },
  Laboratories: { table: 'dbo.Laboratories', idCol: 'LabId' },
  WorkingDays: { table: 'dbo.WorkingDays', idCol: 'WorkingDayId' },
  LecturePeriods: { table: 'dbo.LecturePeriods', idCol: 'PeriodId' },
  TimeSlots: { table: 'dbo.TimeSlots', idCol: 'TimeSlotId' },
  ExamTypeMasters: { table: 'dbo.ExamTypeMasters', idCol: 'ExamTypeId' },
  GradingSystems: { table: 'dbo.GradingSystems', idCol: 'GradingId' },
  MarksDistributions: { table: 'dbo.MarksDistributions', idCol: 'DistributionId' },
  ResultRules: { table: 'dbo.ResultRules', idCol: 'ResultRuleId' },
  PassingCriteria: { table: 'dbo.PassingCriteria', idCol: 'PassingCriteriaId' },
};

/**
 * Verify all non-null IDs belong to the specified CollegeId and are not soft-deleted.
 */
async function assertIdsInCollege(collegeId, entityName, ids = [], txReq = null) {
  const cfg = ALLOWED_TENANT_TABLES[entityName];
  if (!cfg) throw new Error(`Unsupported tenant entity check: ${entityName}`);

  const uniqueIds = [...new Set(ids.filter((v) => v !== null && v !== undefined))];
  if (!uniqueIds.length) return;

  const res = await executeQuery(
    `SELECT COUNT(*) AS MatchedCount
     FROM ${cfg.table}
     WHERE CollegeId = @CollegeId
       AND IsDeleted = 0
       AND ${cfg.idCol} IN (SELECT TRY_CAST(value AS INT) FROM STRING_SPLIT(@IdsCsv, ','))`,
    [
      { name: 'CollegeId', type: sql.Int, value: collegeId },
      { name: 'IdsCsv', type: sql.NVarChar(sql.MAX), value: uniqueIds.join(',') },
    ],
    txReq
  );

  if ((res.recordset[0]?.MatchedCount || 0) !== uniqueIds.length) {
    throw new ForbiddenError(`One or more ${entityName} references do not belong to your college`);
  }
}

/**
 * Validate cross-master academic hierarchy combinations (Session <-> Batch <-> Course <-> Class <-> Semester <-> Section)
 * without forcing rigid 1-to-1 coupling when optional links are omitted.
 */
async function assertAcademicHierarchy(collegeId, { sessionId = null, courseId = null, batchId = null, classId = null, semesterId = null, sectionId = null }, txReq = null) {
  let resolvedBatch = null;
  if (batchId) {
    await assertIdsInCollege(collegeId, 'Batches', [batchId], txReq);
    const bRes = await executeQuery(
      `SELECT TOP 1 BatchId, BatchName, BatchCode, CourseId, SessionId, ClassId FROM dbo.Batches WHERE BatchId = @BatchId AND CollegeId = @CollegeId AND IsDeleted = 0`,
      [{ name: 'BatchId', type: sql.Int, value: batchId }, { name: 'CollegeId', type: sql.Int, value: collegeId }],
      txReq
    );
    resolvedBatch = bRes.recordset[0] || null;
    if (resolvedBatch) {
      if (sessionId && resolvedBatch.SessionId !== Number(sessionId)) {
        throw new BadRequestError('Selected Batch does not belong to the chosen Academic Session');
      }
      if (courseId && resolvedBatch.CourseId !== Number(courseId)) {
        throw new BadRequestError('Selected Batch does not belong to the chosen Course / Program');
      }
    }
  }

  if (classId) {
    await assertIdsInCollege(collegeId, 'Classes', [classId], txReq);
    const cRes = await executeQuery(
      `SELECT TOP 1 ClassId, SessionId, CourseId FROM dbo.Classes WHERE ClassId = @ClassId AND CollegeId = @CollegeId AND IsDeleted = 0`,
      [{ name: 'ClassId', type: sql.Int, value: classId }, { name: 'CollegeId', type: sql.Int, value: collegeId }],
      txReq
    );
    const cls = cRes.recordset[0];
    if (cls && sessionId && cls.SessionId !== Number(sessionId)) {
      throw new BadRequestError('Selected Class does not belong to the chosen Academic Session');
    }
  }

  if (semesterId) {
    await assertIdsInCollege(collegeId, 'Semesters', [semesterId], txReq);
    const semRes = await executeQuery(
      `SELECT TOP 1 SemesterId, SessionId, ClassId, CourseId FROM dbo.Semesters WHERE SemesterId = @SemesterId AND CollegeId = @CollegeId AND IsDeleted = 0`,
      [{ name: 'SemesterId', type: sql.Int, value: semesterId }, { name: 'CollegeId', type: sql.Int, value: collegeId }],
      txReq
    );
    const sem = semRes.recordset[0];
    if (sem) {
      if (sessionId && sem.SessionId !== Number(sessionId)) {
        throw new BadRequestError('Selected Semester does not belong to the chosen Academic Session');
      }
      if (classId && sem.ClassId && sem.ClassId !== Number(classId)) {
        throw new BadRequestError('Selected Semester is linked to a different Class');
      }
    }
  }

  if (sectionId) {
    await assertIdsInCollege(collegeId, 'Sections', [sectionId], txReq);
    if (classId) {
      const secRes = await executeQuery(
        `SELECT TOP 1 SectionId, ClassId FROM dbo.Sections WHERE SectionId = @SectionId AND CollegeId = @CollegeId AND IsDeleted = 0`,
        [{ name: 'SectionId', type: sql.Int, value: sectionId }, { name: 'CollegeId', type: sql.Int, value: collegeId }],
        txReq
      );
      if (secRes.recordset[0] && secRes.recordset[0].ClassId !== Number(classId)) {
        throw new BadRequestError('Selected Section does not belong to the chosen Class');
      }
    }
  }

  return { resolvedBatch };
}

module.exports = {
  assertIdsInCollege,
  assertAcademicHierarchy,
};
