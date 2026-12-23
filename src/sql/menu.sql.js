const MENU_SQL = {
  LIST_EFFECTIVE_MENUS: `
    SELECT m.MenuId, m.ParentMenuId, m.ModuleId, m.ModuleCode, m.PanelKey,
           m.MenuName, m.MenuLabel, m.RoutePath, m.Icon, m.DisplayOrder,
           m.IsVisible, m.IsActive, m.RequiredPermission, m.CollegeId
    FROM dbo.Menus m
    WHERE m.PanelKey = @PanelKey
      AND m.IsActive = 1
      AND m.IsVisible = 1
      AND (m.CollegeId IS NULL OR m.CollegeId = @CollegeId)
    ORDER BY m.DisplayOrder ASC, m.MenuId ASC;
  `,

  LIST_MANAGE_MENUS: `
    SELECT m.MenuId, m.ParentMenuId, m.ModuleId, m.ModuleCode, m.PanelKey,
           m.MenuName, m.MenuLabel, m.RoutePath, m.Icon, m.DisplayOrder,
           m.IsVisible, m.IsActive, m.RequiredPermission, m.CollegeId,
           m.CreatedAt, m.UpdatedAt,
           pm.MenuLabel AS ParentMenuLabel,
           mod.ModuleName,
           c.CollegeCode
    FROM dbo.Menus m
    LEFT JOIN dbo.Menus pm ON pm.MenuId = m.ParentMenuId
    LEFT JOIN dbo.Modules mod ON mod.ModuleId = m.ModuleId
    LEFT JOIN dbo.Colleges c ON c.CollegeId = m.CollegeId
    WHERE (@PanelKey IS NULL OR m.PanelKey = @PanelKey)
      AND (
        (@IsSuperAdmin = 1 AND (@CollegeId IS NULL OR m.CollegeId = @CollegeId OR m.CollegeId IS NULL))
        OR (@IsSuperAdmin = 0 AND (m.CollegeId = @CollegeId OR m.CollegeId IS NULL))
      )
    ORDER BY m.PanelKey ASC, m.DisplayOrder ASC, m.MenuId ASC;
  `,

  FIND_MENU_BY_ID: `
    SELECT TOP 1 MenuId, ParentMenuId, ModuleId, ModuleCode, PanelKey,
                 MenuName, MenuLabel, RoutePath, Icon, DisplayOrder,
                 IsVisible, IsActive, RequiredPermission, CollegeId
    FROM dbo.Menus
    WHERE MenuId = @MenuId;
  `,

  FIND_MODULE_BY_CODE: `
    SELECT TOP 1 ModuleId, ModuleCode, ModuleName FROM dbo.Modules WHERE ModuleCode = @ModuleCode;
  `,

  CREATE_MENU: `
    INSERT INTO dbo.Menus (
      ParentMenuId, ModuleId, ModuleCode, PanelKey, MenuName, MenuLabel,
      RoutePath, Icon, DisplayOrder, IsVisible, IsActive, RequiredPermission, CollegeId
    )
    OUTPUT INSERTED.*
    VALUES (
      @ParentMenuId, @ModuleId, @ModuleCode, @PanelKey, @MenuName, @MenuLabel,
      @RoutePath, @Icon, @DisplayOrder, @IsVisible, @IsActive, @RequiredPermission, @CollegeId
    );
  `,

  UPDATE_MENU: `
    UPDATE dbo.Menus
    SET ParentMenuId = @ParentMenuId,
        ModuleId = @ModuleId,
        ModuleCode = @ModuleCode,
        MenuLabel = @MenuLabel,
        RoutePath = @RoutePath,
        Icon = @Icon,
        DisplayOrder = @DisplayOrder,
        IsVisible = @IsVisible,
        IsActive = @IsActive,
        RequiredPermission = @RequiredPermission,
        UpdatedAt = SYSUTCDATETIME()
    OUTPUT INSERTED.*
    WHERE MenuId = @MenuId;
  `,

  UPDATE_MENU_ORDER: `
    UPDATE dbo.Menus
    SET DisplayOrder = @DisplayOrder,
        ParentMenuId = CASE WHEN @HasParent = 1 THEN @ParentMenuId ELSE ParentMenuId END,
        UpdatedAt = SYSUTCDATETIME()
    WHERE MenuId = @MenuId
      AND (@IsSuperAdmin = 1 OR CollegeId = @CollegeId);
  `,

  SOFT_DISABLE_MENU: `
    UPDATE dbo.Menus
    SET IsActive = 0, IsVisible = 0, UpdatedAt = SYSUTCDATETIME()
    WHERE MenuId = @MenuId;
  `,
};

module.exports = MENU_SQL;
