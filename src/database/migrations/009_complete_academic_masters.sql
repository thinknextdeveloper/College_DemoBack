-- 009_complete_academic_masters.sql
-- Complete 33-Master Academic Architecture:
-- Reuses AcademicSessions, Departments, Courses, Classes, Semesters, Sections, Subjects, StaffSubjectAllocations, Timetables.
-- Adds Batches (Special Requirement), Specializations, Curriculums, AcademicRegulations, Shifts,
-- Faculty & Staff Masters, Student Masters, Timetable Masters, Examination Masters,
-- and relational integration FKs across Admissions, Students, Staff, Allocations, Attendance, Assignments, Examinations.

-- =========================================================
-- 1. ACADEMIC STRUCTURE MASTERS (New Tables & Enhancements)
-- =========================================================

IF OBJECT_ID(N'dbo.AcademicRegulations', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.AcademicRegulations (
        RegulationId INT IDENTITY(1,1) PRIMARY KEY,
        CollegeId INT NOT NULL FOREIGN KEY REFERENCES dbo.Colleges(CollegeId),
        RegulationCode NVARCHAR(30) NOT NULL,
        RegulationName NVARCHAR(150) NOT NULL,
        EffectiveFromYear INT NOT NULL DEFAULT 2026,
        EffectiveToYear INT NULL,
        MinAttendancePct DECIMAL(5,2) NOT NULL DEFAULT 75,
        Description NVARCHAR(500) NULL,
        IsActive BIT NOT NULL DEFAULT 1,
        IsDeleted BIT NOT NULL DEFAULT 0,
        CreatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        UpdatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
    CREATE UNIQUE INDEX UX_AcademicRegulations_Code ON dbo.AcademicRegulations(CollegeId, RegulationCode) WHERE IsDeleted = 0;
END;

IF OBJECT_ID(N'dbo.Shifts', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Shifts (
        ShiftId INT IDENTITY(1,1) PRIMARY KEY,
        CollegeId INT NOT NULL FOREIGN KEY REFERENCES dbo.Colleges(CollegeId),
        ShiftCode NVARCHAR(30) NOT NULL,
        ShiftName NVARCHAR(80) NOT NULL,
        StartTime NVARCHAR(10) NOT NULL DEFAULT N'08:00',
        EndTime NVARCHAR(10) NOT NULL DEFAULT N'14:00',
        Description NVARCHAR(300) NULL,
        IsActive BIT NOT NULL DEFAULT 1,
        IsDeleted BIT NOT NULL DEFAULT 0,
        CreatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        UpdatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
    CREATE UNIQUE INDEX UX_Shifts_Code ON dbo.Shifts(CollegeId, ShiftCode) WHERE IsDeleted = 0;
END;

IF OBJECT_ID(N'dbo.Specializations', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Specializations (
        SpecializationId INT IDENTITY(1,1) PRIMARY KEY,
        CollegeId INT NOT NULL FOREIGN KEY REFERENCES dbo.Colleges(CollegeId),
        DepartmentId INT NULL FOREIGN KEY REFERENCES dbo.Departments(DepartmentId),
        CourseId INT NULL FOREIGN KEY REFERENCES dbo.Courses(CourseId),
        SpecializationCode NVARCHAR(30) NOT NULL,
        SpecializationName NVARCHAR(150) NOT NULL,
        Description NVARCHAR(500) NULL,
        IsActive BIT NOT NULL DEFAULT 1,
        IsDeleted BIT NOT NULL DEFAULT 0,
        CreatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        UpdatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
    CREATE UNIQUE INDEX UX_Specializations_Code ON dbo.Specializations(CollegeId, SpecializationCode) WHERE IsDeleted = 0;
END;

IF OBJECT_ID(N'dbo.Batches', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Batches (
        BatchId INT IDENTITY(1,1) PRIMARY KEY,
        CollegeId INT NOT NULL FOREIGN KEY REFERENCES dbo.Colleges(CollegeId),
        BatchName NVARCHAR(100) NOT NULL,
        BatchCode NVARCHAR(40) NOT NULL,
        DepartmentId INT NULL FOREIGN KEY REFERENCES dbo.Departments(DepartmentId),
        CourseId INT NOT NULL FOREIGN KEY REFERENCES dbo.Courses(CourseId),
        SpecializationId INT NULL FOREIGN KEY REFERENCES dbo.Specializations(SpecializationId),
        SessionId INT NOT NULL FOREIGN KEY REFERENCES dbo.AcademicSessions(SessionId),
        StartYear INT NOT NULL,
        EndYear INT NOT NULL,
        ClassId INT NULL FOREIGN KEY REFERENCES dbo.Classes(ClassId),
        RegulationId INT NULL FOREIGN KEY REFERENCES dbo.AcademicRegulations(RegulationId),
        CoordinatorStaffId INT NULL FOREIGN KEY REFERENCES dbo.Staff(StaffId),
        IsActive BIT NOT NULL DEFAULT 1,
        IsDeleted BIT NOT NULL DEFAULT 0,
        CreatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        UpdatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
    CREATE UNIQUE INDEX UX_Batches_Code ON dbo.Batches(CollegeId, BatchCode) WHERE IsDeleted = 0;
    CREATE INDEX IX_Batches_College_Lookup ON dbo.Batches(CollegeId, SessionId, CourseId, DepartmentId) WHERE IsDeleted = 0;
END;

IF OBJECT_ID(N'dbo.Curriculums', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Curriculums (
        CurriculumId INT IDENTITY(1,1) PRIMARY KEY,
        CollegeId INT NOT NULL FOREIGN KEY REFERENCES dbo.Colleges(CollegeId),
        CurriculumCode NVARCHAR(40) NOT NULL,
        Title NVARCHAR(180) NOT NULL,
        CourseId INT NULL FOREIGN KEY REFERENCES dbo.Courses(CourseId),
        SpecializationId INT NULL FOREIGN KEY REFERENCES dbo.Specializations(SpecializationId),
        RegulationId INT NULL FOREIGN KEY REFERENCES dbo.AcademicRegulations(RegulationId),
        SemesterId INT NULL FOREIGN KEY REFERENCES dbo.Semesters(SemesterId),
        SubjectId INT NULL FOREIGN KEY REFERENCES dbo.Subjects(SubjectId),
        AcademicYear NVARCHAR(30) NULL,
        Credits DECIMAL(5,1) NOT NULL DEFAULT 4,
        SyllabusContent NVARCHAR(MAX) NULL,
        IsActive BIT NOT NULL DEFAULT 1,
        IsDeleted BIT NOT NULL DEFAULT 0,
        CreatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        UpdatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
    CREATE UNIQUE INDEX UX_Curriculums_Code ON dbo.Curriculums(CollegeId, CurriculumCode) WHERE IsDeleted = 0;
END;

-- =========================================================
-- 2. FACULTY AND STAFF MASTERS
-- =========================================================

IF OBJECT_ID(N'dbo.Designations', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Designations (
        DesignationId INT IDENTITY(1,1) PRIMARY KEY,
        CollegeId INT NOT NULL FOREIGN KEY REFERENCES dbo.Colleges(CollegeId),
        DesignationCode NVARCHAR(30) NOT NULL,
        DesignationName NVARCHAR(120) NOT NULL,
        HierarchyLevel INT NOT NULL DEFAULT 5,
        Description NVARCHAR(300) NULL,
        IsActive BIT NOT NULL DEFAULT 1,
        IsDeleted BIT NOT NULL DEFAULT 0,
        CreatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        UpdatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
    CREATE UNIQUE INDEX UX_Designations_Code ON dbo.Designations(CollegeId, DesignationCode) WHERE IsDeleted = 0;
END;

IF OBJECT_ID(N'dbo.FacultyTypes', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.FacultyTypes (
        FacultyTypeId INT IDENTITY(1,1) PRIMARY KEY,
        CollegeId INT NOT NULL FOREIGN KEY REFERENCES dbo.Colleges(CollegeId),
        TypeCode NVARCHAR(30) NOT NULL,
        TypeName NVARCHAR(100) NOT NULL,
        Description NVARCHAR(300) NULL,
        IsActive BIT NOT NULL DEFAULT 1,
        IsDeleted BIT NOT NULL DEFAULT 0,
        CreatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        UpdatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
    CREATE UNIQUE INDEX UX_FacultyTypes_Code ON dbo.FacultyTypes(CollegeId, TypeCode) WHERE IsDeleted = 0;
END;

IF OBJECT_ID(N'dbo.FacultyCategories', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.FacultyCategories (
        FacultyCategoryId INT IDENTITY(1,1) PRIMARY KEY,
        CollegeId INT NOT NULL FOREIGN KEY REFERENCES dbo.Colleges(CollegeId),
        CategoryCode NVARCHAR(30) NOT NULL,
        CategoryName NVARCHAR(100) NOT NULL,
        Description NVARCHAR(300) NULL,
        IsActive BIT NOT NULL DEFAULT 1,
        IsDeleted BIT NOT NULL DEFAULT 0,
        CreatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        UpdatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
    CREATE UNIQUE INDEX UX_FacultyCategories_Code ON dbo.FacultyCategories(CollegeId, CategoryCode) WHERE IsDeleted = 0;
END;

IF OBJECT_ID(N'dbo.ClassCoordinators', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.ClassCoordinators (
        CoordinatorId INT IDENTITY(1,1) PRIMARY KEY,
        CollegeId INT NOT NULL FOREIGN KEY REFERENCES dbo.Colleges(CollegeId),
        CoordinatorCode NVARCHAR(40) NOT NULL,
        SessionId INT NOT NULL FOREIGN KEY REFERENCES dbo.AcademicSessions(SessionId),
        DepartmentId INT NULL FOREIGN KEY REFERENCES dbo.Departments(DepartmentId),
        CourseId INT NULL FOREIGN KEY REFERENCES dbo.Courses(CourseId),
        BatchId INT NULL FOREIGN KEY REFERENCES dbo.Batches(BatchId),
        ClassId INT NULL FOREIGN KEY REFERENCES dbo.Classes(ClassId),
        SemesterId INT NULL FOREIGN KEY REFERENCES dbo.Semesters(SemesterId),
        SectionId INT NULL FOREIGN KEY REFERENCES dbo.Sections(SectionId),
        StaffId INT NOT NULL FOREIGN KEY REFERENCES dbo.Staff(StaffId),
        RoleType NVARCHAR(30) NOT NULL DEFAULT N'CLASS_COORDINATOR', -- CLASS_COORDINATOR, SECTION_COORDINATOR
        Remarks NVARCHAR(300) NULL,
        IsActive BIT NOT NULL DEFAULT 1,
        IsDeleted BIT NOT NULL DEFAULT 0,
        CreatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        UpdatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
    CREATE UNIQUE INDEX UX_ClassCoordinators_Code ON dbo.ClassCoordinators(CollegeId, CoordinatorCode) WHERE IsDeleted = 0;
END;

IF OBJECT_ID(N'dbo.HodAssignments', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.HodAssignments (
        HodAssignmentId INT IDENTITY(1,1) PRIMARY KEY,
        CollegeId INT NOT NULL FOREIGN KEY REFERENCES dbo.Colleges(CollegeId),
        AssignmentCode NVARCHAR(40) NOT NULL,
        DepartmentId INT NOT NULL FOREIGN KEY REFERENCES dbo.Departments(DepartmentId),
        StaffId INT NULL FOREIGN KEY REFERENCES dbo.Staff(StaffId),
        UserId INT NOT NULL FOREIGN KEY REFERENCES dbo.Users(UserId),
        SessionId INT NULL FOREIGN KEY REFERENCES dbo.AcademicSessions(SessionId),
        AssignedFrom DATE NOT NULL DEFAULT CAST(SYSUTCDATETIME() AS DATE),
        AssignedTo DATE NULL,
        Remarks NVARCHAR(300) NULL,
        IsActive BIT NOT NULL DEFAULT 1,
        IsDeleted BIT NOT NULL DEFAULT 0,
        CreatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        UpdatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
    CREATE UNIQUE INDEX UX_HodAssignments_Code ON dbo.HodAssignments(CollegeId, AssignmentCode) WHERE IsDeleted = 0;
END;

-- =========================================================
-- 3. STUDENT MASTERS
-- =========================================================

IF OBJECT_ID(N'dbo.AdmissionTypes', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.AdmissionTypes (
        AdmissionTypeId INT IDENTITY(1,1) PRIMARY KEY,
        CollegeId INT NOT NULL FOREIGN KEY REFERENCES dbo.Colleges(CollegeId),
        TypeCode NVARCHAR(30) NOT NULL,
        TypeName NVARCHAR(100) NOT NULL,
        Description NVARCHAR(300) NULL,
        IsActive BIT NOT NULL DEFAULT 1,
        IsDeleted BIT NOT NULL DEFAULT 0,
        CreatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        UpdatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
    CREATE UNIQUE INDEX UX_AdmissionTypes_Code ON dbo.AdmissionTypes(CollegeId, TypeCode) WHERE IsDeleted = 0;
END;

IF OBJECT_ID(N'dbo.StudentCategories', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.StudentCategories (
        StudentCategoryId INT IDENTITY(1,1) PRIMARY KEY,
        CollegeId INT NOT NULL FOREIGN KEY REFERENCES dbo.Colleges(CollegeId),
        CategoryCode NVARCHAR(30) NOT NULL,
        CategoryName NVARCHAR(100) NOT NULL,
        Description NVARCHAR(300) NULL,
        IsActive BIT NOT NULL DEFAULT 1,
        IsDeleted BIT NOT NULL DEFAULT 0,
        CreatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        UpdatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
    CREATE UNIQUE INDEX UX_StudentCategories_Code ON dbo.StudentCategories(CollegeId, CategoryCode) WHERE IsDeleted = 0;
END;

IF OBJECT_ID(N'dbo.StudentStatusMasters', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.StudentStatusMasters (
        StatusMasterId INT IDENTITY(1,1) PRIMARY KEY,
        CollegeId INT NOT NULL FOREIGN KEY REFERENCES dbo.Colleges(CollegeId),
        StatusCode NVARCHAR(30) NOT NULL,
        StatusName NVARCHAR(100) NOT NULL,
        IsSystem BIT NOT NULL DEFAULT 0,
        Description NVARCHAR(300) NULL,
        IsActive BIT NOT NULL DEFAULT 1,
        IsDeleted BIT NOT NULL DEFAULT 0,
        CreatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        UpdatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
    CREATE UNIQUE INDEX UX_StudentStatusMasters_Code ON dbo.StudentStatusMasters(CollegeId, StatusCode) WHERE IsDeleted = 0;
END;

IF OBJECT_ID(N'dbo.DocumentTypes', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.DocumentTypes (
        DocumentTypeId INT IDENTITY(1,1) PRIMARY KEY,
        CollegeId INT NOT NULL FOREIGN KEY REFERENCES dbo.Colleges(CollegeId),
        DocTypeCode NVARCHAR(30) NOT NULL,
        DocTypeName NVARCHAR(120) NOT NULL,
        ApplicableTo NVARCHAR(20) NOT NULL DEFAULT N'STUDENT', -- STUDENT, STAFF, BOTH
        IsMandatory BIT NOT NULL DEFAULT 0,
        Description NVARCHAR(300) NULL,
        IsActive BIT NOT NULL DEFAULT 1,
        IsDeleted BIT NOT NULL DEFAULT 0,
        CreatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        UpdatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
    CREATE UNIQUE INDEX UX_DocumentTypes_Code ON dbo.DocumentTypes(CollegeId, DocTypeCode) WHERE IsDeleted = 0;
END;

IF OBJECT_ID(N'dbo.StudentHouses', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.StudentHouses (
        HouseId INT IDENTITY(1,1) PRIMARY KEY,
        CollegeId INT NOT NULL FOREIGN KEY REFERENCES dbo.Colleges(CollegeId),
        HouseCode NVARCHAR(30) NOT NULL,
        HouseName NVARCHAR(100) NOT NULL,
        ColorHex NVARCHAR(20) NULL,
        Description NVARCHAR(300) NULL,
        IsActive BIT NOT NULL DEFAULT 1,
        IsDeleted BIT NOT NULL DEFAULT 0,
        CreatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        UpdatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
    CREATE UNIQUE INDEX UX_StudentHouses_Code ON dbo.StudentHouses(CollegeId, HouseCode) WHERE IsDeleted = 0;
END;

-- =========================================================
-- 4. TIMETABLE MASTERS
-- =========================================================

IF OBJECT_ID(N'dbo.Buildings', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Buildings (
        BuildingId INT IDENTITY(1,1) PRIMARY KEY,
        CollegeId INT NOT NULL FOREIGN KEY REFERENCES dbo.Colleges(CollegeId),
        BuildingCode NVARCHAR(30) NOT NULL,
        BuildingName NVARCHAR(120) NOT NULL,
        FloorsCount INT NOT NULL DEFAULT 1,
        Description NVARCHAR(300) NULL,
        IsActive BIT NOT NULL DEFAULT 1,
        IsDeleted BIT NOT NULL DEFAULT 0,
        CreatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        UpdatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
    CREATE UNIQUE INDEX UX_Buildings_Code ON dbo.Buildings(CollegeId, BuildingCode) WHERE IsDeleted = 0;
END;

IF OBJECT_ID(N'dbo.Classrooms', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Classrooms (
        ClassroomId INT IDENTITY(1,1) PRIMARY KEY,
        CollegeId INT NOT NULL FOREIGN KEY REFERENCES dbo.Colleges(CollegeId),
        RoomCode NVARCHAR(30) NOT NULL,
        RoomName NVARCHAR(120) NOT NULL,
        BuildingId INT NULL FOREIGN KEY REFERENCES dbo.Buildings(BuildingId),
        FloorNo NVARCHAR(20) NULL,
        Capacity INT NOT NULL DEFAULT 60,
        HasProjector BIT NOT NULL DEFAULT 0,
        IsActive BIT NOT NULL DEFAULT 1,
        IsDeleted BIT NOT NULL DEFAULT 0,
        CreatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        UpdatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
    CREATE UNIQUE INDEX UX_Classrooms_Code ON dbo.Classrooms(CollegeId, RoomCode) WHERE IsDeleted = 0;
END;

IF OBJECT_ID(N'dbo.Laboratories', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Laboratories (
        LabId INT IDENTITY(1,1) PRIMARY KEY,
        CollegeId INT NOT NULL FOREIGN KEY REFERENCES dbo.Colleges(CollegeId),
        LabCode NVARCHAR(30) NOT NULL,
        LabName NVARCHAR(120) NOT NULL,
        DepartmentId INT NULL FOREIGN KEY REFERENCES dbo.Departments(DepartmentId),
        BuildingId INT NULL FOREIGN KEY REFERENCES dbo.Buildings(BuildingId),
        FloorNo NVARCHAR(20) NULL,
        Capacity INT NOT NULL DEFAULT 30,
        EquipmentNotes NVARCHAR(400) NULL,
        IsActive BIT NOT NULL DEFAULT 1,
        IsDeleted BIT NOT NULL DEFAULT 0,
        CreatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        UpdatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
    CREATE UNIQUE INDEX UX_Laboratories_Code ON dbo.Laboratories(CollegeId, LabCode) WHERE IsDeleted = 0;
END;

IF OBJECT_ID(N'dbo.WorkingDays', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.WorkingDays (
        WorkingDayId INT IDENTITY(1,1) PRIMARY KEY,
        CollegeId INT NOT NULL FOREIGN KEY REFERENCES dbo.Colleges(CollegeId),
        DayCode NVARCHAR(20) NOT NULL,
        DayName NVARCHAR(30) NOT NULL,
        DayOrder INT NOT NULL DEFAULT 1,
        IsWorking BIT NOT NULL DEFAULT 1,
        IsActive BIT NOT NULL DEFAULT 1,
        IsDeleted BIT NOT NULL DEFAULT 0,
        CreatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        UpdatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
    CREATE UNIQUE INDEX UX_WorkingDays_Code ON dbo.WorkingDays(CollegeId, DayCode) WHERE IsDeleted = 0;
END;

IF OBJECT_ID(N'dbo.LecturePeriods', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.LecturePeriods (
        PeriodId INT IDENTITY(1,1) PRIMARY KEY,
        CollegeId INT NOT NULL FOREIGN KEY REFERENCES dbo.Colleges(CollegeId),
        PeriodCode NVARCHAR(30) NOT NULL,
        PeriodName NVARCHAR(80) NOT NULL,
        PeriodOrder INT NOT NULL DEFAULT 1,
        DurationMinutes INT NOT NULL DEFAULT 60,
        IsBreak BIT NOT NULL DEFAULT 0,
        IsActive BIT NOT NULL DEFAULT 1,
        IsDeleted BIT NOT NULL DEFAULT 0,
        CreatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        UpdatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
    CREATE UNIQUE INDEX UX_LecturePeriods_Code ON dbo.LecturePeriods(CollegeId, PeriodCode) WHERE IsDeleted = 0;
END;

IF OBJECT_ID(N'dbo.TimeSlots', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.TimeSlots (
        TimeSlotId INT IDENTITY(1,1) PRIMARY KEY,
        CollegeId INT NOT NULL FOREIGN KEY REFERENCES dbo.Colleges(CollegeId),
        SlotCode NVARCHAR(30) NOT NULL,
        SlotLabel NVARCHAR(100) NOT NULL,
        ShiftId INT NULL FOREIGN KEY REFERENCES dbo.Shifts(ShiftId),
        PeriodId INT NULL FOREIGN KEY REFERENCES dbo.LecturePeriods(PeriodId),
        StartTime NVARCHAR(10) NOT NULL,
        EndTime NVARCHAR(10) NOT NULL,
        IsActive BIT NOT NULL DEFAULT 1,
        IsDeleted BIT NOT NULL DEFAULT 0,
        CreatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        UpdatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
    CREATE UNIQUE INDEX UX_TimeSlots_Code ON dbo.TimeSlots(CollegeId, SlotCode) WHERE IsDeleted = 0;
END;

-- =========================================================
-- 5. EXAMINATION MASTERS
-- =========================================================

IF OBJECT_ID(N'dbo.ExamTypeMasters', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.ExamTypeMasters (
        ExamTypeId INT IDENTITY(1,1) PRIMARY KEY,
        CollegeId INT NOT NULL FOREIGN KEY REFERENCES dbo.Colleges(CollegeId),
        ExamTypeCode NVARCHAR(30) NOT NULL,
        ExamTypeName NVARCHAR(100) NOT NULL,
        WeightagePct DECIMAL(5,2) NOT NULL DEFAULT 100,
        Description NVARCHAR(300) NULL,
        IsActive BIT NOT NULL DEFAULT 1,
        IsDeleted BIT NOT NULL DEFAULT 0,
        CreatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        UpdatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
    CREATE UNIQUE INDEX UX_ExamTypeMasters_Code ON dbo.ExamTypeMasters(CollegeId, ExamTypeCode) WHERE IsDeleted = 0;
END;

IF OBJECT_ID(N'dbo.GradingSystems', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.GradingSystems (
        GradingId INT IDENTITY(1,1) PRIMARY KEY,
        CollegeId INT NOT NULL FOREIGN KEY REFERENCES dbo.Colleges(CollegeId),
        SystemName NVARCHAR(100) NOT NULL,
        GradeCode NVARCHAR(20) NOT NULL,
        MinPct DECIMAL(5,2) NOT NULL,
        MaxPct DECIMAL(5,2) NOT NULL,
        GradePoint DECIMAL(4,2) NOT NULL DEFAULT 0,
        Remarks NVARCHAR(200) NULL,
        IsActive BIT NOT NULL DEFAULT 1,
        IsDeleted BIT NOT NULL DEFAULT 0,
        CreatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        UpdatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
    CREATE UNIQUE INDEX UX_GradingSystems_Code ON dbo.GradingSystems(CollegeId, GradeCode) WHERE IsDeleted = 0;
END;

IF OBJECT_ID(N'dbo.MarksDistributions', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.MarksDistributions (
        DistributionId INT IDENTITY(1,1) PRIMARY KEY,
        CollegeId INT NOT NULL FOREIGN KEY REFERENCES dbo.Colleges(CollegeId),
        DistributionCode NVARCHAR(30) NOT NULL,
        DistributionName NVARCHAR(120) NOT NULL,
        SubjectId INT NULL FOREIGN KEY REFERENCES dbo.Subjects(SubjectId),
        ExamTypeId INT NULL FOREIGN KEY REFERENCES dbo.ExamTypeMasters(ExamTypeId),
        InternalMax DECIMAL(6,2) NOT NULL DEFAULT 30,
        ExternalMax DECIMAL(6,2) NOT NULL DEFAULT 70,
        PracticalMax DECIMAL(6,2) NOT NULL DEFAULT 0,
        TotalMax DECIMAL(6,2) NOT NULL DEFAULT 100,
        IsActive BIT NOT NULL DEFAULT 1,
        IsDeleted BIT NOT NULL DEFAULT 0,
        CreatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        UpdatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
    CREATE UNIQUE INDEX UX_MarksDistributions_Code ON dbo.MarksDistributions(CollegeId, DistributionCode) WHERE IsDeleted = 0;
END;

IF OBJECT_ID(N'dbo.ResultRules', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.ResultRules (
        ResultRuleId INT IDENTITY(1,1) PRIMARY KEY,
        CollegeId INT NOT NULL FOREIGN KEY REFERENCES dbo.Colleges(CollegeId),
        RuleCode NVARCHAR(30) NOT NULL,
        RuleName NVARCHAR(120) NOT NULL,
        RegulationId INT NULL FOREIGN KEY REFERENCES dbo.AcademicRegulations(RegulationId),
        CourseId INT NULL FOREIGN KEY REFERENCES dbo.Courses(CourseId),
        CalculationMethod NVARCHAR(40) NOT NULL DEFAULT N'PERCENTAGE_AND_CGPA',
        GraceMarksMax DECIMAL(5,2) NOT NULL DEFAULT 0,
        CarryForwardAllowed BIT NOT NULL DEFAULT 1,
        Description NVARCHAR(400) NULL,
        IsActive BIT NOT NULL DEFAULT 1,
        IsDeleted BIT NOT NULL DEFAULT 0,
        CreatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        UpdatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
    CREATE UNIQUE INDEX UX_ResultRules_Code ON dbo.ResultRules(CollegeId, RuleCode) WHERE IsDeleted = 0;
END;

IF OBJECT_ID(N'dbo.PassingCriteria', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.PassingCriteria (
        PassingCriteriaId INT IDENTITY(1,1) PRIMARY KEY,
        CollegeId INT NOT NULL FOREIGN KEY REFERENCES dbo.Colleges(CollegeId),
        CriteriaCode NVARCHAR(30) NOT NULL,
        CriteriaName NVARCHAR(120) NOT NULL,
        CourseId INT NULL FOREIGN KEY REFERENCES dbo.Courses(CourseId),
        SubjectType NVARCHAR(20) NOT NULL DEFAULT N'ALL',
        MinInternalPct DECIMAL(5,2) NOT NULL DEFAULT 40,
        MinExternalPct DECIMAL(5,2) NOT NULL DEFAULT 40,
        MinPracticalPct DECIMAL(5,2) NOT NULL DEFAULT 40,
        MinAggregatePct DECIMAL(5,2) NOT NULL DEFAULT 40,
        MinAttendancePct DECIMAL(5,2) NOT NULL DEFAULT 75,
        IsActive BIT NOT NULL DEFAULT 1,
        IsDeleted BIT NOT NULL DEFAULT 0,
        CreatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        UpdatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
    CREATE UNIQUE INDEX UX_PassingCriteria_Code ON dbo.PassingCriteria(CollegeId, CriteriaCode) WHERE IsDeleted = 0;
END;

-- =========================================================
-- 6. RELATIONAL INTEGRATION FKs ON EXISTING ERP TABLES
-- =========================================================

-- Classes: SpecializationId, RegulationId, ShiftId
IF COL_LENGTH(N'dbo.Classes', N'SpecializationId') IS NULL
    ALTER TABLE dbo.Classes ADD SpecializationId INT NULL FOREIGN KEY REFERENCES dbo.Specializations(SpecializationId);
IF COL_LENGTH(N'dbo.Classes', N'RegulationId') IS NULL
    ALTER TABLE dbo.Classes ADD RegulationId INT NULL FOREIGN KEY REFERENCES dbo.AcademicRegulations(RegulationId);
IF COL_LENGTH(N'dbo.Classes', N'ShiftId') IS NULL
    ALTER TABLE dbo.Classes ADD ShiftId INT NULL FOREIGN KEY REFERENCES dbo.Shifts(ShiftId);

-- Semesters: BatchId
IF COL_LENGTH(N'dbo.Semesters', N'BatchId') IS NULL
    ALTER TABLE dbo.Semesters ADD BatchId INT NULL FOREIGN KEY REFERENCES dbo.Batches(BatchId);

-- Sections: BatchId
IF COL_LENGTH(N'dbo.Sections', N'BatchId') IS NULL
    ALTER TABLE dbo.Sections ADD BatchId INT NULL FOREIGN KEY REFERENCES dbo.Batches(BatchId);

-- Subjects: SpecializationId, RegulationId
IF COL_LENGTH(N'dbo.Subjects', N'SpecializationId') IS NULL
    ALTER TABLE dbo.Subjects ADD SpecializationId INT NULL FOREIGN KEY REFERENCES dbo.Specializations(SpecializationId);
IF COL_LENGTH(N'dbo.Subjects', N'RegulationId') IS NULL
    ALTER TABLE dbo.Subjects ADD RegulationId INT NULL FOREIGN KEY REFERENCES dbo.AcademicRegulations(RegulationId);

-- Staff: DesignationId, FacultyTypeId, FacultyCategoryId
IF COL_LENGTH(N'dbo.Staff', N'DesignationId') IS NULL
    ALTER TABLE dbo.Staff ADD DesignationId INT NULL FOREIGN KEY REFERENCES dbo.Designations(DesignationId);
IF COL_LENGTH(N'dbo.Staff', N'FacultyTypeId') IS NULL
    ALTER TABLE dbo.Staff ADD FacultyTypeId INT NULL FOREIGN KEY REFERENCES dbo.FacultyTypes(FacultyTypeId);
IF COL_LENGTH(N'dbo.Staff', N'FacultyCategoryId') IS NULL
    ALTER TABLE dbo.Staff ADD FacultyCategoryId INT NULL FOREIGN KEY REFERENCES dbo.FacultyCategories(FacultyCategoryId);

-- StaffSubjectAllocations: DepartmentId, CourseId, BatchId
IF COL_LENGTH(N'dbo.StaffSubjectAllocations', N'DepartmentId') IS NULL
    ALTER TABLE dbo.StaffSubjectAllocations ADD DepartmentId INT NULL FOREIGN KEY REFERENCES dbo.Departments(DepartmentId);
IF COL_LENGTH(N'dbo.StaffSubjectAllocations', N'CourseId') IS NULL
    ALTER TABLE dbo.StaffSubjectAllocations ADD CourseId INT NULL FOREIGN KEY REFERENCES dbo.Courses(CourseId);
IF COL_LENGTH(N'dbo.StaffSubjectAllocations', N'BatchId') IS NULL
    ALTER TABLE dbo.StaffSubjectAllocations ADD BatchId INT NULL FOREIGN KEY REFERENCES dbo.Batches(BatchId);

-- Admissions & Students: BatchId, SpecializationId, AdmissionTypeId, StudentCategoryId, HouseId, ShiftId
IF COL_LENGTH(N'dbo.Admissions', N'BatchId') IS NULL
    ALTER TABLE dbo.Admissions ADD BatchId INT NULL FOREIGN KEY REFERENCES dbo.Batches(BatchId);
IF COL_LENGTH(N'dbo.Admissions', N'SpecializationId') IS NULL
    ALTER TABLE dbo.Admissions ADD SpecializationId INT NULL FOREIGN KEY REFERENCES dbo.Specializations(SpecializationId);
IF COL_LENGTH(N'dbo.Admissions', N'AdmissionTypeId') IS NULL
    ALTER TABLE dbo.Admissions ADD AdmissionTypeId INT NULL FOREIGN KEY REFERENCES dbo.AdmissionTypes(AdmissionTypeId);
IF COL_LENGTH(N'dbo.Admissions', N'StudentCategoryId') IS NULL
    ALTER TABLE dbo.Admissions ADD StudentCategoryId INT NULL FOREIGN KEY REFERENCES dbo.StudentCategories(StudentCategoryId);
IF COL_LENGTH(N'dbo.Admissions', N'HouseId') IS NULL
    ALTER TABLE dbo.Admissions ADD HouseId INT NULL FOREIGN KEY REFERENCES dbo.StudentHouses(HouseId);
IF COL_LENGTH(N'dbo.Admissions', N'ShiftId') IS NULL
    ALTER TABLE dbo.Admissions ADD ShiftId INT NULL FOREIGN KEY REFERENCES dbo.Shifts(ShiftId);

IF COL_LENGTH(N'dbo.Students', N'BatchId') IS NULL
    ALTER TABLE dbo.Students ADD BatchId INT NULL FOREIGN KEY REFERENCES dbo.Batches(BatchId);
IF COL_LENGTH(N'dbo.Students', N'SpecializationId') IS NULL
    ALTER TABLE dbo.Students ADD SpecializationId INT NULL FOREIGN KEY REFERENCES dbo.Specializations(SpecializationId);
IF COL_LENGTH(N'dbo.Students', N'AdmissionTypeId') IS NULL
    ALTER TABLE dbo.Students ADD AdmissionTypeId INT NULL FOREIGN KEY REFERENCES dbo.AdmissionTypes(AdmissionTypeId);
IF COL_LENGTH(N'dbo.Students', N'StudentCategoryId') IS NULL
    ALTER TABLE dbo.Students ADD StudentCategoryId INT NULL FOREIGN KEY REFERENCES dbo.StudentCategories(StudentCategoryId);
IF COL_LENGTH(N'dbo.Students', N'HouseId') IS NULL
    ALTER TABLE dbo.Students ADD HouseId INT NULL FOREIGN KEY REFERENCES dbo.StudentHouses(HouseId);
IF COL_LENGTH(N'dbo.Students', N'ShiftId') IS NULL
    ALTER TABLE dbo.Students ADD ShiftId INT NULL FOREIGN KEY REFERENCES dbo.Shifts(ShiftId);

-- Timetables: BatchId, WorkingDayId, TimeSlotId, ClassroomId, LabId
IF COL_LENGTH(N'dbo.Timetables', N'BatchId') IS NULL
    ALTER TABLE dbo.Timetables ADD BatchId INT NULL FOREIGN KEY REFERENCES dbo.Batches(BatchId);
IF COL_LENGTH(N'dbo.Timetables', N'WorkingDayId') IS NULL
    ALTER TABLE dbo.Timetables ADD WorkingDayId INT NULL FOREIGN KEY REFERENCES dbo.WorkingDays(WorkingDayId);
IF COL_LENGTH(N'dbo.Timetables', N'TimeSlotId') IS NULL
    ALTER TABLE dbo.Timetables ADD TimeSlotId INT NULL FOREIGN KEY REFERENCES dbo.TimeSlots(TimeSlotId);
IF COL_LENGTH(N'dbo.Timetables', N'ClassroomId') IS NULL
    ALTER TABLE dbo.Timetables ADD ClassroomId INT NULL FOREIGN KEY REFERENCES dbo.Classrooms(ClassroomId);
IF COL_LENGTH(N'dbo.Timetables', N'LabId') IS NULL
    ALTER TABLE dbo.Timetables ADD LabId INT NULL FOREIGN KEY REFERENCES dbo.Laboratories(LabId);

-- Attendance, Assignments, Examinations: BatchId / ExamTypeId / GradingId / PassingCriteriaId
IF COL_LENGTH(N'dbo.Attendance', N'BatchId') IS NULL
    ALTER TABLE dbo.Attendance ADD BatchId INT NULL FOREIGN KEY REFERENCES dbo.Batches(BatchId);
IF COL_LENGTH(N'dbo.Assignments', N'BatchId') IS NULL
    ALTER TABLE dbo.Assignments ADD BatchId INT NULL FOREIGN KEY REFERENCES dbo.Batches(BatchId);
IF COL_LENGTH(N'dbo.Examinations', N'BatchId') IS NULL
    ALTER TABLE dbo.Examinations ADD BatchId INT NULL FOREIGN KEY REFERENCES dbo.Batches(BatchId);
IF COL_LENGTH(N'dbo.Examinations', N'ExamTypeId') IS NULL
    ALTER TABLE dbo.Examinations ADD ExamTypeId INT NULL FOREIGN KEY REFERENCES dbo.ExamTypeMasters(ExamTypeId);
IF COL_LENGTH(N'dbo.Examinations', N'GradingId') IS NULL
    ALTER TABLE dbo.Examinations ADD GradingId INT NULL FOREIGN KEY REFERENCES dbo.GradingSystems(GradingId);
IF COL_LENGTH(N'dbo.Examinations', N'PassingCriteriaId') IS NULL
    ALTER TABLE dbo.Examinations ADD PassingCriteriaId INT NULL FOREIGN KEY REFERENCES dbo.PassingCriteria(PassingCriteriaId);

-- Lookup Indexes
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_Students_BatchId' AND object_id = OBJECT_ID(N'dbo.Students'))
    EXEC(N'CREATE INDEX IX_Students_BatchId ON dbo.Students(CollegeId, BatchId, SessionId) WHERE IsDeleted = 0;');
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_Allocations_BatchId' AND object_id = OBJECT_ID(N'dbo.StaffSubjectAllocations'))
    EXEC(N'CREATE INDEX IX_Allocations_BatchId ON dbo.StaffSubjectAllocations(CollegeId, BatchId, ClassId, SemesterId) WHERE IsActive = 1;');
