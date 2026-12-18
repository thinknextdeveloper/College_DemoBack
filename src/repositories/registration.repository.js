const { sql, executeQuery } = require('../database/queryExecutor');
const REGISTRATION_SQL = require('../sql/registration.sql');

async function listRegistrations(collegeId, { approvalStatus = null, courseId = null, search = null, offset = 0, limit = 20 }) {
  const res = await executeQuery(REGISTRATION_SQL.LIST_REGISTRATIONS, [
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

async function findById(collegeId, registrationId, txReq = null) {
  const res = await executeQuery(
    REGISTRATION_SQL.FIND_BY_ID,
    [
      { name: 'CollegeId', type: sql.Int, value: collegeId },
      { name: 'RegistrationId', type: sql.Int, value: registrationId },
    ],
    txReq
  );
  return res.recordset[0] || null;
}

async function createRegistration(collegeId, data, regNo, createdBy, txReq = null) {
  const res = await executeQuery(
    REGISTRATION_SQL.CREATE_REGISTRATION,
    [
      { name: 'CollegeId', type: sql.Int, value: collegeId },
      { name: 'RegistrationNo', type: sql.NVarChar(50), value: regNo },
      { name: 'EnquiryId', type: sql.Int, value: data.enquiryId || null },
      { name: 'StudentName', type: sql.NVarChar(150), value: data.studentName },
      { name: 'FatherOrGuardianName', type: sql.NVarChar(150), value: data.fatherOrGuardianName || null },
      { name: 'MobileNumber', type: sql.NVarChar(30), value: data.mobileNumber },
      { name: 'Email', type: sql.NVarChar(150), value: data.email || null },
      { name: 'Gender', type: sql.NVarChar(20), value: data.gender || null },
      { name: 'DateOfBirth', type: sql.Date, value: data.dateOfBirth || null },
      { name: 'Address', type: sql.NVarChar(500), value: data.address || null },
      { name: 'CourseId', type: sql.Int, value: data.courseId },
      { name: 'SessionId', type: sql.Int, value: data.sessionId },
      { name: 'PreviousQualification', type: sql.NVarChar(150), value: data.previousQualification || null },
      { name: 'PercentageOrCgpa', type: sql.NVarChar(30), value: data.percentageOrCgpa || null },
      { name: 'PhotoFileId', type: sql.Int, value: data.photoFileId || null },
      { name: 'Remarks', type: sql.NVarChar(500), value: data.remarks || null },
      { name: 'CreatedBy', type: sql.Int, value: createdBy },
    ],
    txReq
  );
  return res.recordset[0];
}

async function updateApproval(collegeId, registrationId, status, remarks, actorUserId, txReq = null) {
  const res = await executeQuery(
    REGISTRATION_SQL.UPDATE_APPROVAL,
    [
      { name: 'RegistrationId', type: sql.Int, value: registrationId },
      { name: 'CollegeId', type: sql.Int, value: collegeId },
      { name: 'ApprovalStatus', type: sql.NVarChar(20), value: status },
      { name: 'ApprovedByUserId', type: sql.Int, value: actorUserId },
      { name: 'Remarks', type: sql.NVarChar(500), value: remarks || null },
    ],
    txReq
  );
  return res.recordset[0] || null;
}

async function softDelete(collegeId, registrationId) {
  const res = await executeQuery(REGISTRATION_SQL.SOFT_DELETE, [
    { name: 'RegistrationId', type: sql.Int, value: registrationId },
    { name: 'CollegeId', type: sql.Int, value: collegeId },
  ]);
  return res.rowsAffected[0] > 0;
}

module.exports = {
  listRegistrations,
  findById,
  createRegistration,
  updateApproval,
  softDelete,
};
