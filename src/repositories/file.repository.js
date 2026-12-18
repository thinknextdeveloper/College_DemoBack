const { sql, executeQuery } = require('../database/queryExecutor');
const FILE_SQL = require('../sql/file.sql');

async function insertFile(data, txReq = null) {
  const res = await executeQuery(
    FILE_SQL.INSERT_FILE,
    [
      { name: 'CollegeId', type: sql.Int, value: data.collegeId || null },
      { name: 'EntityType', type: sql.NVarChar(50), value: data.entityType },
      { name: 'EntityId', type: sql.Int, value: data.entityId || null },
      { name: 'OriginalName', type: sql.NVarChar(255), value: data.originalName },
      { name: 'StoredName', type: sql.NVarChar(255), value: data.storedName },
      { name: 'RelativePath', type: sql.NVarChar(500), value: data.relativePath },
      { name: 'MimeType', type: sql.NVarChar(150), value: data.mimeType },
      { name: 'SizeBytes', type: sql.BigInt, value: data.sizeBytes },
      { name: 'UploadedBy', type: sql.Int, value: data.uploadedBy },
    ],
    txReq
  );
  return res.recordset[0];
}

async function findFileById(collegeId, fileId) {
  const res = await executeQuery(FILE_SQL.FIND_FILE_BY_ID, [
    { name: 'CollegeId', type: sql.Int, value: collegeId || null },
    { name: 'FileId', type: sql.Int, value: fileId },
  ]);
  return res.recordset[0] || null;
}

module.exports = { insertFile, findFileById };
