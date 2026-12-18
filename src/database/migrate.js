const fs = require('fs');
const path = require('path');
const { sql, getPool, closePool } = require('./pool');
const { withTransaction } = require('./transaction');
const logger = require('../utils/logger');

const MIGRATIONS_DIR = path.join(__dirname, 'migrations');

async function ensureMigrationsTable() {
  const pool = await getPool();
  await pool.request().query(`
    IF OBJECT_ID(N'dbo.SchemaMigrations', N'U') IS NULL
    BEGIN
      CREATE TABLE dbo.SchemaMigrations (
        MigrationId INT IDENTITY(1,1) PRIMARY KEY,
        FileName NVARCHAR(255) NOT NULL UNIQUE,
        AppliedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
      );
    END
  `);
}

async function runMigrations() {
  await ensureMigrationsTable();
  const pool = await getPool();
  const appliedRes = await pool.request().query('SELECT FileName FROM dbo.SchemaMigrations');
  const applied = new Set(appliedRes.recordset.map((r) => r.FileName));

  const files = fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith('.sql'))
    .sort();

  for (const file of files) {
    if (applied.has(file)) {
      logger.info(`Skipping already applied migration: ${file}`);
      continue;
    }

    const sqlText = fs.readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8');
    logger.info(`Applying migration: ${file}`);

    await withTransaction(async (txReq) => {
      await txReq().query(sqlText);
      const recordReq = txReq();
      recordReq.input('FileName', sql.NVarChar(255), file);
      await recordReq.query('INSERT INTO dbo.SchemaMigrations (FileName) VALUES (@FileName)');
    });

    logger.info(`Successfully applied migration: ${file}`);
  }
}

if (require.main === module) {
  runMigrations()
    .then(async () => {
      logger.info('All SQL Server migrations completed.');
      await closePool();
      process.exit(0);
    })
    .catch(async (err) => {
      logger.error('Migration failed:', err);
      await closePool();
      process.exit(1);
    });
}

module.exports = { runMigrations };
