const { sql, executeQuery } = require('../database/queryExecutor');
const DASHBOARD_SQL = require('../sql/dashboard.sql');
const collegeRepo = require('./college.repository');

async function getCollegeDashboard(collegeId) {
  const [summaryRes, attendanceRes, deptRes, courseRes, trendRes, activityRes, college] = await Promise.all([
    executeQuery(DASHBOARD_SQL.GET_COLLEGE_DASHBOARD, [{ name: 'CollegeId', type: sql.Int, value: collegeId }]),
    executeQuery(DASHBOARD_SQL.ATTENDANCE_SUMMARY, [{ name: 'CollegeId', type: sql.Int, value: collegeId }]),
    executeQuery(DASHBOARD_SQL.DEPARTMENT_WISE_STATS, [{ name: 'CollegeId', type: sql.Int, value: collegeId }]),
    executeQuery(DASHBOARD_SQL.COURSE_WISE_STATS, [{ name: 'CollegeId', type: sql.Int, value: collegeId }]),
    executeQuery(DASHBOARD_SQL.ADMISSION_TREND, [{ name: 'CollegeId', type: sql.Int, value: collegeId }]),
    executeQuery(DASHBOARD_SQL.RECENT_ACTIVITIES, [{ name: 'CollegeId', type: sql.Int, value: collegeId }]),
    collegeRepo.findCollegeById(collegeId),
  ]);

  let widgets = null;
  if (college?.CustomDashboardWidgetsJson) {
    try { widgets = JSON.parse(college.CustomDashboardWidgetsJson); } catch { widgets = null; }
  }

  return {
    metrics: summaryRes.recordset[0],
    attendanceSummary: attendanceRes.recordset[0],
    departmentStats: deptRes.recordset,
    courseStats: courseRes.recordset,
    admissionStats: trendRes.recordset,
    recentActivities: activityRes.recordset,
    customWidgets: widgets,
  };
}

module.exports = { getCollegeDashboard };
