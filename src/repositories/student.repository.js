const { sql, executeQuery } = require('../database/queryExecutor');
const { withTransaction } = require('../database/transaction');
const STUDENT_SQL = require('../sql/student.sql');
const { assertIdsInCollege, assertAcademicHierarchy } = require('../utils/tenantGuard.util');

async function listStudents(collegeId, {
  courseId = null,
  departmentId = null,
  classId = null,
  semesterId = null,
  sectionId = null,
  sessionId = null,
  batchId = null,
  admissionBatch = null,
  status = null,
  loginStatus = null,
  search = null,
  showDeleted = false,
  offset = 0,
  limit = 20,
}) {
  const res = await executeQuery(STUDENT_SQL.LIST_STUDENTS, [
    { name: 'CollegeId', type: sql.Int, value: collegeId },
    { name: 'ShowDeleted', type: sql.Bit, value: showDeleted ? 1 : 0 },
    { name: 'CourseId', type: sql.Int, value: courseId },
    { name: 'DepartmentId', type: sql.Int, value: departmentId },
    { name: 'ClassId', type: sql.Int, value: classId },
    { name: 'SemesterId', type: sql.Int, value: semesterId },
    { name: 'SectionId', type: sql.Int, value: sectionId },
    { name: 'SessionId', type: sql.Int, value: sessionId },
    { name: 'BatchId', type: sql.Int, value: batchId },
    { name: 'AdmissionBatch', type: sql.NVarChar(50), value: admissionBatch },
    { name: 'Status', type: sql.NVarChar(20), value: status },
    { name: 'LoginStatus', type: sql.NVarChar(20), value: loginStatus },
    { name: 'Search', type: sql.NVarChar(100), value: search },
    { name: 'Offset', type: sql.Int, value: offset },
    { name: 'Limit', type: sql.Int, value: limit },
  ]);
  const rows = res.recordset;
  return { rows, total: rows[0]?.TotalCount || 0 };
}

async function createStudent(collegeId, data, txReq = null) {
  await assertIdsInCollege(collegeId, 'Courses', [data.courseId], txReq);
  await assertIdsInCollege(collegeId, 'AcademicSessions', [data.sessionId], txReq);
  if (data.departmentId) await assertIdsInCollege(collegeId, 'Departments', [data.departmentId], txReq);
  if (data.specializationId) await assertIdsInCollege(collegeId, 'Specializations', [data.specializationId], txReq);
  if (data.admissionTypeId) await assertIdsInCollege(collegeId, 'AdmissionTypes', [data.admissionTypeId], txReq);
  if (data.studentCategoryId) await assertIdsInCollege(collegeId, 'StudentCategories', [data.studentCategoryId], txReq);
  if (data.houseId) await assertIdsInCollege(collegeId, 'StudentHouses', [data.houseId], txReq);
  if (data.shiftId) await assertIdsInCollege(collegeId, 'Shifts', [data.shiftId], txReq);
  const { resolvedBatch } = await assertAcademicHierarchy(
    collegeId,
    {
      sessionId: data.sessionId,
      courseId: data.courseId,
      batchId: data.batchId || null,
      classId: data.classId || null,
      semesterId: data.semesterId || null,
      sectionId: data.sectionId || null,
    },
    txReq
  );

  const res = await executeQuery(
    STUDENT_SQL.CREATE_STUDENT,
    [
      { name: 'CollegeId', type: sql.Int, value: collegeId },
      { name: 'UserId', type: sql.Int, value: data.userId || null },
      { name: 'AdmissionId', type: sql.Int, value: data.admissionId || null },
      { name: 'AdmissionNo', type: sql.NVarChar(50), value: data.admissionNo },
      { name: 'RollNo', type: sql.NVarChar(50), value: data.rollNo || null },
      { name: 'AdmissionBatch', type: sql.NVarChar(50), value: data.admissionBatch || resolvedBatch?.BatchName || null },
      { name: 'BatchId', type: sql.Int, value: data.batchId || null },
      { name: 'SpecializationId', type: sql.Int, value: data.specializationId || null },
      { name: 'AdmissionTypeId', type: sql.Int, value: data.admissionTypeId || null },
      { name: 'StudentCategoryId', type: sql.Int, value: data.studentCategoryId || null },
      { name: 'HouseId', type: sql.Int, value: data.houseId || null },
      { name: 'ShiftId', type: sql.Int, value: data.shiftId || null },
      { name: 'StudentName', type: sql.NVarChar(150), value: data.studentName },
      { name: 'FatherOrGuardianName', type: sql.NVarChar(150), value: data.fatherOrGuardianName || null },
      { name: 'MotherName', type: sql.NVarChar(150), value: data.motherName || null },
      { name: 'MobileNumber', type: sql.NVarChar(30), value: data.mobileNumber },
      { name: 'ParentMobile', type: sql.NVarChar(30), value: data.parentMobile || null },
      { name: 'Email', type: sql.NVarChar(150), value: data.email || null },
      { name: 'Gender', type: sql.NVarChar(20), value: data.gender || null },
      { name: 'DateOfBirth', type: sql.Date, value: data.dateOfBirth || null },
      { name: 'Address', type: sql.NVarChar(500), value: data.address || null },
      { name: 'CourseId', type: sql.Int, value: data.courseId },
      { name: 'DepartmentId', type: sql.Int, value: data.departmentId || null },
      { name: 'SessionId', type: sql.Int, value: data.sessionId },
      { name: 'ClassId', type: sql.Int, value: data.classId || null },
      { name: 'SemesterId', type: sql.Int, value: data.semesterId || null },
      { name: 'SectionId', type: sql.Int, value: data.sectionId || null },
      { name: 'Status', type: sql.NVarChar(20), value: data.status || 'ACTIVE' },
    ],
    txReq
  );
  return res.recordset[0];
}

