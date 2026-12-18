-- 001_core_tenancy_rbac.sql
-- Multi-College ERP Core Tenancy, RBAC, Sessions, Files, Custom Fields & Audit Tables

IF OBJECT_ID(N'dbo.Colleges', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Colleges (
        CollegeId INT IDENTITY(1,1) PRIMARY KEY,
        CollegeCode NVARCHAR(30) NOT NULL,
        Name NVARCHAR(200) NOT NULL,
        ShortName NVARCHAR(50) NULL,
        Email NVARCHAR(150) NULL,
        Phone NVARCHAR(30) NULL,
        Website NVARCHAR(200) NULL,
        Address NVARCHAR(500) NULL,
        City NVARCHAR(100) NULL,
        State NVARCHAR(100) NULL,
        Country NVARCHAR(100) NOT NULL DEFAULT N'India',
        LogoFileId INT NULL,
        Status NVARCHAR(20) NOT NULL DEFAULT N'ACTIVE', -- ACTIVE, INACTIVE
        IsDeleted BIT NOT NULL DEFAULT 0,
        CreatedBy INT NULL,
        CreatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        UpdatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
    CREATE UNIQUE INDEX UX_Colleges_Code ON dbo.Colleges(CollegeCode) WHERE IsDeleted = 0;
END;

IF OBJECT_ID(N'dbo.CollegeSettings', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.CollegeSettings (
        CollegeId INT PRIMARY KEY FOREIGN KEY REFERENCES dbo.Colleges(CollegeId),
        EnquiryNoFormat NVARCHAR(100) NOT NULL DEFAULT N'ENQ-{YYYY}-{SEQ}',
        RegistrationNoFormat NVARCHAR(100) NOT NULL DEFAULT N'REG-{YYYY}-{SEQ}',
        AdmissionNoFormat NVARCHAR(100) NOT NULL DEFAULT N'ADM-{YYYY}-{SEQ}',
        StaffIdFormat NVARCHAR(100) NOT NULL DEFAULT N'STF-{YYYY}-{SEQ}',
        RollNoFormat NVARCHAR(100) NOT NULL DEFAULT N'{COURSE}-{YEAR}-{SEQ}',
        LowAttendanceThreshold DECIMAL(5,2) NOT NULL DEFAULT 75.00,
        GradingScaleJson NVARCHAR(MAX) NULL,
        CustomDashboardWidgetsJson NVARCHAR(MAX) NULL,
        UpdatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
END;

IF OBJECT_ID(N'dbo.Modules', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Modules (
        ModuleId INT IDENTITY(1,1) PRIMARY KEY,
        ModuleCode NVARCHAR(50) NOT NULL UNIQUE,
        ModuleName NVARCHAR(120) NOT NULL,
        Category NVARCHAR(20) NOT NULL DEFAULT N'CORE', -- CORE, FUTURE
        Description NVARCHAR(300) NULL,
        SortOrder INT NOT NULL DEFAULT 0,
        IsSystem BIT NOT NULL DEFAULT 0
    );
END;

IF OBJECT_ID(N'dbo.ModuleSettings', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.ModuleSettings (
        ModuleSettingId INT IDENTITY(1,1) PRIMARY KEY,
        CollegeId INT NOT NULL FOREIGN KEY REFERENCES dbo.Colleges(CollegeId),
        ModuleCode NVARCHAR(50) NOT NULL FOREIGN KEY REFERENCES dbo.Modules(ModuleCode),
        IsEnabled BIT NOT NULL DEFAULT 1,
        ConfigJson NVARCHAR(MAX) NULL,
        UpdatedBy INT NULL,
        UpdatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        CONSTRAINT UQ_ModuleSettings_College_Module UNIQUE (CollegeId, ModuleCode)
    );
END;

IF OBJECT_ID(N'dbo.Roles', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Roles (
        RoleId INT IDENTITY(1,1) PRIMARY KEY,
        CollegeId INT NULL FOREIGN KEY REFERENCES dbo.Colleges(CollegeId), -- NULL = Global/Template role
        RoleCode NVARCHAR(60) NOT NULL,
        RoleName NVARCHAR(100) NOT NULL,
        Description NVARCHAR(300) NULL,
        DataScope NVARCHAR(30) NOT NULL DEFAULT N'COLLEGE', -- GLOBAL, COLLEGE, DEPARTMENT, ASSIGNED_CLASSES, SELF
        ParentRoleId INT NULL FOREIGN KEY REFERENCES dbo.Roles(RoleId), -- Permission inheritance
        IsSystemRole BIT NOT NULL DEFAULT 0,
        IsActive BIT NOT NULL DEFAULT 1,
        IsDeleted BIT NOT NULL DEFAULT 0,
        CreatedBy INT NULL,
        CreatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        UpdatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
    CREATE UNIQUE INDEX UX_Roles_College_Code ON dbo.Roles(CollegeId, RoleCode) WHERE IsDeleted = 0;
END;

IF OBJECT_ID(N'dbo.Permissions', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Permissions (
        PermissionId INT IDENTITY(1,1) PRIMARY KEY,
        ModuleCode NVARCHAR(50) NOT NULL FOREIGN KEY REFERENCES dbo.Modules(ModuleCode),
        PermissionKey NVARCHAR(100) NOT NULL UNIQUE, -- e.g. ENQUIRY.VIEW
        ActionName NVARCHAR(30) NOT NULL, -- VIEW, ADD, EDIT, DELETE, APPROVE, REJECT, EXPORT, PRINT, ASSIGN
        PageKey NVARCHAR(80) NULL,
        Description NVARCHAR(250) NULL
    );
END;

IF OBJECT_ID(N'dbo.RolePermissions', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.RolePermissions (
        RolePermissionId INT IDENTITY(1,1) PRIMARY KEY,
        RoleId INT NOT NULL FOREIGN KEY REFERENCES dbo.Roles(RoleId),
        PermissionId INT NOT NULL FOREIGN KEY REFERENCES dbo.Permissions(PermissionId),
        IsAllowed BIT NOT NULL DEFAULT 1,
        FieldRestrictionsJson NVARCHAR(MAX) NULL, -- e.g. {"hidden":["phone"],"readonly":["email"]}
        DataScopeOverride NVARCHAR(30) NULL,
        UpdatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        CONSTRAINT UQ_RolePermissions UNIQUE (RoleId, PermissionId)
    );
END;

IF OBJECT_ID(N'dbo.Users', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Users (
        UserId INT IDENTITY(1,1) PRIMARY KEY,
        CollegeId INT NULL FOREIGN KEY REFERENCES dbo.Colleges(CollegeId), -- NULL ONLY for SUPER_ADMIN
        Username NVARCHAR(100) NOT NULL,
        Email NVARCHAR(150) NULL,
        FullName NVARCHAR(150) NOT NULL,
        Phone NVARCHAR(30) NULL,
        PasswordHash NVARCHAR(255) NOT NULL,
        UserType NVARCHAR(30) NOT NULL, -- SUPER_ADMIN, COLLEGE_ADMIN, HOD, STAFF, STUDENT, CUSTOM
        RoleId INT NULL FOREIGN KEY REFERENCES dbo.Roles(RoleId),
        DepartmentId INT NULL, -- Linked logically after Departments table
        IsActive BIT NOT NULL DEFAULT 1,
        IsLocked BIT NOT NULL DEFAULT 0,
        MustChangePassword BIT NOT NULL DEFAULT 0,
        LastLoginAt DATETIME2 NULL,
        IsDeleted BIT NOT NULL DEFAULT 0,
        CreatedBy INT NULL,
        CreatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        UpdatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
    CREATE UNIQUE INDEX UX_Users_Username ON dbo.Users(Username) WHERE IsDeleted = 0;
    CREATE INDEX IX_Users_College ON dbo.Users(CollegeId, UserType) WHERE IsDeleted = 0;
END;

IF OBJECT_ID(N'dbo.UserPermissions', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.UserPermissions (
        UserPermissionId INT IDENTITY(1,1) PRIMARY KEY,
        CollegeId INT NULL FOREIGN KEY REFERENCES dbo.Colleges(CollegeId),
        UserId INT NOT NULL FOREIGN KEY REFERENCES dbo.Users(UserId),
        PermissionId INT NOT NULL FOREIGN KEY REFERENCES dbo.Permissions(PermissionId),
        Effect NVARCHAR(10) NOT NULL, -- ALLOW, DENY
        FieldRestrictionsJson NVARCHAR(MAX) NULL,
        DataScopeOverride NVARCHAR(30) NULL,
        UpdatedBy INT NULL,
        UpdatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        CONSTRAINT UQ_UserPermissions UNIQUE (UserId, PermissionId)
    );
END;

IF OBJECT_ID(N'dbo.PermissionChangeHistory', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.PermissionChangeHistory (
        HistoryId INT IDENTITY(1,1) PRIMARY KEY,
        CollegeId INT NULL,
        TargetType NVARCHAR(20) NOT NULL, -- ROLE, USER
        TargetId INT NOT NULL,
        PermissionKey NVARCHAR(100) NOT NULL,
        OldValue NVARCHAR(200) NULL,
        NewValue NVARCHAR(200) NULL,
        ChangedBy INT NOT NULL,
        ChangedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        Remarks NVARCHAR(300) NULL
    );
END;

IF OBJECT_ID(N'dbo.UserSessions', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.UserSessions (
        SessionId UNIQUEIDENTIFIER PRIMARY KEY DEFAULT NEWID(),
        UserId INT NOT NULL FOREIGN KEY REFERENCES dbo.Users(UserId),
        CollegeId INT NULL,
        RefreshTokenHash NVARCHAR(128) NOT NULL,
        IpAddress NVARCHAR(64) NULL,
        UserAgent NVARCHAR(500) NULL,
        ExpiresAt DATETIME2 NOT NULL,
        RevokedAt DATETIME2 NULL,
        CreatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
    CREATE INDEX IX_UserSessions_User ON dbo.UserSessions(UserId, RevokedAt);
END;

IF OBJECT_ID(N'dbo.LoginHistory', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.LoginHistory (
        LoginHistoryId INT IDENTITY(1,1) PRIMARY KEY,
        UserId INT NULL,
        CollegeId INT NULL,
        CollegeCodeAttempted NVARCHAR(30) NULL,
        UsernameAttempted NVARCHAR(100) NOT NULL,
        Status NVARCHAR(20) NOT NULL, -- SUCCESS, FAILED, BLOCKED
        FailureReason NVARCHAR(200) NULL,
        IpAddress NVARCHAR(64) NULL,
        UserAgent NVARCHAR(500) NULL,
        CreatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
    CREATE INDEX IX_LoginHistory_College_Date ON dbo.LoginHistory(CollegeId, CreatedAt DESC);
END;

IF OBJECT_ID(N'dbo.FileAttachments', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.FileAttachments (
        FileId INT IDENTITY(1,1) PRIMARY KEY,
        CollegeId INT NULL FOREIGN KEY REFERENCES dbo.Colleges(CollegeId),
        EntityType NVARCHAR(50) NOT NULL,
        EntityId INT NULL,
        OriginalName NVARCHAR(255) NOT NULL,
        StoredName NVARCHAR(255) NOT NULL,
        RelativePath NVARCHAR(500) NOT NULL,
        MimeType NVARCHAR(150) NOT NULL,
        SizeBytes BIGINT NOT NULL,
        UploadedBy INT NOT NULL,
        IsDeleted BIT NOT NULL DEFAULT 0,
        CreatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
    CREATE INDEX IX_FileAttachments_Entity ON dbo.FileAttachments(CollegeId, EntityType, EntityId) WHERE IsDeleted = 0;
END;

IF OBJECT_ID(N'dbo.CustomFields', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.CustomFields (
        CustomFieldId INT IDENTITY(1,1) PRIMARY KEY,
        CollegeId INT NOT NULL FOREIGN KEY REFERENCES dbo.Colleges(CollegeId),
        ModuleCode NVARCHAR(50) NOT NULL,
        FieldKey NVARCHAR(80) NOT NULL,
        FieldLabel NVARCHAR(120) NOT NULL,
        FieldType NVARCHAR(30) NOT NULL, -- TEXT, NUMBER, DATE, SELECT, TEXTAREA, CHECKBOX
        OptionsJson NVARCHAR(MAX) NULL,
        IsRequired BIT NOT NULL DEFAULT 0,
        SortOrder INT NOT NULL DEFAULT 0,
        IsActive BIT NOT NULL DEFAULT 1,
        IsDeleted BIT NOT NULL DEFAULT 0,
        CreatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
    CREATE UNIQUE INDEX UX_CustomFields_Key ON dbo.CustomFields(CollegeId, ModuleCode, FieldKey) WHERE IsDeleted = 0;
END;

IF OBJECT_ID(N'dbo.CustomFieldValues', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.CustomFieldValues (
        CustomFieldValueId INT IDENTITY(1,1) PRIMARY KEY,
        CollegeId INT NOT NULL FOREIGN KEY REFERENCES dbo.Colleges(CollegeId),
        CustomFieldId INT NOT NULL FOREIGN KEY REFERENCES dbo.CustomFields(CustomFieldId),
        EntityType NVARCHAR(50) NOT NULL,
        EntityId INT NOT NULL,
        FieldValue NVARCHAR(MAX) NULL,
        UpdatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        CONSTRAINT UQ_CustomFieldValues UNIQUE (CollegeId, CustomFieldId, EntityType, EntityId)
    );
END;

IF OBJECT_ID(N'dbo.ActivityLogs', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.ActivityLogs (
        LogId BIGINT IDENTITY(1,1) PRIMARY KEY,
        CollegeId INT NULL,
        UserId INT NULL,
        ModuleCode NVARCHAR(50) NOT NULL,
        ActionType NVARCHAR(40) NOT NULL,
        EntityType NVARCHAR(50) NOT NULL,
        EntityId NVARCHAR(50) NULL,
        OldValuesJson NVARCHAR(MAX) NULL,
        NewValuesJson NVARCHAR(MAX) NULL,
        IpAddress NVARCHAR(64) NULL,
        UserAgent NVARCHAR(500) NULL,
        CreatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
    CREATE INDEX IX_ActivityLogs_College_Date ON dbo.ActivityLogs(CollegeId, CreatedAt DESC);
END;

IF OBJECT_ID(N'dbo.BackupHistory', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.BackupHistory (
        BackupId INT IDENTITY(1,1) PRIMARY KEY,
        CollegeId INT NULL FOREIGN KEY REFERENCES dbo.Colleges(CollegeId),
        BackupType NVARCHAR(30) NOT NULL, -- FULL_DB, COLLEGE_EXPORT
        FileName NVARCHAR(255) NOT NULL,
        FilePath NVARCHAR(500) NULL,
        SizeBytes BIGINT NULL,
        Status NVARCHAR(20) NOT NULL, -- SUCCESS, FAILED
        TriggeredByUserId INT NULL,
        Notes NVARCHAR(500) NULL,
        CreatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
END;
