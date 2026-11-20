import { AppFrame } from "@/components/AppFrame";
import { query } from "@/lib/db";
import { TracabiliteClient } from "./TracabiliteClient";

export default async function TracabilitePage({
  searchParams,
}: {
  searchParams: Promise<{
    action?: string;
    entite?: string;
    login?: string;
    debut?: string;
    fin?: string;
  }>;
}) {
  const sp = await searchParams;
  const action = sp.action || "";
  const entite = sp.entite || "";
  const login = sp.login || "";
  const debut = sp.debut || "";
  const fin = sp.fin || "";

  const [audit, facets] = await Promise.all([
    query<{
      id: number;
      action: string;
      entite: string;
      entite_id: string | null;
      cree_le: string;
      login: string | null;
    }>(
      `SELECT a.id, a.action, a.entite, a.entite_id, a.cree_le::text, u.login
       FROM journal_audit a
       LEFT JOIN utilisateurs u ON u.id = a.utilisateur_id
       WHERE ($1::text IS NULL OR a.action = $1)
         AND ($2::text IS NULL OR a.entite = $2)
         AND ($3::text IS NULL OR u.login = $3)
         AND ($4::date IS NULL OR a.cree_le::date >= $4::date)
         AND ($5::date IS NULL OR a.cree_le::date <= $5::date)
       ORDER BY a.id DESC
       LIMIT 200`,
      [
        action || null,
        entite || null,
        login || null,
        debut || null,
        fin || null,
      ]
    ),
    query<{
      actions: string[] | null;
      entites: string[] | null;
      logins: string[] | null;
    }>(
      `SELECT
         ARRAY(SELECT DISTINCT action FROM journal_audit ORDER BY 1) AS actions,
         ARRAY(SELECT DISTINCT entite FROM journal_audit ORDER BY 1) AS entites,
         ARRAY(SELECT DISTINCT u.login FROM journal_audit a
               JOIN utilisateurs u ON u.id = a.utilisateur_id
               ORDER BY 1) AS logins`
    ),
  ]);

  const f = facets.rows[0];

  return (
    <AppFrame>
      <h1>Traçabilité</h1>
      <p className="page-sub">
        Journal d&apos;audit — connexions, comptes, écritures, exports
      </p>
      <TracabiliteClient
        rows={audit.rows}
        action={action}
        entite={entite}
        login={login}
        debut={debut}
        fin={fin}
        actions={f?.actions || []}
        entites={f?.entites || []}
        logins={f?.logins || []}
      />
    </AppFrame>
  );
}
