import test from "node:test";
import assert from "node:assert/strict";
import {
  interetAutorise,
  libelleSuivi,
  lignesConstatation,
  penaliteDue,
  peutPorterAuBilan,
  prefixesBudgetSuivi,
  suiviEcheance,
} from "./echeances.ts";

const base = {
  type: "emprunt",
  devise: "USD",
  montantPrincipal: 1000,
  avecInteret: true,
  montantInteret: 50,
  montantPenalite: 20,
  comptePrincipalId: "c161",
  compteChargeId: "c651",
  compteDetteId: "c161",
  compteChargeInteretId: "c651",
  compteChargePenaliteId: "c651",
  compteDetteAccessoireId: "c467",
};

test("avant échéance : programmé puis rappel, pas encore dû", () => {
  assert.equal(
    suiviEcheance({
      dateEcheance: "2026-12-25",
      dateRappel: "2026-12-20",
      aujourdhui: "2026-12-19",
    }),
    "programme"
  );
  assert.equal(
    suiviEcheance({
      dateEcheance: "2026-12-25",
      dateRappel: "2026-12-18",
      aujourdhui: "2026-12-19",
    }),
    "rappel"
  );
  assert.equal(peutPorterAuBilan("rappel"), false);
});

test("jour d’échéance = dû ; lendemain = retard", () => {
  assert.equal(
    suiviEcheance({
      dateEcheance: "2026-12-19",
      dateRappel: "2026-12-15",
      aujourdhui: "2026-12-19",
    }),
    "du"
  );
  assert.equal(
    suiviEcheance({
      dateEcheance: "2026-12-17",
      aujourdhui: "2026-12-19",
    }),
    "retard"
  );
});

test("emprunt dû : intérêts séparés du principal, pas de pénalité avant retard", () => {
  const r = lignesConstatation(base, "du");
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.equal(r.lignes.length, 2);
  assert.equal(r.lignes[0].debit, 50);
  assert.equal(r.lignes[0].compteId, "c651");
  assert.equal(r.lignes[1].credit, 50);
  assert.equal(r.lignes[1].compteId, "c467");
  assert.equal(
    r.lignes.some((l) => l.compteId === "c161"),
    false
  );
});

test("emprunt en retard : pénalité programmée, compte du plan, séparée", () => {
  const r = lignesConstatation(base, "retard");
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.equal(r.lignes.length, 4);
  assert.equal(penaliteDue({ suivi: "retard", montantPenalite: 20 }), 20);
  assert.equal(penaliteDue({ suivi: "du", montantPenalite: 20 }), 0);
  assert.equal(penaliteDue({ suivi: "retard", montantPenalite: 0 }), 0);
});

test("sans intérêt et sans pénalité : rien à porter, principal déjà au bilan", () => {
  const r = lignesConstatation(
    { ...base, avecInteret: false, montantInteret: 0, montantPenalite: 0 },
    "du"
  );
  assert.equal(r.ok, false);
  if (r.ok) return;
  assert.equal(r.code, "RIEN_A_PORTER");
});

test("salaire dû : principal charge / dette, pénalité seulement si retard et montant saisi", () => {
  const salaire = {
    ...base,
    type: "salaire",
    devise: "CDF",
    montantPrincipal: 96500,
    avecInteret: false,
    montantInteret: 0,
    compteChargeId: "c641",
    compteDetteId: "c421",
  };
  const du = lignesConstatation(salaire, "du");
  assert.equal(du.ok, true);
  if (!du.ok) return;
  assert.equal(du.lignes.length, 2);
  assert.equal(du.lignes[0].debit, 96500);
  const retard = lignesConstatation(salaire, "retard");
  assert.equal(retard.ok, true);
  if (!retard.ok) return;
  assert.equal(retard.lignes.length, 4);
});

test("intérêt seulement sur emprunt / prêt, pas sur salaire", () => {
  assert.equal(interetAutorise("emprunt"), true);
  assert.equal(interetAutorise("pret"), true);
  assert.equal(interetAutorise("salaire"), false);
  assert.equal(interetAutorise("abonnement"), false);
  assert.equal(interetAutorise("fournisseur"), false);
  const salaire = {
    ...base,
    type: "salaire",
    devise: "CDF",
    montantPrincipal: 96500,
    avecInteret: true,
    montantInteret: 50,
    montantPenalite: 0,
    compteChargeId: "c641",
    compteDetteId: "c421",
  };
  const du = lignesConstatation(salaire, "du");
  assert.equal(du.ok, true);
  if (!du.ok) return;
  assert.equal(du.lignes.length, 2);
  assert.equal(
    du.lignes.some((l) => l.libelle === "Intérêts échus"),
    false
  );
});

test("constater avant l’échéance est refusé", () => {
  const r = lignesConstatation(base, "rappel");
  assert.equal(r.ok, false);
  if (r.ok) return;
  assert.equal(r.code, "ECHEANCE_NON_DUE");
});

test("échéance réglée sort du suivi ; date absente = à préciser", () => {
  assert.equal(
    suiviEcheance({
      dateEcheance: "2026-12-01",
      aujourdhui: "2026-12-21",
      regle: true,
    }),
    "regle"
  );
  assert.equal(
    suiviEcheance({
      dateEcheance: "",
      aujourdhui: "2026-12-21",
    }),
    "a_preciser"
  );
  assert.equal(libelleSuivi("a_preciser"), "Échéance à préciser");
  assert.equal(libelleSuivi("regle"), "Réglé");
});

test("budget 611 / 641 / 601 = abonnement, salaire, fournisseur", () => {
  assert.equal(prefixesBudgetSuivi("611"), "abonnement");
  assert.equal(prefixesBudgetSuivi("641"), "salaire");
  assert.equal(prefixesBudgetSuivi("601"), "fournisseur");
  assert.equal(prefixesBudgetSuivi("707"), null);
});
