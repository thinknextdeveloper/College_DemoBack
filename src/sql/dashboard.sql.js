const DASHBOARD_SQL = {
  GET_COLLEGE_DASHBOARD: `
    SELECT
      (SELECT COUNT(*) FROM dbo.Students WHERE CollegeId = @CollegeId AND IsDeleted = 0 AND Status = N'ACTIVE') AS TotalStudents,
      (SELECT COUNT(*) FROM dbo.Staff WHERE CollegeId = @CollegeId AND IsDeleted = 0 AND Status = N'ACTIVE') AS TotalStaff,
      (SELECT COUNT(*) FROM dbo.Users WHERE CollegeId = @CollegeId AND IsDeleted = 0 AND IsActive = 1 AND UserType = N'HOD') AS TotalHods,
      (SELECT COUNT(*) FROM dbo.Departments WHERE CollegeId = @CollegeId AND IsDeleted = 0) AS TotalDepartments,
      (SELECT COUNT(*) FROM dbo.Courses WHERE CollegeId = @CollegeId AND IsDeleted = 0) AS TotalCourses,
      (SELECT COUNT(*) FROM dbo.Classes WHERE CollegeId = @CollegeId AND IsDeleted = 0) AS TotalClasses,
      (SELECT COUNT(*) FROM dbo.Batches WHERE CollegeId = @CollegeId AND IsDeleted = 0 AND IsActive = 1) AS ActiveBatches,
      (SELECT COUNT(*) FROM dbo.Enquiries WHERE CollegeId = @CollegeId AND IsDeleted = 0) AS TotalEnquiries,
      (SELECT COUNT(*) FROM dbo.Registrations WHERE CollegeId = @CollegeId AND IsDeleted = 0) AS TotalRegistrations,
      (SELECT COUNT(*) FROM dbo.Admissions WHERE CollegeId = @CollegeId AND IsDeleted = 0) AS TotalAdmissions,
      (SELECT COUNT(*) FROM dbo.Admissions WHERE CollegeId = @CollegeId AND IsDeleted = 0 AND ApprovalStatus = N'PENDING') AS PendingAdmissions,
      (SELECT COUNT(*) FROM dbo.Attendance WHERE CollegeId = @CollegeId AND AttendanceDate = CAST(SYSUTCDATETIME() AS DATE) AND Status = N'PRESENT' AND IsDeleted = 0) AS TodayPresentCount,
      (SELECT COUNT(*) FROM dbo.Attendance WHERE CollegeId = @CollegeId AND AttendanceDate = CAST(SYSUTCDATETIME() AS DATE) AND Status = N'ABSENT' AND IsDeleted = 0) AS TodayAbsentCount,
      (SELECT COUNT(*) FROM dbo.Attendance WHERE CollegeId = @CollegeId AND AttendanceDate = CAST(SYSUTCDATETIME() AS DATE) AND Status = N'LEAVE' AND IsDeleted = 0) AS TodayLeaveCount,
      (SELECT COUNT(*) FROM dbo.Attendance WHERE CollegeId = @CollegeId AND AttendanceDate = CAST(SYSUTCDATETIME() AS DATE) AND IsDeleted = 0) AS TodayAttendanceMarked,
      (SELECT CASE WHEN COUNT(*) = 0 THEN 0 ELSE CAST(ROUND(100.0 * SUM(CASE WHEN Status = N'PRESENT' THEN 1 ELSE 0 END) / COUNT(*), 2) AS DECIMAL(5,2)) END
       FROM dbo.Attendance WHERE CollegeId = @CollegeId AND IsDeleted = 0 AND AttendanceType = N'STUDENT') AS OverallAttendancePercentage,
      (SELECT COUNT(*) FROM dbo.Assignments WHERE CollegeId = @CollegeId AND DueDate >= SYSUTCDATETIME() AND IsDeleted = 0) AS PendingAssignments,
      (SELECT COUNT(*) FROM dbo.AssignmentSubmissions WHERE CollegeId = @CollegeId AND Status = N'SUBMITTED') AS SubmissionsAwaitingGrade,
      (SELECT COUNT(*) FROM dbo.Examinations WHERE CollegeId = @CollegeId AND ExamDate >= CAST(SYSUTCDATETIME() AS DATE) AND IsDeleted = 0) AS UpcomingExaminations;
  `,

  ATTENDANCE_SUMMARY: `
    SELECT
      COUNT(*) AS TotalRecords,
      SUM(CASE WHEN Status = N'PRESENT' THEN 1 ELSE 0 END) AS PresentCount,
      SUM(CASE WHEN Status = N'ABSENT' THEN 1 ELSE 0 END) AS AbsentCount,
      SUM(CASE WHEN Status = N'LEAVE' THEN 1 ELSE 0 END) AS LeaveCount,
      CASE WHEN COUNT(*) = 0 THEN 0
           ELSE CAST(ROUND(100.0 * SUM(CASE WHEN Status = N'PRESENT' THEN 1 ELSE 0 END) / COUNT(*), 2) AS DECIMAL(5,2))
      END AS AttendancePercentage
    FROM dbo.Attendance
    WHERE CollegeId = @CollegeId AND IsDeleted = 0 AND AttendanceType = N'STUDENT';
  `,

  DEPARTMENT_WISE_STATS: `
    SELECT d.DepartmentId, d.DepartmentCode, d.DepartmentName,
           (SELECT COUNT(*) FROM dbo.Students s WHERE s.CollegeId = @CollegeId AND s.DepartmentId = d.DepartmentId AND s.IsDeleted = 0 AND s.Status = N'ACTIVE') AS StudentCount,
           (SELECT COUNT(*) FROM dbo.Staff st WHERE st.CollegeId = @CollegeId AND st.DepartmentId = d.DepartmentId AND st.IsDeleted = 0 AND st.Status = N'ACTIVE') AS StaffCount,
           (SELECT COUNT(*) FROM dbo.Courses c WHERE c.CollegeId = @CollegeId AND c.DepartmentId = d.DepartmentId AND c.IsDeleted = 0) AS CourseCount,
           (SELECT COUNT(*) FROM dbo.Subjects sub WHERE sub.CollegeId = @CollegeId AND sub.DepartmentId = d.DepartmentId AND sub.IsDeleted = 0) AS SubjectCount
    FROM dbo.Departments d
    WHERE d.CollegeId = @CollegeId AND d.IsDeleted = 0
    ORDER BY d.DepartmentName ASC;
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
    SELECT TOP 10 a.LogId, a.ModuleCode, a.ActionType, a.EntityType, a.EntityId, a.CreatedAt, u.FullName AS UserName, u.Username
    FROM dbo.ActivityLogs a
    LEFT JOIN dbo.Users u ON u.UserId = a.UserId
    WHERE a.CollegeId = @CollegeId
    ORDER BY a.CreatedAt DESC;
  `,
};

module.exports = DASHBOARD_SQL;
