const SHARED_SQL = {
  SEARCH_COLLEGES: `
    SELECT TOP 10 CollegeId, CollegeCode, Name, City, Status
    FROM dbo.Colleges
    WHERE IsDeleted = 0
      AND (Name LIKE N'%' + @Q + N'%' OR CollegeCode LIKE N'%' + @Q + N'%')
  `,
  SEARCH_STUDENTS: `
    SELECT TOP 10 StudentId, AdmissionNo, RollNo, StudentName, MobileNumber
    FROM dbo.Students
    WHERE CollegeId = @CollegeId AND IsDeleted = 0
      AND (
        StudentName LIKE N'%' + @Q + N'%'
        OR MobileNumber LIKE N'%' + @Q + N'%'
        OR AdmissionNo LIKE N'%' + @Q + N'%'
        OR RollNo LIKE N'%' + @Q + N'%'
      )
  `,
  SEARCH_STAFF: `
    SELECT TOP 10 StaffId, StaffCode, FullName, Designation, Phone
    FROM dbo.Staff
    WHERE CollegeId = @CollegeId AND IsDeleted = 0
      AND (
        FullName LIKE N'%' + @Q + N'%'
        OR StaffCode LIKE N'%' + @Q + N'%'
        OR Phone LIKE N'%' + @Q + N'%'
      )
  `,
  SEARCH_ENQUIRIES: `
    SELECT TOP 10 EnquiryId, EnquiryNo, StudentName, MobileNumber, Status
    FROM dbo.Enquiries
    WHERE CollegeId = @CollegeId AND IsDeleted = 0
      AND (
        StudentName LIKE N'%' + @Q + N'%'
        OR MobileNumber LIKE N'%' + @Q + N'%'
        OR EnquiryNo LIKE N'%' + @Q + N'%'
      )
  `,
};

module.exports = SHARED_SQL;
