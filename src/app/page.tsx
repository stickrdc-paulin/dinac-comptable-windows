import { redirect } from "next/navigation";
import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";
import { AppShell } from "@/components/AppShell";
import { MODULES } from "@/lib/modules";

export default async function HomePage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  return (
    <AppShell user={user}>
      <h1>Accueil</h1>
      <div className="panel">
        <p>
          Application comptable DINAC — périmètre modules 1–11 (offre STICK),
          stack PostgreSQL / Windows / HTTPS / français.
        </p>
        <p className="muted">
          Cloud/helpdesk 24 mois · maintenance DAO 12 mois · hors scope :
          écoles, offline (+3000).
        </p>
      </div>
      <div className="panel">
        <table className="table">
          <thead>
            <tr>
              <th>#</th>
              <th>Module</th>
              <th>Statut MVP</th>
            </tr>
          </thead>
          <tbody>
            {MODULES.map((m) => (
              <tr key={m.slug}>
                <td>{m.id}</td>
                <td>
                  <Link href={`/${m.slug}`}>{m.titre}</Link>
                </td>
                <td>
                  {m.statut === "actif" ? (
                    <span className="badge">Opérationnel</span>
                  ) : (
                    <span className="badge warn">Stub</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </AppShell>
  );
}
