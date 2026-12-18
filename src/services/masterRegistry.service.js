const { sql, executeQuery } = require('../database/queryExecutor');
const { withTransaction } = require('../database/transaction');
const { MASTER_REGISTRY } = require('../config/academicMasters.registry');
const { assertIdsInCollege, assertAcademicHierarchy } = require('../utils/tenantGuard.util');
const { BadRequestError, ConflictError, NotFoundError } = require('../utils/appError');

function getMasterConfig(masterKey) {
  const cfg = MASTER_REGISTRY[masterKey];
  if (!cfg) {
    throw new NotFoundError(`Unknown academic master "${masterKey}"`);
  }
  return cfg;
}

function parseActiveFilter(val) {
  if (val === undefined || val === null || val === '') return null;
  if (val === true || val === 'true' || val === '1' || val === 1) return 1;
  if (val === false || val === 'false' || val === '0' || val === 0) return 0;
  return null;
}

function coerceFieldValue(field, rawValue) {
  const sqlType = field.type();
  if (rawValue === undefined || rawValue === null || rawValue === '') {
    const def = field.defaultVal ? field.defaultVal() : null;
    if (field.required && (def === null || def === undefined || def === '')) {
      throw new BadRequestError(`${field.name} is required`);
    }
    return def;
  }

  if (sqlType === sql.Bit) {
    return rawValue === true || rawValue === 'true' || rawValue === 1 || rawValue === '1' ? 1 : 0;
  }
  if (sqlType === sql.Int) {
    const n = Number(rawValue);
    if (!Number.isInteger(n)) throw new BadRequestError(`${field.name} must be an integer`);
    return n;
  }
  if (sqlType.type === sql.Decimal || (typeof sqlType === 'object' && sqlType.scale !== undefined)) {
    const n = Number(rawValue);
    if (!Number.isFinite(n)) throw new BadRequestError(`${field.name} must be a valid number`);
    return n;
  }
  let str = String(rawValue).trim();
  if (field.uppercase) str = str.toUpperCase();
  if (field.max && str.length > field.max) {
    throw new BadRequestError(`${field.name} cannot exceed ${field.max} characters`);
  }
  if (field.required && !str) throw new BadRequestError(`${field.name} is required`);
  return str;
}

function validateSpecialMasterRules(masterKey, values) {
  if (masterKey === 'batches') {
    if (Number(values.endYear) < Number(values.startYear)) {
      throw new BadRequestError('End year must be on or after start year');
    }
  }
  if (masterKey === 'grading-systems') {
    if (Number(values.minPct) < 0 || Number(values.maxPct) > 100 || Number(values.maxPct) < Number(values.minPct)) {
      throw new BadRequestError('Percentage range must satisfy 0 <= MinPct <= MaxPct <= 100');
    }
  }
  if (masterKey === 'marks-distributions') {
    const sum = Number(values.internalMax || 0) + Number(values.externalMax || 0) + Number(values.practicalMax || 0);
    if (!values.totalMax || Number(values.totalMax) < sum) {
      values.totalMax = sum || Number(values.totalMax || 100);
    }
  }
  if (masterKey === 'time-slots' && values.startTime && values.endTime && values.endTime <= values.startTime) {
    throw new BadRequestError('End time must be after start time');
  }
}

