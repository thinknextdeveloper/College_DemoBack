const STUDENT_SQL = {
  LIST_STUDENTS: `
    SELECT s.*, c.CourseName, c.CourseCode, d.DepartmentName, ses.SessionName,
           cl.ClassName, sem.SemesterName, sec.SectionName, u.Username, u.IsActive AS LoginActive,
           u.MustChangePassword,
           bt.BatchName, bt.BatchCode, sp.SpecializationName, atp.TypeName AS AdmissionTypeName,
           sc.CategoryName AS StudentCategoryName, sh.HouseName, sf.ShiftName,
           CASE WHEN s.UserId IS NOT NULL AND u.UserId IS NOT NULL AND u.IsDeleted = 0 THEN N'CREATED' ELSE N'NOT_CREATED' END AS LoginStatus,
           COUNT(*) OVER() AS TotalCount
    FROM dbo.Students s
    INNER JOIN dbo.Courses c ON c.CourseId = s.CourseId
    LEFT JOIN dbo.Departments d ON d.DepartmentId = s.DepartmentId
    INNER JOIN dbo.AcademicSessions ses ON ses.SessionId = s.SessionId
    LEFT JOIN dbo.Classes cl ON cl.ClassId = s.ClassId
    LEFT JOIN dbo.Semesters sem ON sem.SemesterId = s.SemesterId
    LEFT JOIN dbo.Sections sec ON sec.SectionId = s.SectionId
    LEFT JOIN dbo.Users u ON u.UserId = s.UserId AND u.IsDeleted = 0
    LEFT JOIN dbo.Batches bt ON bt.BatchId = s.BatchId
    LEFT JOIN dbo.Specializations sp ON sp.SpecializationId = s.SpecializationId
    LEFT JOIN dbo.AdmissionTypes atp ON atp.AdmissionTypeId = s.AdmissionTypeId
    LEFT JOIN dbo.StudentCategories sc ON sc.StudentCategoryId = s.StudentCategoryId
    LEFT JOIN dbo.StudentHouses sh ON sh.HouseId = s.HouseId
    LEFT JOIN dbo.Shifts sf ON sf.ShiftId = s.ShiftId
    WHERE s.CollegeId = @CollegeId AND s.IsDeleted = @ShowDeleted
      AND (@CourseId IS NULL OR s.CourseId = @CourseId)
      AND (@DepartmentId IS NULL OR s.DepartmentId = @DepartmentId)
      AND (@ClassId IS NULL OR s.ClassId = @ClassId)
      AND (@SemesterId IS NULL OR s.SemesterId = @SemesterId)
      AND (@SectionId IS NULL OR s.SectionId = @SectionId)
      AND (@SessionId IS NULL OR s.SessionId = @SessionId)
      AND (@BatchId IS NULL OR s.BatchId = @BatchId)
      AND (@AdmissionBatch IS NULL OR s.AdmissionBatch = @AdmissionBatch)
      AND (@Status IS NULL OR s.Status = @Status)
      AND (
        @LoginStatus IS NULL
        OR (@LoginStatus = N'CREATED' AND s.UserId IS NOT NULL AND u.UserId IS NOT NULL)
        OR (@LoginStatus = N'NOT_CREATED' AND (s.UserId IS NULL OR u.UserId IS NULL))
      )
      AND (@Search IS NULL OR s.StudentName LIKE N'%' + @Search + N'%' OR s.AdmissionNo LIKE N'%' + @Search + N'%' OR s.RollNo LIKE N'%' + @Search + N'%' OR s.MobileNumber LIKE N'%' + @Search + N'%' OR u.Username LIKE N'%' + @Search + N'%')
    ORDER BY s.CreatedAt DESC, s.StudentId DESC
    OFFSET @Offset ROWS FETCH NEXT @Limit ROWS ONLY;
  `,

  CREATE_STUDENT: `
    INSERT INTO dbo.Students (
      CollegeId, UserId, AdmissionId, AdmissionNo, RollNo, AdmissionBatch,
      BatchId, SpecializationId, AdmissionTypeId, StudentCategoryId, HouseId, ShiftId, StudentName,
      FatherOrGuardianName, MotherName, MobileNumber, ParentMobile, Email, Gender, DateOfBirth, Address,
      CourseId, DepartmentId, SessionId, ClassId, SemesterId, SectionId, Status
    )
    OUTPUT INSERTED.*
    VALUES (
      @CollegeId, @UserId, @AdmissionId, @AdmissionNo, @RollNo, @AdmissionBatch,
      @BatchId, @SpecializationId, @AdmissionTypeId, @StudentCategoryId, @HouseId, @ShiftId, @StudentName,
      @FatherOrGuardianName, @MotherName, @MobileNumber, @ParentMobile, @Email, @Gender, @DateOfBirth, @Address,
      @CourseId, @DepartmentId, @SessionId, @ClassId, @SemesterId, @SectionId, @Status
    );
  `,

  FIND_BY_ID: `
    SELECT s.*, c.CourseName, c.CourseCode, d.DepartmentName, ses.SessionName,
           cl.ClassName, sem.SemesterName, sec.SectionName, u.Username, u.MustChangePassword,
           bt.BatchName, bt.BatchCode, sp.SpecializationName, atp.TypeName AS AdmissionTypeName,
           sc.CategoryName AS StudentCategoryName, sh.HouseName, sf.ShiftName,
           CASE WHEN s.UserId IS NOT NULL AND u.UserId IS NOT NULL AND u.IsDeleted = 0 THEN N'CREATED' ELSE N'NOT_CREATED' END AS LoginStatus
    FROM dbo.Students s
    INNER JOIN dbo.Courses c ON c.CourseId = s.CourseId
    LEFT JOIN dbo.Departments d ON d.DepartmentId = s.DepartmentId
    INNER JOIN dbo.AcademicSessions ses ON ses.SessionId = s.SessionId
    LEFT JOIN dbo.Classes cl ON cl.ClassId = s.ClassId
    LEFT JOIN dbo.Semesters sem ON sem.SemesterId = s.SemesterId
    LEFT JOIN dbo.Sections sec ON sec.SectionId = s.SectionId
    LEFT JOIN dbo.Users u ON u.UserId = s.UserId AND u.IsDeleted = 0
    LEFT JOIN dbo.Batches bt ON bt.BatchId = s.BatchId
    LEFT JOIN dbo.Specializations sp ON sp.SpecializationId = s.SpecializationId
    LEFT JOIN dbo.AdmissionTypes atp ON atp.AdmissionTypeId = s.AdmissionTypeId
    LEFT JOIN dbo.StudentCategories sc ON sc.StudentCategoryId = s.StudentCategoryId
    LEFT JOIN dbo.StudentHouses sh ON sh.HouseId = s.HouseId
    LEFT JOIN dbo.Shifts sf ON sf.ShiftId = s.ShiftId
    WHERE s.StudentId = @StudentId AND s.CollegeId = @CollegeId AND s.IsDeleted = 0;
  `,

  UPDATE_STUDENT: `
    UPDATE dbo.Students
    SET StudentName = @StudentName, FatherOrGuardianName = @FatherOrGuardianName,
        MotherName = @MotherName, MobileNumber = @MobileNumber, ParentMobile = @ParentMobile,
        Email = @Email, Gender = @Gender, DateOfBirth = @DateOfBirth, Address = @Address,
        DepartmentId = @DepartmentId, ClassId = @ClassId, SemesterId = @SemesterId, SectionId = @SectionId,
        BatchId = @BatchId, SpecializationId = @SpecializationId, AdmissionTypeId = @AdmissionTypeId,
        StudentCategoryId = @StudentCategoryId, HouseId = @HouseId, ShiftId = @ShiftId,
        RollNo = @RollNo, AdmissionBatch = @AdmissionBatch, Status = @Status,
        UpdatedAt = SYSUTCDATETIME()
    OUTPUT INSERTED.*
    WHERE StudentId = @StudentId AND CollegeId = @CollegeId AND IsDeleted = 0;
  `,

  PROMOTE_OR_TRANSFER: `
    UPDATE dbo.Students
    SET SessionId = ISNULL(@ToSessionId, SessionId),
        ClassId = ISNULL(@ToClassId, ClassId),
        SectionId = ISNULL(@ToSectionId, SectionId),
        Status = @NewStatus,
        UpdatedAt = SYSUTCDATETIME()
    OUTPUT INSERTED.*
    WHERE StudentId = @StudentId AND CollegeId = @CollegeId AND IsDeleted = 0;
  `,

  INSERT_PROMOTION_LOG: `
    INSERT INTO dbo.StudentPromotions (CollegeId, StudentId, FromSessionId, FromClassId, FromSectionId, ToSessionId, ToClassId, ToSectionId, ActionType, Remarks, ProcessedByUserId)
    OUTPUT INSERTED.*
    VALUES (@CollegeId, @StudentId, @FromSessionId, @FromClassId, @FromSectionId, @ToSessionId, @ToClassId, @ToSectionId, @ActionType, @Remarks, @ProcessedByUserId);
  `,

  SOFT_DELETE: `
    UPDATE dbo.Students SET IsDeleted = 1, UpdatedAt = SYSUTCDATETIME()
    WHERE StudentId = @StudentId AND CollegeId = @CollegeId AND IsDeleted = 0;
  `,

  RESTORE_STUDENT: `
    UPDATE dbo.Students SET IsDeleted = 0, UpdatedAt = SYSUTCDATETIME()
    OUTPUT INSERTED.*
    WHERE StudentId = @StudentId AND CollegeId = @CollegeId AND IsDeleted = 1;
  `,

  LIST_DOCUMENTS: `
    SELECT sd.*, fa.OriginalName, fa.MimeType, fa.SizeBytes
    FROM dbo.StudentDocuments sd
    INNER JOIN dbo.FileAttachments fa ON fa.FileId = sd.FileId
    WHERE sd.CollegeId = @CollegeId AND sd.StudentId = @StudentId AND sd.IsDeleted = 0;
  `,

  ADD_DOCUMENT: `
    INSERT INTO dbo.StudentDocuments (CollegeId, StudentId, FileId, DocumentType, VerificationStatus, Remarks)
    OUTPUT INSERTED.*
    VALUES (@CollegeId, @StudentId, @FileId, @DocumentType, N'PENDING', @Remarks);
  `,
};

module.exports = STUDENT_SQL;
