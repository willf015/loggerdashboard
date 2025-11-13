import { Pool, QueryResult } from 'pg';

let pool: Pool | null = null;

/**
 * Initialize the database pool connection
 */
const initializePool = () => {
  if (pool) return pool;

  const connectionString = `postgresql://${process.env.AUTH_DB_USER || 'auth_user'}:${process.env.AUTH_DB_PASSWORD || 'auth_password_123'}@${process.env.AUTH_DB_HOST || 'localhost'}:${process.env.AUTH_DB_PORT || 5433}/${process.env.AUTH_DB_NAME || 'auth_db'}`;

  pool = new Pool({
    connectionString,
    max: 20,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 2000,
  });

  pool.on('error', (err) => {
    console.error('Unexpected error on idle client', err);
    pool = null;
  });

  return pool;
};

/**
 * Execute a query against the auth database
 */
export const query = async (
  text: string,
  values?: any[]
): Promise<QueryResult<any>> => {
  const currentPool = initializePool();
  return currentPool.query(text, values);
};

/**
 * Get a client connection for transactions
 */
export const getClient = async () => {
  const currentPool = initializePool();
  return currentPool.connect();
};

/**
 * Close the pool (for graceful shutdown)
 */
export const closePool = async () => {
  if (pool) {
    await pool.end();
    pool = null;
  }
};

export default {
  query,
  getClient,
  closePool,
};