async function validateAndPreparePayload(collegeId, cfg, payload, existingId = null, txReq = null) {
  const values = {};
  const fkChecks = [];

  for (const field of cfg.fields) {
    const val = coerceFieldValue(field, payload[field.name]);
    values[field.name] = val;
    if (field.fkTable && val !== null && val !== undefined) {
      fkChecks.push({ table: field.fkTable, id: val });
    }
  }

  validateSpecialMasterRules(cfg.key, values);

  for (const fk of fkChecks) {
    await assertIdsInCollege(collegeId, fk.table, [fk.id], txReq);
  }

  if (cfg.key === 'batches' || cfg.key === 'class-coordinators' || cfg.key === 'curriculums') {
    await assertAcademicHierarchy(
      collegeId,
      {
        sessionId: values.sessionId || null,
        courseId: values.courseId || null,
        batchId: values.batchId || null,
        classId: values.classId || null,
        semesterId: values.semesterId || null,
        sectionId: values.sectionId || null,
      },
      txReq
    );
  }

  // Enforce unique code within CollegeId
  const codeValue = values[cfg.codeField];
  if (codeValue) {
    const dupRes = await executeQuery(
      `SELECT TOP 1 ${cfg.pk} AS Id
       FROM ${cfg.table}
       WHERE CollegeId = @CollegeId
         AND ${cfg.codeCol} = @CodeVal
         AND IsDeleted = 0
         AND (@ExcludeId IS NULL OR ${cfg.pk} <> @ExcludeId);`,
      [
        { name: 'CollegeId', type: sql.Int, value: collegeId },
        { name: 'CodeVal', type: sql.NVarChar(100), value: String(codeValue) },
        { name: 'ExcludeId', type: sql.Int, value: existingId },
      ],
      txReq
    );
    if (dupRes.recordset.length) {
      throw new ConflictError(`${cfg.label} code "${codeValue}" already exists in this college`);
    }
  }

  return values;
}

async function syncSideEffects(collegeId, cfg, record, values, txReq) {
  if (cfg.key === 'class-coordinators' && values.sectionId && (record.IsActive === true || record.IsActive === 1)) {
    await executeQuery(
      `UPDATE dbo.Sections SET ClassTeacherStaffId = @StaffId WHERE SectionId = @SectionId AND CollegeId = @CollegeId AND IsDeleted = 0`,
      [
        { name: 'StaffId', type: sql.Int, value: values.staffId },
        { name: 'SectionId', type: sql.Int, value: values.sectionId },
        { name: 'CollegeId', type: sql.Int, value: collegeId },
      ],
      txReq
    );
  }
  if (cfg.key === 'hod-assignments' && values.departmentId && (record.IsActive === true || record.IsActive === 1)) {
    await executeQuery(
      `UPDATE dbo.Departments SET HodUserId = @UserId WHERE DepartmentId = @DepartmentId AND CollegeId = @CollegeId AND IsDeleted = 0`,
      [
        { name: 'UserId', type: sql.Int, value: values.userId },
        { name: 'DepartmentId', type: sql.Int, value: values.departmentId },
        { name: 'CollegeId', type: sql.Int, value: collegeId },
      ],
      txReq
    );
  }
}

async function listRecords(collegeId, masterKey, query = {}) {
  const cfg = getMasterConfig(masterKey);
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(200, Math.max(1, parseInt(query.limit, 10) || 100));
  const offset = (page - 1) * limit;

  const params = [
    { name: 'CollegeId', type: sql.Int, value: collegeId },
    { name: 'IsActive', type: sql.Bit, value: parseActiveFilter(query.isActive) },
    { name: 'Search', type: sql.NVarChar(100), value: query.search ? String(query.search).trim() : null },
    { name: 'Offset', type: sql.Int, value: offset },
    { name: 'Limit', type: sql.Int, value: limit },
  ];

  const filterClauses = [];
  for (const f of cfg.filterCols || []) {
    const val = query[f.param] ? parseInt(query[f.param], 10) : null;
    params.push({ name: f.param, type: f.type(), value: Number.isInteger(val) ? val : null });
    filterClauses.push(`AND (@${f.param} IS NULL OR t.${f.col} = @${f.param})`);
  }

  const searchClause = cfg.searchCols?.length
    ? `AND (@Search IS NULL OR ${cfg.searchCols.map((c) => `${c} LIKE N'%' + @Search + N'%'`).join(' OR ')})`
    : '';

  const selectCols = cfg.selectExtra ? `t.*, ${cfg.selectExtra}` : 't.*';
  const sqlText = `
    SELECT ${selectCols}, COUNT(*) OVER() AS TotalCount
    FROM ${cfg.table} t
    ${cfg.joins || ''}
    WHERE t.CollegeId = @CollegeId
      AND t.IsDeleted = 0
      AND (@IsActive IS NULL OR t.IsActive = @IsActive)
      ${filterClauses.join(' ')}
      ${searchClause}
    ORDER BY ${cfg.orderBy || `t.${cfg.pk} DESC`}
    OFFSET @Offset ROWS FETCH NEXT @Limit ROWS ONLY;
  `;

  const res = await executeQuery(sqlText, params);
  const rows = res.recordset;
  return { rows, total: rows[0]?.TotalCount || 0, page, limit };
}

