"use client";

import { Fragment } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

type Ligne = {
  classe: number;
  numero: string;
  libelle: string;
  total_debit: string;
  total_credit: string;
  solde: string;
};

type BilanLigne = {
  numero: string;
  libelle: string;
  montant: number;
  devise?: string;
  montantN1?: number | null;
  variation?: number | null;
};

type BilanPoste = {
  code: string;
  libelle: string;
  montant: number;
  montantN1?: number | null;
  variation?: number | null;
  lignes: BilanLigne[];
};

type Bilan = {
  titre: string;
  sousTitre: string;
  norme: string;
  date: string;
  libelleEntite: string;
  exercice: string;
  exerciceN1?: string;
  comparatif?: boolean;
  equilibre: boolean;
  ecart: number;
  resultat: number;
  resultatN1?: number | null;
  variationResultat?: number | null;
  multiDevises?: boolean;
  parDevise?: {
    CDF?: { devise: string; tresorerie: number; totalSoldes: number };
    USD?: { devise: string; tresorerie: number; totalSoldes: number };
  };
  tresorerie?: { CDF: number; USD: number };
  actif: {
    total: number;
    totalN1?: number | null;
    variation?: number | null;
    postes: BilanPoste[];
  };
  passif: {
    total: number;
    totalN1?: number | null;
    variation?: number | null;
    postes: BilanPoste[];
  };
  annexes?: {
    titre: string;
    items: { code: string; libelle: string; texte: string }[];
  };
};

function money(n: number) {
  return Number(n || 0).toLocaleString("fr-FR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function BilanTable({
  titre,
  postes,
  total,
  totalN1,
  variation,
  comparatif,
}: {
  titre: string;
  postes: BilanPoste[];
  total: number;
  totalN1?: number | null;
  variation?: number | null;
  comparatif?: boolean;
}) {
  return (
    <div className="panel">
      <h2>{titre}</h2>
      <table className="table">
        <thead>
          <tr>
            <th>N°</th>
            <th>Poste / compte</th>
            <th className="num">{comparatif ? "N" : "Montant"}</th>
            {comparatif ? (
              <>
                <th className="num">N−1</th>
                <th className="num">Var.</th>
              </>
            ) : null}
          </tr>
        </thead>
        <tbody>
          {postes.map((p) => (
            <Fragment key={`p-${p.code}`}>
              <tr>
                <td colSpan={2}>
                  <strong>{p.libelle}</strong>
                </td>
                <td className="num">
                  <strong>{money(p.montant)}</strong>
                </td>
                {comparatif ? (
                  <>
                    <td className="num">
                      <strong>{money(p.montantN1 || 0)}</strong>
                    </td>
                    <td className="num">
                      <strong>{money(p.variation || 0)}</strong>
                    </td>
                  </>
                ) : null}
              </tr>
              {p.lignes.map((l) => (
                <tr key={`${p.code}-${l.numero}`}>
                  <td>{l.numero}</td>
                  <td>{l.libelle}</td>
                  <td className="num">{money(l.montant)}</td>
                  {comparatif ? (
                    <>
                      <td className="num">{money(l.montantN1 || 0)}</td>
                      <td className="num">{money(l.variation || 0)}</td>
                    </>
                  ) : null}
                </tr>
              ))}
            </Fragment>
          ))}
          <tr>
            <td colSpan={2}>
              <strong>Total {titre.toLowerCase()}</strong>
            </td>
            <td className="num">
              <strong>{money(total)}</strong>
            </td>
            {comparatif ? (
              <>
                <td className="num">
                  <strong>{money(totalN1 || 0)}</strong>
                </td>
                <td className="num">
                  <strong>{money(variation || 0)}</strong>
                </td>
              </>
            ) : null}
          </tr>
        </tbody>
      </table>
    </div>
  );
}

