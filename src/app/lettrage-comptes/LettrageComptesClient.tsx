"use client";

import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { BoutonImprimer } from "@/components/BoutonImprimer";
import { BoutonCsv } from "@/components/BoutonCsv";
import { formatMontantDevise, normalizeDevise } from "@/lib/currency";
import { journalLibelleAvecCode } from "@/lib/saisie-journal";
import { beginSubmit, endSubmit } from "@/lib/submit-guard";
import {
  analyserSelectionLettrage,
  estCodePreLettrage,
  SEUIL_ECART_DEFAUT,
  type GroupeLettrage,
} from "@/lib/lettrage-auto";

type Compte = { id: string; numero: string; libelle: string };
type Mouvement = {
  ligne_id: string;
  date_ecriture: string;
  journal_code: string;
  numero_ecriture: number;
  libelle: string;
  piece: string | null;
  debit: string;
  credit: string;
  devise: string;
  lettrage: string | null;
};

export function LettrageComptesClient({
  comptes,
  compteId,
  mouvements,
  canWrite,
}: {
  comptes: Compte[];
  compteId: string;
  mouvements: Mouvement[];
  canWrite: boolean;
}) {
  const router = useRouter();
  const submitLock = useRef(false);
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [code, setCode] = useState("A");
  const [erreur, setErreur] = useState("");
  const [message, setMessage] = useState("");
  const [seuilEcart, setSeuilEcart] = useState(String(SEUIL_ECART_DEFAUT));
  const [groupes, setGroupes] = useState<GroupeLettrage[] | null>(null);
  const [coches, setCoches] = useState<string[]>([]);
  const [prePropositions, setPrePropositions] = useState<GroupeLettrage[] | null>(
    null
  );
  const [preCoches, setPreCoches] = useState<string[]>([]);
  const [filtreMouvements, setFiltreMouvements] = useState("tous");
  const [recherche, setRecherche] = useState("");
  const compte = comptes.find((c) => c.id === compteId);
  const ouverts = useMemo(
    () => mouvements.filter((m) => !String(m.lettrage || "").trim()).length,
    [mouvements]
  );
  const mouvementsVisibles = useMemo(() => {
    const q = recherche.trim().toLowerCase();
    return mouvements.filter((m) => {
      const code = String(m.lettrage || "").trim();
      if (filtreMouvements === "ouvert" && code) return false;
      if (filtreMouvements === "lettre" && !code) return false;
      if (!q) return true;
      const hay = [
        m.piece,
        m.libelle,
        String(m.numero_ecriture),
        m.journal_code,
        m.lettrage,
      ]
        .map((v) => String(v || "").toLowerCase())
        .join(" ");
      return hay.includes(q);
    });
  }, [mouvements, filtreMouvements, recherche]);
  const mouvementsLettrage = useMemo(
    () =>
      mouvements.map((m) => ({
        ligneId: m.ligne_id,
        date: m.date_ecriture,
        debit: m.debit,
        credit: m.credit,
        devise: m.devise,
        lettrage: m.lettrage,
        libelle: m.libelle,
        piece: m.piece,
        numero: m.numero_ecriture,
      })),
    [mouvements]
  );
  const selectionEcart = useMemo(
    () =>
      analyserSelectionLettrage(
        mouvementsLettrage,
        selected,
        Number(String(seuilEcart).replace(",", ".")) || 0,
        true
      ),
    [mouvementsLettrage, selected, seuilEcart]
  );

  function libelleLigne(id: string) {
    const m = mouvements.find((x) => x.ligne_id === id);
    if (!m) return id;
    const montant =
      Number(m.debit) > 0
        ? formatMontantDevise(m.debit, m.devise)
        : formatMontantDevise(m.credit, m.devise);
    return `${m.date_ecriture} · n° ${m.numero_ecriture} · ${m.libelle} · ${montant}`;
  }

  function afficherLettrage(valeur: string | null) {
    if (!valeur) return "—";
    if (estCodePreLettrage(valeur)) return `pré-lettrage ${valeur}`;
    return valeur;
  }

  function choisirCompte(id: string) {
    router.push(id ? `/lettrage-comptes?compteId=${id}` : "/lettrage-comptes");
  }

  async function lettrer(clear = false) {
    if (!beginSubmit(submitLock)) return;
    setBusy(true);
    setErreur("");
    setMessage("");
    try {
      const res = await fetch("/api/lettrage-comptes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ compteId, ligneIds: selected, code, clear }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErreur(data.erreur || "Lettrage impossible.");
        return;
      }
      setSelected([]);
      setMessage(clear ? "Lettrage retiré." : `Lettré : ${code}`);
      router.refresh();
    } finally {
      endSubmit(submitLock);
      setBusy(false);
    }
  }

  async function proposer() {
    if (!beginSubmit(submitLock)) return;
    setBusy(true);
    setErreur("");
    setMessage("");
    try {
      const res = await fetch("/api/lettrage-comptes/proposer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          compteId,
          seuilEcart: Number(String(seuilEcart).replace(",", ".")) || 0,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErreur(data.erreur || "Proposition impossible.");
        return;
      }
      const liste = Array.isArray(data.groupes) ? data.groupes : [];
      setGroupes(liste);
      setCoches(
        liste
          .filter((g: GroupeLettrage) => g.equilibre)
          .map((g: GroupeLettrage) => g.code)
      );
      setMessage(
        liste.length === 0
          ? "Aucun rapprochement proposé. Rien n’est lettré."
          : `${liste.length} rapprochement(s) proposé(s). Rien n’est lettré tant que vous ne validez pas.`
      );
    } finally {
      endSubmit(submitLock);
      setBusy(false);
    }
  }

  async function valider() {
    if (!groupes) return;
    if (!beginSubmit(submitLock)) return;
    setBusy(true);
    setErreur("");
    try {
      const choisis = groupes.filter(
        (g) => coches.includes(g.code) && g.equilibre
      );
      const res = await fetch("/api/lettrage-comptes/appliquer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          compteId,
          groupes: choisis.map((g) => ({ ligneIds: g.ligneIds, code: g.code })),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErreur(data.erreur || "Validation impossible.");
        return;
      }
      setGroupes(null);
      setMessage(`Lettrage validé : ${(data.codes || []).join(", ")}`);
      router.refresh();
    } finally {
      endSubmit(submitLock);
      setBusy(false);
    }
  }

  async function proposerPre() {
    if (!beginSubmit(submitLock)) return;
    setBusy(true);
    setErreur("");
    setMessage("");
    try {
      const res = await fetch("/api/lettrage-comptes/prelettrage/proposer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          compteId,
          seuilEcart: Number(String(seuilEcart).replace(",", ".")) || 0,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErreur(data.erreur || "Pré-lettrage impossible.");
        return;
      }
      const liste = Array.isArray(data.groupes) ? data.groupes : [];
      setPrePropositions(liste);
      setPreCoches(
        liste
          .filter((g: GroupeLettrage) => g.equilibre)
          .map((g: GroupeLettrage) => g.code)
      );
      setMessage(
        liste.length === 0
          ? "Aucun pré-lettrage proposé. Rien n’a été pré-lettré ni lettré."
          : `${liste.length} pré-lettrage(s) proposé(s). Ce n’est pas un lettrage définitif. Rien n’est écrit tant que vous ne retenez pas.`
      );
    } finally {
      endSubmit(submitLock);
      setBusy(false);
    }
  }

  async function retenirPre() {
    if (!prePropositions) return;
    const choisis = prePropositions.filter(
      (g) => preCoches.includes(g.code) && g.equilibre
    );
    if (choisis.length === 0) {
      setErreur("Cochez au moins un pré-lettrage équilibré à retenir.");
      return;
    }
    if (!beginSubmit(submitLock)) return;
    setBusy(true);
    setErreur("");
    try {
      const res = await fetch("/api/lettrage-comptes/prelettrage/retenir", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          compteId,
          seuilEcart: Number(String(seuilEcart).replace(",", ".")) || 0,
          groupes: choisis.map((g) => ({ code: g.code, ligneIds: g.ligneIds })),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErreur(data.erreur || "Pré-lettrage impossible.");
        return;
      }
      setPrePropositions(null);
      setPreCoches([]);
      setMessage(
        `Pré-lettrage retenu : ${(data.codes || []).join(", ")}. Ce n’est pas encore un lettrage définitif.`
      );
      router.refresh();
    } finally {
      endSubmit(submitLock);
      setBusy(false);
    }
  }

  async function confirmerPre() {
    const codes = [
      ...new Set(
        mouvements
          .map((m) => String(m.lettrage || "").trim())
          .filter((c) => estCodePreLettrage(c))
      ),
    ];
    if (codes.length === 0) {
      setErreur("Aucun pré-lettrage à passer en lettrage définitif.");
      return;
    }
    if (!beginSubmit(submitLock)) return;
    setBusy(true);
    setErreur("");
    try {
      const res = await fetch("/api/lettrage-comptes/prelettrage/confirmer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ compteId, codes }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErreur(data.erreur || "Confirmation impossible.");
        return;
      }
      setMessage(`Lettrage définitif : ${(data.codes || []).join(", ")}`);
      router.refresh();
    } finally {
      endSubmit(submitLock);
      setBusy(false);
    }
  }

  async function enregistrerEcart(groupe: GroupeLettrage) {
    if (!groupe.ecritureEcart) return;
    if (
      !confirm(
        `Enregistrer l’écriture d’écart de ${formatMontantDevise(
          groupe.ecritureEcart.montant,
          groupe.devise
        )} et lettrer ces mouvements ?`
      )
    ) {
      return;
    }
    if (!beginSubmit(submitLock)) return;
    setBusy(true);
    setErreur("");
    try {
      const res = await fetch("/api/lettrage-comptes/ecart", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          compteId,
          ligneIds: groupe.ligneIds,
          code: groupe.code === "SEL" ? code : groupe.code,
          seuilEcart: Number(String(seuilEcart).replace(",", ".")) || 0,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErreur(data.erreur || "Écriture d’écart impossible.");
        return;
      }
      setGroupes(null);
      setSelected([]);
      setMessage(
        `Écriture d’écart n° ${data.numero} enregistrée. Lettrage ${data.code}.`
      );
      router.refresh();
    } finally {
      endSubmit(submitLock);
      setBusy(false);
    }
  }

  return (
    <div>
      <div className="panel">
        <label>
          Compte
          <select value={compteId} onChange={(e) => choisirCompte(e.target.value)}>
            <option value="">Choisir un compte…</option>
            {comptes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.numero} — {c.libelle}
              </option>
            ))}
          </select>
        </label>
      </div>

      {!compte ? (
        <p className="muted">
          Choisissez un compte pour voir ses mouvements et les lettrer. Le
          lettrage des tiers reste dans Auxiliaire.
        </p>
      ) : (
        <>
          <p className="muted">
            {compte.numero} — {compte.libelle}. {ouverts} mouvement(s) encore
            ouvert(s). Une devise ne se lettre qu’avec la même devise.
          </p>
          {canWrite ? (
            <div className="panel" style={{ padding: "0.75rem" }}>
              <h3 style={{ marginTop: 0 }}>Lettrage manuel</h3>
              <div className="actions" style={{ marginBottom: "0.75rem" }}>
                <input
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="Code"
                  maxLength={12}
                />
                <button
                  type="button"
                  className="btn"
                  disabled={busy || selected.length < 2 || !code}
                  onClick={() => lettrer(false)}
                >
                  Lettrer
                </button>
                <button
                  type="button"
                  className="btn secondary"
                  disabled={busy || selected.length === 0}
                  onClick={() => lettrer(true)}
                >
                  Délettrer
                </button>
              </div>
            </div>
          ) : (
            <p className="muted">
              Consultation seule. Le lettrage est réservé à l’Ordonnateur, au
              Validateur et au Préparateur. Vous pouvez encore proposer des
              rapprochements et un pré-lettrage, sans rien enregistrer.
            </p>
          )}

          <div
            className="panel"
            style={{ marginBottom: "0.75rem", padding: "0.75rem" }}
            data-testid="lettrage-comptes-pre"
          >
            <h3 style={{ marginTop: 0 }}>Pré-lettrage</h3>
            <p className="muted" style={{ marginTop: 0 }}>
              Propose un rapprochement provisoire des mouvements ouverts de ce
              compte, en CDF ou en USD, sans convertir une devise dans l’autre.
              Le pré-lettrage reste distinct du lettrage définitif. Rien n’est
              pré-lettré ni lettré tant que vous n’agissez pas.
            </p>
            <div className="actions" style={{ marginBottom: "0.5rem" }}>
              <button
                type="button"
                className="btn"
                disabled={busy}
                onClick={() => proposerPre()}
              >
                Proposer le pré-lettrage
              </button>
              {canWrite ? (
                <>
                  <button
                    type="button"
                    className="btn secondary"
                    disabled={
                      busy ||
                      !prePropositions ||
                      prePropositions.filter(
                        (g) => g.equilibre && preCoches.includes(g.code)
                      ).length === 0
                    }
                    onClick={() => retenirPre()}
                  >
                    Retenir le pré-lettrage coché
                  </button>
                  <button
                    type="button"
                    className="btn secondary"
                    disabled={
                      busy ||
                      !mouvements.some((m) => estCodePreLettrage(m.lettrage))
                    }
                    onClick={() => confirmerPre()}
                  >
                    Passer en lettrage définitif
                  </button>
                </>
              ) : null}
            </div>
            {prePropositions ? (
              prePropositions.length === 0 ? (
                <p className="muted">Aucun pré-lettrage à proposer.</p>
              ) : (
                <table className="table">
                  <thead>
                    <tr>
                      <th></th>
                      <th>Code provisoire</th>
                      <th>Devise</th>
                      <th>Mouvements</th>
                      <th className="num">Débit</th>
                      <th className="num">Crédit</th>
                      <th>Écart</th>
                    </tr>
                  </thead>
                  <tbody>
                    {prePropositions.map((g) => (
                      <tr key={`pre-${g.code}`}>
                        <td>
                          {canWrite && g.equilibre ? (
                            <input
                              type="checkbox"
                              checked={preCoches.includes(g.code)}
                              onChange={() =>
                                setPreCoches((prev) =>
                                  prev.includes(g.code)
                                    ? prev.filter((c) => c !== g.code)
                                    : [...prev, g.code]
                                )
                              }
                            />
                          ) : null}
                        </td>
                        <td>{g.code}</td>
                        <td>{g.devise}</td>
                        <td>
                          {g.ligneIds.map((id) => (
                            <div key={id}>{libelleLigne(id)}</div>
                          ))}
                        </td>
                        <td className="num">
                          {formatMontantDevise(g.debit, g.devise)}
                        </td>
                        <td className="num">
                          {formatMontantDevise(g.credit, g.devise)}
                        </td>
                        <td>
                          {g.equilibre
                            ? formatMontantDevise(0, g.devise)
                            : formatMontantDevise(Math.abs(g.ecart), g.devise)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )
            ) : null}
          </div>

          <div
            className="panel"
            style={{ marginBottom: "0.75rem", padding: "0.75rem" }}
            data-testid="lettrage-comptes-auto"
          >
            <h3 style={{ marginTop: 0 }}>Lettrage automatique</h3>
            <p className="muted" style={{ marginTop: 0 }}>
              Propose le rapprochement des mouvements ouverts de ce compte
              quand les montants se compensent, en CDF ou en USD, sans
              convertir une devise dans l’autre. Un écart dans la même devise,
              sous le seuil, peut proposer une écriture d’écart. Rien n’est
              lettré tant que vous ne validez pas.
            </p>
            <div className="actions" style={{ marginBottom: "0.5rem" }}>
              <label
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: "0.35rem",
                }}
              >
                Écart maximal
                <input
                  value={seuilEcart}
                  onChange={(e) => setSeuilEcart(e.target.value)}
                  style={{ width: "4.5rem" }}
                />
              </label>
              <button
                type="button"
                className="btn"
                disabled={busy}
                onClick={() => proposer()}
              >
                Proposer les rapprochements
              </button>
              {canWrite ? (
                <button
                  type="button"
                  className="btn secondary"
                  disabled={
                    busy ||
                    !groupes ||
                    groupes.filter(
                      (g) => g.equilibre && coches.includes(g.code)
                    ).length === 0
                  }
                  onClick={() => valider()}
                >
                  Valider les rapprochements cochés
                </button>
              ) : null}
            </div>
            {erreur ? <p className="error">{erreur}</p> : null}
            {message ? <p className="muted">{message}</p> : null}
            {groupes && groupes.length > 0 ? (
              <table className="table">
                <thead>
                  <tr>
                    <th></th>
                    <th>Code</th>
                    <th>Devise</th>
                    <th>Mouvements</th>
                    <th className="num">Débit</th>
                    <th className="num">Crédit</th>
                    <th>Écart</th>
                  </tr>
                </thead>
                <tbody>
                  {groupes.map((g) => (
                    <tr key={g.code}>
                      <td>
                        {canWrite && g.equilibre ? (
                          <input
                            type="checkbox"
                            checked={coches.includes(g.code)}
                            onChange={() =>
                              setCoches((prev) =>
                                prev.includes(g.code)
                                  ? prev.filter((c) => c !== g.code)
                                  : [...prev, g.code]
                              )
                            }
                          />
                        ) : null}
                      </td>
                      <td>{g.code}</td>
                      <td>{g.devise}</td>
                      <td>
                        {g.ligneIds.map((id) => (
                          <div key={id}>{libelleLigne(id)}</div>
                        ))}
                        {g.ecritureEcart ? (
                          <p className="muted" style={{ margin: "0.35rem 0 0" }}>
                            Écriture d’écart proposée :{" "}
                            {g.ecritureEcart.sens === "charge"
                              ? "charge"
                              : "produit"}{" "}
                            {g.ecritureEcart.compteEcart} pour{" "}
                            {formatMontantDevise(
                              g.ecritureEcart.montant,
                              g.devise
                            )}
                            . Elle ne sera enregistrée que si vous la validez.
                          </p>
                        ) : null}
                        {canWrite && g.ecritureEcart ? (
                          <button
                            type="button"
                            className="btn secondary"
                            disabled={busy}
                            onClick={() => enregistrerEcart(g)}
                          >
                            Enregistrer l’écriture d’écart
                          </button>
                        ) : null}
                      </td>
                      <td className="num">
                        {formatMontantDevise(g.debit, g.devise)}
                      </td>
                      <td className="num">
                        {formatMontantDevise(g.credit, g.devise)}
                      </td>
                      <td>
                        {g.equilibre
                          ? formatMontantDevise(0, g.devise)
                          : formatMontantDevise(Math.abs(g.ecart), g.devise)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : null}
          </div>

          {canWrite && selectionEcart.some((g) => Math.abs(g.ecart) >= 0.005) ? (
            <div className="panel" style={{ marginBottom: "0.75rem" }}>
              <p style={{ marginTop: 0 }}>
                La sélection manuelle ne se compense pas entièrement.
              </p>
              {selectionEcart.map((g) => (
                <div key={`sel-${g.devise}`}>
                  <p>
                    {g.devise} : débit {formatMontantDevise(g.debit, g.devise)},
                    crédit {formatMontantDevise(g.credit, g.devise)}, écart{" "}
                    {formatMontantDevise(Math.abs(g.ecart), g.devise)}.
                  </p>
                  {g.ecritureEcart ? (
                    <button
                      type="button"
                      className="btn secondary"
                      disabled={busy}
                      onClick={() => enregistrerEcart(g)}
                    >
                      Enregistrer l’écriture d’écart {g.devise}
                    </button>
                  ) : (
                    <p className="muted">
                      Écart trop grand pour une écriture d’écart automatique.
                      Le lettrage manuel reste disponible.
                    </p>
                  )}
                </div>
              ))}
            </div>
          ) : null}

          <div className="panel">
            <div className="actions no-print" style={{ marginBottom: "0.75rem" }}>
              <label>
                Mouvements
                <select
                  value={filtreMouvements}
                  onChange={(e) => {
                    setFiltreMouvements(e.target.value);
                    setSelected([]);
                  }}
                >
                  <option value="tous">Tous</option>
                  <option value="ouvert">Non lettrés</option>
                  <option value="lettre">Lettrés</option>
                </select>
              </label>
              <label>
                Rechercher
                <input
                  type="search"
                  value={recherche}
                  onChange={(e) => {
                    setRecherche(e.target.value);
                    setSelected([]);
                  }}
                  placeholder="Pièce, libellé, n° ou lettrage"
                />
              </label>
              <BoutonImprimer label="Imprimer les mouvements" />
              <BoutonCsv
                label="Exporter les mouvements CSV"
                nomFichier="lettrage-mouvements.csv"
                entetes={[
                  "date",
                  "journal",
                  "numero",
                  "piece",
                  "libelle",
                  "debit",
                  "credit",
                  "devise",
                  "lettrage",
                ]}
                lignes={mouvementsVisibles.map((m) => [
                  m.date_ecriture,
                  journalLibelleAvecCode(m.journal_code),
                  m.numero_ecriture,
                  m.piece || "",
                  m.libelle,
                  m.debit,
                  m.credit,
                  normalizeDevise(m.devise),
                  m.lettrage || "",
                ])}
              />
            </div>
            <table className="table">
              <thead>
                <tr>
                  <th></th>
                  <th>Date</th>
                  <th>Journal</th>
                  <th>N°</th>
                  <th>Pièce</th>
                  <th>Libellé</th>
                  <th className="num">Débit</th>
                  <th className="num">Crédit</th>
                  <th>Devise</th>
                  <th>Lettrage</th>
                </tr>
              </thead>
              <tbody>
                {mouvementsVisibles.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="muted">
                      Aucun mouvement sur ce compte.
                    </td>
                  </tr>
                ) : (
                  mouvementsVisibles.map((m) => {
                    const devise = normalizeDevise(m.devise);
                    return (
                      <tr key={m.ligne_id}>
                        <td>
                          {canWrite ? (
                            <input
                              type="checkbox"
                              checked={selected.includes(m.ligne_id)}
                              onChange={() =>
                                setSelected((prev) =>
                                  prev.includes(m.ligne_id)
                                    ? prev.filter((id) => id !== m.ligne_id)
                                    : [...prev, m.ligne_id]
                                )
                              }
                            />
                          ) : null}
                        </td>
                        <td>{m.date_ecriture}</td>
                        <td>{journalLibelleAvecCode(m.journal_code)}</td>
                        <td>{m.numero_ecriture}</td>
                        <td>{m.piece || "—"}</td>
                        <td>{m.libelle}</td>
                        <td className="num">
                          {formatMontantDevise(m.debit, devise)}
                        </td>
                        <td className="num">
                          {formatMontantDevise(m.credit, devise)}
                        </td>
                        <td>{devise}</td>
                        <td>{afficherLettrage(m.lettrage)}</td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
