/**
 * Recoupements d’états projet : exploitation ↔ bilan, ER ↔ fonds reçus.
 */

import { getBilanSycebnl } from "./bilan";
import { roundMoney } from "./currency";
import { resultatBilanPourSoldeOperations } from "./etats-detail";
import {
  getCompteExploitation,
  getEmploisRessources,
  getRecoTresorerie,
} from "./etats-sycebnl";
import {
  listerComptesHorsBilan,
  listerLignesHorsPlan,
  listerLignesSansAxe,
  type PeriodeEtats,
} from "./etats-source";
import { getSoldesFondsParProjets } from "./projet-fonds";
import { journalLibelleAvecCode } from "./saisie-journal";

export type AlerteControle = {
  ok: boolean;
  code: string;
  titre: string;
  detail: string;
};

export type ControlesEtats = {
  periode: PeriodeEtats;
  resultatBilanCdf: number;
  resultatBilanUsd: number;
  soldeExploitationCdf: number;
  soldeExploitationUsd: number;
  ressourcesErCdf: number;
  ressourcesErUsd: number;
  fondsRecusCdf: number;
  fondsRecusUsd: number;
  tresoBilanCdf: number;
  tresoBilanUsd: number;
  tresoRecoCdf: number;
  tresoRecoUsd: number;
  alertes: AlerteControle[];
  toutOk: boolean;
};

function ecart(a: number, b: number) {
  return roundMoney(Math.abs(Number(a || 0) - Number(b || 0)));
}

