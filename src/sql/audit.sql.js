const AUDIT_SQL = {
  INSERT_ACTIVITY_LOG: `
    INSERT INTO dbo.ActivityLogs (CollegeId, UserId, ModuleCode, ActionType, EntityType, EntityId, OldValuesJson, NewValuesJson, IpAddress, UserAgent)
    VALUES (@CollegeId, @UserId, @ModuleCode, @ActionType, @EntityType, @EntityId, @OldValuesJson, @NewValuesJson, @IpAddress, @UserAgent);
  `,

  LIST_ACTIVITY_LOGS: `
    SELECT a.LogId, a.CollegeId, c.CollegeCode, c.Name AS CollegeName, a.UserId, u.Username, u.FullName,
           a.ModuleCode, a.ActionType, a.EntityType, a.EntityId, a.OldValuesJson, a.NewValuesJson,
           a.IpAddress, a.CreatedAt, COUNT(*) OVER() AS TotalCount
    FROM dbo.ActivityLogs a
    LEFT JOIN dbo.Colleges c ON c.CollegeId = a.CollegeId
    LEFT JOIN dbo.Users u ON u.UserId = a.UserId
    WHERE (@CollegeId IS NULL OR a.CollegeId = @CollegeId)
      AND (@ModuleCode IS NULL OR a.ModuleCode = @ModuleCode)
      AND (@ActionType IS NULL OR a.ActionType = @ActionType)
      AND (@EntityType IS NULL OR a.EntityType = @EntityType)
      AND (@FromDate IS NULL OR CAST(a.CreatedAt AS DATE) >= @FromDate)
      AND (@ToDate IS NULL OR CAST(a.CreatedAt AS DATE) <= @ToDate)
      AND (@Search IS NULL OR u.Username LIKE N'%' + @Search + N'%' OR u.FullName LIKE N'%' + @Search + N'%' OR a.EntityType LIKE N'%' + @Search + N'%' OR a.ActionType LIKE N'%' + @Search + N'%' OR a.EntityId LIKE N'%' + @Search + N'%')
    ORDER BY a.CreatedAt DESC
    OFFSET @Offset ROWS FETCH NEXT @Limit ROWS ONLY;
  `,

  LIST_LOGIN_HISTORY: `
    SELECT l.LoginHistoryId, l.UserId, l.CollegeId, c.CollegeCode, c.Name AS CollegeName, l.CollegeCodeAttempted,
           l.UsernameAttempted, l.Status, l.FailureReason, l.IpAddress, l.UserAgent, l.CreatedAt,
           COUNT(*) OVER() AS TotalCount
    FROM dbo.LoginHistory l
    LEFT JOIN dbo.Colleges c ON c.CollegeId = l.CollegeId
    WHERE (@CollegeId IS NULL OR l.CollegeId = @CollegeId)
      AND (@UserId IS NULL OR l.UserId = @UserId OR l.UsernameAttempted = @Username)
      AND (@Status IS NULL OR l.Status = @Status)
      AND (@FromDate IS NULL OR CAST(l.CreatedAt AS DATE) >= @FromDate)
      AND (@ToDate IS NULL OR CAST(l.CreatedAt AS DATE) <= @ToDate)
      AND (@Search IS NULL OR l.UsernameAttempted LIKE N'%' + @Search + N'%' OR l.CollegeCodeAttempted LIKE N'%' + @Search + N'%' OR l.FailureReason LIKE N'%' + @Search + N'%')
    ORDER BY l.CreatedAt DESC
    OFFSET @Offset ROWS FETCH NEXT @Limit ROWS ONLY;
  `,
};

module.exports = AUDIT_SQL;
