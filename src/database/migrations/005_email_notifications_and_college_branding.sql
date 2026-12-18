-- 005_email_notifications_and_college_branding.sql
-- Email-Only External Notification Logs & College-Wise Email Branding

IF OBJECT_ID(N'dbo.EmailLogs', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.EmailLogs (
        EmailLogId BIGINT IDENTITY(1,1) PRIMARY KEY,
        CollegeId INT NULL FOREIGN KEY REFERENCES dbo.Colleges(CollegeId),
        UserId INT NULL FOREIGN KEY REFERENCES dbo.Users(UserId),
        RecipientEmail NVARCHAR(200) NOT NULL,
        Subject NVARCHAR(300) NOT NULL,
        TemplateCode NVARCHAR(60) NOT NULL,
        Status NVARCHAR(20) NOT NULL DEFAULT N'QUEUED', -- QUEUED, RETRYING, SENT, FAILED, SKIPPED
        AttemptCount INT NOT NULL DEFAULT 0,
        MaxAttempts INT NOT NULL DEFAULT 3,
        MessageId NVARCHAR(255) NULL,
        ErrorMessage NVARCHAR(1000) NULL,
        MetadataJson NVARCHAR(MAX) NULL,
        CreatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        SentAt DATETIME2 NULL,
        UpdatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
    CREATE INDEX IX_EmailLogs_College_Date ON dbo.EmailLogs(CollegeId, CreatedAt DESC);
    CREATE INDEX IX_EmailLogs_Status ON dbo.EmailLogs(Status, CreatedAt DESC);
END;

IF COL_LENGTH(N'dbo.CollegeSettings', N'EmailSenderName') IS NULL
BEGIN
    ALTER TABLE dbo.CollegeSettings
    ADD EmailSenderName NVARCHAR(150) NULL,
        EmailFromAddress NVARCHAR(200) NULL,
        EmailReplyTo NVARCHAR(200) NULL,
        EmailBrandColor NVARCHAR(20) NOT NULL DEFAULT N'#1e3a8a',
        EmailFooterText NVARCHAR(400) NULL;
END;
