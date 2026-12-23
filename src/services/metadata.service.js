const metadataRepo = require('../repositories/metadata.repository');

function safeParseJson(val, fallback = null) {
  if (!val) return fallback;
  try {
    return JSON.parse(val);
  } catch {
    return fallback;
  }
}

async function getAcademicConfig(reqUser) {
  const [cats, masters, lookups] = await Promise.all([
    metadataRepo.listMasterCategories(),
    metadataRepo.listMasterDefinitions(),
    metadataRepo.listLookupOptions(reqUser?.collegeId || null),
  ]);

  const isSuperAdmin = Boolean(reqUser?.isSuperAdmin);
  const perms = reqUser?.permissions || {};
  const visibleMasters = masters.filter(
    (m) => isSuperAdmin || !m.RequiredPermission || perms[m.RequiredPermission]?.allowed === true
  );

  const defsByKey = {};
  const lookupUrlsByKey = {};
  const customTabs = [];
  const operationalTabs = [];
  const exportableKeys = [];
  const importableKeys = [];

  for (const m of visibleMasters) {
    if (m.LookupUrl) lookupUrlsByKey[m.MasterKey] = m.LookupUrl;
    if (m.RenderMode === 'CUSTOM') customTabs.push(m.MasterKey);
    if (m.RenderMode === 'OPERATIONAL') operationalTabs.push(m.MasterKey);
    if (m.ExportEnabled) exportableKeys.push(m.MasterKey);
    if (m.ImportEnabled) importableKeys.push(m.MasterKey);

    if (m.RenderMode === 'REGISTRY') {
      defsByKey[m.MasterKey] = {
        key: m.MasterKey,
        label: m.Label,
        pluralLabel: m.PluralLabel,
        endpoint: m.Endpoint,
        pkField: m.PkField,
        searchKeys: safeParseJson(m.SearchKeysJson, []),
        filters: safeParseJson(m.FiltersJson, []),
        columns: safeParseJson(m.ColumnsJson, []),
        fields: safeParseJson(m.FieldsJson, []),
        exportEnabled: Boolean(m.ExportEnabled),
        importEnabled: Boolean(m.ImportEnabled),
      };
    }
  }

  // Include DB-managed auxiliary lookup URLs (e.g. hodCandidates)
  for (const opt of lookups) {
    if (opt.LookupType === 'ACADEMIC_LOOKUP_URL') {
      lookupUrlsByKey[opt.OptionValue] = opt.OptionLabel;
    }
  }

  const categories = cats
    .map((c) => {
      const items = visibleMasters
        .filter((m) => m.CategoryKey === c.CategoryKey)
        .map((m) => ({
          key: m.MasterKey,
          label: m.Label,
          renderMode: m.RenderMode,
          custom: m.RenderMode !== 'REGISTRY',
          exportEnabled: Boolean(m.ExportEnabled),
          importEnabled: Boolean(m.ImportEnabled),
          endpoint: m.Endpoint,
          pkField: m.PkField,
        }));
      return {
        key: c.CategoryKey,
        label: `${c.Label} (${items.length})`,
        rawLabel: c.Label,
        moduleCode: c.ModuleCode,
        items,
      };
    })
    .filter((c) => c.items.length > 0);

  return {
    categories,
    masters: defsByKey,
    lookupUrlsByKey,
    lookupUrls: Array.from(new Set(Object.values(lookupUrlsByKey))),
    customTabs,
    operationalTabs,
    exportableKeys,
    importableKeys,
  };
}

async function getReportsMetadata(reqUser, scope = null) {
  const rows = await metadataRepo.listReportDefinitions(scope ? String(scope).toUpperCase() : null);
  const isSuperAdmin = Boolean(reqUser?.isSuperAdmin);
  const perms = reqUser?.permissions || {};
  return rows
    .filter((r) => isSuperAdmin || !r.RequiredPermission || perms[r.RequiredPermission]?.allowed === true)
    .map((r) => ({
      key: r.ReportKey,
      title: r.Title,
      scope: r.Scope,
      filters: safeParseJson(r.FiltersJson, []),
      exportExcelEnabled: Boolean(r.ExportExcelEnabled),
      exportPdfEnabled: Boolean(r.ExportPdfEnabled),
    }));
}

async function getLookups(collegeId, requestedTypes = null) {
  const rows = await metadataRepo.listLookupOptions(collegeId || null);
  const filterSet = requestedTypes
    ? new Set(String(requestedTypes).split(',').map((s) => s.trim().toUpperCase()).filter(Boolean))
    : null;

  // College-specific overrides win over global rows by (LookupType, OptionValue)
  const merged = new Map();
  for (const r of rows) {
    if (filterSet && !filterSet.has(r.LookupType)) continue;
    const mk = `${r.LookupType}::${r.OptionValue}`;
    const existing = merged.get(mk);
    if (!existing || (r.CollegeId !== null && existing.CollegeId === null)) {
      merged.set(mk, r);
    }
  }

  const grouped = {};
  for (const r of merged.values()) {
    if (!grouped[r.LookupType]) grouped[r.LookupType] = [];
    grouped[r.LookupType].push({
      value: r.OptionValue,
      label: r.OptionLabel,
      displayOrder: r.DisplayOrder,
    });
  }
  for (const key of Object.keys(grouped)) {
    grouped[key].sort((a, b) => a.displayOrder - b.displayOrder);
  }
  return grouped;
}

async function getDashboardWidgets(reqUser, panelKey) {
  const targetPanel = String(panelKey || (reqUser?.isSuperAdmin ? 'SUPER_ADMIN' : 'COLLEGE_ADMIN')).toUpperCase();
  const rows = await metadataRepo.listDashboardWidgets(targetPanel, reqUser?.collegeId || null);
  const isSuperAdmin = Boolean(reqUser?.isSuperAdmin);
  const perms = reqUser?.permissions || {};

  // College override wins by WidgetKey
  const byKey = new Map();
  for (const r of rows) {
    const existing = byKey.get(r.WidgetKey);
    if (!existing || (r.CollegeId !== null && existing.CollegeId === null)) {
      byKey.set(r.WidgetKey, r);
    }
  }

  return Array.from(byKey.values())
    .sort((a, b) => a.DisplayOrder - b.DisplayOrder || a.WidgetId - b.WidgetId)
    .filter((w) => isSuperAdmin || !w.RequiredPermission || perms[w.RequiredPermission]?.allowed === true)
    .map((w) => ({
      widgetId: w.WidgetId,
      key: w.WidgetKey,
      title: w.Title,
      metricKey: w.MetricKey,
      icon: w.Icon || 'Activity',
      accentClass: w.AccentClass || '',
      displayOrder: w.DisplayOrder,
    }));
}

module.exports = {
  getAcademicConfig,
  getReportsMetadata,
  getLookups,
  getDashboardWidgets,
};
