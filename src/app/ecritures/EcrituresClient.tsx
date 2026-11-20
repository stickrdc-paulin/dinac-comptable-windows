"use client";

import { FormEvent, useMemo, useState } from "react";
import { useRouter } from "next/navigation";

type Compte = { id: string; numero: string; libelle: string };
type Journal = { code: string; libelle: string };
type Ecriture = {
  id: string;
  numero: number;
  date_ecriture: string;
  piece: string | null;
  libelle: string;
  journal: string;
  saisi_par: string;
  total_debit: string;
  total_credit: string;
};

type Ligne = {
  compteId: string;
  debit: string;
  credit: string;
};

export function EcrituresClient({
  comptes,
  journaux,
  ecritures,
  canWrite,
}: {
  comptes: Compte[];
  journaux: Journal[];
  ecritures: Ecriture[];
  canWrite: boolean;
}) {
  const router = useRouter();
  const [lignes, setLignes] = useState<Ligne[]>([
    { compteId: "", debit: "", credit: "" },
    { compteId: "", debit: "", credit: "" },
  ]);
  const [erreur, setErreur] = useState("");
  const [ok, setOk] = useState("");

  const totaux = useMemo(() => {
    const debit = lignes.reduce((s, l) => s + Number(l.debit || 0), 0);
    const credit = lignes.reduce((s, l) => s + Number(l.credit || 0), 0);
    return {
      debit: Math.round(debit * 100) / 100,
      credit: Math.round(credit * 100) / 100,
    };
  }, [lignes]);

  async function soumettre(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErreur("");
    setOk("");
    const fd = new FormData(e.currentTarget);
    const res = await fetch("/api/ecritures", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        journalCode: fd.get("journalCode"),
        dateEcriture: fd.get("dateEcriture"),
        piece: fd.get("piece"),
        libelle: fd.get("libelle"),
        lignes: lignes.map((l) => ({
          compteId: l.compteId,
          debit: Number(l.debit || 0),
          credit: Number(l.credit || 0),
        })),
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setErreur(data.erreur || "Saisie refusée.");
      return;
    }
    setOk(`Écriture n° ${data.ecriture.numero} enregistrée.`);
    setLignes([
      { compteId: "", debit: "", credit: "" },
      { compteId: "", debit: "", credit: "" },
    ]);
    router.refresh();
  }

  return (
    <>
      {canWrite ? (
        <form className="panel" onSubmit={soumettre}>
          <h2 style={{ marginTop: 0, fontSize: "1.05rem" }}>
            Nouvelle écriture (débit = crédit)
          </h2>
          <div className="grid-form">
            <label>
              Journal
              <select name="journalCode" defaultValue="OD">
                {journaux.map((j) => (
                  <option key={j.code} value={j.code}>
                    {j.code} — {j.libelle}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Date
              <input
                name="dateEcriture"
                type="date"
                required
                defaultValue={new Date().toISOString().slice(0, 10)}
              />
            </label>
            <label>
              Pièce
              <input name="piece" placeholder="N° pièce" />
            </label>
            <label>
              Libellé
              <input name="libelle" required />
            </label>
          </div>

          <table className="table">
            <thead>
              <tr>
                <th>Compte</th>
                <th className="num">Débit</th>
                <th className="num">Crédit</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {lignes.map((l, idx) => (
                <tr key={idx}>
                  <td>
                    <select
                      value={l.compteId}
                      onChange={(e) => {
                        const next = [...lignes];
                        next[idx] = { ...l, compteId: e.target.value };
                        setLignes(next);
                      }}
                      required
                    >
                      <option value="">Choisir…</option>
                      {comptes.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.numero} — {c.libelle}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td>
                    <input
                      className="num"
                      inputMode="decimal"
                      value={l.debit}
                      onChange={(e) => {
                        const next = [...lignes];
                        next[idx] = {
                          ...l,
                          debit: e.target.value,
                          credit: e.target.value ? "" : l.credit,
                        };
                        setLignes(next);
                      }}
                    />
                  </td>
                  <td>
                    <input
                      className="num"
                      inputMode="decimal"
                      value={l.credit}
                      onChange={(e) => {
                        const next = [...lignes];
                        next[idx] = {
                          ...l,
                          credit: e.target.value,
                          debit: e.target.value ? "" : l.debit,
                        };
                        setLignes(next);
                      }}
                    />
                  </td>
                  <td>
                    {lignes.length > 2 ? (
                      <button
                        type="button"
                        className="btn secondary"
                        onClick={() =>
                          setLignes(lignes.filter((_, i) => i !== idx))
                        }
                      >
                        Retirer
                      </button>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th>Totaux</th>
                <th className="num">{totaux.debit.toFixed(2)}</th>
                <th className="num">{totaux.credit.toFixed(2)}</th>
                <th>
                  {totaux.debit === totaux.credit && totaux.debit > 0 ? (
                    <span className="badge">Équilibrée</span>
                  ) : (
                    <span className="badge warn">Non équilibrée</span>
                  )}
                </th>
              </tr>
            </tfoot>
          </table>

          <div className="actions" style={{ marginTop: "0.75rem" }}>
            <button
              type="button"
              className="btn secondary"
              onClick={() =>
                setLignes([
                  ...lignes,
                  { compteId: "", debit: "", credit: "" },
                ])
              }
            >
              Ajouter une ligne
            </button>
            <button className="btn" type="submit">
              Enregistrer
            </button>
          </div>
        </form>
      ) : (
        <div className="panel muted">Consultation seule.</div>
      )}

      {erreur ? <p className="error">{erreur}</p> : null}
      {ok ? <p className="muted">{ok}</p> : null}

      <div className="panel">
        <h2 style={{ marginTop: 0, fontSize: "1.05rem" }}>
          Dernières écritures
        </h2>
        <table className="table">
          <thead>
            <tr>
              <th>Date</th>
              <th>Journal</th>
              <th>N°</th>
              <th>Libellé</th>
              <th className="num">Débit</th>
              <th className="num">Crédit</th>
              <th>Saisi par</th>
            </tr>
          </thead>
          <tbody>
            {ecritures.map((e) => (
              <tr key={e.id}>
                <td>{e.date_ecriture}</td>
                <td>{e.journal}</td>
                <td>{e.numero}</td>
                <td>{e.libelle}</td>
                <td className="num">{e.total_debit}</td>
                <td className="num">{e.total_credit}</td>
                <td>{e.saisi_par}</td>
              </tr>
            ))}
            {ecritures.length === 0 ? (
              <tr>
                <td colSpan={7} className="muted">
                  Aucune écriture pour le moment.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </>
  );
}
