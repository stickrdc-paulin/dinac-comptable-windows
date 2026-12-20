import { AsyncLocalStorage } from "async_hooks";
import { Pool, type PoolClient, type QueryResultRow } from "pg";

declare global {
  var __dinacPool: Pool | undefined;
}

type TxStore = {
  client: PoolClient;
  query: typeof query;
};

const txAls = new AsyncLocalStorage<TxStore>();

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
  const tx = txAls.getStore();
  if (tx) {
    return tx.client.query<T>(text, params);
  }
  return getPool().query<T>(text, params);
}

/**
 * Sérialise une opération de clôture.
 * Le verrou et le travail tiennent la même connexion : le titulaire
 * n’a pas besoin d’un second client du pool pour écrire.
 */
export async function withAdvisoryLock<T>(
  key: string,
  fn: () => Promise<T>
): Promise<T> {
  return withTransaction(async (q) => {
    await q("SELECT pg_advisory_xact_lock(hashtext($1))", [key]);
    return fn();
  });
}

export async function withTransaction<T>(
  fn: (q: typeof query) => Promise<T>
): Promise<T> {
  const existing = txAls.getStore();
  if (existing) {
    return fn(existing.query);
  }
  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    const q = (async <R extends QueryResultRow = QueryResultRow>(
      text: string,
      params?: unknown[]
    ) => client.query<R>(text, params)) as typeof query;
    const result = await txAls.run({ client, query: q }, () => fn(q));
    await client.query("COMMIT");
    return result;
  } catch (e) {
    await client.query("ROLLBACK");
    throw e;
  } finally {
    client.release();
  }
}
