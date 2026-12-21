import { AppFrame } from "@/components/AppFrame";
import { getCurrentUser } from "@/lib/auth";
import { listAxes } from "@/lib/axes";
import { ensureSycebnlSchema } from "@/lib/ensure-sycebnl-schema";
import { listEcheancesSuivi } from "@/lib/echeances-db";
import { getExerciceCourant } from "@/lib/exercice";
import { canSaisirEcritures } from "@/lib/roles";
import { formatMontantDevise } from "@/lib/currency";
import { listBudgetLignes } from "@/lib/budget";
import { getSoldesFondsParProjets } from "@/lib/projet-fonds";
import {
  contextePieces,
  listSoldesRelance,
  listTiersRelance,
  tresorerieDisponibleParDevise,
} from "@/lib/relances-db";
import {
  cleRelance,
  listRelancesFinalisees,
} from "@/lib/relances-finaliser-db";
import {
  joursRetardEcheance,
  relanceAPreparer,
  texteRelance,
  texteRelanceEcheance,
} from "@/lib/relances-tiers";
import { EcheancesClient } from "./EcheancesClient";
import {
  RelanceSuiviClient,
  type LigneRetardSuivi,
} from "./RelanceSuiviClient";

export const dynamic = "force-dynamic";

export default async function EcheancesPage() {
  const user = await getCurrentUser();
  await ensureSycebnlSchema();
  const exercice = await getExerciceCourant();
  const [suivi, axes, tiers, finalisees, tresorerie, budget, fonds] =
    await Promise.all([
      listEcheancesSuivi(exercice?.id || null),
      listAxes({ actifsSeuls: true }),
      listTiersRelance(),
      listRelancesFinalisees(),
      tresorerieDisponibleParDevise(),
      exercice?.id ? listBudgetLignes(exercice.id) : Promise.resolve([]),
      getSoldesFondsParProjets(exercice?.id || null),
    ]);

  const jour = suivi.jour;
  const soldesJour = await listSoldesRelance(jour);
  const parTiers = new Map(tiers.map((t) => [t.id, t]));
  const parProjet = new Map(
    axes.filter((a) => a.type_axe === "projet").map((a) => [a.id, a])
  );
  const parBudget = new Map(budget.map((b) => [b.id, b]));
  const contextes = await contextePieces(
    suivi.echeances.map((e) => e.ecriture_id || "").filter(Boolean)
  );

  const retards: LigneRetardSuivi[] = [];
  for (const e of suivi.echeances) {
    if (e.suiviLibelle !== "En retard" && e.suiviLibelle !== "Dû") continue;
    const ctx = e.ecriture_id ? contextes.get(e.ecriture_id) : undefined;
    const projetId = e.axe_projet_id || ctx?.projetId || null;
    const budgetId = e.budget_ligne_id || ctx?.budgetLigneId || null;
    const tiersDepuisLibelle = (() => {
      if (ctx?.tiersId) return null;
      const texte = String(e.libelle || "").toLowerCase();
      const trouves = tiers.filter(
        (cand) =>
          texte.includes(String(cand.nom || "").toLowerCase()) ||
          texte.includes(String(cand.code || "").toLowerCase())
      );
      return trouves.length === 1 ? trouves[0] : null;
    })();
    const tiersId = ctx?.tiersId || tiersDepuisLibelle?.id || null;
    const t = tiersId ? parTiers.get(tiersId) : undefined;
    const projet = projetId ? parProjet.get(projetId) : undefined;
    const ligne = budgetId ? parBudget.get(budgetId) : undefined;
    const jours = joursRetardEcheance(e.date_echeance, jour);
    const tiersNom = t ? `${t.code} — ${t.nom}` : e.libelle;
    retards.push({
      origine: e.suiviPaiement ? "achat_credit" : "echeance",
      origineId: e.id,
      libelle: e.libelle,
      tiersId,
      tiersNom,
      devise: e.devise,
      montant: Number(e.montant_principal || 0),
      dateEcheance: e.date_echeance,
      jours,
      suiviLibelle: e.suiviLibelle,
      projetId,
      projetLibelle: projet ? `${projet.code} — ${projet.libelle}` : "",
      budgetLigneId: budgetId,
      budgetLibelle: ligne ? `${ligne.code} — ${ligne.libelle}` : "",
      suiviPaiement: Boolean(e.suiviPaiement),
      typeEcheance: e.type_echeance,
      texte: texteRelanceEcheance({
        tiers: tiersNom,
        libelle: e.libelle,
        devise: e.devise,
        montant: Number(e.montant_principal || 0),
        dateEcheance: e.date_echeance,
        jours,
        aujourdhui: jour,
        projet: projet ? `${projet.code} — ${projet.libelle}` : undefined,
        ligne: ligne ? `${ligne.code} — ${ligne.libelle}` : undefined,
      }),
    });
  }
  for (const s of suivi.salaires) {
    if (s.suiviLibelle !== "En retard" && s.suiviLibelle !== "Dû") continue;
    const jours = s.dateEcheance ? joursRetardEcheance(s.dateEcheance, jour) : 0;
    retards.push({
      origine: "salaire",
      origineId: s.id,
      libelle: s.libelle,
      tiersId: null,
      tiersNom: s.libelle,
      devise: "CDF",
      montant: s.montant,
      dateEcheance: s.dateEcheance || "",
      jours,
      suiviLibelle: s.suiviLibelle,
      projetId: null,
      projetLibelle: "",
      budgetLigneId: null,
      budgetLibelle: "",
      suiviPaiement: false,
      typeEcheance: "salaire",
      texte: texteRelanceEcheance({
        tiers: s.libelle,
        libelle: s.libelle,
        devise: "CDF",
        montant: s.montant,
        dateEcheance: s.dateEcheance || "",
        jours,
        aujourdhui: jour,
      }),
    });
  }

  const fondsProjets: Record<string, { CDF: number; USD: number }> = {};
  for (const [id, s] of Object.entries(fonds)) {
    fondsProjets[id] = {
      CDF: Number(s.natif?.disponibleCdf || 0),
      USD: Number(s.natif?.disponibleUsd || 0),
    };
  }

  return (
    <AppFrame>
      <h1>Échéances et retards</h1>
      <p className="page-sub">
        Un seul suivi : dates dues, soldes tiers encore ouverts, relances et
        règlements. CDF et USD restent séparés ; l’USD s’affiche avant le CDF,
        avec la devise à côté du montant, zéro {formatMontantDevise(0, "USD")}
        {" / "}
        {formatMontantDevise(0, "CDF")}. Le logiciel propose le geste suivant,
        préremplit la relance ou la saisie, et n’écrit rien sans confirmation.
        Rien n’est envoyé.
      </p>
      <RelanceSuiviClient
        jour={jour}
        canWrite={user ? canSaisirEcritures(user.role) : false}
        soldes={soldesJour.map((s) => {
          const t = parTiers.get(s.tiersId);
          return {
            tiersId: s.tiersId,
            href: t ? `/auxiliaire?tiersId=${t.id}` : null,
            nom: t ? `${t.code} — ${t.nom}` : s.tiersId,
            type: t?.type_tiers || "",
            devise: s.devise,
            solde: s.solde,
            plusAncienne: s.plusAncienne,
            jours: s.jours,
            relance: relanceAPreparer(s.jours) ? "Relance à préparer" : "Suivi en cours",
            texte: t
              ? texteRelance({
                  code: t.code,
                  nom: t.nom,
                  devise: s.devise,
                  solde: s.solde,
                  plusAncienne: s.plusAncienne,
                  jours: s.jours,
                  aujourdhui: jour,
                })
              : "",
          };
        })}
        retards={retards}
        finalisees={finalisees.map((f) =>
          f.origine === "solde"
            ? `solde|${f.origineId}|${f.devise}`
            : cleRelance(f.origine, f.origineId, f.devise)
        )}
        tresorerie={tresorerie}
        fondsProjets={fondsProjets}
      />
      <EcheancesClient
        initial={{
          ...suivi,
          comptes: suivi.comptes.map((c) => ({
            id: c.id,
            numero: c.numero,
            libelle: c.libelle || "",
          })),
        }}
        axes={axes
          .filter((a) => a.type_axe === "projet")
          .map((a) => ({ id: a.id, code: a.code, libelle: a.libelle }))}
        canWrite={user ? canSaisirEcritures(user.role) : false}
      />
    </AppFrame>
  );
}
