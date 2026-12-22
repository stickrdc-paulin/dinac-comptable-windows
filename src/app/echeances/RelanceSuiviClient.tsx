"use client";

import { FormEvent, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { formatMontantDevise, montantChampSaisie, nombreMontantSaisi } from "@/lib/currency";
import { BoutonCsv } from "@/components/BoutonCsv";
import { BoutonImprimer } from "@/components/BoutonImprimer";
import {
  controleReglement,
  libelleGeste,
  lienSaisiePrefill,
  montantSaisie,
  porteDepuisNature,
  porteDepuisSolde,
  proposerGesteSuivi,
  type GesteSuivi,
} from "@/lib/relances-suivi";
import { relanceAPreparer } from "@/lib/relances-tiers";

export type SoldeSuiviLigne = {
  tiersId: string;
  href: string | null;
  nom: string;
  type: string;
  compteId: string | null;
  devise: "CDF" | "USD";
  solde: number;
  plusAncienne: string;
  jours: number;
  relance: string;
  texte: string;
};

export type LigneRetardSuivi = {
  origine: string;
  origineId: string;
  libelle: string;
  tiersId: string | null;
  tiersNom: string;
  nomOccasionnel: string;
  compteId: string | null;
  devise: "CDF" | "USD";
  montant: number;
  dateEcheance: string;
  jours: number;
  suiviLibelle: string;
  projetId: string | null;
  projetLibelle: string;
  budgetLigneId: string | null;
  budgetLibelle: string;
  suiviPaiement: boolean;
  typeEcheance: string;
  texte: string;
};

type FormulaireRelance = {
  origine: string;
  origineId: string;
  tiersId: string;
  tiersNom: string;
  nomOccasionnel: string;
  compteId: string;
  montant: string;
  devise: "CDF" | "USD";
  date: string;
  jours: number;
  texte: string;
  projetId: string;
  projetLibelle: string;
  budgetLigneId: string;
  budgetLibelle: string;
  soldeOuvert: number;
  porte: "SORTIE" | "ENTREE";
  suiviPaiement: boolean;
  typeEcheance: string;
};

export function RelanceSuiviClient({
  jour,
  canWrite,
  soldes,
  retards,
  finalisees,
  tresorerie,
  fondsProjets,
}: {
  jour: string;
  canWrite: boolean;
  soldes: SoldeSuiviLigne[];
  retards: LigneRetardSuivi[];
  finalisees: string[];
  tresorerie: { CDF: number; USD: number };
  fondsProjets: Record<string, { CDF: number; USD: number }>;
}) {
  const router = useRouter();
  const [recherche, setRecherche] = useState("");
  const [form, setForm] = useState<FormulaireRelance | null>(null);
  const [msg, setMsg] = useState("");
  const [erreur, setErreur] = useState("");
  const [busy, setBusy] = useState(false);
  const deja = useMemo(() => new Set(finalisees), [finalisees]);

  const soldesFiltres = useMemo(() => {
    const q = recherche.trim().toLowerCase();
    if (!q) return soldes;
    return soldes.filter((l) =>
      [l.nom, l.type, l.devise, l.plusAncienne, l.relance, String(l.jours)]
        .join(" ")
        .toLowerCase()
        .includes(q)
    );
  }, [recherche, soldes]);

  function projetDispo(projetId: string, devise: "CDF" | "USD") {
    if (!projetId) return 0;
    return Number(fondsProjets[projetId]?.[devise] || 0);
  }

  function gesteSolde(ligne: SoldeSuiviLigne): GesteSuivi {
    const bloque = controleReglement({
      montant: Math.abs(ligne.solde),
      soldeOuvert: Math.abs(ligne.solde),
      devise: ligne.devise,
      tresorerieDisponible:
        porteDepuisSolde(ligne.solde) === "ENTREE"
          ? Number.POSITIVE_INFINITY
          : tresorerie[ligne.devise],
      projetDisponible: 0,
      consommeFondsProjet: false,
    });
    return proposerGesteSuivi({
      suiviLibelle: relanceAPreparer(ligne.jours) ? "En retard" : "Suivi en cours",
      jours: ligne.jours,
      relanceFinalisee: deja.has(`solde|${ligne.tiersId}|${ligne.devise}`),
      peutRegler: true,
      reglementBloque: !bloque.ok,
    });
  }

  function gesteRetard(ligne: LigneRetardSuivi): GesteSuivi {
    const porte = porteDepuisNature({
      typeEcheance: ligne.typeEcheance,
      suiviPaiement: ligne.suiviPaiement,
    });
    const bloque = controleReglement({
      montant: ligne.montant,
      soldeOuvert: ligne.montant,
      devise: ligne.devise,
      tresorerieDisponible:
        porte === "ENTREE" ? Number.POSITIVE_INFINITY : tresorerie[ligne.devise],
      projetDisponible: projetDispo(ligne.projetId || "", ligne.devise),
      consommeFondsProjet: porte === "SORTIE" && Boolean(ligne.projetId),
    });
    return proposerGesteSuivi({
      suiviLibelle: ligne.suiviLibelle,
      jours: ligne.jours,
      relanceFinalisee: deja.has(`${ligne.origine}|${ligne.origineId}|${ligne.devise}`),
      peutRegler: true,
      reglementBloque: !bloque.ok,
    });
  }

  function ouvrirSolde(ligne: SoldeSuiviLigne) {
    setErreur("");
    setMsg("");
    setForm({
      origine: "solde",
      origineId: ligne.tiersId,
      tiersId: ligne.tiersId,
      tiersNom: ligne.nom,
      nomOccasionnel: "",
      compteId: ligne.compteId || "",
      montant: montantChampSaisie(ligne.solde),
      devise: ligne.devise,
      date: jour,
      jours: ligne.jours,
      texte: ligne.texte,
      projetId: "",
      projetLibelle: "",
      budgetLigneId: "",
      budgetLibelle: "",
      soldeOuvert: Math.abs(ligne.solde),
      porte: porteDepuisSolde(ligne.solde),
      suiviPaiement: ligne.solde < 0,
      typeEcheance: ligne.type,
    });
  }

  function ouvrirRetard(ligne: LigneRetardSuivi) {
    setErreur("");
    setMsg("");
    setForm({
      origine: ligne.origine,
      origineId: ligne.origineId,
      tiersId: ligne.tiersId || "",
      tiersNom: ligne.tiersNom || ligne.libelle,
      nomOccasionnel: ligne.nomOccasionnel || (ligne.tiersId ? "" : ligne.libelle),
      compteId: ligne.compteId || "",
      montant: montantChampSaisie(ligne.montant),
      devise: ligne.devise,
      date: jour,
      jours: ligne.jours,
      texte: ligne.texte,
      projetId: ligne.projetId || "",
      projetLibelle: ligne.projetLibelle,
      budgetLigneId: ligne.budgetLigneId || "",
      budgetLibelle: ligne.budgetLibelle,
      soldeOuvert: ligne.montant,
      porte: porteDepuisNature({
        typeEcheance: ligne.typeEcheance,
        suiviPaiement: ligne.suiviPaiement,
      }),
      suiviPaiement: ligne.suiviPaiement,
      typeEcheance: ligne.typeEcheance,
    });
  }

  async function finaliser(ev: FormEvent) {
    ev.preventDefault();
    if (!form || !canWrite || busy) return;
    setBusy(true);
    setErreur("");
    setMsg("");
    try {
      const res = await fetch("/api/relances/finaliser", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          origine: form.origine,
          origineId: form.origineId,
          tiersId: form.tiersId || undefined,
          devise: form.devise,
          montant: nombreMontantSaisi(form.montant),
          dateRelance: form.date,
          joursRetard: form.jours,
          texte: form.texte,
          projetId: form.projetId || undefined,
          budgetLigneId: form.budgetLigneId || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErreur(data.erreur || "Relance refusée.");
        return;
      }
      setMsg(
        data.message ||
          "Relance finalisée. Rien n’a été envoyé. La dette reste ouverte."
      );
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function ouvrirReglement() {
    if (!form || !canWrite || busy) return;
    setBusy(true);
    setErreur("");
    setMsg("");
    try {
      const res = await fetch("/api/relances/controle-reglement", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tiersId: form.tiersId || undefined,
          devise: form.devise,
          montant: nombreMontantSaisi(form.montant),
          soldeOuvert: form.soldeOuvert,
          projetId: form.projetId || undefined,
          porte: form.porte,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErreur(data.erreur || "Règlement refusé.");
        return;
      }
      router.push(
        lienSaisiePrefill({
          porte: form.porte,
          tiersId: form.tiersId || undefined,
          nomOccasionnel: form.nomOccasionnel || undefined,
          compteId: form.compteId || undefined,
          montant: montantSaisie(nombreMontantSaisi(form.montant)),
          devise: form.devise,
          libelle: form.tiersNom
            ? `Règlement — ${form.tiersNom}`
            : "Règlement en retard",
          date: form.date,
          projetId: form.projetId || undefined,
          budgetLigneId: form.budgetLigneId || undefined,
          plafond: montantSaisie(form.soldeOuvert),
          jours: form.jours,
        })
      );
    } finally {
      setBusy(false);
    }
  }

  const gesteForm = form
    ? proposerGesteSuivi({
        suiviLibelle: form.jours > 0 ? "En retard" : "Dû",
        jours: form.jours,
        relanceFinalisee: deja.has(`${form.origine}|${form.origineId}|${form.devise}`),
        peutRegler: true,
        reglementBloque: !controleReglement({
          montant: nombreMontantSaisi(form.montant),
          soldeOuvert: form.soldeOuvert,
          devise: form.devise,
          tresorerieDisponible:
            form.porte === "ENTREE"
              ? Number.POSITIVE_INFINITY
              : tresorerie[form.devise],
          projetDisponible: projetDispo(form.projetId, form.devise),
          consommeFondsProjet: form.porte === "SORTIE" && Boolean(form.projetId),
        }).ok,
      })
    : "aucun";

  return (
    <>
      <div className="panel" id="soldes-tiers" data-testid="soldes-tiers">
        <h2>Soldes tiers encore ouverts</h2>
        <p className="muted">
          Même liste que l’ancien écran Relances. CDF et USD restent séparés.
          Zéro s’affiche 0,00 avec la devise. Au {jour}.
        </p>
        <p className="muted">
          Trésorerie disponible : {formatMontantDevise(tresorerie.USD, "USD")}
          {" · "}
          {formatMontantDevise(tresorerie.CDF, "CDF")}.
        </p>
        <p className="no-print">
          <BoutonImprimer label="Imprimer les soldes tiers" />{" "}
          <label>
            Rechercher{" "}
            <input
              value={recherche}
              onChange={(e) => setRecherche(e.target.value)}
              placeholder="Tiers, type, devise ou relance"
            />
          </label>{" "}
          <BoutonCsv
            label="Exporter les soldes CSV"
            nomFichier="soldes-tiers.csv"
            entetes={["tiers", "type", "devise", "solde", "plus_ancienne", "jours", "relance"]}
            lignes={soldesFiltres.map((l) => [
              l.nom,
              l.type,
              l.devise,
              formatMontantDevise(l.solde, l.devise),
              l.plusAncienne,
              l.jours,
              l.relance,
            ])}
          />
        </p>
        <table className="table">
          <thead>
            <tr>
              <th>Tiers</th>
              <th>Type</th>
              <th>Solde ouvert</th>
              <th>Plus ancienne</th>
              <th>Jours</th>
              <th>Suivi</th>
              <th>Geste proposé</th>
            </tr>
          </thead>
          <tbody>
            {soldesFiltres.length === 0 ? (
              <tr>
                <td colSpan={7}>
                  Aucun solde de tiers ouvert. {formatMontantDevise(0, "USD")}
                  {" · "}
                  {formatMontantDevise(0, "CDF")}.
                </td>
              </tr>
            ) : (
              soldesFiltres.map((ligne) => {
                const geste = gesteSolde(ligne);
                return (
                  <tr key={`${ligne.tiersId}-${ligne.devise}`}>
                    <td>
                      {ligne.href ? <Link href={ligne.href}>{ligne.nom}</Link> : ligne.nom}
                    </td>
                    <td>{ligne.type || "—"}</td>
                    <td>{formatMontantDevise(ligne.solde, ligne.devise)}</td>
                    <td>{ligne.plusAncienne}</td>
                    <td>{ligne.jours}</td>
                    <td>{ligne.relance}</td>
                    <td>
                      {canWrite && (geste === "relancer" || geste === "regler" || geste === "finaliser") ? (
                        <button
                          type="button"
                          className="btn secondary"
                          data-testid={`geste-solde-${ligne.tiersId}-${ligne.devise}`}
                          onClick={() => ouvrirSolde(ligne)}
                        >
                          {libelleGeste(geste)}
                        </button>
                      ) : (
                        libelleGeste(geste)
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <div className="panel" id="retards-relance" data-testid="retards-relance">
        <h2>Lignes en retard — geste proposé</h2>
        <p className="muted">
          Achats à crédit, fournisseurs, salaires et autres échéances dépassées.
          Le logiciel préremplit la relance. Le règlement n’ouvre la saisie
          qu’après contrôle des fonds et du solde ouvert.
        </p>
        <table>
          <thead>
            <tr>
              <th>Ligne</th>
              <th>Tiers</th>
              <th>Montant</th>
              <th>Échéance</th>
              <th>Jours</th>
              <th>Projet</th>
              <th>Ligne budgétaire</th>
              <th>Suivi</th>
              <th>Geste proposé</th>
            </tr>
          </thead>
          <tbody>
            {retards.length === 0 ? (
              <tr>
                <td colSpan={9}>Aucune ligne en retard.</td>
              </tr>
            ) : (
              retards.map((ligne) => {
                const geste = gesteRetard(ligne);
                return (
                  <tr key={`${ligne.origine}-${ligne.origineId}-${ligne.devise}`}>
                    <td>{ligne.libelle}</td>
                    <td>{ligne.tiersNom || "—"}</td>
                    <td>{formatMontantDevise(ligne.montant, ligne.devise)}</td>
                    <td>{ligne.dateEcheance || "Échéance à préciser"}</td>
                    <td>{ligne.jours}</td>
                    <td>{ligne.projetLibelle || "—"}</td>
                    <td>{ligne.budgetLibelle || "—"}</td>
                    <td>{ligne.suiviLibelle}</td>
                    <td>
                      {canWrite && geste !== "aucun" && geste !== "suivre" ? (
                        <button
                          type="button"
                          className="btn secondary"
                          data-testid={`geste-retard-${ligne.origineId}`}
                          onClick={() => ouvrirRetard(ligne)}
                        >
                          {libelleGeste(geste)}
                        </button>
                      ) : (
                        libelleGeste(geste)
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {form ? (
        <div className="panel" data-testid="formulaire-relance">
          <h2>Relance préremplie</h2>
          <p className="muted">
            Tiers, montant, devise, projet, ligne, date et jours de retard sont
            repris de la ligne. Finaliser la relance n’envoie rien et ne ferme
            pas la dette. Aucune pièce n’est écrite tant que la saisie n’est
            pas confirmée. La dette reste ouverte tant que le paiement n’est
            pas validé dans les livres.
          </p>
          <form onSubmit={finaliser} className="grid-form">
            <label>
              Tiers
              <input value={form.tiersNom} readOnly data-testid="relance-tiers" />
            </label>
            <label>
              Montant
              <input
                className="num"
                inputMode="decimal"
                value={form.montant}
                onChange={(e) => setForm({ ...form, montant: e.target.value })}
                data-testid="relance-montant"
                disabled={!canWrite}
              />
            </label>
            <label>
              Devise
              <input value={form.devise} readOnly data-testid="relance-devise" />
            </label>
            <label>
              Date
              <input
                type="date"
                value={form.date}
                onChange={(e) => setForm({ ...form, date: e.target.value })}
                data-testid="relance-date"
                disabled={!canWrite}
              />
            </label>
            <label>
              Jours de retard
              <input value={String(form.jours)} readOnly data-testid="relance-jours" />
            </label>
            <label>
              Projet
              <input
                value={form.projetLibelle || "Non rattaché"}
                readOnly
                data-testid="relance-projet"
              />
            </label>
            <label>
              Ligne budgétaire
              <input
                value={form.budgetLibelle || "Non rattachée"}
                readOnly
                data-testid="relance-ligne"
              />
            </label>
            <label className="saisie-span-all">
              Texte
              <textarea
                rows={8}
                value={form.texte}
                onChange={(e) => setForm({ ...form, texte: e.target.value })}
                data-testid="relance-texte"
                disabled={!canWrite}
              />
            </label>
            <p className="muted">
              Montant affiché : {formatMontantDevise(nombreMontantSaisi(form.montant), form.devise)}.
              Solde ouvert : {formatMontantDevise(form.soldeOuvert, form.devise)}.
              Geste proposé : {libelleGeste(gesteForm)}.
            </p>
            {form.projetId ? (
              <p className="muted">
                Fonds projet :{" "}
                {formatMontantDevise(projetDispo(form.projetId, "USD"), "USD")}
                {" · "}
                {formatMontantDevise(projetDispo(form.projetId, "CDF"), "CDF")}.
              </p>
            ) : null}
            <div className="actions">
              <button className="btn" type="submit" disabled={!canWrite || busy}>
                Finaliser la relance
              </button>{" "}
              <button
                className="btn secondary"
                type="button"
                disabled={!canWrite || busy}
                data-testid="ouvrir-reglement"
                onClick={() => ouvrirReglement()}
              >
                Régler — ouvrir la saisie préremplie
              </button>
            </div>
          </form>
          {erreur ? <p className="error">{erreur}</p> : null}
          {msg ? <p className="okmsg">{msg}</p> : null}
        </div>
      ) : null}
    </>
  );
}
