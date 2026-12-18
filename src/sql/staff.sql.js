const STAFF_SQL = {
  LIST_STAFF: `
    SELECT s.*, d.DepartmentName, u.Username, u.IsActive AS LoginActive, r.RoleName,
           desg.DesignationName, ft.TypeName AS FacultyTypeName, fc.CategoryName AS FacultyCategoryName,
           COUNT(*) OVER() AS TotalCount
    FROM dbo.Staff s
    INNER JOIN dbo.Users u ON u.UserId = s.UserId
    LEFT JOIN dbo.Departments d ON d.DepartmentId = s.DepartmentId
    LEFT JOIN dbo.Roles r ON r.RoleId = u.RoleId
    LEFT JOIN dbo.Designations desg ON desg.DesignationId = s.DesignationId
    LEFT JOIN dbo.FacultyTypes ft ON ft.FacultyTypeId = s.FacultyTypeId
    LEFT JOIN dbo.FacultyCategories fc ON fc.FacultyCategoryId = s.FacultyCategoryId
    WHERE s.CollegeId = @CollegeId AND s.IsDeleted = 0
      AND (@DepartmentId IS NULL OR s.DepartmentId = @DepartmentId)
      AND (@Status IS NULL OR s.Status = @Status)
      AND (@Search IS NULL OR s.FullName LIKE N'%' + @Search + N'%' OR s.StaffCode LIKE N'%' + @Search + N'%' OR s.Phone LIKE N'%' + @Search + N'%')
    ORDER BY s.CreatedAt DESC
    OFFSET @Offset ROWS FETCH NEXT @Limit ROWS ONLY;
  `,

  FIND_BY_ID: `
    SELECT s.*, d.DepartmentName, u.Username, u.UserType, u.RoleId, u.IsActive AS LoginActive,
           desg.DesignationName, ft.TypeName AS FacultyTypeName, fc.CategoryName AS FacultyCategoryName
    FROM dbo.Staff s
    INNER JOIN dbo.Users u ON u.UserId = s.UserId
    LEFT JOIN dbo.Departments d ON d.DepartmentId = s.DepartmentId
    LEFT JOIN dbo.Designations desg ON desg.DesignationId = s.DesignationId
    LEFT JOIN dbo.FacultyTypes ft ON ft.FacultyTypeId = s.FacultyTypeId
    LEFT JOIN dbo.FacultyCategories fc ON fc.FacultyCategoryId = s.FacultyCategoryId
    WHERE s.StaffId = @StaffId AND s.CollegeId = @CollegeId AND s.IsDeleted = 0;
  `,

  CREATE_STAFF: `
    INSERT INTO dbo.Staff (
      CollegeId, UserId, StaffCode, DepartmentId, DesignationId, FacultyTypeId, FacultyCategoryId,
      FullName, Designation, Qualification, Gender, DateOfBirth, JoiningDate, Phone, Email, Address, Status
    )
    OUTPUT INSERTED.*
    VALUES (
      @CollegeId, @UserId, @StaffCode, @DepartmentId, @DesignationId, @FacultyTypeId, @FacultyCategoryId,
      @FullName, @Designation, @Qualification, @Gender, @DateOfBirth, @JoiningDate, @Phone, @Email, @Address, @Status
    );
  `,

  UPDATE_STAFF: `
    UPDATE dbo.Staff
    SET DepartmentId = @DepartmentId, DesignationId = @DesignationId, FacultyTypeId = @FacultyTypeId, FacultyCategoryId = @FacultyCategoryId,
        FullName = @FullName, Designation = @Designation,
        Qualification = @Qualification, Gender = @Gender, DateOfBirth = @DateOfBirth,
        JoiningDate = @JoiningDate, Phone = @Phone, Email = @Email, Address = @Address,
        Status = @Status, UpdatedAt = SYSUTCDATETIME()
    OUTPUT INSERTED.*
    WHERE StaffId = @StaffId AND CollegeId = @CollegeId AND IsDeleted = 0;
  `,

  SOFT_DELETE: `
    UPDATE dbo.Staff SET IsDeleted = 1, Status = N'INACTIVE', UpdatedAt = SYSUTCDATETIME()
    WHERE StaffId = @StaffId AND CollegeId = @CollegeId AND IsDeleted = 0;
  `,
};

module.exports = STAFF_SQL;
