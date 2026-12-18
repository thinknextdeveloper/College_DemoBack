const CUSTOM_FIELD_SQL = {
  LIST_FIELDS: `
    SELECT CustomFieldId, CollegeId, ModuleCode, FieldKey, FieldLabel, FieldType, OptionsJson, IsRequired, SortOrder, IsActive, CreatedAt
    FROM dbo.CustomFields
    WHERE CollegeId = @CollegeId
      AND IsDeleted = 0
      AND (@ModuleCode IS NULL OR ModuleCode = @ModuleCode)
    ORDER BY ModuleCode ASC, SortOrder ASC, CustomFieldId ASC;
  `,

  CREATE_FIELD: `
    INSERT INTO dbo.CustomFields (CollegeId, ModuleCode, FieldKey, FieldLabel, FieldType, OptionsJson, IsRequired, SortOrder)
    OUTPUT INSERTED.*
    VALUES (@CollegeId, @ModuleCode, @FieldKey, @FieldLabel, @FieldType, @OptionsJson, @IsRequired, @SortOrder);
  `,

  UPDATE_FIELD: `
    UPDATE dbo.CustomFields
    SET FieldLabel = @FieldLabel,
        FieldType = @FieldType,
        OptionsJson = @OptionsJson,
        IsRequired = @IsRequired,
        SortOrder = @SortOrder,
        IsActive = @IsActive
    OUTPUT INSERTED.*
    WHERE CustomFieldId = @CustomFieldId AND CollegeId = @CollegeId AND IsDeleted = 0;
  `,

  SOFT_DELETE_FIELD: `
    UPDATE dbo.CustomFields
    SET IsDeleted = 1
    WHERE CustomFieldId = @CustomFieldId AND CollegeId = @CollegeId AND IsDeleted = 0;
  `,

  UPSERT_FIELD_VALUE: `
    MERGE dbo.CustomFieldValues AS target
    USING (SELECT @CollegeId AS CollegeId, @CustomFieldId AS CustomFieldId, @EntityType AS EntityType, @EntityId AS EntityId) AS src
    ON target.CollegeId = src.CollegeId AND target.CustomFieldId = src.CustomFieldId
       AND target.EntityType = src.EntityType AND target.EntityId = src.EntityId
    WHEN MATCHED THEN
      UPDATE SET FieldValue = @FieldValue, UpdatedAt = SYSUTCDATETIME()
    WHEN NOT MATCHED THEN
      INSERT (CollegeId, CustomFieldId, EntityType, EntityId, FieldValue)
      VALUES (@CollegeId, @CustomFieldId, @EntityType, @EntityId, @FieldValue);
  `,

  GET_ENTITY_VALUES: `
    SELECT cf.CustomFieldId, cf.FieldKey, cf.FieldLabel, cf.FieldType, cf.IsRequired, cfv.FieldValue
    FROM dbo.CustomFields cf
    LEFT JOIN dbo.CustomFieldValues cfv
      ON cfv.CustomFieldId = cf.CustomFieldId AND cfv.CollegeId = @CollegeId
     AND cfv.EntityType = @EntityType AND cfv.EntityId = @EntityId
    WHERE cf.CollegeId = @CollegeId AND cf.ModuleCode = @ModuleCode AND cf.IsDeleted = 0 AND cf.IsActive = 1
    ORDER BY cf.SortOrder ASC;
  `,
};

module.exports = CUSTOM_FIELD_SQL;
