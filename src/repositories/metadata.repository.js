const { sql, executeQuery } = require('../database/queryExecutor');
const METADATA_SQL = require('../sql/metadata.sql');

async function listMasterCategories() {
  const res = await executeQuery(METADATA_SQL.LIST_MASTER_CATEGORIES);
  return res.recordset;
}

async function listMasterDefinitions() {
  const res = await executeQuery(METADATA_SQL.LIST_MASTER_DEFINITIONS);
  return res.recordset;
}

async function listReportDefinitions(scope = null) {
  const res = await executeQuery(METADATA_SQL.LIST_REPORT_DEFINITIONS, [
    { name: 'Scope', type: sql.NVarChar(20), value: scope || null },
  ]);
  return res.recordset;
}

async function listLookupOptions(collegeId = null) {
  const res = await executeQuery(METADATA_SQL.LIST_LOOKUP_OPTIONS, [
    { name: 'CollegeId', type: sql.Int, value: collegeId || null },
  ]);
  return res.recordset;
}

async function listDashboardWidgets(panelKey, collegeId = null) {
  const res = await executeQuery(METADATA_SQL.LIST_DASHBOARD_WIDGETS, [
    { name: 'PanelKey', type: sql.NVarChar(40), value: panelKey },
    { name: 'CollegeId', type: sql.Int, value: collegeId || null },
  ]);
  return res.recordset;
}

module.exports = {
  listMasterCategories,
  listMasterDefinitions,
  listReportDefinitions,
  listLookupOptions,
  listDashboardWidgets,
};
