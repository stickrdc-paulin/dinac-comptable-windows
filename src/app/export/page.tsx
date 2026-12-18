import { AppFrame } from "@/components/AppFrame";
import { getExerciceCourant } from "@/lib/exercice";
import Link from "next/link";

export const dynamic = "force-dynamic";

const EXPORTS = [
  {
    type: "bilan",
    titre: "Bilan OHADA SYCEBNL",
    desc: "Bilan professionnel actif / passif (postes + totaux).",
  },
  {
    type: "comptes",
    titre: "Plan comptable",
    desc: "Tous les comptes (numéro, libellé, classe).",
  },
  {
    type: "ecritures",
    titre: "Écritures (lignes)",
    desc: "Journal, pièce, compte, débit, crédit — période exercice.",
  },
  {
    type: "balance",
    titre: "Balance",
    desc: "Soldes débit / crédit / solde par compte.",
  },
  {
    type: "tiers",
    titre: "Tiers",
    desc: "Fournisseurs, clients, agents, prestataires et compte collectif.",
  },
  {
    type: "audit",
    titre: "Traçabilité (audit)",
    desc: "Derniers événements du journal d'audit.",
  },
] as const;

export default async function ExportPage() {
  const exercice = await getExerciceCourant();
  const q =
    exercice
      ? `?debut=${exercice.dateDebut}&fin=${exercice.dateFin}`
      : "";

  return (
    <AppFrame>
      <h1>Export</h1>
      <p className="page-sub">
        Fichiers CSV (séparateur ;) — restitution des données DINAC
        {exercice ? ` · exercice ${exercice.code}` : ""}
      </p>
      <div className="panel">
        <table className="table">
          <thead>
            <tr>
              <th>Donnée</th>
              <th>Description</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {EXPORTS.map((e) => (
              <tr key={e.type}>
                <td>{e.titre}</td>
                <td className="muted">{e.desc}</td>
                <td>
                  <a className="btn" href={`/api/export/${e.type}${q}`}>
                    Télécharger CSV
                  </a>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="panel muted">
        <p>
          Les exports sont journalisés dans la{" "}
          <Link href="/tracabilite">traçabilité</Link>. Les données restent
          propriété DINAC ; restitution complète via ces fichiers + dump
          PostgreSQL côté hébergeur.
        </p>
      </div>
    </AppFrame>
  );
}
