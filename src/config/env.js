const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');
const { z } = require('zod');

// ---- Locate .env: try likely locations, use the first one that exists ----
const candidatePaths = [
  path.resolve(__dirname, '../../.env'),   // College_DemoBack/src/config/env.js -> College_DemoBack/.env
  path.resolve(__dirname, '../.env'),
  path.resolve(__dirname, '.env'),
  path.resolve(process.cwd(), '.env'),     // where you run `npm start`
];
const envPath = candidatePaths.find((p) => fs.existsSync(p));

// ---- TEMPORARY DEBUG (remove once the DB connects) ----
console.log('[env] __dirname      :', __dirname);
console.log('[env] cwd            :', process.cwd());
console.log('[env] .env used      :', envPath || 'NOT FOUND');
console.log('[env] Windows DB_USER before load:', process.env.DB_USER);
// -------------------------------------------------------

if (!envPath) {
  console.error('No .env file found. Looked in:\n' + candidatePaths.join('\n'));
  process.exit(1);
}

// override: true => values in .env beat any DB_* variables set in Windows
const result = dotenv.config({ path: envPath, override: true });
if (result.error) {
  console.error('dotenv failed to load:', result.error.message);
  process.exit(1);
}

// ---- TEMPORARY DEBUG (remove once the DB connects) ----
console.log('[env] DB_HOST        :', JSON.stringify(process.env.DB_HOST));
console.log('[env] DB_PORT        :', JSON.stringify(process.env.DB_PORT));
console.log('[env] DB_NAME        :', JSON.stringify(process.env.DB_NAME));
console.log('[env] DB_USER        :', JSON.stringify(process.env.DB_USER));
console.log('[env] DB_PASSWORD    :', JSON.stringify(process.env.DB_PASSWORD));
// -------------------------------------------------------

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(5000),
  API_PREFIX: z.string().default('/api/v1'),
  CLIENT_ORIGIN: z.string().default('http://localhost:5173'),

  DB_HOST: z.string().min(1),
  DB_PORT: z.coerce.number().int().positive().default(1433),
  DB_NAME: z.string().min(1),
  DB_USER: z.string().min(1),
  DB_PASSWORD: z.string().min(1),
  DB_ENCRYPT: z.string().transform((v) => v === 'true').default('false'),
  DB_TRUST_SERVER_CERTIFICATE: z.string().transform((v) => v === 'true').default('true'),
  DB_POOL_MIN: z.coerce.number().int().nonnegative().default(2),
  DB_POOL_MAX: z.coerce.number().int().positive().default(20),
  DB_POOL_IDLE_TIMEOUT_MS: z.coerce.number().int().positive().default(30000),
  DB_CONNECTION_TIMEOUT_MS: z.coerce.number().int().positive().default(15000),
  DB_REQUEST_TIMEOUT_MS: z.coerce.number().int().positive().default(30000),

  JWT_ACCESS_SECRET: z.string().min(16),
  JWT_REFRESH_SECRET: z.string().min(16),
  JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
  JWT_REFRESH_EXPIRES_IN: z.string().default('7d'),
  BCRYPT_SALT_ROUNDS: z.coerce.number().int().min(8).max(14).default(12),
  LOGIN_RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(900000),
  LOGIN_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(30),

  UPLOAD_DIR: z.string().default('./uploads'),
  MAX_FILE_SIZE_MB: z.coerce.number().int().positive().default(10),
  ALLOWED_MIME_TYPES: z.string().default('application/pdf,image/jpeg,image/png'),

  EMAIL_ENABLED: z.string().transform((v) => v !== 'false').default('true'),
  SMTP_HOST: z.string().optional().default(''),
  SMTP_PORT: z.coerce.number().int().positive().default(587),
  SMTP_SECURE: z.string().transform((v) => v === 'true').default('false'),
  SMTP_USER: z.string().optional().default(''),
  SMTP_PASS: z.string().optional().default(''),
  SMTP_FROM: z.string().default('Multi-College ERP <noreply@example.com>'),
  EMAIL_RETRY_MAX: z.coerce.number().int().min(1).max(10).default(3),
  EMAIL_RETRY_DELAY_MS: z.coerce.number().int().min(50).max(30000).default(1000),
  SMTP_ENCRYPTION_KEY: z.string().regex(/^[0-9a-fA-F]{64}$/, 'SMTP_ENCRYPTION_KEY must be a 64-char hex string (32 bytes)'),

  LOG_LEVEL: z.string().default('info'),
  LOG_DIR: z.string().default('./logs'),
  BACKUP_DIR: z.string().default('./backups'),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

module.exports = parsed.data;