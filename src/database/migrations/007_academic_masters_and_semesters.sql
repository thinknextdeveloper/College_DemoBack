-- 007_academic_masters_and_semesters.sql
-- Add Description to Departments, ClassCode/DepartmentId to Classes, new Semesters table,
-- ClassId/SemesterId/MaxMarks/PassingMarks to Subjects, and SemesterId integration FKs.

IF COL_LENGTH(N'dbo.Departments', N'Description') IS NULL
BEGIN
    ALTER TABLE dbo.Departments ADD Description NVARCHAR(500) NULL;
END;

IF COL_LENGTH(N'dbo.Classes', N'ClassCode') IS NULL
BEGIN
    ALTER TABLE dbo.Classes ADD ClassCode NVARCHAR(30) NULL;
END;

IF COL_LENGTH(N'dbo.Classes', N'DepartmentId') IS NULL
BEGIN
    ALTER TABLE dbo.Classes ADD DepartmentId INT NULL FOREIGN KEY REFERENCES dbo.Departments(DepartmentId);
END;

-- Allow Class creation linked to Department+Session even when CourseId is optional
IF EXISTS (
    SELECT 1 FROM sys.columns
    WHERE object_id = OBJECT_ID(N'dbo.Classes') AND name = N'CourseId' AND is_nullable = 0
)
BEGIN
    ALTER TABLE dbo.Classes ALTER COLUMN CourseId INT NULL;
END;

IF EXISTS (
    SELECT 1 FROM sys.columns
    WHERE object_id = OBJECT_ID(N'dbo.Classes') AND name = N'SemesterOrYear' AND is_nullable = 0
)
BEGIN
    ALTER TABLE dbo.Classes ALTER COLUMN SemesterOrYear NVARCHAR(40) NULL;
END;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_Classes_Code' AND object_id = OBJECT_ID(N'dbo.Classes'))
BEGIN
    EXEC(N'CREATE UNIQUE INDEX UX_Classes_Code ON dbo.Classes(CollegeId, ClassCode) WHERE ClassCode IS NOT NULL AND IsDeleted = 0;');
END;

IF OBJECT_ID(N'dbo.Semesters', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Semesters (
        SemesterId INT IDENTITY(1,1) PRIMARY KEY,
        CollegeId INT NOT NULL FOREIGN KEY REFERENCES dbo.Colleges(CollegeId),
        SemesterName NVARCHAR(100) NOT NULL,
        SemesterNumber INT NULL,
        SemesterCode NVARCHAR(30) NOT NULL,
        CourseId INT NULL FOREIGN KEY REFERENCES dbo.Courses(CourseId),
        ClassId INT NULL FOREIGN KEY REFERENCES dbo.Classes(ClassId),
        SessionId INT NOT NULL FOREIGN KEY REFERENCES dbo.AcademicSessions(SessionId),
        StartDate DATE NULL,
        EndDate DATE NULL,
        IsActive BIT NOT NULL DEFAULT 1,
        IsDeleted BIT NOT NULL DEFAULT 0,
        CreatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        UpdatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
    CREATE UNIQUE INDEX UX_Semesters_Code ON dbo.Semesters(CollegeId, SemesterCode) WHERE IsDeleted = 0;
    CREATE INDEX IX_Semesters_College_Lookup ON dbo.Semesters(CollegeId, SessionId, ClassId, CourseId) WHERE IsDeleted = 0;
END;

IF COL_LENGTH(N'dbo.Subjects', N'ClassId') IS NULL
BEGIN
    ALTER TABLE dbo.Subjects ADD ClassId INT NULL FOREIGN KEY REFERENCES dbo.Classes(ClassId);
END;

IF COL_LENGTH(N'dbo.Subjects', N'SemesterId') IS NULL
BEGIN
    ALTER TABLE dbo.Subjects ADD SemesterId INT NULL FOREIGN KEY REFERENCES dbo.Semesters(SemesterId);
END;

IF COL_LENGTH(N'dbo.Subjects', N'MaxMarks') IS NULL
BEGIN
    ALTER TABLE dbo.Subjects ADD MaxMarks DECIMAL(6,2) NOT NULL DEFAULT 100;
END;

IF COL_LENGTH(N'dbo.Subjects', N'PassingMarks') IS NULL
BEGIN
    ALTER TABLE dbo.Subjects ADD PassingMarks DECIMAL(6,2) NOT NULL DEFAULT 40;
END;

IF EXISTS (
    SELECT 1 FROM sys.columns
    WHERE object_id = OBJECT_ID(N'dbo.Subjects') AND name = N'CourseId' AND is_nullable = 0
)
BEGIN
    ALTER TABLE dbo.Subjects ALTER COLUMN CourseId INT NULL;
END;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_Subjects_Lookup' AND object_id = OBJECT_ID(N'dbo.Subjects'))
BEGIN
    EXEC(N'CREATE INDEX IX_Subjects_Lookup ON dbo.Subjects(CollegeId, DepartmentId, ClassId, SemesterId) WHERE IsDeleted = 0;');
END;

-- Integration FKs for SemesterId across ERP modules
IF COL_LENGTH(N'dbo.Admissions', N'SemesterId') IS NULL
BEGIN
    ALTER TABLE dbo.Admissions ADD SemesterId INT NULL FOREIGN KEY REFERENCES dbo.Semesters(SemesterId);
END;

IF COL_LENGTH(N'dbo.Students', N'SemesterId') IS NULL
BEGIN
    ALTER TABLE dbo.Students ADD SemesterId INT NULL FOREIGN KEY REFERENCES dbo.Semesters(SemesterId);
END;

IF COL_LENGTH(N'dbo.StaffSubjectAllocations', N'SemesterId') IS NULL
BEGIN
    ALTER TABLE dbo.StaffSubjectAllocations ADD SemesterId INT NULL FOREIGN KEY REFERENCES dbo.Semesters(SemesterId);
END;

IF COL_LENGTH(N'dbo.Timetables', N'SemesterId') IS NULL
BEGIN
    ALTER TABLE dbo.Timetables ADD SemesterId INT NULL FOREIGN KEY REFERENCES dbo.Semesters(SemesterId);
END;

IF COL_LENGTH(N'dbo.Assignments', N'SemesterId') IS NULL
BEGIN
    ALTER TABLE dbo.Assignments ADD SemesterId INT NULL FOREIGN KEY REFERENCES dbo.Semesters(SemesterId);
END;

IF COL_LENGTH(N'dbo.Examinations', N'SemesterId') IS NULL
BEGIN
    ALTER TABLE dbo.Examinations ADD SemesterId INT NULL FOREIGN KEY REFERENCES dbo.Semesters(SemesterId);
END;
