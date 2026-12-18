const { sql, executeQuery } = require('../database/queryExecutor');
const CUSTOM_FIELD_SQL = require('../sql/customField.sql');

async function listFields(collegeId, moduleCode = null) {
  const res = await executeQuery(CUSTOM_FIELD_SQL.LIST_FIELDS, [
    { name: 'CollegeId', type: sql.Int, value: collegeId },
    { name: 'ModuleCode', type: sql.NVarChar(50), value: moduleCode },
  ]);
  return res.recordset;
}

async function createField(collegeId, data) {
  const res = await executeQuery(CUSTOM_FIELD_SQL.CREATE_FIELD, [
    { name: 'CollegeId', type: sql.Int, value: collegeId },
    { name: 'ModuleCode', type: sql.NVarChar(50), value: data.moduleCode },
    { name: 'FieldKey', type: sql.NVarChar(80), value: data.fieldKey },
    { name: 'FieldLabel', type: sql.NVarChar(120), value: data.fieldLabel },
    { name: 'FieldType', type: sql.NVarChar(30), value: data.fieldType },
    { name: 'OptionsJson', type: sql.NVarChar(sql.MAX), value: data.options ? JSON.stringify(data.options) : null },
    { name: 'IsRequired', type: sql.Bit, value: data.isRequired ? 1 : 0 },
    { name: 'SortOrder', type: sql.Int, value: data.sortOrder || 0 },
  ]);
  return res.recordset[0];
}

async function updateField(collegeId, customFieldId, data) {
  const res = await executeQuery(CUSTOM_FIELD_SQL.UPDATE_FIELD, [
    { name: 'CustomFieldId', type: sql.Int, value: customFieldId },
    { name: 'CollegeId', type: sql.Int, value: collegeId },
    { name: 'FieldLabel', type: sql.NVarChar(120), value: data.fieldLabel },
    { name: 'FieldType', type: sql.NVarChar(30), value: data.fieldType },
    { name: 'OptionsJson', type: sql.NVarChar(sql.MAX), value: data.options ? JSON.stringify(data.options) : null },
    { name: 'IsRequired', type: sql.Bit, value: data.isRequired ? 1 : 0 },
    { name: 'SortOrder', type: sql.Int, value: data.sortOrder || 0 },
    { name: 'IsActive', type: sql.Bit, value: data.isActive !== false ? 1 : 0 },
  ]);
  return res.recordset[0] || null;
}

async function softDeleteField(collegeId, customFieldId) {
  const res = await executeQuery(CUSTOM_FIELD_SQL.SOFT_DELETE_FIELD, [
    { name: 'CustomFieldId', type: sql.Int, value: customFieldId },
    { name: 'CollegeId', type: sql.Int, value: collegeId },
  ]);
  return res.rowsAffected[0] > 0;
}

async function saveEntityValues(collegeId, entityType, entityId, valuesMap = {}, txReq = null) {
  const entries = Object.entries(valuesMap || {});
  if (!entries.length) return;
  const fields = await listFields(collegeId, entityType.toUpperCase());
  const byKey = new Map(fields.map((f) => [f.FieldKey, f.CustomFieldId]));

  for (const [key, val] of entries) {
    const fieldId = byKey.get(key) || (Number.isInteger(Number(key)) ? Number(key) : null);
    if (!fieldId) continue;
    await executeQuery(
      CUSTOM_FIELD_SQL.UPSERT_FIELD_VALUE,
      [
        { name: 'CollegeId', type: sql.Int, value: collegeId },
        { name: 'CustomFieldId', type: sql.Int, value: fieldId },
        { name: 'EntityType', type: sql.NVarChar(50), value: entityType },
        { name: 'EntityId', type: sql.Int, value: entityId },
        { name: 'FieldValue', type: sql.NVarChar(sql.MAX), value: val != null ? String(val) : null },
      ],
      txReq
    );
  }
}

async function getEntityValues(collegeId, moduleCode, entityType, entityId) {
  const res = await executeQuery(CUSTOM_FIELD_SQL.GET_ENTITY_VALUES, [
    { name: 'CollegeId', type: sql.Int, value: collegeId },
    { name: 'ModuleCode', type: sql.NVarChar(50), value: moduleCode },
    { name: 'EntityType', type: sql.NVarChar(50), value: entityType },
    { name: 'EntityId', type: sql.Int, value: entityId },
  ]);
  return res.recordset;
}

module.exports = {
  listFields,
  createField,
  updateField,
  softDeleteField,
  saveEntityValues,
  getEntityValues,
};
