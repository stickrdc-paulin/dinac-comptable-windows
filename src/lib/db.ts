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
