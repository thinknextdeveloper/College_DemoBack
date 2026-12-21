const RBAC_SQL = {
  GET_ENABLED_MODULES_FOR_COLLEGE: `
    SELECT m.ModuleCode, m.ModuleName, m.Category, m.SortOrder,
           ISNULL(ms.IsEnabled, CASE WHEN m.Category = N'CORE' THEN 1 ELSE 0 END) AS IsEnabled,
           ms.ConfigJson
    FROM dbo.Modules m
    LEFT JOIN dbo.ModuleSettings ms ON ms.ModuleCode = m.ModuleCode AND ms.CollegeId = @CollegeId
    WHERE m.ModuleCode <> N'SUPER_ADMIN'
    ORDER BY m.SortOrder ASC;
  `,

  GET_ALL_MODULES: `
    SELECT ModuleId, ModuleCode, ModuleName, Category, Description, SortOrder, IsSystem
    FROM dbo.Modules
    ORDER BY SortOrder ASC;
  `,

  GET_ALL_PERMISSIONS: `
    SELECT p.PermissionId, p.ModuleCode, p.PermissionKey, p.ActionName, p.PageKey, p.Description,
           m.ModuleName, m.Category
    FROM dbo.Permissions p
    INNER JOIN dbo.Modules m ON m.ModuleCode = p.ModuleCode
    ORDER BY m.SortOrder ASC, p.PermissionId ASC;
  `,

  GET_ROLE_WITH_CHAIN: `
    WITH RoleHierarchy AS (
      SELECT RoleId, ParentRoleId, RoleCode, RoleName, DataScope, 0 AS Depth
      FROM dbo.Roles
      WHERE RoleId = @RoleId AND IsDeleted = 0
      UNION ALL
      SELECT parent.RoleId, parent.ParentRoleId, parent.RoleCode, parent.RoleName, parent.DataScope, rh.Depth + 1
      FROM dbo.Roles parent
      INNER JOIN RoleHierarchy rh ON rh.ParentRoleId = parent.RoleId
      WHERE parent.IsDeleted = 0 AND rh.Depth < 5
    )
    SELECT RoleId, ParentRoleId, RoleCode, RoleName, DataScope, Depth
    FROM RoleHierarchy
    ORDER BY Depth DESC; -- Parent permissions first, child overrides last
  `,

  GET_ROLE_PERMISSIONS_FOR_ROLE_IDS: `
    SELECT rp.RoleId, p.PermissionId, p.ModuleCode, p.PermissionKey, p.ActionName,
           rp.IsAllowed, rp.FieldRestrictionsJson, rp.DataScopeOverride
    FROM dbo.RolePermissions rp
    INNER JOIN dbo.Permissions p ON p.PermissionId = rp.PermissionId
    WHERE rp.RoleId IN (SELECT TRY_CAST(value AS INT) FROM STRING_SPLIT(@RoleIdsCsv, ','))
      AND rp.IsAllowed = 1;
  `,

  GET_USER_PERMISSION_OVERRIDES: `
    SELECT up.UserPermissionId, p.PermissionId, p.ModuleCode, p.PermissionKey, p.ActionName,
           up.Effect, up.FieldRestrictionsJson, up.DataScopeOverride
    FROM dbo.UserPermissions up
    INNER JOIN dbo.Permissions p ON p.PermissionId = up.PermissionId
    WHERE up.UserId = @UserId;
  `,

  GET_STAFF_ASSIGNED_CLASSES: `
    SELECT DISTINCT ClassId, SectionId, SubjectId
    FROM dbo.StaffSubjectAllocations
    WHERE CollegeId = @CollegeId AND StaffId = @StaffId AND IsActive = 1;
  `,

  LIST_ROLES_FOR_COLLEGE: `
    SELECT r.RoleId, r.CollegeId, r.RoleCode, r.RoleName, r.Description, r.DataScope, r.ParentRoleId,
           r.IsSystemRole, r.IsActive, r.CreatedAt,
           pr.RoleName AS ParentRoleName
    FROM dbo.Roles r
    LEFT JOIN dbo.Roles pr ON pr.RoleId = r.ParentRoleId
    WHERE r.IsDeleted = 0
      AND (r.CollegeId = @CollegeId OR (@IncludeGlobal = 1 AND r.CollegeId IS NULL))
    ORDER BY r.IsSystemRole DESC, r.RoleName ASC;
  `,

  CREATE_ROLE: `
    INSERT INTO dbo.Roles (CollegeId, RoleCode, RoleName, Description, DataScope, ParentRoleId, IsSystemRole, IsActive, CreatedBy)
    OUTPUT INSERTED.*
    VALUES (@CollegeId, @RoleCode, @RoleName, @Description, @DataScope, @ParentRoleId, 0, 1, @CreatedBy);
  `,

  UPDATE_ROLE: `
    UPDATE dbo.Roles
    SET RoleName = @RoleName,
        Description = @Description,
        DataScope = @DataScope,
        ParentRoleId = @ParentRoleId,
        IsActive = @IsActive,
        UpdatedAt = SYSUTCDATETIME()
    OUTPUT INSERTED.*
    WHERE RoleId = @RoleId AND CollegeId = @CollegeId AND IsSystemRole = 0 AND IsDeleted = 0;
  `,

  SOFT_DELETE_ROLE: `
    UPDATE dbo.Roles
    SET IsDeleted = 1, UpdatedAt = SYSUTCDATETIME()
    WHERE RoleId = @RoleId AND CollegeId = @CollegeId AND IsSystemRole = 0 AND IsDeleted = 0;
  `,

  CLEAR_ROLE_PERMISSIONS: `
    DELETE FROM dbo.RolePermissions WHERE RoleId = @RoleId;
  `,

  UPSERT_ROLE_PERMISSION: `
    MERGE dbo.RolePermissions AS target
    USING (SELECT @RoleId AS RoleId, @PermissionId AS PermissionId) AS src
    ON target.RoleId = src.RoleId AND target.PermissionId = src.PermissionId
    WHEN MATCHED THEN
      UPDATE SET IsAllowed = @IsAllowed, FieldRestrictionsJson = @FieldRestrictionsJson,
                 DataScopeOverride = @DataScopeOverride, UpdatedAt = SYSUTCDATETIME()
    WHEN NOT MATCHED THEN
      INSERT (RoleId, PermissionId, IsAllowed, FieldRestrictionsJson, DataScopeOverride)
      VALUES (@RoleId, @PermissionId, @IsAllowed, @FieldRestrictionsJson, @DataScopeOverride);
  `,

  CLEAR_USER_PERMISSIONS: `
    DELETE FROM dbo.UserPermissions WHERE UserId = @UserId AND CollegeId = @CollegeId;
  `,

  INSERT_USER_PERMISSION: `
    INSERT INTO dbo.UserPermissions (CollegeId, UserId, PermissionId, Effect, FieldRestrictionsJson, DataScopeOverride, UpdatedBy)
    VALUES (@CollegeId, @UserId, @PermissionId, @Effect, @FieldRestrictionsJson, @DataScopeOverride, @UpdatedBy);
  `,

  INSERT_PERMISSION_HISTORY: `
    INSERT INTO dbo.PermissionChangeHistory (CollegeId, TargetType, TargetId, PermissionKey, OldValue, NewValue, ChangedBy, Remarks)
    VALUES (@CollegeId, @TargetType, @TargetId, @PermissionKey, @OldValue, @NewValue, @ChangedBy, @Remarks);
  `,

  LIST_PERMISSION_HISTORY: `
    SELECT TOP 100 h.*, u.FullName AS ChangedByName, u.Username AS ChangedByUsername
    FROM dbo.PermissionChangeHistory h
    LEFT JOIN dbo.Users u ON u.UserId = h.ChangedBy
    WHERE (@CollegeId IS NULL OR h.CollegeId = @CollegeId)
    ORDER BY h.ChangedAt DESC;
  `,

  UPSERT_MODULE_SETTING: `
    MERGE dbo.ModuleSettings AS target
    USING (SELECT @CollegeId AS CollegeId, @ModuleCode AS ModuleCode) AS src
    ON target.CollegeId = src.CollegeId AND target.ModuleCode = src.ModuleCode
    WHEN MATCHED THEN
      UPDATE SET IsEnabled = @IsEnabled, ConfigJson = @ConfigJson, UpdatedBy = @UpdatedBy, UpdatedAt = SYSUTCDATETIME()
    WHEN NOT MATCHED THEN
      INSERT (CollegeId, ModuleCode, IsEnabled, ConfigJson, UpdatedBy)
      VALUES (@CollegeId, @ModuleCode, @IsEnabled, @ConfigJson, @UpdatedBy);
  `,
};

module.exports = RBAC_SQL;
