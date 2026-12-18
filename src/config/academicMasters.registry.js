const { sql } = require('../database/queryExecutor');

/**
 * Frozen metadata registry for modular parameterized CRUD across Academic Structure,
 * Faculty & Staff, Student, Timetable, and Examination Masters.
 * All identifiers here are hardcoded server-side and NEVER come from user input.
 */
const MASTER_REGISTRY = {
  // --- Category 1: Academic Structure Masters ---
  regulations: {
    key: 'regulations',
    category: 'ACADEMIC_STRUCTURE',
    label: 'Academic Regulation',
    pluralLabel: 'Academic Regulations',
    table: 'dbo.AcademicRegulations',
    pk: 'RegulationId',
    codeCol: 'RegulationCode',
    codeField: 'regulationCode',
    searchCols: ['t.RegulationCode', 't.RegulationName'],
    orderBy: 't.EffectiveFromYear DESC, t.RegulationName ASC',
    fields: [
      { name: 'regulationCode', col: 'RegulationCode', type: () => sql.NVarChar(30), required: true, uppercase: true, max: 30 },
      { name: 'regulationName', col: 'RegulationName', type: () => sql.NVarChar(150), required: true, max: 150 },
      { name: 'effectiveFromYear', col: 'EffectiveFromYear', type: () => sql.Int, defaultVal: () => new Date().getFullYear() },
      { name: 'effectiveToYear', col: 'EffectiveToYear', type: () => sql.Int, defaultVal: () => null },
      { name: 'minAttendancePct', col: 'MinAttendancePct', type: () => sql.Decimal(5, 2), defaultVal: () => 75 },
      { name: 'description', col: 'Description', type: () => sql.NVarChar(500), defaultVal: () => null },
    ],
    refs: [
      { table: 'dbo.Batches', col: 'RegulationId', label: 'batches', softDeleteCol: 'IsDeleted' },
      { table: 'dbo.Classes', col: 'RegulationId', label: 'classes', softDeleteCol: 'IsDeleted' },
      { table: 'dbo.Subjects', col: 'RegulationId', label: 'subjects', softDeleteCol: 'IsDeleted' },
      { table: 'dbo.Curriculums', col: 'RegulationId', label: 'curriculums', softDeleteCol: 'IsDeleted' },
      { table: 'dbo.ResultRules', col: 'RegulationId', label: 'result rules', softDeleteCol: 'IsDeleted' },
    ],
  },

  shifts: {
    key: 'shifts',
    category: 'ACADEMIC_STRUCTURE',
    label: 'Shift',
    pluralLabel: 'Shifts',
    table: 'dbo.Shifts',
    pk: 'ShiftId',
    codeCol: 'ShiftCode',
    codeField: 'shiftCode',
    searchCols: ['t.ShiftCode', 't.ShiftName'],
    orderBy: 't.StartTime ASC, t.ShiftName ASC',
    fields: [
      { name: 'shiftCode', col: 'ShiftCode', type: () => sql.NVarChar(30), required: true, uppercase: true, max: 30 },
      { name: 'shiftName', col: 'ShiftName', type: () => sql.NVarChar(80), required: true, max: 80 },
      { name: 'startTime', col: 'StartTime', type: () => sql.NVarChar(10), required: true, defaultVal: () => '08:00' },
      { name: 'endTime', col: 'EndTime', type: () => sql.NVarChar(10), required: true, defaultVal: () => '14:00' },
      { name: 'description', col: 'Description', type: () => sql.NVarChar(300), defaultVal: () => null },
    ],
    refs: [
      { table: 'dbo.Classes', col: 'ShiftId', label: 'classes', softDeleteCol: 'IsDeleted' },
      { table: 'dbo.Students', col: 'ShiftId', label: 'students', softDeleteCol: 'IsDeleted' },
      { table: 'dbo.TimeSlots', col: 'ShiftId', label: 'time slots', softDeleteCol: 'IsDeleted' },
    ],
  },

  specializations: {
    key: 'specializations',
    category: 'ACADEMIC_STRUCTURE',
    label: 'Specialization',
    pluralLabel: 'Specializations',
    table: 'dbo.Specializations',
    pk: 'SpecializationId',
    codeCol: 'SpecializationCode',
    codeField: 'specializationCode',
    searchCols: ['t.SpecializationCode', 't.SpecializationName'],
    orderBy: 't.SpecializationName ASC',
    joins: `
      LEFT JOIN dbo.Departments dept ON dept.DepartmentId = t.DepartmentId
      LEFT JOIN dbo.Courses crs ON crs.CourseId = t.CourseId
    `,
    selectExtra: 'dept.DepartmentName, crs.CourseName, crs.CourseCode',
    filterCols: [
      { param: 'departmentId', col: 'DepartmentId', type: () => sql.Int },
      { param: 'courseId', col: 'CourseId', type: () => sql.Int },
    ],
    fields: [
      { name: 'specializationCode', col: 'SpecializationCode', type: () => sql.NVarChar(30), required: true, uppercase: true, max: 30 },
      { name: 'specializationName', col: 'SpecializationName', type: () => sql.NVarChar(150), required: true, max: 150 },
      { name: 'departmentId', col: 'DepartmentId', type: () => sql.Int, fkTable: 'Departments', defaultVal: () => null },
      { name: 'courseId', col: 'CourseId', type: () => sql.Int, fkTable: 'Courses', defaultVal: () => null },
      { name: 'description', col: 'Description', type: () => sql.NVarChar(500), defaultVal: () => null },
    ],
    refs: [
      { table: 'dbo.Batches', col: 'SpecializationId', label: 'batches', softDeleteCol: 'IsDeleted' },
      { table: 'dbo.Classes', col: 'SpecializationId', label: 'classes', softDeleteCol: 'IsDeleted' },
      { table: 'dbo.Subjects', col: 'SpecializationId', label: 'subjects', softDeleteCol: 'IsDeleted' },
      { table: 'dbo.Students', col: 'SpecializationId', label: 'students', softDeleteCol: 'IsDeleted' },
    ],
  },

  batches: {
    key: 'batches',
    category: 'ACADEMIC_STRUCTURE',
    label: 'Batch',
    pluralLabel: 'Batches',
    table: 'dbo.Batches',
    pk: 'BatchId',
    codeCol: 'BatchCode',
    codeField: 'batchCode',
    searchCols: ['t.BatchCode', 't.BatchName'],
    orderBy: 't.StartYear DESC, t.BatchName ASC',
    joins: `
      LEFT JOIN dbo.Departments dept ON dept.DepartmentId = t.DepartmentId
      INNER JOIN dbo.Courses crs ON crs.CourseId = t.CourseId
      LEFT JOIN dbo.Specializations sp ON sp.SpecializationId = t.SpecializationId
      INNER JOIN dbo.AcademicSessions ses ON ses.SessionId = t.SessionId
      LEFT JOIN dbo.Classes cl ON cl.ClassId = t.ClassId
      LEFT JOIN dbo.AcademicRegulations reg ON reg.RegulationId = t.RegulationId
      LEFT JOIN dbo.Staff st ON st.StaffId = t.CoordinatorStaffId
    `,
    selectExtra: `
      dept.DepartmentName, crs.CourseName, crs.CourseCode, sp.SpecializationName,
      ses.SessionName, cl.ClassName, reg.RegulationName, st.FullName AS CoordinatorName,
      (SELECT COUNT(*) FROM dbo.Students stu WHERE stu.CollegeId = t.CollegeId AND (stu.BatchId = t.BatchId OR stu.AdmissionBatch = t.BatchName OR stu.AdmissionBatch = t.BatchCode) AND stu.IsDeleted = 0) AS StudentCount
    `,
    filterCols: [
      { param: 'sessionId', col: 'SessionId', type: () => sql.Int },
      { param: 'departmentId', col: 'DepartmentId', type: () => sql.Int },
      { param: 'courseId', col: 'CourseId', type: () => sql.Int },
      { param: 'classId', col: 'ClassId', type: () => sql.Int },
    ],
    fields: [
      { name: 'batchName', col: 'BatchName', type: () => sql.NVarChar(100), required: true, max: 100 },
      { name: 'batchCode', col: 'BatchCode', type: () => sql.NVarChar(40), required: true, uppercase: true, max: 40 },
      { name: 'departmentId', col: 'DepartmentId', type: () => sql.Int, fkTable: 'Departments', defaultVal: () => null },
      { name: 'courseId', col: 'CourseId', type: () => sql.Int, fkTable: 'Courses', required: true },
      { name: 'specializationId', col: 'SpecializationId', type: () => sql.Int, fkTable: 'Specializations', defaultVal: () => null },
      { name: 'sessionId', col: 'SessionId', type: () => sql.Int, fkTable: 'AcademicSessions', required: true },
      { name: 'startYear', col: 'StartYear', type: () => sql.Int, required: true },
      { name: 'endYear', col: 'EndYear', type: () => sql.Int, required: true },
      { name: 'classId', col: 'ClassId', type: () => sql.Int, fkTable: 'Classes', defaultVal: () => null },
      { name: 'regulationId', col: 'RegulationId', type: () => sql.Int, fkTable: 'AcademicRegulations', defaultVal: () => null },
      { name: 'coordinatorStaffId', col: 'CoordinatorStaffId', type: () => sql.Int, fkTable: 'Staff', defaultVal: () => null },
    ],
    refs: [
      { table: 'dbo.Students', col: 'BatchId', label: 'students', softDeleteCol: 'IsDeleted' },
      { table: 'dbo.Admissions', col: 'BatchId', label: 'admissions', softDeleteCol: 'IsDeleted' },
      { table: 'dbo.Semesters', col: 'BatchId', label: 'semesters', softDeleteCol: 'IsDeleted' },
      { table: 'dbo.Sections', col: 'BatchId', label: 'sections', softDeleteCol: 'IsDeleted' },
      { table: 'dbo.StaffSubjectAllocations', col: 'BatchId', label: 'staff allocations', activeCol: 'IsActive' },
      { table: 'dbo.Timetables', col: 'BatchId', label: 'timetables', softDeleteCol: 'IsDeleted' },
      { table: 'dbo.Attendance', col: 'BatchId', label: 'attendance records', softDeleteCol: 'IsDeleted' },
      { table: 'dbo.Examinations', col: 'BatchId', label: 'examinations', softDeleteCol: 'IsDeleted' },
    ],
  },

  curriculums: {
    key: 'curriculums',
    category: 'ACADEMIC_STRUCTURE',
    label: 'Curriculum / Syllabus',
    pluralLabel: 'Curriculums & Syllabi',
    table: 'dbo.Curriculums',
    pk: 'CurriculumId',
    codeCol: 'CurriculumCode',
    codeField: 'curriculumCode',
    searchCols: ['t.CurriculumCode', 't.Title'],
    orderBy: 't.CreatedAt DESC',
    joins: `
      LEFT JOIN dbo.Courses crs ON crs.CourseId = t.CourseId
      LEFT JOIN dbo.Specializations sp ON sp.SpecializationId = t.SpecializationId
      LEFT JOIN dbo.AcademicRegulations reg ON reg.RegulationId = t.RegulationId
      LEFT JOIN dbo.Semesters sem ON sem.SemesterId = t.SemesterId
      LEFT JOIN dbo.Subjects sub ON sub.SubjectId = t.SubjectId
    `,
    selectExtra: 'crs.CourseName, sp.SpecializationName, reg.RegulationName, sem.SemesterName, sub.SubjectName',
    filterCols: [
      { param: 'courseId', col: 'CourseId', type: () => sql.Int },
      { param: 'semesterId', col: 'SemesterId', type: () => sql.Int },
      { param: 'regulationId', col: 'RegulationId', type: () => sql.Int },
    ],
    fields: [
      { name: 'curriculumCode', col: 'CurriculumCode', type: () => sql.NVarChar(40), required: true, uppercase: true, max: 40 },
      { name: 'title', col: 'Title', type: () => sql.NVarChar(180), required: true, max: 180 },
      { name: 'courseId', col: 'CourseId', type: () => sql.Int, fkTable: 'Courses', defaultVal: () => null },
      { name: 'specializationId', col: 'SpecializationId', type: () => sql.Int, fkTable: 'Specializations', defaultVal: () => null },
      { name: 'regulationId', col: 'RegulationId', type: () => sql.Int, fkTable: 'AcademicRegulations', defaultVal: () => null },
      { name: 'semesterId', col: 'SemesterId', type: () => sql.Int, fkTable: 'Semesters', defaultVal: () => null },
      { name: 'subjectId', col: 'SubjectId', type: () => sql.Int, fkTable: 'Subjects', defaultVal: () => null },
      { name: 'academicYear', col: 'AcademicYear', type: () => sql.NVarChar(30), defaultVal: () => null },
      { name: 'credits', col: 'Credits', type: () => sql.Decimal(5, 1), defaultVal: () => 4 },
      { name: 'syllabusContent', col: 'SyllabusContent', type: () => sql.NVarChar(sql.MAX), defaultVal: () => null },
    ],
    refs: [],
  },

  // --- Category 2: Faculty and Staff Masters ---
  designations: {
    key: 'designations',
    category: 'FACULTY_STAFF',
    label: 'Designation',
    pluralLabel: 'Designations',
    table: 'dbo.Designations',
    pk: 'DesignationId',
    codeCol: 'DesignationCode',
    codeField: 'designationCode',
    searchCols: ['t.DesignationCode', 't.DesignationName'],
    orderBy: 't.HierarchyLevel ASC, t.DesignationName ASC',
    fields: [
      { name: 'designationCode', col: 'DesignationCode', type: () => sql.NVarChar(30), required: true, uppercase: true, max: 30 },
      { name: 'designationName', col: 'DesignationName', type: () => sql.NVarChar(120), required: true, max: 120 },
      { name: 'hierarchyLevel', col: 'HierarchyLevel', type: () => sql.Int, defaultVal: () => 5 },
      { name: 'description', col: 'Description', type: () => sql.NVarChar(300), defaultVal: () => null },
    ],
    refs: [{ table: 'dbo.Staff', col: 'DesignationId', label: 'staff profiles', softDeleteCol: 'IsDeleted' }],
  },

  'faculty-types': {
    key: 'faculty-types',
    category: 'FACULTY_STAFF',
    label: 'Faculty Type',
    pluralLabel: 'Faculty Types',
    table: 'dbo.FacultyTypes',
    pk: 'FacultyTypeId',
    codeCol: 'TypeCode',
    codeField: 'typeCode',
    searchCols: ['t.TypeCode', 't.TypeName'],
    orderBy: 't.TypeName ASC',
    fields: [
      { name: 'typeCode', col: 'TypeCode', type: () => sql.NVarChar(30), required: true, uppercase: true, max: 30 },
      { name: 'typeName', col: 'TypeName', type: () => sql.NVarChar(100), required: true, max: 100 },
      { name: 'description', col: 'Description', type: () => sql.NVarChar(300), defaultVal: () => null },
    ],
    refs: [{ table: 'dbo.Staff', col: 'FacultyTypeId', label: 'staff profiles', softDeleteCol: 'IsDeleted' }],
  },

  'faculty-categories': {
    key: 'faculty-categories',
    category: 'FACULTY_STAFF',
    label: 'Faculty Category',
    pluralLabel: 'Faculty Categories',
    table: 'dbo.FacultyCategories',
    pk: 'FacultyCategoryId',
    codeCol: 'CategoryCode',
    codeField: 'categoryCode',
    searchCols: ['t.CategoryCode', 't.CategoryName'],
    orderBy: 't.CategoryName ASC',
    fields: [
      { name: 'categoryCode', col: 'CategoryCode', type: () => sql.NVarChar(30), required: true, uppercase: true, max: 30 },
      { name: 'categoryName', col: 'CategoryName', type: () => sql.NVarChar(100), required: true, max: 100 },
      { name: 'description', col: 'Description', type: () => sql.NVarChar(300), defaultVal: () => null },
    ],
    refs: [{ table: 'dbo.Staff', col: 'FacultyCategoryId', label: 'staff profiles', softDeleteCol: 'IsDeleted' }],
  },

  'class-coordinators': {
    key: 'class-coordinators',
    category: 'FACULTY_STAFF',
    label: 'Class Coordinator',
    pluralLabel: 'Class Coordinators',
    table: 'dbo.ClassCoordinators',
    pk: 'CoordinatorId',
    codeCol: 'CoordinatorCode',
    codeField: 'coordinatorCode',
    searchCols: ['t.CoordinatorCode', 'st.FullName', 'cl.ClassName'],
    orderBy: 't.CreatedAt DESC',
    joins: `
      INNER JOIN dbo.AcademicSessions ses ON ses.SessionId = t.SessionId
      LEFT JOIN dbo.Departments dept ON dept.DepartmentId = t.DepartmentId
      LEFT JOIN dbo.Courses crs ON crs.CourseId = t.CourseId
      LEFT JOIN dbo.Batches bt ON bt.BatchId = t.BatchId
      LEFT JOIN dbo.Classes cl ON cl.ClassId = t.ClassId
      LEFT JOIN dbo.Semesters sem ON sem.SemesterId = t.SemesterId
      LEFT JOIN dbo.Sections sec ON sec.SectionId = t.SectionId
      INNER JOIN dbo.Staff st ON st.StaffId = t.StaffId
    `,
    selectExtra: 'ses.SessionName, dept.DepartmentName, crs.CourseName, bt.BatchName, cl.ClassName, sem.SemesterName, sec.SectionName, st.FullName AS StaffName, st.StaffCode',
    filterCols: [
      { param: 'sessionId', col: 'SessionId', type: () => sql.Int },
      { param: 'classId', col: 'ClassId', type: () => sql.Int },
      { param: 'batchId', col: 'BatchId', type: () => sql.Int },
      { param: 'staffId', col: 'StaffId', type: () => sql.Int },
    ],
    fields: [
      { name: 'coordinatorCode', col: 'CoordinatorCode', type: () => sql.NVarChar(40), required: true, uppercase: true, max: 40 },
      { name: 'sessionId', col: 'SessionId', type: () => sql.Int, fkTable: 'AcademicSessions', required: true },
      { name: 'departmentId', col: 'DepartmentId', type: () => sql.Int, fkTable: 'Departments', defaultVal: () => null },
      { name: 'courseId', col: 'CourseId', type: () => sql.Int, fkTable: 'Courses', defaultVal: () => null },
      { name: 'batchId', col: 'BatchId', type: () => sql.Int, fkTable: 'Batches', defaultVal: () => null },
      { name: 'classId', col: 'ClassId', type: () => sql.Int, fkTable: 'Classes', defaultVal: () => null },
      { name: 'semesterId', col: 'SemesterId', type: () => sql.Int, fkTable: 'Semesters', defaultVal: () => null },
      { name: 'sectionId', col: 'SectionId', type: () => sql.Int, fkTable: 'Sections', defaultVal: () => null },
      { name: 'staffId', col: 'StaffId', type: () => sql.Int, fkTable: 'Staff', required: true },
      { name: 'roleType', col: 'RoleType', type: () => sql.NVarChar(30), defaultVal: () => 'CLASS_COORDINATOR' },
      { name: 'remarks', col: 'Remarks', type: () => sql.NVarChar(300), defaultVal: () => null },
    ],
    refs: [],
  },

  'hod-assignments': {
    key: 'hod-assignments',
    category: 'FACULTY_STAFF',
    label: 'HOD Assignment',
    pluralLabel: 'HOD Assignments',
    table: 'dbo.HodAssignments',
    pk: 'HodAssignmentId',
    codeCol: 'AssignmentCode',
    codeField: 'assignmentCode',
    searchCols: ['t.AssignmentCode', 'dept.DepartmentName', 'u.FullName'],
    orderBy: 't.AssignedFrom DESC, t.HodAssignmentId DESC',
    joins: `
      INNER JOIN dbo.Departments dept ON dept.DepartmentId = t.DepartmentId
      LEFT JOIN dbo.Staff st ON st.StaffId = t.StaffId
      INNER JOIN dbo.Users u ON u.UserId = t.UserId
      LEFT JOIN dbo.AcademicSessions ses ON ses.SessionId = t.SessionId
    `,
    selectExtra: 'dept.DepartmentName, dept.DepartmentCode, st.FullName AS StaffName, u.FullName AS HodName, u.Username AS HodUsername, ses.SessionName',
    filterCols: [
      { param: 'departmentId', col: 'DepartmentId', type: () => sql.Int },
      { param: 'sessionId', col: 'SessionId', type: () => sql.Int },
    ],
    fields: [
      { name: 'assignmentCode', col: 'AssignmentCode', type: () => sql.NVarChar(40), required: true, uppercase: true, max: 40 },
      { name: 'departmentId', col: 'DepartmentId', type: () => sql.Int, fkTable: 'Departments', required: true },
      { name: 'staffId', col: 'StaffId', type: () => sql.Int, fkTable: 'Staff', defaultVal: () => null },
      { name: 'userId', col: 'UserId', type: () => sql.Int, fkTable: 'Users', required: true },
      { name: 'sessionId', col: 'SessionId', type: () => sql.Int, fkTable: 'AcademicSessions', defaultVal: () => null },
      { name: 'assignedFrom', col: 'AssignedFrom', type: () => sql.Date, defaultVal: () => new Date().toISOString().slice(0, 10) },
      { name: 'assignedTo', col: 'AssignedTo', type: () => sql.Date, defaultVal: () => null },
      { name: 'remarks', col: 'Remarks', type: () => sql.NVarChar(300), defaultVal: () => null },
    ],
    refs: [],
  },

  // --- Category 3: Student Masters ---
  'admission-types': {
    key: 'admission-types',
    category: 'STUDENT',
    label: 'Admission Type',
    pluralLabel: 'Admission Types',
    table: 'dbo.AdmissionTypes',
    pk: 'AdmissionTypeId',
    codeCol: 'TypeCode',
    codeField: 'typeCode',
    searchCols: ['t.TypeCode', 't.TypeName'],
    orderBy: 't.TypeName ASC',
    fields: [
      { name: 'typeCode', col: 'TypeCode', type: () => sql.NVarChar(30), required: true, uppercase: true, max: 30 },
      { name: 'typeName', col: 'TypeName', type: () => sql.NVarChar(100), required: true, max: 100 },
      { name: 'description', col: 'Description', type: () => sql.NVarChar(300), defaultVal: () => null },
    ],
    refs: [
      { table: 'dbo.Admissions', col: 'AdmissionTypeId', label: 'admissions', softDeleteCol: 'IsDeleted' },
      { table: 'dbo.Students', col: 'AdmissionTypeId', label: 'students', softDeleteCol: 'IsDeleted' },
    ],
  },

  'student-categories': {
    key: 'student-categories',
    category: 'STUDENT',
    label: 'Student Category',
    pluralLabel: 'Student Categories',
    table: 'dbo.StudentCategories',
    pk: 'StudentCategoryId',
    codeCol: 'CategoryCode',
    codeField: 'categoryCode',
    searchCols: ['t.CategoryCode', 't.CategoryName'],
    orderBy: 't.CategoryName ASC',
    fields: [
      { name: 'categoryCode', col: 'CategoryCode', type: () => sql.NVarChar(30), required: true, uppercase: true, max: 30 },
      { name: 'categoryName', col: 'CategoryName', type: () => sql.NVarChar(100), required: true, max: 100 },
      { name: 'description', col: 'Description', type: () => sql.NVarChar(300), defaultVal: () => null },
    ],
    refs: [
      { table: 'dbo.Admissions', col: 'StudentCategoryId', label: 'admissions', softDeleteCol: 'IsDeleted' },
      { table: 'dbo.Students', col: 'StudentCategoryId', label: 'students', softDeleteCol: 'IsDeleted' },
    ],
  },

  'student-statuses': {
    key: 'student-statuses',
    category: 'STUDENT',
    label: 'Student Status',
    pluralLabel: 'Student Statuses',
    table: 'dbo.StudentStatusMasters',
    pk: 'StatusMasterId',
    codeCol: 'StatusCode',
    codeField: 'statusCode',
    searchCols: ['t.StatusCode', 't.StatusName'],
    orderBy: 't.StatusName ASC',
    fields: [
      { name: 'statusCode', col: 'StatusCode', type: () => sql.NVarChar(30), required: true, uppercase: true, max: 30 },
      { name: 'statusName', col: 'StatusName', type: () => sql.NVarChar(100), required: true, max: 100 },
      { name: 'description', col: 'Description', type: () => sql.NVarChar(300), defaultVal: () => null },
    ],
    refs: [],
  },

  'document-types': {
    key: 'document-types',
    category: 'STUDENT',
    label: 'Document Type',
    pluralLabel: 'Document Types',
    table: 'dbo.DocumentTypes',
    pk: 'DocumentTypeId',
    codeCol: 'DocTypeCode',
    codeField: 'docTypeCode',
    searchCols: ['t.DocTypeCode', 't.DocTypeName'],
    orderBy: 't.DocTypeName ASC',
    fields: [
      { name: 'docTypeCode', col: 'DocTypeCode', type: () => sql.NVarChar(30), required: true, uppercase: true, max: 30 },
      { name: 'docTypeName', col: 'DocTypeName', type: () => sql.NVarChar(120), required: true, max: 120 },
      { name: 'applicableTo', col: 'ApplicableTo', type: () => sql.NVarChar(20), defaultVal: () => 'STUDENT' },
      { name: 'isMandatory', col: 'IsMandatory', type: () => sql.Bit, defaultVal: () => false },
      { name: 'description', col: 'Description', type: () => sql.NVarChar(300), defaultVal: () => null },
    ],
    refs: [],
  },

  'student-houses': {
    key: 'student-houses',
    category: 'STUDENT',
    label: 'Student House / Group',
    pluralLabel: 'Student Houses / Groups',
    table: 'dbo.StudentHouses',
    pk: 'HouseId',
    codeCol: 'HouseCode',
    codeField: 'houseCode',
    searchCols: ['t.HouseCode', 't.HouseName'],
    orderBy: 't.HouseName ASC',
    fields: [
      { name: 'houseCode', col: 'HouseCode', type: () => sql.NVarChar(30), required: true, uppercase: true, max: 30 },
      { name: 'houseName', col: 'HouseName', type: () => sql.NVarChar(100), required: true, max: 100 },
      { name: 'colorHex', col: 'ColorHex', type: () => sql.NVarChar(20), defaultVal: () => null },
      { name: 'description', col: 'Description', type: () => sql.NVarChar(300), defaultVal: () => null },
    ],
    refs: [
      { table: 'dbo.Admissions', col: 'HouseId', label: 'admissions', softDeleteCol: 'IsDeleted' },
      { table: 'dbo.Students', col: 'HouseId', label: 'students', softDeleteCol: 'IsDeleted' },
    ],
  },

  // --- Category 4: Timetable Masters ---
  buildings: {
    key: 'buildings',
    category: 'TIMETABLE',
    label: 'Building / Block',
    pluralLabel: 'Buildings / Blocks',
    table: 'dbo.Buildings',
    pk: 'BuildingId',
    codeCol: 'BuildingCode',
    codeField: 'buildingCode',
    searchCols: ['t.BuildingCode', 't.BuildingName'],
    orderBy: 't.BuildingName ASC',
    fields: [
      { name: 'buildingCode', col: 'BuildingCode', type: () => sql.NVarChar(30), required: true, uppercase: true, max: 30 },
      { name: 'buildingName', col: 'BuildingName', type: () => sql.NVarChar(120), required: true, max: 120 },
      { name: 'floorsCount', col: 'FloorsCount', type: () => sql.Int, defaultVal: () => 1 },
      { name: 'description', col: 'Description', type: () => sql.NVarChar(300), defaultVal: () => null },
    ],
    refs: [
      { table: 'dbo.Classrooms', col: 'BuildingId', label: 'classrooms', softDeleteCol: 'IsDeleted' },
      { table: 'dbo.Laboratories', col: 'BuildingId', label: 'laboratories', softDeleteCol: 'IsDeleted' },
    ],
  },

  classrooms: {
    key: 'classrooms',
    category: 'TIMETABLE',
    label: 'Classroom',
    pluralLabel: 'Classrooms',
    table: 'dbo.Classrooms',
    pk: 'ClassroomId',
    codeCol: 'RoomCode',
    codeField: 'roomCode',
    searchCols: ['t.RoomCode', 't.RoomName'],
    orderBy: 't.RoomCode ASC',
    joins: 'LEFT JOIN dbo.Buildings bld ON bld.BuildingId = t.BuildingId',
    selectExtra: 'bld.BuildingName, bld.BuildingCode',
    filterCols: [{ param: 'buildingId', col: 'BuildingId', type: () => sql.Int }],
    fields: [
      { name: 'roomCode', col: 'RoomCode', type: () => sql.NVarChar(30), required: true, uppercase: true, max: 30 },
      { name: 'roomName', col: 'RoomName', type: () => sql.NVarChar(120), required: true, max: 120 },
      { name: 'buildingId', col: 'BuildingId', type: () => sql.Int, fkTable: 'Buildings', defaultVal: () => null },
      { name: 'floorNo', col: 'FloorNo', type: () => sql.NVarChar(20), defaultVal: () => null },
      { name: 'capacity', col: 'Capacity', type: () => sql.Int, defaultVal: () => 60 },
      { name: 'hasProjector', col: 'HasProjector', type: () => sql.Bit, defaultVal: () => false },
    ],
    refs: [{ table: 'dbo.Timetables', col: 'ClassroomId', label: 'timetable slots', softDeleteCol: 'IsDeleted' }],
  },

  laboratories: {
    key: 'laboratories',
    category: 'TIMETABLE',
    label: 'Laboratory',
    pluralLabel: 'Laboratories',
    table: 'dbo.Laboratories',
    pk: 'LabId',
    codeCol: 'LabCode',
    codeField: 'labCode',
    searchCols: ['t.LabCode', 't.LabName'],
    orderBy: 't.LabCode ASC',
    joins: `
      LEFT JOIN dbo.Departments dept ON dept.DepartmentId = t.DepartmentId
      LEFT JOIN dbo.Buildings bld ON bld.BuildingId = t.BuildingId
    `,
    selectExtra: 'dept.DepartmentName, bld.BuildingName',
    filterCols: [
      { param: 'departmentId', col: 'DepartmentId', type: () => sql.Int },
      { param: 'buildingId', col: 'BuildingId', type: () => sql.Int },
    ],
    fields: [
      { name: 'labCode', col: 'LabCode', type: () => sql.NVarChar(30), required: true, uppercase: true, max: 30 },
      { name: 'labName', col: 'LabName', type: () => sql.NVarChar(120), required: true, max: 120 },
      { name: 'departmentId', col: 'DepartmentId', type: () => sql.Int, fkTable: 'Departments', defaultVal: () => null },
      { name: 'buildingId', col: 'BuildingId', type: () => sql.Int, fkTable: 'Buildings', defaultVal: () => null },
      { name: 'floorNo', col: 'FloorNo', type: () => sql.NVarChar(20), defaultVal: () => null },
      { name: 'capacity', col: 'Capacity', type: () => sql.Int, defaultVal: () => 30 },
      { name: 'equipmentNotes', col: 'EquipmentNotes', type: () => sql.NVarChar(400), defaultVal: () => null },
    ],
    refs: [{ table: 'dbo.Timetables', col: 'LabId', label: 'timetable slots', softDeleteCol: 'IsDeleted' }],
  },

  'working-days': {
    key: 'working-days',
    category: 'TIMETABLE',
    label: 'Working Day',
    pluralLabel: 'Working Days',
    table: 'dbo.WorkingDays',
    pk: 'WorkingDayId',
    codeCol: 'DayCode',
    codeField: 'dayCode',
    searchCols: ['t.DayCode', 't.DayName'],
    orderBy: 't.DayOrder ASC',
    fields: [
      { name: 'dayCode', col: 'DayCode', type: () => sql.NVarChar(20), required: true, uppercase: true, max: 20 },
      { name: 'dayName', col: 'DayName', type: () => sql.NVarChar(30), required: true, max: 30 },
      { name: 'dayOrder', col: 'DayOrder', type: () => sql.Int, defaultVal: () => 1 },
      { name: 'isWorking', col: 'IsWorking', type: () => sql.Bit, defaultVal: () => true },
    ],
    refs: [{ table: 'dbo.Timetables', col: 'WorkingDayId', label: 'timetable slots', softDeleteCol: 'IsDeleted' }],
  },

  'lecture-periods': {
    key: 'lecture-periods',
    category: 'TIMETABLE',
    label: 'Lecture Period',
    pluralLabel: 'Lecture Periods',
    table: 'dbo.LecturePeriods',
    pk: 'PeriodId',
    codeCol: 'PeriodCode',
    codeField: 'periodCode',
    searchCols: ['t.PeriodCode', 't.PeriodName'],
    orderBy: 't.PeriodOrder ASC',
    fields: [
      { name: 'periodCode', col: 'PeriodCode', type: () => sql.NVarChar(30), required: true, uppercase: true, max: 30 },
      { name: 'periodName', col: 'PeriodName', type: () => sql.NVarChar(80), required: true, max: 80 },
      { name: 'periodOrder', col: 'PeriodOrder', type: () => sql.Int, defaultVal: () => 1 },
      { name: 'durationMinutes', col: 'DurationMinutes', type: () => sql.Int, defaultVal: () => 60 },
      { name: 'isBreak', col: 'IsBreak', type: () => sql.Bit, defaultVal: () => false },
    ],
    refs: [{ table: 'dbo.TimeSlots', col: 'PeriodId', label: 'time slots', softDeleteCol: 'IsDeleted' }],
  },

  'time-slots': {
    key: 'time-slots',
    category: 'TIMETABLE',
    label: 'Time Slot',
    pluralLabel: 'Time Slots',
    table: 'dbo.TimeSlots',
    pk: 'TimeSlotId',
    codeCol: 'SlotCode',
    codeField: 'slotCode',
    searchCols: ['t.SlotCode', 't.SlotLabel'],
    orderBy: 't.StartTime ASC',
    joins: `
      LEFT JOIN dbo.Shifts sh ON sh.ShiftId = t.ShiftId
      LEFT JOIN dbo.LecturePeriods lp ON lp.PeriodId = t.PeriodId
    `,
    selectExtra: 'sh.ShiftName, lp.PeriodName',
    filterCols: [{ param: 'shiftId', col: 'ShiftId', type: () => sql.Int }],
    fields: [
      { name: 'slotCode', col: 'SlotCode', type: () => sql.NVarChar(30), required: true, uppercase: true, max: 30 },
      { name: 'slotLabel', col: 'SlotLabel', type: () => sql.NVarChar(100), required: true, max: 100 },
      { name: 'shiftId', col: 'ShiftId', type: () => sql.Int, fkTable: 'Shifts', defaultVal: () => null },
      { name: 'periodId', col: 'PeriodId', type: () => sql.Int, fkTable: 'LecturePeriods', defaultVal: () => null },
      { name: 'startTime', col: 'StartTime', type: () => sql.NVarChar(10), required: true },
      { name: 'endTime', col: 'EndTime', type: () => sql.NVarChar(10), required: true },
    ],
    refs: [{ table: 'dbo.Timetables', col: 'TimeSlotId', label: 'timetable slots', softDeleteCol: 'IsDeleted' }],
  },

  // --- Category 5: Examination Masters ---
  'exam-types': {
    key: 'exam-types',
    category: 'EXAMINATION',
    label: 'Exam Type',
    pluralLabel: 'Exam Types',
    table: 'dbo.ExamTypeMasters',
    pk: 'ExamTypeId',
    codeCol: 'ExamTypeCode',
    codeField: 'examTypeCode',
    searchCols: ['t.ExamTypeCode', 't.ExamTypeName'],
    orderBy: 't.ExamTypeName ASC',
    fields: [
      { name: 'examTypeCode', col: 'ExamTypeCode', type: () => sql.NVarChar(30), required: true, uppercase: true, max: 30 },
      { name: 'examTypeName', col: 'ExamTypeName', type: () => sql.NVarChar(100), required: true, max: 100 },
      { name: 'weightagePct', col: 'WeightagePct', type: () => sql.Decimal(5, 2), defaultVal: () => 100 },
      { name: 'description', col: 'Description', type: () => sql.NVarChar(300), defaultVal: () => null },
    ],
    refs: [
      { table: 'dbo.MarksDistributions', col: 'ExamTypeId', label: 'marks distributions', softDeleteCol: 'IsDeleted' },
      { table: 'dbo.Examinations', col: 'ExamTypeId', label: 'examinations', softDeleteCol: 'IsDeleted' },
    ],
  },

  'grading-systems': {
    key: 'grading-systems',
    category: 'EXAMINATION',
    label: 'Grading Scale',
    pluralLabel: 'Grading Systems',
    table: 'dbo.GradingSystems',
    pk: 'GradingId',
    codeCol: 'GradeCode',
    codeField: 'gradeCode',
    searchCols: ['t.GradeCode', 't.SystemName'],
    orderBy: 't.MaxPct DESC, t.MinPct DESC',
    fields: [
      { name: 'systemName', col: 'SystemName', type: () => sql.NVarChar(100), required: true, defaultVal: () => '10-Point CGPA', max: 100 },
      { name: 'gradeCode', col: 'GradeCode', type: () => sql.NVarChar(20), required: true, uppercase: true, max: 20 },
      { name: 'minPct', col: 'MinPct', type: () => sql.Decimal(5, 2), required: true },
      { name: 'maxPct', col: 'MaxPct', type: () => sql.Decimal(5, 2), required: true },
      { name: 'gradePoint', col: 'GradePoint', type: () => sql.Decimal(4, 2), defaultVal: () => 0 },
      { name: 'remarks', col: 'Remarks', type: () => sql.NVarChar(200), defaultVal: () => null },
    ],
    refs: [{ table: 'dbo.Examinations', col: 'GradingId', label: 'examinations', softDeleteCol: 'IsDeleted' }],
  },

  'marks-distributions': {
    key: 'marks-distributions',
    category: 'EXAMINATION',
    label: 'Marks Distribution',
    pluralLabel: 'Marks Distributions',
    table: 'dbo.MarksDistributions',
    pk: 'DistributionId',
    codeCol: 'DistributionCode',
    codeField: 'distributionCode',
    searchCols: ['t.DistributionCode', 't.DistributionName'],
    orderBy: 't.DistributionName ASC',
    joins: `
      LEFT JOIN dbo.Subjects sub ON sub.SubjectId = t.SubjectId
      LEFT JOIN dbo.ExamTypeMasters et ON et.ExamTypeId = t.ExamTypeId
    `,
    selectExtra: 'sub.SubjectName, sub.SubjectCode, et.ExamTypeName',
    filterCols: [{ param: 'subjectId', col: 'SubjectId', type: () => sql.Int }],
    fields: [
      { name: 'distributionCode', col: 'DistributionCode', type: () => sql.NVarChar(30), required: true, uppercase: true, max: 30 },
      { name: 'distributionName', col: 'DistributionName', type: () => sql.NVarChar(120), required: true, max: 120 },
      { name: 'subjectId', col: 'SubjectId', type: () => sql.Int, fkTable: 'Subjects', defaultVal: () => null },
      { name: 'examTypeId', col: 'ExamTypeId', type: () => sql.Int, fkTable: 'ExamTypeMasters', defaultVal: () => null },
      { name: 'internalMax', col: 'InternalMax', type: () => sql.Decimal(6, 2), defaultVal: () => 30 },
      { name: 'externalMax', col: 'ExternalMax', type: () => sql.Decimal(6, 2), defaultVal: () => 70 },
      { name: 'practicalMax', col: 'PracticalMax', type: () => sql.Decimal(6, 2), defaultVal: () => 0 },
      { name: 'totalMax', col: 'TotalMax', type: () => sql.Decimal(6, 2), defaultVal: () => 100 },
    ],
    refs: [],
  },

  'result-rules': {
    key: 'result-rules',
    category: 'EXAMINATION',
    label: 'Result Rule',
    pluralLabel: 'Result Rules',
    table: 'dbo.ResultRules',
    pk: 'ResultRuleId',
    codeCol: 'RuleCode',
    codeField: 'ruleCode',
    searchCols: ['t.RuleCode', 't.RuleName'],
    orderBy: 't.RuleName ASC',
    joins: `
      LEFT JOIN dbo.AcademicRegulations reg ON reg.RegulationId = t.RegulationId
      LEFT JOIN dbo.Courses crs ON crs.CourseId = t.CourseId
    `,
    selectExtra: 'reg.RegulationName, crs.CourseName',
    filterCols: [{ param: 'courseId', col: 'CourseId', type: () => sql.Int }],
    fields: [
      { name: 'ruleCode', col: 'RuleCode', type: () => sql.NVarChar(30), required: true, uppercase: true, max: 30 },
      { name: 'ruleName', col: 'RuleName', type: () => sql.NVarChar(120), required: true, max: 120 },
      { name: 'regulationId', col: 'RegulationId', type: () => sql.Int, fkTable: 'AcademicRegulations', defaultVal: () => null },
      { name: 'courseId', col: 'CourseId', type: () => sql.Int, fkTable: 'Courses', defaultVal: () => null },
      { name: 'calculationMethod', col: 'CalculationMethod', type: () => sql.NVarChar(40), defaultVal: () => 'PERCENTAGE_AND_CGPA' },
      { name: 'graceMarksMax', col: 'GraceMarksMax', type: () => sql.Decimal(5, 2), defaultVal: () => 0 },
      { name: 'carryForwardAllowed', col: 'CarryForwardAllowed', type: () => sql.Bit, defaultVal: () => true },
      { name: 'description', col: 'Description', type: () => sql.NVarChar(400), defaultVal: () => null },
    ],
    refs: [],
  },

  'passing-criteria': {
    key: 'passing-criteria',
    category: 'EXAMINATION',
    label: 'Passing Criteria',
    pluralLabel: 'Passing Criteria',
    table: 'dbo.PassingCriteria',
    pk: 'PassingCriteriaId',
    codeCol: 'CriteriaCode',
    codeField: 'criteriaCode',
    searchCols: ['t.CriteriaCode', 't.CriteriaName'],
    orderBy: 't.CriteriaName ASC',
    joins: 'LEFT JOIN dbo.Courses crs ON crs.CourseId = t.CourseId',
    selectExtra: 'crs.CourseName',
    filterCols: [{ param: 'courseId', col: 'CourseId', type: () => sql.Int }],
    fields: [
      { name: 'criteriaCode', col: 'CriteriaCode', type: () => sql.NVarChar(30), required: true, uppercase: true, max: 30 },
      { name: 'criteriaName', col: 'CriteriaName', type: () => sql.NVarChar(120), required: true, max: 120 },
      { name: 'courseId', col: 'CourseId', type: () => sql.Int, fkTable: 'Courses', defaultVal: () => null },
      { name: 'subjectType', col: 'SubjectType', type: () => sql.NVarChar(20), defaultVal: () => 'ALL' },
      { name: 'minInternalPct', col: 'MinInternalPct', type: () => sql.Decimal(5, 2), defaultVal: () => 40 },
      { name: 'minExternalPct', col: 'MinExternalPct', type: () => sql.Decimal(5, 2), defaultVal: () => 40 },
      { name: 'minPracticalPct', col: 'MinPracticalPct', type: () => sql.Decimal(5, 2), defaultVal: () => 40 },
      { name: 'minAggregatePct', col: 'MinAggregatePct', type: () => sql.Decimal(5, 2), defaultVal: () => 40 },
      { name: 'minAttendancePct', col: 'MinAttendancePct', type: () => sql.Decimal(5, 2), defaultVal: () => 75 },
    ],
    refs: [{ table: 'dbo.Examinations', col: 'PassingCriteriaId', label: 'examinations', softDeleteCol: 'IsDeleted' }],
  },
};

module.exports = { MASTER_REGISTRY };
