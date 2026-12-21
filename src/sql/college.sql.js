const COLLEGE_SQL = {
  GET_SUPER_ADMIN_OVERVIEW: `
    SELECT
      (SELECT COUNT(*) FROM dbo.Colleges WHERE IsDeleted = 0) AS TotalColleges,
      (SELECT COUNT(*) FROM dbo.Colleges WHERE IsDeleted = 0 AND Status = N'ACTIVE') AS ActiveColleges,
      (SELECT COUNT(*) FROM dbo.Colleges WHERE IsDeleted = 0 AND Status = N'INACTIVE') AS InactiveColleges,
      (SELECT COUNT(*) FROM dbo.Users WHERE IsDeleted = 0) AS TotalUsers,
      (SELECT COUNT(*) FROM dbo.Users WHERE IsDeleted = 0 AND IsActive = 1) AS ActiveUsers,
      (SELECT COUNT(*) FROM dbo.Users WHERE IsDeleted = 0 AND UserType = N'COLLEGE_ADMIN') AS TotalCollegeAdmins,
      (SELECT COUNT(*) FROM dbo.Users WHERE IsDeleted = 0 AND UserType = N'HOD') AS TotalHods,
      (SELECT COUNT(*) FROM dbo.Students WHERE IsDeleted = 0 AND Status = N'ACTIVE') AS TotalStudents,
      (SELECT COUNT(*) FROM dbo.Staff WHERE IsDeleted = 0 AND Status = N'ACTIVE') AS TotalStaff,
      (SELECT COUNT(*) FROM dbo.Admissions WHERE IsDeleted = 0) AS TotalAdmissions,
      (SELECT COUNT(*) FROM dbo.Enquiries WHERE IsDeleted = 0) AS TotalEnquiries,
      (SELECT COUNT(*) FROM dbo.UserSessions WHERE RevokedAt IS NULL AND ExpiresAt > SYSUTCDATETIME()) AS ActiveSessions;
  `,

  GET_ROLE_WISE_USERS: `
    SELECT UserType,
           COUNT(*) AS UserCount,
           SUM(CASE WHEN IsActive = 1 AND IsLocked = 0 THEN 1 ELSE 0 END) AS ActiveCount,
           SUM(CASE WHEN IsActive = 0 THEN 1 ELSE 0 END) AS InactiveCount,
           SUM(CASE WHEN IsLocked = 1 THEN 1 ELSE 0 END) AS LockedCount
    FROM dbo.Users
    WHERE IsDeleted = 0
    GROUP BY UserType
    ORDER BY UserCount DESC;
  `,

  GET_MODULE_USAGE: `
    SELECT m.ModuleCode, m.ModuleName, m.Category,
           SUM(CASE WHEN ISNULL(ms.IsEnabled, CASE WHEN m.Category = N'CORE' THEN 1 ELSE 0 END) = 1 THEN 1 ELSE 0 END) AS EnabledColleges,
           COUNT(c.CollegeId) AS TotalColleges
    FROM dbo.Modules m
    CROSS JOIN dbo.Colleges c
    LEFT JOIN dbo.ModuleSettings ms ON ms.ModuleCode = m.ModuleCode AND ms.CollegeId = c.CollegeId
    WHERE m.ModuleCode <> N'SUPER_ADMIN'
      AND c.IsDeleted = 0
    GROUP BY m.ModuleCode, m.ModuleName, m.Category, m.SortOrder
    ORDER BY m.SortOrder ASC;
  `,

  GET_RECENT_PLATFORM_ACTIVITIES: `
    SELECT TOP 15 a.LogId, a.CollegeId, c.CollegeCode, c.Name AS CollegeName,
           a.ModuleCode, a.ActionType, a.EntityType, a.EntityId,
           u.Username, u.FullName AS UserName, a.CreatedAt
    FROM dbo.ActivityLogs a
    LEFT JOIN dbo.Colleges c ON c.CollegeId = a.CollegeId
    LEFT JOIN dbo.Users u ON u.UserId = a.UserId
    ORDER BY a.CreatedAt DESC;
  `,

  LIST_COLLEGES_SUMMARY: `
    SELECT c.CollegeId, c.CollegeCode, c.Name, c.ShortName, c.Email, c.Phone, c.Website, c.Address,
           c.City, c.State, c.Country, c.Status, c.CreatedAt,
           (SELECT COUNT(*) FROM dbo.Students s WHERE s.CollegeId = c.CollegeId AND s.IsDeleted = 0) AS StudentCount,
           (SELECT COUNT(*) FROM dbo.Staff st WHERE st.CollegeId = c.CollegeId AND st.IsDeleted = 0) AS StaffCount,
           (SELECT COUNT(*) FROM dbo.Users u WHERE u.CollegeId = c.CollegeId AND u.UserType = N'COLLEGE_ADMIN' AND u.IsDeleted = 0) AS AdminCount,
           (SELECT COUNT(*) FROM dbo.Users u WHERE u.CollegeId = c.CollegeId AND u.UserType = N'COLLEGE_ADMIN' AND u.IsActive = 1 AND u.IsDeleted = 0) AS ActiveAdminCount,
           (SELECT TOP 1 u.FullName FROM dbo.Users u WHERE u.CollegeId = c.CollegeId AND u.UserType = N'COLLEGE_ADMIN' AND u.IsDeleted = 0 ORDER BY u.IsActive DESC, u.CreatedAt ASC) AS PrimaryAdminName,
           (SELECT TOP 1 u.Username FROM dbo.Users u WHERE u.CollegeId = c.CollegeId AND u.UserType = N'COLLEGE_ADMIN' AND u.IsDeleted = 0 ORDER BY u.IsActive DESC, u.CreatedAt ASC) AS PrimaryAdminUsername,
           (SELECT TOP 1 u.Email FROM dbo.Users u WHERE u.CollegeId = c.CollegeId AND u.UserType = N'COLLEGE_ADMIN' AND u.IsDeleted = 0 ORDER BY u.IsActive DESC, u.CreatedAt ASC) AS PrimaryAdminEmail,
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
           r.RoleCode, r.RoleName, r.DataScope,
           COALESCE(u.DepartmentId, st.DepartmentId, stu.DepartmentId) AS DepartmentId,
           d.DepartmentName,
           st.StaffId, st.StaffCode, st.Designation AS StaffDesignation, st.Status AS StaffStatus,
           stu.StudentId, stu.AdmissionNo, stu.RollNo, stu.AdmissionBatch, stu.Status AS StudentStatus,
           stu.CourseId, co.CourseName,
           stu.SessionId, acs.SessionName,
           stu.BatchId, b.BatchName,
           cl.ClassName, sem.SemesterName, sec.SectionName,
           u.IsActive, u.IsLocked, u.MustChangePassword, u.LastLoginAt, u.CreatedAt,
           (SELECT COUNT(*) FROM dbo.UserSessions s
            WHERE s.UserId = u.UserId AND s.RevokedAt IS NULL AND s.ExpiresAt > SYSUTCDATETIME()) AS ActiveSessionCount,
           COUNT(*) OVER() AS TotalCount
    FROM dbo.Users u
    LEFT JOIN dbo.Colleges c ON c.CollegeId = u.CollegeId AND c.IsDeleted = 0
    LEFT JOIN dbo.Roles r ON r.RoleId = u.RoleId AND r.IsDeleted = 0
    LEFT JOIN dbo.Staff st ON st.UserId = u.UserId AND st.IsDeleted = 0
    LEFT JOIN dbo.Students stu ON stu.UserId = u.UserId AND stu.IsDeleted = 0
    LEFT JOIN dbo.Departments d ON d.DepartmentId = COALESCE(u.DepartmentId, st.DepartmentId, stu.DepartmentId) AND d.IsDeleted = 0
    LEFT JOIN dbo.Courses co ON co.CourseId = stu.CourseId AND co.IsDeleted = 0
    LEFT JOIN dbo.AcademicSessions acs ON acs.SessionId = stu.SessionId AND acs.IsDeleted = 0
    LEFT JOIN dbo.Batches b ON b.BatchId = stu.BatchId AND b.IsDeleted = 0
    LEFT JOIN dbo.Classes cl ON cl.ClassId = stu.ClassId AND cl.IsDeleted = 0
    LEFT JOIN dbo.Semesters sem ON sem.SemesterId = stu.SemesterId AND sem.IsDeleted = 0
    LEFT JOIN dbo.Sections sec ON sec.SectionId = stu.SectionId AND sec.IsDeleted = 0
    WHERE u.IsDeleted = 0
      AND (@CollegeId IS NULL OR u.CollegeId = @CollegeId)
      AND (@UserType IS NULL OR u.UserType = @UserType)
      AND (@RoleId IS NULL OR u.RoleId = @RoleId)
      AND (@DepartmentId IS NULL OR u.DepartmentId = @DepartmentId OR st.DepartmentId = @DepartmentId OR stu.DepartmentId = @DepartmentId)
      AND (@CourseId IS NULL OR stu.CourseId = @CourseId)
      AND (@SessionId IS NULL OR stu.SessionId = @SessionId)
      AND (@BatchId IS NULL OR stu.BatchId = @BatchId)
      AND (@AdmissionBatch IS NULL OR stu.AdmissionBatch = @AdmissionBatch)
      AND (
        @Status IS NULL
        OR (@Status = N'ACTIVE' AND u.IsActive = 1 AND u.IsLocked = 0)
        OR (@Status = N'INACTIVE' AND u.IsActive = 0)
        OR (@Status = N'LOCKED' AND u.IsLocked = 1)
      )
      AND (
        @Search IS NULL
        OR u.Username LIKE N'%' + @Search + N'%'
        OR u.FullName LIKE N'%' + @Search + N'%'
        OR u.Email LIKE N'%' + @Search + N'%'
        OR st.StaffCode LIKE N'%' + @Search + N'%'
        OR stu.AdmissionNo LIKE N'%' + @Search + N'%'
        OR stu.RollNo LIKE N'%' + @Search + N'%'
      )
    ORDER BY u.CreatedAt DESC
    OFFSET @Offset ROWS FETCH NEXT @Limit ROWS ONLY;
  `,

  FIND_GLOBAL_USER_DETAIL: `
    SELECT TOP 1 u.UserId, u.CollegeId, c.CollegeCode, c.Name AS CollegeName,
           u.Username, u.Email, u.FullName, u.Phone, u.UserType, u.RoleId,
           r.RoleCode, r.RoleName, r.DataScope,
           COALESCE(u.DepartmentId, st.DepartmentId, stu.DepartmentId) AS DepartmentId,
           d.DepartmentName,
           st.StaffId, st.StaffCode, st.Designation AS StaffDesignation, st.Qualification AS StaffQualification, st.Status AS StaffStatus,
           stu.StudentId, stu.AdmissionNo, stu.RollNo, stu.AdmissionBatch, stu.Status AS StudentStatus,
           stu.CourseId, co.CourseName,
           stu.SessionId, acs.SessionName,
           stu.BatchId, b.BatchName,
           cl.ClassName, sem.SemesterName, sec.SectionName,
           u.IsActive, u.IsLocked, u.MustChangePassword, u.LastLoginAt, u.CreatedAt, u.UpdatedAt,
           (SELECT COUNT(*) FROM dbo.UserSessions s
            WHERE s.UserId = u.UserId AND s.RevokedAt IS NULL AND s.ExpiresAt > SYSUTCDATETIME()) AS ActiveSessionCount
    FROM dbo.Users u
    LEFT JOIN dbo.Colleges c ON c.CollegeId = u.CollegeId AND c.IsDeleted = 0
    LEFT JOIN dbo.Roles r ON r.RoleId = u.RoleId AND r.IsDeleted = 0
    LEFT JOIN dbo.Staff st ON st.UserId = u.UserId AND st.IsDeleted = 0
    LEFT JOIN dbo.Students stu ON stu.UserId = u.UserId AND stu.IsDeleted = 0
    LEFT JOIN dbo.Departments d ON d.DepartmentId = COALESCE(u.DepartmentId, st.DepartmentId, stu.DepartmentId) AND d.IsDeleted = 0
    LEFT JOIN dbo.Courses co ON co.CourseId = stu.CourseId AND co.IsDeleted = 0
    LEFT JOIN dbo.AcademicSessions acs ON acs.SessionId = stu.SessionId AND acs.IsDeleted = 0
    LEFT JOIN dbo.Batches b ON b.BatchId = stu.BatchId AND b.IsDeleted = 0
    LEFT JOIN dbo.Classes cl ON cl.ClassId = stu.ClassId AND cl.IsDeleted = 0
    LEFT JOIN dbo.Semesters sem ON sem.SemesterId = stu.SemesterId AND sem.IsDeleted = 0
    LEFT JOIN dbo.Sections sec ON sec.SectionId = stu.SectionId AND sec.IsDeleted = 0
    WHERE u.UserId = @UserId AND u.IsDeleted = 0;
  `,

  LIST_USER_ACTIVE_SESSIONS: `
    SELECT SessionId, UserId, CollegeId, IpAddress, UserAgent, CreatedAt, ExpiresAt
    FROM dbo.UserSessions
    WHERE UserId = @UserId
      AND RevokedAt IS NULL
      AND ExpiresAt > SYSUTCDATETIME()
    ORDER BY CreatedAt DESC;
  `,

  REVOKE_SINGLE_USER_SESSION: `
    UPDATE dbo.UserSessions
    SET RevokedAt = SYSUTCDATETIME()
    WHERE SessionId = @SessionId
      AND UserId = @UserId
      AND RevokedAt IS NULL;
  `,

  LIST_COLLEGE_ADMINS: `
    SELECT u.UserId, u.CollegeId, u.Username, u.Email, u.FullName, u.Phone,
           u.UserType, u.RoleId, r.RoleName, u.IsActive, u.IsLocked,
           u.MustChangePassword, u.LastLoginAt, u.CreatedAt, u.UpdatedAt
    FROM dbo.Users u
    LEFT JOIN dbo.Roles r ON r.RoleId = u.RoleId AND r.IsDeleted = 0
    WHERE u.CollegeId = @CollegeId
      AND u.UserType = N'COLLEGE_ADMIN'
      AND u.IsDeleted = 0
    ORDER BY u.IsActive DESC, u.CreatedAt ASC;
  `,

  FIND_COLLEGE_ADMIN_BY_ID: `
    SELECT TOP 1 u.UserId, u.CollegeId, u.Username, u.Email, u.FullName, u.Phone,
           u.UserType, u.RoleId, r.RoleName, u.IsActive, u.IsLocked,
           u.MustChangePassword, u.LastLoginAt, u.CreatedAt, u.UpdatedAt
    FROM dbo.Users u
    LEFT JOIN dbo.Roles r ON r.RoleId = u.RoleId AND r.IsDeleted = 0
    WHERE u.CollegeId = @CollegeId
      AND u.UserId = @UserId
      AND u.UserType = N'COLLEGE_ADMIN'
      AND u.IsDeleted = 0;
  `,

  UPDATE_COLLEGE_ADMIN: `
    UPDATE dbo.Users
    SET Username = @Username,
        FullName = @FullName,
        Email = @Email,
        Phone = @Phone,
        UpdatedAt = SYSUTCDATETIME()
    OUTPUT INSERTED.UserId, INSERTED.CollegeId, INSERTED.Username, INSERTED.Email,
           INSERTED.FullName, INSERTED.Phone, INSERTED.UserType, INSERTED.RoleId,
           INSERTED.IsActive, INSERTED.IsLocked, INSERTED.MustChangePassword,
           INSERTED.LastLoginAt, INSERTED.CreatedAt, INSERTED.UpdatedAt
    WHERE CollegeId = @CollegeId
      AND UserId = @UserId
      AND UserType = N'COLLEGE_ADMIN'
      AND IsDeleted = 0;
  `,

  UPDATE_COLLEGE_ADMIN_STATUS: `
    UPDATE dbo.Users
    SET IsActive = @IsActive,
        IsLocked = @IsLocked,
        UpdatedAt = SYSUTCDATETIME()
    OUTPUT INSERTED.UserId, INSERTED.CollegeId, INSERTED.Username, INSERTED.Email,
           INSERTED.FullName, INSERTED.Phone, INSERTED.UserType, INSERTED.RoleId,
           INSERTED.IsActive, INSERTED.IsLocked, INSERTED.MustChangePassword,
           INSERTED.LastLoginAt, INSERTED.CreatedAt, INSERTED.UpdatedAt
    WHERE CollegeId = @CollegeId
      AND UserId = @UserId
      AND UserType = N'COLLEGE_ADMIN'
      AND IsDeleted = 0;
  `,

  REVOKE_USER_SESSIONS: `
    UPDATE dbo.UserSessions
    SET RevokedAt = SYSUTCDATETIME()
    WHERE UserId = @UserId
      AND (@CollegeId IS NULL OR CollegeId = @CollegeId)
      AND RevokedAt IS NULL;
  `,

  CREATE_COLLEGE_USER: `
    INSERT INTO dbo.Users (CollegeId, Username, Email, FullName, Phone, PasswordHash, UserType, RoleId, DepartmentId, IsActive, MustChangePassword, CreatedBy)
    OUTPUT INSERTED.UserId, INSERTED.CollegeId, INSERTED.Username, INSERTED.Email, INSERTED.FullName, INSERTED.Phone, INSERTED.UserType, INSERTED.RoleId, INSERTED.IsActive, INSERTED.MustChangePassword, INSERTED.CreatedAt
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
