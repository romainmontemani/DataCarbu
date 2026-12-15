import "server-only";
import { Pool } from "pg";

// Un seul pool par processus Node (survit au rechargement à chaud en développement).
const g = globalThis as unknown as { __pool?: Pool };

export function pool(): Pool {
  if (!g.__pool) {
    if (!process.env.DATABASE_URL_LECTURE) throw new Error("DATABASE_URL_LECTURE manquant (web/.env.local)");
    g.__pool = new Pool({ connectionString: process.env.DATABASE_URL_LECTURE, max: 4, statement_timeout: 30_000 });
  }
  return g.__pool;
}
