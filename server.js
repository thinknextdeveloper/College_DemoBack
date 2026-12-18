const env = require('./src/config/env');
const app = require('./src/app');
const { verifyConnection, closePool } = require('./src/database/pool');
const logger = require('./src/utils/logger');

let server;

async function startServer() {
  try {
    const dbInfo = await verifyConnection();
    logger.info(`SQL Server verified: ${dbInfo.ServerName} / ${dbInfo.DatabaseName}`);

    server = app.listen(env.PORT, () => {
      logger.info(`Multi-College ERP API listening on http://localhost:${env.PORT}${env.API_PREFIX}`);
    });
  } catch (err) {
    logger.error('Startup failed:', err);
    process.exit(1);
  }
}

async function shutdown(signal) {
  logger.info(`Received ${signal}. Shutting down gracefully...`);
  if (server) {
    server.close(async () => {
      await closePool();
      process.exit(0);
    });
  } else {
    await closePool();
    process.exit(0);
  }
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

startServer();
