const { sql, executeQuery } = require('../database/queryExecutor');
const SHARED_SQL = require('../sql/shared.sql');

async function searchColleges(q) {
  const res = await executeQuery(SHARED_SQL.SEARCH_COLLEGES, [
    { name: 'Q', type: sql.NVarChar(100), value: q },
  ]);
  return res.recordset;
}

async function searchStudents(collegeId, q) {
  const res = await executeQuery(SHARED_SQL.SEARCH_STUDENTS, [
    { name: 'CollegeId', type: sql.Int, value: collegeId },
    { name: 'Q', type: sql.NVarChar(100), value: q },
  ]);
  return res.recordset;
}

async function searchStaff(collegeId, q) {
  const res = await executeQuery(SHARED_SQL.SEARCH_STAFF, [
    { name: 'CollegeId', type: sql.Int, value: collegeId },
    { name: 'Q', type: sql.NVarChar(100), value: q },
  ]);
  return res.recordset;
}

async function searchEnquiries(collegeId, q) {
  const res = await executeQuery(SHARED_SQL.SEARCH_ENQUIRIES, [
    { name: 'CollegeId', type: sql.Int, value: collegeId },
    { name: 'Q', type: sql.NVarChar(100), value: q },
  ]);
  return res.recordset;
}

module.exports = {
  searchColleges,
  searchStudents,
  searchStaff,
  searchEnquiries,
};
