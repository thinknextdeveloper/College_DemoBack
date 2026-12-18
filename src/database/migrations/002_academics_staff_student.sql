-- 002_academics_staff_student.sql
-- Academic Structure, Staff, Subject Allocations, Timetables & Calendar

IF OBJECT_ID(N'dbo.AcademicSessions', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.AcademicSessions (
        SessionId INT IDENTITY(1,1) PRIMARY KEY,
        CollegeId INT NOT NULL FOREIGN KEY REFERENCES dbo.Colleges(CollegeId),
        SessionName NVARCHAR(80) NOT NULL, -- e.g. 2026-2027
        StartDate DATE NOT NULL,
        EndDate DATE NOT NULL,
        IsCurrent BIT NOT NULL DEFAULT 0,
        IsActive BIT NOT NULL DEFAULT 1,
        IsDeleted BIT NOT NULL DEFAULT 0,
        CreatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
    CREATE UNIQUE INDEX UX_AcademicSessions_Name ON dbo.AcademicSessions(CollegeId, SessionName) WHERE IsDeleted = 0;
END;

IF OBJECT_ID(N'dbo.Departments', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Departments (
        DepartmentId INT IDENTITY(1,1) PRIMARY KEY,
        CollegeId INT NOT NULL FOREIGN KEY REFERENCES dbo.Colleges(CollegeId),
        DepartmentCode NVARCHAR(30) NOT NULL,
        DepartmentName NVARCHAR(150) NOT NULL,
        HodUserId INT NULL FOREIGN KEY REFERENCES dbo.Users(UserId),
        IsActive BIT NOT NULL DEFAULT 1,
        IsDeleted BIT NOT NULL DEFAULT 0,
        CreatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
    CREATE UNIQUE INDEX UX_Departments_Code ON dbo.Departments(CollegeId, DepartmentCode) WHERE IsDeleted = 0;
END;

IF OBJECT_ID(N'dbo.Courses', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Courses (
        CourseId INT IDENTITY(1,1) PRIMARY KEY,
        CollegeId INT NOT NULL FOREIGN KEY REFERENCES dbo.Colleges(CollegeId),
        DepartmentId INT NULL FOREIGN KEY REFERENCES dbo.Departments(DepartmentId),
        CourseCode NVARCHAR(30) NOT NULL,
        CourseName NVARCHAR(150) NOT NULL,
        DurationYears INT NOT NULL DEFAULT 3,
        TotalSemesters INT NOT NULL DEFAULT 6,
        IsActive BIT NOT NULL DEFAULT 1,
        IsDeleted BIT NOT NULL DEFAULT 0,
        CreatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
    CREATE UNIQUE INDEX UX_Courses_Code ON dbo.Courses(CollegeId, CourseCode) WHERE IsDeleted = 0;
END;

IF OBJECT_ID(N'dbo.Classes', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Classes (
        ClassId INT IDENTITY(1,1) PRIMARY KEY,
        CollegeId INT NOT NULL FOREIGN KEY REFERENCES dbo.Colleges(CollegeId),
        CourseId INT NOT NULL FOREIGN KEY REFERENCES dbo.Courses(CourseId),
        SessionId INT NOT NULL FOREIGN KEY REFERENCES dbo.AcademicSessions(SessionId),
        ClassName NVARCHAR(100) NOT NULL,
        SemesterOrYear NVARCHAR(40) NOT NULL,
        IsActive BIT NOT NULL DEFAULT 1,
        IsDeleted BIT NOT NULL DEFAULT 0,
        CreatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
    CREATE INDEX IX_Classes_College ON dbo.Classes(CollegeId, CourseId, SessionId) WHERE IsDeleted = 0;
END;

IF OBJECT_ID(N'dbo.Staff', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Staff (
        StaffId INT IDENTITY(1,1) PRIMARY KEY,
        CollegeId INT NOT NULL FOREIGN KEY REFERENCES dbo.Colleges(CollegeId),
        UserId INT NOT NULL FOREIGN KEY REFERENCES dbo.Users(UserId),
        StaffCode NVARCHAR(40) NOT NULL,
        DepartmentId INT NULL FOREIGN KEY REFERENCES dbo.Departments(DepartmentId),
        FullName NVARCHAR(150) NOT NULL,
        Designation NVARCHAR(100) NULL,
        Qualification NVARCHAR(150) NULL,
        Gender NVARCHAR(20) NULL,
        DateOfBirth DATE NULL,
        JoiningDate DATE NULL,
        Phone NVARCHAR(30) NULL,
        Email NVARCHAR(150) NULL,
        Address NVARCHAR(500) NULL,
        PhotoFileId INT NULL FOREIGN KEY REFERENCES dbo.FileAttachments(FileId),
        Status NVARCHAR(20) NOT NULL DEFAULT N'ACTIVE', -- ACTIVE, INACTIVE, RESIGNED
        IsDeleted BIT NOT NULL DEFAULT 0,
        CreatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        UpdatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
    CREATE UNIQUE INDEX UX_Staff_Code ON dbo.Staff(CollegeId, StaffCode) WHERE IsDeleted = 0;
    CREATE UNIQUE INDEX UX_Staff_User ON dbo.Staff(UserId) WHERE IsDeleted = 0;
END;

IF OBJECT_ID(N'dbo.StaffDocuments', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.StaffDocuments (
        StaffDocId INT IDENTITY(1,1) PRIMARY KEY,
        CollegeId INT NOT NULL FOREIGN KEY REFERENCES dbo.Colleges(CollegeId),
        StaffId INT NOT NULL FOREIGN KEY REFERENCES dbo.Staff(StaffId),
        FileId INT NOT NULL FOREIGN KEY REFERENCES dbo.FileAttachments(FileId),
        DocumentType NVARCHAR(80) NOT NULL,
        VerificationStatus NVARCHAR(20) NOT NULL DEFAULT N'PENDING',
        VerifiedBy INT NULL,
        Remarks NVARCHAR(300) NULL,
        IsDeleted BIT NOT NULL DEFAULT 0,
        CreatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
END;

IF OBJECT_ID(N'dbo.Sections', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Sections (
        SectionId INT IDENTITY(1,1) PRIMARY KEY,
        CollegeId INT NOT NULL FOREIGN KEY REFERENCES dbo.Colleges(CollegeId),
        ClassId INT NOT NULL FOREIGN KEY REFERENCES dbo.Classes(ClassId),
        SectionName NVARCHAR(30) NOT NULL,
        Capacity INT NOT NULL DEFAULT 60,
        ClassTeacherStaffId INT NULL FOREIGN KEY REFERENCES dbo.Staff(StaffId),
        IsActive BIT NOT NULL DEFAULT 1,
        IsDeleted BIT NOT NULL DEFAULT 0,
        CreatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
    CREATE UNIQUE INDEX UX_Sections_Name ON dbo.Sections(CollegeId, ClassId, SectionName) WHERE IsDeleted = 0;
END;

IF OBJECT_ID(N'dbo.Subjects', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Subjects (
        SubjectId INT IDENTITY(1,1) PRIMARY KEY,
        CollegeId INT NOT NULL FOREIGN KEY REFERENCES dbo.Colleges(CollegeId),
        CourseId INT NOT NULL FOREIGN KEY REFERENCES dbo.Courses(CourseId),
        DepartmentId INT NULL FOREIGN KEY REFERENCES dbo.Departments(DepartmentId),
        SubjectCode NVARCHAR(30) NOT NULL,
        SubjectName NVARCHAR(150) NOT NULL,
        SubjectType NVARCHAR(20) NOT NULL DEFAULT N'THEORY', -- THEORY, PRACTICAL, BOTH
        MaxInternalMarks DECIMAL(6,2) NOT NULL DEFAULT 30,
        MaxExternalMarks DECIMAL(6,2) NOT NULL DEFAULT 70,
        MaxPracticalMarks DECIMAL(6,2) NOT NULL DEFAULT 0,
        Credits DECIMAL(4,1) NOT NULL DEFAULT 4,
        SyllabusSummary NVARCHAR(MAX) NULL,
        IsActive BIT NOT NULL DEFAULT 1,
        IsDeleted BIT NOT NULL DEFAULT 0,
        CreatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
    CREATE UNIQUE INDEX UX_Subjects_Code ON dbo.Subjects(CollegeId, SubjectCode) WHERE IsDeleted = 0;
END;

IF OBJECT_ID(N'dbo.StaffSubjectAllocations', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.StaffSubjectAllocations (
        AllocationId INT IDENTITY(1,1) PRIMARY KEY,
        CollegeId INT NOT NULL FOREIGN KEY REFERENCES dbo.Colleges(CollegeId),
        StaffId INT NOT NULL FOREIGN KEY REFERENCES dbo.Staff(StaffId),
        SessionId INT NOT NULL FOREIGN KEY REFERENCES dbo.AcademicSessions(SessionId),
        ClassId INT NOT NULL FOREIGN KEY REFERENCES dbo.Classes(ClassId),
        SectionId INT NULL FOREIGN KEY REFERENCES dbo.Sections(SectionId),
        SubjectId INT NOT NULL FOREIGN KEY REFERENCES dbo.Subjects(SubjectId),
        IsActive BIT NOT NULL DEFAULT 1,
        CreatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
    CREATE INDEX IX_StaffAlloc_Staff ON dbo.StaffSubjectAllocations(CollegeId, StaffId, SessionId) WHERE IsActive = 1;
END;

IF OBJECT_ID(N'dbo.Timetables', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Timetables (
        TimetableId INT IDENTITY(1,1) PRIMARY KEY,
        CollegeId INT NOT NULL FOREIGN KEY REFERENCES dbo.Colleges(CollegeId),
        SessionId INT NOT NULL FOREIGN KEY REFERENCES dbo.AcademicSessions(SessionId),
        ClassId INT NOT NULL FOREIGN KEY REFERENCES dbo.Classes(ClassId),
        SectionId INT NULL FOREIGN KEY REFERENCES dbo.Sections(SectionId),
        SubjectId INT NOT NULL FOREIGN KEY REFERENCES dbo.Subjects(SubjectId),
        StaffId INT NULL FOREIGN KEY REFERENCES dbo.Staff(StaffId),
        DayOfWeek NVARCHAR(15) NOT NULL, -- MONDAY..SUNDAY
        StartTime NVARCHAR(10) NOT NULL, -- HH:mm
        EndTime NVARCHAR(10) NOT NULL,
        RoomNo NVARCHAR(40) NULL,
        IsDeleted BIT NOT NULL DEFAULT 0,
        CreatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
    CREATE INDEX IX_Timetables_Class ON dbo.Timetables(CollegeId, ClassId, SectionId, DayOfWeek) WHERE IsDeleted = 0;
END;

IF OBJECT_ID(N'dbo.AcademicCalendar', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.AcademicCalendar (
        CalendarId INT IDENTITY(1,1) PRIMARY KEY,
        CollegeId INT NOT NULL FOREIGN KEY REFERENCES dbo.Colleges(CollegeId),
        SessionId INT NULL FOREIGN KEY REFERENCES dbo.AcademicSessions(SessionId),
        Title NVARCHAR(200) NOT NULL,
        EventType NVARCHAR(30) NOT NULL DEFAULT N'ACADEMIC', -- ACADEMIC, EXAM, EVENT
        StartDate DATE NOT NULL,
        EndDate DATE NOT NULL,
        Description NVARCHAR(500) NULL,
        IsDeleted BIT NOT NULL DEFAULT 0,
        CreatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
END;

IF OBJECT_ID(N'dbo.Holidays', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Holidays (
        HolidayId INT IDENTITY(1,1) PRIMARY KEY,
        CollegeId INT NOT NULL FOREIGN KEY REFERENCES dbo.Colleges(CollegeId),
        SessionId INT NULL FOREIGN KEY REFERENCES dbo.AcademicSessions(SessionId),
        HolidayName NVARCHAR(150) NOT NULL,
        HolidayDate DATE NOT NULL,
        Description NVARCHAR(300) NULL,
        IsDeleted BIT NOT NULL DEFAULT 0,
        CreatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
END;
