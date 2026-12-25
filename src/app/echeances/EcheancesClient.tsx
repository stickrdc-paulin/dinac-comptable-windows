"use client";

import { FormEvent, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { formatMontantDevise } from "@/lib/currency";
import { libelleCompteChoix } from "@/lib/compte-hierarchie";
import {
  TYPES_ECHEANCE,
  interetAutorise,
  type TypeEcheance,
} from "@/lib/echeances";
import { ThTri, useTriTableau } from "@/components/TriTableau";
import { libelleAffectationPersonnel } from "@/lib/rh-personnel";
import { BoutonImprimer } from "@/components/BoutonImprimer";
import { BoutonCsv } from "@/components/BoutonCsv";
import { montantDeviseTri } from "@/lib/tri-tableau";

type Compte = { id: string; numero: string; libelle: string };
type Axe = { id: string; code: string; libelle: string };

type Echeance = {
  id: string;
  type_echeance: TypeEcheance;
  libelle: string;
  devise: "CDF" | "USD";
  montant_principal: string;
  avec_interet: boolean;
  montant_interet: string;
  montant_penalite: string;
  date_echeance: string;
  date_rappel: string | null;
  suivi: string;
  suiviLibelle: string;
  penaliteDue: number;
  porteAuBilan: boolean;
  suiviPaiement?: boolean;
};

type AchatSansEcheance = {
  id: string;
  source: "livres" | "brouillard";
  ecritureId: string | null;
  brouillardId: string | null;
  libelle: string;
  devise: "CDF" | "USD";
  montant: number;
  dateEcriture: string;
  dateEcheance: null;
  suiviLibelle: string;
};

type SalaireSuivi = {
  id: string;
  libelle: string;
  montant: number;
  devise: "CDF" | "USD";
  dateEcheance: string | null;
  suiviLibelle: string;
  statutRh: string;
  porteAuBilan: boolean;
  axe_projet_id?: string | null;
};

type BudgetSuivi = {
  id: string;
  type: TypeEcheance | null;
  code: string;
  libelle: string;
  prefixe: string;
  montant: number;
  devise: "CDF" | "USD";
  axe: string;
  dateEcheance: string | null;
  suiviLibelle: string;
  porteAuBilan: boolean;
  echeanceLibelle: string;
};

type Suivi = {
  jour: string;
  echeances: Echeance[];
  salaires: SalaireSuivi[];
  budgetSuivi: BudgetSuivi[];
  comptes: Compte[];
  achatsSansEcheance?: AchatSansEcheance[];
};

const TYPE_LIBELLE: Record<TypeEcheance, string> = {
  emprunt: "Emprunt reçu",
  pret: "Prêt",
  abonnement: "Abonnement",
  salaire: "Salaire",
  fournisseur: "Fournisseur",
};

function idParNumero(comptes: Compte[], numero: string) {
  return comptes.find((c) => c.numero === numero)?.id || "";
}

function defautsType(type: TypeEcheance, comptes: Compte[]) {
  if (type === "emprunt" || type === "pret") {
    return {
      principal: idParNumero(comptes, "188000") || idParNumero(comptes, "101000"),
      charge: idParNumero(comptes, "658000"),
      dette: idParNumero(comptes, "188000"),
      interet: idParNumero(comptes, "658000"),
      penalite: idParNumero(comptes, "658000"),
      accessoire: idParNumero(comptes, "471000"),
    };
  }
  if (type === "salaire") {
    return {
      principal: idParNumero(comptes, "422000"),
      charge: idParNumero(comptes, "661000"),
      dette: idParNumero(comptes, "422000"),
      interet: idParNumero(comptes, "658000"),
      penalite: idParNumero(comptes, "658000"),
      accessoire: idParNumero(comptes, "471000"),
    };
  }
  if (type === "abonnement") {
    return {
      principal: idParNumero(comptes, "401100"),
      charge: idParNumero(comptes, "638000"),
      dette: idParNumero(comptes, "401100"),
      interet: idParNumero(comptes, "658000"),
      penalite: idParNumero(comptes, "658000"),
      accessoire: idParNumero(comptes, "471000"),
    };
  }
  return {
    principal: idParNumero(comptes, "401000"),
    charge: idParNumero(comptes, "601000"),
    dette: idParNumero(comptes, "401000"),
    interet: idParNumero(comptes, "658000"),
    penalite: idParNumero(comptes, "658000"),
    accessoire: idParNumero(comptes, "471000"),
  };
}

function badgeClass(suivi: string) {
  if (suivi === "En retard" || suivi === "retard") return "badge warn";
  if (suivi === "Dû" || suivi === "du") return "badge warn";
  if (suivi === "Réglé" || suivi === "regle") return "badge ok";
  if (suivi === "Échéance à préciser" || suivi === "a_preciser") return "badge warn";
  return "badge";
}

export function EcheancesClient({
  initial,
  axes,
  canWrite,
}: {
  initial: Suivi;
  axes: Axe[];
  canWrite: boolean;
}) {
  const router = useRouter();
  const comptes = initial.comptes;
  const [type, setType] = useState<TypeEcheance>("emprunt");
  const defs = useMemo(() => defautsType(type, comptes), [type, comptes]);
  const [libelle, setLibelle] = useState("Emprunt projet");
  const [devise, setDevise] = useState<"CDF" | "USD">("USD");
  const [principal, setPrincipal] = useState("1000");
  const [avecInteret, setAvecInteret] = useState(true);
  const [interet, setInteret] = useState("50");
  const [penalite, setPenalite] = useState("0");
  const [dateEcheance, setDateEcheance] = useState("2026-12-31");
  const [dateRappel, setDateRappel] = useState("2026-12-24");
  const [axeId, setAxeId] = useState(axes[0]?.id || "");
  const [comptePrincipalId, setComptePrincipalId] = useState(defs.principal);
  const [compteChargeId, setCompteChargeId] = useState(defs.charge);
  const [compteDetteId, setCompteDetteId] = useState(defs.dette);
  const [compteInteretId, setCompteInteretId] = useState(defs.interet);
  const [comptePenaliteId, setComptePenaliteId] = useState(defs.penalite);
  const [compteAccessoireId, setCompteAccessoireId] = useState(defs.accessoire);
  const [budgetLigneId, setBudgetLigneId] = useState("");
  const [msg, setMsg] = useState("");
  const [erreur, setErreur] = useState("");
  const [busy, setBusy] = useState(false);
  const [recherche, setRecherche] = useState("");
  const [datesAPreciser, setDatesAPreciser] = useState<Record<string, string>>({});
  const achatsSansEcheance = initial.achatsSansEcheance || [];
  const lignesBudgetType = initial.budgetSuivi.filter((b) => b.type === type);
  const echeancesFiltrees = useMemo(() => {
    const q = recherche.trim().toLowerCase();
    if (!q) return initial.echeances;
    return initial.echeances.filter((e) =>
      [
        TYPE_LIBELLE[e.type_echeance],
        e.libelle,
        e.devise,
        e.date_echeance || "Échéance à préciser",
        e.suiviLibelle,
        e.porteAuBilan ? "Porté" : "Pas encore dû",
      ]
        .join(" ")
        .toLowerCase()
        .includes(q)
    );
  }, [initial.echeances, recherche]);
  const triEcheances = useTriTableau(
    echeancesFiltrees,
    (e, cle) => {
      switch (cle) {
        case "nature":
          return TYPE_LIBELLE[e.type_echeance];
        case "libelle":
          return e.libelle;
        case "principal":
          return montantDeviseTri(e.montant_principal, e.devise);
        case "interets":
          return montantDeviseTri(
            e.avec_interet ? e.montant_interet : 0,
            e.devise
          );
        case "penalite":
          return montantDeviseTri(e.montant_penalite, e.devise);
        case "echeance":
          return e.date_echeance || "";
        case "suivi":
          return e.suiviLibelle;
        case "bilan":
          return e.porteAuBilan ? "Porté" : "Pas encore dû";
        default:
          return "";
      }
    },
    {
      principal: "nombre",
      interets: "nombre",
      penalite: "nombre",
      echeance: "date",
    }
  );
  const salairesFiltres = useMemo(() => {
    const q = recherche.trim().toLowerCase();
    if (!q) return initial.salaires;
    return initial.salaires.filter((s) =>
      [s.libelle, s.devise, s.dateEcheance || "", s.suiviLibelle]
        .join(" ")
        .toLowerCase()
        .includes(q)
    );
  }, [initial.salaires, recherche]);
  const triSalaires = useTriTableau(
    salairesFiltres,
    (s, cle) => {
      switch (cle) {
        case "paiement":
          return s.libelle;
        case "affectation": {
          const projet = axes.find((a) => a.id === s.axe_projet_id);
          return libelleAffectationPersonnel(
            projet ? `${projet.code} — ${projet.libelle}` : ""
          );
        }
        case "montant":
          return s.montant;
        case "date":
          return s.dateEcheance || "";
        case "suivi":
          return s.suiviLibelle;
        case "bilan":
          return s.porteAuBilan ? "Porté" : "Pas encore porté";
        default:
          return "";
      }
    },
    { montant: "nombre", date: "date" }
  );
  const budgetSuiviFiltre = useMemo(() => {
    const q = recherche.trim().toLowerCase();
    if (!q) return initial.budgetSuivi;
    return initial.budgetSuivi.filter((b) =>
      [
        b.type ? TYPE_LIBELLE[b.type] : b.prefixe,
        b.code,
        b.libelle,
        b.prefixe,
        b.axe,
        b.dateEcheance || "",
        b.suiviLibelle,
      ]
        .join(" ")
        .toLowerCase()
        .includes(q)
    );
  }, [initial.budgetSuivi, recherche]);
  const triAchatsSans = useTriTableau(
    achatsSansEcheance,
    (a, cle) => {
      switch (cle) {
        case "libelle":
          return a.libelle;
        case "montant":
          return montantDeviseTri(a.montant, a.devise);
        case "date":
          return a.dateEcriture;
        case "source":
          return a.source === "brouillard" ? "Brouillard" : "Livres";
        case "suivi":
          return a.suiviLibelle;
        default:
          return "";
      }
    },
    { montant: "nombre", date: "date" }
  );
  const triBudget = useTriTableau(
    budgetSuiviFiltre,
    (b, cle) => {
      switch (cle) {
        case "nature":
          return b.type ? TYPE_LIBELLE[b.type] : b.prefixe;
        case "ligne":
          return `${b.code} ${b.libelle}`;
        case "prefixe":
          return b.prefixe;
        case "budget":
          return montantDeviseTri(b.montant, b.devise);
        case "echeance":
          return b.dateEcheance || "";
        case "suivi":
          return b.suiviLibelle;
        case "bilan":
          return b.porteAuBilan ? "Porté" : "Pas encore porté";
        case "axe":
          return b.axe;
        default:
          return "";
      }
    },
    { budget: "nombre", echeance: "date" }
  );

  function changerType(next: TypeEcheance) {
    const d = defautsType(next, comptes);
    setType(next);
    setComptePrincipalId(d.principal);
    setCompteChargeId(d.charge);
    setCompteDetteId(d.dette);
    setCompteInteretId(d.interet);
    setComptePenaliteId(d.penalite);
    setCompteAccessoireId(d.accessoire);
    setBudgetLigneId("");
    if (!interetAutorise(next)) {
      setAvecInteret(false);
      setInteret("0");
    }
    if (next === "emprunt") {
      setLibelle("Emprunt projet");
      setAvecInteret(true);
      setInteret("50");
    }
    if (next === "pret") {
      setLibelle("Prêt");
      setAvecInteret(true);
      setInteret("50");
    }
    if (next === "abonnement") setLibelle("Abonnement");
    if (next === "salaire") setLibelle("Salaire");
    if (next === "fournisseur") setLibelle("Fournisseur");
  }

  function choisirBudget(id: string) {
    setBudgetLigneId(id);
    const ligne = initial.budgetSuivi.find((b) => b.id === id);
    if (!ligne) return;
    setLibelle(`${ligne.code} — ${ligne.libelle}`);
    if (Number(ligne.montant) > 0) setPrincipal(String(ligne.montant));
  }

  async function soumettre(e: FormEvent) {
    e.preventDefault();
    if (!canWrite || busy) return;
    setBusy(true);
    setErreur("");
    setMsg("");
    try {
      const res = await fetch("/api/echeances", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type,
          libelle,
          devise,
          montantPrincipal: Number(principal),
          avecInteret: interetAutorise(type) && avecInteret,
          montantInteret:
            interetAutorise(type) && avecInteret ? Number(interet) : 0,
          montantPenalite: Number(penalite),
          comptePrincipalId,
          compteChargeId,
          compteDetteId,
          compteChargeInteretId: compteInteretId,
          compteChargePenaliteId: comptePenaliteId,
          compteDetteAccessoireId: compteAccessoireId,
          dateEcheance,
          dateRappel,
          axeProjetId: axeId,
          budgetLigneId: budgetLigneId || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErreur(data.erreur || "Enregistrement refusé.");
        return;
      }
      setMsg("Échéance programmée. Aucune écriture tant que ce n’est pas dû.");
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function porter(id: string) {
    if (!canWrite || busy) return;
    setBusy(true);
    setErreur("");
    setMsg("");
    try {
      const res = await fetch("/api/echeances/constater", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErreur(data.erreur || "Constatation refusée.");
        return;
      }
      setMsg("Porté au bilan.");
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function preciserAchat(achat: AchatSansEcheance) {
    if (!canWrite || busy) return;
    const date = String(datesAPreciser[achat.id] || "");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      setErreur("Indiquer la date d’échéance. Aucune date n’est inventée.");
      return;
    }
    setBusy(true);
    setErreur("");
    setMsg("");
    try {
      const res = await fetch("/api/echeances/preciser", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ecritureId: achat.ecritureId || undefined,
          brouillardId: achat.brouillardId || undefined,
          dateEcheance: date,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErreur(data.erreur || "Échéance refusée.");
        return;
      }
      setMsg("Échéance précisée. Le montant de la pièce est inchangé.");
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  const retardsSalaires = initial.salaires.filter(
    (s) =>
      s.suiviLibelle === "En retard" ||
      s.suiviLibelle === "Dû" ||
      s.suiviLibelle === "Rappel" ||
      s.suiviLibelle === "Échéance à préciser"
  );

  return (
    <>
      {retardsSalaires.length > 0 ||
      initial.echeances.some(
        (e) => e.suiviLibelle === "En retard" || e.suiviLibelle === "Rappel"
      ) ? (
        <div className="panel" data-testid="rappels-echeances">
          <h2>Rappels</h2>
          <ul>
            {initial.echeances
              .filter(
                (e) =>
                  e.suiviLibelle === "Rappel" ||
                  e.suiviLibelle === "Dû" ||
                  e.suiviLibelle === "En retard"
              )
              .map((e) => (
                <li key={e.id}>
                  {e.suiviLibelle} — {e.libelle} · échéance {e.date_echeance}
                </li>
              ))}
            {retardsSalaires.map((s) => (
              <li key={s.id}>
                {s.suiviLibelle} — {s.libelle} · prévu {s.dateEcheance || "date à préciser"} ·{" "}
                {formatMontantDevise(s.montant, s.devise)}
                {s.axe_projet_id
                  ? ""
                  : " · Personnel de l’organisation"}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {achatsSansEcheance.length > 0 ? (
        <div className="panel" data-testid="achats-echeance-a-preciser">
          <h2>Achats à crédit — échéance à préciser</h2>
          <p className="muted">
            Ces achats étaient déjà présents sans date d’échéance. Aucune date
            n’est inventée. Le montant de la pièce reste inchangé. Préciser
            l’échéance pour le suivi des paiements.
          </p>
          <table>
            <thead>
              <tr>
                <ThTri
                  cle="libelle"
                  tri={triAchatsSans.tri}
                  onTri={triAchatsSans.changerTri}
                >
                  Pièce
                </ThTri>
                <ThTri
                  cle="montant"
                  tri={triAchatsSans.tri}
                  onTri={triAchatsSans.changerTri}
                >
                  Montant
                </ThTri>
                <ThTri
                  cle="date"
                  tri={triAchatsSans.tri}
                  onTri={triAchatsSans.changerTri}
                >
                  Date de la pièce
                </ThTri>
                <ThTri
                  cle="source"
                  tri={triAchatsSans.tri}
                  onTri={triAchatsSans.changerTri}
                >
                  Support
                </ThTri>
                <ThTri
                  cle="suivi"
                  tri={triAchatsSans.tri}
                  onTri={triAchatsSans.changerTri}
                >
                  Suivi
                </ThTri>
                <th>Échéance</th>
              </tr>
            </thead>
            <tbody>
              {triAchatsSans.lignesTriees.map((a) => (
                <tr key={a.id}>
                  <td>{a.libelle}</td>
                  <td>{formatMontantDevise(a.montant, a.devise)}</td>
                  <td>{a.dateEcriture}</td>
                  <td>{a.source === "brouillard" ? "Brouillard" : "Livres"}</td>
                  <td>
                    <span className={badgeClass(a.suiviLibelle)}>
                      {a.suiviLibelle}
                    </span>
                  </td>
                  <td>
                    {canWrite ? (
                      <form
                        className="saisie-grid"
                        onSubmit={(ev) => {
                          ev.preventDefault();
                          preciserAchat(a);
                        }}
                      >
                        <input
                          type="date"
                          data-testid={`preciser-${a.id}`}
                          value={datesAPreciser[a.id] || ""}
                          onChange={(ev) =>
                            setDatesAPreciser((prev) => ({
                              ...prev,
                              [a.id]: ev.target.value,
                            }))
                          }
                        />
                        <button
                          type="submit"
                          className="btn secondary"
                          disabled={busy}
                        >
                          Préciser
                        </button>
                      </form>
                    ) : (
                      "Échéance à préciser"
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      <div className="panel">
        <h2>Programmer</h2>
        <p className="muted">
          Exemple : emprunt 101000 / 161000, avec ou sans intérêt. La pénalité
          n’est portée que si un montant est saisi et que l’échéance est
          dépassée. Comptes du plan seulement.
        </p>
        <form onSubmit={soumettre} className="grid-form">
          <label>
            Nature
            <select
              value={type}
              onChange={(e) => changerType(e.target.value as TypeEcheance)}
              disabled={!canWrite}
            >
              {TYPES_ECHEANCE.map((t) => (
                <option key={t} value={t}>
                  {TYPE_LIBELLE[t]}
                </option>
              ))}
            </select>
          </label>
          <label>
            Libellé
            <input
              value={libelle}
              onChange={(e) => setLibelle(e.target.value)}
              required
              disabled={!canWrite}
            />
          </label>
          <label>
            Devise
            <select
              value={devise}
              onChange={(e) =>
                setDevise(e.target.value === "USD" ? "USD" : "CDF")
              }
              disabled={!canWrite}
            >
              <option value="USD">USD</option>
              <option value="CDF">CDF</option>
            </select>
          </label>
          <label>
            Principal
            <input
              className="num"
              inputMode="decimal"
              value={principal}
              onChange={(e) => setPrincipal(e.target.value)}
              disabled={!canWrite}
            />
          </label>
          <label>
            Compte principal
            <select
              value={comptePrincipalId}
              onChange={(e) => setComptePrincipalId(e.target.value)}
              disabled={!canWrite}
            >
              <option value="">Choisir…</option>
              {comptes.map((c) => (
                <option key={c.id} value={c.id}>
                  {libelleCompteChoix(c)}
                </option>
              ))}
            </select>
          </label>
          {interetAutorise(type) ? (
            <>
              <label>
                Avec intérêt
                <select
                  value={avecInteret ? "oui" : "non"}
                  onChange={(e) => setAvecInteret(e.target.value === "oui")}
                  disabled={!canWrite}
                >
                  <option value="non">Sans intérêt</option>
                  <option value="oui">Avec intérêt</option>
                </select>
              </label>
              <label>
                Intérêts
                <input
                  className="num"
                  inputMode="decimal"
                  value={interet}
                  onChange={(e) => setInteret(e.target.value)}
                  disabled={!canWrite || !avecInteret}
                />
              </label>
              <label>
                Compte d’intérêts
                <select
                  value={compteInteretId}
                  onChange={(e) => setCompteInteretId(e.target.value)}
                  disabled={!canWrite || !avecInteret}
                >
                  {comptes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {libelleCompteChoix(c)}
                    </option>
                  ))}
                </select>
              </label>
            </>
          ) : null}
          {type !== "emprunt" && type !== "pret" ? (
            <label>
              Ligne budgétisée
              <select
                value={budgetLigneId}
                onChange={(e) => choisirBudget(e.target.value)}
                disabled={!canWrite}
              >
                <option value="">Aucune</option>
                {lignesBudgetType.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.code} — {b.libelle}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          <label>
            Pénalité si retard
            <input
              className="num"
              inputMode="decimal"
              value={penalite}
              onChange={(e) => setPenalite(e.target.value)}
              disabled={!canWrite}
            />
          </label>
          <label>
            Compte de pénalité
            <select
              value={comptePenaliteId}
              onChange={(e) => setComptePenaliteId(e.target.value)}
              disabled={!canWrite}
            >
              {comptes.map((c) => (
                <option key={c.id} value={c.id}>
                  {libelleCompteChoix(c)}
                </option>
              ))}
            </select>
          </label>
          <label>
            Dette intérêts / pénalités
            <select
              value={compteAccessoireId}
              onChange={(e) => setCompteAccessoireId(e.target.value)}
              disabled={!canWrite}
            >
              {comptes.map((c) => (
                <option key={c.id} value={c.id}>
                  {libelleCompteChoix(c)}
                </option>
              ))}
            </select>
          </label>
          {type !== "emprunt" && type !== "pret" ? (
            <>
              <label>
                Compte de charge
                <select
                  value={compteChargeId}
                  onChange={(e) => setCompteChargeId(e.target.value)}
                  disabled={!canWrite}
                >
                  {comptes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {libelleCompteChoix(c)}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Compte de dette
                <select
                  value={compteDetteId}
                  onChange={(e) => setCompteDetteId(e.target.value)}
                  disabled={!canWrite}
                >
                  {comptes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {libelleCompteChoix(c)}
                    </option>
                  ))}
                </select>
              </label>
            </>
          ) : null}
          <label>
            Date d’échéance
            <input
              type="date"
              value={dateEcheance}
              onChange={(e) => setDateEcheance(e.target.value)}
              required
              disabled={!canWrite}
            />
          </label>
          <label>
            Date de rappel
            <input
              type="date"
              value={dateRappel}
              onChange={(e) => setDateRappel(e.target.value)}
              disabled={!canWrite}
            />
          </label>
          <label>
            Projet
            <select
              value={axeId}
              onChange={(e) => setAxeId(e.target.value)}
              required
              disabled={!canWrite}
            >
              {axes.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.code} — {a.libelle}
                </option>
              ))}
            </select>
          </label>
          <div className="actions">
            <button className="btn" type="submit" disabled={!canWrite || busy}>
              Programmer l’échéance
            </button>
          </div>
        </form>
        {erreur ? <p className="error">{erreur}</p> : null}
        {msg ? <p className="okmsg">{msg}</p> : null}
      </div>

      <div className="panel" data-testid="liste-echeances">
        <h2>Échéances programmées</h2>
        <p className="muted">Aujourd’hui {initial.jour} (heure de Lubumbashi).</p>
        <p className="no-print">
          <BoutonImprimer label="Imprimer les échéances" />{" "}
          <label>
            Rechercher{" "}
            <input
              value={recherche}
              onChange={(e) => setRecherche(e.target.value)}
              placeholder="Nature, libellé, date ou suivi"
            />
          </label>{" "}
          <BoutonCsv
            label="Exporter les échéances CSV"
            nomFichier="echeances.csv"
            entetes={[
              "nature",
              "libelle",
              "devise",
              "principal",
              "interets",
              "penalite",
              "echeance",
              "suivi",
              "bilan",
            ]}
            lignes={triEcheances.lignesTriees.map((e) => [
              TYPE_LIBELLE[e.type_echeance],
              e.libelle,
              e.devise,
              formatMontantDevise(Number(e.montant_principal), e.devise),
              e.avec_interet
                ? formatMontantDevise(Number(e.montant_interet), e.devise)
                : "Sans intérêt",
              formatMontantDevise(Number(e.montant_penalite), e.devise),
              e.date_echeance || "Échéance à préciser",
              e.suiviLibelle,
              e.suiviPaiement
                ? e.suiviLibelle === "Réglé"
                  ? "Payé"
                  : "Suivi du paiement"
                : e.porteAuBilan
                  ? "Porté"
                  : "Pas encore dû",
            ])}
          />
        </p>
        <table>
          <thead>
            <tr>
              <ThTri
                cle="nature"
                tri={triEcheances.tri}
                onTri={triEcheances.changerTri}
              >
                Nature
              </ThTri>
              <ThTri
                cle="libelle"
                tri={triEcheances.tri}
                onTri={triEcheances.changerTri}
              >
                Libellé
              </ThTri>
              <ThTri
                cle="principal"
                tri={triEcheances.tri}
                onTri={triEcheances.changerTri}
              >
                Principal
              </ThTri>
              <ThTri
                cle="interets"
                tri={triEcheances.tri}
                onTri={triEcheances.changerTri}
              >
                Intérêts
              </ThTri>
              <ThTri
                cle="penalite"
                tri={triEcheances.tri}
                onTri={triEcheances.changerTri}
              >
                Pénalité
              </ThTri>
              <ThTri
                cle="echeance"
                tri={triEcheances.tri}
                onTri={triEcheances.changerTri}
              >
                Échéance
              </ThTri>
              <ThTri
                cle="suivi"
                tri={triEcheances.tri}
                onTri={triEcheances.changerTri}
              >
                Suivi
              </ThTri>
              <ThTri
                cle="bilan"
                tri={triEcheances.tri}
                onTri={triEcheances.changerTri}
              >
                Bilan
              </ThTri>
            </tr>
          </thead>
          <tbody>
            {triEcheances.lignesTriees.length === 0 ? (
              <tr>
                <td colSpan={8}>
                  {initial.echeances.length === 0
                    ? "Aucune échéance programmée."
                    : "Aucune échéance pour cette recherche."}
                </td>
              </tr>
            ) : (
              triEcheances.lignesTriees.map((e) => (
                <tr key={e.id}>
                  <td>{TYPE_LIBELLE[e.type_echeance]}</td>
                  <td>{e.libelle}</td>
                  <td>
                    {formatMontantDevise(Number(e.montant_principal), e.devise)}
                  </td>
                  <td>
                    {e.avec_interet
                      ? formatMontantDevise(Number(e.montant_interet), e.devise)
                      : "Sans intérêt"}
                  </td>
                  <td>
                    {formatMontantDevise(Number(e.montant_penalite), e.devise)}
                  </td>
                  <td>{e.date_echeance || "Échéance à préciser"}</td>
                  <td>
                    <span className={badgeClass(e.suiviLibelle)}>
                      {e.suiviLibelle}
                    </span>
                  </td>
                  <td>
                    {e.suiviPaiement ? (
                      e.suiviLibelle === "Réglé" ? "Payé" : "Suivi du paiement"
                    ) : e.porteAuBilan ? (
                      "Porté"
                    ) : canWrite &&
                      (e.suiviLibelle === "Dû" ||
                        e.suiviLibelle === "En retard") ? (
                      <button
                        type="button"
                        className="btn secondary"
                        onClick={() => porter(e.id)}
                        disabled={busy}
                      >
                        Porter au bilan
                      </button>
                    ) : (
                      "Pas encore dû"
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="panel" data-testid="retards-budgetises">
        <h2>Retards — salaires, abonnements, fournisseurs budgétisés</h2>
        <h3>Salaires</h3>
        <table>
          <thead>
            <tr>
              <ThTri
                cle="paiement"
                tri={triSalaires.tri}
                onTri={triSalaires.changerTri}
              >
                Paiement
              </ThTri>
              <ThTri
                cle="affectation"
                tri={triSalaires.tri}
                onTri={triSalaires.changerTri}
              >
                Affectation
              </ThTri>
              <ThTri
                cle="montant"
                tri={triSalaires.tri}
                onTri={triSalaires.changerTri}
              >
                Montant
              </ThTri>
              <ThTri
                cle="date"
                tri={triSalaires.tri}
                onTri={triSalaires.changerTri}
              >
                Date prévue
              </ThTri>
              <ThTri
                cle="suivi"
                tri={triSalaires.tri}
                onTri={triSalaires.changerTri}
              >
                Suivi
              </ThTri>
              <ThTri
                cle="bilan"
                tri={triSalaires.tri}
                onTri={triSalaires.changerTri}
              >
                Bilan
              </ThTri>
            </tr>
          </thead>
          <tbody>
            {triSalaires.lignesTriees.length === 0 ? (
              <tr>
                <td colSpan={6}>
                  {initial.salaires.length === 0
                    ? "Aucun salaire en cours."
                    : "Aucun salaire pour cette recherche."}
                </td>
              </tr>
            ) : (
              triSalaires.lignesTriees.map((s) => (
                <tr key={s.id}>
                  <td>{s.libelle}</td>
                  <td>
                    {libelleAffectationPersonnel(
                      (() => {
                        const projet = axes.find((a) => a.id === s.axe_projet_id);
                        return projet
                          ? `${projet.code} — ${projet.libelle}`
                          : "";
                      })()
                    )}
                  </td>
                  <td>{formatMontantDevise(s.montant, s.devise)}</td>
                  <td>{s.dateEcheance || "Sans date"}</td>
                  <td>
                    <span className={badgeClass(s.suiviLibelle)}>
                      {s.suiviLibelle}
                    </span>
                  </td>
                  <td>{s.porteAuBilan ? "Porté" : "Pas encore porté"}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
        <h3>Lignes budgétisées</h3>
        <table>
          <thead>
            <tr>
              <ThTri
                cle="nature"
                tri={triBudget.tri}
                onTri={triBudget.changerTri}
              >
                Nature
              </ThTri>
              <ThTri
                cle="ligne"
                tri={triBudget.tri}
                onTri={triBudget.changerTri}
              >
                Ligne
              </ThTri>
              <ThTri
                cle="prefixe"
                tri={triBudget.tri}
                onTri={triBudget.changerTri}
              >
                Préfixe
              </ThTri>
              <ThTri
                cle="budget"
                tri={triBudget.tri}
                onTri={triBudget.changerTri}
              >
                Budget
              </ThTri>
              <ThTri
                cle="echeance"
                tri={triBudget.tri}
                onTri={triBudget.changerTri}
              >
                Échéance
              </ThTri>
              <ThTri
                cle="suivi"
                tri={triBudget.tri}
                onTri={triBudget.changerTri}
              >
                Suivi
              </ThTri>
              <ThTri
                cle="bilan"
                tri={triBudget.tri}
                onTri={triBudget.changerTri}
              >
                Bilan
              </ThTri>
              <ThTri cle="axe" tri={triBudget.tri} onTri={triBudget.changerTri}>
                Axe
              </ThTri>
            </tr>
          </thead>
          <tbody>
            {triBudget.lignesTriees.map((b) => (
              <tr key={b.id}>
                <td>{b.type ? TYPE_LIBELLE[b.type] : b.prefixe}</td>
                <td>
                  {b.code} — {b.libelle}
                </td>
                <td>{b.prefixe}</td>
                <td>
                  {formatMontantDevise(
                    b.devise === "USD" ? Number(b.montant || 0) : 0,
                    "USD"
                  )}
                  {" · "}
                  {formatMontantDevise(
                    b.devise === "CDF" ? Number(b.montant || 0) : 0,
                    "CDF"
                  )}
                </td>
                <td>{b.dateEcheance || "À programmer"}</td>
                <td>
                  <span className={badgeClass(b.suiviLibelle)}>
                    {b.suiviLibelle}
                  </span>
                </td>
                <td>{b.porteAuBilan ? "Porté" : "Pas encore porté"}</td>
                <td>{b.axe}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