async function createRecord(collegeId, masterKey, payload) {
  const cfg = getMasterConfig(masterKey);
  return withTransaction(async (txReq) => {
    const values = await validateAndPreparePayload(collegeId, cfg, payload, null, txReq);
    const isActive = payload.isActive !== false ? 1 : 0;

    const colNames = ['CollegeId', ...cfg.fields.map((f) => f.col), 'IsActive'];
    const paramNames = ['@CollegeId', ...cfg.fields.map((f) => `@${f.col}`), '@IsActive'];
    const params = [
      { name: 'CollegeId', type: sql.Int, value: collegeId },
      ...cfg.fields.map((f) => ({ name: f.col, type: f.type(), value: values[f.name] })),
      { name: 'IsActive', type: sql.Bit, value: isActive },
    ];

    const res = await executeQuery(
      `INSERT INTO ${cfg.table} (${colNames.join(', ')})
       OUTPUT INSERTED.*
       VALUES (${paramNames.join(', ')});`,
      params,
      txReq
    );
    const created = res.recordset[0];
    await syncSideEffects(collegeId, cfg, created, values, txReq);
    return created;
  });
}

async function updateRecord(collegeId, masterKey, id, payload) {
  const cfg = getMasterConfig(masterKey);
  return withTransaction(async (txReq) => {
    const values = await validateAndPreparePayload(collegeId, cfg, payload, id, txReq);
    const isActive = payload.isActive !== false ? 1 : 0;

    const setClauses = [
      ...cfg.fields.map((f) => `${f.col} = @${f.col}`),
      'IsActive = @IsActive',
      'UpdatedAt = SYSUTCDATETIME()',
    ];
    const params = [
      { name: 'RecordId', type: sql.Int, value: id },
      { name: 'CollegeId', type: sql.Int, value: collegeId },
      ...cfg.fields.map((f) => ({ name: f.col, type: f.type(), value: values[f.name] })),
      { name: 'IsActive', type: sql.Bit, value: isActive },
    ];

    const res = await executeQuery(
      `UPDATE ${cfg.table}
       SET ${setClauses.join(', ')}
       OUTPUT INSERTED.*
       WHERE ${cfg.pk} = @RecordId AND CollegeId = @CollegeId AND IsDeleted = 0;`,
      params,
      txReq
    );
    const updated = res.recordset[0] || null;
    if (updated) {
      await syncSideEffects(collegeId, cfg, updated, values, txReq);
    }
    return updated;
  });
}

async function toggleStatus(collegeId, masterKey, id, isActive) {
  const cfg = getMasterConfig(masterKey);
  const res = await executeQuery(
    `UPDATE ${cfg.table}
     SET IsActive = @IsActive, UpdatedAt = SYSUTCDATETIME()
     OUTPUT INSERTED.*
     WHERE ${cfg.pk} = @RecordId AND CollegeId = @CollegeId AND IsDeleted = 0;`,
    [
      { name: 'RecordId', type: sql.Int, value: id },
      { name: 'CollegeId', type: sql.Int, value: collegeId },
      { name: 'IsActive', type: sql.Bit, value: isActive ? 1 : 0 },
    ]
  );
  return res.recordset[0] || null;
}

