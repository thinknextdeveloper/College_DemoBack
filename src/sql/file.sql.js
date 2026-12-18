const FILE_SQL = {
  INSERT_FILE: `
    INSERT INTO dbo.FileAttachments (CollegeId, EntityType, EntityId, OriginalName, StoredName, RelativePath, MimeType, SizeBytes, UploadedBy)
    OUTPUT INSERTED.*
    VALUES (@CollegeId, @EntityType, @EntityId, @OriginalName, @StoredName, @RelativePath, @MimeType, @SizeBytes, @UploadedBy);
  `,

  FIND_FILE_BY_ID: `
    SELECT TOP 1 *
    FROM dbo.FileAttachments
    WHERE FileId = @FileId
      AND IsDeleted = 0
      AND (@CollegeId IS NULL OR CollegeId = @CollegeId);
  `,

  SOFT_DELETE_FILE: `
    UPDATE dbo.FileAttachments
    SET IsDeleted = 1
    WHERE FileId = @FileId AND (@CollegeId IS NULL OR CollegeId = @CollegeId) AND IsDeleted = 0;
  `,
};

module.exports = FILE_SQL;
