import { AsyncLocalStorage } from "async_hooks";
import { createHash } from "node:crypto";
import { cookies, headers } from "next/headers";
import { Pool, type PoolClient, type QueryResultRow } from "pg";
import {
  livreAls,
  type LivreStore,
} from "./livres-contexte";
import {
  clientDeclareLivres,
  ENTETE_LIVRES,
  livreEffectifSession,
  type LivreCode,
} from "./livres";

declare global {
  var __dinacPool: Pool | undefined;
}

type TxStore = {
  client: PoolClient;
  query: typeof query;
};

const txAls = new AsyncLocalStorage<TxStore>();
const resolvingAls = new AsyncLocalStorage<boolean>();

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

function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

async function jetonSession(): Promise<string | null> {
  try {
    const incoming = await headers();
    const auth = incoming.get("authorization");
    if (auth && auth.toLowerCase().startsWith("bearer ")) {
      const bearer = auth.slice(7).trim();
      if (bearer) return bearer;
    }
  } catch {
    /* hors requête Next */
  }
  try {
    const jar = await cookies();
    return jar.get("dinac_session")?.value ?? null;
  } catch {
    return null;
  }
}

async function declarationLivresRequete(): Promise<{
  bearer: boolean;
  declare: boolean;
}> {
  try {
    const incoming = await headers();
    const auth = incoming.get("authorization");
    const bearer = Boolean(auth && auth.toLowerCase().startsWith("bearer "));
    if (!bearer) return { bearer: false, declare: true };
    return {
      bearer: true,
      declare: clientDeclareLivres(incoming.get(ENTETE_LIVRES)),
    };
  } catch {
    return { bearer: false, declare: false };
  }
}

async function lireLivreDepuisSession(
  client: PoolClient
): Promise<{ livre: LivreCode; declare: boolean } | null> {
  const token = await jetonSession();
  if (!token) return null;
  try {
    const res = await client.query<{
      login: string;
      livre: string | null;
      client_categorie: string | null;
    }>(
      `SELECT u.login, s.livre, s.client_categorie
       FROM sessions s
       JOIN utilisateurs u ON u.id = s.utilisateur_id
       WHERE s.jeton = $1 AND s.expire_le > NOW()`,
      [hashToken(token)]
    );
    const row = res.rows[0];
    if (!row) return null;
    const declaration = await declarationLivresRequete();
    const livresDeclares =
      row.client_categorie === "web" ? true : declaration.declare;
    return {
      livre: livreEffectifSession({
        login: row.login,
        livreSession: row.livre,
        clientCategorie: row.client_categorie,
        livresDeclares,
      }),
      declare: livresDeclares,
    };
  } catch {
    return null;
  }
}

async function assurerContexteLivre(client: PoolClient): Promise<LivreStore> {
  const actuel = livreAls.getStore();
  if (actuel) return actuel;
  if (resolvingAls.getStore()) {
    return { bypass: true, livre: null, declare: true };
  }
  const lu = await resolvingAls.run(true, () =>
    lireLivreDepuisSession(client)
  );
  const store: LivreStore = {
    bypass: false,
    livre: lu?.livre ?? null,
    declare: lu?.declare ?? false,
  };
  livreAls.enterWith(store);
  return store;
}

async function appliquerGuc(client: PoolClient, store: LivreStore) {
  if (store.bypass) {
    await client.query(`SELECT set_config('dinac.rls_bypass', 'on', false)`);
    await client.query(`SELECT set_config('dinac.livre', $1, false)`, [
      store.livre || "",
    ]);
    await client.query(`SELECT set_config('dinac.livre_declare', 'on', false)`);
    await client.query(`SELECT set_config('dinac.parametrage_reel', 'on', false)`);
    return;
  }
  await client.query(`SELECT set_config('dinac.rls_bypass', 'off', false)`);
  await client.query(`SELECT set_config('dinac.livre', $1, false)`, [
    store.livre || "",
  ]);
  await client.query(`SELECT set_config('dinac.livre_declare', $1, false)`, [
    store.declare ? "on" : "off",
  ]);
  const parametrageReel =
    store.livre === "reel" && store.declare ? "on" : "off";
  await client.query(`SELECT set_config('dinac.parametrage_reel', $1, false)`, [
    parametrageReel,
  ]);
}

export async function query<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params?: unknown[]
) {
  const tx = txAls.getStore();
  if (tx) {
    return tx.client.query<T>(text, params);
  }
  const client = await getPool().connect();
  try {
    const store = await assurerContexteLivre(client);
    await appliquerGuc(client, store);
    return await client.query<T>(text, params);
  } finally {
    client.release();
  }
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
    const store = await assurerContexteLivre(client);
    await appliquerGuc(client, store);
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
