-- 006_smtp_configurations.sql
-- Super Admin SMTP Manager Configurations (AES-256-GCM Encrypted Credentials)

IF OBJECT_ID(N'dbo.SmtpConfigurations', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.SmtpConfigurations (
        SmtpConfigId INT IDENTITY(1,1) PRIMARY KEY,
        ConfigName NVARCHAR(100) NOT NULL,
        Provider NVARCHAR(40) NOT NULL DEFAULT N'GMAIL', -- GMAIL, CUSTOM
        Host NVARCHAR(200) NOT NULL,
        Port INT NOT NULL DEFAULT 587,
        EncryptionType NVARCHAR(20) NOT NULL DEFAULT N'STARTTLS', -- STARTTLS, SSL_TLS, NONE
        Secure BIT NOT NULL DEFAULT 0,
        Username NVARCHAR(200) NOT NULL DEFAULT N'',
        PasswordEncrypted NVARCHAR(MAX) NULL,
        FromEmail NVARCHAR(200) NOT NULL DEFAULT N'',
        FromName NVARCHAR(150) NOT NULL DEFAULT N'Multi-College ERP',
        IsDefault BIT NOT NULL DEFAULT 0,
        IsEnabled BIT NOT NULL DEFAULT 0,
        LastTestStatus NVARCHAR(20) NOT NULL DEFAULT N'UNTESTED', -- UNTESTED, SUCCESS, FAILED
        LastTestMessage NVARCHAR(1000) NULL,
        LastTestedAt DATETIME2 NULL,
        CreatedBy INT NULL FOREIGN KEY REFERENCES dbo.Users(UserId),
        IsDeleted BIT NOT NULL DEFAULT 0,
        CreatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        UpdatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
    CREATE UNIQUE INDEX UX_SmtpConfigurations_Name ON dbo.SmtpConfigurations(ConfigName) WHERE IsDeleted = 0;
END;

-- Pre-create disabled erp_demo Gmail template row (NO credentials invented or hardcoded)
IF NOT EXISTS (SELECT 1 FROM dbo.SmtpConfigurations WHERE ConfigName = N'erp_demo' AND IsDeleted = 0)
BEGIN
    INSERT INTO dbo.SmtpConfigurations (
        ConfigName, Provider, Host, Port, EncryptionType, Secure,
        Username, PasswordEncrypted, FromEmail, FromName,
        IsDefault, IsEnabled, LastTestStatus, LastTestMessage
    )
    VALUES (
        N'erp_demo', N'GMAIL', N'smtp.gmail.com', 587, N'STARTTLS', 0,
        N'', NULL, N'', N'Multi-College ERP',
        1, 0, N'UNTESTED', N'Awaiting Gmail address and Google App Password from Super Admin'
    );
END;
