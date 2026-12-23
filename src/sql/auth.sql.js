const AUTH_SQL = {
  FIND_USER_FOR_LOGIN: `
    SELECT TOP 1
      u.UserId,
      u.CollegeId,
      u.Username,
      u.Email,
      u.FullName,
      u.Phone,
      u.PasswordHash,
      u.UserType,
      u.RoleId,
      u.DepartmentId,
      u.IsActive,
      u.IsLocked,
      u.MustChangePassword,
      u.PasswordExpiresAt,
      c.CollegeCode,
      c.Name AS CollegeName,
      c.Status AS CollegeStatus,
      r.RoleCode,
      r.RoleName,
      r.DataScope
    FROM dbo.Users u
    LEFT JOIN dbo.Colleges c ON c.CollegeId = u.CollegeId AND c.IsDeleted = 0
    LEFT JOIN dbo.Roles r ON r.RoleId = u.RoleId AND r.IsDeleted = 0
    WHERE (u.Username = @Username OR (u.Email IS NOT NULL AND u.Email = @Username))
      AND u.IsDeleted = 0
      AND (
        (@CollegeCode IS NULL AND (u.CollegeId IS NULL OR u.UserType <> N'SUPER_ADMIN'))
        OR (@CollegeCode IS NOT NULL AND c.CollegeCode = @CollegeCode)
      );
  `,

  FIND_USER_CONTEXT_BY_ID: `
    SELECT TOP 1
      u.UserId,
      u.CollegeId,
      u.Username,
      u.Email,
      u.FullName,
      u.Phone,
      u.UserType,
      u.RoleId,
      u.DepartmentId,
      u.IsActive,
      u.IsLocked,
      u.MustChangePassword,
      u.PasswordExpiresAt,
      u.LastLoginAt,
      c.CollegeCode,
      c.Name AS CollegeName,
      c.ShortName AS CollegeShortName,
      c.LogoFileId AS CollegeLogoFileId,
      c.Status AS CollegeStatus,
      cs.EmailBrandColor AS ThemeColor,
      r.RoleCode,
      r.RoleName,
      r.DataScope,
      st.StaffId,
      st.StaffCode,
      stu.StudentId,
      stu.AdmissionNo,
      stu.RollNo,
      stu.ClassId AS StudentClassId,
      stu.SemesterId AS StudentSemesterId,
      stu.SectionId AS StudentSectionId,
      stu.CourseId AS StudentCourseId,
      stu.SessionId AS StudentSessionId
    FROM dbo.Users u
    LEFT JOIN dbo.Colleges c ON c.CollegeId = u.CollegeId AND c.IsDeleted = 0
    LEFT JOIN dbo.CollegeSettings cs ON cs.CollegeId = u.CollegeId
    LEFT JOIN dbo.Roles r ON r.RoleId = u.RoleId AND r.IsDeleted = 0
    LEFT JOIN dbo.Staff st ON st.UserId = u.UserId AND st.IsDeleted = 0
    LEFT JOIN dbo.Students stu ON stu.UserId = u.UserId AND stu.IsDeleted = 0
    WHERE u.UserId = @UserId
      AND u.IsDeleted = 0;
  `,

  FIND_ACTIVE_USER_TYPES: `
    SELECT DISTINCT UserType
    FROM dbo.Users
    WHERE IsDeleted = 0 AND IsActive = 1;
  `,

  LIST_LOGIN_PORTALS: `
    SELECT PortalId, PortalKey, Title, Description, Icon, UsernameLabel,
           UsernamePlaceholder, RequiresCollegeCode, AllowedUserTypesJson, DisplayOrder, IsActive
    FROM dbo.LoginPortals
    WHERE IsActive = 1
    ORDER BY DisplayOrder ASC, PortalId ASC;
  `,

  GET_PUBLIC_SYSTEM_CONFIG: `
    SELECT ConfigKey, ConfigValue
    FROM dbo.SystemConfig
    WHERE IsPublic = 1;
  `,

  UPDATE_LAST_LOGIN: `
    UPDATE dbo.Users
    SET LastLoginAt = SYSUTCDATETIME(), UpdatedAt = SYSUTCDATETIME()
    WHERE UserId = @UserId;
  `,

  UPDATE_PASSWORD: `
    UPDATE dbo.Users
    SET PasswordHash = @PasswordHash, MustChangePassword = 0, UpdatedAt = SYSUTCDATETIME()
    WHERE UserId = @UserId AND IsDeleted = 0;
  `,

  INSERT_SESSION: `
    INSERT INTO dbo.UserSessions (SessionId, UserId, CollegeId, RefreshTokenHash, IpAddress, UserAgent, ExpiresAt)
    VALUES (@SessionId, @UserId, @CollegeId, @RefreshTokenHash, @IpAddress, @UserAgent, @ExpiresAt);
  `,

  FIND_ACTIVE_SESSION: `
    SELECT TOP 1 SessionId, UserId, CollegeId, RefreshTokenHash, ExpiresAt, RevokedAt
    FROM dbo.UserSessions
    WHERE SessionId = @SessionId AND RevokedAt IS NULL AND ExpiresAt > SYSUTCDATETIME();
  `,

  ROTATE_SESSION_TOKEN: `
    UPDATE dbo.UserSessions
    SET RefreshTokenHash = @RefreshTokenHash, ExpiresAt = @ExpiresAt
    WHERE SessionId = @SessionId AND RevokedAt IS NULL;
  `,

  REVOKE_SESSION: `
    UPDATE dbo.UserSessions
    SET RevokedAt = SYSUTCDATETIME()
    WHERE SessionId = @SessionId;
  `,

  INSERT_LOGIN_HISTORY: `
    INSERT INTO dbo.LoginHistory (UserId, CollegeId, CollegeCodeAttempted, UsernameAttempted, Status, FailureReason, IpAddress, UserAgent)
    VALUES (@UserId, @CollegeId, @CollegeCodeAttempted, @UsernameAttempted, @Status, @FailureReason, @IpAddress, @UserAgent);
  `,
};

module.exports = AUTH_SQL;
