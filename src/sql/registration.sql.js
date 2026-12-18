const REGISTRATION_SQL = {
  LIST_REGISTRATIONS: `
    SELECT r.*, c.CourseName, s.SessionName, e.EnquiryNo, COUNT(*) OVER() AS TotalCount
    FROM dbo.Registrations r
    INNER JOIN dbo.Courses c ON c.CourseId = r.CourseId
    INNER JOIN dbo.AcademicSessions s ON s.SessionId = r.SessionId
    LEFT JOIN dbo.Enquiries e ON e.EnquiryId = r.EnquiryId
    WHERE r.CollegeId = @CollegeId AND r.IsDeleted = 0
      AND (@ApprovalStatus IS NULL OR r.ApprovalStatus = @ApprovalStatus)
      AND (@CourseId IS NULL OR r.CourseId = @CourseId)
      AND (@Search IS NULL OR r.StudentName LIKE N'%' + @Search + N'%' OR r.RegistrationNo LIKE N'%' + @Search + N'%' OR r.MobileNumber LIKE N'%' + @Search + N'%')
    ORDER BY r.CreatedAt DESC
    OFFSET @Offset ROWS FETCH NEXT @Limit ROWS ONLY;
  `,

  FIND_BY_ID: `
    SELECT r.*, c.CourseName, c.CourseCode, s.SessionName
    FROM dbo.Registrations r
    INNER JOIN dbo.Courses c ON c.CourseId = r.CourseId
    INNER JOIN dbo.AcademicSessions s ON s.SessionId = r.SessionId
    WHERE r.RegistrationId = @RegistrationId AND r.CollegeId = @CollegeId AND r.IsDeleted = 0;
  `,

  CREATE_REGISTRATION: `
    INSERT INTO dbo.Registrations (
      CollegeId, RegistrationNo, EnquiryId, StudentName, FatherOrGuardianName,
      MobileNumber, Email, Gender, DateOfBirth, Address, CourseId, SessionId,
      PreviousQualification, PercentageOrCgpa, PhotoFileId, ApprovalStatus, Remarks, CreatedBy
    )
    OUTPUT INSERTED.*
    VALUES (
      @CollegeId, @RegistrationNo, @EnquiryId, @StudentName, @FatherOrGuardianName,
      @MobileNumber, @Email, @Gender, @DateOfBirth, @Address, @CourseId, @SessionId,
      @PreviousQualification, @PercentageOrCgpa, @PhotoFileId, N'PENDING', @Remarks, @CreatedBy
    );
  `,

  UPDATE_APPROVAL: `
    UPDATE dbo.Registrations
    SET ApprovalStatus = @ApprovalStatus,
        ApprovedByUserId = @ApprovedByUserId,
        ApprovedAt = SYSUTCDATETIME(),
        Remarks = @Remarks,
        UpdatedAt = SYSUTCDATETIME()
    OUTPUT INSERTED.*
    WHERE RegistrationId = @RegistrationId AND CollegeId = @CollegeId AND IsDeleted = 0;
  `,

  SOFT_DELETE: `
    UPDATE dbo.Registrations SET IsDeleted = 1, UpdatedAt = SYSUTCDATETIME()
    WHERE RegistrationId = @RegistrationId AND CollegeId = @CollegeId AND IsDeleted = 0;
  `,
};

module.exports = REGISTRATION_SQL;
