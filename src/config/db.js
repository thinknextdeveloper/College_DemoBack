const path = require("path");
const fs = require("fs");

// Find .env: College_DemoBack/.env first, then the current working directory
const envPath = [
  path.resolve(__dirname, "../../.env"),
  path.resolve(process.cwd(), ".env"),
].find((p) => fs.existsSync(p));

require("dotenv").config({ path: envPath, override: true });

const env = process.env;

// Accept both naming styles
const DB_SERVER = env.DB_SERVER || env.DB_HOST;
const DB_DATABASE = env.DB_DATABASE || env.DB_NAME;
const DB_PORT = env.DB_PORT;

const toBool = (value, fallback) =>
  String(value === undefined || value === "" ? fallback : value).toLowerCase() === "true";

const useWindowsAuth = toBool(env.DB_TRUSTED_CONNECTION, "false");

// Windows login needs the msnodesqlv8 driver; SQL login uses the default one
const sql = useWindowsAuth ? require("mssql/msnodesqlv8") : require("mssql");

const required = useWindowsAuth
  ? { "DB_SERVER or DB_HOST": DB_SERVER, "DB_DATABASE or DB_NAME": DB_DATABASE }
  : {
      "DB_SERVER or DB_HOST": DB_SERVER,
      "DB_DATABASE or DB_NAME": DB_DATABASE,
      DB_USER: env.DB_USER,
      DB_PASSWORD: env.DB_PASSWORD,
    };
const missing = Object.keys(required).filter((k) => !required[k]);
if (missing.length) {
  throw new Error(`Missing in .env: ${missing.join(", ")}`);
}

const poolOptions = {
  max: Number(env.DB_POOL_MAX || 10),
  min: Number(env.DB_POOL_MIN || 0),
  idleTimeoutMillis: Number(env.DB_POOL_IDLE_TIMEOUT_MS || 30000),
};

let config;

if (useWindowsAuth) {
  const odbcDriver = env.DB_ODBC_DRIVER || "ODBC Driver 17 for SQL Server";
  const serverWithPort = DB_PORT ? `${DB_SERVER},${DB_PORT}` : DB_SERVER;

  config = {
    // mssql still validates these two even when connectionString is used
    server: DB_SERVER,
    database: DB_DATABASE,
    driver: "msnodesqlv8",
    connectionString:
      `Driver={${odbcDriver}};Server=${serverWithPort};Database=${DB_DATABASE};` +
      `Trusted_Connection=Yes;TrustServerCertificate=Yes;`,
    pool: poolOptions,
  };
} else {
  config = {
    user: env.DB_USER,
    password: env.DB_PASSWORD,
    server: DB_SERVER,
    database: DB_DATABASE,
    port: Number(DB_PORT || 1433),
    connectionTimeout: Number(env.DB_CONNECTION_TIMEOUT_MS || 15000),
    requestTimeout: Number(env.DB_REQUEST_TIMEOUT_MS || 30000),
    options: {
      encrypt: toBool(env.DB_ENCRYPT, "false"),
      trustServerCertificate: toBool(env.DB_TRUST_SERVER_CERTIFICATE, "true"),
      enableArithAbort: true,
    },
    pool: poolOptions,
  };
}

console.log(
  "SQL Server target -> server:",
  DB_SERVER,
  "| port:",
  DB_PORT || "(default)",
  "| database:",
  DB_DATABASE,
  "| auth:",
  useWindowsAuth ? "Windows" : "SQL login"
);

let pool = null;

async function connectDB() {
  try {
    if (pool && pool.connected) return pool;

    console.log("🔄 Connecting to SQL Server...");
    // own pool instead of the global sql.connect(), so close/reconnect is safe
    const p = new sql.ConnectionPool(config);
    p.on("error", (e) => console.error("Pool error:", e.message));
    pool = await p.connect();
    console.log("✅ SQL Server Connected Successfully");

    return pool;
  } catch (err) {
    pool = null;
    console.error("❌ Database Connection Error:", err.message);
    throw err;
  }
}

async function getPool() {
  if (!pool || !pool.connected) {
    if (pool) {
      try {
        await pool.close();
      } catch (e) {}
      pool = null;
    }
    pool = await connectDB();
  }
  return pool;
}

async function withRetry(callback, retries = 3) {
  let lastError;

  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const currentPool = await getPool();
      return await callback(currentPool);
    } catch (err) {
      // SQL/query errors won't be fixed by retrying
      if (err.code === "EREQUEST") throw err;
      // Bad credentials won't be fixed by retrying either
      if (err.code === "ELOGIN") throw err;

      lastError = err;
      console.error(
        `❌ Database operation failed (Attempt ${attempt}/${retries}):`,
        err.message
      );

      if (pool) {
        try {
          await pool.close();
        } catch (e) {}
        pool = null;
      }

      if (attempt < retries) {
        await new Promise((resolve) => setTimeout(resolve, 1000));
      }
    }
  }

  throw lastError;
}

async function closeDB() {
  if (pool) {
    try {
      await pool.close();
      pool = null;
      console.log("🔒 SQL Server Connection Closed");
    } catch (err) {
      console.error("Error closing database:", err.message);
    }
  }
}

module.exports = { sql, config, connectDB, getPool, withRetry, closeDB };