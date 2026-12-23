const METADATA_SQL = {
  LIST_MASTER_CATEGORIES: `
    SELECT CategoryId, CategoryKey, Label, ModuleCode, DisplayOrder, IsActive
    FROM dbo.MasterCategories
    WHERE IsActive = 1
    ORDER BY DisplayOrder ASC, CategoryId ASC;
  `,
  LIST_MASTER_DEFINITIONS: `
    SELECT MasterId, MasterKey, CategoryKey, Label, PluralLabel, Endpoint, LookupUrl,
           PkField, RenderMode, ExportEnabled, ImportEnabled, SearchKeysJson,
           FiltersJson, ColumnsJson, FieldsJson, DisplayOrder, IsActive, RequiredPermission
    FROM dbo.MasterDefinitions
    WHERE IsActive = 1
    ORDER BY DisplayOrder ASC, MasterId ASC;
  `,
  LIST_REPORT_DEFINITIONS: `
    SELECT ReportId, ReportKey, Title, Scope, FiltersJson,
           ExportExcelEnabled, ExportPdfEnabled, RequiredPermission, DisplayOrder, IsActive
    FROM dbo.ReportDefinitions
    WHERE IsActive = 1
      AND (@Scope IS NULL OR Scope = N'BOTH' OR Scope = @Scope)
    ORDER BY DisplayOrder ASC, ReportId ASC;
  `,
  LIST_LOOKUP_OPTIONS: `
    SELECT OptionId, LookupType, OptionValue, OptionLabel, DisplayOrder, CollegeId
    FROM dbo.LookupOptions
    WHERE IsActive = 1
      AND (CollegeId IS NULL OR CollegeId = @CollegeId)
    ORDER BY LookupType ASC, DisplayOrder ASC, OptionId ASC;
  `,
  LIST_DASHBOARD_WIDGETS: `
    SELECT WidgetId, PanelKey, WidgetKey, Title, MetricKey, Icon, AccentClass,
           DisplayOrder, IsVisible, IsActive, CollegeId, RequiredPermission
    FROM dbo.DashboardWidgets
    WHERE PanelKey = @PanelKey
      AND IsActive = 1
      AND IsVisible = 1
      AND (CollegeId IS NULL OR CollegeId = @CollegeId)
    ORDER BY DisplayOrder ASC, WidgetId ASC;
  `,
};

module.exports = METADATA_SQL;
