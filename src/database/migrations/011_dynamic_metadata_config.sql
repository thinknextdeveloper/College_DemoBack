/*
  011_dynamic_metadata_config.sql
  Additive, non-destructive metadata tables to eliminate hardcoded UI configs:
  - dbo.MasterCategories (5 academic master categories)
  - dbo.MasterDefinitions (37 academic masters: 28 registry defs + 5 custom + 4 operational)
  - dbo.ReportDefinitions (12 report types, filters, export flags)
  - dbo.LookupOptions (centralized dropdown/enum options with optional CollegeId override)
  - dbo.DashboardWidgets (database-driven KPI card definitions & ordering per panel)
*/

IF OBJECT_ID(N'dbo.MasterCategories', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.MasterCategories (
    CategoryId INT IDENTITY(1,1) PRIMARY KEY,
    CategoryKey NVARCHAR(60) NOT NULL UNIQUE,
    Label NVARCHAR(120) NOT NULL,
    ModuleCode NVARCHAR(50) NULL,
    DisplayOrder INT NOT NULL DEFAULT 0,
    IsActive BIT NOT NULL DEFAULT 1,
    UpdatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
  );
END;

IF OBJECT_ID(N'dbo.MasterDefinitions', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.MasterDefinitions (
    MasterId INT IDENTITY(1,1) PRIMARY KEY,
    MasterKey NVARCHAR(60) NOT NULL UNIQUE,
    CategoryKey NVARCHAR(60) NOT NULL,
    Label NVARCHAR(120) NOT NULL,
    PluralLabel NVARCHAR(150) NOT NULL,
    Endpoint NVARCHAR(200) NOT NULL,
    LookupUrl NVARCHAR(220) NULL,
    PkField NVARCHAR(60) NOT NULL,
    RenderMode NVARCHAR(20) NOT NULL DEFAULT N'REGISTRY',
    ExportEnabled BIT NOT NULL DEFAULT 0,
    ImportEnabled BIT NOT NULL DEFAULT 0,
    SearchKeysJson NVARCHAR(MAX) NULL,
    FiltersJson NVARCHAR(MAX) NULL,
    ColumnsJson NVARCHAR(MAX) NULL,
    FieldsJson NVARCHAR(MAX) NULL,
    DisplayOrder INT NOT NULL DEFAULT 0,
    IsActive BIT NOT NULL DEFAULT 1,
    RequiredPermission NVARCHAR(100) NULL DEFAULT N'ACADEMIC.VIEW',
    UpdatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
    CONSTRAINT FK_MasterDefinitions_Category FOREIGN KEY (CategoryKey) REFERENCES dbo.MasterCategories(CategoryKey)
  );
END;

IF OBJECT_ID(N'dbo.ReportDefinitions', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.ReportDefinitions (
    ReportId INT IDENTITY(1,1) PRIMARY KEY,
    ReportKey NVARCHAR(60) NOT NULL UNIQUE,
    Title NVARCHAR(150) NOT NULL,
    Scope NVARCHAR(20) NOT NULL DEFAULT N'BOTH',
    FiltersJson NVARCHAR(MAX) NULL,
    ExportExcelEnabled BIT NOT NULL DEFAULT 1,
    ExportPdfEnabled BIT NOT NULL DEFAULT 1,
    RequiredPermission NVARCHAR(100) NULL DEFAULT N'REPORTS.VIEW',
    DisplayOrder INT NOT NULL DEFAULT 0,
    IsActive BIT NOT NULL DEFAULT 1,
    UpdatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
  );
END;

IF OBJECT_ID(N'dbo.LookupOptions', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.LookupOptions (
    OptionId INT IDENTITY(1,1) PRIMARY KEY,
    LookupType NVARCHAR(60) NOT NULL,
    OptionValue NVARCHAR(80) NOT NULL,
    OptionLabel NVARCHAR(150) NOT NULL,
    DisplayOrder INT NOT NULL DEFAULT 0,
    IsActive BIT NOT NULL DEFAULT 1,
    CollegeId INT NULL,
    UpdatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
    CONSTRAINT FK_LookupOptions_College FOREIGN KEY (CollegeId) REFERENCES dbo.Colleges(CollegeId)
  );
  CREATE UNIQUE INDEX UX_LookupOptions_Global ON dbo.LookupOptions (LookupType, OptionValue) WHERE CollegeId IS NULL;
END;

IF OBJECT_ID(N'dbo.DashboardWidgets', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.DashboardWidgets (
    WidgetId INT IDENTITY(1,1) PRIMARY KEY,
    PanelKey NVARCHAR(40) NOT NULL,
    WidgetKey NVARCHAR(80) NOT NULL,
    Title NVARCHAR(120) NOT NULL,
    MetricKey NVARCHAR(80) NOT NULL,
    Icon NVARCHAR(60) NOT NULL DEFAULT N'Activity',
    AccentClass NVARCHAR(120) NULL,
    DisplayOrder INT NOT NULL DEFAULT 0,
    IsVisible BIT NOT NULL DEFAULT 1,
    IsActive BIT NOT NULL DEFAULT 1,
    CollegeId INT NULL,
    RequiredPermission NVARCHAR(100) NULL,
    UpdatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
    CONSTRAINT FK_DashboardWidgets_College FOREIGN KEY (CollegeId) REFERENCES dbo.Colleges(CollegeId)
  );
  CREATE UNIQUE INDEX UX_DashboardWidgets_Global ON dbo.DashboardWidgets (PanelKey, WidgetKey) WHERE CollegeId IS NULL;
END;


IF NOT EXISTS (SELECT 1 FROM dbo.MasterCategories WHERE CategoryKey = N'ACADEMIC_STRUCTURE')
  INSERT INTO dbo.MasterCategories (CategoryKey, Label, ModuleCode, DisplayOrder, IsActive)
  VALUES (N'ACADEMIC_STRUCTURE', N'Academic Structure', N'ACADEMIC', 10, 1);

IF NOT EXISTS (SELECT 1 FROM dbo.MasterCategories WHERE CategoryKey = N'FACULTY_STAFF')
  INSERT INTO dbo.MasterCategories (CategoryKey, Label, ModuleCode, DisplayOrder, IsActive)
  VALUES (N'FACULTY_STAFF', N'Faculty & Staff', N'ACADEMIC', 20, 1);

IF NOT EXISTS (SELECT 1 FROM dbo.MasterCategories WHERE CategoryKey = N'STUDENT')
  INSERT INTO dbo.MasterCategories (CategoryKey, Label, ModuleCode, DisplayOrder, IsActive)
  VALUES (N'STUDENT', N'Student Masters', N'ACADEMIC', 30, 1);

IF NOT EXISTS (SELECT 1 FROM dbo.MasterCategories WHERE CategoryKey = N'TIMETABLE')
  INSERT INTO dbo.MasterCategories (CategoryKey, Label, ModuleCode, DisplayOrder, IsActive)
  VALUES (N'TIMETABLE', N'Timetable & Infrastructure', N'ACADEMIC', 40, 1);

IF NOT EXISTS (SELECT 1 FROM dbo.MasterCategories WHERE CategoryKey = N'EXAMINATION')
  INSERT INTO dbo.MasterCategories (CategoryKey, Label, ModuleCode, DisplayOrder, IsActive)
  VALUES (N'EXAMINATION', N'Examination Masters', N'ACADEMIC', 50, 1);

IF NOT EXISTS (SELECT 1 FROM dbo.MasterDefinitions WHERE MasterKey = N'sessions')
  INSERT INTO dbo.MasterDefinitions (
    MasterKey, CategoryKey, Label, PluralLabel, Endpoint, LookupUrl, PkField, RenderMode,
    ExportEnabled, ImportEnabled, SearchKeysJson, FiltersJson, ColumnsJson, FieldsJson,
    DisplayOrder, IsActive, RequiredPermission
  )
  VALUES (
    N'sessions', N'ACADEMIC_STRUCTURE', N'Academic Sessions', N'Academic Sessions',
    N'/college/academic/sessions', N'/college/academic/sessions', N'SessionId', N'CUSTOM',
    1, 0,
    NULL, NULL,
    NULL, NULL,
    10, 1, N'ACADEMIC.VIEW'
  );

IF NOT EXISTS (SELECT 1 FROM dbo.MasterDefinitions WHERE MasterKey = N'departments')
  INSERT INTO dbo.MasterDefinitions (
    MasterKey, CategoryKey, Label, PluralLabel, Endpoint, LookupUrl, PkField, RenderMode,
    ExportEnabled, ImportEnabled, SearchKeysJson, FiltersJson, ColumnsJson, FieldsJson,
    DisplayOrder, IsActive, RequiredPermission
  )
  VALUES (
    N'departments', N'ACADEMIC_STRUCTURE', N'Departments', N'Departments',
    N'/college/academic/departments', N'/college/academic/departments', N'DepartmentId', N'CUSTOM',
    1, 1,
    NULL, NULL,
    NULL, NULL,
    20, 1, N'ACADEMIC.VIEW'
  );

IF NOT EXISTS (SELECT 1 FROM dbo.MasterDefinitions WHERE MasterKey = N'courses')
  INSERT INTO dbo.MasterDefinitions (
    MasterKey, CategoryKey, Label, PluralLabel, Endpoint, LookupUrl, PkField, RenderMode,
    ExportEnabled, ImportEnabled, SearchKeysJson, FiltersJson, ColumnsJson, FieldsJson,
    DisplayOrder, IsActive, RequiredPermission
  )
  VALUES (
    N'courses', N'ACADEMIC_STRUCTURE', N'Course / Program', N'Courses & Programs',
    N'/college/academic/courses', N'/college/academic/courses', N'CourseId', N'REGISTRY',
    1, 1,
    N'["CourseCode","CourseName","DepartmentName"]', N'[{"param":"departmentId","label":"Departments","col":"DepartmentId","lookupKey":"departments","optValue":"DepartmentId","optLabel":"DepartmentName"}]',
    N'[{"key":"CourseCode","header":"Code"},{"key":"CourseName","header":"Course / Program Name"},{"key":"DepartmentName","header":"Department"},{"key":"DurationYears","header":"Years"},{"key":"TotalSemesters","header":"Semesters"}]', N'[{"name":"courseCode","col":"CourseCode","label":"Course Code","required":true,"placeholder":"BCA"},{"name":"courseName","col":"CourseName","label":"Course / Program Name","required":true,"placeholder":"Bachelor of Computer Applications"},{"name":"departmentId","col":"DepartmentId","displayCol":"DepartmentName","label":"Department","type":"selectId","lookupKey":"departments","optValue":"DepartmentId","optLabel":"DepartmentName"},{"name":"durationYears","col":"DurationYears","label":"Duration (Years)","type":"number","defaultValue":3},{"name":"totalSemesters","col":"TotalSemesters","label":"Total Semesters","type":"number","defaultValue":6}]',
    30, 1, N'ACADEMIC.VIEW'
  );

IF NOT EXISTS (SELECT 1 FROM dbo.MasterDefinitions WHERE MasterKey = N'specializations')
  INSERT INTO dbo.MasterDefinitions (
    MasterKey, CategoryKey, Label, PluralLabel, Endpoint, LookupUrl, PkField, RenderMode,
    ExportEnabled, ImportEnabled, SearchKeysJson, FiltersJson, ColumnsJson, FieldsJson,
    DisplayOrder, IsActive, RequiredPermission
  )
  VALUES (
    N'specializations', N'ACADEMIC_STRUCTURE', N'Specialization', N'Specializations',
    N'/college/academic/masters/specializations', N'/college/academic/masters/specializations?limit=200', N'SpecializationId', N'REGISTRY',
    0, 0,
    N'["SpecializationCode","SpecializationName"]', N'[{"param":"departmentId","label":"Departments","col":"DepartmentId","lookupKey":"departments","optValue":"DepartmentId","optLabel":"DepartmentName"},{"param":"courseId","label":"Courses","col":"CourseId","lookupKey":"courses","optValue":"CourseId","optLabel":"CourseName"}]',
    N'[{"key":"SpecializationCode","header":"Code"},{"key":"SpecializationName","header":"Specialization"},{"key":"CourseName","header":"Course"},{"key":"DepartmentName","header":"Department"}]', N'[{"name":"specializationCode","col":"SpecializationCode","label":"Code","required":true,"placeholder":"AI-ML"},{"name":"specializationName","col":"SpecializationName","label":"Specialization Name","required":true,"placeholder":"Artificial Intelligence & ML"},{"name":"departmentId","col":"DepartmentId","displayCol":"DepartmentName","label":"Department","type":"selectId","lookupKey":"departments","optValue":"DepartmentId","optLabel":"DepartmentName"},{"name":"courseId","col":"CourseId","displayCol":"CourseName","label":"Course","type":"selectId","lookupKey":"courses","optValue":"CourseId","optLabel":"CourseName"},{"name":"description","col":"Description","label":"Description","type":"textarea"}]',
    40, 1, N'ACADEMIC.VIEW'
  );

IF NOT EXISTS (SELECT 1 FROM dbo.MasterDefinitions WHERE MasterKey = N'classes')
  INSERT INTO dbo.MasterDefinitions (
    MasterKey, CategoryKey, Label, PluralLabel, Endpoint, LookupUrl, PkField, RenderMode,
    ExportEnabled, ImportEnabled, SearchKeysJson, FiltersJson, ColumnsJson, FieldsJson,
    DisplayOrder, IsActive, RequiredPermission
  )
  VALUES (
    N'classes', N'ACADEMIC_STRUCTURE', N'Classes / Years', N'Classes / Years',
    N'/college/academic/classes', N'/college/academic/classes', N'ClassId', N'CUSTOM',
    1, 0,
    NULL, NULL,
    NULL, NULL,
    50, 1, N'ACADEMIC.VIEW'
  );

IF NOT EXISTS (SELECT 1 FROM dbo.MasterDefinitions WHERE MasterKey = N'batches')
  INSERT INTO dbo.MasterDefinitions (
    MasterKey, CategoryKey, Label, PluralLabel, Endpoint, LookupUrl, PkField, RenderMode,
    ExportEnabled, ImportEnabled, SearchKeysJson, FiltersJson, ColumnsJson, FieldsJson,
    DisplayOrder, IsActive, RequiredPermission
  )
  VALUES (
    N'batches', N'ACADEMIC_STRUCTURE', N'Batch', N'Batch Management',
    N'/college/academic/masters/batches', N'/college/academic/masters/batches?limit=200', N'BatchId', N'REGISTRY',
    0, 0,
    N'["BatchCode","BatchName","CourseName","DepartmentName"]', N'[{"param":"sessionId","label":"Sessions","col":"SessionId","lookupKey":"sessions","optValue":"SessionId","optLabel":"SessionName"},{"param":"departmentId","label":"Departments","col":"DepartmentId","lookupKey":"departments","optValue":"DepartmentId","optLabel":"DepartmentName"},{"param":"courseId","label":"Courses","col":"CourseId","lookupKey":"courses","optValue":"CourseId","optLabel":"CourseName"}]',
    N'[{"key":"BatchCode","header":"Batch Code"},{"key":"BatchName","header":"Batch Name"},{"key":"CourseName","header":"Course"},{"key":"DepartmentName","header":"Department"},{"key":"SessionName","header":"Session"},{"key":"Years","header":"Span"},{"key":"CoordinatorName","header":"Coordinator"},{"key":"StudentCount","header":"Students"}]', N'[{"name":"batchName","col":"BatchName","label":"Batch Name","required":true,"placeholder":"2026-2029"},{"name":"batchCode","col":"BatchCode","label":"Batch Code","required":true,"placeholder":"BCA-2026"},{"name":"departmentId","col":"DepartmentId","displayCol":"DepartmentName","label":"Department","type":"selectId","lookupKey":"departments","optValue":"DepartmentId","optLabel":"DepartmentName"},{"name":"courseId","col":"CourseId","displayCol":"CourseName","label":"Course / Program","required":true,"type":"selectId","lookupKey":"courses","optValue":"CourseId","optLabel":"CourseName"},{"name":"specializationId","col":"SpecializationId","displayCol":"SpecializationName","label":"Specialization","type":"selectId","lookupKey":"specializations","optValue":"SpecializationId","optLabel":"SpecializationName"},{"name":"sessionId","col":"SessionId","displayCol":"SessionName","label":"Academic Session","required":true,"type":"selectId","lookupKey":"sessions","optValue":"SessionId","optLabel":"SessionName"},{"name":"startYear","col":"StartYear","label":"Start Year","required":true,"type":"number","defaultValue":2026},{"name":"endYear","col":"EndYear","label":"End Year","required":true,"type":"number","defaultValue":2029},{"name":"classId","col":"ClassId","displayCol":"ClassName","label":"Class / Program Year","type":"selectId","lookupKey":"classes","optValue":"ClassId","optLabel":"ClassName"},{"name":"regulationId","col":"RegulationId","displayCol":"RegulationName","label":"Academic Regulation","type":"selectId","lookupKey":"regulations","optValue":"RegulationId","optLabel":"RegulationName"},{"name":"coordinatorStaffId","col":"CoordinatorStaffId","displayCol":"CoordinatorName","label":"Batch Coordinator","type":"selectId","lookupKey":"staffList","optValue":"StaffId","optLabel":"FullName"}]',
    60, 1, N'ACADEMIC.VIEW'
  );

IF NOT EXISTS (SELECT 1 FROM dbo.MasterDefinitions WHERE MasterKey = N'semesters')
  INSERT INTO dbo.MasterDefinitions (
    MasterKey, CategoryKey, Label, PluralLabel, Endpoint, LookupUrl, PkField, RenderMode,
    ExportEnabled, ImportEnabled, SearchKeysJson, FiltersJson, ColumnsJson, FieldsJson,
    DisplayOrder, IsActive, RequiredPermission
  )
  VALUES (
    N'semesters', N'ACADEMIC_STRUCTURE', N'Semesters', N'Semesters',
    N'/college/academic/semesters', N'/college/academic/semesters', N'SemesterId', N'CUSTOM',
    1, 0,
    NULL, NULL,
    NULL, NULL,
    70, 1, N'ACADEMIC.VIEW'
  );

IF NOT EXISTS (SELECT 1 FROM dbo.MasterDefinitions WHERE MasterKey = N'sections')
  INSERT INTO dbo.MasterDefinitions (
    MasterKey, CategoryKey, Label, PluralLabel, Endpoint, LookupUrl, PkField, RenderMode,
    ExportEnabled, ImportEnabled, SearchKeysJson, FiltersJson, ColumnsJson, FieldsJson,
    DisplayOrder, IsActive, RequiredPermission
  )
  VALUES (
    N'sections', N'ACADEMIC_STRUCTURE', N'Section', N'Sections',
    N'/college/academic/sections', N'/college/academic/sections', N'SectionId', N'REGISTRY',
    1, 0,
    N'["SectionName","ClassName","BatchName"]', N'[{"param":"classId","label":"Classes","col":"ClassId","lookupKey":"classes","optValue":"ClassId","optLabel":"ClassName"}]',
    N'[{"key":"SectionName","header":"Section"},{"key":"ClassName","header":"Class"},{"key":"BatchName","header":"Batch"},{"key":"Capacity","header":"Capacity"},{"key":"ClassTeacherName","header":"Class Coordinator"}]', N'[{"name":"classId","col":"ClassId","displayCol":"ClassName","label":"Class","required":true,"type":"selectId","lookupKey":"classes","optValue":"ClassId","optLabel":"ClassName"},{"name":"batchId","col":"BatchId","displayCol":"BatchName","label":"Batch (Optional)","type":"selectId","lookupKey":"batches","optValue":"BatchId","optLabel":"BatchName"},{"name":"sectionName","col":"SectionName","label":"Section Name","required":true,"placeholder":"A"},{"name":"capacity","col":"Capacity","label":"Capacity","type":"number","defaultValue":60},{"name":"classTeacherStaffId","col":"ClassTeacherStaffId","displayCol":"ClassTeacherName","label":"Section / Class Coordinator","type":"selectId","lookupKey":"staffList","optValue":"StaffId","optLabel":"FullName"}]',
    80, 1, N'ACADEMIC.VIEW'
  );

IF NOT EXISTS (SELECT 1 FROM dbo.MasterDefinitions WHERE MasterKey = N'subjects')
  INSERT INTO dbo.MasterDefinitions (
    MasterKey, CategoryKey, Label, PluralLabel, Endpoint, LookupUrl, PkField, RenderMode,
    ExportEnabled, ImportEnabled, SearchKeysJson, FiltersJson, ColumnsJson, FieldsJson,
    DisplayOrder, IsActive, RequiredPermission
  )
  VALUES (
    N'subjects', N'ACADEMIC_STRUCTURE', N'Subjects', N'Subjects',
    N'/college/academic/subjects', N'/college/academic/subjects', N'SubjectId', N'CUSTOM',
    1, 1,
    NULL, NULL,
    NULL, NULL,
    90, 1, N'ACADEMIC.VIEW'
  );

IF NOT EXISTS (SELECT 1 FROM dbo.MasterDefinitions WHERE MasterKey = N'curriculums')
  INSERT INTO dbo.MasterDefinitions (
    MasterKey, CategoryKey, Label, PluralLabel, Endpoint, LookupUrl, PkField, RenderMode,
    ExportEnabled, ImportEnabled, SearchKeysJson, FiltersJson, ColumnsJson, FieldsJson,
    DisplayOrder, IsActive, RequiredPermission
  )
  VALUES (
    N'curriculums', N'ACADEMIC_STRUCTURE', N'Curriculum / Syllabus', N'Curriculums & Syllabi',
    N'/college/academic/masters/curriculums', N'/college/academic/masters/curriculums?limit=200', N'CurriculumId', N'REGISTRY',
    0, 0,
    N'["CurriculumCode","Title"]', N'[{"param":"courseId","label":"Courses","col":"CourseId","lookupKey":"courses","optValue":"CourseId","optLabel":"CourseName"}]',
    N'[{"key":"CurriculumCode","header":"Code"},{"key":"Title","header":"Title"},{"key":"CourseName","header":"Course"},{"key":"SemesterName","header":"Semester"},{"key":"SubjectName","header":"Subject"},{"key":"Credits","header":"Credits"}]', N'[{"name":"curriculumCode","col":"CurriculumCode","label":"Code","required":true,"placeholder":"CUR-BCA-S1"},{"name":"title","col":"Title","label":"Curriculum Title","required":true,"placeholder":"BCA 2026 Syllabus"},{"name":"courseId","col":"CourseId","displayCol":"CourseName","label":"Course","type":"selectId","lookupKey":"courses","optValue":"CourseId","optLabel":"CourseName"},{"name":"specializationId","col":"SpecializationId","displayCol":"SpecializationName","label":"Specialization","type":"selectId","lookupKey":"specializations","optValue":"SpecializationId","optLabel":"SpecializationName"},{"name":"regulationId","col":"RegulationId","displayCol":"RegulationName","label":"Regulation","type":"selectId","lookupKey":"regulations","optValue":"RegulationId","optLabel":"RegulationName"},{"name":"semesterId","col":"SemesterId","displayCol":"SemesterName","label":"Semester","type":"selectId","lookupKey":"semesters","optValue":"SemesterId","optLabel":"SemesterName"},{"name":"subjectId","col":"SubjectId","displayCol":"SubjectName","label":"Subject","type":"selectId","lookupKey":"subjects","optValue":"SubjectId","optLabel":"SubjectName"},{"name":"academicYear","col":"AcademicYear","label":"Academic Year","placeholder":"2026-2027"},{"name":"credits","col":"Credits","label":"Credits","type":"number","defaultValue":4},{"name":"syllabusContent","col":"SyllabusContent","label":"Syllabus Modules / Topics","type":"textarea"}]',
    100, 1, N'ACADEMIC.VIEW'
  );

IF NOT EXISTS (SELECT 1 FROM dbo.MasterDefinitions WHERE MasterKey = N'regulations')
  INSERT INTO dbo.MasterDefinitions (
    MasterKey, CategoryKey, Label, PluralLabel, Endpoint, LookupUrl, PkField, RenderMode,
    ExportEnabled, ImportEnabled, SearchKeysJson, FiltersJson, ColumnsJson, FieldsJson,
    DisplayOrder, IsActive, RequiredPermission
  )
  VALUES (
    N'regulations', N'ACADEMIC_STRUCTURE', N'Academic Regulation', N'Academic Regulations',
    N'/college/academic/masters/regulations', N'/college/academic/masters/regulations?limit=200', N'RegulationId', N'REGISTRY',
    0, 0,
    N'["RegulationCode","RegulationName"]', NULL,
    N'[{"key":"RegulationCode","header":"Code"},{"key":"RegulationName","header":"Regulation Name"},{"key":"EffectiveFromYear","header":"From Year"},{"key":"MinAttendancePct","header":"Min Attendance %"}]', N'[{"name":"regulationCode","col":"RegulationCode","label":"Regulation Code","required":true,"placeholder":"R2026"},{"name":"regulationName","col":"RegulationName","label":"Regulation Name","required":true,"placeholder":"NEP 2026 Regulation"},{"name":"effectiveFromYear","col":"EffectiveFromYear","label":"Effective From Year","type":"number","defaultValue":2026},{"name":"effectiveToYear","col":"EffectiveToYear","label":"Effective To Year","type":"number"},{"name":"minAttendancePct","col":"MinAttendancePct","label":"Min Attendance %","type":"number","defaultValue":75},{"name":"description","col":"Description","label":"Description","type":"textarea"}]',
    110, 1, N'ACADEMIC.VIEW'
  );

IF NOT EXISTS (SELECT 1 FROM dbo.MasterDefinitions WHERE MasterKey = N'shifts')
  INSERT INTO dbo.MasterDefinitions (
    MasterKey, CategoryKey, Label, PluralLabel, Endpoint, LookupUrl, PkField, RenderMode,
    ExportEnabled, ImportEnabled, SearchKeysJson, FiltersJson, ColumnsJson, FieldsJson,
    DisplayOrder, IsActive, RequiredPermission
  )
  VALUES (
    N'shifts', N'ACADEMIC_STRUCTURE', N'Shift', N'Shifts (Morning / Evening)',
    N'/college/academic/masters/shifts', N'/college/academic/masters/shifts?limit=200', N'ShiftId', N'REGISTRY',
    0, 0,
    N'["ShiftCode","ShiftName"]', NULL,
    N'[{"key":"ShiftCode","header":"Code"},{"key":"ShiftName","header":"Shift Name"},{"key":"StartTime","header":"Start"},{"key":"EndTime","header":"End"}]', N'[{"name":"shiftCode","col":"ShiftCode","label":"Shift Code","required":true,"placeholder":"MORN"},{"name":"shiftName","col":"ShiftName","label":"Shift Name","required":true,"placeholder":"Morning Shift"},{"name":"startTime","col":"StartTime","label":"Start Time","required":true,"type":"time","defaultValue":"08:00"},{"name":"endTime","col":"EndTime","label":"End Time","required":true,"type":"time","defaultValue":"14:00"},{"name":"description","col":"Description","label":"Description","type":"textarea"}]',
    120, 1, N'ACADEMIC.VIEW'
  );

IF NOT EXISTS (SELECT 1 FROM dbo.MasterDefinitions WHERE MasterKey = N'designations')
  INSERT INTO dbo.MasterDefinitions (
    MasterKey, CategoryKey, Label, PluralLabel, Endpoint, LookupUrl, PkField, RenderMode,
    ExportEnabled, ImportEnabled, SearchKeysJson, FiltersJson, ColumnsJson, FieldsJson,
    DisplayOrder, IsActive, RequiredPermission
  )
  VALUES (
    N'designations', N'FACULTY_STAFF', N'Designation', N'Faculty & Staff Designations',
    N'/college/academic/masters/designations', N'/college/academic/masters/designations?limit=200', N'DesignationId', N'REGISTRY',
    0, 0,
    N'["DesignationCode","DesignationName"]', NULL,
    N'[{"key":"DesignationCode","header":"Code"},{"key":"DesignationName","header":"Designation"},{"key":"HierarchyLevel","header":"Level"}]', N'[{"name":"designationCode","col":"DesignationCode","label":"Code","required":true,"placeholder":"ASST_PROF"},{"name":"designationName","col":"DesignationName","label":"Designation Name","required":true,"placeholder":"Assistant Professor"},{"name":"hierarchyLevel","col":"HierarchyLevel","label":"Hierarchy Level","type":"number","defaultValue":5},{"name":"description","col":"Description","label":"Description","type":"textarea"}]',
    130, 1, N'ACADEMIC.VIEW'
  );

IF NOT EXISTS (SELECT 1 FROM dbo.MasterDefinitions WHERE MasterKey = N'faculty-types')
  INSERT INTO dbo.MasterDefinitions (
    MasterKey, CategoryKey, Label, PluralLabel, Endpoint, LookupUrl, PkField, RenderMode,
    ExportEnabled, ImportEnabled, SearchKeysJson, FiltersJson, ColumnsJson, FieldsJson,
    DisplayOrder, IsActive, RequiredPermission
  )
  VALUES (
    N'faculty-types', N'FACULTY_STAFF', N'Faculty Type', N'Faculty Types (Permanent / Visiting / Guest)',
    N'/college/academic/masters/faculty-types', N'/college/academic/masters/faculty-types?limit=200', N'FacultyTypeId', N'REGISTRY',
    0, 0,
    N'["TypeCode","TypeName"]', NULL,
    N'[{"key":"TypeCode","header":"Code"},{"key":"TypeName","header":"Faculty Type"},{"key":"Description","header":"Description"}]', N'[{"name":"typeCode","col":"TypeCode","label":"Code","required":true,"placeholder":"PERMANENT"},{"name":"typeName","col":"TypeName","label":"Type Name","required":true,"placeholder":"Permanent Faculty"},{"name":"description","col":"Description","label":"Description","type":"textarea"}]',
    140, 1, N'ACADEMIC.VIEW'
  );

IF NOT EXISTS (SELECT 1 FROM dbo.MasterDefinitions WHERE MasterKey = N'faculty-categories')
  INSERT INTO dbo.MasterDefinitions (
    MasterKey, CategoryKey, Label, PluralLabel, Endpoint, LookupUrl, PkField, RenderMode,
    ExportEnabled, ImportEnabled, SearchKeysJson, FiltersJson, ColumnsJson, FieldsJson,
    DisplayOrder, IsActive, RequiredPermission
  )
  VALUES (
    N'faculty-categories', N'FACULTY_STAFF', N'Faculty Category', N'Faculty Categories',
    N'/college/academic/masters/faculty-categories', N'/college/academic/masters/faculty-categories?limit=200', N'FacultyCategoryId', N'REGISTRY',
    0, 0,
    N'["CategoryCode","CategoryName"]', NULL,
    N'[{"key":"CategoryCode","header":"Code"},{"key":"CategoryName","header":"Category Name"},{"key":"Description","header":"Description"}]', N'[{"name":"categoryCode","col":"CategoryCode","label":"Code","required":true,"placeholder":"TEACHING"},{"name":"categoryName","col":"CategoryName","label":"Category Name","required":true,"placeholder":"Teaching Staff"},{"name":"description","col":"Description","label":"Description","type":"textarea"}]',
    150, 1, N'ACADEMIC.VIEW'
  );

IF NOT EXISTS (SELECT 1 FROM dbo.MasterDefinitions WHERE MasterKey = N'class-coordinators')
  INSERT INTO dbo.MasterDefinitions (
    MasterKey, CategoryKey, Label, PluralLabel, Endpoint, LookupUrl, PkField, RenderMode,
    ExportEnabled, ImportEnabled, SearchKeysJson, FiltersJson, ColumnsJson, FieldsJson,
    DisplayOrder, IsActive, RequiredPermission
  )
  VALUES (
    N'class-coordinators', N'FACULTY_STAFF', N'Class Coordinator', N'Class & Section Coordinators',
    N'/college/academic/masters/class-coordinators', N'/college/academic/masters/class-coordinators?limit=200', N'CoordinatorId', N'REGISTRY',
    0, 0,
    N'["CoordinatorCode","StaffName","ClassName"]', N'[{"param":"sessionId","label":"Sessions","col":"SessionId","lookupKey":"sessions","optValue":"SessionId","optLabel":"SessionName"},{"param":"classId","label":"Classes","col":"ClassId","lookupKey":"classes","optValue":"ClassId","optLabel":"ClassName"}]',
    N'[{"key":"CoordinatorCode","header":"Code"},{"key":"StaffName","header":"Faculty"},{"key":"SessionName","header":"Session"},{"key":"BatchName","header":"Batch"},{"key":"ClassName","header":"Class"},{"key":"SectionName","header":"Section"},{"key":"RoleType","header":"Role Type"}]', N'[{"name":"coordinatorCode","col":"CoordinatorCode","label":"Assignment Code","required":true,"placeholder":"CC-2026-A"},{"name":"sessionId","col":"SessionId","displayCol":"SessionName","label":"Academic Session","required":true,"type":"selectId","lookupKey":"sessions","optValue":"SessionId","optLabel":"SessionName"},{"name":"staffId","col":"StaffId","displayCol":"StaffName","label":"Faculty / Coordinator","required":true,"type":"selectId","lookupKey":"staffList","optValue":"StaffId","optLabel":"FullName"},{"name":"departmentId","col":"DepartmentId","displayCol":"DepartmentName","label":"Department","type":"selectId","lookupKey":"departments","optValue":"DepartmentId","optLabel":"DepartmentName"},{"name":"courseId","col":"CourseId","displayCol":"CourseName","label":"Course","type":"selectId","lookupKey":"courses","optValue":"CourseId","optLabel":"CourseName"},{"name":"batchId","col":"BatchId","displayCol":"BatchName","label":"Batch","type":"selectId","lookupKey":"batches","optValue":"BatchId","optLabel":"BatchName"},{"name":"classId","col":"ClassId","displayCol":"ClassName","label":"Class","type":"selectId","lookupKey":"classes","optValue":"ClassId","optLabel":"ClassName"},{"name":"semesterId","col":"SemesterId","displayCol":"SemesterName","label":"Semester","type":"selectId","lookupKey":"semesters","optValue":"SemesterId","optLabel":"SemesterName"},{"name":"sectionId","col":"SectionId","displayCol":"SectionName","label":"Section","type":"selectId","lookupKey":"sections","optValue":"SectionId","optLabel":"SectionName"},{"name":"roleType","col":"RoleType","label":"Coordinator Role","type":"selectStatic","defaultValue":"CLASS_COORDINATOR","options":[{"value":"CLASS_COORDINATOR","label":"Class Coordinator"},{"value":"SECTION_COORDINATOR","label":"Section Coordinator"}]},{"name":"remarks","col":"Remarks","label":"Remarks","type":"textarea"}]',
    160, 1, N'ACADEMIC.VIEW'
  );

IF NOT EXISTS (SELECT 1 FROM dbo.MasterDefinitions WHERE MasterKey = N'hod-assignments')
  INSERT INTO dbo.MasterDefinitions (
    MasterKey, CategoryKey, Label, PluralLabel, Endpoint, LookupUrl, PkField, RenderMode,
    ExportEnabled, ImportEnabled, SearchKeysJson, FiltersJson, ColumnsJson, FieldsJson,
    DisplayOrder, IsActive, RequiredPermission
  )
  VALUES (
    N'hod-assignments', N'FACULTY_STAFF', N'HOD Assignment', N'HOD Assignments',
    N'/college/academic/masters/hod-assignments', N'/college/academic/masters/hod-assignments?limit=200', N'HodAssignmentId', N'REGISTRY',
    0, 0,
    N'["AssignmentCode","DepartmentName","HodName"]', N'[{"param":"departmentId","label":"Departments","col":"DepartmentId","lookupKey":"departments","optValue":"DepartmentId","optLabel":"DepartmentName"}]',
    N'[{"key":"AssignmentCode","header":"Code"},{"key":"DepartmentName","header":"Department"},{"key":"HodName","header":"HOD User"},{"key":"StaffName","header":"Staff Profile"},{"key":"SessionName","header":"Session"},{"key":"AssignedFrom","header":"Effective From"}]', N'[{"name":"assignmentCode","col":"AssignmentCode","label":"Assignment Code","required":true,"placeholder":"HOD-CS-2026"},{"name":"departmentId","col":"DepartmentId","displayCol":"DepartmentName","label":"Department","required":true,"type":"selectId","lookupKey":"departments","optValue":"DepartmentId","optLabel":"DepartmentName"},{"name":"userId","col":"UserId","displayCol":"HodName","label":"HOD Login User","required":true,"type":"selectId","lookupKey":"hodCandidates","optValue":"UserId","optLabel":"FullName"},{"name":"staffId","col":"StaffId","displayCol":"StaffName","label":"Linked Staff Profile","type":"selectId","lookupKey":"staffList","optValue":"StaffId","optLabel":"FullName"},{"name":"sessionId","col":"SessionId","displayCol":"SessionName","label":"Academic Session","type":"selectId","lookupKey":"sessions","optValue":"SessionId","optLabel":"SessionName"},{"name":"assignedFrom","col":"AssignedFrom","label":"Assigned From","type":"date"},{"name":"assignedTo","col":"AssignedTo","label":"Assigned To","type":"date"},{"name":"remarks","col":"Remarks","label":"Remarks","type":"textarea"}]',
    170, 1, N'ACADEMIC.VIEW'
  );

IF NOT EXISTS (SELECT 1 FROM dbo.MasterDefinitions WHERE MasterKey = N'allocations')
  INSERT INTO dbo.MasterDefinitions (
    MasterKey, CategoryKey, Label, PluralLabel, Endpoint, LookupUrl, PkField, RenderMode,
    ExportEnabled, ImportEnabled, SearchKeysJson, FiltersJson, ColumnsJson, FieldsJson,
    DisplayOrder, IsActive, RequiredPermission
  )
  VALUES (
    N'allocations', N'FACULTY_STAFF', N'Faculty Subject Allocations', N'Faculty Subject Allocations',
    N'/college/academic/allocations', N'/college/academic/allocations', N'AllocationId', N'OPERATIONAL',
    0, 0,
    NULL, NULL,
    NULL, NULL,
    180, 1, N'ACADEMIC.VIEW'
  );

IF NOT EXISTS (SELECT 1 FROM dbo.MasterDefinitions WHERE MasterKey = N'admission-types')
  INSERT INTO dbo.MasterDefinitions (
    MasterKey, CategoryKey, Label, PluralLabel, Endpoint, LookupUrl, PkField, RenderMode,
    ExportEnabled, ImportEnabled, SearchKeysJson, FiltersJson, ColumnsJson, FieldsJson,
    DisplayOrder, IsActive, RequiredPermission
  )
  VALUES (
    N'admission-types', N'STUDENT', N'Admission Type', N'Admission Types (Regular / Lateral Entry)',
    N'/college/academic/masters/admission-types', N'/college/academic/masters/admission-types?limit=200', N'AdmissionTypeId', N'REGISTRY',
    0, 0,
    N'["TypeCode","TypeName"]', NULL,
    N'[{"key":"TypeCode","header":"Code"},{"key":"TypeName","header":"Admission Type"},{"key":"Description","header":"Description"}]', N'[{"name":"typeCode","col":"TypeCode","label":"Code","required":true,"placeholder":"REGULAR"},{"name":"typeName","col":"TypeName","label":"Type Name","required":true,"placeholder":"Regular Admission"},{"name":"description","col":"Description","label":"Description","type":"textarea"}]',
    190, 1, N'ACADEMIC.VIEW'
  );

IF NOT EXISTS (SELECT 1 FROM dbo.MasterDefinitions WHERE MasterKey = N'student-categories')
  INSERT INTO dbo.MasterDefinitions (
    MasterKey, CategoryKey, Label, PluralLabel, Endpoint, LookupUrl, PkField, RenderMode,
    ExportEnabled, ImportEnabled, SearchKeysJson, FiltersJson, ColumnsJson, FieldsJson,
    DisplayOrder, IsActive, RequiredPermission
  )
  VALUES (
    N'student-categories', N'STUDENT', N'Student Category', N'Student Categories',
    N'/college/academic/masters/student-categories', N'/college/academic/masters/student-categories?limit=200', N'StudentCategoryId', N'REGISTRY',
    0, 0,
    N'["CategoryCode","CategoryName"]', NULL,
    N'[{"key":"CategoryCode","header":"Code"},{"key":"CategoryName","header":"Category Name"},{"key":"Description","header":"Description"}]', N'[{"name":"categoryCode","col":"CategoryCode","label":"Code","required":true,"placeholder":"GEN"},{"name":"categoryName","col":"CategoryName","label":"Category Name","required":true,"placeholder":"General / Open"},{"name":"description","col":"Description","label":"Description","type":"textarea"}]',
    200, 1, N'ACADEMIC.VIEW'
  );

IF NOT EXISTS (SELECT 1 FROM dbo.MasterDefinitions WHERE MasterKey = N'student-statuses')
  INSERT INTO dbo.MasterDefinitions (
    MasterKey, CategoryKey, Label, PluralLabel, Endpoint, LookupUrl, PkField, RenderMode,
    ExportEnabled, ImportEnabled, SearchKeysJson, FiltersJson, ColumnsJson, FieldsJson,
    DisplayOrder, IsActive, RequiredPermission
  )
  VALUES (
    N'student-statuses', N'STUDENT', N'Student Status', N'Student Statuses',
    N'/college/academic/masters/student-statuses', N'/college/academic/masters/student-statuses?limit=200', N'StatusMasterId', N'REGISTRY',
    0, 0,
    N'["StatusCode","StatusName"]', NULL,
    N'[{"key":"StatusCode","header":"Code"},{"key":"StatusName","header":"Status Name"},{"key":"Description","header":"Description"}]', N'[{"name":"statusCode","col":"StatusCode","label":"Status Code","required":true,"placeholder":"ACTIVE"},{"name":"statusName","col":"StatusName","label":"Status Name","required":true,"placeholder":"Active Enrolled"},{"name":"description","col":"Description","label":"Description","type":"textarea"}]',
    210, 1, N'ACADEMIC.VIEW'
  );

IF NOT EXISTS (SELECT 1 FROM dbo.MasterDefinitions WHERE MasterKey = N'document-types')
  INSERT INTO dbo.MasterDefinitions (
    MasterKey, CategoryKey, Label, PluralLabel, Endpoint, LookupUrl, PkField, RenderMode,
    ExportEnabled, ImportEnabled, SearchKeysJson, FiltersJson, ColumnsJson, FieldsJson,
    DisplayOrder, IsActive, RequiredPermission
  )
  VALUES (
    N'document-types', N'STUDENT', N'Document Type', N'Document Types',
    N'/college/academic/masters/document-types', N'/college/academic/masters/document-types?limit=200', N'DocumentTypeId', N'REGISTRY',
    0, 0,
    N'["DocTypeCode","DocTypeName"]', NULL,
    N'[{"key":"DocTypeCode","header":"Code"},{"key":"DocTypeName","header":"Document Type"},{"key":"ApplicableTo","header":"Applicable To"},{"key":"IsMandatory","header":"Mandatory"}]', N'[{"name":"docTypeCode","col":"DocTypeCode","label":"Code","required":true,"placeholder":"MARKSHEET_12"},{"name":"docTypeName","col":"DocTypeName","label":"Document Name","required":true,"placeholder":"12th Marksheet"},{"name":"applicableTo","col":"ApplicableTo","label":"Applicable To","type":"selectStatic","defaultValue":"STUDENT","options":[{"value":"STUDENT","label":"Student"},{"value":"STAFF","label":"Staff"},{"value":"BOTH","label":"Both"}]},{"name":"isMandatory","col":"IsMandatory","label":"Mandatory Document","type":"checkbox"},{"name":"description","col":"Description","label":"Description","type":"textarea"}]',
    220, 1, N'ACADEMIC.VIEW'
  );

IF NOT EXISTS (SELECT 1 FROM dbo.MasterDefinitions WHERE MasterKey = N'student-houses')
  INSERT INTO dbo.MasterDefinitions (
    MasterKey, CategoryKey, Label, PluralLabel, Endpoint, LookupUrl, PkField, RenderMode,
    ExportEnabled, ImportEnabled, SearchKeysJson, FiltersJson, ColumnsJson, FieldsJson,
    DisplayOrder, IsActive, RequiredPermission
  )
  VALUES (
    N'student-houses', N'STUDENT', N'Student House / Group', N'Student Houses & Groups',
    N'/college/academic/masters/student-houses', N'/college/academic/masters/student-houses?limit=200', N'HouseId', N'REGISTRY',
    0, 0,
    N'["HouseCode","HouseName"]', NULL,
    N'[{"key":"HouseCode","header":"Code"},{"key":"HouseName","header":"House / Group Name"},{"key":"ColorHex","header":"Color"}]', N'[{"name":"houseCode","col":"HouseCode","label":"Code","required":true,"placeholder":"BLUE"},{"name":"houseName","col":"HouseName","label":"House / Group Name","required":true,"placeholder":"Sapphire House"},{"name":"colorHex","col":"ColorHex","label":"Color Hex","placeholder":"#2563EB"},{"name":"description","col":"Description","label":"Description","type":"textarea"}]',
    230, 1, N'ACADEMIC.VIEW'
  );

IF NOT EXISTS (SELECT 1 FROM dbo.MasterDefinitions WHERE MasterKey = N'working-days')
  INSERT INTO dbo.MasterDefinitions (
    MasterKey, CategoryKey, Label, PluralLabel, Endpoint, LookupUrl, PkField, RenderMode,
    ExportEnabled, ImportEnabled, SearchKeysJson, FiltersJson, ColumnsJson, FieldsJson,
    DisplayOrder, IsActive, RequiredPermission
  )
  VALUES (
    N'working-days', N'TIMETABLE', N'Working Day', N'Working Days',
    N'/college/academic/masters/working-days', N'/college/academic/masters/working-days?limit=200', N'WorkingDayId', N'REGISTRY',
    0, 0,
    N'["DayCode","DayName"]', NULL,
    N'[{"key":"DayCode","header":"Code"},{"key":"DayName","header":"Day Name"},{"key":"DayOrder","header":"Order"},{"key":"IsWorking","header":"Working Day?"}]', N'[{"name":"dayCode","col":"DayCode","label":"Day Code","required":true,"placeholder":"MON"},{"name":"dayName","col":"DayName","label":"Day Name","required":true,"placeholder":"Monday"},{"name":"dayOrder","col":"DayOrder","label":"Sort Order","type":"number","defaultValue":1},{"name":"isWorking","col":"IsWorking","label":"Is Working Day","type":"checkbox","defaultChecked":true}]',
    240, 1, N'ACADEMIC.VIEW'
  );

IF NOT EXISTS (SELECT 1 FROM dbo.MasterDefinitions WHERE MasterKey = N'lecture-periods')
  INSERT INTO dbo.MasterDefinitions (
    MasterKey, CategoryKey, Label, PluralLabel, Endpoint, LookupUrl, PkField, RenderMode,
    ExportEnabled, ImportEnabled, SearchKeysJson, FiltersJson, ColumnsJson, FieldsJson,
    DisplayOrder, IsActive, RequiredPermission
  )
  VALUES (
    N'lecture-periods', N'TIMETABLE', N'Lecture Period', N'Lecture Periods',
    N'/college/academic/masters/lecture-periods', N'/college/academic/masters/lecture-periods?limit=200', N'PeriodId', N'REGISTRY',
    0, 0,
    N'["PeriodCode","PeriodName"]', NULL,
    N'[{"key":"PeriodCode","header":"Code"},{"key":"PeriodName","header":"Period Name"},{"key":"PeriodOrder","header":"Order"},{"key":"DurationMinutes","header":"Duration (min)"},{"key":"IsBreak","header":"Break?"}]', N'[{"name":"periodCode","col":"PeriodCode","label":"Period Code","required":true,"placeholder":"P1"},{"name":"periodName","col":"PeriodName","label":"Period Name","required":true,"placeholder":"Period 1"},{"name":"periodOrder","col":"PeriodOrder","label":"Order","type":"number","defaultValue":1},{"name":"durationMinutes","col":"DurationMinutes","label":"Duration (Minutes)","type":"number","defaultValue":60},{"name":"isBreak","col":"IsBreak","label":"Is Recess / Break","type":"checkbox"}]',
    250, 1, N'ACADEMIC.VIEW'
  );

IF NOT EXISTS (SELECT 1 FROM dbo.MasterDefinitions WHERE MasterKey = N'time-slots')
  INSERT INTO dbo.MasterDefinitions (
    MasterKey, CategoryKey, Label, PluralLabel, Endpoint, LookupUrl, PkField, RenderMode,
    ExportEnabled, ImportEnabled, SearchKeysJson, FiltersJson, ColumnsJson, FieldsJson,
    DisplayOrder, IsActive, RequiredPermission
  )
  VALUES (
    N'time-slots', N'TIMETABLE', N'Time Slot', N'Time Slots',
    N'/college/academic/masters/time-slots', N'/college/academic/masters/time-slots?limit=200', N'TimeSlotId', N'REGISTRY',
    0, 0,
    N'["SlotCode","SlotLabel"]', N'[{"param":"shiftId","label":"Shifts","col":"ShiftId","lookupKey":"shifts","optValue":"ShiftId","optLabel":"ShiftName"}]',
    N'[{"key":"SlotCode","header":"Code"},{"key":"SlotLabel","header":"Slot Label"},{"key":"ShiftName","header":"Shift"},{"key":"PeriodName","header":"Period"},{"key":"StartTime","header":"Start"},{"key":"EndTime","header":"End"}]', N'[{"name":"slotCode","col":"SlotCode","label":"Slot Code","required":true,"placeholder":"SLOT-0900"},{"name":"slotLabel","col":"SlotLabel","label":"Slot Label","required":true,"placeholder":"09:00 AM - 10:00 AM"},{"name":"shiftId","col":"ShiftId","displayCol":"ShiftName","label":"Shift","type":"selectId","lookupKey":"shifts","optValue":"ShiftId","optLabel":"ShiftName"},{"name":"periodId","col":"PeriodId","displayCol":"PeriodName","label":"Lecture Period","type":"selectId","lookupKey":"periods","optValue":"PeriodId","optLabel":"PeriodName"},{"name":"startTime","col":"StartTime","label":"Start Time","required":true,"type":"time","defaultValue":"09:00"},{"name":"endTime","col":"EndTime","label":"End Time","required":true,"type":"time","defaultValue":"10:00"}]',
    260, 1, N'ACADEMIC.VIEW'
  );

IF NOT EXISTS (SELECT 1 FROM dbo.MasterDefinitions WHERE MasterKey = N'buildings')
  INSERT INTO dbo.MasterDefinitions (
    MasterKey, CategoryKey, Label, PluralLabel, Endpoint, LookupUrl, PkField, RenderMode,
    ExportEnabled, ImportEnabled, SearchKeysJson, FiltersJson, ColumnsJson, FieldsJson,
    DisplayOrder, IsActive, RequiredPermission
  )
  VALUES (
    N'buildings', N'TIMETABLE', N'Building / Block', N'Buildings & Blocks',
    N'/college/academic/masters/buildings', N'/college/academic/masters/buildings?limit=200', N'BuildingId', N'REGISTRY',
    0, 0,
    N'["BuildingCode","BuildingName"]', NULL,
    N'[{"key":"BuildingCode","header":"Code"},{"key":"BuildingName","header":"Building / Block"},{"key":"FloorsCount","header":"Floors"}]', N'[{"name":"buildingCode","col":"BuildingCode","label":"Code","required":true,"placeholder":"BLK-A"},{"name":"buildingName","col":"BuildingName","label":"Building / Block Name","required":true,"placeholder":"Academic Block A"},{"name":"floorsCount","col":"FloorsCount","label":"Number of Floors","type":"number","defaultValue":3},{"name":"description","col":"Description","label":"Description","type":"textarea"}]',
    270, 1, N'ACADEMIC.VIEW'
  );

IF NOT EXISTS (SELECT 1 FROM dbo.MasterDefinitions WHERE MasterKey = N'classrooms')
  INSERT INTO dbo.MasterDefinitions (
    MasterKey, CategoryKey, Label, PluralLabel, Endpoint, LookupUrl, PkField, RenderMode,
    ExportEnabled, ImportEnabled, SearchKeysJson, FiltersJson, ColumnsJson, FieldsJson,
    DisplayOrder, IsActive, RequiredPermission
  )
  VALUES (
    N'classrooms', N'TIMETABLE', N'Classroom', N'Classrooms',
    N'/college/academic/masters/classrooms', N'/college/academic/masters/classrooms?limit=200', N'ClassroomId', N'REGISTRY',
    0, 0,
    N'["RoomCode","RoomName"]', N'[{"param":"buildingId","label":"Buildings","col":"BuildingId","lookupKey":"buildings","optValue":"BuildingId","optLabel":"BuildingName"}]',
    N'[{"key":"RoomCode","header":"Code"},{"key":"RoomName","header":"Classroom"},{"key":"BuildingName","header":"Building"},{"key":"FloorNo","header":"Floor"},{"key":"Capacity","header":"Capacity"},{"key":"HasProjector","header":"Projector"}]', N'[{"name":"roomCode","col":"RoomCode","label":"Room Code","required":true,"placeholder":"A-101"},{"name":"roomName","col":"RoomName","label":"Room Name","required":true,"placeholder":"Lecture Hall 101"},{"name":"buildingId","col":"BuildingId","displayCol":"BuildingName","label":"Building / Block","type":"selectId","lookupKey":"buildings","optValue":"BuildingId","optLabel":"BuildingName"},{"name":"floorNo","col":"FloorNo","label":"Floor","placeholder":"1st Floor"},{"name":"capacity","col":"Capacity","label":"Capacity","type":"number","defaultValue":60},{"name":"hasProjector","col":"HasProjector","label":"Smart Projector Available","type":"checkbox"}]',
    280, 1, N'ACADEMIC.VIEW'
  );

IF NOT EXISTS (SELECT 1 FROM dbo.MasterDefinitions WHERE MasterKey = N'laboratories')
  INSERT INTO dbo.MasterDefinitions (
    MasterKey, CategoryKey, Label, PluralLabel, Endpoint, LookupUrl, PkField, RenderMode,
    ExportEnabled, ImportEnabled, SearchKeysJson, FiltersJson, ColumnsJson, FieldsJson,
    DisplayOrder, IsActive, RequiredPermission
  )
  VALUES (
    N'laboratories', N'TIMETABLE', N'Laboratory', N'Laboratories',
    N'/college/academic/masters/laboratories', N'/college/academic/masters/laboratories?limit=200', N'LabId', N'REGISTRY',
    0, 0,
    N'["LabCode","LabName"]', N'[{"param":"departmentId","label":"Departments","col":"DepartmentId","lookupKey":"departments","optValue":"DepartmentId","optLabel":"DepartmentName"}]',
    N'[{"key":"LabCode","header":"Code"},{"key":"LabName","header":"Laboratory"},{"key":"DepartmentName","header":"Department"},{"key":"BuildingName","header":"Building"},{"key":"Capacity","header":"Seats"}]', N'[{"name":"labCode","col":"LabCode","label":"Lab Code","required":true,"placeholder":"CS-LAB1"},{"name":"labName","col":"LabName","label":"Lab Name","required":true,"placeholder":"DBMS & Cloud Computing Lab"},{"name":"departmentId","col":"DepartmentId","displayCol":"DepartmentName","label":"Department","type":"selectId","lookupKey":"departments","optValue":"DepartmentId","optLabel":"DepartmentName"},{"name":"buildingId","col":"BuildingId","displayCol":"BuildingName","label":"Building","type":"selectId","lookupKey":"buildings","optValue":"BuildingId","optLabel":"BuildingName"},{"name":"floorNo","col":"FloorNo","label":"Floor","placeholder":"2nd Floor"},{"name":"capacity","col":"Capacity","label":"Capacity","type":"number","defaultValue":30},{"name":"equipmentNotes","col":"EquipmentNotes","label":"Equipment Notes","type":"textarea"}]',
    290, 1, N'ACADEMIC.VIEW'
  );

IF NOT EXISTS (SELECT 1 FROM dbo.MasterDefinitions WHERE MasterKey = N'timetables')
  INSERT INTO dbo.MasterDefinitions (
    MasterKey, CategoryKey, Label, PluralLabel, Endpoint, LookupUrl, PkField, RenderMode,
    ExportEnabled, ImportEnabled, SearchKeysJson, FiltersJson, ColumnsJson, FieldsJson,
    DisplayOrder, IsActive, RequiredPermission
  )
  VALUES (
    N'timetables', N'TIMETABLE', N'Timetable Schedule', N'Timetable Schedule',
    N'/college/academic/timetables', N'/college/academic/timetables', N'TimetableId', N'OPERATIONAL',
    0, 0,
    NULL, NULL,
    NULL, NULL,
    300, 1, N'ACADEMIC.VIEW'
  );

IF NOT EXISTS (SELECT 1 FROM dbo.MasterDefinitions WHERE MasterKey = N'calendar')
  INSERT INTO dbo.MasterDefinitions (
    MasterKey, CategoryKey, Label, PluralLabel, Endpoint, LookupUrl, PkField, RenderMode,
    ExportEnabled, ImportEnabled, SearchKeysJson, FiltersJson, ColumnsJson, FieldsJson,
    DisplayOrder, IsActive, RequiredPermission
  )
  VALUES (
    N'calendar', N'TIMETABLE', N'Academic Calendar', N'Academic Calendar',
    N'/college/academic/calendar', N'/college/academic/calendar', N'CalendarId', N'OPERATIONAL',
    0, 0,
    NULL, NULL,
    NULL, NULL,
    310, 1, N'ACADEMIC.VIEW'
  );

IF NOT EXISTS (SELECT 1 FROM dbo.MasterDefinitions WHERE MasterKey = N'holidays')
  INSERT INTO dbo.MasterDefinitions (
    MasterKey, CategoryKey, Label, PluralLabel, Endpoint, LookupUrl, PkField, RenderMode,
    ExportEnabled, ImportEnabled, SearchKeysJson, FiltersJson, ColumnsJson, FieldsJson,
    DisplayOrder, IsActive, RequiredPermission
  )
  VALUES (
    N'holidays', N'TIMETABLE', N'Holidays', N'Holidays',
    N'/college/academic/holidays', N'/college/academic/holidays', N'HolidayId', N'OPERATIONAL',
    0, 0,
    NULL, NULL,
    NULL, NULL,
    320, 1, N'ACADEMIC.VIEW'
  );

IF NOT EXISTS (SELECT 1 FROM dbo.MasterDefinitions WHERE MasterKey = N'exam-types')
  INSERT INTO dbo.MasterDefinitions (
    MasterKey, CategoryKey, Label, PluralLabel, Endpoint, LookupUrl, PkField, RenderMode,
    ExportEnabled, ImportEnabled, SearchKeysJson, FiltersJson, ColumnsJson, FieldsJson,
    DisplayOrder, IsActive, RequiredPermission
  )
  VALUES (
    N'exam-types', N'EXAMINATION', N'Exam Type', N'Exam Types',
    N'/college/academic/masters/exam-types', N'/college/academic/masters/exam-types?limit=200', N'ExamTypeId', N'REGISTRY',
    0, 0,
    N'["ExamTypeCode","ExamTypeName"]', NULL,
    N'[{"key":"ExamTypeCode","header":"Code"},{"key":"ExamTypeName","header":"Exam Type Name"},{"key":"WeightagePct","header":"Weightage %"}]', N'[{"name":"examTypeCode","col":"ExamTypeCode","label":"Code","required":true,"placeholder":"END_SEM"},{"name":"examTypeName","col":"ExamTypeName","label":"Exam Type Name","required":true,"placeholder":"End Semester Examination"},{"name":"weightagePct","col":"WeightagePct","label":"Weightage %","type":"number","defaultValue":100},{"name":"description","col":"Description","label":"Description","type":"textarea"}]',
    330, 1, N'ACADEMIC.VIEW'
  );

IF NOT EXISTS (SELECT 1 FROM dbo.MasterDefinitions WHERE MasterKey = N'grading-systems')
  INSERT INTO dbo.MasterDefinitions (
    MasterKey, CategoryKey, Label, PluralLabel, Endpoint, LookupUrl, PkField, RenderMode,
    ExportEnabled, ImportEnabled, SearchKeysJson, FiltersJson, ColumnsJson, FieldsJson,
    DisplayOrder, IsActive, RequiredPermission
  )
  VALUES (
    N'grading-systems', N'EXAMINATION', N'Grading Scale', N'Grading Systems',
    N'/college/academic/masters/grading-systems', N'/college/academic/masters/grading-systems?limit=200', N'GradingId', N'REGISTRY',
    0, 0,
    N'["SystemName","GradeCode"]', NULL,
    N'[{"key":"SystemName","header":"System Name"},{"key":"GradeCode","header":"Grade"},{"key":"Range","header":"Percentage Range"},{"key":"GradePoint","header":"Grade Point"}]', N'[{"name":"systemName","col":"SystemName","label":"Grading System Name","required":true,"placeholder":"10-Point CGPA","defaultValue":"10-Point CGPA"},{"name":"gradeCode","col":"GradeCode","label":"Grade Code","required":true,"placeholder":"A+"},{"name":"minPct","col":"MinPct","label":"Min Percentage","required":true,"type":"number","defaultValue":90},{"name":"maxPct","col":"MaxPct","label":"Max Percentage","required":true,"type":"number","defaultValue":100},{"name":"gradePoint","col":"GradePoint","label":"Grade Point","type":"number","defaultValue":10},{"name":"remarks","col":"Remarks","label":"Remarks","placeholder":"Outstanding"}]',
    340, 1, N'ACADEMIC.VIEW'
  );

IF NOT EXISTS (SELECT 1 FROM dbo.MasterDefinitions WHERE MasterKey = N'marks-distributions')
  INSERT INTO dbo.MasterDefinitions (
    MasterKey, CategoryKey, Label, PluralLabel, Endpoint, LookupUrl, PkField, RenderMode,
    ExportEnabled, ImportEnabled, SearchKeysJson, FiltersJson, ColumnsJson, FieldsJson,
    DisplayOrder, IsActive, RequiredPermission
  )
  VALUES (
    N'marks-distributions', N'EXAMINATION', N'Marks Distribution', N'Marks Distributions',
    N'/college/academic/masters/marks-distributions', N'/college/academic/masters/marks-distributions?limit=200', N'DistributionId', N'REGISTRY',
    0, 0,
    N'["DistributionCode","DistributionName"]', NULL,
    N'[{"key":"DistributionCode","header":"Code"},{"key":"DistributionName","header":"Name"},{"key":"SubjectName","header":"Subject"},{"key":"ExamTypeName","header":"Exam Type"},{"key":"Split","header":"Int / Ext / Prac (Total)"}]', N'[{"name":"distributionCode","col":"DistributionCode","label":"Code","required":true,"placeholder":"MD-TH-100"},{"name":"distributionName","col":"DistributionName","label":"Distribution Name","required":true,"placeholder":"Theory 30-70 Split"},{"name":"subjectId","col":"SubjectId","displayCol":"SubjectName","label":"Subject (Optional)","type":"selectId","lookupKey":"subjects","optValue":"SubjectId","optLabel":"SubjectName"},{"name":"examTypeId","col":"ExamTypeId","displayCol":"ExamTypeName","label":"Exam Type (Optional)","type":"selectId","lookupKey":"examTypes","optValue":"ExamTypeId","optLabel":"ExamTypeName"},{"name":"internalMax","col":"InternalMax","label":"Internal Max","type":"number","defaultValue":30},{"name":"externalMax","col":"ExternalMax","label":"External Max","type":"number","defaultValue":70},{"name":"practicalMax","col":"PracticalMax","label":"Practical Max","type":"number","defaultValue":0},{"name":"totalMax","col":"TotalMax","label":"Total Max","type":"number","defaultValue":100}]',
    350, 1, N'ACADEMIC.VIEW'
  );

IF NOT EXISTS (SELECT 1 FROM dbo.MasterDefinitions WHERE MasterKey = N'result-rules')
  INSERT INTO dbo.MasterDefinitions (
    MasterKey, CategoryKey, Label, PluralLabel, Endpoint, LookupUrl, PkField, RenderMode,
    ExportEnabled, ImportEnabled, SearchKeysJson, FiltersJson, ColumnsJson, FieldsJson,
    DisplayOrder, IsActive, RequiredPermission
  )
  VALUES (
    N'result-rules', N'EXAMINATION', N'Result Rule', N'Result Rules',
    N'/college/academic/masters/result-rules', N'/college/academic/masters/result-rules?limit=200', N'ResultRuleId', N'REGISTRY',
    0, 0,
    N'["RuleCode","RuleName"]', NULL,
    N'[{"key":"RuleCode","header":"Code"},{"key":"RuleName","header":"Rule Name"},{"key":"CourseName","header":"Course"},{"key":"CalculationMethod","header":"Method"},{"key":"GraceMarksMax","header":"Max Grace"}]', N'[{"name":"ruleCode","col":"RuleCode","label":"Code","required":true,"placeholder":"RR-2026"},{"name":"ruleName","col":"RuleName","label":"Rule Name","required":true,"placeholder":"Standard CGPA Result Rule"},{"name":"regulationId","col":"RegulationId","displayCol":"RegulationName","label":"Regulation","type":"selectId","lookupKey":"regulations","optValue":"RegulationId","optLabel":"RegulationName"},{"name":"courseId","col":"CourseId","displayCol":"CourseName","label":"Course","type":"selectId","lookupKey":"courses","optValue":"CourseId","optLabel":"CourseName"},{"name":"calculationMethod","col":"CalculationMethod","label":"Calculation Method","type":"selectStatic","defaultValue":"PERCENTAGE_AND_CGPA","options":[{"value":"PERCENTAGE_AND_CGPA","label":"Percentage & CGPA"},{"value":"CGPA_ONLY","label":"CGPA Only"},{"value":"PERCENTAGE_ONLY","label":"Percentage Only"}]},{"name":"graceMarksMax","col":"GraceMarksMax","label":"Max Grace Marks","type":"number","defaultValue":0},{"name":"carryForwardAllowed","col":"CarryForwardAllowed","label":"Carry Forward / Backlogs Allowed","type":"checkbox","defaultChecked":true},{"name":"description","col":"Description","label":"Description","type":"textarea"}]',
    360, 1, N'ACADEMIC.VIEW'
  );

IF NOT EXISTS (SELECT 1 FROM dbo.MasterDefinitions WHERE MasterKey = N'passing-criteria')
  INSERT INTO dbo.MasterDefinitions (
    MasterKey, CategoryKey, Label, PluralLabel, Endpoint, LookupUrl, PkField, RenderMode,
    ExportEnabled, ImportEnabled, SearchKeysJson, FiltersJson, ColumnsJson, FieldsJson,
    DisplayOrder, IsActive, RequiredPermission
  )
  VALUES (
    N'passing-criteria', N'EXAMINATION', N'Passing Criteria', N'Passing Criteria',
    N'/college/academic/masters/passing-criteria', N'/college/academic/masters/passing-criteria?limit=200', N'PassingCriteriaId', N'REGISTRY',
    0, 0,
    N'["CriteriaCode","CriteriaName"]', NULL,
    N'[{"key":"CriteriaCode","header":"Code"},{"key":"CriteriaName","header":"Criteria Name"},{"key":"CourseName","header":"Course"},{"key":"MinAggregatePct","header":"Min Aggregate %"},{"key":"MinAttendancePct","header":"Min Attendance %"}]', N'[{"name":"criteriaCode","col":"CriteriaCode","label":"Code","required":true,"placeholder":"PASS-40"},{"name":"criteriaName","col":"CriteriaName","label":"Criteria Name","required":true,"placeholder":"Standard 40% Pass Rule"},{"name":"courseId","col":"CourseId","displayCol":"CourseName","label":"Course","type":"selectId","lookupKey":"courses","optValue":"CourseId","optLabel":"CourseName"},{"name":"subjectType","col":"SubjectType","label":"Subject Type","type":"selectStatic","defaultValue":"ALL","options":[{"value":"ALL","label":"All"},{"value":"THEORY","label":"Theory"},{"value":"PRACTICAL","label":"Practical"}]},{"name":"minInternalPct","col":"MinInternalPct","label":"Min Internal %","type":"number","defaultValue":40},{"name":"minExternalPct","col":"MinExternalPct","label":"Min External %","type":"number","defaultValue":40},{"name":"minPracticalPct","col":"MinPracticalPct","label":"Min Practical %","type":"number","defaultValue":40},{"name":"minAggregatePct","col":"MinAggregatePct","label":"Min Aggregate %","type":"number","defaultValue":40},{"name":"minAttendancePct","col":"MinAttendancePct","label":"Min Attendance %","type":"number","defaultValue":75}]',
    370, 1, N'ACADEMIC.VIEW'
  );

IF NOT EXISTS (SELECT 1 FROM dbo.LookupOptions WHERE LookupType = N'ACADEMIC_LOOKUP_URL' AND OptionValue = N'hodCandidates' AND CollegeId IS NULL)
  INSERT INTO dbo.LookupOptions (LookupType, OptionValue, OptionLabel, DisplayOrder, IsActive, CollegeId)
  VALUES (N'ACADEMIC_LOOKUP_URL', N'hodCandidates', N'/college/academic/hod-candidates', 1, 1, NULL);

IF NOT EXISTS (SELECT 1 FROM dbo.ReportDefinitions WHERE ReportKey = N'enquiries')
  INSERT INTO dbo.ReportDefinitions (ReportKey, Title, Scope, FiltersJson, ExportExcelEnabled, ExportPdfEnabled, RequiredPermission, DisplayOrder, IsActive)
  VALUES (N'enquiries', N'Enquiries Report', N'BOTH', N'["departmentId","courseId","sessionId","fromDate","toDate","search"]', 1, 1, N'REPORTS.VIEW', 10, 1);

IF NOT EXISTS (SELECT 1 FROM dbo.ReportDefinitions WHERE ReportKey = N'registrations')
  INSERT INTO dbo.ReportDefinitions (ReportKey, Title, Scope, FiltersJson, ExportExcelEnabled, ExportPdfEnabled, RequiredPermission, DisplayOrder, IsActive)
  VALUES (N'registrations', N'Registrations Report', N'BOTH', N'["departmentId","courseId","sessionId","fromDate","toDate","search"]', 1, 1, N'REPORTS.VIEW', 20, 1);

IF NOT EXISTS (SELECT 1 FROM dbo.ReportDefinitions WHERE ReportKey = N'admissions')
  INSERT INTO dbo.ReportDefinitions (ReportKey, Title, Scope, FiltersJson, ExportExcelEnabled, ExportPdfEnabled, RequiredPermission, DisplayOrder, IsActive)
  VALUES (N'admissions', N'Admissions Report', N'BOTH', N'["departmentId","courseId","classId","sessionId","semesterId","batchId","fromDate","toDate","search"]', 1, 1, N'REPORTS.VIEW', 30, 1);

IF NOT EXISTS (SELECT 1 FROM dbo.ReportDefinitions WHERE ReportKey = N'batch_admissions')
  INSERT INTO dbo.ReportDefinitions (ReportKey, Title, Scope, FiltersJson, ExportExcelEnabled, ExportPdfEnabled, RequiredPermission, DisplayOrder, IsActive)
  VALUES (N'batch_admissions', N'Batch-Wise Admissions', N'BOTH', N'["departmentId","courseId","sessionId","batchId","fromDate","toDate"]', 1, 1, N'REPORTS.VIEW', 40, 1);

IF NOT EXISTS (SELECT 1 FROM dbo.ReportDefinitions WHERE ReportKey = N'students')
  INSERT INTO dbo.ReportDefinitions (ReportKey, Title, Scope, FiltersJson, ExportExcelEnabled, ExportPdfEnabled, RequiredPermission, DisplayOrder, IsActive)
  VALUES (N'students', N'Students Report', N'BOTH', N'["departmentId","courseId","classId","sessionId","semesterId","batchId","fromDate","toDate","search"]', 1, 1, N'REPORTS.VIEW', 50, 1);

IF NOT EXISTS (SELECT 1 FROM dbo.ReportDefinitions WHERE ReportKey = N'batch_students')
  INSERT INTO dbo.ReportDefinitions (ReportKey, Title, Scope, FiltersJson, ExportExcelEnabled, ExportPdfEnabled, RequiredPermission, DisplayOrder, IsActive)
  VALUES (N'batch_students', N'Batch-Wise Students', N'BOTH', N'["departmentId","courseId","classId","sessionId","semesterId","batchId","search"]', 1, 1, N'REPORTS.VIEW', 60, 1);

IF NOT EXISTS (SELECT 1 FROM dbo.ReportDefinitions WHERE ReportKey = N'staff')
  INSERT INTO dbo.ReportDefinitions (ReportKey, Title, Scope, FiltersJson, ExportExcelEnabled, ExportPdfEnabled, RequiredPermission, DisplayOrder, IsActive)
  VALUES (N'staff', N'Staff Report', N'BOTH', N'["departmentId","fromDate","toDate","search"]', 1, 1, N'REPORTS.VIEW', 70, 1);

IF NOT EXISTS (SELECT 1 FROM dbo.ReportDefinitions WHERE ReportKey = N'attendance')
  INSERT INTO dbo.ReportDefinitions (ReportKey, Title, Scope, FiltersJson, ExportExcelEnabled, ExportPdfEnabled, RequiredPermission, DisplayOrder, IsActive)
  VALUES (N'attendance', N'Attendance Report', N'BOTH', N'["departmentId","courseId","classId","sessionId","semesterId","batchId","fromDate","toDate","search"]', 1, 1, N'REPORTS.VIEW', 80, 1);

IF NOT EXISTS (SELECT 1 FROM dbo.ReportDefinitions WHERE ReportKey = N'subjects')
  INSERT INTO dbo.ReportDefinitions (ReportKey, Title, Scope, FiltersJson, ExportExcelEnabled, ExportPdfEnabled, RequiredPermission, DisplayOrder, IsActive)
  VALUES (N'subjects', N'Subjects & Credits', N'BOTH', N'["departmentId","courseId","classId","semesterId","search"]', 1, 1, N'REPORTS.VIEW', 90, 1);

IF NOT EXISTS (SELECT 1 FROM dbo.ReportDefinitions WHERE ReportKey = N'assignments')
  INSERT INTO dbo.ReportDefinitions (ReportKey, Title, Scope, FiltersJson, ExportExcelEnabled, ExportPdfEnabled, RequiredPermission, DisplayOrder, IsActive)
  VALUES (N'assignments', N'Assignments Report', N'BOTH', N'["departmentId","classId","sessionId","semesterId","batchId","fromDate","toDate","search"]', 1, 1, N'REPORTS.VIEW', 100, 1);

IF NOT EXISTS (SELECT 1 FROM dbo.ReportDefinitions WHERE ReportKey = N'exam_results')
  INSERT INTO dbo.ReportDefinitions (ReportKey, Title, Scope, FiltersJson, ExportExcelEnabled, ExportPdfEnabled, RequiredPermission, DisplayOrder, IsActive)
  VALUES (N'exam_results', N'Examination Results', N'BOTH', N'["departmentId","courseId","classId","sessionId","semesterId","fromDate","toDate","search"]', 1, 1, N'REPORTS.VIEW', 110, 1);

IF NOT EXISTS (SELECT 1 FROM dbo.ReportDefinitions WHERE ReportKey = N'department_performance')
  INSERT INTO dbo.ReportDefinitions (ReportKey, Title, Scope, FiltersJson, ExportExcelEnabled, ExportPdfEnabled, RequiredPermission, DisplayOrder, IsActive)
  VALUES (N'department_performance', N'Department Performance', N'BOTH', N'["departmentId","fromDate","toDate","search"]', 1, 1, N'REPORTS.VIEW', 120, 1);

IF NOT EXISTS (SELECT 1 FROM dbo.LookupOptions WHERE LookupType = N'SUBJECT_TYPE' AND OptionValue = N'THEORY' AND CollegeId IS NULL)
  INSERT INTO dbo.LookupOptions (LookupType, OptionValue, OptionLabel, DisplayOrder, IsActive, CollegeId)
  VALUES (N'SUBJECT_TYPE', N'THEORY', N'Theory', 1, 1, NULL);

IF NOT EXISTS (SELECT 1 FROM dbo.LookupOptions WHERE LookupType = N'SUBJECT_TYPE' AND OptionValue = N'PRACTICAL' AND CollegeId IS NULL)
  INSERT INTO dbo.LookupOptions (LookupType, OptionValue, OptionLabel, DisplayOrder, IsActive, CollegeId)
  VALUES (N'SUBJECT_TYPE', N'PRACTICAL', N'Practical', 2, 1, NULL);

IF NOT EXISTS (SELECT 1 FROM dbo.LookupOptions WHERE LookupType = N'SUBJECT_TYPE' AND OptionValue = N'BOTH' AND CollegeId IS NULL)
  INSERT INTO dbo.LookupOptions (LookupType, OptionValue, OptionLabel, DisplayOrder, IsActive, CollegeId)
  VALUES (N'SUBJECT_TYPE', N'BOTH', N'Both', 3, 1, NULL);

IF NOT EXISTS (SELECT 1 FROM dbo.LookupOptions WHERE LookupType = N'DAY_OF_WEEK' AND OptionValue = N'MONDAY' AND CollegeId IS NULL)
  INSERT INTO dbo.LookupOptions (LookupType, OptionValue, OptionLabel, DisplayOrder, IsActive, CollegeId)
  VALUES (N'DAY_OF_WEEK', N'MONDAY', N'Monday', 1, 1, NULL);

IF NOT EXISTS (SELECT 1 FROM dbo.LookupOptions WHERE LookupType = N'DAY_OF_WEEK' AND OptionValue = N'TUESDAY' AND CollegeId IS NULL)
  INSERT INTO dbo.LookupOptions (LookupType, OptionValue, OptionLabel, DisplayOrder, IsActive, CollegeId)
  VALUES (N'DAY_OF_WEEK', N'TUESDAY', N'Tuesday', 2, 1, NULL);

IF NOT EXISTS (SELECT 1 FROM dbo.LookupOptions WHERE LookupType = N'DAY_OF_WEEK' AND OptionValue = N'WEDNESDAY' AND CollegeId IS NULL)
  INSERT INTO dbo.LookupOptions (LookupType, OptionValue, OptionLabel, DisplayOrder, IsActive, CollegeId)
  VALUES (N'DAY_OF_WEEK', N'WEDNESDAY', N'Wednesday', 3, 1, NULL);

IF NOT EXISTS (SELECT 1 FROM dbo.LookupOptions WHERE LookupType = N'DAY_OF_WEEK' AND OptionValue = N'THURSDAY' AND CollegeId IS NULL)
  INSERT INTO dbo.LookupOptions (LookupType, OptionValue, OptionLabel, DisplayOrder, IsActive, CollegeId)
  VALUES (N'DAY_OF_WEEK', N'THURSDAY', N'Thursday', 4, 1, NULL);

IF NOT EXISTS (SELECT 1 FROM dbo.LookupOptions WHERE LookupType = N'DAY_OF_WEEK' AND OptionValue = N'FRIDAY' AND CollegeId IS NULL)
  INSERT INTO dbo.LookupOptions (LookupType, OptionValue, OptionLabel, DisplayOrder, IsActive, CollegeId)
  VALUES (N'DAY_OF_WEEK', N'FRIDAY', N'Friday', 5, 1, NULL);

IF NOT EXISTS (SELECT 1 FROM dbo.LookupOptions WHERE LookupType = N'DAY_OF_WEEK' AND OptionValue = N'SATURDAY' AND CollegeId IS NULL)
  INSERT INTO dbo.LookupOptions (LookupType, OptionValue, OptionLabel, DisplayOrder, IsActive, CollegeId)
  VALUES (N'DAY_OF_WEEK', N'SATURDAY', N'Saturday', 6, 1, NULL);

IF NOT EXISTS (SELECT 1 FROM dbo.LookupOptions WHERE LookupType = N'EXAM_TYPE' AND OptionValue = N'INTERNAL' AND CollegeId IS NULL)
  INSERT INTO dbo.LookupOptions (LookupType, OptionValue, OptionLabel, DisplayOrder, IsActive, CollegeId)
  VALUES (N'EXAM_TYPE', N'INTERNAL', N'INTERNAL', 1, 1, NULL);

IF NOT EXISTS (SELECT 1 FROM dbo.LookupOptions WHERE LookupType = N'EXAM_TYPE' AND OptionValue = N'EXTERNAL' AND CollegeId IS NULL)
  INSERT INTO dbo.LookupOptions (LookupType, OptionValue, OptionLabel, DisplayOrder, IsActive, CollegeId)
  VALUES (N'EXAM_TYPE', N'EXTERNAL', N'EXTERNAL', 2, 1, NULL);

IF NOT EXISTS (SELECT 1 FROM dbo.LookupOptions WHERE LookupType = N'EXAM_TYPE' AND OptionValue = N'PRACTICAL' AND CollegeId IS NULL)
  INSERT INTO dbo.LookupOptions (LookupType, OptionValue, OptionLabel, DisplayOrder, IsActive, CollegeId)
  VALUES (N'EXAM_TYPE', N'PRACTICAL', N'PRACTICAL', 3, 1, NULL);

IF NOT EXISTS (SELECT 1 FROM dbo.LookupOptions WHERE LookupType = N'ATTENDANCE_STATUS' AND OptionValue = N'PRESENT' AND CollegeId IS NULL)
  INSERT INTO dbo.LookupOptions (LookupType, OptionValue, OptionLabel, DisplayOrder, IsActive, CollegeId)
  VALUES (N'ATTENDANCE_STATUS', N'PRESENT', N'PRESENT', 1, 1, NULL);

IF NOT EXISTS (SELECT 1 FROM dbo.LookupOptions WHERE LookupType = N'ATTENDANCE_STATUS' AND OptionValue = N'ABSENT' AND CollegeId IS NULL)
  INSERT INTO dbo.LookupOptions (LookupType, OptionValue, OptionLabel, DisplayOrder, IsActive, CollegeId)
  VALUES (N'ATTENDANCE_STATUS', N'ABSENT', N'ABSENT', 2, 1, NULL);

IF NOT EXISTS (SELECT 1 FROM dbo.LookupOptions WHERE LookupType = N'ATTENDANCE_STATUS' AND OptionValue = N'LEAVE' AND CollegeId IS NULL)
  INSERT INTO dbo.LookupOptions (LookupType, OptionValue, OptionLabel, DisplayOrder, IsActive, CollegeId)
  VALUES (N'ATTENDANCE_STATUS', N'LEAVE', N'LEAVE', 3, 1, NULL);

IF NOT EXISTS (SELECT 1 FROM dbo.LookupOptions WHERE LookupType = N'TARGET_AUDIENCE' AND OptionValue = N'ALL' AND CollegeId IS NULL)
  INSERT INTO dbo.LookupOptions (LookupType, OptionValue, OptionLabel, DisplayOrder, IsActive, CollegeId)
  VALUES (N'TARGET_AUDIENCE', N'ALL', N'ALL', 1, 1, NULL);

IF NOT EXISTS (SELECT 1 FROM dbo.LookupOptions WHERE LookupType = N'TARGET_AUDIENCE' AND OptionValue = N'STAFF' AND CollegeId IS NULL)
  INSERT INTO dbo.LookupOptions (LookupType, OptionValue, OptionLabel, DisplayOrder, IsActive, CollegeId)
  VALUES (N'TARGET_AUDIENCE', N'STAFF', N'STAFF', 2, 1, NULL);

IF NOT EXISTS (SELECT 1 FROM dbo.LookupOptions WHERE LookupType = N'TARGET_AUDIENCE' AND OptionValue = N'STUDENT' AND CollegeId IS NULL)
  INSERT INTO dbo.LookupOptions (LookupType, OptionValue, OptionLabel, DisplayOrder, IsActive, CollegeId)
  VALUES (N'TARGET_AUDIENCE', N'STUDENT', N'STUDENT', 3, 1, NULL);

IF NOT EXISTS (SELECT 1 FROM dbo.LookupOptions WHERE LookupType = N'DATA_SCOPE' AND OptionValue = N'COLLEGE' AND CollegeId IS NULL)
  INSERT INTO dbo.LookupOptions (LookupType, OptionValue, OptionLabel, DisplayOrder, IsActive, CollegeId)
  VALUES (N'DATA_SCOPE', N'COLLEGE', N'COLLEGE', 1, 1, NULL);

IF NOT EXISTS (SELECT 1 FROM dbo.LookupOptions WHERE LookupType = N'DATA_SCOPE' AND OptionValue = N'DEPARTMENT' AND CollegeId IS NULL)
  INSERT INTO dbo.LookupOptions (LookupType, OptionValue, OptionLabel, DisplayOrder, IsActive, CollegeId)
  VALUES (N'DATA_SCOPE', N'DEPARTMENT', N'DEPARTMENT', 2, 1, NULL);

IF NOT EXISTS (SELECT 1 FROM dbo.LookupOptions WHERE LookupType = N'DATA_SCOPE' AND OptionValue = N'ASSIGNED_CLASSES' AND CollegeId IS NULL)
  INSERT INTO dbo.LookupOptions (LookupType, OptionValue, OptionLabel, DisplayOrder, IsActive, CollegeId)
  VALUES (N'DATA_SCOPE', N'ASSIGNED_CLASSES', N'ASSIGNED_CLASSES', 3, 1, NULL);

IF NOT EXISTS (SELECT 1 FROM dbo.LookupOptions WHERE LookupType = N'DATA_SCOPE' AND OptionValue = N'SELF' AND CollegeId IS NULL)
  INSERT INTO dbo.LookupOptions (LookupType, OptionValue, OptionLabel, DisplayOrder, IsActive, CollegeId)
  VALUES (N'DATA_SCOPE', N'SELF', N'SELF', 4, 1, NULL);

IF NOT EXISTS (SELECT 1 FROM dbo.LookupOptions WHERE LookupType = N'USER_TYPE' AND OptionValue = N'COLLEGE_ADMIN' AND CollegeId IS NULL)
  INSERT INTO dbo.LookupOptions (LookupType, OptionValue, OptionLabel, DisplayOrder, IsActive, CollegeId)
  VALUES (N'USER_TYPE', N'COLLEGE_ADMIN', N'College Admin', 1, 1, NULL);

IF NOT EXISTS (SELECT 1 FROM dbo.LookupOptions WHERE LookupType = N'USER_TYPE' AND OptionValue = N'HOD' AND CollegeId IS NULL)
  INSERT INTO dbo.LookupOptions (LookupType, OptionValue, OptionLabel, DisplayOrder, IsActive, CollegeId)
  VALUES (N'USER_TYPE', N'HOD', N'HOD', 2, 1, NULL);

IF NOT EXISTS (SELECT 1 FROM dbo.LookupOptions WHERE LookupType = N'USER_TYPE' AND OptionValue = N'STAFF' AND CollegeId IS NULL)
  INSERT INTO dbo.LookupOptions (LookupType, OptionValue, OptionLabel, DisplayOrder, IsActive, CollegeId)
  VALUES (N'USER_TYPE', N'STAFF', N'Staff / Teacher', 3, 1, NULL);

IF NOT EXISTS (SELECT 1 FROM dbo.LookupOptions WHERE LookupType = N'USER_TYPE' AND OptionValue = N'STUDENT' AND CollegeId IS NULL)
  INSERT INTO dbo.LookupOptions (LookupType, OptionValue, OptionLabel, DisplayOrder, IsActive, CollegeId)
  VALUES (N'USER_TYPE', N'STUDENT', N'Student', 4, 1, NULL);

IF NOT EXISTS (SELECT 1 FROM dbo.LookupOptions WHERE LookupType = N'USER_TYPE' AND OptionValue = N'CUSTOM' AND CollegeId IS NULL)
  INSERT INTO dbo.LookupOptions (LookupType, OptionValue, OptionLabel, DisplayOrder, IsActive, CollegeId)
  VALUES (N'USER_TYPE', N'CUSTOM', N'Custom Role', 5, 1, NULL);

IF NOT EXISTS (SELECT 1 FROM dbo.LookupOptions WHERE LookupType = N'COLLEGE_STATUS' AND OptionValue = N'ACTIVE' AND CollegeId IS NULL)
  INSERT INTO dbo.LookupOptions (LookupType, OptionValue, OptionLabel, DisplayOrder, IsActive, CollegeId)
  VALUES (N'COLLEGE_STATUS', N'ACTIVE', N'ACTIVE', 1, 1, NULL);

IF NOT EXISTS (SELECT 1 FROM dbo.LookupOptions WHERE LookupType = N'COLLEGE_STATUS' AND OptionValue = N'INACTIVE' AND CollegeId IS NULL)
  INSERT INTO dbo.LookupOptions (LookupType, OptionValue, OptionLabel, DisplayOrder, IsActive, CollegeId)
  VALUES (N'COLLEGE_STATUS', N'INACTIVE', N'INACTIVE', 2, 1, NULL);

IF NOT EXISTS (SELECT 1 FROM dbo.LookupOptions WHERE LookupType = N'LOGIN_STATUS' AND OptionValue = N'SUCCESS' AND CollegeId IS NULL)
  INSERT INTO dbo.LookupOptions (LookupType, OptionValue, OptionLabel, DisplayOrder, IsActive, CollegeId)
  VALUES (N'LOGIN_STATUS', N'SUCCESS', N'SUCCESS', 1, 1, NULL);

IF NOT EXISTS (SELECT 1 FROM dbo.LookupOptions WHERE LookupType = N'LOGIN_STATUS' AND OptionValue = N'FAILED' AND CollegeId IS NULL)
  INSERT INTO dbo.LookupOptions (LookupType, OptionValue, OptionLabel, DisplayOrder, IsActive, CollegeId)
  VALUES (N'LOGIN_STATUS', N'FAILED', N'FAILED', 2, 1, NULL);

IF NOT EXISTS (SELECT 1 FROM dbo.LookupOptions WHERE LookupType = N'LOGIN_STATUS' AND OptionValue = N'LOCKED' AND CollegeId IS NULL)
  INSERT INTO dbo.LookupOptions (LookupType, OptionValue, OptionLabel, DisplayOrder, IsActive, CollegeId)
  VALUES (N'LOGIN_STATUS', N'LOCKED', N'LOCKED', 3, 1, NULL);

IF NOT EXISTS (SELECT 1 FROM dbo.LookupOptions WHERE LookupType = N'ENQUIRY_STATUS' AND OptionValue = N'NEW' AND CollegeId IS NULL)
  INSERT INTO dbo.LookupOptions (LookupType, OptionValue, OptionLabel, DisplayOrder, IsActive, CollegeId)
  VALUES (N'ENQUIRY_STATUS', N'NEW', N'NEW', 1, 1, NULL);

IF NOT EXISTS (SELECT 1 FROM dbo.LookupOptions WHERE LookupType = N'ENQUIRY_STATUS' AND OptionValue = N'CONTACTED' AND CollegeId IS NULL)
  INSERT INTO dbo.LookupOptions (LookupType, OptionValue, OptionLabel, DisplayOrder, IsActive, CollegeId)
  VALUES (N'ENQUIRY_STATUS', N'CONTACTED', N'CONTACTED', 2, 1, NULL);

IF NOT EXISTS (SELECT 1 FROM dbo.LookupOptions WHERE LookupType = N'ENQUIRY_STATUS' AND OptionValue = N'INTERESTED' AND CollegeId IS NULL)
  INSERT INTO dbo.LookupOptions (LookupType, OptionValue, OptionLabel, DisplayOrder, IsActive, CollegeId)
  VALUES (N'ENQUIRY_STATUS', N'INTERESTED', N'INTERESTED', 3, 1, NULL);

IF NOT EXISTS (SELECT 1 FROM dbo.LookupOptions WHERE LookupType = N'ENQUIRY_STATUS' AND OptionValue = N'FOLLOW_UP' AND CollegeId IS NULL)
  INSERT INTO dbo.LookupOptions (LookupType, OptionValue, OptionLabel, DisplayOrder, IsActive, CollegeId)
  VALUES (N'ENQUIRY_STATUS', N'FOLLOW_UP', N'FOLLOW_UP', 4, 1, NULL);

IF NOT EXISTS (SELECT 1 FROM dbo.LookupOptions WHERE LookupType = N'ENQUIRY_STATUS' AND OptionValue = N'NOT_INTERESTED' AND CollegeId IS NULL)
  INSERT INTO dbo.LookupOptions (LookupType, OptionValue, OptionLabel, DisplayOrder, IsActive, CollegeId)
  VALUES (N'ENQUIRY_STATUS', N'NOT_INTERESTED', N'NOT_INTERESTED', 5, 1, NULL);

IF NOT EXISTS (SELECT 1 FROM dbo.LookupOptions WHERE LookupType = N'ENQUIRY_STATUS' AND OptionValue = N'REGISTRATION' AND CollegeId IS NULL)
  INSERT INTO dbo.LookupOptions (LookupType, OptionValue, OptionLabel, DisplayOrder, IsActive, CollegeId)
  VALUES (N'ENQUIRY_STATUS', N'REGISTRATION', N'REGISTRATION', 6, 1, NULL);

IF NOT EXISTS (SELECT 1 FROM dbo.LookupOptions WHERE LookupType = N'ENQUIRY_STATUS' AND OptionValue = N'CONVERTED' AND CollegeId IS NULL)
  INSERT INTO dbo.LookupOptions (LookupType, OptionValue, OptionLabel, DisplayOrder, IsActive, CollegeId)
  VALUES (N'ENQUIRY_STATUS', N'CONVERTED', N'CONVERTED', 7, 1, NULL);

IF NOT EXISTS (SELECT 1 FROM dbo.LookupOptions WHERE LookupType = N'APPROVAL_STATUS' AND OptionValue = N'PENDING' AND CollegeId IS NULL)
  INSERT INTO dbo.LookupOptions (LookupType, OptionValue, OptionLabel, DisplayOrder, IsActive, CollegeId)
  VALUES (N'APPROVAL_STATUS', N'PENDING', N'PENDING', 1, 1, NULL);

IF NOT EXISTS (SELECT 1 FROM dbo.LookupOptions WHERE LookupType = N'APPROVAL_STATUS' AND OptionValue = N'APPROVED' AND CollegeId IS NULL)
  INSERT INTO dbo.LookupOptions (LookupType, OptionValue, OptionLabel, DisplayOrder, IsActive, CollegeId)
  VALUES (N'APPROVAL_STATUS', N'APPROVED', N'APPROVED', 2, 1, NULL);

IF NOT EXISTS (SELECT 1 FROM dbo.LookupOptions WHERE LookupType = N'APPROVAL_STATUS' AND OptionValue = N'REJECTED' AND CollegeId IS NULL)
  INSERT INTO dbo.LookupOptions (LookupType, OptionValue, OptionLabel, DisplayOrder, IsActive, CollegeId)
  VALUES (N'APPROVAL_STATUS', N'REJECTED', N'REJECTED', 3, 1, NULL);

IF NOT EXISTS (SELECT 1 FROM dbo.LookupOptions WHERE LookupType = N'ACTIVE_FILTER' AND OptionValue = N'ALL' AND CollegeId IS NULL)
  INSERT INTO dbo.LookupOptions (LookupType, OptionValue, OptionLabel, DisplayOrder, IsActive, CollegeId)
  VALUES (N'ACTIVE_FILTER', N'ALL', N'All Statuses', 1, 1, NULL);

IF NOT EXISTS (SELECT 1 FROM dbo.LookupOptions WHERE LookupType = N'ACTIVE_FILTER' AND OptionValue = N'ACTIVE' AND CollegeId IS NULL)
  INSERT INTO dbo.LookupOptions (LookupType, OptionValue, OptionLabel, DisplayOrder, IsActive, CollegeId)
  VALUES (N'ACTIVE_FILTER', N'ACTIVE', N'Active Only', 2, 1, NULL);

IF NOT EXISTS (SELECT 1 FROM dbo.LookupOptions WHERE LookupType = N'ACTIVE_FILTER' AND OptionValue = N'INACTIVE' AND CollegeId IS NULL)
  INSERT INTO dbo.LookupOptions (LookupType, OptionValue, OptionLabel, DisplayOrder, IsActive, CollegeId)
  VALUES (N'ACTIVE_FILTER', N'INACTIVE', N'Inactive Only', 3, 1, NULL);

IF NOT EXISTS (SELECT 1 FROM dbo.DashboardWidgets WHERE PanelKey = N'SUPER_ADMIN' AND WidgetKey = N'sa_total_colleges' AND CollegeId IS NULL)
  INSERT INTO dbo.DashboardWidgets (PanelKey, WidgetKey, Title, MetricKey, Icon, AccentClass, DisplayOrder, IsVisible, IsActive, CollegeId)
  VALUES (N'SUPER_ADMIN', N'sa_total_colleges', N'Total Colleges', N'TotalColleges', N'Building2', N'', 10, 1, 1, NULL);

IF NOT EXISTS (SELECT 1 FROM dbo.DashboardWidgets WHERE PanelKey = N'SUPER_ADMIN' AND WidgetKey = N'sa_total_users' AND CollegeId IS NULL)
  INSERT INTO dbo.DashboardWidgets (PanelKey, WidgetKey, Title, MetricKey, Icon, AccentClass, DisplayOrder, IsVisible, IsActive, CollegeId)
  VALUES (N'SUPER_ADMIN', N'sa_total_users', N'Total Users', N'TotalUsers', N'Users', N'bg-sky-50 text-sky-700', 20, 1, 1, NULL);

IF NOT EXISTS (SELECT 1 FROM dbo.DashboardWidgets WHERE PanelKey = N'SUPER_ADMIN' AND WidgetKey = N'sa_college_admins' AND CollegeId IS NULL)
  INSERT INTO dbo.DashboardWidgets (PanelKey, WidgetKey, Title, MetricKey, Icon, AccentClass, DisplayOrder, IsVisible, IsActive, CollegeId)
  VALUES (N'SUPER_ADMIN', N'sa_college_admins', N'College Admins', N'TotalCollegeAdmins', N'ShieldCheck', N'bg-indigo-50 text-indigo-700', 30, 1, 1, NULL);

IF NOT EXISTS (SELECT 1 FROM dbo.DashboardWidgets WHERE PanelKey = N'SUPER_ADMIN' AND WidgetKey = N'sa_total_students' AND CollegeId IS NULL)
  INSERT INTO dbo.DashboardWidgets (PanelKey, WidgetKey, Title, MetricKey, Icon, AccentClass, DisplayOrder, IsVisible, IsActive, CollegeId)
  VALUES (N'SUPER_ADMIN', N'sa_total_students', N'Total Students', N'TotalStudents', N'GraduationCap', N'bg-emerald-50 text-emerald-700', 40, 1, 1, NULL);

IF NOT EXISTS (SELECT 1 FROM dbo.DashboardWidgets WHERE PanelKey = N'SUPER_ADMIN' AND WidgetKey = N'sa_total_staff' AND CollegeId IS NULL)
  INSERT INTO dbo.DashboardWidgets (PanelKey, WidgetKey, Title, MetricKey, Icon, AccentClass, DisplayOrder, IsVisible, IsActive, CollegeId)
  VALUES (N'SUPER_ADMIN', N'sa_total_staff', N'Total Staff', N'TotalStaff', N'Users', N'bg-amber-50 text-amber-700', 50, 1, 1, NULL);

IF NOT EXISTS (SELECT 1 FROM dbo.DashboardWidgets WHERE PanelKey = N'COLLEGE_ADMIN' AND WidgetKey = N'ca_students' AND CollegeId IS NULL)
  INSERT INTO dbo.DashboardWidgets (PanelKey, WidgetKey, Title, MetricKey, Icon, AccentClass, DisplayOrder, IsVisible, IsActive, CollegeId)
  VALUES (N'COLLEGE_ADMIN', N'ca_students', N'Total Students', N'TotalStudents', N'Users', N'', 10, 1, 1, NULL);

IF NOT EXISTS (SELECT 1 FROM dbo.DashboardWidgets WHERE PanelKey = N'COLLEGE_ADMIN' AND WidgetKey = N'ca_staff' AND CollegeId IS NULL)
  INSERT INTO dbo.DashboardWidgets (PanelKey, WidgetKey, Title, MetricKey, Icon, AccentClass, DisplayOrder, IsVisible, IsActive, CollegeId)
  VALUES (N'COLLEGE_ADMIN', N'ca_staff', N'Total Staff', N'TotalStaff', N'UserCheck', N'bg-teal-50 text-teal-700', 20, 1, 1, NULL);

IF NOT EXISTS (SELECT 1 FROM dbo.DashboardWidgets WHERE PanelKey = N'COLLEGE_ADMIN' AND WidgetKey = N'ca_hods' AND CollegeId IS NULL)
  INSERT INTO dbo.DashboardWidgets (PanelKey, WidgetKey, Title, MetricKey, Icon, AccentClass, DisplayOrder, IsVisible, IsActive, CollegeId)
  VALUES (N'COLLEGE_ADMIN', N'ca_hods', N'HODs', N'TotalHods', N'ShieldCheck', N'bg-indigo-50 text-indigo-700', 30, 1, 1, NULL);

IF NOT EXISTS (SELECT 1 FROM dbo.DashboardWidgets WHERE PanelKey = N'COLLEGE_ADMIN' AND WidgetKey = N'ca_depts' AND CollegeId IS NULL)
  INSERT INTO dbo.DashboardWidgets (PanelKey, WidgetKey, Title, MetricKey, Icon, AccentClass, DisplayOrder, IsVisible, IsActive, CollegeId)
  VALUES (N'COLLEGE_ADMIN', N'ca_depts', N'Departments', N'TotalDepartments', N'Building2', N'bg-slate-100 text-slate-700', 40, 1, 1, NULL);

IF NOT EXISTS (SELECT 1 FROM dbo.DashboardWidgets WHERE PanelKey = N'COLLEGE_ADMIN' AND WidgetKey = N'ca_courses' AND CollegeId IS NULL)
  INSERT INTO dbo.DashboardWidgets (PanelKey, WidgetKey, Title, MetricKey, Icon, AccentClass, DisplayOrder, IsVisible, IsActive, CollegeId)
  VALUES (N'COLLEGE_ADMIN', N'ca_courses', N'Courses', N'TotalCourses', N'BookOpen', N'bg-blue-50 text-blue-700', 50, 1, 1, NULL);

IF NOT EXISTS (SELECT 1 FROM dbo.DashboardWidgets WHERE PanelKey = N'COLLEGE_ADMIN' AND WidgetKey = N'ca_classes' AND CollegeId IS NULL)
  INSERT INTO dbo.DashboardWidgets (PanelKey, WidgetKey, Title, MetricKey, Icon, AccentClass, DisplayOrder, IsVisible, IsActive, CollegeId)
  VALUES (N'COLLEGE_ADMIN', N'ca_classes', N'Classes', N'TotalClasses', N'Layers', N'', 60, 1, 1, NULL);

IF NOT EXISTS (SELECT 1 FROM dbo.DashboardWidgets WHERE PanelKey = N'COLLEGE_ADMIN' AND WidgetKey = N'ca_admissions' AND CollegeId IS NULL)
  INSERT INTO dbo.DashboardWidgets (PanelKey, WidgetKey, Title, MetricKey, Icon, AccentClass, DisplayOrder, IsVisible, IsActive, CollegeId)
  VALUES (N'COLLEGE_ADMIN', N'ca_admissions', N'Total Admissions', N'TotalAdmissions', N'GraduationCap', N'bg-emerald-50 text-emerald-700', 70, 1, 1, NULL);

IF NOT EXISTS (SELECT 1 FROM dbo.DashboardWidgets WHERE PanelKey = N'COLLEGE_ADMIN' AND WidgetKey = N'ca_enquiries' AND CollegeId IS NULL)
  INSERT INTO dbo.DashboardWidgets (PanelKey, WidgetKey, Title, MetricKey, Icon, AccentClass, DisplayOrder, IsVisible, IsActive, CollegeId)
  VALUES (N'COLLEGE_ADMIN', N'ca_enquiries', N'Total Enquiries', N'TotalEnquiries', N'PhoneIncoming', N'bg-amber-50 text-amber-700', 80, 1, 1, NULL);

IF NOT EXISTS (SELECT 1 FROM dbo.DashboardWidgets WHERE PanelKey = N'COLLEGE_ADMIN' AND WidgetKey = N'ca_registrations' AND CollegeId IS NULL)
  INSERT INTO dbo.DashboardWidgets (PanelKey, WidgetKey, Title, MetricKey, Icon, AccentClass, DisplayOrder, IsVisible, IsActive, CollegeId)
  VALUES (N'COLLEGE_ADMIN', N'ca_registrations', N'Registrations', N'TotalRegistrations', N'ClipboardList', N'bg-blue-50 text-blue-700', 90, 1, 1, NULL);

IF NOT EXISTS (SELECT 1 FROM dbo.DashboardWidgets WHERE PanelKey = N'COLLEGE_ADMIN' AND WidgetKey = N'ca_today_present' AND CollegeId IS NULL)
  INSERT INTO dbo.DashboardWidgets (PanelKey, WidgetKey, Title, MetricKey, Icon, AccentClass, DisplayOrder, IsVisible, IsActive, CollegeId)
  VALUES (N'COLLEGE_ADMIN', N'ca_today_present', N'Today Present', N'TodayPresentCount', N'CalendarCheck', N'bg-emerald-50 text-emerald-700', 100, 1, 1, NULL);

IF NOT EXISTS (SELECT 1 FROM dbo.DashboardWidgets WHERE PanelKey = N'COLLEGE_ADMIN' AND WidgetKey = N'ca_pending_assignments' AND CollegeId IS NULL)
  INSERT INTO dbo.DashboardWidgets (PanelKey, WidgetKey, Title, MetricKey, Icon, AccentClass, DisplayOrder, IsVisible, IsActive, CollegeId)
  VALUES (N'COLLEGE_ADMIN', N'ca_pending_assignments', N'Pending Assignments', N'PendingAssignments', N'FileText', N'bg-indigo-50 text-indigo-700', 110, 1, 1, NULL);

IF NOT EXISTS (SELECT 1 FROM dbo.DashboardWidgets WHERE PanelKey = N'COLLEGE_ADMIN' AND WidgetKey = N'ca_upcoming_exams' AND CollegeId IS NULL)
  INSERT INTO dbo.DashboardWidgets (PanelKey, WidgetKey, Title, MetricKey, Icon, AccentClass, DisplayOrder, IsVisible, IsActive, CollegeId)
  VALUES (N'COLLEGE_ADMIN', N'ca_upcoming_exams', N'Upcoming Exams', N'UpcomingExaminations', N'Award', N'bg-amber-50 text-amber-700', 120, 1, 1, NULL);