async function deleteRecordSafe(collegeId, masterKey, id) {
  const cfg = getMasterConfig(masterKey);

  if (cfg.refs && cfg.refs.length > 0) {
    const selects = cfg.refs.map((r, idx) => {
      const stateFilter = r.softDeleteCol
        ? `AND ${r.softDeleteCol} = 0`
        : r.activeCol
          ? `AND ${r.activeCol} = 1`
          : '';
      return `(SELECT COUNT(*) FROM ${r.table} WHERE CollegeId = @CollegeId AND ${r.col} = @RecordId ${stateFilter}) AS ref_${idx}`;
    });
    const refRes = await executeQuery(
      `SELECT ${selects.join(', ')};`,
      [
        { name: 'CollegeId', type: sql.Int, value: collegeId },
        { name: 'RecordId', type: sql.Int, value: id },
      ]
    );
    const row = refRes.recordset[0] || {};
    const blocking = cfg.refs
      .map((r, idx) => ({ label: r.label, count: Number(row[`ref_${idx}`] || 0) }))
      .filter((x) => x.count > 0)
      .map((x) => `${x.count} ${x.label}`);

    if (blocking.length > 0) {
      throw new ConflictError(
        `Cannot delete ${cfg.label}: it is currently referenced by ${blocking.join(', ')}. Deactivate it instead.`
      );
    }
  }

  const delRes = await executeQuery(
    `UPDATE ${cfg.table}
     SET IsDeleted = 1, IsActive = 0, UpdatedAt = SYSUTCDATETIME()
     WHERE ${cfg.pk} = @RecordId AND CollegeId = @CollegeId AND IsDeleted = 0;`,
    [
      { name: 'RecordId', type: sql.Int, value: id },
      { name: 'CollegeId', type: sql.Int, value: collegeId },
    ]
  );
  return delRes.rowsAffected[0] > 0;
}

async function listBatchStudents(collegeId, batchId) {
  const batchRes = await executeQuery(
    `SELECT TOP 1 b.*, c.CourseName, d.DepartmentName, ses.SessionName
     FROM dbo.Batches b
     INNER JOIN dbo.Courses c ON c.CourseId = b.CourseId
     LEFT JOIN dbo.Departments d ON d.DepartmentId = b.DepartmentId
     INNER JOIN dbo.AcademicSessions ses ON ses.SessionId = b.SessionId
     WHERE b.BatchId = @BatchId AND b.CollegeId = @CollegeId AND b.IsDeleted = 0;`,
    [
      { name: 'BatchId', type: sql.Int, value: batchId },
      { name: 'CollegeId', type: sql.Int, value: collegeId },
    ]
  );
  const batch = batchRes.recordset[0];
  if (!batch) throw new NotFoundError('Batch not found');

  const stuRes = await executeQuery(
    `SELECT s.StudentId, s.AdmissionNo, s.RollNo, s.StudentName, s.MobileNumber, s.Email, s.Status,
            c.CourseName, cl.ClassName, sem.SemesterName, sec.SectionName, u.Username,
            CASE WHEN s.UserId IS NOT NULL AND u.UserId IS NOT NULL THEN N'CREATED' ELSE N'NOT_CREATED' END AS LoginStatus
     FROM dbo.Students s
     INNER JOIN dbo.Courses c ON c.CourseId = s.CourseId
     LEFT JOIN dbo.Classes cl ON cl.ClassId = s.ClassId
     LEFT JOIN dbo.Semesters sem ON sem.SemesterId = s.SemesterId
     LEFT JOIN dbo.Sections sec ON sec.SectionId = s.SectionId
     LEFT JOIN dbo.Users u ON u.UserId = s.UserId AND u.IsDeleted = 0
     WHERE s.CollegeId = @CollegeId AND s.IsDeleted = 0
       AND (s.BatchId = @BatchId OR s.AdmissionBatch = @BatchName OR s.AdmissionBatch = @BatchCode)
     ORDER BY s.RollNo ASC, s.StudentName ASC;`,
    [
      { name: 'CollegeId', type: sql.Int, value: collegeId },
      { name: 'BatchId', type: sql.Int, value: batchId },
      { name: 'BatchName', type: sql.NVarChar(100), value: batch.BatchName },
      { name: 'BatchCode', type: sql.NVarChar(40), value: batch.BatchCode },
    ]
  );

  return { batch, students: stuRes.recordset };
}

function getMasterCatalog() {
  return Object.values(MASTER_REGISTRY).map((m) => ({
    key: m.key,
    category: m.category,
    label: m.label,
    pluralLabel: m.pluralLabel,
  }));
}

module.exports = {
  listRecords,
  createRecord,
  updateRecord,
  toggleStatus,
  deleteRecordSafe,
  listBatchStudents,
  getMasterCatalog,
};
