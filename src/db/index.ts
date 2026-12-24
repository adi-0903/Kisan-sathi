import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import * as schema from "./schema";

const { Pool } = pg;

const connectionString = process.env.NEON_DATABASE_URL;

export const createPool = () => {
  if (!connectionString) {
    throw new Error("NEON_DATABASE_URL environment variable is required");
  }
  return new Pool({
    connectionString,
    max: Number(process.env.PG_POOL_MAX) || 10,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 15000,
    keepAlive: true,
    keepAliveInitialDelayMillis: 10000,
  });
};

type DbInstance = ReturnType<typeof drizzle<typeof schema>>;

let poolInstance: pg.Pool | null = null;
let dbInstance: DbInstance | null = null;

export const getPool = (): pg.Pool => {
  if (!connectionString) {
    throw new Error("NEON_DATABASE_URL environment variable is required");
  }
  if (!poolInstance) {
    poolInstance = createPool();
    poolInstance.on("error", (err) => {
      console.error("Unexpected error on idle SQL pool client:", err?.message || err);
    });
  }
  return poolInstance;
};

export const closePool = async (): Promise<void> => {
  if (poolInstance) {
    const p = poolInstance;
    poolInstance = null;
    dbInstance = null;
    await p.end();
  }
};

const getDb = () => {
  if (!connectionString) {
    return null;
  }
  if (!dbInstance) {
    dbInstance = drizzle(getPool(), { schema });
  }
  return dbInstance;
};

export const db = new Proxy({} as DbInstance, {
  get(_target, prop) {
    const database = getDb();
    if (!database) {
      throw new Error("NEON_DATABASE_URL environment variable is required. Database operation failed.");
    }
    return Reflect.get(database, prop) as unknown;
  },
});
