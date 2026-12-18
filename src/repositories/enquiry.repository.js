const { sql, executeQuery } = require('../database/queryExecutor');
const ENQUIRY_SQL = require('../sql/enquiry.sql');

async function checkDuplicate(collegeId, mobileNumber, email = null) {
  const res = await executeQuery(ENQUIRY_SQL.CHECK_DUPLICATE, [
    { name: 'CollegeId', type: sql.Int, value: collegeId },
    { name: 'MobileNumber', type: sql.NVarChar(30), value: mobileNumber },
    { name: 'Email', type: sql.NVarChar(150), value: email || null },
  ]);
  return res.recordset[0] || null;
}

async function listEnquiries(collegeId, { status = null, courseId = null, sessionId = null, search = null, offset = 0, limit = 20 }) {
  const res = await executeQuery(ENQUIRY_SQL.LIST_ENQUIRIES, [
    { name: 'CollegeId', type: sql.Int, value: collegeId },
    { name: 'Status', type: sql.NVarChar(30), value: status },
    { name: 'CourseId', type: sql.Int, value: courseId },
    { name: 'SessionId', type: sql.Int, value: sessionId },
    { name: 'Search', type: sql.NVarChar(100), value: search },
    { name: 'Offset', type: sql.Int, value: offset },
    { name: 'Limit', type: sql.Int, value: limit },
  ]);
  const rows = res.recordset;
  return { rows, total: rows[0]?.TotalCount || 0 };
}

async function findById(collegeId, enquiryId, txReq = null) {
  const res = await executeQuery(
    ENQUIRY_SQL.FIND_BY_ID,
    [
      { name: 'CollegeId', type: sql.Int, value: collegeId },
      { name: 'EnquiryId', type: sql.Int, value: enquiryId },
    ],
    txReq
  );
  return res.recordset[0] || null;
}

async function createEnquiry(collegeId, data, enquiryNo, duplicateFlag, createdBy, txReq = null) {
  const res = await executeQuery(
    ENQUIRY_SQL.CREATE_ENQUIRY,
    [
      { name: 'CollegeId', type: sql.Int, value: collegeId },
      { name: 'EnquiryNo', type: sql.NVarChar(50), value: enquiryNo },
      { name: 'StudentName', type: sql.NVarChar(150), value: data.studentName },
      { name: 'FatherOrGuardianName', type: sql.NVarChar(150), value: data.fatherOrGuardianName || null },
      { name: 'MobileNumber', type: sql.NVarChar(30), value: data.mobileNumber },
      { name: 'Email', type: sql.NVarChar(150), value: data.email || null },
      { name: 'Address', type: sql.NVarChar(500), value: data.address || null },
      { name: 'CourseId', type: sql.Int, value: data.courseId || null },
      { name: 'SessionId', type: sql.Int, value: data.sessionId || null },
      { name: 'Qualification', type: sql.NVarChar(150), value: data.qualification || null },
      { name: 'EnquirySource', type: sql.NVarChar(80), value: data.enquirySource || null },
      { name: 'AssignedCounsellorUserId', type: sql.Int, value: data.assignedCounsellorUserId || null },
      { name: 'FollowUpDate', type: sql.Date, value: data.followUpDate || null },
      { name: 'Remarks', type: sql.NVarChar(sql.MAX), value: data.remarks || null },
      { name: 'Status', type: sql.NVarChar(30), value: data.status || 'NEW' },
      { name: 'DuplicateFlag', type: sql.Bit, value: duplicateFlag ? 1 : 0 },
      { name: 'CreatedBy', type: sql.Int, value: createdBy },
    ],
    txReq
  );
  return res.recordset[0];
}

async function updateEnquiry(collegeId, enquiryId, data) {
  const res = await executeQuery(ENQUIRY_SQL.UPDATE_ENQUIRY, [
    { name: 'EnquiryId', type: sql.Int, value: enquiryId },
    { name: 'CollegeId', type: sql.Int, value: collegeId },
    { name: 'StudentName', type: sql.NVarChar(150), value: data.studentName },
    { name: 'FatherOrGuardianName', type: sql.NVarChar(150), value: data.fatherOrGuardianName || null },
    { name: 'MobileNumber', type: sql.NVarChar(30), value: data.mobileNumber },
    { name: 'Email', type: sql.NVarChar(150), value: data.email || null },
    { name: 'Address', type: sql.NVarChar(500), value: data.address || null },
    { name: 'CourseId', type: sql.Int, value: data.courseId || null },
    { name: 'SessionId', type: sql.Int, value: data.sessionId || null },
    { name: 'Qualification', type: sql.NVarChar(150), value: data.qualification || null },
    { name: 'EnquirySource', type: sql.NVarChar(80), value: data.enquirySource || null },
    { name: 'AssignedCounsellorUserId', type: sql.Int, value: data.assignedCounsellorUserId || null },
    { name: 'FollowUpDate', type: sql.Date, value: data.followUpDate || null },
    { name: 'Remarks', type: sql.NVarChar(sql.MAX), value: data.remarks || null },
    { name: 'Status', type: sql.NVarChar(30), value: data.status || 'NEW' },
  ]);
  return res.recordset[0] || null;
}

async function updateStatus(collegeId, enquiryId, status, txReq = null) {
  const res = await executeQuery(
    ENQUIRY_SQL.UPDATE_STATUS,
    [
      { name: 'EnquiryId', type: sql.Int, value: enquiryId },
      { name: 'CollegeId', type: sql.Int, value: collegeId },
      { name: 'Status', type: sql.NVarChar(30), value: status },
    ],
    txReq
  );
  return res.recordset[0] || null;
}

async function softDelete(collegeId, enquiryId) {
  const res = await executeQuery(ENQUIRY_SQL.SOFT_DELETE, [
    { name: 'EnquiryId', type: sql.Int, value: enquiryId },
    { name: 'CollegeId', type: sql.Int, value: collegeId },
  ]);
  return res.rowsAffected[0] > 0;
}

async function listFollowups(collegeId, enquiryId) {
  const res = await executeQuery(ENQUIRY_SQL.LIST_FOLLOWUPS, [
    { name: 'CollegeId', type: sql.Int, value: collegeId },
    { name: 'EnquiryId', type: sql.Int, value: enquiryId },
  ]);
  return res.recordset;
}

async function addFollowup(collegeId, enquiryId, data, userId, txReq = null) {
  const res = await executeQuery(
    ENQUIRY_SQL.ADD_FOLLOWUP,
    [
      { name: 'CollegeId', type: sql.Int, value: collegeId },
      { name: 'EnquiryId', type: sql.Int, value: enquiryId },
      { name: 'NextFollowupDate', type: sql.Date, value: data.nextFollowupDate || null },
      { name: 'OutcomeStatus', type: sql.NVarChar(30), value: data.outcomeStatus || 'FOLLOW_UP' },
      { name: 'Notes', type: sql.NVarChar(sql.MAX), value: data.notes || null },
      { name: 'FollowedUpByUserId', type: sql.Int, value: userId },
    ],
    txReq
  );
  return res.recordset[0];
}

module.exports = {
  checkDuplicate,
  listEnquiries,
  findById,
  createEnquiry,
  updateEnquiry,
  updateStatus,
  softDelete,
  listFollowups,
  addFollowup,
};
