const { sql, executeQuery } = require('../database/queryExecutor');
const ADMISSION_SQL = require('../sql/admission.sql');

async function listAdmissions(collegeId, { approvalStatus = null, courseId = null, search = null, offset = 0, limit = 20 }) {
  const res = await executeQuery(ADMISSION_SQL.LIST_ADMISSIONS, [
    { name: 'CollegeId', type: sql.Int, value: collegeId },
    { name: 'ApprovalStatus', type: sql.NVarChar(20), value: approvalStatus },
    { name: 'CourseId', type: sql.Int, value: courseId },
    { name: 'Search', type: sql.NVarChar(100), value: search },
    { name: 'Offset', type: sql.Int, value: offset },
    { name: 'Limit', type: sql.Int, value: limit },
  ]);
  const rows = res.recordset;
  return { rows, total: rows[0]?.TotalCount || 0 };
}

async function findById(collegeId, admissionId, txReq = null) {
  const res = await executeQuery(
    ADMISSION_SQL.FIND_BY_ID,
    [
      { name: 'CollegeId', type: sql.Int, value: collegeId },
      { name: 'AdmissionId', type: sql.Int, value: admissionId },
    ],
    txReq
  );
  return res.recordset[0] || null;
}

async function createAdmission(collegeId, data, admissionNo, createdBy, txReq = null) {
  const res = await executeQuery(
    ADMISSION_SQL.CREATE_ADMISSION,
    [
      { name: 'CollegeId', type: sql.Int, value: collegeId },
      { name: 'AdmissionNo', type: sql.NVarChar(50), value: admissionNo },
      { name: 'RegistrationId', type: sql.Int, value: data.registrationId || null },
      { name: 'StudentName', type: sql.NVarChar(150), value: data.studentName },
      { name: 'FatherOrGuardianName', type: sql.NVarChar(150), value: data.fatherOrGuardianName || null },
      { name: 'MobileNumber', type: sql.NVarChar(30), value: data.mobileNumber },
      { name: 'Email', type: sql.NVarChar(150), value: data.email || null },
      { name: 'Gender', type: sql.NVarChar(20), value: data.gender || null },
      { name: 'DateOfBirth', type: sql.Date, value: data.dateOfBirth || null },
      { name: 'Address', type: sql.NVarChar(500), value: data.address || null },
      { name: 'CourseId', type: sql.Int, value: data.courseId },
      { name: 'DepartmentId', type: sql.Int, value: data.departmentId || null },
      { name: 'SessionId', type: sql.Int, value: data.sessionId },
      { name: 'BatchId', type: sql.Int, value: data.batchId || null },
      { name: 'SpecializationId', type: sql.Int, value: data.specializationId || null },
      { name: 'AdmissionTypeId', type: sql.Int, value: data.admissionTypeId || null },
      { name: 'StudentCategoryId', type: sql.Int, value: data.studentCategoryId || null },
      { name: 'HouseId', type: sql.Int, value: data.houseId || null },
      { name: 'ShiftId', type: sql.Int, value: data.shiftId || null },
      { name: 'ClassId', type: sql.Int, value: data.classId || null },
      { name: 'SemesterId', type: sql.Int, value: data.semesterId || null },
      { name: 'SectionId', type: sql.Int, value: data.sectionId || null },
      { name: 'RollNo', type: sql.NVarChar(50), value: data.rollNo || null },
      { name: 'AdmissionBatch', type: sql.NVarChar(50), value: data.admissionBatch || null },
      { name: 'AdmissionDate', type: sql.Date, value: data.admissionDate || new Date().toISOString().slice(0, 10) },
      { name: 'DocumentVerificationStatus', type: sql.NVarChar(20), value: data.documentVerificationStatus || 'PENDING' },
      { name: 'Remarks', type: sql.NVarChar(500), value: data.remarks || null },
      { name: 'CreatedBy', type: sql.Int, value: createdBy },
    ],
    txReq
  );
  return res.recordset[0];
}

async function updateVerification(collegeId, admissionId, status, remarks) {
  const res = await executeQuery(ADMISSION_SQL.UPDATE_VERIFICATION, [
    { name: 'AdmissionId', type: sql.Int, value: admissionId },
    { name: 'CollegeId', type: sql.Int, value: collegeId },
    { name: 'Status', type: sql.NVarChar(20), value: status },
    { name: 'Remarks', type: sql.NVarChar(500), value: remarks || null },
  ]);
  return res.recordset[0] || null;
}

async function updateApproval(collegeId, admissionId, { approvalStatus, approvedByUserId, generatedStudentId = null, rollNo = null, remarks = null }, txReq = null) {
  const res = await executeQuery(
    ADMISSION_SQL.UPDATE_APPROVAL,
    [
      { name: 'AdmissionId', type: sql.Int, value: admissionId },
      { name: 'CollegeId', type: sql.Int, value: collegeId },
      { name: 'ApprovalStatus', type: sql.NVarChar(20), value: approvalStatus },
      { name: 'ApprovedByUserId', type: sql.Int, value: approvedByUserId },
      { name: 'GeneratedStudentId', type: sql.Int, value: generatedStudentId },
      { name: 'RollNo', type: sql.NVarChar(50), value: rollNo },
      { name: 'Remarks', type: sql.NVarChar(500), value: remarks },
    ],
    txReq
  );
  return res.recordset[0] || null;
}

async function softDelete(collegeId, admissionId) {
  const res = await executeQuery(ADMISSION_SQL.SOFT_DELETE, [
    { name: 'AdmissionId', type: sql.Int, value: admissionId },
    { name: 'CollegeId', type: sql.Int, value: collegeId },
  ]);
  return res.rowsAffected[0] > 0;
}

module.exports = {
  listAdmissions,
  findById,
  createAdmission,
  updateVerification,
  updateApproval,
  softDelete,
};
