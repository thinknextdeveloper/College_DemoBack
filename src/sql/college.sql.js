const COLLEGE_SQL = {
  GET_SUPER_ADMIN_OVERVIEW: `
    SELECT
      (SELECT COUNT(*) FROM dbo.Colleges WHERE IsDeleted = 0) AS TotalColleges,
      (SELECT COUNT(*) FROM dbo.Colleges WHERE IsDeleted = 0 AND Status = N'ACTIVE') AS ActiveColleges,
      (SELECT COUNT(*) FROM dbo.Users WHERE IsDeleted = 0 AND UserType = N'COLLEGE_ADMIN') AS TotalCollegeAdmins,
      (SELECT COUNT(*) FROM dbo.Students WHERE IsDeleted = 0 AND Status = N'ACTIVE') AS TotalStudents,
      (SELECT COUNT(*) FROM dbo.Staff WHERE IsDeleted = 0 AND Status = N'ACTIVE') AS TotalStaff,
      (SELECT COUNT(*) FROM dbo.Admissions WHERE IsDeleted = 0) AS TotalAdmissions,
      (SELECT COUNT(*) FROM dbo.Enquiries WHERE IsDeleted = 0) AS TotalEnquiries;
  `,

  LIST_COLLEGES_SUMMARY: `
    SELECT c.CollegeId, c.CollegeCode, c.Name, c.ShortName, c.Email, c.Phone, c.City, c.State,
           c.Status, c.CreatedAt,
           (SELECT COUNT(*) FROM dbo.Students s WHERE s.CollegeId = c.CollegeId AND s.IsDeleted = 0) AS StudentCount,
           (SELECT COUNT(*) FROM dbo.Staff st WHERE st.CollegeId = c.CollegeId AND st.IsDeleted = 0) AS StaffCount,
           (SELECT COUNT(*) FROM dbo.Users u WHERE u.CollegeId = c.CollegeId AND u.UserType = N'COLLEGE_ADMIN' AND u.IsDeleted = 0) AS AdminCount,
           COUNT(*) OVER() AS TotalCount
    FROM dbo.Colleges c
    WHERE c.IsDeleted = 0
      AND (@Status IS NULL OR c.Status = @Status)
      AND (@Search IS NULL OR c.Name LIKE N'%' + @Search + N'%' OR c.CollegeCode LIKE N'%' + @Search + N'%' OR c.City LIKE N'%' + @Search + N'%')
    ORDER BY c.CreatedAt DESC
    OFFSET @Offset ROWS FETCH NEXT @Limit ROWS ONLY;
  `,

  FIND_COLLEGE_BY_ID: `
    SELECT c.*, cs.EnquiryNoFormat, cs.RegistrationNoFormat, cs.AdmissionNoFormat,
           cs.StaffIdFormat, cs.RollNoFormat, cs.LowAttendanceThreshold,
           cs.GradingScaleJson, cs.CustomDashboardWidgetsJson,
           cs.EmailSenderName, cs.EmailFromAddress, cs.EmailReplyTo,
           cs.EmailBrandColor, cs.EmailFooterText
    FROM dbo.Colleges c
    LEFT JOIN dbo.CollegeSettings cs ON cs.CollegeId = c.CollegeId
    WHERE c.CollegeId = @CollegeId AND c.IsDeleted = 0;
  `,

  CREATE_COLLEGE: `
    INSERT INTO dbo.Colleges (CollegeCode, Name, ShortName, Email, Phone, Website, Address, City, State, Country, Status, CreatedBy)
    OUTPUT INSERTED.*
    VALUES (@CollegeCode, @Name, @ShortName, @Email, @Phone, @Website, @Address, @City, @State, @Country, @Status, @CreatedBy);
  `,

  INIT_COLLEGE_SETTINGS: `
    INSERT INTO dbo.CollegeSettings (CollegeId)
    VALUES (@CollegeId);
  `,

  INIT_COLLEGE_MODULES: `
    INSERT INTO dbo.ModuleSettings (CollegeId, ModuleCode, IsEnabled, UpdatedBy)
    SELECT @CollegeId, ModuleCode, CASE WHEN Category = N'CORE' THEN 1 ELSE 0 END, @UpdatedBy
    FROM dbo.Modules
    WHERE ModuleCode <> N'SUPER_ADMIN';
  `,

  UPDATE_COLLEGE: `
    UPDATE dbo.Colleges
    SET Name = @Name,
        ShortName = @ShortName,
        Email = @Email,
        Phone = @Phone,
        Website = @Website,
        Address = @Address,
        City = @City,
        State = @State,
        Country = @Country,
        Status = @Status,
        UpdatedAt = SYSUTCDATETIME()
    OUTPUT INSERTED.*
    WHERE CollegeId = @CollegeId AND IsDeleted = 0;
  `,

  UPDATE_COLLEGE_STATUS: `
    UPDATE dbo.Colleges
    SET Status = @Status, UpdatedAt = SYSUTCDATETIME()
    OUTPUT INSERTED.*
    WHERE CollegeId = @CollegeId AND IsDeleted = 0;
  `,

  SOFT_DELETE_COLLEGE: `
    UPDATE dbo.Colleges
    SET IsDeleted = 1, Status = N'INACTIVE', UpdatedAt = SYSUTCDATETIME()
    WHERE CollegeId = @CollegeId AND IsDeleted = 0;
  `,

  UPDATE_COLLEGE_SETTINGS: `
    UPDATE dbo.CollegeSettings
    SET EnquiryNoFormat = @EnquiryNoFormat,
        RegistrationNoFormat = @RegistrationNoFormat,
        AdmissionNoFormat = @AdmissionNoFormat,
        StaffIdFormat = @StaffIdFormat,
        RollNoFormat = @RollNoFormat,
        LowAttendanceThreshold = @LowAttendanceThreshold,
        GradingScaleJson = @GradingScaleJson,
        CustomDashboardWidgetsJson = @CustomDashboardWidgetsJson,
        EmailSenderName = @EmailSenderName,
        EmailFromAddress = @EmailFromAddress,
        EmailReplyTo = @EmailReplyTo,
        EmailBrandColor = @EmailBrandColor,
        EmailFooterText = @EmailFooterText,
        UpdatedAt = SYSUTCDATETIME()
    OUTPUT INSERTED.*
    WHERE CollegeId = @CollegeId;
  `,

  LIST_GLOBAL_USERS: `
    SELECT u.UserId, u.CollegeId, c.CollegeCode, c.Name AS CollegeName,
           u.Username, u.Email, u.FullName, u.Phone, u.UserType, u.RoleId,
           r.RoleName, u.IsActive, u.IsLocked, u.LastLoginAt, u.CreatedAt,
           COUNT(*) OVER() AS TotalCount
    FROM dbo.Users u
    LEFT JOIN dbo.Colleges c ON c.CollegeId = u.CollegeId
    LEFT JOIN dbo.Roles r ON r.RoleId = u.RoleId
    WHERE u.IsDeleted = 0
      AND (@CollegeId IS NULL OR u.CollegeId = @CollegeId)
      AND (@UserType IS NULL OR u.UserType = @UserType)
      AND (@Search IS NULL OR u.Username LIKE N'%' + @Search + N'%' OR u.FullName LIKE N'%' + @Search + N'%' OR u.Email LIKE N'%' + @Search + N'%')
    ORDER BY u.CreatedAt DESC
    OFFSET @Offset ROWS FETCH NEXT @Limit ROWS ONLY;
  `,

  CREATE_COLLEGE_USER: `
    INSERT INTO dbo.Users (CollegeId, Username, Email, FullName, Phone, PasswordHash, UserType, RoleId, DepartmentId, IsActive, MustChangePassword, CreatedBy)
    OUTPUT INSERTED.UserId, INSERTED.CollegeId, INSERTED.Username, INSERTED.Email, INSERTED.FullName, INSERTED.UserType, INSERTED.RoleId, INSERTED.IsActive, INSERTED.CreatedAt
    VALUES (@CollegeId, @Username, @Email, @FullName, @Phone, @PasswordHash, @UserType, @RoleId, @DepartmentId, 1, @MustChangePassword, @CreatedBy);
  `,

  RESET_USER_PASSWORD: `
    UPDATE dbo.Users
    SET PasswordHash = @PasswordHash, MustChangePassword = 1, IsLocked = 0, UpdatedAt = SYSUTCDATETIME()
    WHERE UserId = @UserId AND (@CollegeId IS NULL OR CollegeId = @CollegeId) AND IsDeleted = 0;
  `,

  UPDATE_USER_STATUS: `
    UPDATE dbo.Users
    SET IsActive = @IsActive, IsLocked = @IsLocked, UpdatedAt = SYSUTCDATETIME()
    OUTPUT INSERTED.UserId, INSERTED.IsActive, INSERTED.IsLocked
    WHERE UserId = @UserId AND (@CollegeId IS NULL OR CollegeId = @CollegeId) AND IsDeleted = 0;
  `,

  LIST_BACKUPS: `
    SELECT b.*, c.Name AS CollegeName, u.FullName AS TriggeredByName
    FROM dbo.BackupHistory b
    LEFT JOIN dbo.Colleges c ON c.CollegeId = b.CollegeId
    LEFT JOIN dbo.Users u ON u.UserId = b.TriggeredByUserId
    WHERE (@CollegeId IS NULL OR b.CollegeId = @CollegeId)
    ORDER BY b.CreatedAt DESC;
  `,

  INSERT_BACKUP_HISTORY: `
    INSERT INTO dbo.BackupHistory (CollegeId, BackupType, FileName, FilePath, SizeBytes, Status, TriggeredByUserId, Notes)
    OUTPUT INSERTED.*
    VALUES (@CollegeId, @BackupType, @FileName, @FilePath, @SizeBytes, @Status, @TriggeredByUserId, @Notes);
  `,

  COLLEGE_WISE_REPORT: `
    SELECT c.CollegeId, c.CollegeCode, c.Name, c.Status,
           (SELECT COUNT(*) FROM dbo.Enquiries e WHERE e.CollegeId = c.CollegeId AND e.IsDeleted = 0) AS TotalEnquiries,
           (SELECT COUNT(*) FROM dbo.Registrations r WHERE r.CollegeId = c.CollegeId AND r.IsDeleted = 0) AS TotalRegistrations,
           (SELECT COUNT(*) FROM dbo.Admissions a WHERE a.CollegeId = c.CollegeId AND a.IsDeleted = 0) AS TotalAdmissions,
           (SELECT COUNT(*) FROM dbo.Students s WHERE s.CollegeId = c.CollegeId AND s.IsDeleted = 0) AS TotalStudents,
           (SELECT COUNT(*) FROM dbo.Staff st WHERE st.CollegeId = c.CollegeId AND st.IsDeleted = 0) AS TotalStaff
    FROM dbo.Colleges c
    WHERE c.IsDeleted = 0
    ORDER BY c.Name ASC;
  `,
};

module.exports = COLLEGE_SQL;