export async function getControlesEtats(
  opts: PeriodeEtats
): Promise<ControlesEtats> {
  const [bilan, expl, er, reco, fonds, sansAxe, horsPlan, horsBilan] = await Promise.all([
    getBilanSycebnl({
      dateDebut: opts.dateDebut || undefined,
      dateFin: opts.dateFin || undefined,
      exerciceId: opts.exerciceId || undefined,
      axeProjetId: opts.axeProjetId,
      axeFondsId: opts.axeFondsId,
      axeBailleurId: opts.axeBailleurId,
      strictDates: true,
    }),
    getCompteExploitation(opts),
    getEmploisRessources(opts),
    getRecoTresorerie(opts),
    getSoldesFondsParProjets(opts.exerciceId || null, {
      dateDebut: opts.dateDebut,
      dateFin: opts.dateFin,
      axeFondsId: opts.axeFondsId,
      axeBailleurId: opts.axeBailleurId,
    }),
    listerLignesSansAxe(opts),
    listerLignesHorsPlan(opts),
    listerComptesHorsBilan(opts),
  ]);

  const amortCdf = roundMoney(Number(expl.totalChargesExcluesCdf || 0));
  const amortUsd = roundMoney(Number(expl.totalChargesExcluesUsd || 0));
  const changeCdf = roundMoney(
    expl.lignesRessources
      .filter((l) => /^77/.test(l.numero))
      .reduce((s, l) => s + l.montantCdf, 0) -
      expl.lignesCharges
        .filter((l) => /^67/.test(l.numero))
        .reduce((s, l) => s + l.montantCdf, 0)
  );
  const changeUsd = roundMoney(
    expl.lignesRessources
      .filter((l) => /^77/.test(l.numero))
      .reduce((s, l) => s + l.montantUsd, 0) -
      expl.lignesCharges
        .filter((l) => /^67/.test(l.numero))
        .reduce((s, l) => s + l.montantUsd, 0)
  );
  const subventionsLegacyCdf = roundMoney(
    Number(expl.totalRessourcesHorsSoldeCdf || 0)
  );
  const subventionsLegacyUsd = roundMoney(
    Number(expl.totalRessourcesHorsSoldeUsd || 0)
  );
  const resultatAligne = resultatBilanPourSoldeOperations({
    resultatCdf: Number(
      (bilan as { resultatCdf?: number; resultat?: number }).resultatCdf ??
        bilan.resultat ??
        0
    ),
    resultatUsd: Number((bilan as { resultatUsd?: number }).resultatUsd ?? 0),
    amortCdf,
    amortUsd,
    changeCdf,
    changeUsd,
    subventionsLegacyCdf,
    subventionsLegacyUsd,
  });
  const resultatBilanCdf = resultatAligne.cdf;
  const resultatBilanUsd = resultatAligne.usd;
  const soldeExploitationCdf = roundMoney(expl.soldeOperationsCdf);
  const soldeExploitationUsd = roundMoney(expl.soldeOperationsUsd);
  const ressourcesErCdf = roundMoney(er.ressourcesCdf);
  const ressourcesErUsd = roundMoney(er.ressourcesUsd);

  let fondsRecusCdf = 0;
  let fondsRecusUsd = 0;
  if (opts.axeProjetId) {
    const s = fonds[opts.axeProjetId];
    fondsRecusCdf = roundMoney(s?.natif.recusCdf || 0);
    fondsRecusUsd = roundMoney(s?.natif.recusUsd || 0);
  } else {
    for (const s of Object.values(fonds)) {
      fondsRecusCdf = roundMoney(fondsRecusCdf + (s.natif?.recusCdf || 0));
      fondsRecusUsd = roundMoney(fondsRecusUsd + (s.natif?.recusUsd || 0));
    }
  }

  const tresoBilanCdf = roundMoney(
    Number((bilan as { tresorerie?: { CDF?: number } }).tresorerie?.CDF || 0)
  );
  const tresoBilanUsd = roundMoney(
    Number((bilan as { tresorerie?: { USD?: number } }).tresorerie?.USD || 0)
  );
  const tresoRecoCdf = roundMoney(reco.totalClotureCdf);
  const tresoRecoUsd = roundMoney(reco.totalClotureUsd);

  const alertes: AlerteControle[] = [];

  const okExplCdf = ecart(resultatBilanCdf, soldeExploitationCdf) < 0.005;
  const okExplUsd = ecart(resultatBilanUsd, soldeExploitationUsd) < 0.005;
  alertes.push({
    ok: okExplCdf && okExplUsd,
    code: "EXPLOITATION_BILAN",
    titre:
      "Résultat d’exploitation = résultat du bilan hors amort./dépréc., hors change et hors subventions legacy 701/751",
    detail: okExplCdf && okExplUsd
      ? `USD ${soldeExploitationUsd.toFixed(2)} · CDF ${soldeExploitationCdf.toFixed(2)}`
      : `Écart USD ${ecart(resultatBilanUsd, soldeExploitationUsd).toFixed(2)} (bilan ${resultatBilanUsd.toFixed(2)} / exploitation ${soldeExploitationUsd.toFixed(2)}) · écart CDF ${ecart(resultatBilanCdf, soldeExploitationCdf).toFixed(2)} (bilan ${resultatBilanCdf.toFixed(2)} / exploitation ${soldeExploitationCdf.toFixed(2)}).`,
  });

  const okErCdf = ecart(ressourcesErCdf, fondsRecusCdf) < 0.005;
  const okErUsd = ecart(ressourcesErUsd, fondsRecusUsd) < 0.005;
  alertes.push({
    ok: okErCdf && okErUsd,
    code: "ER_FONDS_RECUS",
    titre: "Ressources emplois–ressources = fonds reçus projet",
    detail: okErCdf && okErUsd
      ? `USD ${ressourcesErUsd.toFixed(2)} · CDF ${ressourcesErCdf.toFixed(2)}`
      : `Écart USD ${ecart(ressourcesErUsd, fondsRecusUsd).toFixed(2)} (ER ${ressourcesErUsd.toFixed(2)} / projets ${fondsRecusUsd.toFixed(2)}) · écart CDF ${ecart(ressourcesErCdf, fondsRecusCdf).toFixed(2)} (ER ${ressourcesErCdf.toFixed(2)} / projets ${fondsRecusCdf.toFixed(2)}). Les fonds projets ne comptent que les lignes avec axe ; l’ER sans filtre projet inclut aussi les lignes sans axe.`,
  });

  const okTresoCdf = ecart(tresoBilanCdf, tresoRecoCdf) < 0.005;
  const okTresoUsd = ecart(tresoBilanUsd, tresoRecoUsd) < 0.005;
  alertes.push({
    ok: okTresoCdf && okTresoUsd,
    code: "TRESO_BILAN_RECO",
    titre: "Trésorerie bilan = clôture réconciliation",
    detail: okTresoCdf && okTresoUsd
      ? `USD ${tresoRecoUsd.toFixed(2)} · CDF ${tresoRecoCdf.toFixed(2)}`
      : `Écart USD ${ecart(tresoBilanUsd, tresoRecoUsd).toFixed(2)} · écart CDF ${ecart(tresoBilanCdf, tresoRecoCdf).toFixed(2)}.`,
  });

  if (!expl.equilibre) {
    alertes.push({
      ok: false,
      code: "SOLDE_EXPLOITATION",
      titre: "Solde d’exploitation non nul — détail",
      detail: expl.detailSolde.messages.join(" "),
    });
  }

  if (horsPlan.length) {
    alertes.push({
      ok: false,
      code: "COMPTES_HORS_PLAN",
      titre: `${horsPlan.length} ligne(s) hors plan comptable`,
      detail:
        "Des soldes pointent vers un compte absent du plan. Aucun état n’est validable tant que ces lignes existent.",
    });
  }

  if (horsBilan.length) {
    alertes.push({
      ok: false,
      code: "COMPTES_HORS_BILAN",
      titre: `${horsBilan.length} compte(s) hors bilan`,
      detail: horsBilan
        .map((c) => `${c.numero} ${c.libelle}`)
        .join(" · "),
    });
  }

  if (sansAxe.length) {
    const resume = sansAxe
      .slice(0, 8)
      .map(
        (l) =>
          `${journalLibelleAvecCode(l.journal)} ${l.piece || ""} ${l.numero} D${l.debit.toFixed(2)} C${l.credit.toFixed(2)} ${l.devise}`
      )
      .join(" · ");
    alertes.push({
      ok: false,
      code: "LIGNES_SANS_AXE",
      titre: `${sansAxe.length} ligne(s) sans axe projet`,
      detail: `${resume}${sansAxe.length > 8 ? " …" : ""} — l’axe projet est obligatoire ; ces lignes bloquent la validation des états.`,
    });
  }

  return {
    periode: opts,
    resultatBilanCdf,
    resultatBilanUsd,
    soldeExploitationCdf,
    soldeExploitationUsd,
    ressourcesErCdf,
    ressourcesErUsd,
    fondsRecusCdf,
    fondsRecusUsd,
    tresoBilanCdf,
    tresoBilanUsd,
    tresoRecoCdf,
    tresoRecoUsd,
    alertes,
    toutOk: alertes.every((a) => a.ok),
  };
}
