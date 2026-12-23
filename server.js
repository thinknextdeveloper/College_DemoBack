const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const env = require('./src/config/env');
const { verifyConnection, closePool } = require('./src/database/pool');
const { apiLimiter } = require('./src/middleware/rateLimit.middleware');
const { notFoundHandler, errorHandler } = require('./src/middleware/error.middleware');
const logger = require('./src/utils/logger');

const app = express();

// Core middleware & configuration
app.use(helmet());
app.use(
  cors({
    origin: env.CLIENT_ORIGIN.split(',').map((o) => o.trim()),
    credentials: true,
  })
);
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true, limit: '2mb' }));
app.use(cookieParser());
app.use(apiLimiter);

// API route entry points
app.use(`${env.API_PREFIX}/health`, require('./src/routes/shared/health.routes'));
app.use(`${env.API_PREFIX}/auth`, require('./src/routes/auth.routes'));
app.use(`${env.API_PREFIX}/super-admin`, require('./src/routes/superAdmin/superAdmin.routes'));

// College Admin & Permission-Gated ERP Modules
app.use(`${env.API_PREFIX}/college/dashboard`, require('./src/routes/collegeAdmin/dashboard.routes'));
app.use(`${env.API_PREFIX}/college/rbac`, require('./src/routes/collegeAdmin/rbac.routes'));
app.use(`${env.API_PREFIX}/college/academic`, require('./src/routes/collegeAdmin/academic.routes'));
app.use(`${env.API_PREFIX}/college/enquiries`, require('./src/routes/collegeAdmin/enquiry.routes'));
app.use(`${env.API_PREFIX}/college/registrations`, require('./src/routes/collegeAdmin/registration.routes'));
app.use(`${env.API_PREFIX}/college/admissions`, require('./src/routes/collegeAdmin/admission.routes'));
app.use(`${env.API_PREFIX}/college/staff`, require('./src/routes/collegeAdmin/staff.routes'));
app.use(`${env.API_PREFIX}/college/students`, require('./src/routes/collegeAdmin/student.routes'));
app.use(`${env.API_PREFIX}/college/student-logins`, require('./src/routes/collegeAdmin/studentLogin.routes'));
app.use(`${env.API_PREFIX}/college/attendance`, require('./src/routes/collegeAdmin/attendance.routes'));
app.use(`${env.API_PREFIX}/college/assignments`, require('./src/routes/collegeAdmin/assignment.routes'));
app.use(`${env.API_PREFIX}/college/examinations`, require('./src/routes/collegeAdmin/examination.routes'));
app.use(`${env.API_PREFIX}/college/communication`, require('./src/routes/collegeAdmin/communication.routes'));
app.use(`${env.API_PREFIX}/college/reports`, require('./src/routes/collegeAdmin/report.routes'));
app.use(`${env.API_PREFIX}/college/settings`, require('./src/routes/collegeAdmin/settings.routes'));

// Dedicated Staff & Student Panels
app.use(`${env.API_PREFIX}/staff-panel`, require('./src/routes/staff/staffPanel.routes'));
app.use(`${env.API_PREFIX}/student-panel`, require('./src/routes/student/studentPanel.routes'));

// Shared Services (Files, Search, Notifications, Dynamic Menus & Metadata)
app.use(`${env.API_PREFIX}/menus`, require('./src/routes/shared/menu.routes'));
app.use(`${env.API_PREFIX}/metadata`, require('./src/routes/shared/metadata.routes'));
app.use(`${env.API_PREFIX}/files`, require('./src/routes/shared/file.routes'));
app.use(`${env.API_PREFIX}/shared`, require('./src/routes/shared/shared.routes'));

// Future Extensible Module Mount Points (Phase 2: Fees, Hostel, Library, Transport, HR, Inventory)
// app.use(`${env.API_PREFIX}/college/fees`, require('./src/routes/collegeAdmin/fees.routes'));
// app.use(`${env.API_PREFIX}/college/hostel`, require('./src/routes/collegeAdmin/hostel.routes'));
// app.use(`${env.API_PREFIX}/college/library`, require('./src/routes/collegeAdmin/library.routes'));

// Error handlers
app.use(notFoundHandler);
app.use(errorHandler);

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

if (require.main === module) {
  startServer();
}

module.exports = app;
