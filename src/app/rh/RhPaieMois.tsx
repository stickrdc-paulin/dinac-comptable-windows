"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { formatMontantDevise, formatPaireMontants } from "@/lib/currency";
import { ThTri, useTriTableau } from "@/components/TriTableau";
import { libelleAffectationPersonnel } from "@/lib/rh-personnel";

type Bulletin = {
  id: string;
  agent_id: string;
  periode: string;
  statut: string;
  jours_pointes: string;
  devise: string;
  brut: string;
  cnss_salarie: string;
  cnss_employeur: string;
  inpp: string;
  onem: string;
  irpp: string;
  net_a_payer: string;
    snapshot: {
      lignesGain?: { libelle: string; montant: number }[];
      lignesRetenue?: { libelle: string; montant: number }[];
      lignesPatronales?: { libelle: string; montant: number }[];
      note?: string;
      netPaiementUsd?: number | null;
      residuPaiementCdf?: number | null;
    };
  agent_code: string;
  agent_nom: string;
  axe_projet_id?: string | null;
  projet_libelle?: string | null;
};

type Fonds = {
  organisation?: { usd: number; cdf: number };
  projets?: { id: string; libelle: string; usd: number; cdf: number }[];
  usd: number;
  cdf: number;
};

function affectationBulletin(b: {
  projet_libelle?: string | null;
}) {
  return libelleAffectationPersonnel(b.projet_libelle);
}

function money(v: number, devise: string) {
  return formatMontantDevise(v, devise);
}

function snapshotOf(b: Bulletin): Bulletin["snapshot"] {
  const raw = b.snapshot as Bulletin["snapshot"] | string | null;
  if (!raw) return {};
  if (typeof raw === "string") {
    try {
      return JSON.parse(raw) as Bulletin["snapshot"];
    } catch {
      return {};
    }
  }
  return raw;
}

