-- 003_enquiry_registration_admission.sql
-- Enquiry, Follow-up, Registration, Admission, Students, Documents & Promotions

IF OBJECT_ID(N'dbo.Enquiries', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Enquiries (
        EnquiryId INT IDENTITY(1,1) PRIMARY KEY,
        CollegeId INT NOT NULL FOREIGN KEY REFERENCES dbo.Colleges(CollegeId),
        EnquiryNo NVARCHAR(50) NOT NULL,
        StudentName NVARCHAR(150) NOT NULL,
        FatherOrGuardianName NVARCHAR(150) NULL,
        MobileNumber NVARCHAR(30) NOT NULL,
        Email NVARCHAR(150) NULL,
        Address NVARCHAR(500) NULL,
        CourseId INT NULL FOREIGN KEY REFERENCES dbo.Courses(CourseId),
        SessionId INT NULL FOREIGN KEY REFERENCES dbo.AcademicSessions(SessionId),
        Qualification NVARCHAR(150) NULL,
        EnquirySource NVARCHAR(80) NULL,
        AssignedCounsellorUserId INT NULL FOREIGN KEY REFERENCES dbo.Users(UserId),
        FollowUpDate DATE NULL,
        Remarks NVARCHAR(MAX) NULL,
        Status NVARCHAR(30) NOT NULL DEFAULT N'NEW', -- NEW, CONTACTED, INTERESTED, FOLLOW_UP, NOT_INTERESTED, REGISTRATION, CONVERTED
        DuplicateFlag BIT NOT NULL DEFAULT 0,
        IsDeleted BIT NOT NULL DEFAULT 0,
        CreatedBy INT NULL,
        CreatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        UpdatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
    CREATE UNIQUE INDEX UX_Enquiries_No ON dbo.Enquiries(CollegeId, EnquiryNo) WHERE IsDeleted = 0;
    CREATE INDEX IX_Enquiries_College_Status ON dbo.Enquiries(CollegeId, Status, FollowUpDate) WHERE IsDeleted = 0;
END;

IF OBJECT_ID(N'dbo.EnquiryFollowups', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.EnquiryFollowups (
        FollowupId INT IDENTITY(1,1) PRIMARY KEY,
        CollegeId INT NOT NULL FOREIGN KEY REFERENCES dbo.Colleges(CollegeId),
        EnquiryId INT NOT NULL FOREIGN KEY REFERENCES dbo.Enquiries(EnquiryId),
        FollowupDate DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        NextFollowupDate DATE NULL,
        OutcomeStatus NVARCHAR(30) NOT NULL,
        Notes NVARCHAR(MAX) NULL,
        FollowedUpByUserId INT NOT NULL FOREIGN KEY REFERENCES dbo.Users(UserId),
        CreatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
END;

IF OBJECT_ID(N'dbo.Registrations', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Registrations (
        RegistrationId INT IDENTITY(1,1) PRIMARY KEY,
        CollegeId INT NOT NULL FOREIGN KEY REFERENCES dbo.Colleges(CollegeId),
        RegistrationNo NVARCHAR(50) NOT NULL,
        EnquiryId INT NULL FOREIGN KEY REFERENCES dbo.Enquiries(EnquiryId),
        StudentName NVARCHAR(150) NOT NULL,
        FatherOrGuardianName NVARCHAR(150) NULL,
        MobileNumber NVARCHAR(30) NOT NULL,
        Email NVARCHAR(150) NULL,
        Gender NVARCHAR(20) NULL,
        DateOfBirth DATE NULL,
        Address NVARCHAR(500) NULL,
        CourseId INT NOT NULL FOREIGN KEY REFERENCES dbo.Courses(CourseId),
        SessionId INT NOT NULL FOREIGN KEY REFERENCES dbo.AcademicSessions(SessionId),
        PreviousQualification NVARCHAR(150) NULL,
        PercentageOrCgpa NVARCHAR(30) NULL,
        PhotoFileId INT NULL FOREIGN KEY REFERENCES dbo.FileAttachments(FileId),
        ApprovalStatus NVARCHAR(20) NOT NULL DEFAULT N'PENDING', -- PENDING, APPROVED, REJECTED
        ApprovedByUserId INT NULL FOREIGN KEY REFERENCES dbo.Users(UserId),
        ApprovedAt DATETIME2 NULL,
        Remarks NVARCHAR(500) NULL,
        IsDeleted BIT NOT NULL DEFAULT 0,
        CreatedBy INT NULL,
        CreatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        UpdatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
    CREATE UNIQUE INDEX UX_Registrations_No ON dbo.Registrations(CollegeId, RegistrationNo) WHERE IsDeleted = 0;
    CREATE INDEX IX_Registrations_College_Status ON dbo.Registrations(CollegeId, ApprovalStatus) WHERE IsDeleted = 0;
END;

IF OBJECT_ID(N'dbo.Admissions', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Admissions (
        AdmissionId INT IDENTITY(1,1) PRIMARY KEY,
        CollegeId INT NOT NULL FOREIGN KEY REFERENCES dbo.Colleges(CollegeId),
        AdmissionNo NVARCHAR(50) NOT NULL,
        RegistrationId INT NULL FOREIGN KEY REFERENCES dbo.Registrations(RegistrationId),
        StudentName NVARCHAR(150) NOT NULL,
        FatherOrGuardianName NVARCHAR(150) NULL,
        MobileNumber NVARCHAR(30) NOT NULL,
        Email NVARCHAR(150) NULL,
        Gender NVARCHAR(20) NULL,
        DateOfBirth DATE NULL,
        Address NVARCHAR(500) NULL,
        CourseId INT NOT NULL FOREIGN KEY REFERENCES dbo.Courses(CourseId),
        DepartmentId INT NULL FOREIGN KEY REFERENCES dbo.Departments(DepartmentId),
        SessionId INT NOT NULL FOREIGN KEY REFERENCES dbo.AcademicSessions(SessionId),
        ClassId INT NULL FOREIGN KEY REFERENCES dbo.Classes(ClassId),
        SectionId INT NULL FOREIGN KEY REFERENCES dbo.Sections(SectionId),
        RollNo NVARCHAR(50) NULL,
        AdmissionDate DATE NOT NULL DEFAULT CAST(SYSUTCDATETIME() AS DATE),
        DocumentVerificationStatus NVARCHAR(20) NOT NULL DEFAULT N'PENDING', -- PENDING, VERIFIED, REJECTED
        ApprovalStatus NVARCHAR(20) NOT NULL DEFAULT N'PENDING', -- PENDING, APPROVED, REJECTED
        ApprovedByUserId INT NULL FOREIGN KEY REFERENCES dbo.Users(UserId),
        ApprovedAt DATETIME2 NULL,
        Remarks NVARCHAR(500) NULL,
        GeneratedStudentId INT NULL,
        IsDeleted BIT NOT NULL DEFAULT 0,
        CreatedBy INT NULL,
        CreatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        UpdatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
    CREATE UNIQUE INDEX UX_Admissions_No ON dbo.Admissions(CollegeId, AdmissionNo) WHERE IsDeleted = 0;
    CREATE INDEX IX_Admissions_College_Status ON dbo.Admissions(CollegeId, ApprovalStatus) WHERE IsDeleted = 0;
END;

IF OBJECT_ID(N'dbo.Students', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Students (
        StudentId INT IDENTITY(1,1) PRIMARY KEY,
        CollegeId INT NOT NULL FOREIGN KEY REFERENCES dbo.Colleges(CollegeId),
        UserId INT NOT NULL FOREIGN KEY REFERENCES dbo.Users(UserId),
        AdmissionId INT NULL FOREIGN KEY REFERENCES dbo.Admissions(AdmissionId),
        AdmissionNo NVARCHAR(50) NOT NULL,
        RollNo NVARCHAR(50) NULL,
        StudentName NVARCHAR(150) NOT NULL,
        FatherOrGuardianName NVARCHAR(150) NULL,
        MotherName NVARCHAR(150) NULL,
        MobileNumber NVARCHAR(30) NOT NULL,
        ParentMobile NVARCHAR(30) NULL,
        Email NVARCHAR(150) NULL,
        Gender NVARCHAR(20) NULL,
        DateOfBirth DATE NULL,
        Address NVARCHAR(500) NULL,
        CourseId INT NOT NULL FOREIGN KEY REFERENCES dbo.Courses(CourseId),
        DepartmentId INT NULL FOREIGN KEY REFERENCES dbo.Departments(DepartmentId),
        SessionId INT NOT NULL FOREIGN KEY REFERENCES dbo.AcademicSessions(SessionId),
        ClassId INT NULL FOREIGN KEY REFERENCES dbo.Classes(ClassId),
        SectionId INT NULL FOREIGN KEY REFERENCES dbo.Sections(SectionId),
        PhotoFileId INT NULL FOREIGN KEY REFERENCES dbo.FileAttachments(FileId),
        Status NVARCHAR(20) NOT NULL DEFAULT N'ACTIVE', -- ACTIVE, PROMOTED, TRANSFERRED, ALUMNI, INACTIVE
        IsDeleted BIT NOT NULL DEFAULT 0,
        CreatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        UpdatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
    CREATE UNIQUE INDEX UX_Students_AdmNo ON dbo.Students(CollegeId, AdmissionNo) WHERE IsDeleted = 0;
    CREATE UNIQUE INDEX UX_Students_User ON dbo.Students(UserId) WHERE IsDeleted = 0;
    CREATE INDEX IX_Students_Class ON dbo.Students(CollegeId, ClassId, SectionId, Status) WHERE IsDeleted = 0;
END;

IF OBJECT_ID(N'dbo.StudentDocuments', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.StudentDocuments (
        StudentDocId INT IDENTITY(1,1) PRIMARY KEY,
        CollegeId INT NOT NULL FOREIGN KEY REFERENCES dbo.Colleges(CollegeId),
        RegistrationId INT NULL FOREIGN KEY REFERENCES dbo.Registrations(RegistrationId),
        AdmissionId INT NULL FOREIGN KEY REFERENCES dbo.Admissions(AdmissionId),
        StudentId INT NULL FOREIGN KEY REFERENCES dbo.Students(StudentId),
        FileId INT NOT NULL FOREIGN KEY REFERENCES dbo.FileAttachments(FileId),
        DocumentType NVARCHAR(80) NOT NULL,
        VerificationStatus NVARCHAR(20) NOT NULL DEFAULT N'PENDING', -- PENDING, VERIFIED, REJECTED
        VerifiedBy INT NULL,
        Remarks NVARCHAR(300) NULL,
        IsDeleted BIT NOT NULL DEFAULT 0,
        CreatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
END;

IF OBJECT_ID(N'dbo.StudentPromotions', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.StudentPromotions (
        PromotionId INT IDENTITY(1,1) PRIMARY KEY,
        CollegeId INT NOT NULL FOREIGN KEY REFERENCES dbo.Colleges(CollegeId),
        StudentId INT NOT NULL FOREIGN KEY REFERENCES dbo.Students(StudentId),
        FromSessionId INT NULL,
        FromClassId INT NULL,
        FromSectionId INT NULL,
        ToSessionId INT NULL,
        ToClassId INT NULL,
        ToSectionId INT NULL,
        ActionType NVARCHAR(20) NOT NULL, -- PROMOTE, TRANSFER, ALUMNI
        Remarks NVARCHAR(400) NULL,
        ProcessedByUserId INT NOT NULL,
        CreatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
END;