function BilanBlock({
  bilan,
  comparatif,
}: {
  bilan: Bilan;
  comparatif: boolean;
}) {
  return (
    <div className="bilan-print-area etat-formel">
      <div className="panel">
        <div className="etat-formel-brand">
          DINAC · Comptabilité OHADA SYCEBNL
        </div>
        <h2>{bilan.titre}</h2>
        <p className="page-sub">
          {bilan.norme} — {bilan.sousTitre}
        </p>
        <p>
          <strong>{bilan.libelleEntite}</strong>
          {bilan.exercice ? ` · Exercice ${bilan.exercice}` : ""}
          {comparatif && bilan.exerciceN1
            ? ` · comparatif ${bilan.exerciceN1}`
            : ""}{" "}
          · au {bilan.date}
        </p>
        <p className="page-sub">
          Document destiné à la consultation, au dépôt ou au contrôle.
          {comparatif
            ? " Comparatif N−1 affiché."
            : " N−1 dès qu’un exercice antérieur existe."}
        </p>
        <p
          style={{
            color: bilan.equilibre ? "#1f5c3a" : "#8b2e2e",
            fontWeight: 600,
          }}
        >
          {bilan.equilibre
            ? "Bilan équilibré (actif = passif)"
            : `Bilan déséquilibré — écart actif/passif : ${money(bilan.ecart)}. Vérifiez les écritures et les comptes inactifs avec solde.`}
        </p>
        {bilan.multiDevises && bilan.tresorerie ? (
          <p className="page-sub" style={{ marginBottom: 0 }}>
            Trésorerie (contrevaleur CDF) — CDF :{" "}
            <strong>{money(bilan.tresorerie.CDF)}</strong> · USD :{" "}
            <strong>{money(bilan.tresorerie.USD)}</strong>
            {bilan.parDevise?.USD ? (
              <>
                {" "}
                · Les montants du bilan sont en contrevaleur CDF (taux de
                chaque ligne)
              </>
            ) : null}
          </p>
        ) : null}
      </div>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1fr 1fr",
          gap: "1rem",
        }}
      >
        <BilanTable
          titre="ACTIF"
          postes={bilan.actif.postes}
          total={bilan.actif.total}
          totalN1={bilan.actif.totalN1}
          variation={bilan.actif.variation}
          comparatif={comparatif}
        />
        <BilanTable
          titre="PASSIF"
          postes={bilan.passif.postes}
          total={bilan.passif.total}
          totalN1={bilan.passif.totalN1}
          variation={bilan.passif.variation}
          comparatif={comparatif}
        />
      </div>
      <p className="etat-formel-foot">
        Généré par DINAC Comptable — référentiel OHADA SYCEBNL (EBNL) — ne
        constitue pas une certification externe.
      </p>
    </div>
  );
}

function ChargesProduitsBlock({
  mode,
  lignes,
  totalCharges,
  totalProduits,
  resultat,
  totalChargesN1,
  totalProduitsN1,
  resultatN1,
}: {
  mode: "cdr" | "emplois-ressources";
  lignes: Ligne[];
  totalCharges: number;
  totalProduits: number;
  resultat: number;
  totalChargesN1?: number;
  totalProduitsN1?: number;
  resultatN1?: number;
}) {
  const er = mode === "emplois-ressources";
  return (
    <div className="panel etat-formel">
      <div className="etat-formel-brand">
        DINAC · Comptabilité OHADA SYCEBNL
      </div>
      <h2>
        {er
          ? "Emplois–ressources (SMT) — classes 6 et 7"
          : "Compte de résultat (CDR) — classes 6 et 7"}
      </h2>
      <p className="page-sub">
        {er
          ? "Lecture projet SYCEBNL : emplois (charges) et ressources (produits)."
          : "Résultat = produits − charges."}
      </p>
      <table className="table">
        <thead>
          <tr>
            <th>Compte</th>
            <th>Libellé</th>
            <th>Classe</th>
            <th className="num">Débit</th>
            <th className="num">Crédit</th>
            <th className="num">{er ? "Montant" : "Solde"}</th>
          </tr>
        </thead>
        <tbody>
          {lignes.map((l) => (
            <tr key={`${mode}-${l.numero}`}>
              <td>{l.numero}</td>
              <td>{l.libelle}</td>
              <td>{l.classe}</td>
              <td className="num">{Number(l.total_debit).toFixed(2)}</td>
              <td className="num">{Number(l.total_credit).toFixed(2)}</td>
              <td className="num">
                {er
                  ? (
                      l.classe === 6
                        ? Number(l.total_debit) - Number(l.total_credit)
                        : Number(l.total_credit) - Number(l.total_debit)
                    ).toFixed(2)
                  : Number(l.solde).toFixed(2)}
              </td>
            </tr>
          ))}
          {lignes.length === 0 ? (
            <tr>
              <td colSpan={6} className="muted">
                Aucun mouvement charges/produits sur la période.
              </td>
            </tr>
          ) : null}
        </tbody>
      </table>
      <div className="grid-form" style={{ marginTop: "0.75rem" }}>
        <div>
          <span className="muted">
            {er ? "Total emplois N (cl. 6)" : "Total charges N (cl. 6)"}
          </span>
          <div className="num">{totalCharges.toFixed(2)}</div>
          {typeof totalChargesN1 === "number" ? (
            <div className="muted">N−1 : {totalChargesN1.toFixed(2)}</div>
          ) : null}
        </div>
        <div>
          <span className="muted">
            {er ? "Total ressources N (cl. 7)" : "Total produits N (cl. 7)"}
          </span>
          <div className="num">{totalProduits.toFixed(2)}</div>
          {typeof totalProduitsN1 === "number" ? (
            <div className="muted">N−1 : {totalProduitsN1.toFixed(2)}</div>
          ) : null}
        </div>
        <div>
          <span className="muted">
            {er
              ? "Solde N (ressources − emplois)"
              : "Résultat N (produits − charges)"}
          </span>
          <div className="num">
            <strong>{resultat.toFixed(2)}</strong>
          </div>
          {typeof resultatN1 === "number" ? (
            <div className="muted">N−1 : {resultatN1.toFixed(2)}</div>
          ) : null}
        </div>
      </div>
      <p className="etat-formel-foot">
        Généré par DINAC Comptable — OHADA SYCEBNL — dépôt / contrôle.
      </p>
    </div>
  );
}

