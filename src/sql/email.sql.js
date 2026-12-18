const EMAIL_SQL = {
  GET_COLLEGE_BRANDING: `
    SELECT c.CollegeId, c.CollegeCode, c.Name AS CollegeName, c.ShortName, c.Email AS CollegeEmail,
           cs.EmailSenderName, cs.EmailFromAddress, cs.EmailReplyTo, cs.EmailBrandColor, cs.EmailFooterText
    FROM dbo.Colleges c
    LEFT JOIN dbo.CollegeSettings cs ON cs.CollegeId = c.CollegeId
    WHERE c.CollegeId = @CollegeId AND c.IsDeleted = 0;
  `,

  INSERT_EMAIL_LOG: `
    INSERT INTO dbo.EmailLogs (CollegeId, UserId, RecipientEmail, Subject, TemplateCode, Status, AttemptCount, MaxAttempts, MetadataJson)
    OUTPUT INSERTED.*
    VALUES (@CollegeId, @UserId, @RecipientEmail, @Subject, @TemplateCode, @Status, 0, @MaxAttempts, @MetadataJson);
  `,

  UPDATE_EMAIL_LOG_STATUS: `
    UPDATE dbo.EmailLogs
    SET Status = @Status,
        AttemptCount = @AttemptCount,
        MessageId = @MessageId,
        ErrorMessage = @ErrorMessage,
        SentAt = CASE WHEN @Status = N'SENT' THEN SYSUTCDATETIME() ELSE SentAt END,
        UpdatedAt = SYSUTCDATETIME()
    WHERE EmailLogId = @EmailLogId;
  `,

  LIST_EMAIL_LOGS: `
    SELECT el.EmailLogId, el.CollegeId, c.Name AS CollegeName, el.UserId,
           el.RecipientEmail, el.Subject, el.TemplateCode, el.Status,
           el.AttemptCount, el.MaxAttempts, el.MessageId, el.ErrorMessage,
           el.CreatedAt, el.SentAt, el.UpdatedAt,
           COUNT(*) OVER() AS TotalCount
    FROM dbo.EmailLogs el
    LEFT JOIN dbo.Colleges c ON c.CollegeId = el.CollegeId
    WHERE (@CollegeId IS NULL OR el.CollegeId = @CollegeId)
      AND (@Status IS NULL OR el.Status = @Status)
      AND (@TemplateCode IS NULL OR el.TemplateCode = @TemplateCode)
      AND (@Search IS NULL OR el.RecipientEmail LIKE N'%' + @Search + N'%' OR el.Subject LIKE N'%' + @Search + N'%')
    ORDER BY el.CreatedAt DESC
    OFFSET @Offset ROWS FETCH NEXT @Limit ROWS ONLY;
  `,
};

module.exports = EMAIL_SQL;
