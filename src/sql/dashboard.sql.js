const DASHBOARD_SQL = {
  GET_COLLEGE_DASHBOARD: `
    SELECT
      (SELECT COUNT(*) FROM dbo.Students WHERE CollegeId = @CollegeId AND IsDeleted = 0 AND Status = N'ACTIVE') AS TotalStudents,
      (SELECT COUNT(*) FROM dbo.Staff WHERE CollegeId = @CollegeId AND IsDeleted = 0 AND Status = N'ACTIVE') AS TotalStaff,
      (SELECT COUNT(*) FROM dbo.Enquiries WHERE CollegeId = @CollegeId AND IsDeleted = 0) AS TotalEnquiries,
      (SELECT COUNT(*) FROM dbo.Registrations WHERE CollegeId = @CollegeId AND IsDeleted = 0) AS TotalRegistrations,
      (SELECT COUNT(*) FROM dbo.Admissions WHERE CollegeId = @CollegeId AND IsDeleted = 0) AS TotalAdmissions,
      (SELECT COUNT(*) FROM dbo.Attendance WHERE CollegeId = @CollegeId AND AttendanceDate = CAST(SYSUTCDATETIME() AS DATE) AND Status = N'PRESENT' AND IsDeleted = 0) AS TodayPresentCount,
      (SELECT COUNT(*) FROM dbo.Attendance WHERE CollegeId = @CollegeId AND AttendanceDate = CAST(SYSUTCDATETIME() AS DATE) AND IsDeleted = 0) AS TodayAttendanceMarked,
      (SELECT COUNT(*) FROM dbo.Assignments WHERE CollegeId = @CollegeId AND DueDate >= SYSUTCDATETIME() AND IsDeleted = 0) AS PendingAssignments,
      (SELECT COUNT(*) FROM dbo.Examinations WHERE CollegeId = @CollegeId AND ExamDate >= CAST(SYSUTCDATETIME() AS DATE) AND IsDeleted = 0) AS UpcomingExaminations;
  `,

  COURSE_WISE_STATS: `
    SELECT c.CourseId, c.CourseCode, c.CourseName,
           (SELECT COUNT(*) FROM dbo.Students s WHERE s.CollegeId = @CollegeId AND s.CourseId = c.CourseId AND s.IsDeleted = 0) AS StudentCount,
           (SELECT COUNT(*) FROM dbo.Admissions a WHERE a.CollegeId = @CollegeId AND a.CourseId = c.CourseId AND a.IsDeleted = 0) AS AdmissionCount
    FROM dbo.Courses c
    WHERE c.CollegeId = @CollegeId AND c.IsDeleted = 0
    ORDER BY c.CourseName ASC;
  `,

  ADMISSION_TREND: `
    SELECT FORMAT(AdmissionDate, 'yyyy-MM') AS MonthKey, COUNT(*) AS AdmissionCount
    FROM dbo.Admissions
    WHERE CollegeId = @CollegeId AND IsDeleted = 0
    GROUP BY FORMAT(AdmissionDate, 'yyyy-MM')
    ORDER BY MonthKey ASC;
  `,

  RECENT_ACTIVITIES: `
    SELECT TOP 10 a.LogId, a.ModuleCode, a.ActionType, a.EntityType, a.EntityId, a.CreatedAt, u.FullName AS UserName
    FROM dbo.ActivityLogs a
    LEFT JOIN dbo.Users u ON u.UserId = a.UserId
    WHERE a.CollegeId = @CollegeId
    ORDER BY a.CreatedAt DESC;
  `,
};

module.exports = DASHBOARD_SQL;
