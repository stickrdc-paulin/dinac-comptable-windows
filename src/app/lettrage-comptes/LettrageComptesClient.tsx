"use client";

import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { formatMontantDevise, normalizeDevise } from "@/lib/currency";
import { journalLibelleAvecCode } from "@/lib/saisie-journal";
import { beginSubmit, endSubmit } from "@/lib/submit-guard";
import {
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
  const compte = comptes.find((c) => c.id === compteId);
  const ouverts = useMemo(
    () => mouvements.filter((m) => !String(m.lettrage || "").trim()).length,
    [mouvements]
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
              rapprochements, sans rien enregistrer.
            </p>
          )}

          <div
            className="panel"
            style={{ marginBottom: "0.75rem", padding: "0.75rem" }}
            data-testid="lettrage-comptes-auto"
          >
            <h3 style={{ marginTop: 0 }}>Lettrage automatique</h3>
            <p className="muted" style={{ marginTop: 0 }}>
              Propose le rapprochement des mouvements ouverts de ce compte
              quand les montants se compensent, en CDF ou en USD, sans
              convertir une devise dans l’autre. Rien n’est lettré tant que
              vous ne validez pas.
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
                        {canWrite ? (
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

          <div className="panel">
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
                {mouvements.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="muted">
                      Aucun mouvement sur ce compte.
                    </td>
                  </tr>
                ) : (
                  mouvements.map((m) => {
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
                        <td>{m.lettrage || "—"}</td>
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
