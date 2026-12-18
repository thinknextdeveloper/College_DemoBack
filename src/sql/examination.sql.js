const EXAMINATION_SQL = {
  LIST_EXAMS: `
    SELECT e.*, ses.SessionName, cl.ClassName, sub.SubjectName, sub.SubjectCode,
           sem.SemesterName, bt.BatchName, etm.ExamTypeName, gs.SystemName AS GradingSystemName, pc.CriteriaName,
           COUNT(*) OVER() AS TotalCount
    FROM dbo.Examinations e
    INNER JOIN dbo.AcademicSessions ses ON ses.SessionId = e.SessionId
    INNER JOIN dbo.Classes cl ON cl.ClassId = e.ClassId
    INNER JOIN dbo.Subjects sub ON sub.SubjectId = e.SubjectId
    LEFT JOIN dbo.Semesters sem ON sem.SemesterId = e.SemesterId
    LEFT JOIN dbo.Batches bt ON bt.BatchId = e.BatchId
    LEFT JOIN dbo.ExamTypeMasters etm ON etm.ExamTypeId = e.ExamTypeId
    LEFT JOIN dbo.GradingSystems gs ON gs.GradingId = e.GradingId
    LEFT JOIN dbo.PassingCriteria pc ON pc.PassingCriteriaId = e.PassingCriteriaId
    WHERE e.CollegeId = @CollegeId AND e.IsDeleted = 0
      AND (@SessionId IS NULL OR e.SessionId = @SessionId)
      AND (@ClassId IS NULL OR e.ClassId = @ClassId)
    ORDER BY e.ExamDate DESC
    OFFSET @Offset ROWS FETCH NEXT @Limit ROWS ONLY;
  `,

  FIND_EXAM_BY_ID: `
    SELECT e.*, ses.SessionName, cl.ClassName, sub.SubjectName
    FROM dbo.Examinations e
    INNER JOIN dbo.AcademicSessions ses ON ses.SessionId = e.SessionId
    INNER JOIN dbo.Classes cl ON cl.ClassId = e.ClassId
    INNER JOIN dbo.Subjects sub ON sub.SubjectId = e.SubjectId
    WHERE e.ExaminationId = @ExaminationId AND e.CollegeId = @CollegeId AND e.IsDeleted = 0;
  `,

  CREATE_EXAM: `
    INSERT INTO dbo.Examinations (CollegeId, SessionId, BatchId, ClassId, SemesterId, SubjectId, ExamTypeId, GradingId, PassingCriteriaId, ExamName, ExamType, ExamDate, MaxMarks, PassingMarks, Status, CreatedBy)
    OUTPUT INSERTED.*
    VALUES (@CollegeId, @SessionId, @BatchId, @ClassId, @SemesterId, @SubjectId, @ExamTypeId, @GradingId, @PassingCriteriaId, @ExamName, @ExamType, @ExamDate, @MaxMarks, @PassingMarks, @Status, @CreatedBy);
  `,

  PUBLISH_EXAM: `
    UPDATE dbo.Examinations
    SET Status = N'PUBLISHED'
    OUTPUT INSERTED.*
    WHERE ExaminationId = @ExaminationId AND CollegeId = @CollegeId AND IsDeleted = 0;
  `,

  UPSERT_MARK: `
    MERGE dbo.ExamMarks AS target
    USING (SELECT @ExaminationId AS ExaminationId, @StudentId AS StudentId) AS src
    ON target.ExaminationId = src.ExaminationId AND target.StudentId = src.StudentId
    WHEN MATCHED THEN
      UPDATE SET MarksObtained = @MarksObtained, Grade = @Grade, IsAbsent = @IsAbsent,
                 Remarks = @Remarks, EnteredByUserId = @EnteredByUserId, UpdatedAt = SYSUTCDATETIME()
    WHEN NOT MATCHED THEN
      INSERT (CollegeId, ExaminationId, StudentId, MarksObtained, Grade, IsAbsent, Remarks, EnteredByUserId)
      VALUES (@CollegeId, @ExaminationId, @StudentId, @MarksObtained, @Grade, @IsAbsent, @Remarks, @EnteredByUserId);
  `,

  LIST_EXAM_MARKS: `
    SELECT em.*, s.StudentName, s.RollNo, s.AdmissionNo, e.ExamName, e.ExamType, e.MaxMarks, e.PassingMarks, sub.SubjectName
    FROM dbo.ExamMarks em
    INNER JOIN dbo.Students s ON s.StudentId = em.StudentId
    INNER JOIN dbo.Examinations e ON e.ExaminationId = em.ExaminationId
    INNER JOIN dbo.Subjects sub ON sub.SubjectId = e.SubjectId
    WHERE em.CollegeId = @CollegeId
      AND (@ExaminationId IS NULL OR em.ExaminationId = @ExaminationId)
      AND (@StudentId IS NULL OR em.StudentId = @StudentId)
    ORDER BY s.RollNo ASC, e.ExamDate DESC;
  `,

  CREATE_REVALUATION: `
    INSERT INTO dbo.RevaluationRequests (CollegeId, ExamMarkId, StudentId, Reason)
    OUTPUT INSERTED.*
    VALUES (@CollegeId, @ExamMarkId, @StudentId, @Reason);
  `,

  LIST_REVALUATIONS: `
    SELECT rv.*, s.StudentName, s.RollNo, e.ExamName, sub.SubjectName, em.MarksObtained AS CurrentMarks
    FROM dbo.RevaluationRequests rv
    INNER JOIN dbo.Students s ON s.StudentId = rv.StudentId
    INNER JOIN dbo.ExamMarks em ON em.ExamMarkId = rv.ExamMarkId
    INNER JOIN dbo.Examinations e ON e.ExaminationId = em.ExaminationId
    INNER JOIN dbo.Subjects sub ON sub.SubjectId = e.SubjectId
    WHERE rv.CollegeId = @CollegeId
    ORDER BY rv.CreatedAt DESC;
  `,
};

module.exports = EXAMINATION_SQL;
