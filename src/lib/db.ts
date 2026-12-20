import { Pool, type QueryResultRow } from "pg";

declare global {
  var __dinacPool: Pool | undefined;
}

function getPool() {
  if (!global.__dinacPool) {
    const url = process.env.DATABASE_URL;
    if (!url) {
      throw new Error("DATABASE_URL manquant");
    }
    global.__dinacPool = new Pool({ connectionString: url });
  }
  return global.__dinacPool;
}

export async function query<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params?: unknown[]
) {
  return getPool().query<T>(text, params);
}

/** Sérialise une opération de clôture sur une connexion dédiée. */
export async function withAdvisoryLock<T>(
  key: string,
  fn: () => Promise<T>
): Promise<T> {
  const client = await getPool().connect();
  try {
    await client.query("SELECT pg_advisory_lock(hashtext($1))", [key]);
    return await fn();
  } finally {
    try {
      await client.query("SELECT pg_advisory_unlock(hashtext($1))", [key]);
    } catch {
      // La connexion est relâchée même si le déverrouillage échoue.
    }
    client.release();
  }
}

export async function withTransaction<T>(
  fn: (q: typeof query) => Promise<T>
): Promise<T> {
  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    const q = async <R extends QueryResultRow = QueryResultRow>(
      text: string,
      params?: unknown[]
    ) => client.query<R>(text, params);
    const result = await fn(q as typeof query);
    await client.query("COMMIT");
    return result;
  } catch (e) {
    await client.query("ROLLBACK");
    throw e;
  } finally {
    client.release();
  }
}
