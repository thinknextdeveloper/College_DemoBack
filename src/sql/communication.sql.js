const COMMUNICATION_SQL = {
  LIST_NOTICES: `
    SELECT n.*, cl.ClassName, u.FullName AS CreatedByName
    FROM dbo.Notices n
    LEFT JOIN dbo.Classes cl ON cl.ClassId = n.ClassId
    LEFT JOIN dbo.Users u ON u.UserId = n.CreatedBy
    WHERE n.IsDeleted = 0
      AND (n.CollegeId = @CollegeId OR n.CollegeId IS NULL)
      AND (@Audience IS NULL OR n.TargetAudience = N'ALL' OR n.TargetAudience = @Audience)
    ORDER BY n.PublishDate DESC, n.CreatedAt DESC;
  `,

  CREATE_NOTICE: `
    INSERT INTO dbo.Notices (CollegeId, TargetAudience, ClassId, Title, Content, AttachmentFileId, PublishDate, ExpiryDate, CreatedBy)
    OUTPUT INSERTED.*
    VALUES (@CollegeId, @TargetAudience, @ClassId, @Title, @Content, @AttachmentFileId, @PublishDate, @ExpiryDate, @CreatedBy);
  `,

  LIST_USER_NOTIFICATIONS: `
    SELECT TOP 50 *
    FROM dbo.Notifications
    WHERE UserId = @UserId AND (@CollegeId IS NULL OR CollegeId = @CollegeId OR CollegeId IS NULL)
    ORDER BY CreatedAt DESC;
  `,

  MARK_NOTIFICATION_READ: `
    UPDATE dbo.Notifications
    SET IsRead = 1
    WHERE NotificationId = @NotificationId AND UserId = @UserId;
  `,

  LIST_LEAVES: `
    SELECT l.*, u.FullName AS ApplicantName, st.StaffCode, stu.AdmissionNo, stu.RollNo
    FROM dbo.LeaveApplications l
    INNER JOIN dbo.Users u ON u.UserId = l.UserId
    LEFT JOIN dbo.Staff st ON st.StaffId = l.StaffId
    LEFT JOIN dbo.Students stu ON stu.StudentId = l.StudentId
    WHERE l.CollegeId = @CollegeId AND l.IsDeleted = 0
      AND (@UserId IS NULL OR l.UserId = @UserId)
      AND (@ApplicantType IS NULL OR l.ApplicantType = @ApplicantType)
    ORDER BY l.CreatedAt DESC;
  `,

  CREATE_LEAVE: `
    INSERT INTO dbo.LeaveApplications (CollegeId, ApplicantType, UserId, StaffId, StudentId, FromDate, ToDate, Reason)
    OUTPUT INSERTED.*
    VALUES (@CollegeId, @ApplicantType, @UserId, @StaffId, @StudentId, @FromDate, @ToDate, @Reason);
  `,

  DECIDE_LEAVE: `
    UPDATE dbo.LeaveApplications
    SET ApprovalStatus = @ApprovalStatus, ReviewedByUserId = @ReviewedByUserId,
        ReviewedAt = SYSUTCDATETIME(), ReviewRemarks = @ReviewRemarks
    OUTPUT INSERTED.*
    WHERE LeaveId = @LeaveId AND CollegeId = @CollegeId AND IsDeleted = 0;
  `,
};

module.exports = COMMUNICATION_SQL;
