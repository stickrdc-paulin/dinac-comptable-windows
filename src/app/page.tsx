import Link from "next/link";
import { AppFrame } from "@/components/AppFrame";
import { MODULES } from "@/lib/modules";

export default async function HomePage() {
  return (
    <AppFrame>
      <h1>Accueil</h1>
      <p className="page-sub">
        Application comptable DINAC — cycle saisie → journaux → grand livre →
        balance
      </p>
      <div className="panel">
        <table className="table">
          <thead>
            <tr>
              <th>Fonction</th>
              <th>Statut</th>
            </tr>
          </thead>
          <tbody>
            {MODULES.map((m) => (
              <tr key={m.slug}>
                <td>
                  <Link href={`/${m.slug}`}>{m.titre}</Link>
                </td>
                <td>
                  {m.statut === "actif" ? (
                    <span className="badge ok">Disponible</span>
                  ) : (
                    <span className="badge warn">Prochaine livraison</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </AppFrame>
  );
}
