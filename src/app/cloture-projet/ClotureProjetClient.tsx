"use client";

import { FormEvent, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ThTri, useTriTableau } from "@/components/TriTableau";
import { BoutonCsv } from "@/components/BoutonCsv";
import { BoutonImprimer } from "@/components/BoutonImprimer";
import { formatMontantDevise, formatPaireMontants } from "@/lib/currency";
import {
  CHOIX_FONDS_CLOTURE,
  construirePiecesChoixFonds,
  formatPourcentageRapport,
  libelleDepassementRapport,
  lignesCsvRapportExecutionCloture,
  normaliserRapportExecutionCloture,
  type ChoixFondsCloture,
  type EtatClotureProjet,
  type LigneRapportCloture,
  type TotauxSectionRapportCloture,
} from "@/lib/cloture-projet";

function money(n: number, devise: "USD" | "CDF") {
  return formatMontantDevise(n, devise);
}

function styleDepassement(usd: boolean, cdf: boolean) {
  return usd || cdf
    ? { background: "#fde8e8", fontWeight: 650 as const }
    : undefined;
}

function TableauRapport({
  titre,
  lignes,
  totaux,
}: {
  titre: string;
  lignes: LigneRapportCloture[];
  totaux: TotauxSectionRapportCloture;
}) {
  const tri = useTriTableau(lignes, (l, cle) => {
    switch (cle) {
      case "code":
        return l.code;
      case "libelle":
        return l.libelle;
      case "budgetUsd":
        return l.budgetUsd;
      case "realiseUsd":
        return l.realiseUsd;
      case "disponibleUsd":
        return l.disponibleUsd;
      case "pourcentageUsd":
        return l.pourcentageUsd ?? Number.NEGATIVE_INFINITY;
      case "budgetCdf":
        return l.budgetCdf;
      case "realiseCdf":
        return l.realiseCdf;
      case "disponibleCdf":
        return l.disponibleCdf;
      case "pourcentageCdf":
        return l.pourcentageCdf ?? Number.NEGATIVE_INFINITY;
      case "signalement":
        return libelleDepassementRapport(l.depassementUsd, l.depassementCdf);
      default:
        return "";
    }
  });
  const signalTotal = libelleDepassementRapport(
    totaux.depassementUsd,
    totaux.depassementCdf
  );
  return (
    <>
      <h3>{titre}</h3>
      <table className="table">
        <thead>
          <tr>
            <ThTri cle="code" tri={tri.tri} onTri={tri.changerTri}>Code</ThTri>
            <ThTri cle="libelle" tri={tri.tri} onTri={tri.changerTri}>Libellé</ThTri>
            <ThTri cle="budgetUsd" tri={tri.tri} onTri={tri.changerTri} className="num">Budget USD</ThTri>
            <ThTri cle="realiseUsd" tri={tri.tri} onTri={tri.changerTri} className="num">Réalisé USD</ThTri>
            <ThTri cle="disponibleUsd" tri={tri.tri} onTri={tri.changerTri} className="num">Disponible USD</ThTri>
            <ThTri cle="pourcentageUsd" tri={tri.tri} onTri={tri.changerTri} className="num">% USD</ThTri>
            <ThTri cle="budgetCdf" tri={tri.tri} onTri={tri.changerTri} className="num">Budget CDF</ThTri>
            <ThTri cle="realiseCdf" tri={tri.tri} onTri={tri.changerTri} className="num">Réalisé CDF</ThTri>
            <ThTri cle="disponibleCdf" tri={tri.tri} onTri={tri.changerTri} className="num">Disponible CDF</ThTri>
            <ThTri cle="pourcentageCdf" tri={tri.tri} onTri={tri.changerTri} className="num">% CDF</ThTri>
            <ThTri cle="signalement" tri={tri.tri} onTri={tri.changerTri}>Signalement</ThTri>
          </tr>
        </thead>
        <tbody>
          {tri.lignesTriees.map((l, i) => {
            const signal = libelleDepassementRapport(
              l.depassementUsd,
              l.depassementCdf
            );
            return (
              <tr
                key={`${l.code}-${l.libelle}-${i}`}
                style={styleDepassement(l.depassementUsd, l.depassementCdf)}
              >
                <td>{l.code || "—"}</td>
                <td>{l.libelle}</td>
                <td className="num">{money(l.budgetUsd, "USD")}</td>
                <td className="num">{money(l.realiseUsd, "USD")}</td>
                <td className="num">{money(l.disponibleUsd, "USD")}</td>
                <td className="num">{formatPourcentageRapport(l.pourcentageUsd)}</td>
                <td className="num">{money(l.budgetCdf, "CDF")}</td>
                <td className="num">{money(l.realiseCdf, "CDF")}</td>
                <td className="num">{money(l.disponibleCdf, "CDF")}</td>
                <td className="num">{formatPourcentageRapport(l.pourcentageCdf)}</td>
                <td>{signal || "—"}</td>
              </tr>
            );
          })}
          <tr style={styleDepassement(totaux.depassementUsd, totaux.depassementCdf)}>
            <td />
            <td>
              <strong>Total</strong>
            </td>
            <td className="num">{money(totaux.budgetUsd, "USD")}</td>
            <td className="num">
              <strong>{money(totaux.realiseUsd, "USD")}</strong>
            </td>
            <td className="num">{money(totaux.disponibleUsd, "USD")}</td>
            <td className="num">{formatPourcentageRapport(totaux.pourcentageUsd)}</td>
            <td className="num">{money(totaux.budgetCdf, "CDF")}</td>
            <td className="num">
              <strong>{money(totaux.realiseCdf, "CDF")}</strong>
            </td>
            <td className="num">{money(totaux.disponibleCdf, "CDF")}</td>
            <td className="num">{formatPourcentageRapport(totaux.pourcentageCdf)}</td>
            <td>
              <strong>{signalTotal || "—"}</strong>
            </td>
          </tr>
        </tbody>
      </table>
    </>
  );
}