async function findById(collegeId, studentId, txReq = null) {
  const res = await executeQuery(
    STUDENT_SQL.FIND_BY_ID,
    [
      { name: 'CollegeId', type: sql.Int, value: collegeId },
      { name: 'StudentId', type: sql.Int, value: studentId },
    ],
    txReq
  );
  return res.recordset[0] || null;
}

async function updateStudent(collegeId, studentId, data) {
  if (data.departmentId) await assertIdsInCollege(collegeId, 'Departments', [data.departmentId]);
  if (data.classId) await assertIdsInCollege(collegeId, 'Classes', [data.classId]);
  if (data.semesterId) await assertIdsInCollege(collegeId, 'Semesters', [data.semesterId]);
  if (data.sectionId) await assertIdsInCollege(collegeId, 'Sections', [data.sectionId]);
  if (data.batchId) await assertIdsInCollege(collegeId, 'Batches', [data.batchId]);
  if (data.specializationId) await assertIdsInCollege(collegeId, 'Specializations', [data.specializationId]);
  if (data.admissionTypeId) await assertIdsInCollege(collegeId, 'AdmissionTypes', [data.admissionTypeId]);
  if (data.studentCategoryId) await assertIdsInCollege(collegeId, 'StudentCategories', [data.studentCategoryId]);
  if (data.houseId) await assertIdsInCollege(collegeId, 'StudentHouses', [data.houseId]);
  if (data.shiftId) await assertIdsInCollege(collegeId, 'Shifts', [data.shiftId]);
  const res = await executeQuery(STUDENT_SQL.UPDATE_STUDENT, [
    { name: 'StudentId', type: sql.Int, value: studentId },
    { name: 'CollegeId', type: sql.Int, value: collegeId },
    { name: 'StudentName', type: sql.NVarChar(150), value: data.studentName },
    { name: 'FatherOrGuardianName', type: sql.NVarChar(150), value: data.fatherOrGuardianName || null },
    { name: 'MotherName', type: sql.NVarChar(150), value: data.motherName || null },
    { name: 'MobileNumber', type: sql.NVarChar(30), value: data.mobileNumber },
    { name: 'ParentMobile', type: sql.NVarChar(30), value: data.parentMobile || null },
    { name: 'Email', type: sql.NVarChar(150), value: data.email || null },
    { name: 'Gender', type: sql.NVarChar(20), value: data.gender || null },
    { name: 'DateOfBirth', type: sql.Date, value: data.dateOfBirth || null },
    { name: 'Address', type: sql.NVarChar(500), value: data.address || null },
    { name: 'DepartmentId', type: sql.Int, value: data.departmentId || null },
    { name: 'ClassId', type: sql.Int, value: data.classId || null },
    { name: 'SemesterId', type: sql.Int, value: data.semesterId || null },
    { name: 'SectionId', type: sql.Int, value: data.sectionId || null },
    { name: 'BatchId', type: sql.Int, value: data.batchId || null },
    { name: 'SpecializationId', type: sql.Int, value: data.specializationId || null },
    { name: 'AdmissionTypeId', type: sql.Int, value: data.admissionTypeId || null },
    { name: 'StudentCategoryId', type: sql.Int, value: data.studentCategoryId || null },
    { name: 'HouseId', type: sql.Int, value: data.houseId || null },
    { name: 'ShiftId', type: sql.Int, value: data.shiftId || null },
    { name: 'RollNo', type: sql.NVarChar(50), value: data.rollNo || null },
    { name: 'AdmissionBatch', type: sql.NVarChar(50), value: data.admissionBatch || null },
    { name: 'Status', type: sql.NVarChar(20), value: data.status || 'ACTIVE' },
  ]);
  return res.recordset[0] || null;
}

