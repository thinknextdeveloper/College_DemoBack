const FILTER_CLAUSE = `
  WHERE s.CollegeId = @CollegeId
    AND s.IsDeleted = 0
    AND (@SessionId IS NULL OR s.SessionId = @SessionId)
    AND (@BatchId IS NULL OR s.BatchId = @BatchId)
    AND (@AdmissionBatch IS NULL OR s.AdmissionBatch = @AdmissionBatch)
    AND (@CourseId IS NULL OR s.CourseId = @CourseId)
    AND (@DepartmentId IS NULL OR s.DepartmentId = @DepartmentId)
    AND (@ClassId IS NULL OR s.ClassId = @ClassId)
    AND (@SemesterId IS NULL OR s.SemesterId = @SemesterId)
    AND (@SectionId IS NULL OR s.SectionId = @SectionId)
    AND (@Status IS NULL OR s.Status = @Status)
    AND (
      @LoginStatus IS NULL
      OR (@LoginStatus = N'CREATED' AND s.UserId IS NOT NULL AND u.UserId IS NOT NULL)
      OR (@LoginStatus = N'NOT_CREATED' AND (s.UserId IS NULL OR u.UserId IS NULL))
    )
    AND (
      @Search IS NULL
      OR s.StudentName LIKE N'%' + @Search + N'%'
      OR s.AdmissionNo LIKE N'%' + @Search + N'%'
      OR s.RollNo LIKE N'%' + @Search + N'%'
      OR s.MobileNumber LIKE N'%' + @Search + N'%'
      OR u.Username LIKE N'%' + @Search + N'%'
    )
    AND (
      @StudentIdsCsv IS NULL
      OR EXISTS (
        SELECT 1
        FROM STRING_SPLIT(@StudentIdsCsv, N',') sp
        WHERE TRY_CAST(LTRIM(RTRIM(sp.value)) AS INT) = s.StudentId
      )
    )
`;

const STUDENT_LOGIN_SQL = {
  LIST_STUDENTS: `
    SELECT
      s.StudentId,
      s.CollegeId,
      s.UserId,
      s.AdmissionNo,
      s.RollNo,
      s.BatchId,
      COALESCE(bt.BatchName, s.AdmissionBatch) AS AdmissionBatch,
      bt.BatchCode,
      s.StudentName,
      s.MobileNumber,
      s.Email,
      s.CourseId,
      c.CourseName,
      c.CourseCode,
      s.DepartmentId,
      d.DepartmentName,
      s.SessionId,
      ses.SessionName,
      s.ClassId,
      cl.ClassName,
      s.SemesterId,
      sem.SemesterName,
      s.SectionId,
      sec.SectionName,
      s.Status,
      u.Username,
      u.IsActive AS LoginActive,
      u.MustChangePassword,
      CASE
        WHEN s.UserId IS NOT NULL AND u.UserId IS NOT NULL THEN N'CREATED'
        ELSE N'NOT_CREATED'
      END AS LoginStatus,
      COUNT(*) OVER() AS TotalCount
    FROM dbo.Students s
    INNER JOIN dbo.Courses c ON c.CourseId = s.CourseId
    INNER JOIN dbo.AcademicSessions ses ON ses.SessionId = s.SessionId
    LEFT JOIN dbo.Departments d ON d.DepartmentId = s.DepartmentId
    LEFT JOIN dbo.Classes cl ON cl.ClassId = s.ClassId
    LEFT JOIN dbo.Semesters sem ON sem.SemesterId = s.SemesterId
    LEFT JOIN dbo.Sections sec ON sec.SectionId = s.SectionId
    LEFT JOIN dbo.Batches bt ON bt.BatchId = s.BatchId
    LEFT JOIN dbo.Users u ON u.UserId = s.UserId AND u.IsDeleted = 0
    ${FILTER_CLAUSE}
    ORDER BY s.StudentId DESC
    OFFSET @Offset ROWS FETCH NEXT @Limit ROWS ONLY;
  `,

  LIST_DISTINCT_BATCHES: `
    SELECT DISTINCT s.AdmissionBatch
    FROM dbo.Students s
    WHERE s.CollegeId = @CollegeId
      AND s.IsDeleted = 0
      AND s.AdmissionBatch IS NOT NULL
      AND LTRIM(RTRIM(s.AdmissionBatch)) <> N''
    ORDER BY s.AdmissionBatch DESC;
  `,

  SUMMARY_FOR_SCOPE: `
    SELECT
      COUNT(*) AS TotalMatched,
      SUM(CASE WHEN s.UserId IS NOT NULL AND u.UserId IS NOT NULL THEN 1 ELSE 0 END) AS ExistingLogins,
      SUM(CASE WHEN s.UserId IS NULL OR u.UserId IS NULL THEN 1 ELSE 0 END) AS WithoutLogins
    FROM dbo.Students s
    LEFT JOIN dbo.Users u ON u.UserId = s.UserId AND u.IsDeleted = 0
    ${FILTER_CLAUSE};
  `,

  FIND_TARGET_STUDENTS: `
    SELECT
      s.StudentId,
      s.CollegeId,
      s.UserId,
      s.AdmissionNo,
      s.RollNo,
      s.BatchId,
      COALESCE(bt.BatchName, s.AdmissionBatch) AS AdmissionBatch,
      bt.BatchCode,
      s.StudentName,
      s.MobileNumber,
      s.Email,
      s.DepartmentId,
      s.SessionId,
      s.ClassId,
      s.SemesterId,
      s.SectionId,
      s.Status,
      u.UserId AS LinkedActiveUserId,
      u.Username
    FROM dbo.Students s
    LEFT JOIN dbo.Batches bt ON bt.BatchId = s.BatchId
    LEFT JOIN dbo.Users u ON u.UserId = s.UserId AND u.IsDeleted = 0
    ${FILTER_CLAUSE}
    ORDER BY s.StudentId ASC;
  `,

  LINK_USER_TO_STUDENT: `
    UPDATE dbo.Students
    SET UserId = @UserId,
        UpdatedAt = SYSUTCDATETIME()
    OUTPUT INSERTED.StudentId, INSERTED.UserId
    WHERE StudentId = @StudentId
      AND CollegeId = @CollegeId
      AND UserId IS NULL
      AND IsDeleted = 0;
  `,
};

module.exports = STUDENT_LOGIN_SQL;
