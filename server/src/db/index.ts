/** Cliente Postgres (Neon) via Drizzle. DATABASE_URL vem do ambiente. */
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import pg from "pg";
import * as schema from "./schema.js";

let db: NodePgDatabase<typeof schema> | null = null;
let injectedPool: pg.Pool | null = null;

/** Uso exclusivo da bancada de testes: injeta um Pool já criado. */
export function __setPoolForTests(pool: pg.Pool): void {
  injectedPool = pool;
  db = null;
}

export function getDb(): NodePgDatabase<typeof schema> {
  if (db) return db;
  if (injectedPool) {
    db = drizzle(injectedPool, { schema });
    return db;
  }
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error(
      "DATABASE_URL não configurada. Copie a connection string do Neon para o .env (desenvolvimento) ou para as variáveis do Render (produção).",
    );
  }
  const pool = new pg.Pool({ connectionString: url, max: 5 });
  db = drizzle(pool, { schema });
  return db;
}

export type Db = NodePgDatabase<typeof schema>;
