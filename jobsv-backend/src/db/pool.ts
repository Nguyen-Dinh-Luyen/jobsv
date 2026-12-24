// src/db/pool.ts
// PostgreSQL connection pool

import { Pool } from 'pg';
import { config } from '../config/env';

export const pool = new Pool({
  connectionString: config.database.url,
  ssl: config.database.url.includes('sslmode=require') || config.database.url.includes('neon.tech')
    ? { rejectUnauthorized: false }
    : undefined,
  max: 20,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000,
});

pool.on('error', (err) => {
  console.error('[DB] Unexpected error on idle client:', err);
  process.exit(-1);
});

export async function checkDbConnection(): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query('SELECT 1');
    console.log('[DB] ✅ PostgreSQL connected');
  } finally {
    client.release();
  }
}

// Helper: query with types
export async function query<T = Record<string, unknown>>(
  text: string,
  params?: unknown[]
): Promise<T[]> {
  const result = await pool.query(text, params);
  return result.rows as T[];
}

// Helper: single row
export async function queryOne<T = Record<string, unknown>>(
  text: string,
  params?: unknown[]
): Promise<T | null> {
  const result = await pool.query(text, params);
  return (result.rows[0] as T) || null;
}
