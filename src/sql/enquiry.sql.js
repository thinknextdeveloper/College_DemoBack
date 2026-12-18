const ENQUIRY_SQL = {
  CHECK_DUPLICATE: `
    SELECT TOP 1 EnquiryId, EnquiryNo, StudentName, Status
    FROM dbo.Enquiries
    WHERE CollegeId = @CollegeId AND IsDeleted = 0
      AND (MobileNumber = @MobileNumber OR (@Email IS NOT NULL AND Email = @Email));
  `,

  LIST_ENQUIRIES: `
    SELECT e.*, c.CourseName, s.SessionName, u.FullName AS CounsellorName,
           COUNT(*) OVER() AS TotalCount
    FROM dbo.Enquiries e
    LEFT JOIN dbo.Courses c ON c.CourseId = e.CourseId
    LEFT JOIN dbo.AcademicSessions s ON s.SessionId = e.SessionId
    LEFT JOIN dbo.Users u ON u.UserId = e.AssignedCounsellorUserId
    WHERE e.CollegeId = @CollegeId AND e.IsDeleted = 0
      AND (@Status IS NULL OR e.Status = @Status)
      AND (@CourseId IS NULL OR e.CourseId = @CourseId)
      AND (@SessionId IS NULL OR e.SessionId = @SessionId)
      AND (@Search IS NULL OR e.StudentName LIKE N'%' + @Search + N'%' OR e.MobileNumber LIKE N'%' + @Search + N'%' OR e.EnquiryNo LIKE N'%' + @Search + N'%')
    ORDER BY e.CreatedAt DESC
    OFFSET @Offset ROWS FETCH NEXT @Limit ROWS ONLY;
  `,

  FIND_BY_ID: `
    SELECT e.*, c.CourseName, s.SessionName, u.FullName AS CounsellorName
    FROM dbo.Enquiries e
    LEFT JOIN dbo.Courses c ON c.CourseId = e.CourseId
    LEFT JOIN dbo.AcademicSessions s ON s.SessionId = e.SessionId
    LEFT JOIN dbo.Users u ON u.UserId = e.AssignedCounsellorUserId
    WHERE e.EnquiryId = @EnquiryId AND e.CollegeId = @CollegeId AND e.IsDeleted = 0;
  `,

  CREATE_ENQUIRY: `
    INSERT INTO dbo.Enquiries (
      CollegeId, EnquiryNo, StudentName, FatherOrGuardianName, MobileNumber, Email,
      Address, CourseId, SessionId, Qualification, EnquirySource, AssignedCounsellorUserId,
      FollowUpDate, Remarks, Status, DuplicateFlag, CreatedBy
    )
    OUTPUT INSERTED.*
    VALUES (
      @CollegeId, @EnquiryNo, @StudentName, @FatherOrGuardianName, @MobileNumber, @Email,
      @Address, @CourseId, @SessionId, @Qualification, @EnquirySource, @AssignedCounsellorUserId,
      @FollowUpDate, @Remarks, @Status, @DuplicateFlag, @CreatedBy
    );
  `,

  UPDATE_ENQUIRY: `
    UPDATE dbo.Enquiries
    SET StudentName = @StudentName, FatherOrGuardianName = @FatherOrGuardianName,
        MobileNumber = @MobileNumber, Email = @Email, Address = @Address,
        CourseId = @CourseId, SessionId = @SessionId, Qualification = @Qualification,
        EnquirySource = @EnquirySource, AssignedCounsellorUserId = @AssignedCounsellorUserId,
        FollowUpDate = @FollowUpDate, Remarks = @Remarks, Status = @Status,
        UpdatedAt = SYSUTCDATETIME()
    OUTPUT INSERTED.*
    WHERE EnquiryId = @EnquiryId AND CollegeId = @CollegeId AND IsDeleted = 0;
  `,

  UPDATE_STATUS: `
    UPDATE dbo.Enquiries
    SET Status = @Status, UpdatedAt = SYSUTCDATETIME()
    OUTPUT INSERTED.*
    WHERE EnquiryId = @EnquiryId AND CollegeId = @CollegeId AND IsDeleted = 0;
  `,

  SOFT_DELETE: `
    UPDATE dbo.Enquiries SET IsDeleted = 1, UpdatedAt = SYSUTCDATETIME()
    WHERE EnquiryId = @EnquiryId AND CollegeId = @CollegeId AND IsDeleted = 0;
  `,

  LIST_FOLLOWUPS: `
    SELECT f.*, u.FullName AS FollowedUpByName
    FROM dbo.EnquiryFollowups f
    LEFT JOIN dbo.Users u ON u.UserId = f.FollowedUpByUserId
    WHERE f.EnquiryId = @EnquiryId AND f.CollegeId = @CollegeId
    ORDER BY f.FollowupDate DESC;
  `,

  ADD_FOLLOWUP: `
    INSERT INTO dbo.EnquiryFollowups (CollegeId, EnquiryId, NextFollowupDate, OutcomeStatus, Notes, FollowedUpByUserId)
    OUTPUT INSERTED.*
    VALUES (@CollegeId, @EnquiryId, @NextFollowupDate, @OutcomeStatus, @Notes, @FollowedUpByUserId);
  `,
};

module.exports = ENQUIRY_SQL;
