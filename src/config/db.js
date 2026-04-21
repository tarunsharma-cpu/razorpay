import './env.js';
import mysql from 'mysql2/promise';
import { INSPECTION_BOOKINGS_CREATE_TABLE } from './schemaSql.js';
import { logger } from '../utils/logger.js';

/**
 * mysql2 expects `host` and `port` separately. If DB_HOST is set to
 * "localhost:3306" (common copy-paste), DNS fails with ENOTFOUND "localhost:3306".
 */
function resolveMysqlConnection() {
  const raw = (process.env.DB_HOST || '127.0.0.1').trim();
  const envPort = process.env.DB_PORT ? Number(process.env.DB_PORT) : undefined;
  let host = raw;
  let port = Number.isFinite(envPort) && envPort > 0 ? envPort : 3306;

  const m = /^(.+):(\d+)$/.exec(raw);
  if (m) {
    const maybePort = parseInt(m[2], 10);
    if (maybePort > 0 && maybePort <= 65535) {
      host = m[1];
      port = maybePort;
    }
  }

  return { host, port };
}

/** MySQL identifier: letters, digits, underscore (avoids SQL injection in DDL). */
export function sanitizeDbName(name) {
  const n = String(name || '').trim();
  if (!n || !/^[a-zA-Z0-9_]+$/.test(n)) {
    throw new Error(
      'Invalid DB_NAME in .env — use only letters, numbers, and underscores (e.g. world, test_inspection).'
    );
  }
  return n;
}

let pool = null;

function baseConnOptions() {
  const { host, port } = resolveMysqlConnection();
  const password = process.env.DB_PASS;
  return {
    host,
    port,
    user: process.env.DB_USER,
    password: password === '' || password === undefined ? undefined : password,
    connectTimeout: 15000,
  };
}

/**
 * Ensures schema exists: tries CREATE DATABASE (if allowed), then CREATE TABLE IF NOT EXISTS.
 * Works with DB_NAME=world when `world` already exists (adds missing table).
 */
async function ensureDatabaseAndTable() {
  const dbName = sanitizeDbName((process.env.DB_NAME || 'test_inspection').trim());
  const opts = baseConnOptions();

  let conn = await mysql.createConnection(opts);

  try {
    try {
      await conn.query(
        `CREATE DATABASE IF NOT EXISTS \`${dbName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
      );
    } catch (e) {
      logger.warn(
        '[db] CREATE DATABASE skipped (database may already exist or user lacks CREATE privilege):',
        e.code || e.message
      );
    }

    try {
      await conn.query(`USE \`${dbName}\``);
    } catch (e) {
      if (e.code === 'ER_BAD_DB_ERROR') {
        await conn.end().catch(() => {});
        try {
          conn = await mysql.createConnection({ ...opts, database: dbName });
        } catch (e2) {
          throw new Error(
            `Database "${dbName}" does not exist or is not allowed for this user. ` +
              `Create it in MySQL or set DB_NAME to an existing schema. (${e2.code || e2.message})`
          );
        }
      } else {
        throw e;
      }
    }

    await conn.query(INSPECTION_BOOKINGS_CREATE_TABLE);
    logger.info(`[db] Schema ready: \`${dbName}\`.inspection_bookings`);
  } finally {
    await conn.end().catch(() => {});
  }
}

export async function initDatabase() {
  await ensureDatabaseAndTable();

  const dbName = sanitizeDbName((process.env.DB_NAME || 'test_inspection').trim());
  const opts = baseConnOptions();

  pool = mysql.createPool({
    ...opts,
    database: dbName,
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
    enableKeepAlive: true,
    keepAliveInitialDelay: 0,
  });

  const c = await pool.getConnection();
  c.release();
}

export function getPool() {
  if (!pool) {
    throw new Error('Database pool not initialized — initDatabase() must run before handling requests.');
  }
  return pool;
}

export default getPool;
