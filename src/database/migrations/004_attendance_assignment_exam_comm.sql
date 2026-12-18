-- 004_attendance_assignment_exam_comm.sql
-- Attendance, Assignments, Examinations, Communication, Leaves & Approvals

IF OBJECT_ID(N'dbo.Attendance', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Attendance (
        AttendanceId BIGINT IDENTITY(1,1) PRIMARY KEY,
        CollegeId INT NOT NULL FOREIGN KEY REFERENCES dbo.Colleges(CollegeId),
        AttendanceType NVARCHAR(15) NOT NULL, -- STUDENT, STAFF
        SessionId INT NULL FOREIGN KEY REFERENCES dbo.AcademicSessions(SessionId),
        ClassId INT NULL FOREIGN KEY REFERENCES dbo.Classes(ClassId),
        SectionId INT NULL FOREIGN KEY REFERENCES dbo.Sections(SectionId),
        SubjectId INT NULL FOREIGN KEY REFERENCES dbo.Subjects(SubjectId),
        StudentId INT NULL FOREIGN KEY REFERENCES dbo.Students(StudentId),
        StaffId INT NULL FOREIGN KEY REFERENCES dbo.Staff(StaffId),
        AttendanceDate DATE NOT NULL,
        Status NVARCHAR(15) NOT NULL, -- PRESENT, ABSENT, LEAVE
        Remarks NVARCHAR(300) NULL,
        MarkedByUserId INT NOT NULL,
        IsDeleted BIT NOT NULL DEFAULT 0,
        CreatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        UpdatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
    CREATE INDEX IX_Attendance_Student_Date ON dbo.Attendance(CollegeId, AttendanceType, AttendanceDate, StudentId) WHERE IsDeleted = 0;
    CREATE INDEX IX_Attendance_Staff_Date ON dbo.Attendance(CollegeId, AttendanceType, AttendanceDate, StaffId) WHERE IsDeleted = 0;
END;

IF OBJECT_ID(N'dbo.AttendanceCorrectionRequests', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.AttendanceCorrectionRequests (
        CorrectionId INT IDENTITY(1,1) PRIMARY KEY,
        CollegeId INT NOT NULL FOREIGN KEY REFERENCES dbo.Colleges(CollegeId),
        AttendanceId BIGINT NOT NULL FOREIGN KEY REFERENCES dbo.Attendance(AttendanceId),
        RequestedStatus NVARCHAR(15) NOT NULL,
        Reason NVARCHAR(400) NOT NULL,
        RequestedByUserId INT NOT NULL,
        ApprovalStatus NVARCHAR(20) NOT NULL DEFAULT N'PENDING',
        ReviewedByUserId INT NULL,
        ReviewedAt DATETIME2 NULL,
        CreatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
END;

IF OBJECT_ID(N'dbo.Assignments', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Assignments (
        AssignmentId INT IDENTITY(1,1) PRIMARY KEY,
        CollegeId INT NOT NULL FOREIGN KEY REFERENCES dbo.Colleges(CollegeId),
        SessionId INT NOT NULL FOREIGN KEY REFERENCES dbo.AcademicSessions(SessionId),
        ClassId INT NOT NULL FOREIGN KEY REFERENCES dbo.Classes(ClassId),
        SectionId INT NULL FOREIGN KEY REFERENCES dbo.Sections(SectionId),
        SubjectId INT NOT NULL FOREIGN KEY REFERENCES dbo.Subjects(SubjectId),
        TargetStudentId INT NULL FOREIGN KEY REFERENCES dbo.Students(StudentId),
        StaffId INT NULL FOREIGN KEY REFERENCES dbo.Staff(StaffId),
        Title NVARCHAR(200) NOT NULL,
        Description NVARCHAR(MAX) NULL,
        AttachmentFileId INT NULL FOREIGN KEY REFERENCES dbo.FileAttachments(FileId),
        StartDate DATE NOT NULL,
        DueDate DATETIME2 NOT NULL,
        MaxMarks DECIMAL(6,2) NOT NULL DEFAULT 10,
        IsDeleted BIT NOT NULL DEFAULT 0,
        CreatedBy INT NOT NULL,
        CreatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        UpdatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
    CREATE INDEX IX_Assignments_Class ON dbo.Assignments(CollegeId, ClassId, SectionId, DueDate) WHERE IsDeleted = 0;
END;

IF OBJECT_ID(N'dbo.AssignmentSubmissions', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.AssignmentSubmissions (
        SubmissionId INT IDENTITY(1,1) PRIMARY KEY,
        CollegeId INT NOT NULL FOREIGN KEY REFERENCES dbo.Colleges(CollegeId),
        AssignmentId INT NOT NULL FOREIGN KEY REFERENCES dbo.Assignments(AssignmentId),
        StudentId INT NOT NULL FOREIGN KEY REFERENCES dbo.Students(StudentId),
        SubmissionText NVARCHAR(MAX) NULL,
        AttachmentFileId INT NULL FOREIGN KEY REFERENCES dbo.FileAttachments(FileId),
        SubmittedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        IsLate BIT NOT NULL DEFAULT 0,
        MarksObtained DECIMAL(6,2) NULL,
        Grade NVARCHAR(15) NULL,
        TeacherFeedback NVARCHAR(500) NULL,
        CheckedByUserId INT NULL,
        CheckedAt DATETIME2 NULL,
        Status NVARCHAR(20) NOT NULL DEFAULT N'SUBMITTED', -- SUBMITTED, CHECKED
        CONSTRAINT UQ_Assignment_Submission UNIQUE (AssignmentId, StudentId)
    );
END;

IF OBJECT_ID(N'dbo.Examinations', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Examinations (
        ExaminationId INT IDENTITY(1,1) PRIMARY KEY,
        CollegeId INT NOT NULL FOREIGN KEY REFERENCES dbo.Colleges(CollegeId),
        SessionId INT NOT NULL FOREIGN KEY REFERENCES dbo.AcademicSessions(SessionId),
        ClassId INT NOT NULL FOREIGN KEY REFERENCES dbo.Classes(ClassId),
        SubjectId INT NOT NULL FOREIGN KEY REFERENCES dbo.Subjects(SubjectId),
        ExamName NVARCHAR(150) NOT NULL,
        ExamType NVARCHAR(20) NOT NULL, -- INTERNAL, EXTERNAL, PRACTICAL
        ExamDate DATE NOT NULL,
        MaxMarks DECIMAL(6,2) NOT NULL,
        PassingMarks DECIMAL(6,2) NOT NULL,
        Status NVARCHAR(20) NOT NULL DEFAULT N'SCHEDULED', -- SCHEDULED, COMPLETED, PUBLISHED
        IsDeleted BIT NOT NULL DEFAULT 0,
        CreatedBy INT NOT NULL,
        CreatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
    CREATE INDEX IX_Examinations_College ON dbo.Examinations(CollegeId, SessionId, ClassId) WHERE IsDeleted = 0;
END;

IF OBJECT_ID(N'dbo.ExamMarks', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.ExamMarks (
        ExamMarkId INT IDENTITY(1,1) PRIMARY KEY,
        CollegeId INT NOT NULL FOREIGN KEY REFERENCES dbo.Colleges(CollegeId),
        ExaminationId INT NOT NULL FOREIGN KEY REFERENCES dbo.Examinations(ExaminationId),
        StudentId INT NOT NULL FOREIGN KEY REFERENCES dbo.Students(StudentId),
        MarksObtained DECIMAL(6,2) NULL,
        Grade NVARCHAR(15) NULL,
        IsAbsent BIT NOT NULL DEFAULT 0,
        Remarks NVARCHAR(300) NULL,
        EnteredByUserId INT NOT NULL,
        UpdatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        CONSTRAINT UQ_ExamMarks_Exam_Student UNIQUE (ExaminationId, StudentId)
    );
END;

IF OBJECT_ID(N'dbo.RevaluationRequests', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.RevaluationRequests (
        RevaluationId INT IDENTITY(1,1) PRIMARY KEY,
        CollegeId INT NOT NULL FOREIGN KEY REFERENCES dbo.Colleges(CollegeId),
        ExamMarkId INT NOT NULL FOREIGN KEY REFERENCES dbo.ExamMarks(ExamMarkId),
        StudentId INT NOT NULL FOREIGN KEY REFERENCES dbo.Students(StudentId),
        Reason NVARCHAR(500) NOT NULL,
        Status NVARCHAR(20) NOT NULL DEFAULT N'PENDING',
        UpdatedMarks DECIMAL(6,2) NULL,
        ReviewedByUserId INT NULL,
        ReviewedAt DATETIME2 NULL,
        CreatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
END;

IF OBJECT_ID(N'dbo.Notices', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Notices (
        NoticeId INT IDENTITY(1,1) PRIMARY KEY,
        CollegeId INT NULL FOREIGN KEY REFERENCES dbo.Colleges(CollegeId), -- NULL = global announcement
        TargetAudience NVARCHAR(20) NOT NULL DEFAULT N'ALL', -- ALL, STAFF, STUDENT, CLASS
        ClassId INT NULL FOREIGN KEY REFERENCES dbo.Classes(ClassId),
        Title NVARCHAR(200) NOT NULL,
        Content NVARCHAR(MAX) NOT NULL,
        AttachmentFileId INT NULL FOREIGN KEY REFERENCES dbo.FileAttachments(FileId),
        PublishDate DATE NOT NULL DEFAULT CAST(SYSUTCDATETIME() AS DATE),
        ExpiryDate DATE NULL,
        CreatedBy INT NOT NULL,
        IsDeleted BIT NOT NULL DEFAULT 0,
        CreatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
END;

IF OBJECT_ID(N'dbo.Notifications', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Notifications (
        NotificationId BIGINT IDENTITY(1,1) PRIMARY KEY,
        CollegeId INT NULL FOREIGN KEY REFERENCES dbo.Colleges(CollegeId),
        UserId INT NOT NULL FOREIGN KEY REFERENCES dbo.Users(UserId),
        Channel NVARCHAR(20) NOT NULL DEFAULT N'IN_APP', -- IN_APP, EMAIL, SMS, WHATSAPP, PUSH
        Title NVARCHAR(200) NOT NULL,
        Message NVARCHAR(1000) NOT NULL,
        RelatedEntityType NVARCHAR(50) NULL,
        RelatedEntityId INT NULL,
        IsRead BIT NOT NULL DEFAULT 0,
        DeliveryStatus NVARCHAR(20) NOT NULL DEFAULT N'SENT',
        CreatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
    CREATE INDEX IX_Notifications_User ON dbo.Notifications(UserId, IsRead, CreatedAt DESC);
END;

IF OBJECT_ID(N'dbo.LeaveApplications', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.LeaveApplications (
        LeaveId INT IDENTITY(1,1) PRIMARY KEY,
        CollegeId INT NOT NULL FOREIGN KEY REFERENCES dbo.Colleges(CollegeId),
        ApplicantType NVARCHAR(15) NOT NULL, -- STAFF, STUDENT
        UserId INT NOT NULL FOREIGN KEY REFERENCES dbo.Users(UserId),
        StaffId INT NULL FOREIGN KEY REFERENCES dbo.Staff(StaffId),
        StudentId INT NULL FOREIGN KEY REFERENCES dbo.Students(StudentId),
        FromDate DATE NOT NULL,
        ToDate DATE NOT NULL,
        Reason NVARCHAR(500) NOT NULL,
        ApprovalStatus NVARCHAR(20) NOT NULL DEFAULT N'PENDING',
        ReviewedByUserId INT NULL,
        ReviewedAt DATETIME2 NULL,
        ReviewRemarks NVARCHAR(300) NULL,
        IsDeleted BIT NOT NULL DEFAULT 0,
        CreatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
END;

IF OBJECT_ID(N'dbo.ApprovalWorkflows', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.ApprovalWorkflows (
        WorkflowId INT IDENTITY(1,1) PRIMARY KEY,
        CollegeId INT NOT NULL FOREIGN KEY REFERENCES dbo.Colleges(CollegeId),
        EntityType NVARCHAR(50) NOT NULL,
        EntityId INT NOT NULL,
        StepOrder INT NOT NULL DEFAULT 1,
        ApproverRoleId INT NULL FOREIGN KEY REFERENCES dbo.Roles(RoleId),
        AssignedApproverUserId INT NULL FOREIGN KEY REFERENCES dbo.Users(UserId),
        Status NVARCHAR(20) NOT NULL DEFAULT N'PENDING',
        Remarks NVARCHAR(400) NULL,
        ActedByUserId INT NULL,
        ActedAt DATETIME2 NULL,
        CreatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
    CREATE INDEX IX_ApprovalWorkflows_Entity ON dbo.ApprovalWorkflows(CollegeId, EntityType, EntityId);
END;
