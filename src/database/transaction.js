const { sql, getPool } = require('./pool');

/**
 * Execute work inside an atomic SQL Server transaction.
 * @param {(txRequestFactory: () => sql.Request) => Promise<any>} callback
 */
async function withTransaction(callback) {
  const pool = await getPool();
  const transaction = new sql.Transaction(pool);
  await transaction.begin();

  let committed = false;
  try {
    const txRequestFactory = () => new sql.Request(transaction);
    const result = await callback(txRequestFactory);
    await transaction.commit();
    committed = true;
    return result;
  } catch (err) {
    if (!committed) {
      try {
        await transaction.rollback();
      } catch (rollbackErr) {
        // Ignore rollback error if transaction already aborted by SQL Server
      }
    }
    throw err;
  }
}

module.exports = { withTransaction };
