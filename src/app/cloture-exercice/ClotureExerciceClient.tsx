"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ThTri, useTriTableau } from "@/components/TriTableau";
import { formatMontantDevise, type DeviseCode } from "@/lib/currency";
import {
  messageConfirmationReports,
  type EtatClotureExercice,
} from "@/lib/cloture-exercice";
import { codeJournalAffiche } from "@/lib/saisie-journal";
import { BoutonImprimer } from "@/components/BoutonImprimer";
import { BoutonCsv } from "@/components/BoutonCsv";

function fmt(n: number, devise: DeviseCode) {
  return formatMontantDevise(n, devise);
}

function fmtSoldeUsd(n: number) {
  const montant = formatMontantDevise(Math.abs(n), "USD");
  if (Math.abs(n) < 0.005) return montant;
  return `${montant} ${n > 0 ? "débiteur" : "créditeur"}`;
}

export function ClotureExerciceClient({
  initial,
  canClose,
  exercices = [],
}: {
  initial: EtatClotureExercice;
  canClose: boolean;
  exercices?: { code: string; cloture: boolean }[];
}) {
  const router = useRouter();
  const [etat, setEtat] = useState(initial);
  const [confirmReeval, setConfirmReeval] = useState("");
  const [confirmJournaux, setConfirmJournaux] = useState("");
  const [confirmOuverture, setConfirmOuverture] = useState("");
  const [message, setMessage] = useState("");
  const [erreur, setErreur] = useState("");
  const [busy, setBusy] = useState(false);

  const lignes = etat.assistant?.lignesBilan || [];
  const tri = useTriTableau(
    lignes,
    (l, cle) => {
      switch (cle) {
        case "numero":
          return l.numero;
        case "libelle":
          return l.libelle;
        case "devise":
          return l.devise;
        case "projet":
          return l.projetCode || "";
        case "debit":
          return l.debit;
        case "credit":
          return l.credit;
        default:
          return "";
      }
    },
    { debit: "nombre", credit: "nombre" }
  );

  const lignesReeval = etat.reevaluation?.lignes || [];
  const triReeval = useTriTableau(
    lignesReeval,
    (l, cle) => {
      switch (cle) {
        case "numero":
          return l.numero;
        case "libelle":
          return l.libelle;
        case "projet":
          return l.projetCode || "";
        case "soldeUsd":
          return l.soldeUsd;
        case "enregistree":
          return l.contrevaleurEnregistree;
        case "cloture":
          return l.contrevaleurCloture;
        case "ecart":
          return l.ecartCdf;
        default:
          return "";
      }
    },
    {
      soldeUsd: "nombre",
      enregistree: "nombre",
      cloture: "nombre",
      ecart: "nombre",
    }
  );

  async function poster(url: string, confirmation: string) {
    setBusy(true);
    setErreur("");
    setMessage("");
    try {
      const res = await fetch(url, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          confirmation,
          exercice: etat.exercice?.code || "",
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErreur(String(data.erreur || "Action refusée."));
        return;
      }
      if (data.etat) setEtat(data.etat);
      setMessage("Action enregistrée.");
      router.refresh();
    } catch {
      setErreur("Réseau indisponible.");
    } finally {
      setBusy(false);
    }
  }

  const exercice = etat.exercice;
  const assistant = etat.assistant;
  const reevaluation = etat.reevaluation;
  const suivant = etat.exerciceSuivant;

  return (
    <>
      <p className="no-print actions">
        <BoutonImprimer label="Imprimer la clôture" />
        <BoutonCsv
          label="Exporter la clôture CSV"
          nomFichier="cloture-exercice.csv"
          entetes={["compte", "libelle", "devise", "projet", "debit", "credit"]}
          lignes={lignes.map((l) => [
            l.numero,
            l.libelle,
            l.devise,
            l.projetCode || "",
            l.debit,
            l.credit,
          ])}
        />
      </p>
      <div className="panel">
        <h2>Exercice en cours</h2>
        {exercice ? (
          <p>
            <strong>
              Exercice {exercice.code} ·{" "}
              {exercice.cloture
                ? "clôturé"
                : exercice.journauxClotures
                  ? "journaux clos"
                  : "ouvert"}
            </strong>
            <span className="muted">
              {" "}
              {exercice.dateDebut} → {exercice.dateFin}
            </span>
          </p>
        ) : (
          <p>Aucun exercice ouvert.</p>
        )}
        {exercices.length > 1 ? (
          <p>
            Exercice à clôturer :{" "}
            {exercices.map((e) => (
              <Link
                key={e.code}
                href={`/cloture-exercice?exercice=${encodeURIComponent(e.code)}`}
                style={{ marginRight: "0.75rem" }}
              >
                {e.code}
                {e.cloture ? " (clôturé)" : ""}
              </Link>
            ))}
          </p>
        ) : null}
        <p className="muted" style={{ marginBottom: 0 }}>
          Référentiel SYCEBNL. Les quantités USD restent en USD et les quantités
          CDF restent en CDF. L’équilibre des états est celui de l’unité
          monétaire légale. Pas de FEC ni de liasse française.
        </p>
      </div>

      <div className="panel">
        <h2>Contrôles avant clôture</h2>
        <p className="page-sub">
          Avant de clôturer les journaux, le brouillard et l’équilibre des
          pièces sont vérifiés. Ces contrôles n’écrivent rien dans les livres.
        </p>
        {etat.controles ? (
          <>
            <p>
              Brouillard :{" "}
              <strong>
                {etat.controles.brouillard === 0
                  ? "aucune pièce en attente"
                  : `${etat.controles.brouillard} pièce${
                      etat.controles.brouillard > 1 ? "s" : ""
                    } en attente`}
              </strong>
            </p>
            {etat.controles.piecesNonEquilibrees.length === 0 ? (
              <p>Pièces : toutes équilibrées dans chaque devise.</p>
            ) : (
              <>
                <p>
                  Pièces non équilibrées :{" "}
                  <strong>{etat.controles.piecesNonEquilibrees.length}</strong>
                </p>
                <table className="table">
                  <thead>
                    <tr>
                      <th>Pièce</th>
                      <th>Journal</th>
                      <th>Date</th>
                      <th className="num">Écart USD</th>
                      <th className="num">Écart CDF</th>
                    </tr>
                  </thead>
                  <tbody>
                    {etat.controles.piecesNonEquilibrees.map((p) => (
                      <tr key={`${p.piece}-${p.journal}-${p.date}`}>
                        <td>
                          <Link
                            href={`/journaux?code=${encodeURIComponent(
                              p.journal
                            )}&q=${encodeURIComponent(p.piece)}`}
                          >
                            {p.piece}
                          </Link>
                        </td>
                        <td>
                          <Link
                            href={`/journaux?code=${encodeURIComponent(
                              p.journal
                            )}`}
                          >
                            {codeJournalAffiche(p.journal)}
                          </Link>
                        </td>
                        <td>{p.date}</td>
                        <td className="num">{fmt(p.ecartUsd, "USD")}</td>
                        <td className="num">{fmt(p.ecartCdf, "CDF")}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </>
            )}
            <p>
              Lettrage des tiers :{" "}
              <strong>
                {(etat.controles.lettrageTiers || []).length === 0
                  ? "aucun mouvement de tiers non lettré"
                  : `${(etat.controles.lettrageTiers || []).length} compte${
                      (etat.controles.lettrageTiers || []).length > 1 ? "s" : ""
                    } avec des mouvements non lettrés`}
              </strong>
            </p>
            {(etat.controles.lettrageTiers || []).length > 0 ? (
              <table className="table">
                <thead>
                  <tr>
                    <th>Compte</th>
                    <th>Libellé</th>
                    <th className="num">Mouvements non lettrés</th>
                    <th>Lettrage</th>
                  </tr>
                </thead>
                <tbody>
                  {(etat.controles.lettrageTiers || []).map((c) => (
                    <tr key={c.compteId}>
                      <td>{c.numero}</td>
                      <td>{c.libelle}</td>
                      <td className="num">{c.mouvements}</td>
                      <td>
                        <Link href={`/lettrage-comptes?compteId=${c.compteId}`}>
                          Ouvrir le lettrage
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : null}
          </>
        ) : (
          <p>Aucun exercice ouvert.</p>
        )}
      </div>

      <div className="panel">
        <h2>1. Réévaluation des devises</h2>
        <p className="page-sub">
          Les quantités USD restent en USD. Au cours de clôture, les
          disponibilités sont ajustées contre 676 ou 776. Les créances et les
          dettes passent par les écarts de conversion. Une perte latente est
          provisionnée. Un gain latent n’est pas porté en résultat.
        </p>
        {reevaluation ? (
          <>
            <p>
              Cours de clôture au {reevaluation.dateTaux} :{" "}
              <strong>
                {reevaluation.tauxAchatUsd
                  ? `${reevaluation.tauxAchatUsd.toLocaleString("fr-FR")} CDF pour 1 USD`
                  : "absent"}
              </strong>
              {" · "}
              Écart total : <strong>{fmt(reevaluation.totalEcartCdf, "CDF")}</strong>
            </p>
            {reevaluation.alertes.length > 0 ? (
              <ul>
                {reevaluation.alertes.map((a) => (
                  <li key={a}>{a}</li>
                ))}
              </ul>
            ) : (
              <p>Écart à enregistrer. Rien n’est encore écrit dans les livres.</p>
            )}
            <table className="table">
              <thead>
                <tr>
                  <ThTri cle="numero" tri={triReeval.tri} onTri={triReeval.changerTri}>
                    Compte
                  </ThTri>
                  <ThTri cle="libelle" tri={triReeval.tri} onTri={triReeval.changerTri}>
                    Libellé
                  </ThTri>
                  <ThTri cle="projet" tri={triReeval.tri} onTri={triReeval.changerTri}>
                    Projet
                  </ThTri>
                  <ThTri
                    cle="soldeUsd"
                    tri={triReeval.tri}
                    onTri={triReeval.changerTri}
                    className="num"
                  >
                    Solde USD
                  </ThTri>
                  <ThTri
                    cle="enregistree"
                    tri={triReeval.tri}
                    onTri={triReeval.changerTri}
                    className="num"
                  >
                    Contrevaleur enregistrée
                  </ThTri>
                  <ThTri
                    cle="cloture"
                    tri={triReeval.tri}
                    onTri={triReeval.changerTri}
                    className="num"
                  >
                    Contrevaleur de clôture
                  </ThTri>
                  <ThTri
                    cle="ecart"
                    tri={triReeval.tri}
                    onTri={triReeval.changerTri}
                    className="num"
                  >
                    Écart CDF
                  </ThTri>
                </tr>
              </thead>
              <tbody>
                {triReeval.lignesTriees.map((l, i) => (
                  <tr key={`${l.compteId}-${l.projetCode || ""}-${l.tiersId || ""}-${i}`}>
                    <td>{l.numero}</td>
                    <td>{l.libelle}</td>
                    <td>{l.projetCode || "—"}</td>
                    <td className="num">{fmtSoldeUsd(l.soldeUsd)}</td>
                    <td className="num">{fmt(l.contrevaleurEnregistree, "CDF")}</td>
                    <td className="num">{fmt(l.contrevaleurCloture, "CDF")}</td>
                    <td className="num">{fmt(l.ecartCdf, "CDF")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {canClose &&
            exercice &&
            !exercice.journauxClotures &&
            reevaluation.aEnregistrer ? (
              <form
                onSubmit={(e: FormEvent) => {
                  e.preventDefault();
                  void poster("/api/cloture-exercice/reevaluer", confirmReeval);
                }}
                style={{ marginTop: "1rem" }}
              >
                <label>
                  Pour confirmer, saisir : réévaluer les devises {exercice.code}
                  <input
                    value={confirmReeval}
                    onChange={(e) => setConfirmReeval(e.target.value)}
                    autoComplete="off"
                  />
                </label>
                <div style={{ marginTop: "0.75rem" }}>
                  <button className="btn" type="submit" disabled={busy}>
                    Enregistrer la réévaluation
                  </button>
                </div>
              </form>
            ) : null}
          </>
        ) : (
          <p>Aucune réévaluation à préparer.</p>
        )}
      </div>

      <div className="panel">
        <h2>2. Clôture des journaux</h2>
        <p className="page-sub">
          Une fois les journaux clos, plus aucune pièce n’est acceptée sur cet
          exercice. Les livres déjà enregistrés restent consultables.
        </p>
        <table className="table">
          <thead>
            <tr>
              <th>Code</th>
              <th>Journal</th>
              <th className="num">Pièces</th>
              <th>État</th>
            </tr>
          </thead>
          <tbody>
            {etat.journaux.map((j) => (
                <tr key={j.id}>
                  <td>
                    <Link href={`/journaux?code=${encodeURIComponent(j.code)}`}>
                      {codeJournalAffiche(j.code)}
                    </Link>
                  </td>
                  <td>{j.libelle}</td>
                  <td className="num">{j.pieces}</td>
                  <td>
                    {exercice?.journauxClotures ? "Clos" : "Ouvert"}
                    {" · "}
                    <Link
                      href={`/journaux?code=${encodeURIComponent(j.code)}`}
                    >
                      Imprimer le journal
                    </Link>
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
        {canClose &&
        exercice &&
        !exercice.journauxClotures &&
        reevaluation?.aEnregistrer ? (
          <p className="page-sub" style={{ marginTop: "1rem" }}>
            Enregistrez d’abord la réévaluation des devises. Les journaux ne
            peuvent pas être clos tant que cet écart reste dû.
          </p>
        ) : null}
        {canClose &&
        exercice &&
        !exercice.journauxClotures &&
        !reevaluation?.aEnregistrer ? (
          <form
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              void poster("/api/cloture-exercice/journaux", confirmJournaux);
            }}
            style={{ marginTop: "1rem" }}
          >
            <label>
              Pour confirmer, saisir : clôturer les journaux {exercice.code}
              <input
                value={confirmJournaux}
                onChange={(e) => setConfirmJournaux(e.target.value)}
                autoComplete="off"
              />
            </label>
            <div style={{ marginTop: "0.75rem" }}>
              <button className="btn" type="submit" disabled={busy}>
                Clôturer les journaux de l’exercice
              </button>
            </div>
          </form>
        ) : null}
        {exercice?.journauxClotures ? (
          <p className="muted">Journaux clos. La saisie de cet exercice est bloquée.</p>
        ) : null}
      </div>

      <div className="panel">
        <h2>3. Assistant de reports à-nouveaux</h2>
        <p className="page-sub">
          Les comptes de bilan (classes 1 à 5) sont reportés dans leur devise
          native. Chaque ligne garde le projet d’origine. Les charges et les
          produits ne sont pas reportés. Un résultat non nul est porté au
          compte SYCEBNL de fin d’exercice, dans la même devise. Les quantités
          natives sont reportées. Après une conversion, l’équilibre des reports
          est celui de la contrevaleur CDF.
        </p>
        {assistant ? (
          <>
            <p>
              Résultat de l’exercice :{" "}
              <strong>{fmt(assistant.resultatUsd, "USD")}</strong>
              {" · "}
              <strong>{fmt(assistant.resultatCdf, "CDF")}</strong>
              {assistant.compteResultat
                ? ` — reporté sur ${assistant.compteResultat.numero} ${assistant.compteResultat.libelle} si le résultat n’est pas nul.`
                : ""}
            </p>
            {assistant.pieces.map((p) => (
              <p key={p.devise}>
                Pièce {p.devise} : débit {fmt(p.totalDebit, p.devise)} · crédit{" "}
                {fmt(p.totalCredit, p.devise)} ·{" "}
                {p.equilibre ? "équilibrée" : "déséquilibrée"}
              </p>
            ))}
            {assistant.alertes.length > 0 ? (
              <ul>
                {assistant.alertes.map((a) => (
                  <li key={a}>{a}</li>
                ))}
              </ul>
            ) : suivant?.reportsEnregistres ? (
              <p>Reports enregistrés dans l’exercice suivant.</p>
            ) : (
              <p>Reports prêts. Rien n’est encore écrit dans les livres.</p>
            )}
            <table className="table">
              <thead>
                <tr>
                  <ThTri cle="numero" tri={tri.tri} onTri={tri.changerTri}>
                    Compte
                  </ThTri>
                  <ThTri cle="libelle" tri={tri.tri} onTri={tri.changerTri}>
                    Libellé
                  </ThTri>
                  <ThTri cle="devise" tri={tri.tri} onTri={tri.changerTri}>
                    Devise
                  </ThTri>
                  <ThTri cle="projet" tri={tri.tri} onTri={tri.changerTri}>
                    Projet
                  </ThTri>
                  <ThTri
                    cle="debit"
                    tri={tri.tri}
                    onTri={tri.changerTri}
                    className="num"
                  >
                    Débit
                  </ThTri>
                  <ThTri
                    cle="credit"
                    tri={tri.tri}
                    onTri={tri.changerTri}
                    className="num"
                  >
                    Crédit
                  </ThTri>
                </tr>
              </thead>
              <tbody>
                {tri.lignesTriees.map((l, i) => (
                  <tr key={`${l.compteId}-${l.devise}-${l.projetCode || ""}-${l.tiersId || ""}-${i}`}>
                    <td>
                      <Link href={`/grand-livre?compteId=${l.compteId}`}>
                        {l.numero}
                      </Link>
                    </td>
                    <td>{l.libelle}</td>
                    <td>{l.devise}</td>
                    <td>{l.projetCode || "—"}</td>
                    <td className="num">{fmt(l.debit, l.devise)}</td>
                    <td className="num">{fmt(l.credit, l.devise)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        ) : (
          <p>Aucun report à préparer.</p>
        )}
      </div>

      <div className="panel">
        <h2>4. Ouverture de l’exercice suivant</h2>
        {suivant ? (
          <p>
            Exercice suivant proposé : <strong>{suivant.code}</strong> (
            {suivant.dateDebut} → {suivant.dateFin})
            {suivant.existe
              ? suivant.reportsEnregistres
                ? " — déjà présent, reports enregistrés."
                : " — déjà présent, les reports s’y ajouteront."
              : "."}
          </p>
        ) : (
          <p>Impossible de proposer l’exercice suivant.</p>
        )}
        <p className="muted">
          L’ouverture clôt l’exercice en cours et enregistre les reports
          à-nouveaux au premier jour du nouvel exercice, journal Reports
          à-nouveaux. Chaque ligne reprend le projet d’origine. Les soldes USD
          restent en USD, les soldes CDF restent en CDF.
        </p>
        {canClose &&
        exercice?.journauxClotures &&
        !exercice.cloture &&
        assistant?.pret &&
        suivant &&
        !suivant.reportsEnregistres &&
        !(suivant.existe && suivant.cloture) ? (
          <form
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              void poster("/api/cloture-exercice/ouvrir", confirmOuverture);
            }}
          >
            <label>
              Pour confirmer, saisir :{" "}
              {messageConfirmationReports(
                exercice.code,
                suivant.code,
                suivant.existe
              )}
              <input
                value={confirmOuverture}
                onChange={(e) => setConfirmOuverture(e.target.value)}
                autoComplete="off"
              />
            </label>
            <div style={{ marginTop: "0.75rem" }}>
              <button className="btn" type="submit" disabled={busy}>
                {suivant.existe
                  ? `Reporter à-nouveau vers ${suivant.code}`
                  : "Ouvrir l’exercice suivant avec ces reports"}
              </button>
            </div>
          </form>
        ) : (
          <p className="muted">
            {suivant?.reportsEnregistres
              ? "Les reports à-nouveaux sont enregistrés dans l’exercice suivant."
              : "Les reports ne sont proposés qu’après la clôture des journaux, avec des soldes équilibrés dans chaque devise."}
          </p>
        )}
      </div>

      {erreur ? <p className="error">{erreur}</p> : null}
      {message ? <p>{message}</p> : null}
      {!canClose ? (
        <p className="muted">
          Consultation seule. La réévaluation, la clôture des journaux et
          l’ouverture de l’exercice suivant sont réservées à l’Ordonnateur et
          au Validateur.
        </p>
      ) : null}
    </>
  );
}
