"use client";

import { FormEvent, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { formatMontantDevise, normalizeDevise } from "@/lib/currency";
import { journalLibelleAvecCode } from "@/lib/saisie-journal";
import { ThTri, useTriTableau } from "@/components/TriTableau";
import { BoutonCsv } from "@/components/BoutonCsv";
import { montantDeviseTri } from "@/lib/tri-tableau";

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
  devise?: string | null;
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
  const [propositions, setPropositions] = useState<
    { releveId: string; ligneId: string; montant: number; jours: number; devise: string }[]
  >([]);
  const [recherchePointage, setRecherchePointage] = useState("");

  const nonPointees = lignes.filter((l) => !l.pointe);
  const pointees = lignes.filter((l) => l.pointe);
  const lignesPointage = [...nonPointees, ...pointees];
  const lignesPointageFiltrees = useMemo(() => {
    const q = recherchePointage.trim().toLowerCase();
    if (!q) return lignesPointage;
    return lignesPointage.filter((l) =>
      [
        l.date_ecriture,
        journalLibelleAvecCode(l.journal_code),
        String(l.numero_ecriture),
        l.libelle,
        l.devise || "",
        l.pointe ? "oui" : "non",
      ]
        .join(" ")
        .toLowerCase()
        .includes(q)
    );
  }, [lignesPointage, recherchePointage]);
  const triComptes = useTriTableau(
    comptesBanque,
    (b, cle) => {
      switch (cle) {
        case "code":
          return b.code;
        case "libelle":
          return b.libelle;
        case "compte":
          return b.compte_numero || "";
        case "iban":
          return b.iban || "";
        default:
          return "";
      }
    }
  );
  const triPointage = useTriTableau(
    lignesPointageFiltrees,
    (l, cle) => {
      switch (cle) {
        case "date":
          return l.date_ecriture;
        case "journal":
          return journalLibelleAvecCode(l.journal_code);
        case "numero":
          return l.numero_ecriture;
        case "libelle":
          return l.libelle;
        case "debit":
          return montantDeviseTri(l.debit, l.devise);
        case "credit":
          return montantDeviseTri(l.credit, l.devise);
        case "pointe":
          return l.pointe;
        default:
          return "";
      }
    },
    {
      date: "date",
      numero: "nombre",
      debit: "nombre",
      credit: "nombre",
    }
  );
  const triReleves = useTriTableau(
    releves,
    (r, cle) => {
      switch (cle) {
        case "date":
          return r.date_operation;
        case "libelle":
          return r.libelle;
        case "montant":
          return Number(r.montant || 0);
        case "devise":
          return r.devise || "";
        default:
          return "";
      }
    },
    { date: "date", montant: "nombre" }
  );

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

  async function proposerAuto() {
    setErreur("");
    setMsg("");
    if (!selectedBanqueId) {
      setErreur("Choisissez un compte bancaire.");
      return;
    }
    const res = await fetch(
      `/api/banque/rapprochement-auto?compte=${encodeURIComponent(selectedBanqueId)}`
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setErreur(data.erreur || "Proposition impossible.");
      return;
    }
    const liste = Array.isArray(data.propositions) ? data.propositions : [];
    setPropositions(liste);
    setMsg(
      liste.length === 0
        ? "Aucun rapprochement automatique proposé. Rien n’est pointé."
        : `${liste.length} rapprochement(s) proposé(s). Rien n’est pointé tant que vous ne validez pas.`
    );
  }

  async function pointerPropositions() {
    setErreur("");
    const res = await fetch("/api/banque/rapprochement-auto", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ compte: selectedBanqueId, propositions }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setErreur(data.erreur || "Pointage automatique impossible.");
      return;
    }
    setPropositions([]);
    setMsg(`${data.pointees || 0} rapprochement(s) pointé(s).`);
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
        const deviseBrute = String(parts[3] || "").trim().toUpperCase();
        return {
          dateOperation: (parts[0] || "").trim(),
          libelle: (parts[1] || "").trim(),
          montant: Number(String(parts[2] || "0").replace(",", ".")),
          devise: deviseBrute === "USD" || deviseBrute === "CDF" ? deviseBrute : undefined,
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
              <ThTri cle="code" tri={triComptes.tri} onTri={triComptes.changerTri}>
                Code
              </ThTri>
              <ThTri
                cle="libelle"
                tri={triComptes.tri}
                onTri={triComptes.changerTri}
              >
                Libellé
              </ThTri>
              <ThTri
                cle="compte"
                tri={triComptes.tri}
                onTri={triComptes.changerTri}
              >
                Compte
              </ThTri>
              <ThTri cle="iban" tri={triComptes.tri} onTri={triComptes.changerTri}>
                IBAN
              </ThTri>
            </tr>
          </thead>
          <tbody>
            {triComptes.lignesTriees.map((b) => (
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
            <div className="actions" style={{ marginBottom: "0.5rem" }}>
              <button type="button" className="btn secondary" onClick={() => void proposerAuto()}>
                Proposer le rapprochement automatique
              </button>
              {canWrite ? (
                <button
                  type="button"
                  className="btn"
                  disabled={propositions.length === 0}
                  onClick={() => void pointerPropositions()}
                >
                  Pointer les rapprochements proposés ({propositions.length})
                </button>
              ) : null}
            </div>
            {propositions.length > 0 ? (
              <p className="muted">
                {propositions.length} paire(s) relevé / écriture, même montant,
                dates à {Math.max(...propositions.map((p) => p.jours))} jour(s)
                près. CDF et USD restent séparés.
              </p>
            ) : null}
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
            <p className="no-print">
              <label>
                Rechercher{" "}
                <input
                  value={recherchePointage}
                  onChange={(e) => setRecherchePointage(e.target.value)}
                  placeholder="Date, journal, n°, libellé ou pointage"
                />
              </label>{" "}
              <BoutonCsv
                label="Exporter le rapprochement CSV"
                nomFichier="rapprochement-bancaire.csv"
                entetes={["date", "journal", "numero", "libelle", "debit", "credit", "devise", "pointe"]}
                lignes={triPointage.lignesTriees.map((l) => [
                  l.date_ecriture,
                  journalLibelleAvecCode(l.journal_code),
                  l.numero_ecriture,
                  l.libelle,
                  formatMontantDevise(l.debit, normalizeDevise(l.devise)),
                  formatMontantDevise(l.credit, normalizeDevise(l.devise)),
                  normalizeDevise(l.devise),
                  l.pointe ? "Oui" : "Non",
                ])}
              />
            </p>
            <table className="table">
              <thead>
                <tr>
                  <th></th>
                  <ThTri
                    cle="date"
                    tri={triPointage.tri}
                    onTri={triPointage.changerTri}
                  >
                    Date
                  </ThTri>
                  <ThTri
                    cle="journal"
                    tri={triPointage.tri}
                    onTri={triPointage.changerTri}
                  >
                    Jnl
                  </ThTri>
                  <ThTri
                    cle="numero"
                    tri={triPointage.tri}
                    onTri={triPointage.changerTri}
                  >
                    N°
                  </ThTri>
                  <ThTri
                    cle="libelle"
                    tri={triPointage.tri}
                    onTri={triPointage.changerTri}
                  >
                    Libellé
                  </ThTri>
                  <ThTri
                    cle="debit"
                    tri={triPointage.tri}
                    onTri={triPointage.changerTri}
                    className="num"
                  >
                    Débit
                  </ThTri>
                  <ThTri
                    cle="credit"
                    tri={triPointage.tri}
                    onTri={triPointage.changerTri}
                    className="num"
                  >
                    Crédit
                  </ThTri>
                  <ThTri
                    cle="pointe"
                    tri={triPointage.tri}
                    onTri={triPointage.changerTri}
                  >
                    Pointé
                  </ThTri>
                </tr>
              </thead>
              <tbody>
                {triPointage.lignesTriees.map((l) => (
                  <tr key={l.ligne_id}>
                    <td>
                      <input
                        type="checkbox"
                        checked={selected.includes(l.ligne_id)}
                        onChange={() => toggle(l.ligne_id)}
                      />
                    </td>
                    <td>{l.date_ecriture}</td>
                    <td>{journalLibelleAvecCode(l.journal_code)}</td>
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
                {lignesPointageFiltrees.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="muted">
                      {lignes.length === 0
                        ? "Aucune écriture sur ce compte."
                        : "Aucune écriture pour cette recherche."}
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>

          <div className="panel">
            <h2>Import relevé (CSV)</h2>
            <p className="page-sub" style={{ marginTop: 0 }}>
              Une ligne = <code>date;libellé;montant;devise</code> (montant positif =
              crédit banque). La devise CDF ou USD est facultative : sans elle,
              le rapprochement automatique n’est proposé que si une seule devise
              est possible.
            </p>
            {canWrite ? (
              <>
                <textarea
                  rows={5}
                  value={csvText}
                  onChange={(e) => setCsvText(e.target.value)}
                  placeholder={"2026-11-15;Virement reçu;250000;CDF\n2026-11-16;Frais;-1500;USD"}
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
                  <ThTri
                    cle="date"
                    tri={triReleves.tri}
                    onTri={triReleves.changerTri}
                  >
                    Date
                  </ThTri>
                  <ThTri
                    cle="libelle"
                    tri={triReleves.tri}
                    onTri={triReleves.changerTri}
                  >
                    Libellé
                  </ThTri>
                  <ThTri
                    cle="montant"
                    tri={triReleves.tri}
                    onTri={triReleves.changerTri}
                    className="num"
                  >
                    Montant
                  </ThTri>
                  <ThTri
                    cle="devise"
                    tri={triReleves.tri}
                    onTri={triReleves.changerTri}
                  >
                    Devise
                  </ThTri>
                </tr>
              </thead>
              <tbody>
                {triReleves.lignesTriees.map((r) => (
                  <tr key={r.id}>
                    <td>{r.date_operation}</td>
                    <td>{r.libelle}</td>
                    <td className="num">
                      {formatMontantDevise(r.montant, r.devise || "CDF")}
                    </td>
                    <td>{r.devise || "—"}</td>
                  </tr>
                ))}
                {releves.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="muted">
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
