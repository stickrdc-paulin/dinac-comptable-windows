"use client";

import { FormEvent, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  TIERS_COMPTE_SUGGERE,
  TIERS_TYPE_LABELS,
  TIERS_TYPES,
  type TiersType,
} from "@/lib/tiers";
import { beginSubmit, endSubmit } from "@/lib/submit-guard";
import { formatMontantDevise, normalizeDevise } from "@/lib/currency";
import { libelleJournalAffiche } from "@/lib/saisie-journal";

type Compte = { id: string; numero: string; libelle: string };
type Tiers = {
  id: string;
  code: string;
  nom: string;
  type_tiers: string;
  actif: boolean;
  telephone: string | null;
  email: string | null;
  compte_id: string | null;
  compte_numero: string | null;
  compte_libelle: string | null;
};
type Mouvement = {
  ligne_id: string;
  ecriture_id: string;
  date_ecriture: string;
  journal_code: string;
  numero_ecriture: number;
  libelle: string;
  debit: string;
  credit: string;
  devise?: string;
  lettrage: string | null;
  compte_numero: string;
};

export function AuxiliaireClient({
  comptes,
  tiers,
  selectedId,
  mouvements,
  canWrite,
}: {
  comptes: Compte[];
  tiers: Tiers[];
  selectedId: string;
  mouvements: Mouvement[];
  canWrite: boolean;
}) {
  const router = useRouter();
  const [erreur, setErreur] = useState("");
  const [ok, setOk] = useState("");
  const [busy, setBusy] = useState(false);
  const submitLock = useRef(false);
  const [selectedLignes, setSelectedLignes] = useState<string[]>([]);
  const [codeLettrage, setCodeLettrage] = useState("A");
  const [typeTiers, setTypeTiers] = useState<TiersType>("fournisseur");

  const selected = useMemo(
    () => tiers.find((t) => t.id === selectedId) || null,
    [tiers, selectedId]
  );

  const compteSuggereId = useMemo(() => {
    const numero = TIERS_COMPTE_SUGGERE[typeTiers];
    return comptes.find((c) => c.numero === numero)?.id || "";
  }, [comptes, typeTiers]);

  const totD = mouvements.reduce((s, m) => s + Number(m.debit), 0);
  const totC = mouvements.reduce((s, m) => s + Number(m.credit), 0);

  async function creer(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!beginSubmit(submitLock)) return;
    setErreur("");
    setOk("");
    setBusy(true);
    const form = e.currentTarget;
    try {
      const fd = new FormData(form);
      const res = await fetch("/api/tiers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: fd.get("code"),
          nom: fd.get("nom"),
          typeTiers: fd.get("typeTiers"),
          compteId: fd.get("compteId") || null,
          telephone: fd.get("telephone") || null,
          email: fd.get("email") || null,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErreur(data.erreur || "Création impossible.");
        return;
      }
      setOk(`Tiers ${data.tiers.code} créé.`);
      form.reset();
      router.refresh();
    } finally {
      endSubmit(submitLock, setBusy);
    }
  }

  async function desactiver(id: string) {
    if (!confirm("Désactiver ce tiers ?")) return;
    await fetch(`/api/tiers/${id}`, { method: "DELETE" });
    router.push("/auxiliaire");
    router.refresh();
  }

  async function lettrer(clear = false) {
    setErreur("");
    const res = await fetch("/api/tiers/lettrage", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ligneIds: selectedLignes,
        code: codeLettrage,
        clear,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setErreur(data.erreur || "Lettrage impossible.");
      return;
    }
    setSelectedLignes([]);
    setOk(clear ? "Lettrage retiré." : `Lettré : ${codeLettrage}`);
    router.refresh();
  }

  function toggleLigne(id: string) {
    setSelectedLignes((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  return (
    <>
      {canWrite ? (
        <form className="panel" onSubmit={creer}>
          <h2>Nouveau tiers</h2>
          <div className="grid-form">
            <label>
              Code
              <input name="code" required placeholder="F001" />
            </label>
            <label>
              Nom
              <input name="nom" required />
            </label>
            <label>
              Type
              <select
                name="typeTiers"
                value={typeTiers}
                onChange={(e) => setTypeTiers(e.target.value as TiersType)}
              >
                {TIERS_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {TIERS_TYPE_LABELS[t]}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Compte collectif
              <select
                key={`${typeTiers}-${compteSuggereId}`}
                name="compteId"
                defaultValue={compteSuggereId}
              >
                <option value="">—</option>
                {comptes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.numero} — {c.libelle}
                    {c.numero === TIERS_COMPTE_SUGGERE[typeTiers]
                      ? " (suggéré)"
                      : ""}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Téléphone
              <input name="telephone" />
            </label>
            <label>
              E-mail
              <input name="email" type="email" />
            </label>
          </div>
          <button className="btn" type="submit" disabled={busy}>
            {busy ? "Enregistrement…" : "Enregistrer le tiers"}
          </button>
        </form>
      ) : null}

      {erreur ? <p className="error">{erreur}</p> : null}
      {ok ? <p className="muted">{ok}</p> : null}

      <div className="panel">
        <h2>Liste des tiers</h2>
        <table className="table">
          <thead>
            <tr>
              <th>Code</th>
              <th>Nom</th>
              <th>Type</th>
              <th>Compte collectif</th>
              <th>Actif</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {tiers.map((t) => (
              <tr
                key={t.id}
                className="clickable"
                onClick={() => router.push(`/auxiliaire?tiersId=${t.id}`)}
              >
                <td>
                  <Link
                    href={`/auxiliaire?tiersId=${t.id}`}
                    onClick={(e) => e.stopPropagation()}
                  >
                    {t.code}
                  </Link>
                </td>
                <td>{t.nom}</td>
                <td>
                  {TIERS_TYPE_LABELS[t.type_tiers as TiersType] || t.type_tiers}
                </td>
                <td>
                  {t.compte_numero
                    ? `${t.compte_numero} — ${t.compte_libelle}`
                    : "—"}
                </td>
                <td>{t.actif ? "Oui" : "Non"}</td>
                <td>
                  {canWrite && t.actif ? (
                    <button
                      type="button"
                      className="btn secondary"
                      onClick={(e) => {
                        e.stopPropagation();
                        desactiver(t.id);
                      }}
                    >
                      Désactiver
                    </button>
                  ) : null}
                </td>
              </tr>
            ))}
            {tiers.length === 0 ? (
              <tr>
                <td colSpan={6} className="muted">
                  Aucun tiers.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      {selected ? (
        <div className="panel">
          <h2>
            Mouvements — {selected.code} {selected.nom}
          </h2>
          <p className="page-sub" style={{ marginTop: 0 }}>
            Lignes liées au tiers ou au compte collectif{" "}
            {selected.compte_numero || "—"}. Cochez pour lettrer.
          </p>
          {canWrite ? (
            <div className="actions" style={{ marginBottom: "0.5rem" }}>
              <label style={{ flexDirection: "row", alignItems: "center", gap: "0.35rem" }}>
                Code
                <input
                  value={codeLettrage}
                  onChange={(e) => setCodeLettrage(e.target.value)}
                  style={{ width: "4rem" }}
                />
              </label>
              <button
                type="button"
                className="btn"
                disabled={selectedLignes.length === 0}
                onClick={() => lettrer(false)}
              >
                Lettrer ({selectedLignes.length})
              </button>
              <button
                type="button"
                className="btn secondary"
                disabled={selectedLignes.length === 0}
                onClick={() => lettrer(true)}
              >
                Délettrer
              </button>
            </div>
          ) : null}
          <table className="table">
            <thead>
              <tr>
                <th></th>
                <th>Date</th>
                <th>Jnl</th>
                <th>N°</th>
                <th>Compte</th>
                <th>Libellé</th>
                <th className="num">Débit</th>
                <th className="num">Crédit</th>
                <th>Lettrage</th>
              </tr>
            </thead>
            <tbody>
              {mouvements.map((m) => (
                <tr key={m.ligne_id}>
                  <td>
                    <input
                      type="checkbox"
                      checked={selectedLignes.includes(m.ligne_id)}
                      onChange={() => toggleLigne(m.ligne_id)}
                    />
                  </td>
                  <td>{m.date_ecriture}</td>
                  <td>{libelleJournalAffiche(m.journal_code)}</td>
                  <td>
                    <Link href={`/ecritures/${m.ecriture_id}`}>
                      {m.numero_ecriture}
                    </Link>
                  </td>
                  <td>{m.compte_numero}</td>
                  <td>{m.libelle}</td>
                  <td className="num">
                    {formatMontantDevise(m.debit, normalizeDevise(m.devise))}
                  </td>
                  <td className="num">
                    {formatMontantDevise(m.credit, normalizeDevise(m.devise))}
                  </td>
                  <td>{m.lettrage || "—"}</td>
                </tr>
              ))}
              {mouvements.length === 0 ? (
                <tr>
                  <td colSpan={9} className="muted">
                    Aucun mouvement pour ce tiers.
                  </td>
                </tr>
              ) : null}
            </tbody>
            <tfoot>
              <tr>
                <th colSpan={6}>Totaux</th>
                <th className="num">{formatMontantDevise(totD, "CDF")}</th>
                <th className="num">{formatMontantDevise(totC, "CDF")}</th>
                <th className="num">
                  {formatMontantDevise(totD - totC, "CDF")}
                </th>
              </tr>
            </tfoot>
          </table>
        </div>
      ) : (
        <div className="panel muted">
          Sélectionnez un tiers pour voir les mouvements et le lettrage.
        </div>
      )}
    </>
  );
}