function AnnexesBlock({
  annexes,
}: {
  annexes: NonNullable<Bilan["annexes"]>;
}) {
  return (
    <div className="panel etat-formel">
      <div className="etat-formel-brand">
        DINAC · Comptabilité OHADA SYCEBNL
      </div>
      <h2>{annexes.titre}</h2>
      <table className="table">
        <thead>
          <tr>
            <th>Réf.</th>
            <th>Note</th>
          </tr>
        </thead>
        <tbody>
          {annexes.items.map((a) => (
            <tr key={a.code}>
              <td>{a.code}</td>
              <td>
                <strong>{a.libelle}</strong>
                <div className="page-sub">{a.texte}</div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="etat-formel-foot">
        Notes minimales utiles au dépôt / contrôle — DINAC Comptable.
      </p>
    </div>
  );
}

function soldeDebiteurLigne(debit: number, credit: number): number {
  const s = debit - credit;
  return s > 0 ? s : 0;
}

function soldeCrediteurLigne(debit: number, credit: number): number {
  const s = credit - debit;
  return s > 0 ? s : 0;
}

function fmtSoldeLigne(n: number): string {
  return n > 0 ? n.toFixed(2) : "";
}

function LignesConsultationBlock({
  titre,
  lignes,
}: {
  titre: string;
  lignes: Ligne[];
}) {
  const totD = lignes.reduce((s, l) => s + Number(l.total_debit), 0);
  const totC = lignes.reduce((s, l) => s + Number(l.total_credit), 0);
  const totSoldeD = lignes.reduce(
    (s, l) =>
      s + soldeDebiteurLigne(Number(l.total_debit), Number(l.total_credit)),
    0
  );
  const totSoldeC = lignes.reduce(
    (s, l) =>
      s + soldeCrediteurLigne(Number(l.total_debit), Number(l.total_credit)),
    0
  );

  return (
    <div className="panel">
      <h2>{titre}</h2>
      <table className="table">
        <thead>
          <tr>
            <th>Compte</th>
            <th>Libellé</th>
            <th>Classe</th>
            <th className="num">Total débit</th>
            <th className="num">Total crédit</th>
            <th className="num">Solde débiteur</th>
            <th className="num">Solde créditeur</th>
          </tr>
        </thead>
        <tbody>
          {lignes.map((l) => {
            const d = Number(l.total_debit);
            const c = Number(l.total_credit);
            return (
              <tr key={`${titre}-${l.numero}`}>
                <td>{l.numero}</td>
                <td>{l.libelle}</td>
                <td>{l.classe}</td>
                <td className="num">{d.toFixed(2)}</td>
                <td className="num">{c.toFixed(2)}</td>
                <td className="num">{fmtSoldeLigne(soldeDebiteurLigne(d, c))}</td>
                <td className="num">
                  {fmtSoldeLigne(soldeCrediteurLigne(d, c))}
                </td>
              </tr>
            );
          })}
          {lignes.length === 0 ? (
            <tr>
              <td colSpan={7} className="muted">
                Aucun mouvement sur la période.
              </td>
            </tr>
          ) : null}
        </tbody>
        {lignes.length > 0 ? (
          <tfoot>
            <tr>
              <th colSpan={3}>Totaux</th>
              <th className="num">{totD.toFixed(2)}</th>
              <th className="num">{totC.toFixed(2)}</th>
              <th className="num">{totSoldeD.toFixed(2)}</th>
              <th className="num">{totSoldeC.toFixed(2)}</th>
            </tr>
          </tfoot>
        ) : null}
      </table>
    </div>
  );
}

export function EtatsClient({
  type,
  dateDebut,
  dateFin,
  lignes,
  lignesBalance = [],
  totalCharges,
  totalProduits,
  resultat,
  bilan,
  totalChargesN1,
  totalProduitsN1,
  resultatN1,
}: {
  type: string;
  dateDebut: string;
  dateFin: string;
  lignes: Ligne[];
  lignesBalance?: Ligne[];
  totalCharges: number;
  totalProduits: number;
  resultat: number;
  bilan: Bilan | null;
  totalChargesN1?: number;
  totalProduitsN1?: number;
  resultatN1?: number;
}) {
  const router = useRouter();
  const comparatif = !!bilan?.comparatif;
  const tout = type === "tout";

  function apply(form: HTMLFormElement) {
    const fd = new FormData(form);
    const q = new URLSearchParams();
    q.set("type", String(fd.get("type") || "bilan"));
    const d = String(fd.get("dateDebut") || "");
    const f = String(fd.get("dateFin") || "");
    if (d) q.set("debut", d);
    if (f) q.set("fin", f);
    router.push(`/etats?${q.toString()}`);
  }

  const exportType =
    type === "bilan" || type === "tout"
      ? "bilan"
      : type === "cdr"
        ? "cdr"
        : type === "emplois-ressources"
          ? "emplois-ressources"
          : "balance";

  const exportLabel =
    type === "bilan" || type === "tout"
      ? "Export Bilan CSV"
      : type === "cdr"
        ? "Export CDR CSV"
        : type === "emplois-ressources"
          ? "Export Emplois–ressources CSV"
          : "Export Balance CSV";

  function printDoc() {
    document.body.classList.add("print-etats");
    window.print();
    setTimeout(() => document.body.classList.remove("print-etats"), 400);
  }

  const showBilan = (type === "bilan" || tout) && !!bilan;
  const showCdr = type === "cdr" || tout;
  const showEr = type === "emplois-ressources" || tout;
  const showAnnexes = (type === "annexes" || tout) && !!bilan?.annexes;
  const showBalance = type === "balance" || tout;
  const showSituation = type === "situation" || tout;

  const balanceRows = tout ? lignesBalance : type === "balance" ? lignes : [];
  const situationRows = tout
    ? lignesBalance.filter((l) => l.classe >= 1 && l.classe <= 5)
    : type === "situation"
      ? lignes
      : [];

  const cdrProps = {
    lignes,
    totalCharges,
    totalProduits,
    resultat,
    totalChargesN1,
    totalProduitsN1,
    resultatN1,
  };

  return (
    <>
      <div className="panel no-print">
        <form
          className="filters"
          onSubmit={(e) => {
            e.preventDefault();
            apply(e.currentTarget);
          }}
          onChange={(e) => {
            const t = e.target as HTMLElement;
            if (
              t instanceof HTMLSelectElement ||
              (t instanceof HTMLInputElement && t.type === "date")
            ) {
              apply(e.currentTarget);
            }
          }}
        >
          <label>
            État
            <select name="type" defaultValue={type}>
              <option value="tout">Tout voir</option>
              <option value="bilan">Bilan (OHADA SYCEBNL)</option>
              <option value="cdr">Compte de résultat (CDR)</option>
              <option value="emplois-ressources">Emplois–ressources (SMT)</option>
              <option value="annexes">Annexes / notes</option>
              <option value="balance">Balance générale</option>
              <option value="situation">Situation (classes 1–5)</option>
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
          {type !== "annexes" ? (
            <Link
              className="btn secondary"
              href={`/api/export/${exportType}?debut=${dateDebut}&fin=${dateFin}`}
            >
              {exportLabel}
            </Link>
          ) : null}
          {tout ? (
            <>
              <Link
                className="btn secondary"
                href={`/api/export/cdr?debut=${dateDebut}&fin=${dateFin}`}
              >
                Export CDR CSV
              </Link>
              <Link
                className="btn secondary"
                href={`/api/export/emplois-ressources?debut=${dateDebut}&fin=${dateFin}`}
              >
                Export Emplois–ressources CSV
              </Link>
            </>
          ) : null}
          <button className="btn secondary" type="button" onClick={printDoc}>
            Imprimer / PDF
          </button>
        </form>
        {tout ? (
          <p className="page-sub" style={{ marginTop: "0.75rem" }}>
            Vue complète : Bilan, CDR, Emplois–ressources, Annexes, Balance et
            Situation sur une seule page.
          </p>
        ) : null}
      </div>

      {showBilan && bilan ? (
        <BilanBlock bilan={bilan} comparatif={comparatif} />
      ) : null}

      {showCdr ? (
        <ChargesProduitsBlock mode="cdr" {...cdrProps} />
      ) : null}

      {showEr ? (
        <ChargesProduitsBlock mode="emplois-ressources" {...cdrProps} />
      ) : null}

      {showAnnexes && bilan?.annexes ? (
        <AnnexesBlock annexes={bilan.annexes} />
      ) : null}

      {showBalance ? (
        <LignesConsultationBlock
          titre="Balance générale"
          lignes={balanceRows}
        />
      ) : null}

      {showSituation ? (
        <LignesConsultationBlock
          titre="Situation — classes 1 à 5"
          lignes={situationRows}
        />
      ) : null}
    </>
  );
}