export function RhPaieMois({
  periodeInitiale,
  tauxVenteUsd,
  canWrite,
  canValidate = false,
}: {
  periodeInitiale: string;
  tauxVenteUsd: number | null;
  canWrite: boolean;
  canValidate?: boolean;
}) {
  const [periode, setPeriode] = useState(periodeInitiale);
  const [bulletins, setBulletins] = useState<Bulletin[]>([]);
  const [fonds, setFonds] = useState<Fonds | null>(null);
  const [cloture, setCloture] = useState(false);
  const [livre, setLivre] = useState<Bulletin[]>([]);
  const [cumuls, setCumuls] = useState<
    {
      agent_code: string;
      agent_nom: string;
      projet_libelle?: string | null;
      devise: string;
      brut: string;
      cnss_salarie: string;
      irpp: string;
      net_a_payer: string;
      charges: string;
    }[]
  >([]);
  const [historique, setHistorique] = useState<
    {
      id: string;
      agent_code: string;
      agent_nom: string;
      projet_libelle?: string | null;
      salaire_base_mois: string | null;
      salaire_base_jour: string | null;
      devise: string | null;
      motif: string | null;
      cree_le: string;
    }[]
  >([]);
  const [modele, setModele] = useState<{
    note: string;
    modeles: {
      devise: string;
      affectation?: string;
      lignes: {
        compte: string;
        libelle: string;
        debit: number;
        credit: number;
        devise: string;
      }[];
    }[];
  } | null>(null);
  const [ouvert, setOuvert] = useState<Bulletin | null>(null);
  const [msg, setMsg] = useState("");
  const [erreur, setErreur] = useState("");
  const [motifs, setMotifs] = useState<string[]>([]);

  const charger = useCallback(async () => {
    const [m, l, c, h, mo] = await Promise.all([
      fetch(`/api/rh/paie?periode=${periode}`).then((r) => r.json()),
      fetch(`/api/rh/paie?periode=${periode}&vue=livre`).then((r) => r.json()),
      fetch(`/api/rh/paie?periode=${periode}&vue=cumuls`).then((r) => r.json()),
      fetch(`/api/rh/paie?vue=historique`).then((r) => r.json()),
      fetch(`/api/rh/paie?periode=${periode}&vue=modele`).then((r) => r.json()),
    ]);
    setBulletins(Array.isArray(m.bulletins) ? m.bulletins : []);
    setFonds(m.fonds || null);
    setCloture(!!m.cloture);
    setLivre(Array.isArray(l.livre) ? l.livre : []);
    setCumuls(Array.isArray(c.cumuls) ? c.cumuls : []);
    setHistorique(Array.isArray(h.historique) ? h.historique : []);
    setModele(mo.modeles ? mo : null);
  }, [periode]);

  useEffect(() => {
    charger().catch(() => setErreur("Lecture de la paie impossible."));
  }, [charger]);

  async function action(body: Record<string, unknown>) {
    setErreur("");
    setMsg("");
    setMotifs([]);
    const res = await fetch("/api/rh/paie", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...body, periode }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setErreur(data.erreur || "Action refusée.");
      return data;
    }
    if (data.ok === false) {
      setMotifs(data.motifs || []);
      setErreur("Ordre de paiement bloqué.");
      if (data.fonds) setFonds(data.fonds);
      return data;
    }
    setMsg("Enregistré.");
    await charger();
    return data;
  }

  const triB = useTriTableau(
    bulletins,
    (b, cle) => {
      switch (cle) {
        case "agent":
          return `${b.agent_code} ${b.agent_nom}`;
        case "affectation":
          return affectationBulletin(b);
        case "pointage":
          return Number(b.jours_pointes || 0);
        case "brut":
          return Number(b.brut || 0);
        case "net":
          return Number(b.net_a_payer || 0);
        case "statut":
          return b.statut;
        default:
          return "";
      }
    },
    { pointage: "nombre", brut: "nombre", net: "nombre" }
  );
  const triL = useTriTableau(
    livre,
    (b, cle) => {
      switch (cle) {
        case "agent":
          return `${b.agent_code} ${b.agent_nom}`;
        case "affectation":
          return affectationBulletin(b);
        case "brut":
          return Number(b.brut || 0);
        case "net":
          return Number(b.net_a_payer || 0);
        case "cnss":
          return Number(b.cnss_salarie || 0);
        case "irpp":
          return Number(b.irpp || 0);
        case "statut":
          return b.statut;
        default:
          return "";
      }
    },
    { brut: "nombre", net: "nombre", cnss: "nombre", irpp: "nombre" }
  );
  const triC = useTriTableau(
    cumuls,
    (b, cle) => {
      switch (cle) {
        case "agent":
          return `${b.agent_code} ${b.agent_nom}`;
        case "affectation":
          return libelleAffectationPersonnel(b.projet_libelle);
        case "brut":
          return Number(b.brut || 0);
        case "net":
          return Number(b.net_a_payer || 0);
        case "cnss":
          return Number(b.cnss_salarie || 0);
        case "irpp":
          return Number(b.irpp || 0);
        case "charges":
          return Number(b.charges || 0);
        default:
          return "";
      }
    },
    { brut: "nombre", net: "nombre", cnss: "nombre", irpp: "nombre", charges: "nombre" }
  );
  const triH = useTriTableau(historique, (h, cle) => {
    switch (cle) {
      case "agent":
        return `${h.agent_code} ${h.agent_nom}`;
      case "affectation":
        return libelleAffectationPersonnel(h.projet_libelle);
      case "date":
        return h.cree_le;
      case "base":
        return Number(h.salaire_base_mois || 0);
      default:
        return "";
    }
  }, { base: "nombre" });

  const totauxAffectation = useMemo(() => {
    const organisation = { usd: 0, cdf: 0 };
    const projets = new Map<string, { libelle: string; usd: number; cdf: number }>();
    for (const b of bulletins) {
      if (b.statut !== "valide" && b.statut !== "paye") continue;
      const snap = snapshotOf(b);
      const usd = Number(snap.netPaiementUsd ?? 0);
      const residu = Number(snap.residuPaiementCdf ?? 0);
      const projetId = String(b.axe_projet_id || "").trim();
      if (!projetId) {
        organisation.usd += usd;
        organisation.cdf += residu;
        continue;
      }
      const cur = projets.get(projetId) || {
        libelle: affectationBulletin(b),
        usd: 0,
        cdf: 0,
      };
      cur.usd += usd;
      cur.cdf += residu;
      projets.set(projetId, cur);
    }
    return { organisation, projets: [...projets.values()] };
  }, [bulletins]);

  return (
    <div className="panel no-print">
      <h2>Paie du mois — RDC</h2>
      <p className="muted">
        Préparer le mois depuis les fiches du personnel, figer le bulletin à la
        validation, ordre de paiement = nets validés, séparés par affectation.
        L’écriture reste dans le journal. Clôture du mois distincte de la
        clôture d’exercice. Les taxes sont en CDF. Le paiement est proposé en
        USD au taux de vente USD
        {tauxVenteUsd != null && tauxVenteUsd > 0
          ? ` (${tauxVenteUsd.toLocaleString("fr-FR")} CDF pour 1 USD)`
          : " (taux absent)"}
        .
      </p>
      <p>
        Proposition à vide :{" "}
        <strong>{formatPaireMontants(0, 0)}</strong>
      </p>
      {erreur ? <p className="error">{erreur}</p> : null}
      {msg ? <p className="okmsg">{msg}</p> : null}
      {motifs.length ? (
        <ul className="error">
          {motifs.map((m) => (
            <li key={m}>{m}</li>
          ))}
        </ul>
      ) : null}

      <div className="grid-form">
        <label>
          Période
          <input
            type="month"
            value={periode}
            onChange={(e) => setPeriode(e.target.value)}
          />
        </label>
        <div className="actions">
          {canWrite ? (
            <button
              type="button"
              className="btn"
              disabled={cloture}
              onClick={() => action({ action: "preparer" })}
            >
              Préparer le mois
            </button>
          ) : null}
        </div>
      </div>

      <p>
        Personnel de l’organisation — trésorerie :{" "}
        <strong>
          {formatPaireMontants(
            fonds?.organisation?.usd ?? fonds?.usd ?? 0,
            fonds?.organisation?.cdf ?? fonds?.cdf ?? 0
          )}
        </strong>
        {" · "}
        nets validés :{" "}
        <strong>
          {formatPaireMontants(
            totauxAffectation.organisation.usd,
            totauxAffectation.organisation.cdf
          )}
        </strong>
        {cloture ? " · Mois clôturé" : ""}
      </p>
      {totauxAffectation.projets.map((p) => {
        const solde = fonds?.projets?.find((f) => f.libelle === p.libelle);
        return (
          <p key={p.libelle}>
            {p.libelle} — fonds du projet :{" "}
            <strong>
              {formatPaireMontants(solde?.usd || 0, solde?.cdf || 0)}
            </strong>
            {" · "}
            nets validés :{" "}
            <strong>{formatPaireMontants(p.usd, p.cdf)}</strong>
          </p>
        );
      })}

      <table className="table">
        <thead>
          <tr>
            <ThTri cle="agent" tri={triB.tri} onTri={triB.changerTri}>
              Personnel
            </ThTri>
            <ThTri cle="affectation" tri={triB.tri} onTri={triB.changerTri}>
              Affectation
            </ThTri>
            <ThTri cle="pointage" tri={triB.tri} onTri={triB.changerTri}>
              Pointage
            </ThTri>
            <ThTri cle="brut" tri={triB.tri} onTri={triB.changerTri}>
              Brut
            </ThTri>
            <ThTri cle="net" tri={triB.tri} onTri={triB.changerTri}>
              Net
            </ThTri>
            <ThTri cle="statut" tri={triB.tri} onTri={triB.changerTri}>
              Statut
            </ThTri>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          {triB.lignesTriees.length === 0 ? (
            <tr>
              <td colSpan={7} className="muted">
                Aucun bulletin. Préparez le mois.
              </td>
            </tr>
          ) : (
            triB.lignesTriees.map((b) => (
              <tr key={b.id}>
                <td>
                  {b.agent_code} — {b.agent_nom}
                </td>
                <td>{affectationBulletin(b)}</td>
                <td>
                  {canWrite && b.statut === "prepare" && !cloture ? (
                    <input
                      type="number"
                      step="0.5"
                      min="0"
                      defaultValue={b.jours_pointes}
                      style={{ width: "5rem" }}
                      onBlur={(e) =>
                        action({
                          action: "pointage",
                          bulletinId: b.id,
                          joursPointes: Number(e.target.value),
                        })
                      }
                    />
                  ) : (
                    b.jours_pointes
                  )}
                </td>
                <td className="num">{money(Number(b.brut), "CDF")}</td>
                <td className="num">
                  {money(Number(b.net_a_payer), "CDF")}
                  {" · "}
                  {money(
                    Number(
                      (snapshotOf(b) as { netPaiementUsd?: number | null })
                        .netPaiementUsd ?? 0
                    ),
                    "USD"
                  )}
                  {" · résidu "}
                  {money(
                    Number(
                      (snapshotOf(b) as { residuPaiementCdf?: number | null })
                        .residuPaiementCdf ?? 0
                    ),
                    "CDF"
                  )}
                </td>
                <td>{b.statut}</td>
                <td>
                  <button
                    type="button"
                    className="btn secondary"
                    onClick={() => setOuvert(b)}
                  >
                    Rééditer
                  </button>{" "}
                  {canValidate && b.statut === "prepare" && !cloture ? (
                    <button
                      type="button"
                      className="btn secondary"
                      onClick={() =>
                        action({ action: "valider", bulletinId: b.id })
                      }
                    >
                      Valider
                    </button>
                  ) : null}
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>

      {canValidate ? (
        <div className="actions" style={{ marginTop: "0.75rem" }}>
          <button
            type="button"
            className="btn"
            onClick={() => action({ action: "ordre" })}
          >
            Établir l’ordre de paiement
          </button>
          <button
            type="button"
            className="btn secondary"
            disabled={cloture}
            onClick={() => action({ action: "cloturer" })}
          >
            Clôturer le mois de paie
          </button>
        </div>
      ) : null}

      {ouvert ? (
        <div className="panel etat-formel" id="bulletin-fige">
          <h3>
            Bulletin {ouvert.periode} — {ouvert.agent_nom}
          </h3>
          <p className="muted">
            Réédition du bulletin enregistré. {affectationBulletin(ouvert)}.
            Statut {ouvert.statut}.
          </p>
          <table className="table">
            <thead>
              <tr>
                <th>Gains</th>
                <th className="num">Montant</th>
              </tr>
            </thead>
            <tbody>
              {(snapshotOf(ouvert).lignesGain || []).map((l) => (
                <tr key={l.libelle}>
                  <td>{l.libelle}</td>
                  <td className="num">{money(l.montant, ouvert.devise)}</td>
                </tr>
              ))}
              <tr>
                <td>
                  <strong>Brut</strong>
                </td>
                <td className="num">
                  <strong>{money(Number(ouvert.brut), ouvert.devise)}</strong>
                </td>
              </tr>
            </tbody>
          </table>
          <table className="table">
            <thead>
              <tr>
                <th>Retenues salariales</th>
                <th className="num">Montant</th>
              </tr>
            </thead>
            <tbody>
              {(snapshotOf(ouvert).lignesRetenue || []).map((l) => (
                <tr key={l.libelle}>
                  <td>{l.libelle}</td>
                  <td className="num">{money(l.montant, ouvert.devise)}</td>
                </tr>
              ))}
              <tr>
                <td>
                  <strong>Net à payer</strong>
                </td>
                <td className="num">
                  <strong>
                    {money(Number(ouvert.net_a_payer), "CDF")}
                    {" · "}
                    {money(
                      Number(
                        (snapshotOf(ouvert) as { netPaiementUsd?: number | null })
                          .netPaiementUsd ?? 0
                      ),
                      "USD"
                    )}
                    {" · résidu "}
                    {money(
                      Number(
                        (
                          snapshotOf(ouvert) as {
                            residuPaiementCdf?: number | null;
                          }
                        ).residuPaiementCdf ?? 0
                      ),
                      "CDF"
                    )}
                  </strong>
                </td>
              </tr>
            </tbody>
          </table>
          <table className="table">
            <thead>
              <tr>
                <th>Charges patronales</th>
                <th className="num">Montant</th>
              </tr>
            </thead>
            <tbody>
              {(snapshotOf(ouvert).lignesPatronales || []).map((l) => (
                <tr key={l.libelle}>
                  <td>{l.libelle}</td>
                  <td className="num">{money(l.montant, ouvert.devise)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="etat-formel-foot">{snapshotOf(ouvert).note}</p>
          <button
            type="button"
            className="btn secondary no-print"
            onClick={() => setOuvert(null)}
          >
            Fermer
          </button>
        </div>
      ) : null}

      <h3>Livre de paie</h3>
      <table className="table">
        <thead>
          <tr>
            <ThTri cle="agent" tri={triL.tri} onTri={triL.changerTri}>
              Personnel
            </ThTri>
            <ThTri cle="affectation" tri={triL.tri} onTri={triL.changerTri}>
              Affectation
            </ThTri>
            <ThTri cle="brut" tri={triL.tri} onTri={triL.changerTri}>
              Brut
            </ThTri>
            <ThTri cle="cnss" tri={triL.tri} onTri={triL.changerTri}>
              CNSS sal.
            </ThTri>
            <ThTri cle="irpp" tri={triL.tri} onTri={triL.changerTri}>
              IRPP
            </ThTri>
            <ThTri cle="net" tri={triL.tri} onTri={triL.changerTri}>
              Net
            </ThTri>
            <ThTri cle="statut" tri={triL.tri} onTri={triL.changerTri}>
              Statut
            </ThTri>
          </tr>
        </thead>
        <tbody>
          {triL.lignesTriees.map((b) => (
            <tr key={`l-${b.id}`}>
              <td>
                {b.agent_code} — {b.agent_nom}
              </td>
              <td>{affectationBulletin(b)}</td>
              <td className="num">{money(Number(b.brut), b.devise)}</td>
              <td className="num">{money(Number(b.cnss_salarie), b.devise)}</td>
              <td className="num">{money(Number(b.irpp), b.devise)}</td>
              <td className="num">{money(Number(b.net_a_payer), b.devise)}</td>
              <td>{b.statut}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <h3>Cumuls {periode.slice(0, 4)}</h3>
      <table className="table">
        <thead>
          <tr>
            <ThTri cle="agent" tri={triC.tri} onTri={triC.changerTri}>
              Personnel
            </ThTri>
            <ThTri cle="affectation" tri={triC.tri} onTri={triC.changerTri}>
              Affectation
            </ThTri>
            <ThTri cle="brut" tri={triC.tri} onTri={triC.changerTri}>
              Brut
            </ThTri>
            <ThTri cle="cnss" tri={triC.tri} onTri={triC.changerTri}>
              CNSS
            </ThTri>
            <ThTri cle="irpp" tri={triC.tri} onTri={triC.changerTri}>
              IRPP
            </ThTri>
            <ThTri cle="charges" tri={triC.tri} onTri={triC.changerTri}>
              Charges patr.
            </ThTri>
            <ThTri cle="net" tri={triC.tri} onTri={triC.changerTri}>
              Net
            </ThTri>
          </tr>
        </thead>
        <tbody>
          {triC.lignesTriees.map((c) => (
            <tr key={`${c.agent_code}-${c.devise}-${c.projet_libelle || "org"}`}>
              <td>
                {c.agent_code} — {c.agent_nom}
              </td>
              <td>{libelleAffectationPersonnel(c.projet_libelle)}</td>
              <td className="num">{money(Number(c.brut), c.devise)}</td>
              <td className="num">{money(Number(c.cnss_salarie), c.devise)}</td>
              <td className="num">{money(Number(c.irpp), c.devise)}</td>
              <td className="num">{money(Number(c.charges), c.devise)}</td>
              <td className="num">{money(Number(c.net_a_payer), c.devise)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <h3>Historique des bases</h3>
      <table className="table">
        <thead>
          <tr>
            <ThTri cle="date" tri={triH.tri} onTri={triH.changerTri}>
              Date
            </ThTri>
            <ThTri cle="agent" tri={triH.tri} onTri={triH.changerTri}>
              Personnel
            </ThTri>
            <ThTri cle="affectation" tri={triH.tri} onTri={triH.changerTri}>
              Affectation
            </ThTri>
            <ThTri cle="base" tri={triH.tri} onTri={triH.changerTri}>
              Base mois
            </ThTri>
            <th>Motif</th>
          </tr>
        </thead>
        <tbody>
          {triH.lignesTriees.map((h) => (
            <tr key={h.id}>
              <td>{h.cree_le}</td>
              <td>
                {h.agent_code} — {h.agent_nom}
              </td>
              <td>{libelleAffectationPersonnel(h.projet_libelle)}</td>
              <td className="num">
                {money(Number(h.salaire_base_mois || 0), h.devise || "CDF")}
              </td>
              <td>{h.motif}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <h3>Modèle d’écriture SYCEBNL (non posté)</h3>
      <p className="muted">{modele?.note}</p>
      {(modele?.modeles || []).map((m) => (
        <table className="table" key={`${m.affectation || "org"}-${m.devise}`}>
          <thead>
            <tr>
              <th>Compte</th>
              <th>
                Libellé ({m.devise}
                {m.affectation ? ` · ${m.affectation}` : ""})
              </th>
              <th className="num">Débit</th>
              <th className="num">Crédit</th>
            </tr>
          </thead>
          <tbody>
            {m.lignes.length === 0 ? (
              <tr>
                <td colSpan={4} className="muted">
                  {formatMontantDevise(0, m.devise)} — aucun bulletin validé.
                </td>
              </tr>
            ) : (
              m.lignes.map((l, i) => (
                <tr key={`${m.devise}-${i}`}>
                  <td>{l.compte}</td>
                  <td>{l.libelle}</td>
                  <td className="num">{money(l.debit, l.devise)}</td>
                  <td className="num">{money(l.credit, l.devise)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      ))}
    </div>
  );
}
