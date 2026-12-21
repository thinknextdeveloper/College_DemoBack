const ACADEMIC_SQL = {
  // Sessions
  LIST_SESSIONS: `
    SELECT SessionId, CollegeId, SessionName, StartDate, EndDate, IsCurrent, IsActive, CreatedAt
    FROM dbo.AcademicSessions
    WHERE CollegeId = @CollegeId AND IsDeleted = 0
      AND (@IsActive IS NULL OR IsActive = @IsActive)
      AND (@Search IS NULL OR SessionName LIKE N'%' + @Search + N'%')
    ORDER BY IsCurrent DESC, StartDate DESC;
  `,
  CREATE_SESSION: `
    INSERT INTO dbo.AcademicSessions (CollegeId, SessionName, StartDate, EndDate, IsCurrent, IsActive)
    OUTPUT INSERTED.*
    VALUES (@CollegeId, @SessionName, @StartDate, @EndDate, @IsCurrent, @IsActive);
  `,
  CLEAR_CURRENT_SESSION: `UPDATE dbo.AcademicSessions SET IsCurrent = 0 WHERE CollegeId = @CollegeId AND IsDeleted = 0;`,
  UPDATE_SESSION: `
    UPDATE dbo.AcademicSessions
    SET SessionName = @SessionName, StartDate = @StartDate, EndDate = @EndDate, IsCurrent = @IsCurrent, IsActive = @IsActive
    OUTPUT INSERTED.*
    WHERE SessionId = @SessionId AND CollegeId = @CollegeId AND IsDeleted = 0;
  `,
  SET_CURRENT_SESSION: `
    UPDATE dbo.AcademicSessions
    SET IsCurrent = 1, IsActive = 1
    OUTPUT INSERTED.*
    WHERE SessionId = @SessionId AND CollegeId = @CollegeId AND IsDeleted = 0;
  `,
  TOGGLE_SESSION_STATUS: `
    UPDATE dbo.AcademicSessions
    SET IsActive = @IsActive
    OUTPUT INSERTED.*
    WHERE SessionId = @SessionId AND CollegeId = @CollegeId AND IsDeleted = 0;
  `,
  CHECK_SESSION_REFS: `
    SELECT
      (SELECT COUNT(*) FROM dbo.Classes WHERE CollegeId = @CollegeId AND SessionId = @Id AND IsDeleted = 0) AS ClassesCount,
      (SELECT COUNT(*) FROM dbo.Semesters WHERE CollegeId = @CollegeId AND SessionId = @Id AND IsDeleted = 0) AS SemestersCount,
      (SELECT COUNT(*) FROM dbo.Students WHERE CollegeId = @CollegeId AND SessionId = @Id AND IsDeleted = 0) AS StudentsCount,
      (SELECT COUNT(*) FROM dbo.Admissions WHERE CollegeId = @CollegeId AND SessionId = @Id AND IsDeleted = 0) AS AdmissionsCount,
      (SELECT COUNT(*) FROM dbo.Registrations WHERE CollegeId = @CollegeId AND SessionId = @Id AND IsDeleted = 0) AS RegistrationsCount,
      (SELECT COUNT(*) FROM dbo.Enquiries WHERE CollegeId = @CollegeId AND SessionId = @Id AND IsDeleted = 0) AS EnquiriesCount,
      (SELECT COUNT(*) FROM dbo.Examinations WHERE CollegeId = @CollegeId AND SessionId = @Id AND IsDeleted = 0) AS ExamsCount,
      (SELECT COUNT(*) FROM dbo.Assignments WHERE CollegeId = @CollegeId AND SessionId = @Id AND IsDeleted = 0) AS AssignmentsCount;
  `,
  DELETE_SESSION: `UPDATE dbo.AcademicSessions SET IsDeleted = 1, IsCurrent = 0, IsActive = 0 WHERE SessionId = @SessionId AND CollegeId = @CollegeId AND IsDeleted = 0;`,

  // Departments
  LIST_DEPARTMENTS: `
    SELECT d.*, u.FullName AS HodName, u.Username AS HodUsername
    FROM dbo.Departments d
    LEFT JOIN dbo.Users u ON u.UserId = d.HodUserId AND u.CollegeId = @CollegeId
    WHERE d.CollegeId = @CollegeId AND d.IsDeleted = 0
      AND (@IsActive IS NULL OR d.IsActive = @IsActive)
      AND (@Search IS NULL OR d.DepartmentName LIKE N'%' + @Search + N'%' OR d.DepartmentCode LIKE N'%' + @Search + N'%')
    ORDER BY d.DepartmentName ASC;
  `,
  CREATE_DEPARTMENT: `
    INSERT INTO dbo.Departments (CollegeId, DepartmentCode, DepartmentName, Description, HodUserId, IsActive)
    OUTPUT INSERTED.*
    VALUES (@CollegeId, @DepartmentCode, @DepartmentName, @Description, @HodUserId, @IsActive);
  `,
  UPDATE_DEPARTMENT: `
    UPDATE dbo.Departments
    SET DepartmentCode = @DepartmentCode, DepartmentName = @DepartmentName, Description = @Description, HodUserId = @HodUserId, IsActive = @IsActive
    OUTPUT INSERTED.*
    WHERE DepartmentId = @DepartmentId AND CollegeId = @CollegeId AND IsDeleted = 0;
  `,
  TOGGLE_DEPARTMENT_STATUS: `
    UPDATE dbo.Departments
    SET IsActive = @IsActive
    OUTPUT INSERTED.*
    WHERE DepartmentId = @DepartmentId AND CollegeId = @CollegeId AND IsDeleted = 0;
  `,
  CHECK_DEPARTMENT_REFS: `
    SELECT
      (SELECT COUNT(*) FROM dbo.Courses WHERE CollegeId = @CollegeId AND DepartmentId = @Id AND IsDeleted = 0) AS CoursesCount,
      (SELECT COUNT(*) FROM dbo.Classes WHERE CollegeId = @CollegeId AND DepartmentId = @Id AND IsDeleted = 0) AS ClassesCount,
      (SELECT COUNT(*) FROM dbo.Subjects WHERE CollegeId = @CollegeId AND DepartmentId = @Id AND IsDeleted = 0) AS SubjectsCount,
      (SELECT COUNT(*) FROM dbo.Staff WHERE CollegeId = @CollegeId AND DepartmentId = @Id AND IsDeleted = 0) AS StaffCount,
      (SELECT COUNT(*) FROM dbo.Students WHERE CollegeId = @CollegeId AND DepartmentId = @Id AND IsDeleted = 0) AS StudentsCount;
  `,
  DELETE_DEPARTMENT: `UPDATE dbo.Departments SET IsDeleted = 1, IsActive = 0 WHERE DepartmentId = @DepartmentId AND CollegeId = @CollegeId AND IsDeleted = 0;`,

  // Courses
  LIST_COURSES: `
    SELECT c.*, d.DepartmentName
    FROM dbo.Courses c
    LEFT JOIN dbo.Departments d ON d.DepartmentId = c.DepartmentId
    WHERE c.CollegeId = @CollegeId AND c.IsDeleted = 0
      AND (@DepartmentId IS NULL OR c.DepartmentId = @DepartmentId)
      AND (@IsActive IS NULL OR c.IsActive = @IsActive)
      AND (@Search IS NULL OR c.CourseName LIKE N'%' + @Search + N'%' OR c.CourseCode LIKE N'%' + @Search + N'%')
    ORDER BY c.CourseName ASC;
  `,
  CREATE_COURSE: `
    INSERT INTO dbo.Courses (CollegeId, DepartmentId, CourseCode, CourseName, DurationYears, TotalSemesters, IsActive)
    OUTPUT INSERTED.*
    VALUES (@CollegeId, @DepartmentId, @CourseCode, @CourseName, @DurationYears, @TotalSemesters, @IsActive);
  `,
  UPDATE_COURSE: `
    UPDATE dbo.Courses
    SET DepartmentId = @DepartmentId, CourseCode = @CourseCode, CourseName = @CourseName,
        DurationYears = @DurationYears, TotalSemesters = @TotalSemesters, IsActive = @IsActive
    OUTPUT INSERTED.*
    WHERE CourseId = @CourseId AND CollegeId = @CollegeId AND IsDeleted = 0;
  `,
  TOGGLE_COURSE_STATUS: `
    UPDATE dbo.Courses
    SET IsActive = @IsActive
    OUTPUT INSERTED.*
    WHERE CourseId = @CourseId AND CollegeId = @CollegeId AND IsDeleted = 0;
  `,
  CHECK_COURSE_REFS: `
    SELECT
      (SELECT COUNT(*) FROM dbo.Batches WHERE CollegeId = @CollegeId AND CourseId = @Id AND IsDeleted = 0) AS BatchesCount,
      (SELECT COUNT(*) FROM dbo.Classes WHERE CollegeId = @CollegeId AND CourseId = @Id AND IsDeleted = 0) AS ClassesCount,
      (SELECT COUNT(*) FROM dbo.Semesters WHERE CollegeId = @CollegeId AND CourseId = @Id AND IsDeleted = 0) AS SemestersCount,
      (SELECT COUNT(*) FROM dbo.Subjects WHERE CollegeId = @CollegeId AND CourseId = @Id AND IsDeleted = 0) AS SubjectsCount,
      (SELECT COUNT(*) FROM dbo.Specializations WHERE CollegeId = @CollegeId AND CourseId = @Id AND IsDeleted = 0) AS SpecializationsCount,
      (SELECT COUNT(*) FROM dbo.Students WHERE CollegeId = @CollegeId AND CourseId = @Id AND IsDeleted = 0) AS StudentsCount,
      (SELECT COUNT(*) FROM dbo.Admissions WHERE CollegeId = @CollegeId AND CourseId = @Id AND IsDeleted = 0) AS AdmissionsCount,
      (SELECT COUNT(*) FROM dbo.Registrations WHERE CollegeId = @CollegeId AND CourseId = @Id AND IsDeleted = 0) AS RegistrationsCount;
  `,
  DELETE_COURSE: `UPDATE dbo.Courses SET IsDeleted = 1, IsActive = 0 WHERE CourseId = @CourseId AND CollegeId = @CollegeId AND IsDeleted = 0;`,

  // Classes
  LIST_CLASSES: `
    SELECT cl.*, d.DepartmentName, c.CourseName, c.CourseCode, s.SessionName,
           sp.SpecializationName, reg.RegulationName, sh.ShiftName
    FROM dbo.Classes cl
    LEFT JOIN dbo.Departments d ON d.DepartmentId = cl.DepartmentId
    LEFT JOIN dbo.Courses c ON c.CourseId = cl.CourseId
    INNER JOIN dbo.AcademicSessions s ON s.SessionId = cl.SessionId
    LEFT JOIN dbo.Specializations sp ON sp.SpecializationId = cl.SpecializationId
    LEFT JOIN dbo.AcademicRegulations reg ON reg.RegulationId = cl.RegulationId
    LEFT JOIN dbo.Shifts sh ON sh.ShiftId = cl.ShiftId
    WHERE cl.CollegeId = @CollegeId AND cl.IsDeleted = 0
      AND (@DepartmentId IS NULL OR cl.DepartmentId = @DepartmentId)
      AND (@CourseId IS NULL OR cl.CourseId = @CourseId)
      AND (@SessionId IS NULL OR cl.SessionId = @SessionId)
      AND (@IsActive IS NULL OR cl.IsActive = @IsActive)
      AND (@Search IS NULL OR cl.ClassName LIKE N'%' + @Search + N'%' OR ISNULL(cl.ClassCode, N'') LIKE N'%' + @Search + N'%')
    ORDER BY s.StartDate DESC, cl.ClassName ASC;
  `,
  CREATE_CLASS: `
    INSERT INTO dbo.Classes (CollegeId, DepartmentId, CourseId, SessionId, SpecializationId, RegulationId, ShiftId, ClassCode, ClassName, SemesterOrYear, IsActive)
    OUTPUT INSERTED.*
    VALUES (@CollegeId, @DepartmentId, @CourseId, @SessionId, @SpecializationId, @RegulationId, @ShiftId, @ClassCode, @ClassName, @SemesterOrYear, @IsActive);
  `,
  UPDATE_CLASS: `
    UPDATE dbo.Classes
    SET DepartmentId = @DepartmentId, CourseId = @CourseId, SessionId = @SessionId,
        SpecializationId = @SpecializationId, RegulationId = @RegulationId, ShiftId = @ShiftId,
        ClassCode = @ClassCode, ClassName = @ClassName, SemesterOrYear = @SemesterOrYear, IsActive = @IsActive
    OUTPUT INSERTED.*
    WHERE ClassId = @ClassId AND CollegeId = @CollegeId AND IsDeleted = 0;
  `,
  TOGGLE_CLASS_STATUS: `
    UPDATE dbo.Classes
    SET IsActive = @IsActive
    OUTPUT INSERTED.*
    WHERE ClassId = @ClassId AND CollegeId = @CollegeId AND IsDeleted = 0;
  `,
  CHECK_CLASS_REFS: `
    SELECT
      (SELECT COUNT(*) FROM dbo.Sections WHERE CollegeId = @CollegeId AND ClassId = @Id AND IsDeleted = 0) AS SectionsCount,
      (SELECT COUNT(*) FROM dbo.Semesters WHERE CollegeId = @CollegeId AND ClassId = @Id AND IsDeleted = 0) AS SemestersCount,
      (SELECT COUNT(*) FROM dbo.Subjects WHERE CollegeId = @CollegeId AND ClassId = @Id AND IsDeleted = 0) AS SubjectsCount,
      (SELECT COUNT(*) FROM dbo.Students WHERE CollegeId = @CollegeId AND ClassId = @Id AND IsDeleted = 0) AS StudentsCount,
      (SELECT COUNT(*) FROM dbo.Admissions WHERE CollegeId = @CollegeId AND ClassId = @Id AND IsDeleted = 0) AS AdmissionsCount,
      (SELECT COUNT(*) FROM dbo.Examinations WHERE CollegeId = @CollegeId AND ClassId = @Id AND IsDeleted = 0) AS ExamsCount,
      (SELECT COUNT(*) FROM dbo.Assignments WHERE CollegeId = @CollegeId AND ClassId = @Id AND IsDeleted = 0) AS AssignmentsCount;
  `,
  DELETE_CLASS: `UPDATE dbo.Classes SET IsDeleted = 1, IsActive = 0 WHERE ClassId = @ClassId AND CollegeId = @CollegeId AND IsDeleted = 0;`,

  // Semesters
  LIST_SEMESTERS: `
    SELECT sem.*, cl.ClassName, cl.ClassCode, c.CourseName, s.SessionName, b.BatchName, b.BatchCode
    FROM dbo.Semesters sem
    LEFT JOIN dbo.Classes cl ON cl.ClassId = sem.ClassId
    LEFT JOIN dbo.Courses c ON c.CourseId = sem.CourseId
    INNER JOIN dbo.AcademicSessions s ON s.SessionId = sem.SessionId
    LEFT JOIN dbo.Batches b ON b.BatchId = sem.BatchId
    WHERE sem.CollegeId = @CollegeId AND sem.IsDeleted = 0
      AND (@ClassId IS NULL OR sem.ClassId = @ClassId)
      AND (@CourseId IS NULL OR sem.CourseId = @CourseId)
      AND (@SessionId IS NULL OR sem.SessionId = @SessionId)
      AND (@BatchId IS NULL OR sem.BatchId = @BatchId)
      AND (@IsActive IS NULL OR sem.IsActive = @IsActive)
      AND (@Search IS NULL OR sem.SemesterName LIKE N'%' + @Search + N'%' OR sem.SemesterCode LIKE N'%' + @Search + N'%')
    ORDER BY s.StartDate DESC, ISNULL(sem.SemesterNumber, 999) ASC, sem.SemesterName ASC;
  `,
  CREATE_SEMESTER: `
    INSERT INTO dbo.Semesters (CollegeId, SemesterName, SemesterNumber, SemesterCode, CourseId, ClassId, SessionId, BatchId, StartDate, EndDate, IsActive)
    OUTPUT INSERTED.*
    VALUES (@CollegeId, @SemesterName, @SemesterNumber, @SemesterCode, @CourseId, @ClassId, @SessionId, @BatchId, @StartDate, @EndDate, @IsActive);
  `,
  UPDATE_SEMESTER: `
    UPDATE dbo.Semesters
    SET SemesterName = @SemesterName, SemesterNumber = @SemesterNumber, SemesterCode = @SemesterCode,
        CourseId = @CourseId, ClassId = @ClassId, SessionId = @SessionId, BatchId = @BatchId,
        StartDate = @StartDate, EndDate = @EndDate, IsActive = @IsActive, UpdatedAt = SYSUTCDATETIME()
    OUTPUT INSERTED.*
    WHERE SemesterId = @SemesterId AND CollegeId = @CollegeId AND IsDeleted = 0;
  `,
  TOGGLE_SEMESTER_STATUS: `
    UPDATE dbo.Semesters
    SET IsActive = @IsActive, UpdatedAt = SYSUTCDATETIME()
    OUTPUT INSERTED.*
    WHERE SemesterId = @SemesterId AND CollegeId = @CollegeId AND IsDeleted = 0;
  `,
  CHECK_SEMESTER_REFS: `
    SELECT
      (SELECT COUNT(*) FROM dbo.Subjects WHERE CollegeId = @CollegeId AND SemesterId = @Id AND IsDeleted = 0) AS SubjectsCount,
      (SELECT COUNT(*) FROM dbo.Students WHERE CollegeId = @CollegeId AND SemesterId = @Id AND IsDeleted = 0) AS StudentsCount,
      (SELECT COUNT(*) FROM dbo.Admissions WHERE CollegeId = @CollegeId AND SemesterId = @Id AND IsDeleted = 0) AS AdmissionsCount,
      (SELECT COUNT(*) FROM dbo.Examinations WHERE CollegeId = @CollegeId AND SemesterId = @Id AND IsDeleted = 0) AS ExamsCount,
      (SELECT COUNT(*) FROM dbo.Assignments WHERE CollegeId = @CollegeId AND SemesterId = @Id AND IsDeleted = 0) AS AssignmentsCount;
  `,
  DELETE_SEMESTER: `UPDATE dbo.Semesters SET IsDeleted = 1, IsActive = 0, UpdatedAt = SYSUTCDATETIME() WHERE SemesterId = @SemesterId AND CollegeId = @CollegeId AND IsDeleted = 0;`,

  // Sections
  LIST_SECTIONS: `
    SELECT sec.*, cl.ClassName, b.BatchName, st.FullName AS ClassTeacherName
    FROM dbo.Sections sec
    INNER JOIN dbo.Classes cl ON cl.ClassId = sec.ClassId
    LEFT JOIN dbo.Batches b ON b.BatchId = sec.BatchId
    LEFT JOIN dbo.Staff st ON st.StaffId = sec.ClassTeacherStaffId
    WHERE sec.CollegeId = @CollegeId AND sec.IsDeleted = 0
      AND (@ClassId IS NULL OR sec.ClassId = @ClassId)
      AND (@BatchId IS NULL OR sec.BatchId = @BatchId)
      AND (@IsActive IS NULL OR sec.IsActive = @IsActive)
      AND (@Search IS NULL OR sec.SectionName LIKE N'%' + @Search + N'%' OR cl.ClassName LIKE N'%' + @Search + N'%')
    ORDER BY cl.ClassName ASC, sec.SectionName ASC;
  `,
  CREATE_SECTION: `
    INSERT INTO dbo.Sections (CollegeId, ClassId, BatchId, SectionName, Capacity, ClassTeacherStaffId, IsActive)
    OUTPUT INSERTED.*
    VALUES (@CollegeId, @ClassId, @BatchId, @SectionName, @Capacity, @ClassTeacherStaffId, @IsActive);
  `,
  UPDATE_SECTION: `
    UPDATE dbo.Sections
    SET ClassId = @ClassId, BatchId = @BatchId, SectionName = @SectionName,
        Capacity = @Capacity, ClassTeacherStaffId = @ClassTeacherStaffId, IsActive = @IsActive
    OUTPUT INSERTED.*
    WHERE SectionId = @SectionId AND CollegeId = @CollegeId AND IsDeleted = 0;
  `,
  TOGGLE_SECTION_STATUS: `
    UPDATE dbo.Sections
    SET IsActive = @IsActive
    OUTPUT INSERTED.*
    WHERE SectionId = @SectionId AND CollegeId = @CollegeId AND IsDeleted = 0;
  `,
  CHECK_SECTION_REFS: `
    SELECT
      (SELECT COUNT(*) FROM dbo.Students WHERE CollegeId = @CollegeId AND SectionId = @Id AND IsDeleted = 0) AS StudentsCount,
      (SELECT COUNT(*) FROM dbo.Admissions WHERE CollegeId = @CollegeId AND SectionId = @Id AND IsDeleted = 0) AS AdmissionsCount,
      (SELECT COUNT(*) FROM dbo.StaffSubjectAllocations WHERE CollegeId = @CollegeId AND SectionId = @Id AND IsActive = 1) AS AllocationsCount,
      (SELECT COUNT(*) FROM dbo.Timetables WHERE CollegeId = @CollegeId AND SectionId = @Id AND IsDeleted = 0) AS TimetablesCount,
      (SELECT COUNT(*) FROM dbo.Attendance WHERE CollegeId = @CollegeId AND SectionId = @Id AND IsDeleted = 0) AS AttendanceCount,
      (SELECT COUNT(*) FROM dbo.Assignments WHERE CollegeId = @CollegeId AND SectionId = @Id AND IsDeleted = 0) AS AssignmentsCount;
  `,
  DELETE_SECTION: `UPDATE dbo.Sections SET IsDeleted = 1, IsActive = 0 WHERE SectionId = @SectionId AND CollegeId = @CollegeId AND IsDeleted = 0;`,

  // Subjects
  LIST_SUBJECTS: `
    SELECT sub.*, d.DepartmentName, c.CourseName, cl.ClassName, sem.SemesterName, sem.SemesterCode,
           sp.SpecializationName, reg.RegulationName
    FROM dbo.Subjects sub
    LEFT JOIN dbo.Departments d ON d.DepartmentId = sub.DepartmentId
    LEFT JOIN dbo.Courses c ON c.CourseId = sub.CourseId
    LEFT JOIN dbo.Classes cl ON cl.ClassId = sub.ClassId
    LEFT JOIN dbo.Semesters sem ON sem.SemesterId = sub.SemesterId
    LEFT JOIN dbo.Specializations sp ON sp.SpecializationId = sub.SpecializationId
    LEFT JOIN dbo.AcademicRegulations reg ON reg.RegulationId = sub.RegulationId
    WHERE sub.CollegeId = @CollegeId AND sub.IsDeleted = 0
      AND (@DepartmentId IS NULL OR sub.DepartmentId = @DepartmentId)
      AND (@CourseId IS NULL OR sub.CourseId = @CourseId)
      AND (@ClassId IS NULL OR sub.ClassId = @ClassId)
      AND (@SemesterId IS NULL OR sub.SemesterId = @SemesterId)
      AND (@SubjectType IS NULL OR sub.SubjectType = @SubjectType)
      AND (@IsActive IS NULL OR sub.IsActive = @IsActive)
      AND (@Search IS NULL OR sub.SubjectName LIKE N'%' + @Search + N'%' OR sub.SubjectCode LIKE N'%' + @Search + N'%')
    ORDER BY sub.SubjectName ASC;
  `,
  CREATE_SUBJECT: `
    INSERT INTO dbo.Subjects (CollegeId, CourseId, DepartmentId, ClassId, SemesterId, SpecializationId, RegulationId, SubjectCode, SubjectName, SubjectType, MaxInternalMarks, MaxExternalMarks, MaxPracticalMarks, MaxMarks, PassingMarks, Credits, SyllabusSummary, IsActive)
    OUTPUT INSERTED.*
    VALUES (@CollegeId, @CourseId, @DepartmentId, @ClassId, @SemesterId, @SpecializationId, @RegulationId, @SubjectCode, @SubjectName, @SubjectType, @MaxInternalMarks, @MaxExternalMarks, @MaxPracticalMarks, @MaxMarks, @PassingMarks, @Credits, @SyllabusSummary, @IsActive);
  `,
  UPDATE_SUBJECT: `
    UPDATE dbo.Subjects
    SET CourseId = @CourseId, DepartmentId = @DepartmentId, ClassId = @ClassId, SemesterId = @SemesterId,
        SpecializationId = @SpecializationId, RegulationId = @RegulationId,
        SubjectCode = @SubjectCode, SubjectName = @SubjectName, SubjectType = @SubjectType,
        MaxInternalMarks = @MaxInternalMarks, MaxExternalMarks = @MaxExternalMarks, MaxPracticalMarks = @MaxPracticalMarks,
        MaxMarks = @MaxMarks, PassingMarks = @PassingMarks, Credits = @Credits, SyllabusSummary = @SyllabusSummary, IsActive = @IsActive
    OUTPUT INSERTED.*
    WHERE SubjectId = @SubjectId AND CollegeId = @CollegeId AND IsDeleted = 0;
  `,
  TOGGLE_SUBJECT_STATUS: `
    UPDATE dbo.Subjects
    SET IsActive = @IsActive
    OUTPUT INSERTED.*
    WHERE SubjectId = @SubjectId AND CollegeId = @CollegeId AND IsDeleted = 0;
  `,
  CHECK_SUBJECT_REFS: `
    SELECT
      (SELECT COUNT(*) FROM dbo.StaffSubjectAllocations WHERE CollegeId = @CollegeId AND SubjectId = @Id AND IsActive = 1) AS AllocationsCount,
      (SELECT COUNT(*) FROM dbo.Timetables WHERE CollegeId = @CollegeId AND SubjectId = @Id AND IsDeleted = 0) AS TimetablesCount,
      (SELECT COUNT(*) FROM dbo.Attendance WHERE CollegeId = @CollegeId AND SubjectId = @Id AND IsDeleted = 0) AS AttendanceCount,
      (SELECT COUNT(*) FROM dbo.Assignments WHERE CollegeId = @CollegeId AND SubjectId = @Id AND IsDeleted = 0) AS AssignmentsCount,
      (SELECT COUNT(*) FROM dbo.Examinations WHERE CollegeId = @CollegeId AND SubjectId = @Id AND IsDeleted = 0) AS ExamsCount;
  `,
  DELETE_SUBJECT: `UPDATE dbo.Subjects SET IsDeleted = 1, IsActive = 0 WHERE SubjectId = @SubjectId AND CollegeId = @CollegeId AND IsDeleted = 0;`,

  // Staff Subject Allocations
  LIST_ALLOCATIONS: `
    SELECT a.*, st.FullName AS StaffName, st.StaffCode, sub.SubjectName, sub.SubjectCode,
           cl.ClassName, sec.SectionName, ses.SessionName, sem.SemesterName,
           dept.DepartmentName, crs.CourseName, bt.BatchName
    FROM dbo.StaffSubjectAllocations a
    INNER JOIN dbo.Staff st ON st.StaffId = a.StaffId
    INNER JOIN dbo.Subjects sub ON sub.SubjectId = a.SubjectId
    INNER JOIN dbo.Classes cl ON cl.ClassId = a.ClassId
    LEFT JOIN dbo.Sections sec ON sec.SectionId = a.SectionId
    INNER JOIN dbo.AcademicSessions ses ON ses.SessionId = a.SessionId
    LEFT JOIN dbo.Semesters sem ON sem.SemesterId = a.SemesterId
    LEFT JOIN dbo.Departments dept ON dept.DepartmentId = a.DepartmentId
    LEFT JOIN dbo.Courses crs ON crs.CourseId = a.CourseId
    LEFT JOIN dbo.Batches bt ON bt.BatchId = a.BatchId
    WHERE a.CollegeId = @CollegeId AND a.IsActive = 1
      AND (@StaffId IS NULL OR a.StaffId = @StaffId)
      AND (@ClassId IS NULL OR a.ClassId = @ClassId)
      AND (@BatchId IS NULL OR a.BatchId = @BatchId)
      AND (@DepartmentId IS NULL OR a.DepartmentId = @DepartmentId)
      AND (@CourseId IS NULL OR a.CourseId = @CourseId)
    ORDER BY a.CreatedAt DESC;
  `,
  FIND_DUPLICATE_ALLOCATION: `
    SELECT TOP 1 AllocationId
    FROM dbo.StaffSubjectAllocations
    WHERE CollegeId = @CollegeId
      AND IsActive = 1
      AND StaffId = @StaffId
      AND SessionId = @SessionId
      AND ClassId = @ClassId
      AND SubjectId = @SubjectId
      AND ISNULL(SectionId, 0) = ISNULL(@SectionId, 0);
  `,

  CREATE_ALLOCATION: `
    INSERT INTO dbo.StaffSubjectAllocations (CollegeId, StaffId, DepartmentId, CourseId, BatchId, SessionId, ClassId, SectionId, SubjectId, SemesterId, IsActive)
    OUTPUT INSERTED.*
    VALUES (@CollegeId, @StaffId, @DepartmentId, @CourseId, @BatchId, @SessionId, @ClassId, @SectionId, @SubjectId, @SemesterId, 1);
  `,
  DELETE_ALLOCATION: `UPDATE dbo.StaffSubjectAllocations SET IsActive = 0 WHERE AllocationId = @AllocationId AND CollegeId = @CollegeId;`,

  // Timetables
  LIST_TIMETABLES: `
    SELECT t.*, cl.ClassName, sec.SectionName, sub.SubjectName, sub.SubjectCode, st.FullName AS StaffName, sem.SemesterName,
           bt.BatchName, wd.DayName AS WorkingDayName, ts.SlotLabel, cr.RoomName, cr.RoomCode, lb.LabName, lb.LabCode
    FROM dbo.Timetables t
    INNER JOIN dbo.Classes cl ON cl.ClassId = t.ClassId
    LEFT JOIN dbo.Sections sec ON sec.SectionId = t.SectionId
    INNER JOIN dbo.Subjects sub ON sub.SubjectId = t.SubjectId
    LEFT JOIN dbo.Staff st ON st.StaffId = t.StaffId
    LEFT JOIN dbo.Semesters sem ON sem.SemesterId = t.SemesterId
    LEFT JOIN dbo.Batches bt ON bt.BatchId = t.BatchId
    LEFT JOIN dbo.WorkingDays wd ON wd.WorkingDayId = t.WorkingDayId
    LEFT JOIN dbo.TimeSlots ts ON ts.TimeSlotId = t.TimeSlotId
    LEFT JOIN dbo.Classrooms cr ON cr.ClassroomId = t.ClassroomId
    LEFT JOIN dbo.Laboratories lb ON lb.LabId = t.LabId
    WHERE t.CollegeId = @CollegeId AND t.IsDeleted = 0
      AND (@ClassId IS NULL OR t.ClassId = @ClassId)
      AND (@SectionId IS NULL OR t.SectionId = @SectionId)
      AND (@StaffId IS NULL OR t.StaffId = @StaffId)
      AND (@BatchId IS NULL OR t.BatchId = @BatchId)
    ORDER BY CASE t.DayOfWeek
      WHEN 'MONDAY' THEN 1 WHEN 'TUESDAY' THEN 2 WHEN 'WEDNESDAY' THEN 3
      WHEN 'THURSDAY' THEN 4 WHEN 'FRIDAY' THEN 5 WHEN 'SATURDAY' THEN 6 ELSE 7 END, t.StartTime ASC;
  `,
  CHECK_TIMETABLE_CONFLICTS: `
    SELECT t.TimetableId, t.DayOfWeek, t.StartTime, t.EndTime, t.RoomNo,
           t.ClassId, cl.ClassName, t.SectionId, sec.SectionName,
           t.StaffId, st.FullName AS StaffName,
           t.ClassroomId, t.LabId,
           CASE
             WHEN @StaffId IS NOT NULL AND t.StaffId = @StaffId THEN N'STAFF_CONFLICT'
             WHEN (@ClassroomId IS NOT NULL AND t.ClassroomId = @ClassroomId)
                  OR (@LabId IS NOT NULL AND t.LabId = @LabId)
                  OR (@RoomNo IS NOT NULL AND LTRIM(RTRIM(@RoomNo)) <> N'' AND LOWER(LTRIM(RTRIM(ISNULL(t.RoomNo, N'')))) = LOWER(LTRIM(RTRIM(@RoomNo))))
                  THEN N'ROOM_CONFLICT'
             ELSE N'CLASS_SECTION_CONFLICT'
           END AS ConflictType
    FROM dbo.Timetables t
    INNER JOIN dbo.Classes cl ON cl.ClassId = t.ClassId
    LEFT JOIN dbo.Sections sec ON sec.SectionId = t.SectionId
    LEFT JOIN dbo.Staff st ON st.StaffId = t.StaffId
    WHERE t.CollegeId = @CollegeId
      AND t.IsDeleted = 0
      AND t.SessionId = @SessionId
      AND UPPER(t.DayOfWeek) = UPPER(@DayOfWeek)
      AND (@ExcludeTimetableId IS NULL OR t.TimetableId <> @ExcludeTimetableId)
      AND (@StartTime < t.EndTime AND @EndTime > t.StartTime)
      AND (
        (@StaffId IS NOT NULL AND t.StaffId = @StaffId)
        OR (@ClassroomId IS NOT NULL AND t.ClassroomId = @ClassroomId)
        OR (@LabId IS NOT NULL AND t.LabId = @LabId)
        OR (@RoomNo IS NOT NULL AND LTRIM(RTRIM(@RoomNo)) <> N'' AND LOWER(LTRIM(RTRIM(ISNULL(t.RoomNo, N'')))) = LOWER(LTRIM(RTRIM(@RoomNo))))
        OR (t.ClassId = @ClassId AND (@SectionId IS NULL OR t.SectionId IS NULL OR t.SectionId = @SectionId))
      );
  `,

  UPDATE_TIMETABLE: `
    UPDATE dbo.Timetables
    SET SessionId = @SessionId,
        BatchId = @BatchId,
        ClassId = @ClassId,
        SectionId = @SectionId,
        SubjectId = @SubjectId,
        StaffId = @StaffId,
        SemesterId = @SemesterId,
        WorkingDayId = @WorkingDayId,
        TimeSlotId = @TimeSlotId,
        ClassroomId = @ClassroomId,
        LabId = @LabId,
        DayOfWeek = @DayOfWeek,
        StartTime = @StartTime,
        EndTime = @EndTime,
        RoomNo = @RoomNo
    OUTPUT INSERTED.*
    WHERE TimetableId = @TimetableId AND CollegeId = @CollegeId AND IsDeleted = 0;
  `,

  CREATE_TIMETABLE: `
    INSERT INTO dbo.Timetables (CollegeId, SessionId, BatchId, ClassId, SectionId, SubjectId, StaffId, SemesterId, WorkingDayId, TimeSlotId, ClassroomId, LabId, DayOfWeek, StartTime, EndTime, RoomNo)
    OUTPUT INSERTED.*
    VALUES (@CollegeId, @SessionId, @BatchId, @ClassId, @SectionId, @SubjectId, @StaffId, @SemesterId, @WorkingDayId, @TimeSlotId, @ClassroomId, @LabId, @DayOfWeek, @StartTime, @EndTime, @RoomNo);
  `,
  DELETE_TIMETABLE: `UPDATE dbo.Timetables SET IsDeleted = 1 WHERE TimetableId = @TimetableId AND CollegeId = @CollegeId AND IsDeleted = 0;`,

  // Academic Calendar & Holidays
  LIST_CALENDAR: `SELECT * FROM dbo.AcademicCalendar WHERE CollegeId = @CollegeId AND IsDeleted = 0 ORDER BY StartDate ASC;`,
  CREATE_CALENDAR: `
    INSERT INTO dbo.AcademicCalendar (CollegeId, SessionId, Title, EventType, StartDate, EndDate, Description)
    OUTPUT INSERTED.*
    VALUES (@CollegeId, @SessionId, @Title, @EventType, @StartDate, @EndDate, @Description);
  `,
  UPDATE_CALENDAR: `
    UPDATE dbo.AcademicCalendar
    SET SessionId = @SessionId, Title = @Title, EventType = @EventType,
        StartDate = @StartDate, EndDate = @EndDate, Description = @Description
    OUTPUT INSERTED.*
    WHERE CalendarId = @CalendarId AND CollegeId = @CollegeId AND IsDeleted = 0;
  `,
  DELETE_CALENDAR: `UPDATE dbo.AcademicCalendar SET IsDeleted = 1 WHERE CalendarId = @CalendarId AND CollegeId = @CollegeId AND IsDeleted = 0;`,
  LIST_HOLIDAYS: `SELECT * FROM dbo.Holidays WHERE CollegeId = @CollegeId AND IsDeleted = 0 ORDER BY HolidayDate ASC;`,
  CREATE_HOLIDAY: `
    INSERT INTO dbo.Holidays (CollegeId, SessionId, HolidayName, HolidayDate, Description)
    OUTPUT INSERTED.*
    VALUES (@CollegeId, @SessionId, @HolidayName, @HolidayDate, @Description);
  `,
  UPDATE_HOLIDAY: `
    UPDATE dbo.Holidays
    SET SessionId = @SessionId, HolidayName = @HolidayName, HolidayDate = @HolidayDate, Description = @Description
    OUTPUT INSERTED.*
    WHERE HolidayId = @HolidayId AND CollegeId = @CollegeId AND IsDeleted = 0;
  `,
  DELETE_HOLIDAY: `UPDATE dbo.Holidays SET IsDeleted = 1 WHERE HolidayId = @HolidayId AND CollegeId = @CollegeId AND IsDeleted = 0;`,

  LIST_HOD_CANDIDATES: `
    SELECT UserId, FullName, Username, UserType
    FROM dbo.Users
    WHERE CollegeId = @CollegeId AND IsDeleted = 0 AND IsActive = 1 AND UserType IN (N'COLLEGE_ADMIN', N'HOD', N'STAFF')
    ORDER BY FullName ASC;
  `,
};

module.exports = ACADEMIC_SQL;
