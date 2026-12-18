const { sql, config: dbConfig } = require('../config/db');
const logger = require('../utils/logger');

let poolPromise = null;

/**
 * Initialize and return the singleton mssql ConnectionPool.
 * @returns {Promise<sql.ConnectionPool>}
 */
async function getPool() {
  if (!poolPromise) {
    const pool = new sql.ConnectionPool(dbConfig);
    pool.on('error', (err) => {
      logger.error('SQL Server pool error:', err);
    });
    poolPromise = pool
      .connect()
      .then((connectedPool) => {
        logger.info(
          `Connected to SQL Server database [${dbConfig.database}] at ${dbConfig.server}:${dbConfig.port}`
        );
        return connectedPool;
      })
      .catch((err) => {
        poolPromise = null;
        logger.error('Failed to connect to SQL Server:', err);
        throw err;
      });
  }
  return poolPromise;
}

/**
 * Verify SQL Server connectivity with a lightweight query.
 */
async function verifyConnection() {
  const pool = await getPool();
  const result = await pool
    .request()
    .query('SELECT DB_NAME() AS DatabaseName, @@SERVERNAME AS ServerName');
  return result.recordset[0];
}

/**
 * Close the singleton SQL Server pool gracefully.
 */
async function closePool() {
  if (poolPromise) {
    const pool = await poolPromise;
    await pool.close();
    poolPromise = null;
    logger.info('SQL Server connection pool closed.');
  }
}

module.exports = {
  sql,
  getPool,
  verifyConnection,
  closePool,
};