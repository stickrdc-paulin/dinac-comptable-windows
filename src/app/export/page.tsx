import { AppFrame } from "@/components/AppFrame";
import { getExerciceCourant } from "@/lib/exercice";
import Link from "next/link";
import { ExportTable } from "./ExportTable";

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
    desc: "Journal, pièce, compte, débit, crédit et devise CDF ou USD.",
  },
  {
    type: "balance",
    titre: "Balance",
    desc: "Ouverture, débit, crédit et clôture par compte, CDF et USD séparés.",
  },
  {
    type: "cdr",
    titre: "Compte de résultat",
    desc: "Charges, produits et résultat, CDF et USD séparés.",
  },
  {
    type: "emplois-ressources",
    titre: "Emplois et ressources",
    desc: "Emplois et ressources SYCEBNL, CDF et USD séparés.",
  },
  {
    type: "compte-exploitation",
    titre: "Compte d’exploitation",
    desc: "Charges et ressources d’exploitation, CDF et USD séparés.",
  },
  {
    type: "reco-tresorerie",
    titre: "Réconciliation de trésorerie",
    desc: "Banque, caisse et mobile money, CDF et USD séparés.",
  },
  {
    type: "execution-budgetaire",
    titre: "Exécution budgétaire",
    desc: "Budget et réalisé, CDF et USD séparés.",
  },
  {
    type: "tiers",
    titre: "Tiers",
    desc: "Fournisseurs, clients, prestataires, autres tiers et compte collectif. Les anciens tiers Agent restent dans la liste.",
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
        <ExportTable
          lignes={EXPORTS.map((e) => ({
            type: e.type,
            titre: e.titre,
            desc: e.desc,
            href: `/api/export/${e.type}${q}`,
          }))}
        />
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
