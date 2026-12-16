"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";

type Compte = { id: string; numero: string; libelle: string };
type Mouvement = {
  compte_id: string;
  numero: string;
  compte_libelle: string;
  date_ecriture: string;
  piece: string | null;
  ecriture_libelle: string;
  debit: string;
  credit: string;
  journal_code: string;
  numero_ecriture: number;
  ecriture_id: string;
};

type CompteGroupe = {
  compteId: string;
  numero: string;
  libelle: string;
  soldeOuverture: number;
  mouvements: Array<Mouvement & { soldeApres: number }>;
  totalDebit: number;
  totalCredit: number;
  soldeCloture: number;
};

function formatMontant(value: number) {
  return value.toLocaleString("fr-FR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function round2(n: number) {
  return Math.round(n * 100) / 100;
}

function libelleSolde(solde: number) {
  if (Math.abs(solde) < 0.005) return "nul";
  return solde > 0 ? "débiteur" : "créditeur";
}

function grouperParCompte(
  mouvements: Mouvement[],
  soldesOuverture: Record<string, number>,
  compteFiltre?: Compte | null
): CompteGroupe[] {
  const order: string[] = [];
  const map = new Map<
    string,
    {
      compteId: string;
      numero: string;
      libelle: string;
      mouvements: Mouvement[];
    }
  >();

  for (const m of mouvements) {
    let g = map.get(m.compte_id);
    if (!g) {
      g = {
        compteId: m.compte_id,
        numero: m.numero,
        libelle: m.compte_libelle,
        mouvements: [],
      };
      map.set(m.compte_id, g);
      order.push(m.compte_id);
    }
    g.mouvements.push(m);
  }

  // Compte filtré : afficher même sans mouvement (solde d'ouverture seul)
  if (compteFiltre && !map.has(compteFiltre.id)) {
    map.set(compteFiltre.id, {
      compteId: compteFiltre.id,
      numero: compteFiltre.numero,
      libelle: compteFiltre.libelle,
      mouvements: [],
    });
    order.push(compteFiltre.id);
  }

  return order.map((id) => {
    const g = map.get(id)!;
    const soldeOuverture = round2(soldesOuverture[id] ?? 0);
    let solde = soldeOuverture;
    let totalDebit = 0;
    let totalCredit = 0;
    const lignes = g.mouvements.map((m) => {
      const d = Number(m.debit) || 0;
      const c = Number(m.credit) || 0;
      totalDebit += d;
      totalCredit += c;
      solde = round2(solde + d - c);
      return { ...m, soldeApres: solde };
    });
    return {
      compteId: g.compteId,
      numero: g.numero,
      libelle: g.libelle,
      soldeOuverture,
      mouvements: lignes,
      totalDebit: round2(totalDebit),
      totalCredit: round2(totalCredit),
      soldeCloture: solde,
    };
  });
}

export function GrandLivreClient({
  comptes,
  compteId,
  dateDebut,
  dateFin,
  mouvements,
  soldesOuverture,
}: {
  comptes: Compte[];
  compteId: string;
  dateDebut: string;
  dateFin: string;
  mouvements: Mouvement[];
  soldesOuverture: Record<string, number>;
}) {
  const router = useRouter();
  const compteFiltre = comptes.find((c) => c.id === compteId) || null;
  const groupes = grouperParCompte(mouvements, soldesOuverture, compteFiltre);

  function apply(form: HTMLFormElement) {
    const fd = new FormData(form);
    const q = new URLSearchParams();
    const c = String(fd.get("compteId") || "");
    const d = String(fd.get("dateDebut") || "");
    const f = String(fd.get("dateFin") || "");
    if (c) q.set("compteId", c);
    if (d) q.set("debut", d);
    if (f) q.set("fin", f);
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
              <option value="">Tous les comptes (avec mouvement)</option>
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
          <button className="btn" type="submit">
            Afficher
          </button>
        </form>
      </div>

      {compteFiltre ? (
        <p className="muted gl-filtre-hint">
          Compte sélectionné : {compteFiltre.numero} — {compteFiltre.libelle}
        </p>
      ) : null}

      {groupes.length === 0 ? (
        <div className="panel muted">Aucun mouvement sur la période.</div>
      ) : (
        groupes.map((g) => (
          <section key={g.compteId} className="panel gl-compte">
            <header className="gl-compte-head">
              <div>
                <h2 className="gl-compte-titre">
                  {g.numero} — {g.libelle}
                </h2>
                <p className="gl-compte-meta muted">
                  Solde d&apos;ouverture :{" "}
                  <strong>{formatMontant(Math.abs(g.soldeOuverture))}</strong>{" "}
                  ({libelleSolde(g.soldeOuverture)})
                  {" · "}
                  Solde de clôture :{" "}
                  <strong>{formatMontant(Math.abs(g.soldeCloture))}</strong>{" "}
                  ({libelleSolde(g.soldeCloture)})
                </p>
              </div>
            </header>

            <div className="gl-table-wrap">
              <table className="table gl-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Journal</th>
                    <th>N°</th>
                    <th>Pièce</th>
                    <th>Libellé</th>
                    <th>Sens</th>
                    <th className="num">Montant</th>
                    <th className="num">Solde après mouvement</th>
                  </tr>
                </thead>
                <tbody>
                  <tr className="gl-row-ouverture">
                    <td colSpan={6} className="muted">
                      Solde d&apos;ouverture
                      {dateDebut ? ` au ${dateDebut}` : ""}
                    </td>
                    <td className="num muted">—</td>
                    <td className="num">
                      {formatMontant(Math.abs(g.soldeOuverture))}
                      <span className="gl-mvt-sens">
                        {" "}
                        {libelleSolde(g.soldeOuverture)}
                      </span>
                    </td>
                  </tr>
                  {g.mouvements.map((m, i) => {
                    const debit = Number(m.debit) || 0;
                    const credit = Number(m.credit) || 0;
                    const estDebit = debit > 0.004;
                    const montant = estDebit ? debit : credit;
                    return (
                      <tr
                        key={`${m.ecriture_id}-${i}`}
                        className="clickable"
                        onClick={() =>
                          router.push(`/ecritures/${m.ecriture_id}`)
                        }
                      >
                        <td>{m.date_ecriture}</td>
                        <td>{m.journal_code}</td>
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
                        <td>
                          <span
                            className={
                              estDebit ? "gl-sens-debit" : "gl-sens-credit"
                            }
                          >
                            {estDebit ? "Débit" : "Crédit"}
                          </span>
                          <div className="gl-mvt-sens">
                            {estDebit ? "au débit" : "au crédit"}
                          </div>
                        </td>
                        <td className="num">{formatMontant(montant)}</td>
                        <td className="num">
                          {formatMontant(Math.abs(m.soldeApres))}
                          <span className="gl-mvt-sens">
                            {" "}
                            {libelleSolde(m.soldeApres)}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr>
                    <th colSpan={6}>Totaux des mouvements (période)</th>
                    <th className="num">
                      <span className="gl-mvt-sens">D </span>
                      {formatMontant(g.totalDebit)}
                      <br />
                      <span className="gl-mvt-sens">C </span>
                      {formatMontant(g.totalCredit)}
                    </th>
                    <th className="num">
                      {formatMontant(Math.abs(g.soldeCloture))}
                      <span className="gl-mvt-sens">
                        {" "}
                        {libelleSolde(g.soldeCloture)}
                      </span>
                    </th>
                  </tr>
                </tfoot>
              </table>
            </div>
          </section>
        ))
      )}
    </>
  );
}
