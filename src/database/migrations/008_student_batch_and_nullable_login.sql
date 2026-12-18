-- 008_student_batch_and_nullable_login.sql
-- Support AdmissionBatch on Admissions & Students, make Students.UserId nullable for batch-imported/unprovisioned students,
-- and optimize indexes for bulk student login management and student assignment eligibility filtering.

IF COL_LENGTH(N'dbo.Admissions', N'AdmissionBatch') IS NULL
BEGIN
    ALTER TABLE dbo.Admissions ADD AdmissionBatch NVARCHAR(50) NULL;
END;

IF COL_LENGTH(N'dbo.Students', N'AdmissionBatch') IS NULL
BEGIN
    ALTER TABLE dbo.Students ADD AdmissionBatch NVARCHAR(50) NULL;
END;

-- Make Students.UserId nullable while preserving uniqueness for non-null active student logins
IF EXISTS (
    SELECT 1
    FROM sys.columns
    WHERE object_id = OBJECT_ID(N'dbo.Students')
      AND name = N'UserId'
      AND is_nullable = 0
)
BEGIN
    IF EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_Students_User' AND object_id = OBJECT_ID(N'dbo.Students'))
    BEGIN
        DROP INDEX UX_Students_User ON dbo.Students;
    END;

    ALTER TABLE dbo.Students ALTER COLUMN UserId INT NULL;
END;

IF EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE name = N'UX_Students_User'
      AND object_id = OBJECT_ID(N'dbo.Students')
      AND filter_definition NOT LIKE N'%UserId IS NOT NULL%'
)
BEGIN
    DROP INDEX UX_Students_User ON dbo.Students;
END;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_Students_User' AND object_id = OBJECT_ID(N'dbo.Students'))
BEGIN
    EXEC(N'CREATE UNIQUE INDEX UX_Students_User ON dbo.Students(UserId) WHERE UserId IS NOT NULL AND IsDeleted = 0;');
END;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_Students_Login_Lookup' AND object_id = OBJECT_ID(N'dbo.Students'))
BEGIN
    EXEC(N'CREATE INDEX IX_Students_Login_Lookup ON dbo.Students(CollegeId, SessionId, CourseId, ClassId, Status) INCLUDE (DepartmentId, SemesterId, SectionId, AdmissionBatch, UserId, AdmissionNo, RollNo, StudentName) WHERE IsDeleted = 0;');
END;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_Assignments_Eligibility' AND object_id = OBJECT_ID(N'dbo.Assignments'))
BEGIN
    EXEC(N'CREATE INDEX IX_Assignments_Eligibility ON dbo.Assignments(CollegeId, SessionId, ClassId, DueDate) INCLUDE (SemesterId, SectionId, TargetStudentId, SubjectId) WHERE IsDeleted = 0;');
END;
