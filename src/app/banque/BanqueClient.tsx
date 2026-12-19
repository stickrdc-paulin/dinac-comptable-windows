"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { formatMontantDevise, normalizeDevise } from "@/lib/currency";
import { libelleJournalAffiche } from "@/lib/saisie-journal";

type CompteBanque = {
  id: string;
  code: string;
  libelle: string;
  iban: string | null;
  compte_id: string | null;
  compte_numero: string | null;
  compte_libelle: string | null;
};
type Compte = { id: string; numero: string; libelle: string };
type LigneCompta = {
  ligne_id: string;
  ecriture_id: string;
  date_ecriture: string;
  journal_code: string;
  numero_ecriture: number;
  libelle: string;
  debit: string;
  credit: string;
  devise?: string;
  pointe: boolean;
};
type Releve = {
  id: string;
  date_operation: string;
  libelle: string;
  montant: string;
  pointe: boolean;
};

export function BanqueClient({
  comptesBanque,
  comptesCompta,
  selectedBanqueId,
  lignes,
  releves,
  canWrite,
}: {
  comptesBanque: CompteBanque[];
  comptesCompta: Compte[];
  selectedBanqueId: string;
  lignes: LigneCompta[];
  releves: Releve[];
  canWrite: boolean;
}) {
  const router = useRouter();
  const [selected, setSelected] = useState<string[]>([]);
  const [csvText, setCsvText] = useState("");
  const [msg, setMsg] = useState("");
  const [erreur, setErreur] = useState("");

  const nonPointees = lignes.filter((l) => !l.pointe);
  const pointees = lignes.filter((l) => l.pointe);

  async function creerCompte(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErreur("");
    const fd = new FormData(e.currentTarget);
    const res = await fetch("/api/banque/comptes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        code: fd.get("code"),
        libelle: fd.get("libelle"),
        compteId: fd.get("compteId") || null,
        iban: fd.get("iban") || null,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setErreur(data.erreur || "Création impossible.");
      return;
    }
    e.currentTarget.reset();
    router.refresh();
  }

  async function pointer(pointe: boolean) {
    setErreur("");
    const res = await fetch("/api/banque/pointage", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ligneIds: selected, pointe }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setErreur(data.erreur || "Pointage impossible.");
      return;
    }
    setSelected([]);
    setMsg(pointe ? "Lignes pointées." : "Pointage retiré.");
    router.refresh();
  }

  async function importerReleve() {
    setErreur("");
    setMsg("");
    if (!selectedBanqueId) {
      setErreur("Choisissez un compte bancaire.");
      return;
    }
    const lignesImport = csvText
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const parts = line.split(/[;,\t]/);
        return {
          dateOperation: (parts[0] || "").trim(),
          libelle: (parts[1] || "").trim(),
          montant: Number(String(parts[2] || "0").replace(",", ".")),
        };
      })
      .filter((l) => l.dateOperation && l.libelle && !Number.isNaN(l.montant));

    const res = await fetch("/api/banque/releves", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        compteBancaireId: selectedBanqueId,
        lignes: lignesImport,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setErreur(data.erreur || "Import impossible.");
      return;
    }
    setCsvText("");
    setMsg(`${data.inserted} ligne(s) de relevé importée(s).`);
    router.refresh();
  }

  function toggle(id: string) {
    setSelected((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  return (
    <>
      {canWrite ? (
        <form className="panel" onSubmit={creerCompte}>
          <h2>Compte bancaire</h2>
          <div className="grid-form">
            <label>
              Code
              <input name="code" required placeholder="BQ01" />
            </label>
            <label>
              Libellé
              <input name="libelle" required />
            </label>
            <label>
              Compte comptable
              <select name="compteId" defaultValue="">
                <option value="">—</option>
                {comptesCompta.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.numero} — {c.libelle}
                  </option>
                ))}
              </select>
            </label>
            <label>
              IBAN
              <input name="iban" />
            </label>
          </div>
          <button className="btn" type="submit">
            Ajouter
          </button>
        </form>
      ) : null}

      <div className="panel">
        <h2>Comptes bancaires</h2>
        <table className="table">
          <thead>
            <tr>
              <th>Code</th>
              <th>Libellé</th>
              <th>Compte</th>
              <th>IBAN</th>
            </tr>
          </thead>
          <tbody>
            {comptesBanque.map((b) => (
              <tr
                key={b.id}
                className="clickable"
                onClick={() => router.push(`/banque?compte=${b.id}`)}
              >
                <td>
                  <Link href={`/banque?compte=${b.id}`}>{b.code}</Link>
                </td>
                <td>{b.libelle}</td>
                <td>
                  {b.compte_numero
                    ? `${b.compte_numero} — ${b.compte_libelle}`
                    : "—"}
                </td>
                <td>{b.iban || "—"}</td>
              </tr>
            ))}
            {comptesBanque.length === 0 ? (
              <tr>
                <td colSpan={4} className="muted">
                  Aucun compte bancaire.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      {erreur ? <p className="error">{erreur}</p> : null}
      {msg ? <p className="muted">{msg}</p> : null}

      {selectedBanqueId ? (
        <>
          <div className="panel">
            <h2>Écritures à pointer</h2>
            <p className="page-sub" style={{ marginTop: 0 }}>
              Mouvements du compte comptable lié — cochez puis pointez (comme un
              rapprochement manuel).
            </p>
            {canWrite ? (
              <div className="actions" style={{ marginBottom: "0.5rem" }}>
                <button
                  type="button"
                  className="btn"
                  disabled={selected.length === 0}
                  onClick={() => pointer(true)}
                >
                  Pointer ({selected.length})
                </button>
                <button
                  type="button"
                  className="btn secondary"
                  disabled={selected.length === 0}
                  onClick={() => pointer(false)}
                >
                  Dépointer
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
                  <th>Libellé</th>
                  <th className="num">Débit</th>
                  <th className="num">Crédit</th>
                  <th>Pointé</th>
                </tr>
              </thead>
              <tbody>
                {[...nonPointees, ...pointees].map((l) => (
                  <tr key={l.ligne_id}>
                    <td>
                      <input
                        type="checkbox"
                        checked={selected.includes(l.ligne_id)}
                        onChange={() => toggle(l.ligne_id)}
                      />
                    </td>
                    <td>{l.date_ecriture}</td>
                    <td>{libelleJournalAffiche(l.journal_code)}</td>
                    <td>
                      <Link href={`/ecritures/${l.ecriture_id}`}>
                        {l.numero_ecriture}
                      </Link>
                    </td>
                    <td>{l.libelle}</td>
                    <td className="num">
                      {formatMontantDevise(
                        l.debit,
                        normalizeDevise(l.devise)
                      )}
                    </td>
                    <td className="num">
                      {formatMontantDevise(
                        l.credit,
                        normalizeDevise(l.devise)
                      )}
                    </td>
                    <td>
                      {l.pointe ? (
                        <span className="badge ok">Oui</span>
                      ) : (
                        <span className="badge warn">Non</span>
                      )}
                    </td>
                  </tr>
                ))}
                {lignes.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="muted">
                      Aucune écriture sur ce compte.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>

          <div className="panel">
            <h2>Import relevé (CSV)</h2>
            <p className="page-sub" style={{ marginTop: 0 }}>
              Une ligne = <code>date;libellé;montant</code> (montant positif =
              crédit banque).
            </p>
            {canWrite ? (
              <>
                <textarea
                  rows={5}
                  value={csvText}
                  onChange={(e) => setCsvText(e.target.value)}
                  placeholder={"2026-11-15;Virement reçu;250000\n2026-11-16;Frais;-1500"}
                  style={{ width: "100%", fontFamily: "var(--mono)" }}
                />
                <div className="actions" style={{ marginTop: "0.5rem" }}>
                  <button type="button" className="btn" onClick={importerReleve}>
                    Importer
                  </button>
                </div>
              </>
            ) : (
              <p className="muted">Consultation seule.</p>
            )}
            <table className="table" style={{ marginTop: "0.75rem" }}>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Libellé</th>
                  <th className="num">Montant</th>
                </tr>
              </thead>
              <tbody>
                {releves.map((r) => (
                  <tr key={r.id}>
                    <td>{r.date_operation}</td>
                    <td>{r.libelle}</td>
                    <td className="num">
                      {formatMontantDevise(r.montant, "CDF")}
                    </td>
                  </tr>
                ))}
                {releves.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="muted">
                      Aucun relevé importé.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </>
      ) : (
        <div className="panel muted">
          Sélectionnez un compte bancaire pour le rapprochement.
        </div>
      )}
    </>
  );
}
