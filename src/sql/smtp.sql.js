const SMTP_SQL = {
  LIST_CONFIGS: `
    SELECT SmtpConfigId, ConfigName, Provider, Host, Port, EncryptionType, Secure,
           Username,
           CASE WHEN PasswordEncrypted IS NOT NULL AND LEN(PasswordEncrypted) > 0 THEN CAST(1 AS BIT) ELSE CAST(0 AS BIT) END AS HasPassword,
           FromEmail, FromName, IsDefault, IsEnabled,
           LastTestStatus, LastTestMessage, LastTestedAt, CreatedAt, UpdatedAt
    FROM dbo.SmtpConfigurations
    WHERE IsDeleted = 0
    ORDER BY IsDefault DESC, SmtpConfigId ASC;
  `,

  FIND_PUBLIC_BY_ID: `
    SELECT SmtpConfigId, ConfigName, Provider, Host, Port, EncryptionType, Secure,
           Username,
           CASE WHEN PasswordEncrypted IS NOT NULL AND LEN(PasswordEncrypted) > 0 THEN CAST(1 AS BIT) ELSE CAST(0 AS BIT) END AS HasPassword,
           FromEmail, FromName, IsDefault, IsEnabled,
           LastTestStatus, LastTestMessage, LastTestedAt, CreatedAt, UpdatedAt
    FROM dbo.SmtpConfigurations
    WHERE SmtpConfigId = @SmtpConfigId AND IsDeleted = 0;
  `,

  FIND_INTERNAL_BY_ID: `
    SELECT TOP 1 *
    FROM dbo.SmtpConfigurations
    WHERE SmtpConfigId = @SmtpConfigId AND IsDeleted = 0;
  `,

  FIND_ACTIVE_DEFAULT_INTERNAL: `
    SELECT TOP 1 *
    FROM dbo.SmtpConfigurations
    WHERE IsDeleted = 0 AND IsEnabled = 1 AND IsDefault = 1
      AND Host <> N'' AND Username <> N'' AND PasswordEncrypted IS NOT NULL
    ORDER BY SmtpConfigId ASC;
  `,

  CLEAR_DEFAULT: `
    UPDATE dbo.SmtpConfigurations
    SET IsDefault = 0, UpdatedAt = SYSUTCDATETIME()
    WHERE IsDeleted = 0;
  `,

  CREATE_CONFIG: `
    INSERT INTO dbo.SmtpConfigurations (
      ConfigName, Provider, Host, Port, EncryptionType, Secure,
      Username, PasswordEncrypted, FromEmail, FromName,
      IsDefault, IsEnabled, CreatedBy
    )
    OUTPUT INSERTED.SmtpConfigId
    VALUES (
      @ConfigName, @Provider, @Host, @Port, @EncryptionType, @Secure,
      @Username, @PasswordEncrypted, @FromEmail, @FromName,
      @IsDefault, @IsEnabled, @CreatedBy
    );
  `,

  UPDATE_CONFIG: `
    UPDATE dbo.SmtpConfigurations
    SET ConfigName = @ConfigName,
        Provider = @Provider,
        Host = @Host,
        Port = @Port,
        EncryptionType = @EncryptionType,
        Secure = @Secure,
        Username = @Username,
        PasswordEncrypted = ISNULL(@PasswordEncrypted, PasswordEncrypted),
        FromEmail = @FromEmail,
        FromName = @FromName,
        IsDefault = @IsDefault,
        IsEnabled = @IsEnabled,
        UpdatedAt = SYSUTCDATETIME()
    WHERE SmtpConfigId = @SmtpConfigId AND IsDeleted = 0;
  `,

  SET_DEFAULT: `
    UPDATE dbo.SmtpConfigurations
    SET IsDefault = 1, UpdatedAt = SYSUTCDATETIME()
    WHERE SmtpConfigId = @SmtpConfigId AND IsDeleted = 0;
  `,

  SET_ENABLED: `
    UPDATE dbo.SmtpConfigurations
    SET IsEnabled = @IsEnabled, UpdatedAt = SYSUTCDATETIME()
    WHERE SmtpConfigId = @SmtpConfigId AND IsDeleted = 0;
  `,

  UPDATE_TEST_RESULT: `
    UPDATE dbo.SmtpConfigurations
    SET LastTestStatus = @LastTestStatus,
        LastTestMessage = @LastTestMessage,
        LastTestedAt = SYSUTCDATETIME(),
        UpdatedAt = SYSUTCDATETIME()
    WHERE SmtpConfigId = @SmtpConfigId AND IsDeleted = 0;
  `,

  SOFT_DELETE: `
    UPDATE dbo.SmtpConfigurations
    SET IsDeleted = 1, IsDefault = 0, IsEnabled = 0, UpdatedAt = SYSUTCDATETIME()
    WHERE SmtpConfigId = @SmtpConfigId AND IsDeleted = 0;
  `,
};

module.exports = SMTP_SQL;
