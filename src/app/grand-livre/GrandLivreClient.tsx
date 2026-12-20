"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { BoutonImprimer } from "@/components/BoutonImprimer";
import { ThTri, useTriTableau } from "@/components/TriTableau";
import { formatMontantDevise, normalizeDevise } from "@/lib/currency";
import { journalLibelleAvecCode } from "@/lib/saisie-journal";
import { montantDeviseTri } from "@/lib/tri-tableau";

type Compte = { id: string; numero: string; libelle: string };
type AxeOpt = { id: string; code: string; libelle: string };
type Mouvement = {
  compte_id: string;
  numero: string;
  compte_libelle: string;
  date_ecriture: string;
  piece: string | null;
  ecriture_libelle: string;
  debit: string;
  credit: string;
  devise?: string;
  lettrage?: string | null;
  journal_code: string;
  numero_ecriture: number;
  ecriture_id: string;
};

export function GrandLivreClient({
  comptes,
  compteId,
  dateDebut,
  dateFin,
  axeProjetId,
  axeFondsId,
  axeBailleurId,
  projets,
  fonds,
  bailleurs,
  mouvements,
  filtreLettrage,
}: {
  comptes: Compte[];
  compteId: string;
  dateDebut: string;
  dateFin: string;
  axeProjetId: string;
  axeFondsId: string;
  axeBailleurId: string;
  projets: AxeOpt[];
  fonds: AxeOpt[];
  bailleurs: AxeOpt[];
  mouvements: Mouvement[];
  filtreLettrage: string;
}) {
  const router = useRouter();

  const soldesParCompte = new Map<string, number>();
  const rowsAvecSolde = mouvements.map((m) => {
    const devise = normalizeDevise(m.devise);
    const cle = `${m.compte_id}|${devise}`;
    const prev = soldesParCompte.get(cle) || 0;
    const solde =
      Math.round((prev + Number(m.debit) - Number(m.credit)) * 100) / 100;
    soldesParCompte.set(cle, solde);
    return { ...m, devise, solde };
  });
  const rows = rowsAvecSolde.filter((m) => {
    const code = String(m.lettrage || "").trim();
    if (filtreLettrage === "ouvert") return !code;
    if (filtreLettrage === "lettre") return Boolean(code);
    return true;
  });
  const tri = useTriTableau(
    rows,
    (m, cle) => {
      switch (cle) {
        case "date":
          return m.date_ecriture;
        case "compte":
          return `${m.numero} ${m.compte_libelle}`;
        case "journal":
          return journalLibelleAvecCode(m.journal_code);
        case "numero":
          return m.numero_ecriture;
        case "piece":
          return m.piece || "";
        case "lettrage":
          return m.lettrage || "";
        case "libelle":
          return m.ecriture_libelle;
        case "debit":
          return montantDeviseTri(m.debit, m.devise);
        case "credit":
          return montantDeviseTri(m.credit, m.devise);
        case "solde":
          return montantDeviseTri(m.solde, m.devise);
        default:
          return "";
      }
    },
    {
      date: "date",
      numero: "nombre",
      debit: "nombre",
      credit: "nombre",
      solde: "nombre",
    }
  );

  function apply(form: HTMLFormElement) {
    const fd = new FormData(form);
    const q = new URLSearchParams();
    const c = String(fd.get("compteId") || "");
    const d = String(fd.get("dateDebut") || "");
    const f = String(fd.get("dateFin") || "");
    const projet = String(fd.get("projet") || "");
    const fondsId = String(fd.get("fonds") || "");
    const bailleur = String(fd.get("bailleur") || "");
    const lettrage = String(fd.get("lettrage") || "");
    if (c) q.set("compteId", c);
    if (lettrage) q.set("lettrage", lettrage);
    if (d) q.set("debut", d);
    if (f) q.set("fin", f);
    if (projet) q.set("projet", projet);
    if (fondsId) q.set("fonds", fondsId);
    if (bailleur) q.set("bailleur", bailleur);
    router.push(`/grand-livre?${q.toString()}`);
  }

  return (
    <>
      <div className="panel">
        <form
          className="filters"
          onSubmit={(e) => {
            e.preventDefault();
            apply(e.currentTarget);
          }}
        >
          <label>
            Compte
            <select name="compteId" defaultValue={compteId}>
              <option value="">Tous les comptes</option>
              {comptes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.numero} — {c.libelle}
                </option>
              ))}
            </select>
          </label>
          <label>
            Date début
            <input type="date" name="dateDebut" defaultValue={dateDebut} />
          </label>
          <label>
            Date fin
            <input type="date" name="dateFin" defaultValue={dateFin} />
          </label>
          <label>
            Projet
            <select name="projet" defaultValue={axeProjetId}>
              <option value="">Tous les projets</option>
              {projets.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.code} — {a.libelle}
                </option>
              ))}
            </select>
          </label>
          <label>
            Fonds
            <select name="fonds" defaultValue={axeFondsId}>
              <option value="">Tous les fonds</option>
              {fonds.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.code} — {a.libelle}
                </option>
              ))}
            </select>
          </label>
          <label>
            Bailleur
            <select name="bailleur" defaultValue={axeBailleurId}>
              <option value="">Tous les bailleurs</option>
              {bailleurs.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.code} — {a.libelle}
                </option>
              ))}
            </select>
          </label>
          <label>
            Lettrage
            <select name="lettrage" defaultValue={filtreLettrage}>
              <option value="">Tous</option>
              <option value="ouvert">Non lettrés</option>
              <option value="lettre">Lettrés</option>
            </select>
          </label>
          <button className="btn" type="submit">
            Afficher
          </button>
          <BoutonImprimer label="Imprimer le grand livre" />
          {compteId ? (
            <Link className="btn secondary" href={`/lettrage-comptes?compteId=${compteId}`}>
              Lettrer ce compte
            </Link>
          ) : null}
        </form>
      </div>
      <div className="panel">
        <table className="table">
          <thead>
            <tr>
              <ThTri cle="date" tri={tri.tri} onTri={tri.changerTri}>
                Date
              </ThTri>
              <ThTri cle="compte" tri={tri.tri} onTri={tri.changerTri}>
                Compte
              </ThTri>
              <ThTri cle="journal" tri={tri.tri} onTri={tri.changerTri}>
                Journal
              </ThTri>
              <ThTri cle="numero" tri={tri.tri} onTri={tri.changerTri}>
                N°
              </ThTri>
              <ThTri cle="piece" tri={tri.tri} onTri={tri.changerTri}>
                Pièce
              </ThTri>
              <ThTri cle="libelle" tri={tri.tri} onTri={tri.changerTri}>
                Libellé
              </ThTri>
              <ThTri cle="lettrage" tri={tri.tri} onTri={tri.changerTri}>
                Lettrage
              </ThTri>
              <ThTri cle="debit" tri={tri.tri} onTri={tri.changerTri} className="num">
                Débit
              </ThTri>
              <ThTri cle="credit" tri={tri.tri} onTri={tri.changerTri} className="num">
                Crédit
              </ThTri>
              <ThTri cle="solde" tri={tri.tri} onTri={tri.changerTri} className="num">
                Solde cumulé
              </ThTri>
            </tr>
          </thead>
          <tbody>
            {tri.lignesTriees.map((m, i) => (
              <tr
                key={`${m.ecriture_id}-${i}`}
                className="clickable"
                onClick={() => router.push(`/ecritures/${m.ecriture_id}`)}
              >
                <td>{m.date_ecriture}</td>
                <td>
                  {m.numero} — {m.compte_libelle}
                </td>
                <td>{journalLibelleAvecCode(m.journal_code)}</td>
                <td>{m.numero_ecriture}</td>
                <td>{m.piece || "—"}</td>
                <td>
                  <Link
                    href={`/ecritures/${m.ecriture_id}`}
                    onClick={(ev) => ev.stopPropagation()}
                  >
                    {m.ecriture_libelle}
                  </Link>
                </td>
                <td>{m.lettrage || "—"}</td>
                <td className="num">
                  {formatMontantDevise(m.debit, m.devise)}
                </td>
                <td className="num">
                  {formatMontantDevise(m.credit, m.devise)}
                </td>
                <td className="num">
                  {formatMontantDevise(m.solde, m.devise)}
                </td>
              </tr>
            ))}
            {rows.length === 0 ? (
              <tr>
                <td colSpan={10} className="muted">
                  Aucun mouvement sur la période.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </>
  );
}
