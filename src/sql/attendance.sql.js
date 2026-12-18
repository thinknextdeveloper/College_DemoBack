const ATTENDANCE_SQL = {
  UPSERT_STUDENT_ATTENDANCE: `
    MERGE dbo.Attendance AS target
    USING (
      SELECT @CollegeId AS CollegeId, N'STUDENT' AS AttendanceType, @StudentId AS StudentId,
             @AttendanceDate AS AttendanceDate, @SubjectId AS SubjectId
    ) AS src
    ON target.CollegeId = src.CollegeId
       AND target.AttendanceType = src.AttendanceType
       AND target.StudentId = src.StudentId
       AND target.AttendanceDate = src.AttendanceDate
       AND ISNULL(target.SubjectId, 0) = ISNULL(src.SubjectId, 0)
       AND target.IsDeleted = 0
    WHEN MATCHED THEN
      UPDATE SET Status = @Status, Remarks = @Remarks, MarkedByUserId = @MarkedByUserId, UpdatedAt = SYSUTCDATETIME()
    WHEN NOT MATCHED THEN
      INSERT (CollegeId, AttendanceType, SessionId, BatchId, ClassId, SectionId, SubjectId, StudentId, AttendanceDate, Status, Remarks, MarkedByUserId)
      VALUES (@CollegeId, N'STUDENT', @SessionId, @BatchId, @ClassId, @SectionId, @SubjectId, @StudentId, @AttendanceDate, @Status, @Remarks, @MarkedByUserId);
  `,

  UPSERT_STAFF_ATTENDANCE: `
    MERGE dbo.Attendance AS target
    USING (SELECT @CollegeId AS CollegeId, N'STAFF' AS AttendanceType, @StaffId AS StaffId, @AttendanceDate AS AttendanceDate) AS src
    ON target.CollegeId = src.CollegeId AND target.AttendanceType = src.AttendanceType AND target.StaffId = src.StaffId AND target.AttendanceDate = src.AttendanceDate AND target.IsDeleted = 0
    WHEN MATCHED THEN
      UPDATE SET Status = @Status, Remarks = @Remarks, MarkedByUserId = @MarkedByUserId, UpdatedAt = SYSUTCDATETIME()
    WHEN NOT MATCHED THEN
      INSERT (CollegeId, AttendanceType, StaffId, AttendanceDate, Status, Remarks, MarkedByUserId)
      VALUES (@CollegeId, N'STAFF', @StaffId, @AttendanceDate, @Status, @Remarks, @MarkedByUserId);
  `,

  LIST_ATTENDANCE: `
    SELECT a.*, st.StudentName, st.RollNo, sf.FullName AS StaffName, sub.SubjectName, cl.ClassName, sec.SectionName,
           COUNT(*) OVER() AS TotalCount
    FROM dbo.Attendance a
    LEFT JOIN dbo.Students st ON st.StudentId = a.StudentId
    LEFT JOIN dbo.Staff sf ON sf.StaffId = a.StaffId
    LEFT JOIN dbo.Subjects sub ON sub.SubjectId = a.SubjectId
    LEFT JOIN dbo.Classes cl ON cl.ClassId = a.ClassId
    LEFT JOIN dbo.Sections sec ON sec.SectionId = a.SectionId
    WHERE a.CollegeId = @CollegeId AND a.IsDeleted = 0
      AND (@AttendanceType IS NULL OR a.AttendanceType = @AttendanceType)
      AND (@ClassId IS NULL OR a.ClassId = @ClassId)
      AND (@SectionId IS NULL OR a.SectionId = @SectionId)
      AND (@SubjectId IS NULL OR a.SubjectId = @SubjectId)
      AND (@StudentId IS NULL OR a.StudentId = @StudentId)
      AND (@StaffId IS NULL OR a.StaffId = @StaffId)
      AND (@FromDate IS NULL OR a.AttendanceDate >= @FromDate)
      AND (@ToDate IS NULL OR a.AttendanceDate <= @ToDate)
    ORDER BY a.AttendanceDate DESC, a.AttendanceId DESC
    OFFSET @Offset ROWS FETCH NEXT @Limit ROWS ONLY;
  `,

  STUDENT_ATTENDANCE_SUMMARY: `
    SELECT s.StudentId, s.StudentName, s.RollNo, s.UserId, s.Email,
           COUNT(a.AttendanceId) AS TotalClasses,
           SUM(CASE WHEN a.Status = N'PRESENT' THEN 1 ELSE 0 END) AS PresentCount,
           SUM(CASE WHEN a.Status = N'ABSENT' THEN 1 ELSE 0 END) AS AbsentCount,
           SUM(CASE WHEN a.Status = N'LEAVE' THEN 1 ELSE 0 END) AS LeaveCount,
           CASE WHEN COUNT(a.AttendanceId) = 0 THEN 100.0
                ELSE CAST(SUM(CASE WHEN a.Status = N'PRESENT' THEN 1 ELSE 0 END) * 100.0 / COUNT(a.AttendanceId) AS DECIMAL(5,2))
           END AS AttendancePercentage
    FROM dbo.Students s
    LEFT JOIN dbo.Attendance a
      ON a.StudentId = s.StudentId AND a.CollegeId = @CollegeId AND a.AttendanceType = N'STUDENT' AND a.IsDeleted = 0
      AND (@FromDate IS NULL OR a.AttendanceDate >= @FromDate)
      AND (@ToDate IS NULL OR a.AttendanceDate <= @ToDate)
    WHERE s.CollegeId = @CollegeId AND s.IsDeleted = 0
      AND (@ClassId IS NULL OR s.ClassId = @ClassId)
      AND (@StudentId IS NULL OR s.StudentId = @StudentId)
    GROUP BY s.StudentId, s.StudentName, s.RollNo, s.UserId, s.Email
    ORDER BY s.RollNo ASC, s.StudentName ASC;
  `,

  CREATE_CORRECTION_REQUEST: `
    INSERT INTO dbo.AttendanceCorrectionRequests (CollegeId, AttendanceId, RequestedStatus, Reason, RequestedByUserId)
    OUTPUT INSERTED.*
    VALUES (@CollegeId, @AttendanceId, @RequestedStatus, @Reason, @RequestedByUserId);
  `,

  LIST_CORRECTIONS: `
    SELECT cr.*, a.AttendanceDate, a.Status AS CurrentStatus, s.StudentName
    FROM dbo.AttendanceCorrectionRequests cr
    INNER JOIN dbo.Attendance a ON a.AttendanceId = cr.AttendanceId
    LEFT JOIN dbo.Students s ON s.StudentId = a.StudentId
    WHERE cr.CollegeId = @CollegeId
    ORDER BY cr.CreatedAt DESC;
  `,

  DECIDE_CORRECTION: `
    UPDATE dbo.AttendanceCorrectionRequests
    SET ApprovalStatus = @ApprovalStatus, ReviewedByUserId = @ReviewedByUserId, ReviewedAt = SYSUTCDATETIME()
    OUTPUT INSERTED.*
    WHERE CorrectionId = @CorrectionId AND CollegeId = @CollegeId;
  `,
};

module.exports = ATTENDANCE_SQL;
