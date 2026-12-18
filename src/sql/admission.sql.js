const ADMISSION_SQL = {
  LIST_ADMISSIONS: `
    SELECT a.*, c.CourseName, c.CourseCode, d.DepartmentName, s.SessionName,
           cl.ClassName, sem.SemesterName, sec.SectionName, r.RegistrationNo,
           bt.BatchName, bt.BatchCode, sp.SpecializationName, atp.TypeName AS AdmissionTypeName,
           sc.CategoryName AS StudentCategoryName, sh.HouseName, sf.ShiftName,
           COUNT(*) OVER() AS TotalCount
    FROM dbo.Admissions a
    INNER JOIN dbo.Courses c ON c.CourseId = a.CourseId
    LEFT JOIN dbo.Departments d ON d.DepartmentId = a.DepartmentId
    INNER JOIN dbo.AcademicSessions s ON s.SessionId = a.SessionId
    LEFT JOIN dbo.Classes cl ON cl.ClassId = a.ClassId
    LEFT JOIN dbo.Semesters sem ON sem.SemesterId = a.SemesterId
    LEFT JOIN dbo.Sections sec ON sec.SectionId = a.SectionId
    LEFT JOIN dbo.Registrations r ON r.RegistrationId = a.RegistrationId
    LEFT JOIN dbo.Batches bt ON bt.BatchId = a.BatchId
    LEFT JOIN dbo.Specializations sp ON sp.SpecializationId = a.SpecializationId
    LEFT JOIN dbo.AdmissionTypes atp ON atp.AdmissionTypeId = a.AdmissionTypeId
    LEFT JOIN dbo.StudentCategories sc ON sc.StudentCategoryId = a.StudentCategoryId
    LEFT JOIN dbo.StudentHouses sh ON sh.HouseId = a.HouseId
    LEFT JOIN dbo.Shifts sf ON sf.ShiftId = a.ShiftId
    WHERE a.CollegeId = @CollegeId AND a.IsDeleted = 0
      AND (@ApprovalStatus IS NULL OR a.ApprovalStatus = @ApprovalStatus)
      AND (@CourseId IS NULL OR a.CourseId = @CourseId)
      AND (@Search IS NULL OR a.StudentName LIKE N'%' + @Search + N'%' OR a.AdmissionNo LIKE N'%' + @Search + N'%' OR a.MobileNumber LIKE N'%' + @Search + N'%')
    ORDER BY a.CreatedAt DESC
    OFFSET @Offset ROWS FETCH NEXT @Limit ROWS ONLY;
  `,

  FIND_BY_ID: `
    SELECT a.*, c.CourseName, c.CourseCode, d.DepartmentName, s.SessionName,
           cl.ClassName, sem.SemesterName, sec.SectionName, bt.BatchName, bt.BatchCode
    FROM dbo.Admissions a
    INNER JOIN dbo.Courses c ON c.CourseId = a.CourseId
    LEFT JOIN dbo.Departments d ON d.DepartmentId = a.DepartmentId
    INNER JOIN dbo.AcademicSessions s ON s.SessionId = a.SessionId
    LEFT JOIN dbo.Classes cl ON cl.ClassId = a.ClassId
    LEFT JOIN dbo.Semesters sem ON sem.SemesterId = a.SemesterId
    LEFT JOIN dbo.Sections sec ON sec.SectionId = a.SectionId
    LEFT JOIN dbo.Batches bt ON bt.BatchId = a.BatchId
    WHERE a.AdmissionId = @AdmissionId AND a.CollegeId = @CollegeId AND a.IsDeleted = 0;
  `,

  CREATE_ADMISSION: `
    INSERT INTO dbo.Admissions (
      CollegeId, AdmissionNo, RegistrationId, StudentName, FatherOrGuardianName,
      MobileNumber, Email, Gender, DateOfBirth, Address, CourseId, DepartmentId,
      SessionId, BatchId, SpecializationId, AdmissionTypeId, StudentCategoryId, HouseId, ShiftId,
      ClassId, SemesterId, SectionId, RollNo, AdmissionBatch, AdmissionDate, DocumentVerificationStatus,
      ApprovalStatus, Remarks, CreatedBy
    )
    OUTPUT INSERTED.*
    VALUES (
      @CollegeId, @AdmissionNo, @RegistrationId, @StudentName, @FatherOrGuardianName,
      @MobileNumber, @Email, @Gender, @DateOfBirth, @Address, @CourseId, @DepartmentId,
      @SessionId, @BatchId, @SpecializationId, @AdmissionTypeId, @StudentCategoryId, @HouseId, @ShiftId,
      @ClassId, @SemesterId, @SectionId, @RollNo, @AdmissionBatch, @AdmissionDate, @DocumentVerificationStatus,
      N'PENDING', @Remarks, @CreatedBy
    );
  `,

  UPDATE_VERIFICATION: `
    UPDATE dbo.Admissions
    SET DocumentVerificationStatus = @Status, Remarks = @Remarks, UpdatedAt = SYSUTCDATETIME()
    OUTPUT INSERTED.*
    WHERE AdmissionId = @AdmissionId AND CollegeId = @CollegeId AND IsDeleted = 0;
  `,

  UPDATE_APPROVAL: `
    UPDATE dbo.Admissions
    SET ApprovalStatus = @ApprovalStatus,
        ApprovedByUserId = @ApprovedByUserId,
        ApprovedAt = SYSUTCDATETIME(),
        GeneratedStudentId = @GeneratedStudentId,
        RollNo = ISNULL(@RollNo, RollNo),
        Remarks = @Remarks,
        UpdatedAt = SYSUTCDATETIME()
    OUTPUT INSERTED.*
    WHERE AdmissionId = @AdmissionId AND CollegeId = @CollegeId AND IsDeleted = 0;
  `,

  SOFT_DELETE: `
    UPDATE dbo.Admissions SET IsDeleted = 1, UpdatedAt = SYSUTCDATETIME()
    WHERE AdmissionId = @AdmissionId AND CollegeId = @CollegeId AND IsDeleted = 0;
  `,
};

module.exports = ADMISSION_SQL;