export function ClotureProjetClient({
  projets,
  initial,
  canClose,
  canChooseFonds,
}: {
  projets: {
    id: string;
    code: string;
    libelle: string;
    clos: boolean;
    dateFin: string;
    dateCloture: string;
  }[];
  initial: EtatClotureProjet;
  canClose: boolean;
  canChooseFonds: boolean;
}) {
  const router = useRouter();
  const [etat, setEtat] = useState(initial);
  const [projetId, setProjetId] = useState(initial.projet?.id || projets[0]?.id || "");
  const [dateCloture, setDateCloture] = useState(
    initial.projet?.dateCloture || initial.projet?.dateFin || ""
  );
  const [confirmation, setConfirmation] = useState("");
  const [choix, setChoix] = useState<ChoixFondsCloture | "">(
    initial.clotureEnregistree?.choixFonds || ""
  );
  const [accordBailleur, setAccordBailleur] = useState(
    initial.clotureEnregistree?.accordBailleur || ""
  );
  const [projetCibleId, setProjetCibleId] = useState(
    initial.clotureEnregistree?.projetCibleId || ""
  );
  const [erreur, setErreur] = useState("");
  const [busy, setBusy] = useState(false);

  const triSoldes = useTriTableau(etat.soldes, (s, cle) => {
    switch (cle) {
      case "numero":
        return s.numero;
      case "libelle":
        return s.libelle;
      case "devise":
        return s.devise === "USD" ? 0 : 1;
      case "debit":
        return s.debit;
      case "credit":
        return s.credit;
      case "solde":
        return s.solde;
      default:
        return "";
    }
  });
  const triFonds = useTriTableau(etat.fondsNonConsommes, (f, cle) => {
    switch (cle) {
      case "compte":
        return f.compte;
      case "usd":
        return f.usd;
      case "cdf":
        return f.cdf;
      default:
        return "";
    }
  });

  const piecesApercu = useMemo(() => {
    if (!etat.projet || !choix) return [];
    return construirePiecesChoixFonds({
      choix,
      fondsNonConsommes: etat.fondsNonConsommes,
      tresorerie: etat.tresorerie,
      projetSourceId: etat.projet.id,
      projetCibleId,
    }).pieces;
  }, [choix, etat, projetCibleId]);

  const rapport = useMemo(
    () =>
      etat.rapport ? normaliserRapportExecutionCloture(etat.rapport) : null,
    [etat.rapport]
  );

  const csvRapport = useMemo(() => {
    if (!rapport) return { entetes: [] as string[], lignes: [] as string[][] };
    return lignesCsvRapportExecutionCloture(rapport);
  }, [rapport]);

  async function charger(id: string, date: string) {
    const res = await fetch(
      `/api/cloture-projet?projet=${encodeURIComponent(id)}&date=${encodeURIComponent(date)}`,
      { credentials: "include" }
    );
    const data = await res.json().catch(() => ({}));
    if (data.etat) {
      setEtat(data.etat);
      setChoix(data.etat.clotureEnregistree?.choixFonds || "");
      setAccordBailleur(data.etat.clotureEnregistree?.accordBailleur || "");
      setProjetCibleId(data.etat.clotureEnregistree?.projetCibleId || "");
    }
  }

  async function soumettre(e: FormEvent) {
    e.preventDefault();
    if (!canClose || busy) return;
    setBusy(true);
    setErreur("");
    try {
      const res = await fetch("/api/cloture-projet", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          axeProjetId: projetId,
          dateCloture,
          confirmation,
          choixFonds: etat.reliquat.aReliquat ? choix : "",
          accordBailleur,
          projetCibleId,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErreur(data.erreur || "Clôture refusée.");
        return;
      }
      if (data.etat) setEtat(data.etat);
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  const besoinChoix = Boolean(etat.projet && !etat.projet.clos && etat.reliquat.aReliquat);

  return (
    <>
      <div className="panel no-print">
        <label>
          Projet{" "}
          <select
            value={projetId}
            onChange={(e) => {
              const id = e.target.value;
              setProjetId(id);
              const p = projets.find((x) => x.id === id);
              const date =
                (p?.clos && p.dateCloture) || p?.dateFin || dateCloture;
              setDateCloture(date);
              void charger(id, date);
            }}
          >
            {projets.map((p) => (
              <option key={p.id} value={p.id}>
                {p.code} — {p.libelle}
                {p.clos ? " (clos)" : ""}
              </option>
            ))}
          </select>
        </label>{" "}
        <label>
          Date de clôture{" "}
          <input
            type="date"
            value={dateCloture}
            onChange={(e) => {
              setDateCloture(e.target.value);
              void charger(projetId, e.target.value);
            }}
          />
        </label>
        {etat.projet ? (
          <p className="muted">
            Ouverture {etat.projet.dateOuverture || "à saisir"} · préparation{" "}
            {etat.projet.dateDebutPreparation || "à saisir"} · exécution{" "}
            {etat.projet.dateDebutExecution || "à saisir"} · fin{" "}
            {etat.projet.dateFin || "à saisir"}
            {etat.projet.clos ? " · clos" : ""}
          </p>
        ) : null}
        {etat.alertes.map((a) => (
          <p key={a}>{a}</p>
        ))}
      </div>

      {rapport ? (
        <div className="panel" id="rapport-cloture-projet">
          <h2>{rapport.titre}</h2>
          <p>
            {rapport.projetCode} — {rapport.projetLibelle} · clôture{" "}
            {rapport.dateCloture || dateCloture}
          </p>
          <p className="muted">
            Montants natifs, USD puis CDF. Aucune conversion. Les zéros
            s’affichent 0,00 avec la devise. Disponible = budget − réalisé.
            Pourcentage = réalisé / budget.
          </p>
          {rapport.depassement ? (
            <p>
              <strong>Dépassement budgétaire.</strong> Le réalisé dépasse le
              budget sur au moins une ligne ou un total. La clôture n’est pas
              bloquée. Aucune pièce n’est écrite pour ce motif.
            </p>
          ) : null}
          <p className="no-print">
            <BoutonImprimer label="Imprimer le rapport" />{" "}
            <BoutonCsv
              label="Exporter le rapport CSV"
              nomFichier={`cloture-${rapport.projetCode}-execution.csv`}
              entetes={csvRapport.entetes}
              lignes={csvRapport.lignes}
            />
          </p>
          <TableauRapport
            titre="Produits"
            lignes={rapport.produits}
            totaux={rapport.totauxProduits}
          />
          <TableauRapport
            titre="Dépenses"
            lignes={rapport.depenses}
            totaux={rapport.totauxDepenses}
          />
          <p>
            Fonds non utilisés :{" "}
            {formatPaireMontants(
              rapport.fondsNonUtilisesUsd,
              rapport.fondsNonUtilisesCdf
            )}
          </p>
        </div>
      ) : null}

      <div className="panel no-print">
        <h2>Soldes du projet</h2>
        <table className="table">
          <thead>
            <tr>
              <ThTri cle="numero" tri={triSoldes.tri} onTri={triSoldes.changerTri}>Compte</ThTri>
              <ThTri cle="libelle" tri={triSoldes.tri} onTri={triSoldes.changerTri}>Libellé</ThTri>
              <ThTri cle="devise" tri={triSoldes.tri} onTri={triSoldes.changerTri}>Devise</ThTri>
              <ThTri cle="debit" tri={triSoldes.tri} onTri={triSoldes.changerTri} className="num">Débit</ThTri>
              <ThTri cle="credit" tri={triSoldes.tri} onTri={triSoldes.changerTri} className="num">Crédit</ThTri>
              <ThTri cle="solde" tri={triSoldes.tri} onTri={triSoldes.changerTri} className="num">Solde</ThTri>
            </tr>
          </thead>
          <tbody>
            {triSoldes.lignesTriees.map((s) => (
              <tr key={`${s.numero}-${s.devise}`}>
                <td>{s.numero}</td>
                <td>{s.libelle}</td>
                <td>{s.devise}</td>
                <td className="num">{money(s.debit, s.devise)}</td>
                <td className="num">{money(s.credit, s.devise)}</td>
                <td className="num">{money(s.solde, s.devise)}</td>
              </tr>
            ))}
            {etat.soldes.length === 0 ? (
              <tr>
                <td colSpan={6}>Aucun mouvement. {money(0, "USD")} · {money(0, "CDF")}</td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      <div className="panel no-print">
        <h2>Fonds non utilisés</h2>
        <table className="table">
          <thead>
            <tr>
              <ThTri cle="compte" tri={triFonds.tri} onTri={triFonds.changerTri}>Compte</ThTri>
              <ThTri cle="usd" tri={triFonds.tri} onTri={triFonds.changerTri} className="num">USD</ThTri>
              <ThTri cle="cdf" tri={triFonds.tri} onTri={triFonds.changerTri} className="num">CDF</ThTri>
            </tr>
          </thead>
          <tbody>
            {triFonds.lignesTriees.map((f) => (
              <tr key={f.compte}>
                <td>{f.compte}</td>
                <td className="num">{money(f.usd, "USD")}</td>
                <td className="num">{money(f.cdf, "CDF")}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p>
          Reliquat : {formatPaireMontants(etat.reliquat.usd, etat.reliquat.cdf)}
        </p>
        <p>
          Engagements ouverts : {money(etat.engagements.usd, "USD")} ·{" "}
          {money(etat.engagements.cdf, "CDF")}
        </p>
      </div>

      <div className="panel no-print">
        <h2>Sort des fonds non utilisés</h2>
        {etat.projet?.clos ? (
          etat.clotureEnregistree?.choixFonds ? (
            <p>
              Choix enregistré :{" "}
              {
                CHOIX_FONDS_CLOTURE.find(
                  (c) => c.id === etat.clotureEnregistree?.choixFonds
                )?.libelle
              }
              {etat.clotureEnregistree.accordBailleur
                ? ` · accord du bailleur : ${etat.clotureEnregistree.accordBailleur}`
                : ""}
            </p>
          ) : (
            <p>
              Aucun fonds non utilisé. {money(0, "USD")} · {money(0, "CDF")}.
              Aucun choix n’était exigé.
            </p>
          )
        ) : besoinChoix ? (
          <>
            <p>
              Le rapport est produit. L’ordonnateur choisit ensuite le sort des
              fonds non utilisés.
            </p>
            {!canChooseFonds ? (
              <p>
                Le choix des fonds non utilisés est réservé à l’ordonnateur.
              </p>
            ) : null}
            {canChooseFonds
              ? CHOIX_FONDS_CLOTURE.map((c) => (
                  <label
                    key={c.id}
                    style={{ display: "block", margin: "0.35rem 0" }}
                  >
                    <input
                      type="radio"
                      name="choix-fonds"
                      checked={choix === c.id}
                      onChange={() => setChoix(c.id)}
                    />{" "}
                    {c.libelle}
                  </label>
                ))
              : null}
            {canChooseFonds && choix === "fonds_propres" ? (
              <label style={{ display: "block", marginTop: "0.75rem" }}>
                Accord du bailleur (obligatoire)
                <input
                  value={accordBailleur}
                  onChange={(e) => setAccordBailleur(e.target.value)}
                  placeholder="Référence de l’accord"
                />
              </label>
            ) : null}
            {canChooseFonds && choix === "transfert_projet" ? (
              <label style={{ display: "block", marginTop: "0.75rem" }}>
                Projet destinataire
                <select
                  value={projetCibleId}
                  onChange={(e) => setProjetCibleId(e.target.value)}
                >
                  <option value="">Choisir un projet ouvert</option>
                  {etat.projetsCibles.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.code} — {p.libelle}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
            {canChooseFonds && choix ? (
              <table className="table" style={{ marginTop: "0.75rem" }}>
                <thead>
                  <tr>
                    <th>Devise</th>
                    <th>Débit</th>
                    <th>Crédit</th>
                    <th className="num">Montant</th>
                    <th>Libellé</th>
                  </tr>
                </thead>
                <tbody>
                  {piecesApercu.map((p, i) => (
                    <tr key={`${p.libelle}-${i}`}>
                      <td>{p.devise}</td>
                      <td>{p.debitNumero}</td>
                      <td>{p.creditNumero}</td>
                      <td className="num">{money(p.montant, p.devise)}</td>
                      <td>{p.libelle}</td>
                    </tr>
                  ))}
                  {piecesApercu.length === 0 ? (
                    <tr>
                      <td colSpan={5}>
                        Aucune pièce. {money(0, "USD")} · {money(0, "CDF")}
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            ) : null}
          </>
        ) : (
          <p>
            Aucun fonds non utilisé. {money(0, "USD")} · {money(0, "CDF")}. Le
            rapport reste produit. Aucun choix n’est exigé.
          </p>
        )}

        {canClose &&
        etat.projet &&
        !etat.projet.clos &&
        (!besoinChoix || canChooseFonds) ? (
          <form onSubmit={soumettre}>
            <label>
              Pour confirmer, saisir : clôturer le projet {etat.projet.code}
              <input
                value={confirmation}
                onChange={(e) => setConfirmation(e.target.value)}
              />
            </label>
            <div style={{ marginTop: "0.75rem" }}>
              <button className="btn" type="submit" disabled={busy}>
                Clôturer le projet
              </button>
            </div>
          </form>
        ) : (
          <p className="muted">Consultation seule.</p>
        )}
        {erreur ? <p style={{ color: "#8b2e2e" }}>{erreur}</p> : null}
      </div>
    </>
  );
}
