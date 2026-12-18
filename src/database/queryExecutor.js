const { sql, getPool } = require('./pool');

/**
 * Bind typed parameters to an mssql Request safely.
 * @param {sql.Request} request
 * @param {Array<{name: string, type: any, value: any}>|Record<string, any>} params
 */
function bindParams(request, params = []) {
  if (Array.isArray(params)) {
    for (const param of params) {
      if (param.type) {
        request.input(param.name, param.type, param.value === undefined ? null : param.value);
      } else {
        request.input(param.name, param.value === undefined ? null : param.value);
      }
    }
    return request;
  }

  for (const [name, entry] of Object.entries(params)) {
    if (entry && typeof entry === 'object' && 'type' in entry && 'value' in entry) {
      request.input(name, entry.type, entry.value === undefined ? null : entry.value);
    } else {
      request.input(name, entry === undefined ? null : entry);
    }
  }
  return request;
}

/**
 * Execute a direct parameterized T-SQL query using mssql.
 * @param {string} queryText
 * @param {Array|Object} params
 * @param {Function|null} txRequestFactory Optional transaction request factory
 */
async function executeQuery(queryText, params = [], txRequestFactory = null) {
  const request = txRequestFactory ? txRequestFactory() : (await getPool()).request();
  bindParams(request, params);
  return request.query(queryText);
}

module.exports = {
  sql,
  bindParams,
  executeQuery,
};
