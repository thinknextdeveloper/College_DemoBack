const ASSIGNMENT_SQL = {
  LIST_ASSIGNMENTS: `
    SELECT a.*,
           ses.SessionName,
           cl.ClassName,
           sem.SemesterName,
           sec.SectionName,
           sub.SubjectName,
           sub.SubjectCode,
           COALESCE(sf.FullName, cu.FullName) AS TeacherName,
           sf.FullName AS StaffName,
           fa.OriginalName AS AttachmentName,
           fa.MimeType AS AttachmentMimeType,
           (SELECT COUNT(*) FROM dbo.AssignmentSubmissions subM WHERE subM.AssignmentId = a.AssignmentId) AS SubmissionCount,
           COUNT(*) OVER() AS TotalCount
    FROM dbo.Assignments a
    INNER JOIN dbo.AcademicSessions ses ON ses.SessionId = a.SessionId
    INNER JOIN dbo.Classes cl ON cl.ClassId = a.ClassId
    LEFT JOIN dbo.Semesters sem ON sem.SemesterId = a.SemesterId
    LEFT JOIN dbo.Sections sec ON sec.SectionId = a.SectionId
    INNER JOIN dbo.Subjects sub ON sub.SubjectId = a.SubjectId
    LEFT JOIN dbo.Staff sf ON sf.StaffId = a.StaffId
    LEFT JOIN dbo.Users cu ON cu.UserId = a.CreatedBy
    LEFT JOIN dbo.FileAttachments fa ON fa.FileId = a.AttachmentFileId AND fa.IsDeleted = 0
    WHERE a.CollegeId = @CollegeId AND a.IsDeleted = 0
      AND (@SessionId IS NULL OR a.SessionId = @SessionId)
      AND (@ClassId IS NULL OR a.ClassId = @ClassId)
      AND (@SemesterId IS NULL OR a.SemesterId = @SemesterId)
      AND (@SubjectId IS NULL OR a.SubjectId = @SubjectId)
      AND (@StaffId IS NULL OR a.StaffId = @StaffId)
    ORDER BY a.DueDate DESC, a.AssignmentId DESC
    OFFSET @Offset ROWS FETCH NEXT @Limit ROWS ONLY;
  `,

  LIST_FOR_STUDENT: `
    SELECT a.AssignmentId,
           a.CollegeId,
           a.SessionId,
           ses.SessionName,
           a.ClassId,
           cl.ClassName,
           a.SemesterId,
           sem.SemesterName,
           a.SectionId,
           sec.SectionName,
           a.SubjectId,
           sub.SubjectName,
           sub.SubjectCode,
           a.TargetStudentId,
           a.StaffId,
           COALESCE(sf.FullName, cu.FullName) AS TeacherName,
           a.Title,
           a.Description,
           a.AttachmentFileId,
           fa.OriginalName AS AttachmentName,
           fa.MimeType AS AttachmentMimeType,
           fa.SizeBytes AS AttachmentSizeBytes,
           a.StartDate AS AssignedDate,
           a.DueDate,
           a.MaxMarks,
           subM.SubmissionId,
           subM.SubmissionText,
           subM.AttachmentFileId AS SubmissionFileId,
           sfa.OriginalName AS SubmissionFileName,
           subM.SubmittedAt,
           subM.IsLate,
           subM.MarksObtained,
           subM.Grade,
           subM.TeacherFeedback,
           subM.CheckedAt,
           ISNULL(subM.Status, N'PENDING') AS SubmissionStatus
    FROM dbo.Assignments a
    INNER JOIN dbo.AcademicSessions ses ON ses.SessionId = a.SessionId
    INNER JOIN dbo.Classes cl ON cl.ClassId = a.ClassId
    LEFT JOIN dbo.Semesters sem ON sem.SemesterId = a.SemesterId
    LEFT JOIN dbo.Sections sec ON sec.SectionId = a.SectionId
    INNER JOIN dbo.Subjects sub ON sub.SubjectId = a.SubjectId
    LEFT JOIN dbo.Staff sf ON sf.StaffId = a.StaffId
    LEFT JOIN dbo.Users cu ON cu.UserId = a.CreatedBy
    LEFT JOIN dbo.FileAttachments fa ON fa.FileId = a.AttachmentFileId AND fa.IsDeleted = 0
    LEFT JOIN dbo.AssignmentSubmissions subM
      ON subM.AssignmentId = a.AssignmentId
     AND subM.StudentId = @StudentId
     AND subM.CollegeId = @CollegeId
    LEFT JOIN dbo.FileAttachments sfa ON sfa.FileId = subM.AttachmentFileId AND sfa.IsDeleted = 0
    WHERE a.CollegeId = @CollegeId
      AND a.IsDeleted = 0
      AND a.SessionId = @SessionId
      AND a.ClassId = @ClassId
      AND (a.SectionId IS NULL OR a.SectionId = @SectionId)
      AND (a.SemesterId IS NULL OR a.SemesterId = @SemesterId)
      AND (a.TargetStudentId IS NULL OR a.TargetStudentId = @StudentId)
    ORDER BY a.DueDate DESC, a.AssignmentId DESC;
  `,

  FIND_BY_ID: `
    SELECT a.*,
           ses.SessionName,
           cl.ClassName,
           sem.SemesterName,
           sec.SectionName,
           sub.SubjectName,
           sub.SubjectCode,
           COALESCE(sf.FullName, cu.FullName) AS TeacherName,
           sf.FullName AS StaffName,
           fa.OriginalName AS AttachmentName
    FROM dbo.Assignments a
    INNER JOIN dbo.AcademicSessions ses ON ses.SessionId = a.SessionId
    INNER JOIN dbo.Classes cl ON cl.ClassId = a.ClassId
    LEFT JOIN dbo.Semesters sem ON sem.SemesterId = a.SemesterId
    LEFT JOIN dbo.Sections sec ON sec.SectionId = a.SectionId
    INNER JOIN dbo.Subjects sub ON sub.SubjectId = a.SubjectId
    LEFT JOIN dbo.Staff sf ON sf.StaffId = a.StaffId
    LEFT JOIN dbo.Users cu ON cu.UserId = a.CreatedBy
    LEFT JOIN dbo.FileAttachments fa ON fa.FileId = a.AttachmentFileId AND fa.IsDeleted = 0
    WHERE a.AssignmentId = @AssignmentId AND a.CollegeId = @CollegeId AND a.IsDeleted = 0;
  `,

  CREATE_ASSIGNMENT: `
    INSERT INTO dbo.Assignments (
      CollegeId, SessionId, BatchId, ClassId, SemesterId, SectionId, SubjectId,
      TargetStudentId, StaffId, Title, Description, AttachmentFileId,
      StartDate, DueDate, MaxMarks, CreatedBy
    )
    OUTPUT INSERTED.*
    VALUES (
      @CollegeId, @SessionId, @BatchId, @ClassId, @SemesterId, @SectionId, @SubjectId,
      @TargetStudentId, @StaffId, @Title, @Description, @AttachmentFileId,
      @StartDate, @DueDate, @MaxMarks, @CreatedBy
    );
  `,

  LIST_SUBMISSIONS: `
    SELECT sub.*,
           sub.AttachmentFileId AS SubmissionFileId,
           s.StudentName,
           s.RollNo,
           s.AdmissionNo,
           s.Email,
           fa.OriginalName AS SubmissionFileName,
           fa.MimeType AS SubmissionFileMimeType
    FROM dbo.AssignmentSubmissions sub
    INNER JOIN dbo.Students s ON s.StudentId = sub.StudentId
    LEFT JOIN dbo.FileAttachments fa ON fa.FileId = sub.AttachmentFileId AND fa.IsDeleted = 0
    WHERE sub.AssignmentId = @AssignmentId AND sub.CollegeId = @CollegeId
    ORDER BY sub.SubmittedAt DESC;
  `,

  FIND_SUBMISSION_CONTEXT: `
    SELECT sub.SubmissionId, sub.CollegeId, sub.AssignmentId, sub.StudentId, sub.Status AS SubmissionStatus,
           a.SessionId, a.ClassId, a.SemesterId, a.SectionId, a.SubjectId, a.StaffId, a.Title, a.DueDate, a.MaxMarks,
           sj.SubjectName,
           s.StudentName, s.Email, s.UserId AS StudentUserId
    FROM dbo.AssignmentSubmissions sub
    INNER JOIN dbo.Assignments a ON a.AssignmentId = sub.AssignmentId AND a.IsDeleted = 0
    INNER JOIN dbo.Subjects sj ON sj.SubjectId = a.SubjectId
    INNER JOIN dbo.Students s ON s.StudentId = sub.StudentId
    WHERE sub.SubmissionId = @SubmissionId AND sub.CollegeId = @CollegeId;
  `,

  UPSERT_SUBMISSION: `
    MERGE dbo.AssignmentSubmissions AS target
    USING (SELECT @AssignmentId AS AssignmentId, @StudentId AS StudentId) AS src
    ON target.AssignmentId = src.AssignmentId AND target.StudentId = src.StudentId
    WHEN MATCHED THEN
      UPDATE SET SubmissionText = @SubmissionText, AttachmentFileId = @AttachmentFileId,
                 SubmittedAt = SYSUTCDATETIME(), IsLate = @IsLate, Status = N'SUBMITTED'
    WHEN NOT MATCHED THEN
      INSERT (CollegeId, AssignmentId, StudentId, SubmissionText, AttachmentFileId, IsLate, Status)
      VALUES (@CollegeId, @AssignmentId, @StudentId, @SubmissionText, @AttachmentFileId, @IsLate, N'SUBMITTED');
  `,

  GRADE_SUBMISSION: `
    UPDATE dbo.AssignmentSubmissions
    SET MarksObtained = @MarksObtained, Grade = @Grade, TeacherFeedback = @TeacherFeedback,
        CheckedByUserId = @CheckedByUserId, CheckedAt = SYSUTCDATETIME(), Status = N'CHECKED'
    OUTPUT INSERTED.*
    WHERE SubmissionId = @SubmissionId AND CollegeId = @CollegeId;
  `,

  SOFT_DELETE: `
    UPDATE dbo.Assignments SET IsDeleted = 1, UpdatedAt = SYSUTCDATETIME()
    WHERE AssignmentId = @AssignmentId AND CollegeId = @CollegeId AND IsDeleted = 0;
  `,
};

module.exports = ASSIGNMENT_SQL;
