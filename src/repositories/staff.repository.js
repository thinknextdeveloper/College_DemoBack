const { sql, executeQuery } = require('../database/queryExecutor');
const STAFF_SQL = require('../sql/staff.sql');

async function listStaff(collegeId, { departmentId = null, status = null, search = null, offset = 0, limit = 20 }) {
  const res = await executeQuery(STAFF_SQL.LIST_STAFF, [
    { name: 'CollegeId', type: sql.Int, value: collegeId },
    { name: 'DepartmentId', type: sql.Int, value: departmentId },
    { name: 'Status', type: sql.NVarChar(20), value: status },
    { name: 'Search', type: sql.NVarChar(100), value: search },
    { name: 'Offset', type: sql.Int, value: offset },
    { name: 'Limit', type: sql.Int, value: limit },
  ]);
  const rows = res.recordset;
  return { rows, total: rows[0]?.TotalCount || 0 };
}

async function findById(collegeId, staffId) {
  const res = await executeQuery(STAFF_SQL.FIND_BY_ID, [
    { name: 'CollegeId', type: sql.Int, value: collegeId },
    { name: 'StaffId', type: sql.Int, value: staffId },
  ]);
  return res.recordset[0] || null;
}

async function createStaff(collegeId, userId, staffCode, data, txReq = null) {
  const res = await executeQuery(
    STAFF_SQL.CREATE_STAFF,
    [
      { name: 'CollegeId', type: sql.Int, value: collegeId },
      { name: 'UserId', type: sql.Int, value: userId },
      { name: 'StaffCode', type: sql.NVarChar(40), value: staffCode },
      { name: 'DepartmentId', type: sql.Int, value: data.departmentId || null },
      { name: 'DesignationId', type: sql.Int, value: data.designationId || null },
      { name: 'FacultyTypeId', type: sql.Int, value: data.facultyTypeId || null },
      { name: 'FacultyCategoryId', type: sql.Int, value: data.facultyCategoryId || null },
      { name: 'FullName', type: sql.NVarChar(150), value: data.fullName },
      { name: 'Designation', type: sql.NVarChar(100), value: data.designation || null },
      { name: 'Qualification', type: sql.NVarChar(150), value: data.qualification || null },
      { name: 'Gender', type: sql.NVarChar(20), value: data.gender || null },
      { name: 'DateOfBirth', type: sql.Date, value: data.dateOfBirth || null },
      { name: 'JoiningDate', type: sql.Date, value: data.joiningDate || null },
      { name: 'Phone', type: sql.NVarChar(30), value: data.phone || null },
      { name: 'Email', type: sql.NVarChar(150), value: data.email || null },
      { name: 'Address', type: sql.NVarChar(500), value: data.address || null },
      { name: 'Status', type: sql.NVarChar(20), value: data.status || 'ACTIVE' },
    ],
    txReq
  );
  return res.recordset[0];
}

async function updateStaff(collegeId, staffId, data) {
  const res = await executeQuery(STAFF_SQL.UPDATE_STAFF, [
    { name: 'StaffId', type: sql.Int, value: staffId },
    { name: 'CollegeId', type: sql.Int, value: collegeId },
    { name: 'DepartmentId', type: sql.Int, value: data.departmentId || null },
    { name: 'DesignationId', type: sql.Int, value: data.designationId || null },
    { name: 'FacultyTypeId', type: sql.Int, value: data.facultyTypeId || null },
    { name: 'FacultyCategoryId', type: sql.Int, value: data.facultyCategoryId || null },
    { name: 'FullName', type: sql.NVarChar(150), value: data.fullName },
    { name: 'Designation', type: sql.NVarChar(100), value: data.designation || null },
    { name: 'Qualification', type: sql.NVarChar(150), value: data.qualification || null },
    { name: 'Gender', type: sql.NVarChar(20), value: data.gender || null },
    { name: 'DateOfBirth', type: sql.Date, value: data.dateOfBirth || null },
    { name: 'JoiningDate', type: sql.Date, value: data.joiningDate || null },
    { name: 'Phone', type: sql.NVarChar(30), value: data.phone || null },
    { name: 'Email', type: sql.NVarChar(150), value: data.email || null },
    { name: 'Address', type: sql.NVarChar(500), value: data.address || null },
    { name: 'Status', type: sql.NVarChar(20), value: data.status || 'ACTIVE' },
  ]);
  return res.recordset[0] || null;
}

async function softDelete(collegeId, staffId) {
  const res = await executeQuery(STAFF_SQL.SOFT_DELETE, [
    { name: 'StaffId', type: sql.Int, value: staffId },
    { name: 'CollegeId', type: sql.Int, value: collegeId },
  ]);
  return res.rowsAffected[0] > 0;
}

module.exports = {
  listStaff,
  findById,
  createStaff,
  updateStaff,
  softDelete,
};
