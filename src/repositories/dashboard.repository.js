const { sql, executeQuery } = require('../database/queryExecutor');
const DASHBOARD_SQL = require('../sql/dashboard.sql');
const collegeRepo = require('./college.repository');

async function getCollegeDashboard(collegeId) {
  const params = [{ name: 'CollegeId', type: sql.Int, value: collegeId }];
  const [summaryRes, attRes, deptRes, courseRes, trendRes, activityRes, college] = await Promise.all([
    executeQuery(DASHBOARD_SQL.GET_COLLEGE_DASHBOARD, params),
    executeQuery(DASHBOARD_SQL.ATTENDANCE_SUMMARY, params),
    executeQuery(DASHBOARD_SQL.DEPARTMENT_WISE_STATS, params),
    executeQuery(DASHBOARD_SQL.COURSE_WISE_STATS, params),
    executeQuery(DASHBOARD_SQL.ADMISSION_TREND, params),
    executeQuery(DASHBOARD_SQL.RECENT_ACTIVITIES, params),
    collegeRepo.findCollegeById(collegeId),
  ]);

  let widgets = null;
  if (college?.CustomDashboardWidgetsJson) {
    try { widgets = JSON.parse(college.CustomDashboardWidgetsJson); } catch { widgets = null; }
  }

  return {
    metrics: summaryRes.recordset[0],
    attendanceSummary: attRes.recordset[0] || { TotalRecords: 0, PresentCount: 0, AbsentCount: 0, LeaveCount: 0, AttendancePercentage: 0 },
    departmentStats: deptRes.recordset,
    courseStats: courseRes.recordset,
    admissionStats: trendRes.recordset,
    recentActivities: activityRes.recordset,
    customWidgets: widgets,
  };
}

module.exports = { getCollegeDashboard };