async function promoteOrTransfer(collegeId, studentId, data, actorUserId) {
  return withTransaction(async (txReq) => {
    const current = await findById(collegeId, studentId, txReq);
    if (!current) return null;

    const newStatus = data.actionType === 'ALUMNI'
      ? 'ALUMNI'
      : data.actionType === 'TRANSFER'
        ? 'TRANSFERRED'
        : 'ACTIVE';

    const updated = await executeQuery(
      STUDENT_SQL.PROMOTE_OR_TRANSFER,
      [
        { name: 'StudentId', type: sql.Int, value: studentId },
        { name: 'CollegeId', type: sql.Int, value: collegeId },
        { name: 'ToSessionId', type: sql.Int, value: data.toSessionId || null },
        { name: 'ToClassId', type: sql.Int, value: data.toClassId || null },
        { name: 'ToSectionId', type: sql.Int, value: data.toSectionId || null },
        { name: 'NewStatus', type: sql.NVarChar(20), value: newStatus },
      ],
      txReq
    );

    const logRes = await executeQuery(
      STUDENT_SQL.INSERT_PROMOTION_LOG,
      [
        { name: 'CollegeId', type: sql.Int, value: collegeId },
        { name: 'StudentId', type: sql.Int, value: studentId },
        { name: 'FromSessionId', type: sql.Int, value: current.SessionId },
        { name: 'FromClassId', type: sql.Int, value: current.ClassId },
        { name: 'FromSectionId', type: sql.Int, value: current.SectionId },
        { name: 'ToSessionId', type: sql.Int, value: data.toSessionId || null },
        { name: 'ToClassId', type: sql.Int, value: data.toClassId || null },
        { name: 'ToSectionId', type: sql.Int, value: data.toSectionId || null },
        { name: 'ActionType', type: sql.NVarChar(20), value: data.actionType },
        { name: 'Remarks', type: sql.NVarChar(400), value: data.remarks || null },
        { name: 'ProcessedByUserId', type: sql.Int, value: actorUserId },
      ],
      txReq
    );

    return { student: updated.recordset[0], promotionLog: logRes.recordset[0] };
  });
}

async function softDelete(collegeId, studentId) {
  const res = await executeQuery(STUDENT_SQL.SOFT_DELETE, [
    { name: 'StudentId', type: sql.Int, value: studentId },
    { name: 'CollegeId', type: sql.Int, value: collegeId },
  ]);
  return res.rowsAffected[0] > 0;
}

async function restoreStudent(collegeId, studentId) {
  const res = await executeQuery(STUDENT_SQL.RESTORE_STUDENT, [
    { name: 'StudentId', type: sql.Int, value: studentId },
    { name: 'CollegeId', type: sql.Int, value: collegeId },
  ]);
  return res.recordset[0] || null;
}

async function listDocuments(collegeId, studentId) {
  const res = await executeQuery(STUDENT_SQL.LIST_DOCUMENTS, [
    { name: 'CollegeId', type: sql.Int, value: collegeId },
    { name: 'StudentId', type: sql.Int, value: studentId },
  ]);
  return res.recordset;
}

async function addDocument(collegeId, studentId, fileId, documentType, remarks = null) {
  await assertIdsInCollege(collegeId, 'Students', [studentId]);
  await assertIdsInCollege(collegeId, 'FileAttachments', [fileId]);
  const res = await executeQuery(STUDENT_SQL.ADD_DOCUMENT, [
    { name: 'CollegeId', type: sql.Int, value: collegeId },
    { name: 'StudentId', type: sql.Int, value: studentId },
    { name: 'FileId', type: sql.Int, value: fileId },
    { name: 'DocumentType', type: sql.NVarChar(80), value: documentType },
    { name: 'Remarks', type: sql.NVarChar(300), value: remarks },
  ]);
  return res.recordset[0];
}

module.exports = {
  listStudents,
  createStudent,
  findById,
  updateStudent,
  promoteOrTransfer,
  softDelete,
  restoreStudent,
  listDocuments,
  addDocument,
};
