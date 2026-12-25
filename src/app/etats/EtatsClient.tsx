"use client";

import { Fragment } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

function NumeroCompte({ numero }: { numero: string }) {
  const n = String(numero || "").trim();
  if (!/^\d/.test(n)) return <>{n}</>;
  return (
    <Link
      href={`/grand-livre?numero=${encodeURIComponent(n)}`}
      title="Interroger le compte"
    >
      {n}
    </Link>
  );
}
import {
  formatMoneyNumber,
  formatMontantDevise,
  type DeviseCode,
} from "@/lib/currency";
import { ThTri, useTriTableau } from "@/components/TriTableau";
import { montantDeviseTri, trierTableau } from "@/lib/tri-tableau";

type Ligne = {
  classe: number;
  numero: string;
  libelle: string;
  devise?: string;
  total_debit: string;
  total_credit: string;
  solde: string;
};

type BilanLigne = {
  numero: string;
  libelle: string;
  montant: number;
  devise?: string;
  biDevises?: boolean;
  montantCdf?: number | null;
  montantUsd?: number | null;
  montantN1?: number | null;
  montantCdfN1?: number | null;
  montantUsdN1?: number | null;
  variation?: number | null;
};

type BilanPoste = {
  code: string;
  libelle: string;
  montant: number;
  montantCdf?: number | null;
  montantUsd?: number | null;
  montantN1?: number | null;
  montantCdfN1?: number | null;
  montantUsdN1?: number | null;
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
  equilibreCv?: boolean;
  equilibreCdf?: boolean;
  equilibreUsd?: boolean;
  ecart: number;
  ecartCdf?: number;
  ecartUsd?: number;
  resultat: number;
  resultatN1?: number | null;
  variationResultat?: number | null;
  multiDevises?: boolean;
  devisePrincipale?: string;
  parDevise?: {
    CDF?: { devise: string; tresorerie: number; totalSoldes: number };
    USD?: { devise: string; tresorerie: number; totalSoldes: number };
  };
  tresorerie?: { CDF: number; USD: number };
  actif: {
    total: number;
    totalCdf?: number | null;
    totalUsd?: number | null;
    totalN1?: number | null;
    totalCdfN1?: number | null;
    totalUsdN1?: number | null;
    variation?: number | null;
    postes: BilanPoste[];
  };
  passif: {
    total: number;
    totalCdf?: number | null;
    totalUsd?: number | null;
    totalN1?: number | null;
    totalCdfN1?: number | null;
    totalUsdN1?: number | null;
    variation?: number | null;
    postes: BilanPoste[];
  };
  annexes?: {
    titre: string;
    items: { code: string; libelle: string; texte: string }[];
  };
};

type LigneMontant = {
  numero: string;
  libelle: string;
  montant: number;
  montantCdf?: number;
  montantUsd?: number;
  nature?: string;
  code?: string;
};

type ControlesEtats = {
  toutOk: boolean;
  alertes: { ok: boolean; code: string; titre: string; detail: string }[];
};

type RetraitementLigne = {
  note: string;
  libelle: string;
  montant: number;
  cible: string;
};

type EmploisRessources = {
  titre: string;
  norme: string;
  emplois: number;
  ressources: number;
  solde: number;
  depenses: number;
  acquisitions: number;
  fondsBailleurs: number;
  autresFinancements: number;
  lignesEmplois: LigneMontant[];
  lignesRessources: LigneMontant[];
  lignesExclues?: LigneMontant[];
  retraitements?: RetraitementLigne[];
  totalRessources?: number;
  totalEmplois?: number;
  excedentDeficit?: number;
  fondsDisponibleDebut?: number;
  montantNetEncaisse?: number;
  fondsDisponibleFin?: number;
  controleEquilibre?: boolean;
  notes?: string;
  ressourcesCdf?: number;
  ressourcesUsd?: number;
  emploisCdf?: number;
  emploisUsd?: number;
  soldeCdf?: number;
  soldeUsd?: number;
  fondsDisponibleDebutCdf?: number;
  fondsDisponibleDebutUsd?: number;
  montantNetEncaisseCdf?: number;
  montantNetEncaisseUsd?: number;
  fondsDisponibleFinCdf?: number;
  fondsDisponibleFinUsd?: number;
};

type CompteExploitation = {
  titre: string;
  norme: string;
  totalCharges: number;
  totalRessources: number;
  soldeOperations: number;
  equilibre: boolean;
  lignesCharges: LigneMontant[];
  lignesRessources: LigneMontant[];
  lignesRessourcesHorsSolde?: LigneMontant[];
  lignesChargesExclues: LigneMontant[];
  totalChargesExclues: number;
  totalChargesCdf?: number;
  totalChargesUsd?: number;
  totalRessourcesCdf?: number;
  totalRessourcesUsd?: number;
  soldeOperationsCdf?: number;
  soldeOperationsUsd?: number;
  detailSolde?: { messages: string[] };
};

type CompteTresoLigne = {
  numero: string;
  libelle: string;
  famille: string;
  ouverture: number;
  debits: number;
  credits: number;
  cloture: number;
  ouvertureCdf?: number;
  ouvertureUsd?: number;
  debitsCdf?: number;
  debitsUsd?: number;
  creditsCdf?: number;
  creditsUsd?: number;
  clotureCdf?: number;
  clotureUsd?: number;
};

type RecoTresorerie = {
  titre: string;
  norme: string;
  lignes: CompteTresoLigne[];
  totalOuverture: number;
  totalDebits: number;
  totalCredits: number;
  totalCloture: number;
  totalOuvertureCdf?: number;
  totalOuvertureUsd?: number;
  totalDebitsCdf?: number;
  totalDebitsUsd?: number;
  totalCreditsCdf?: number;
  totalCreditsUsd?: number;
  totalClotureCdf?: number;
  totalClotureUsd?: number;
  equilibreMouvements: boolean;
  banques: {
    ouverture: number;
    debits: number;
    credits: number;
    cloture: number;
    clotureCdf?: number;
    clotureUsd?: number;
  };
  caisse: {
    ouverture: number;
    debits: number;
    credits: number;
    cloture: number;
    clotureCdf?: number;
    clotureUsd?: number;
  };
  mobile: {
    ouverture: number;
    debits: number;
    credits: number;
    cloture: number;
    clotureCdf?: number;
    clotureUsd?: number;
  };
};

type BudgetExecLigne = {
  id: string;
  code: string;
  libelle: string;
  compte_prefixe: string;
  axe_code?: string | null;
  previsionnel: number;
  previsionnelUsd?: number;
  type_ligne?: "ressource" | "depense" | null;
  decaissement?: number;
  decaissementUsd?: number;
  engagement?: number;
  engagementUsd?: number;
  engagementCdf?: number;
  realisation?: number;
  realisationUsd?: number;
  disponible?: number;
  disponibleUsd?: number;
  realise: number;
  ecart: number;
  tauxExecution: number | null;
  tauxExecutionUsd?: number | null;
};

type ExecutionBudgetaire = {
  titre: string;
  norme: string;
  lignes: BudgetExecLigne[];
  totalPrevisionnel: number;
  totalPrevisionnelUsd?: number;
  totalDecaissement?: number;
  totalDecaissementUsd?: number;
  totalEngagement?: number;
  totalEngagementUsd?: number;
  totalRealise: number;
  totalRealiseUsd?: number;
  totalDisponible?: number;
  totalDisponibleUsd?: number;
  totalEcart: number;
  tauxGlobal: number | null;
  tauxGlobalUsd?: number | null;
  sansBudget: boolean;
  notes?: string;
};

type AxeProjet = { id: string; code: string; libelle: string };

const TYPES_SYCEBNL = [
  { value: "emplois-ressources", label: "1. Emplois–ressources" },
  { value: "execution-budgetaire", label: "2. Exécution budgétaire" },
  { value: "reco-tresorerie", label: "3. Réconciliation trésorerie" },
  { value: "bilan", label: "4. Bilan" },
  { value: "compte-exploitation", label: "5. Compte d’exploitation" },
] as const;

function money(n: number, devise: DeviseCode = "CDF") {
  return formatMontantDevise(n, devise);
}

function cdfOf(l: { montant?: number; montantCdf?: number }) {
  return l.montantCdf != null ? l.montantCdf : Number(l.montant || 0);
}

function usdOf(l: { montantUsd?: number }) {
  return l.montantUsd != null ? l.montantUsd : 0;
}

function moneyBare(n: number) {
  return formatMoneyNumber(n);
}

function roundMoneySafe(n: number) {
  return Math.round(Number(n || 0) * 100) / 100;
}

/** Style Sage : zéro / null → « 0,00 DEVISE », jamais « — ». */
function fmtBilanCell(
  n: number | null | undefined,
  devise: DeviseCode = "CDF"
) {
  return formatMontantDevise(n, devise);
}

function BilanTable({
  titre,
  postes,
  totalCdf,
  totalUsd,
  totalCdfN1,
  totalUsdN1,
  comparatif,
}: {
  titre: string;
  postes: BilanPoste[];
  total: number;
  totalCdf?: number | null;
  totalUsd?: number | null;
  totalN1?: number | null;
  totalCdfN1?: number | null;
  totalUsdN1?: number | null;
  variation?: number | null;
  comparatif?: boolean;
}) {
  const colSpanLabel = 2;
  const tri = useTriTableau(
    postes,
    (p, cle) => {
      switch (cle) {
        case "numero":
          return p.code;
        case "libelle":
          return p.libelle;
        case "n":
          return p.montant;
        case "n1":
          return p.montantN1 || 0;
        case "variation":
          return p.variation || 0;
        case "cdf":
          return p.montantCdf != null ? p.montantCdf : 0;
        case "usd":
          return p.montantUsd != null ? p.montantUsd : 0;
        case "cdfN1":
          return p.montantCdfN1 != null ? p.montantCdfN1 : 0;
        case "usdN1":
          return p.montantUsdN1 != null ? p.montantUsdN1 : 0;
        default:
          return "";
      }
    },
    {
      n: "nombre",
      n1: "nombre",
      variation: "nombre",
      cdf: "nombre",
      usd: "nombre",
      cdfN1: "nombre",
      usdN1: "nombre",
    }
  );

  function lignesPoste(lignes: BilanLigne[]) {
    if (!tri.tri) return lignes;
    return trierTableau(lignes, tri.tri, (l, k) => {
      switch (k) {
        case "numero":
          return l.numero;
        case "libelle":
          return l.libelle;
        case "n":
          return l.montant;
        case "n1":
          return l.montantN1 || 0;
        case "variation":
          return l.variation || 0;
        case "cdf":
          return l.montantCdf != null ? l.montantCdf : 0;
        case "usd":
          return l.montantUsd != null ? l.montantUsd : 0;
        case "cdfN1":
          return l.montantCdfN1 != null ? l.montantCdfN1 : 0;
        case "usdN1":
          return l.montantUsdN1 != null ? l.montantUsdN1 : 0;
        default:
          return "";
      }
    });
  }

  return (
    <div className="panel">
      <h2>{titre}</h2>
      <table className="table">
        <thead>
            <tr>
              <ThTri cle="numero" tri={tri.tri} onTri={tri.changerTri}>
                N°
              </ThTri>
              <ThTri cle="libelle" tri={tri.tri} onTri={tri.changerTri}>
                Poste / compte
              </ThTri>
              <ThTri
                cle="usd"
                tri={tri.tri}
                onTri={tri.changerTri}
                className="num"
              >
                USD
              </ThTri>
              <ThTri
                cle="cdf"
                tri={tri.tri}
                onTri={tri.changerTri}
                className="num"
              >
                CDF
              </ThTri>
              {comparatif ? (
                <>
                  <ThTri
                    cle="usdN1"
                    tri={tri.tri}
                    onTri={tri.changerTri}
                    className="num"
                  >
                    USD N−1
                  </ThTri>
                  <ThTri
                    cle="cdfN1"
                    tri={tri.tri}
                    onTri={tri.changerTri}
                    className="num"
                  >
                    CDF N−1
                  </ThTri>
                </>
              ) : null}
            </tr>
        </thead>
        <tbody>
          {tri.lignesTriees.map((p) => (
            <Fragment key={`p-${p.code}`}>
              <tr>
                <td colSpan={colSpanLabel}>
                  <strong>{p.libelle}</strong>
                </td>
                <td className="num">
                  <strong>{fmtBilanCell(p.montantUsd, "USD")}</strong>
                </td>
                <td className="num">
                  <strong>
                    {fmtBilanCell(
                      p.montantCdf != null ? p.montantCdf : 0,
                      "CDF"
                    )}
                  </strong>
                </td>
                {comparatif ? (
                  <>
                    <td className="num">
                      <strong>{fmtBilanCell(p.montantUsdN1, "USD")}</strong>
                    </td>
                    <td className="num">
                      <strong>
                        {fmtBilanCell(
                          p.montantCdfN1 != null ? p.montantCdfN1 : 0,
                          "CDF"
                        )}
                      </strong>
                    </td>
                  </>
                ) : null}
              </tr>
              {lignesPoste(p.lignes).map((l) => {
                // Natifs uniquement (jamais la contrevaleur `montant` en colonne CDF).
                const cdfAffiche =
                  l.montantCdf != null ? l.montantCdf : 0;
                const usdAffiche =
                  l.montantUsd != null ? l.montantUsd : 0;
                return (
                  <tr key={`${p.code}-${l.numero}`}>
                    <td>
                      <NumeroCompte numero={l.numero} />
                    </td>
                    <td>{l.libelle}</td>
                    <td className="num">
                      {fmtBilanCell(usdAffiche, "USD")}
                    </td>
                    <td className="num">
                      {fmtBilanCell(cdfAffiche, "CDF")}
                    </td>
                    {comparatif ? (
                      <>
                        <td className="num">
                          {fmtBilanCell(l.montantUsdN1, "USD")}
                        </td>
                        <td className="num">
                          {fmtBilanCell(
                            l.montantCdfN1 != null ? l.montantCdfN1 : 0,
                            "CDF"
                          )}
                        </td>
                      </>
                    ) : null}
                  </tr>
                );
              })}
            </Fragment>
          ))}
          <tr>
            <td colSpan={colSpanLabel}>
              <strong>Total {titre.toLowerCase()}</strong>
            </td>
                <td className="num">
                  <strong>{fmtBilanCell(totalUsd, "USD")}</strong>
                </td>
                <td className="num">
                  <strong>
                    {fmtBilanCell(totalCdf != null ? totalCdf : 0, "CDF")}
                  </strong>
                </td>
                {comparatif ? (
                  <>
                    <td className="num">
                      <strong>{fmtBilanCell(totalUsdN1, "USD")}</strong>
                    </td>
                    <td className="num">
                      <strong>
                        {fmtBilanCell(totalCdfN1 != null ? totalCdfN1 : 0, "CDF")}
                      </strong>
                    </td>
                  </>
                ) : null}
          </tr>
        </tbody>
      </table>
    </div>
  );
}

function BilanLegalTable({
  titre,
  postes,
  totalUsd,
  totalCdf,
  totalCv,
}: {
  titre: string;
  postes: BilanPoste[];
  totalUsd: number;
  totalCdf: number;
  totalCv: number;
}) {
  return (
    <div className="panel">
      <h2>{titre}</h2>
      <table className="table">
        <thead>
          <tr>
            <th>N°</th>
            <th>Poste / compte</th>
            <th className="num">USD d’origine</th>
            <th className="num">CDF d’origine</th>
            <th className="num">Contrevaleur francs</th>
          </tr>
        </thead>
        <tbody>
          {postes.map((p) => (
            <Fragment key={`legal-${p.code}`}>
              <tr>
                <td colSpan={2}>
                  <strong>{p.libelle}</strong>
                </td>
                <td className="num">
                  <strong>{fmtBilanCell(p.montantUsd, "USD")}</strong>
                </td>
                <td className="num">
                  <strong>
                    {fmtBilanCell(p.montantCdf != null ? p.montantCdf : 0, "CDF")}
                  </strong>
                </td>
                <td className="num">
                  <strong>{fmtBilanCell(p.montant, "CDF")}</strong>
                </td>
              </tr>
              {(p.lignes || []).map((l) => (
                <tr key={`legal-${p.code}-${l.numero}`}>
                  <td>
                    <NumeroCompte numero={l.numero} />
                  </td>
                  <td>{l.libelle}</td>
                  <td className="num">
                    {fmtBilanCell(l.montantUsd != null ? l.montantUsd : 0, "USD")}
                  </td>
                  <td className="num">
                    {fmtBilanCell(l.montantCdf != null ? l.montantCdf : 0, "CDF")}
                  </td>
                  <td className="num">{fmtBilanCell(l.montant, "CDF")}</td>
                </tr>
              ))}
            </Fragment>
          ))}
          <tr>
            <td colSpan={2}>
              <strong>Total {titre.toLowerCase()}</strong>
            </td>
            <td className="num">
              <strong>{fmtBilanCell(totalUsd, "USD")}</strong>
            </td>
            <td className="num">
              <strong>{fmtBilanCell(totalCdf, "CDF")}</strong>
            </td>
            <td className="num">
              <strong>{fmtBilanCell(totalCv, "CDF")}</strong>
            </td>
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
          Bilans observables USD puis CDF, pour l’administration. Le bilan légal
          reste en francs : devise d’origine, puis contrevaleur.
        </p>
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
        <p
          style={{
            color: bilan.equilibre ? "#1f5c3a" : "#8b2e2e",
            fontWeight: 600,
          }}
        >
          {bilan.equilibre
            ? "Bilan équilibré en unité monétaire légale"
            : `Bilan déséquilibré — écart de contrevaleur : ${money(bilan.ecart, "CDF")}. Vérifiez les écritures et les comptes inactifs avec solde.`}
        </p>
        {bilan.multiDevises && bilan.tresorerie ? (
          <p className="page-sub" style={{ marginBottom: 0 }}>
            Soldes natifs (comme la Balance) — trésorerie{" "}
            <strong>{money(bilan.tresorerie.USD, "USD")}</strong> ·{" "}
            <strong>{money(bilan.tresorerie.CDF, "CDF")}</strong>
            {" "}· colonnes USD|CDF = quantités natives ;
            totaux Actif=Passif en unité monétaire légale.
            Après une conversion, le CDF natif et l’USD natif peuvent ne plus
            égaler Actif et Passif séparément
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
          titre="ACTIF — observable USD | CDF"
          postes={bilan.actif.postes}
          total={bilan.actif.total}
          totalCdf={bilan.actif.totalCdf}
          totalUsd={bilan.actif.totalUsd}
          totalN1={bilan.actif.totalN1}
          totalCdfN1={bilan.actif.totalCdfN1}
          totalUsdN1={bilan.actif.totalUsdN1}
          variation={bilan.actif.variation}
          comparatif={comparatif}
        />
        <BilanTable
          titre="PASSIF — observable USD | CDF"
          postes={bilan.passif.postes}
          total={bilan.passif.total}
          totalCdf={bilan.passif.totalCdf}
          totalUsd={bilan.passif.totalUsd}
          totalN1={bilan.passif.totalN1}
          totalCdfN1={bilan.passif.totalCdfN1}
          totalUsdN1={bilan.passif.totalUsdN1}
          variation={bilan.passif.variation}
          comparatif={comparatif}
        />
      </div>
      <div className="panel">
        <h2>Bilan légal en francs</h2>
        <p className="page-sub">
          Chaque ligne montre d’abord la devise réellement utilisée, USD puis
          CDF, puis la contrevaleur en francs. La contrevaleur ne cache pas la
          devise d’origine. L’équilibre Actif = Passif se lit en francs.
        </p>
      </div>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1fr 1fr",
          gap: "1rem",
        }}
      >
        <BilanLegalTable
          titre="ACTIF légal"
          postes={bilan.actif.postes}
          totalUsd={bilan.actif.totalUsd ?? 0}
          totalCdf={bilan.actif.totalCdf ?? 0}
          totalCv={bilan.actif.total}
        />
        <BilanLegalTable
          titre="PASSIF légal"
          postes={bilan.passif.postes}
          totalUsd={bilan.passif.totalUsd ?? 0}
          totalCdf={bilan.passif.totalCdf ?? 0}
          totalCv={bilan.passif.total}
        />
      </div>
      <p className="etat-formel-foot">
        Généré par DINAC Comptable — référentiel OHADA SYCEBNL (EBNL) — ne
        constitue pas une certification externe.
      </p>
    </div>
  );
}

function EmploisRessourcesBlock({ data }: { data: EmploisRessources }) {
  const lignesEr = [
    ...data.lignesRessources.map((l) => ({ ...l, cote: "Ressource" })),
    ...data.lignesEmplois.map((l) => ({ ...l, cote: "Emploi" })),
  ];
  const triEr = useTriTableau(
    lignesEr,
    (l, cle) => {
      switch (cle) {
        case "cote":
          return l.cote;
        case "code":
          return l.code || "";
        case "compte":
          return l.numero;
        case "libelle":
          return l.libelle;
        case "nature":
          return l.nature || "";
        case "cdf":
          return cdfOf(l);
        case "usd":
          return usdOf(l);
        default:
          return "";
      }
    },
    { cdf: "nombre", usd: "nombre" }
  );
  const triRetrait = useTriTableau(
    data.retraitements || [],
    (r, cle) => {
      switch (cle) {
        case "note":
          return r.note;
        case "libelle":
          return r.libelle;
        case "cible":
          return r.cible;
        case "montant":
          return montantDeviseTri(
            r.montant,
            /\(USD\)/.test(r.libelle) ? "USD" : "CDF"
          );
        default:
          return "";
      }
    },
    { montant: "nombre" }
  );
  const rC = data.ressourcesCdf ?? data.ressources;
  const rU = data.ressourcesUsd ?? 0;
  const eC = data.emploisCdf ?? data.emplois;
  const eU = data.emploisUsd ?? 0;
  const sC = data.soldeCdf ?? data.solde;
  const sU = data.soldeUsd ?? 0;
  return (
    <div className="panel etat-formel">
      <div className="etat-formel-brand">DINAC · Comptabilité OHADA SYCEBNL</div>
      <h2>{data.titre}</h2>
      <p className="page-sub">{data.norme}</p>
      <p className="page-sub">
        Colonnes <strong>USD</strong> et <strong>CDF</strong> = montants natifs
        (pas de contrevaleur).
      </p>
      <div className="grid-form" style={{ marginBottom: "1rem" }}>
        <div>
          <span className="muted">I. Ressources (FA–FD)</span>
          <div className="num">{money(rU, "USD")}</div>
          <div className="num">{money(rC, "CDF")}</div>
        </div>
        <div>
          <span className="muted">II. Emplois (caisse, notes 2–8)</span>
          <div className="num">{money(eU, "USD")}</div>
          <div className="num">{money(eC, "CDF")}</div>
        </div>
        <div>
          <span className="muted">III. Excédent / déficit (GV)</span>
          <div className="num">{money(sU, "USD")}</div>
          <div className="num">{money(sC, "CDF")}</div>
        </div>
        <div>
          <span className="muted">IV. Fonds dispo début (GW)</span>
          <div className="num">
            {money(data.fondsDisponibleDebutUsd ?? 0, "USD")}
          </div>
          <div className="num">
            {money(data.fondsDisponibleDebutCdf ?? data.fondsDisponibleDebut ?? 0, "CDF")}
          </div>
        </div>
        <div>
          <span className="muted">V. Net encaissé disponible (GX)</span>
          <div className="num">{money(data.montantNetEncaisseUsd ?? 0, "USD")}</div>
          <div className="num">
            {money(data.montantNetEncaisseCdf ?? data.montantNetEncaisse ?? 0, "CDF")}
          </div>
        </div>
        <div>
          <span className="muted">VI. Fonds dispo fin (GY)</span>
          <div className="num">{money(data.fondsDisponibleFinUsd ?? 0, "USD")}</div>
          <div className="num">
            {money(data.fondsDisponibleFinCdf ?? data.fondsDisponibleFin ?? 0, "CDF")}
          </div>
        </div>
      </div>
      {data.controleEquilibre != null ? (
        <p
          style={{
            color: data.controleEquilibre ? "#1f5c3a" : "#8b2e2e",
            fontWeight: 600,
          }}
        >
          {data.controleEquilibre
            ? "VII. Contrôle OK : total V = total VI (USD et CDF)."
            : "VII. Écart de contrôle V ≠ VI — vérifier trésorerie / axes / devises."}
        </p>
      ) : null}
      <table className="table">
        <thead>
          <tr>
            <ThTri cle="cote" tri={triEr.tri} onTri={triEr.changerTri}>
              Côté
            </ThTri>
            <ThTri cle="code" tri={triEr.tri} onTri={triEr.changerTri}>
              Code
            </ThTri>
            <ThTri cle="compte" tri={triEr.tri} onTri={triEr.changerTri}>
              Compte
            </ThTri>
            <ThTri cle="libelle" tri={triEr.tri} onTri={triEr.changerTri}>
              Libellé
            </ThTri>
            <ThTri cle="nature" tri={triEr.tri} onTri={triEr.changerTri}>
              Nature
            </ThTri>
            <ThTri
              cle="usd"
              tri={triEr.tri}
              onTri={triEr.changerTri}
              className="num"
            >
              USD
            </ThTri>
            <ThTri
              cle="cdf"
              tri={triEr.tri}
              onTri={triEr.changerTri}
              className="num"
            >
              CDF
            </ThTri>
          </tr>
        </thead>
        <tbody>
          {triEr.lignesTriees.map((l) => (
            <tr key={`${l.cote}-${l.numero}`}>
              <td>{l.cote}</td>
              <td>{l.code || ""}</td>
              <td>
                <NumeroCompte numero={l.numero} />
              </td>
              <td>{l.libelle}</td>
              <td>{l.nature}</td>
              <td className="num">{money(usdOf(l), "USD")}</td>
              <td className="num">{money(cdfOf(l), "CDF")}</td>
            </tr>
          ))}
          {data.lignesRessources.length === 0 &&
          data.lignesEmplois.length === 0 ? (
            <tr>
              <td colSpan={7} className="muted">
                Aucun mouvement emplois / ressources sur la période.
              </td>
            </tr>
          ) : null}
        </tbody>
        <tfoot>
          <tr>
            <th colSpan={5}>I. Total ressources</th>
            <th className="num">{money(rU, "USD")}</th>
            <th className="num">{money(rC, "CDF")}</th>
          </tr>
          <tr>
            <th colSpan={5}>II. Total emplois (après notes 2–8)</th>
            <th className="num">{money(eU, "USD")}</th>
            <th className="num">{money(eC, "CDF")}</th>
          </tr>
          <tr>
            <th colSpan={5}>III. Excédent / déficit (I − II)</th>
            <th className="num">{money(sU, "USD")}</th>
            <th className="num">{money(sC, "CDF")}</th>
          </tr>
        </tfoot>
      </table>
      {data.retraitements && data.retraitements.length > 0 ? (
        <>
          <h3 style={{ marginTop: "1.25rem" }}>Retraitements App. 21 (2)–(8)</h3>
          <table className="table">
            <thead>
              <tr>
                <ThTri
                  cle="note"
                  tri={triRetrait.tri}
                  onTri={triRetrait.changerTri}
                >
                  Note
                </ThTri>
                <ThTri
                  cle="libelle"
                  tri={triRetrait.tri}
                  onTri={triRetrait.changerTri}
                >
                  Libellé
                </ThTri>
                <ThTri
                  cle="cible"
                  tri={triRetrait.tri}
                  onTri={triRetrait.changerTri}
                >
                  Cible
                </ThTri>
                <ThTri
                  cle="montant"
                  tri={triRetrait.tri}
                  onTri={triRetrait.changerTri}
                  className="num"
                >
                  Hausse dettes / mvt (déduit)
                </ThTri>
              </tr>
            </thead>
            <tbody>
              {triRetrait.lignesTriees.map((r) => (
                <tr key={`${r.note}-${r.cible}`}>
                  <td>{r.note}</td>
                  <td>{r.libelle}</td>
                  <td>{r.cible}</td>
                  <td className="num">
                    {money(
                      r.montant,
                      /\(USD\)/.test(r.libelle) ? "USD" : "CDF"
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      ) : null}
      {data.notes ? <p className="page-sub">{data.notes}</p> : null}
      <p className="etat-formel-foot">
        Généré par DINAC Comptable — OHADA SYCEBNL App. 21 — dépôt / contrôle.
      </p>
    </div>
  );
}

function CompteExploitationBlock({ data }: { data: CompteExploitation }) {
  const lignesExpl = [
    ...data.lignesCharges.map((l) => ({ ...l, cote: "Charge" })),
    ...data.lignesRessources.map((l) => ({ ...l, cote: "Ressource" })),
  ];
  const triExpl = useTriTableau(
    lignesExpl,
    (l, cle) => {
      switch (cle) {
        case "cote":
          return l.cote;
        case "compte":
          return l.numero;
        case "libelle":
          return l.libelle;
        case "cdf":
          return cdfOf(l);
        case "usd":
          return usdOf(l);
        default:
          return "";
      }
    },
    { cdf: "nombre", usd: "nombre" }
  );
  const cC = data.totalChargesCdf ?? data.totalCharges;
  const cU = data.totalChargesUsd ?? 0;
  const rC = data.totalRessourcesCdf ?? data.totalRessources;
  const rU = data.totalRessourcesUsd ?? 0;
  const sC = data.soldeOperationsCdf ?? data.soldeOperations;
  const sU = data.soldeOperationsUsd ?? 0;
  return (
    <div className="panel etat-formel">
      <div className="etat-formel-brand">DINAC · Comptabilité OHADA SYCEBNL</div>
      <h2>{data.titre}</h2>
      <p className="page-sub">{data.norme}</p>
      <p className="page-sub">
        Colonnes <strong>USD</strong> et <strong>CDF</strong> = montants natifs
        (pas de contrevaleur).
      </p>
      <p
        style={{
          color: data.equilibre ? "#1f5c3a" : "#8b2e2e",
          fontWeight: 600,
        }}
      >
        {data.equilibre
          ? "Solde des opérations de l’exercice = 0 en USD et en CDF (conforme SYCEBNL projet)."
          : `Alerte : solde des opérations = ${money(sU, "USD")} · ${money(sC, "CDF")}. Détail ci-dessous — le chiffre n’est pas isolé.`}
      </p>
      {!data.equilibre && data.detailSolde?.messages?.length ? (
        <ul className="page-sub" style={{ marginTop: 0 }}>
          {data.detailSolde.messages.map((m) => (
            <li key={m}>{m}</li>
          ))}
        </ul>
      ) : null}
      <table className="table">
        <thead>
          <tr>
            <ThTri cle="cote" tri={triExpl.tri} onTri={triExpl.changerTri}>
              Côté
            </ThTri>
            <ThTri cle="compte" tri={triExpl.tri} onTri={triExpl.changerTri}>
              Compte
            </ThTri>
            <ThTri cle="libelle" tri={triExpl.tri} onTri={triExpl.changerTri}>
              Libellé
            </ThTri>
            <ThTri
              cle="usd"
              tri={triExpl.tri}
              onTri={triExpl.changerTri}
              className="num"
            >
              USD
            </ThTri>
            <ThTri
              cle="cdf"
              tri={triExpl.tri}
              onTri={triExpl.changerTri}
              className="num"
            >
              CDF
            </ThTri>
          </tr>
        </thead>
        <tbody>
          {triExpl.lignesTriees.map((l) => (
            <tr key={`${l.cote}-${l.numero}`}>
              <td>{l.cote}</td>
              <td>
                <NumeroCompte numero={l.numero} />
              </td>
              <td>{l.libelle}</td>
              <td className="num">{money(usdOf(l), "USD")}</td>
              <td className="num">{money(cdfOf(l), "CDF")}</td>
            </tr>
          ))}
          {data.lignesCharges.length === 0 &&
          data.lignesRessources.length === 0 ? (
            <tr>
              <td colSpan={5} className="muted">
                Aucun mouvement d’exploitation sur la période.
              </td>
            </tr>
          ) : null}
        </tbody>
        <tfoot>
          <tr>
            <th colSpan={3}>Total charges (hors amort. / dépréc.)</th>
            <th className="num">{money(cU, "USD")}</th>
            <th className="num">{money(cC, "CDF")}</th>
          </tr>
          <tr>
            <th colSpan={3}>Total ressources</th>
            <th className="num">{money(rU, "USD")}</th>
            <th className="num">{money(rC, "CDF")}</th>
          </tr>
          <tr>
            <th colSpan={3}>Solde des opérations de l’exercice, hors gains et pertes de change</th>
            <th className="num">{money(sU, "USD")}</th>
            <th className="num">{money(sC, "CDF")}</th>
          </tr>
        </tfoot>
      </table>
      {(data.lignesRessourcesHorsSolde || []).length > 0 ? (
        <p className="page-sub" style={{ marginTop: "0.75rem" }}>
          Fonds reçus legacy hors solde des opérations (701/751 — pas une
          seconde ressource à ajouter à la quote-part 702) :{" "}
          {(data.lignesRessourcesHorsSolde || [])
            .map(
              (l) =>
                `${l.numero} ${l.libelle} ${money(usdOf(l), "USD")} / ${money(cdfOf(l), "CDF")}`
            )
            .join(" · ")}
        </p>
      ) : null}
      {data.lignesChargesExclues.length > 0 ? (
        <p className="page-sub" style={{ marginTop: "0.75rem" }}>
          Exclus (amortissements / dépréciations) :{" "}
          {data.lignesChargesExclues
            .map(
              (l) =>
                `${l.numero} ${l.libelle} ${money(usdOf(l), "USD")} / ${money(cdfOf(l), "CDF")}`
            )
            .join(" · ")}
        </p>
      ) : (
        <p className="page-sub" style={{ marginTop: "0.75rem" }}>
          Aucune charge d’amortissement ou de dépréciation détectée sur la
          période (comptes 68x / 69x).
        </p>
      )}
      <p className="etat-formel-foot">
        Généré par DINAC Comptable — OHADA SYCEBNL — dépôt / contrôle.
      </p>
    </div>
  );
}

function RecoTresorerieBlock({ data }: { data: RecoTresorerie }) {
  const triReco = useTriTableau(
    data.lignes,
    (l, cle) => {
      switch (cle) {
        case "compte":
          return l.numero;
        case "libelle":
          return l.libelle;
        case "famille":
          return l.famille;
        case "ouvCdf":
          return l.ouvertureCdf ?? l.ouverture;
        case "ouvUsd":
          return l.ouvertureUsd ?? 0;
        case "debCdf":
          return l.debitsCdf ?? l.debits;
        case "debUsd":
          return l.debitsUsd ?? 0;
        case "credCdf":
          return l.creditsCdf ?? l.credits;
        case "credUsd":
          return l.creditsUsd ?? 0;
        case "clotCdf":
          return l.clotureCdf ?? l.cloture;
        case "clotUsd":
          return l.clotureUsd ?? 0;
        default:
          return "";
      }
    },
    {
      ouvCdf: "nombre",
      ouvUsd: "nombre",
      debCdf: "nombre",
      debUsd: "nombre",
      credCdf: "nombre",
      credUsd: "nombre",
      clotCdf: "nombre",
      clotUsd: "nombre",
    }
  );
  return (
    <div className="panel etat-formel">
      <div className="etat-formel-brand">DINAC · Comptabilité OHADA SYCEBNL</div>
      <h2>{data.titre}</h2>
      <p className="page-sub">{data.norme}</p>
      <p className="page-sub">
        Colonnes <strong>USD</strong> et <strong>CDF</strong> = soldes natifs
        (pas de contrevaleur). Caisse 571 et mobile money 552. Les paiements USD
        restent visibles dans leur devise.
      </p>
      <div className="grid-form" style={{ marginBottom: "1rem" }}>
        <div>
          <span className="muted">Banques — clôture</span>
          <div className="num">{money(data.banques.clotureUsd ?? 0, "USD")}</div>
          <div className="num">
            {money(data.banques.clotureCdf ?? data.banques.cloture, "CDF")}
          </div>
        </div>
        <div>
          <span className="muted">Caisse — clôture</span>
          <div className="num">{money(data.caisse.clotureUsd ?? 0, "USD")}</div>
          <div className="num">
            {money(data.caisse.clotureCdf ?? data.caisse.cloture, "CDF")}
          </div>
        </div>
        <div>
          <span className="muted">Mobile Money — clôture</span>
          <div className="num">{money(data.mobile.clotureUsd ?? 0, "USD")}</div>
          <div className="num">
            {money(data.mobile.clotureCdf ?? data.mobile.cloture, "CDF")}
          </div>
        </div>
        <div>
          <span className="muted">Total trésorerie clôture</span>
          <div className="num">
            <strong>{money(data.totalClotureUsd ?? 0, "USD")}</strong>
          </div>
          <div className="num">
            <strong>
              {money(data.totalClotureCdf ?? data.totalCloture, "CDF")}
            </strong>
          </div>
        </div>
      </div>
      <table className="table">
        <thead>
          <tr>
            <ThTri cle="compte" tri={triReco.tri} onTri={triReco.changerTri}>
              Compte
            </ThTri>
            <ThTri cle="libelle" tri={triReco.tri} onTri={triReco.changerTri}>
              Libellé
            </ThTri>
            <ThTri cle="famille" tri={triReco.tri} onTri={triReco.changerTri}>
              Famille
            </ThTri>
            <ThTri
              cle="ouvUsd"
              tri={triReco.tri}
              onTri={triReco.changerTri}
              className="num"
            >
              Ouv. USD
            </ThTri>
            <ThTri
              cle="ouvCdf"
              tri={triReco.tri}
              onTri={triReco.changerTri}
              className="num"
            >
              Ouv. CDF
            </ThTri>
            <ThTri
              cle="debUsd"
              tri={triReco.tri}
              onTri={triReco.changerTri}
              className="num"
            >
              Débits USD
            </ThTri>
            <ThTri
              cle="debCdf"
              tri={triReco.tri}
              onTri={triReco.changerTri}
              className="num"
            >
              Débits CDF
            </ThTri>
            <ThTri
              cle="credUsd"
              tri={triReco.tri}
              onTri={triReco.changerTri}
              className="num"
            >
              Crédits USD
            </ThTri>
            <ThTri
              cle="credCdf"
              tri={triReco.tri}
              onTri={triReco.changerTri}
              className="num"
            >
              Crédits CDF
            </ThTri>
            <ThTri
              cle="clotUsd"
              tri={triReco.tri}
              onTri={triReco.changerTri}
              className="num"
            >
              Clôt. USD
            </ThTri>
            <ThTri
              cle="clotCdf"
              tri={triReco.tri}
              onTri={triReco.changerTri}
              className="num"
            >
              Clôt. CDF
            </ThTri>
          </tr>
        </thead>
        <tbody>
          {triReco.lignesTriees.map((l) => (
            <tr key={l.numero}>
              <td>
                <NumeroCompte numero={l.numero} />
              </td>
              <td>{l.libelle}</td>
              <td>{l.famille}</td>
              <td className="num">{money(l.ouvertureUsd ?? 0, "USD")}</td>
              <td className="num">{money(l.ouvertureCdf ?? l.ouverture, "CDF")}</td>
              <td className="num">{money(l.debitsUsd ?? 0, "USD")}</td>
              <td className="num">{money(l.debitsCdf ?? l.debits, "CDF")}</td>
              <td className="num">{money(l.creditsUsd ?? 0, "USD")}</td>
              <td className="num">{money(l.creditsCdf ?? l.credits, "CDF")}</td>
              <td className="num">{money(l.clotureUsd ?? 0, "USD")}</td>
              <td className="num">{money(l.clotureCdf ?? l.cloture, "CDF")}</td>
            </tr>
          ))}
          {data.lignes.length === 0 ? (
            <tr>
              <td colSpan={11} className="muted">
                Aucun mouvement de trésorerie sur la période.
              </td>
            </tr>
          ) : null}
        </tbody>
        <tfoot>
          <tr>
            <th colSpan={3}>Totaux</th>
            <th className="num">{money(data.totalOuvertureUsd ?? 0, "USD")}</th>
            <th className="num">
              {money(data.totalOuvertureCdf ?? data.totalOuverture, "CDF")}
            </th>
            <th className="num">{money(data.totalDebitsUsd ?? 0, "USD")}</th>
            <th className="num">
              {money(data.totalDebitsCdf ?? data.totalDebits, "CDF")}
            </th>
            <th className="num">{money(data.totalCreditsUsd ?? 0, "USD")}</th>
            <th className="num">
              {money(data.totalCreditsCdf ?? data.totalCredits, "CDF")}
            </th>
            <th className="num">{money(data.totalClotureUsd ?? 0, "USD")}</th>
            <th className="num">
              {money(data.totalClotureCdf ?? data.totalCloture, "CDF")}
            </th>
          </tr>
        </tfoot>
      </table>
      <p
        style={{
          color: data.equilibreMouvements ? "#1f5c3a" : "#8b2e2e",
          fontWeight: 600,
        }}
      >
        {data.equilibreMouvements
          ? "Rapprochement OK : ouverture + débits − crédits = clôture."
          : "Écart de réconciliation — vérifier les écritures classe 5."}
      </p>
      <p className="etat-formel-foot">
        Généré par DINAC Comptable — OHADA SYCEBNL — dépôt / contrôle.
      </p>
    </div>
  );
}

function ExecutionBudgetaireBlock({ data }: { data: ExecutionBudgetaire }) {
  const lignesBudget = data.lignes.map((l) => {
    const decaissement = l.decaissement ?? l.realise;
    const engagement = l.engagement ?? 0;
    const realisation = l.realisation ?? l.realise;
    const disponible =
      l.disponible ?? roundMoneySafe(l.previsionnel - realisation);
    return { ...l, decaissement, engagement, realisation, disponible };
  });
  const triBudget = useTriTableau(
    lignesBudget,
    (l, cle) => {
      switch (cle) {
        case "code":
          return l.code;
        case "libelle":
          return l.libelle;
        case "projet":
          return l.axe_code || "";
        case "prefixe":
          return l.compte_prefixe;
        case "type":
          return l.type_ligne === "ressource"
            ? "Ressource"
            : l.type_ligne === "depense"
              ? "Dépense"
              : "Type à préciser";
        case "budgetUsd":
          return l.previsionnelUsd ?? 0;
        case "budget":
          return l.previsionnel;
        case "decaissementUsd":
          return l.decaissementUsd ?? 0;
        case "decaissement":
          return l.decaissement;
        case "engagementUsd":
          return l.engagementUsd ?? 0;
        case "engagement":
          return l.engagementCdf ?? l.engagement;
        case "realisation":
          return l.realisation;
        case "realisationUsd":
          return l.realisationUsd ?? 0;
        case "disponibleUsd":
          return l.disponibleUsd ?? 0;
        case "disponible":
          return l.disponible;
        case "tauxUsd":
          return l.tauxExecutionUsd ?? Number.NEGATIVE_INFINITY;
        case "taux":
          return l.tauxExecution ?? Number.NEGATIVE_INFINITY;
        default:
          return "";
      }
    },
    {
      budgetUsd: "nombre",
      budget: "nombre",
      decaissementUsd: "nombre",
      decaissement: "nombre",
      engagementUsd: "nombre",
      engagement: "nombre",
      realisation: "nombre",
      realisationUsd: "nombre",
      disponibleUsd: "nombre",
      disponible: "nombre",
      tauxUsd: "nombre",
      taux: "nombre",
    }
  );
  return (
    <div className="panel etat-formel">
      <div className="etat-formel-brand">DINAC · Comptabilité OHADA SYCEBNL</div>
      <h2>{data.titre}</h2>
      <p className="page-sub">{data.norme}</p>
      {data.sansBudget ? (
        <p style={{ color: "#8b2e2e", fontWeight: 600 }}>
          Aucune ligne budgétaire. Saisir le budget prévisionnel dans{" "}
          <Link href="/parametres-budget">Paramètres → Budget</Link>.
        </p>
      ) : null}
      <table className="table">
        <thead>
          <tr>
            <ThTri cle="code" tri={triBudget.tri} onTri={triBudget.changerTri}>
              Code
            </ThTri>
            <ThTri
              cle="libelle"
              tri={triBudget.tri}
              onTri={triBudget.changerTri}
            >
              Ligne budgétaire
            </ThTri>
            <ThTri
              cle="projet"
              tri={triBudget.tri}
              onTri={triBudget.changerTri}
            >
              Projet
            </ThTri>
            <ThTri
              cle="prefixe"
              tri={triBudget.tri}
              onTri={triBudget.changerTri}
            >
              Préfixe
            </ThTri>
            <ThTri
              cle="type"
              tri={triBudget.tri}
              onTri={triBudget.changerTri}
            >
              Type
            </ThTri>
            <ThTri
              cle="budgetUsd"
              tri={triBudget.tri}
              onTri={triBudget.changerTri}
              className="num"
            >
              Budget USD
            </ThTri>
            <ThTri
              cle="budget"
              tri={triBudget.tri}
              onTri={triBudget.changerTri}
              className="num"
            >
              Budget CDF
            </ThTri>
            <ThTri
              cle="decaissementUsd"
              tri={triBudget.tri}
              onTri={triBudget.changerTri}
              className="num"
            >
              Décaissement USD
            </ThTri>
            <ThTri
              cle="decaissement"
              tri={triBudget.tri}
              onTri={triBudget.changerTri}
              className="num"
            >
              Décaissement CDF
            </ThTri>
            <ThTri
              cle="engagementUsd"
              tri={triBudget.tri}
              onTri={triBudget.changerTri}
              className="num"
            >
              Engagement USD
            </ThTri>
            <ThTri
              cle="engagement"
              tri={triBudget.tri}
              onTri={triBudget.changerTri}
              className="num"
            >
              Engagement CDF
            </ThTri>
            <ThTri
              cle="realisationUsd"
              tri={triBudget.tri}
              onTri={triBudget.changerTri}
              className="num"
            >
              Réalisation USD
            </ThTri>
            <ThTri
              cle="realisation"
              tri={triBudget.tri}
              onTri={triBudget.changerTri}
              className="num"
            >
              Réalisation CDF
            </ThTri>
            <ThTri
              cle="disponibleUsd"
              tri={triBudget.tri}
              onTri={triBudget.changerTri}
              className="num"
            >
              Disponible USD
            </ThTri>
            <ThTri
              cle="disponible"
              tri={triBudget.tri}
              onTri={triBudget.changerTri}
              className="num"
            >
              Disponible CDF
            </ThTri>
            <ThTri
              cle="tauxUsd"
              tri={triBudget.tri}
              onTri={triBudget.changerTri}
              className="num"
            >
              Exéc. USD %
            </ThTri>
            <ThTri
              cle="taux"
              tri={triBudget.tri}
              onTri={triBudget.changerTri}
              className="num"
            >
              Exéc. CDF %
            </ThTri>
          </tr>
        </thead>
        <tbody>
          {triBudget.lignesTriees.map((l) => {
            const { decaissement, engagement, realisation, disponible } = l;
            return (
              <tr key={l.id}>
                <td>{l.code}</td>
                <td>{l.libelle}</td>
                <td>{l.axe_code || "—"}</td>
                <td>{l.compte_prefixe}</td>
                <td>
                  {l.type_ligne === "ressource"
                    ? "Ressource"
                    : l.type_ligne === "depense"
                      ? "Dépense"
                      : "Type à préciser"}
                </td>
                <td className="num">{money(l.previsionnelUsd ?? 0, "USD")}</td>
                <td className="num">{money(l.previsionnel, "CDF")}</td>
                <td className="num">{money(l.decaissementUsd ?? 0, "USD")}</td>
                <td className="num">{money(decaissement, "CDF")}</td>
                <td className="num">{money(l.engagementUsd ?? 0, "USD")}</td>
                <td className="num">{money(l.engagementCdf ?? engagement, "CDF")}</td>
                <td className="num">{money(l.realisationUsd ?? 0, "USD")}</td>
                <td className="num">{money(realisation, "CDF")}</td>
                <td className="num">
                  {money(
                    l.disponibleUsd ??
                      roundMoneySafe(
                        (l.previsionnelUsd ?? 0) - (l.realisationUsd ?? 0)
                      ),
                    "USD"
                  )}
                </td>
                <td className="num">{money(disponible, "CDF")}</td>
                <td className="num">
                  {l.tauxExecutionUsd == null
                    ? "—"
                    : `${moneyBare(l.tauxExecutionUsd)} %`}
                </td>
                <td className="num">
                  {l.tauxExecution == null
                    ? "—"
                    : `${moneyBare(l.tauxExecution)} %`}
                </td>
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr>
            <th colSpan={5}>Totaux</th>
            <th className="num">{money(data.totalPrevisionnelUsd ?? 0, "USD")}</th>
            <th className="num">{money(data.totalPrevisionnel, "CDF")}</th>
            <th className="num">{money(data.totalDecaissementUsd ?? 0, "USD")}</th>
            <th className="num">
              {money(data.totalDecaissement ?? data.totalRealise, "CDF")}
            </th>
            <th className="num">{money(data.totalEngagementUsd ?? 0, "USD")}</th>
            <th className="num">{money(data.totalEngagement ?? 0, "CDF")}</th>
            <th className="num">{money(data.totalRealiseUsd ?? 0, "USD")}</th>
            <th className="num">{money(data.totalRealise, "CDF")}</th>
            <th className="num">{money(data.totalDisponibleUsd ?? 0, "USD")}</th>
            <th className="num">
              {money(
                data.totalDisponible ??
                  roundMoneySafe(data.totalPrevisionnel - data.totalRealise),
                "CDF"
              )}
            </th>
            <th className="num">
              {data.tauxGlobalUsd == null
                ? "—"
                : `${moneyBare(data.tauxGlobalUsd)} %`}
            </th>
            <th className="num">
              {data.tauxGlobal == null
                ? "—"
                : `${moneyBare(data.tauxGlobal)} %`}
            </th>
          </tr>
        </tfoot>
      </table>
      {data.notes ? <p className="page-sub">{data.notes}</p> : null}
      <p className="page-sub" style={{ marginTop: "0.75rem" }}>
        Budget saisi en <strong>USD</strong> puis en <strong>CDF</strong>, sans
        conversion. Chaque ligne indique Ressource ou Dépense. Le réalisé USD
        et le réalisé CDF restent séparés.{" "}
        <Link href="/parametres-budget">Modifier le budget</Link>
      </p>
      <p className="etat-formel-foot">
        Généré par DINAC Comptable — OHADA SYCEBNL — dépôt / contrôle.
      </p>
    </div>
  );
}

function ControlesBlock({ data }: { data: ControlesEtats }) {
  const triControles = useTriTableau(
    data.alertes,
    (a, cle) => {
      switch (cle) {
        case "controle":
          return a.titre;
        case "statut":
          return a.ok ? "OK" : "Écart";
        case "detail":
          return a.detail;
        default:
          return "";
      }
    }
  );
  return (
    <div className="panel etat-formel">
      <h2>Contrôles de recoupement</h2>
      <p className="page-sub">
        Même source (exercice, dates, projet) pour Balance, bilan,
        emplois–ressources, exploitation, trésorerie et projets. Alerte visible
        si un total diverge.
      </p>
      <p
        style={{
          color: data.toutOk ? "#1f5c3a" : "#8b2e2e",
          fontWeight: 600,
        }}
      >
        {data.toutOk
          ? "Tous les contrôles sont alignés. États validables."
          : "Écart détecté — validation, export et impression bloqués tant que les recoupements ne sont pas alignés."}
      </p>
      <table className="table">
        <thead>
          <tr>
            <ThTri
              cle="controle"
              tri={triControles.tri}
              onTri={triControles.changerTri}
            >
              Contrôle
            </ThTri>
            <ThTri
              cle="statut"
              tri={triControles.tri}
              onTri={triControles.changerTri}
            >
              Statut
            </ThTri>
            <ThTri
              cle="detail"
              tri={triControles.tri}
              onTri={triControles.changerTri}
            >
              Détail
            </ThTri>
          </tr>
        </thead>
        <tbody>
          {triControles.lignesTriees.map((a) => (
            <tr key={a.code}>
              <td>{a.titre}</td>
              <td style={{ color: a.ok ? "#1f5c3a" : "#8b2e2e", fontWeight: 600 }}>
                {a.ok ? "OK" : "Écart"}
              </td>
              <td>{a.detail}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function AnnexesBlock({
  annexes,
}: {
  annexes: NonNullable<Bilan["annexes"]>;
}) {
  const triAnnexes = useTriTableau(
    annexes.items,
    (a, cle) => {
      switch (cle) {
        case "ref":
          return a.code;
        case "note":
          return a.libelle;
        default:
          return "";
      }
    }
  );
  return (
    <div className="panel etat-formel">
      <div className="etat-formel-brand">DINAC · Comptabilité OHADA SYCEBNL</div>
      <h2>{annexes.titre}</h2>
      <table className="table">
        <thead>
          <tr>
            <ThTri
              cle="ref"
              tri={triAnnexes.tri}
              onTri={triAnnexes.changerTri}
            >
              Réf.
            </ThTri>
            <ThTri
              cle="note"
              tri={triAnnexes.tri}
              onTri={triAnnexes.changerTri}
            >
              Note
            </ThTri>
          </tr>
        </thead>
        <tbody>
          {triAnnexes.lignesTriees.map((a) => (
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

function LignesConsultationBlock({
  titre,
  lignes,
}: {
  titre: string;
  lignes: Ligne[];
}) {
  const tri = useTriTableau(
    lignes,
    (l, cle) => {
      switch (cle) {
        case "compte":
          return l.numero;
        case "libelle":
          return l.libelle;
        case "classe":
          return l.classe;
        case "devise":
          return (l.devise || "CDF").toUpperCase();
        case "debit":
          return montantDeviseTri(l.total_debit, l.devise);
        case "credit":
          return montantDeviseTri(l.total_credit, l.devise);
        case "solde":
          return montantDeviseTri(l.solde, l.devise);
        default:
          return "";
      }
    },
    {
      classe: "nombre",
      debit: "nombre",
      credit: "nombre",
      solde: "nombre",
    }
  );
  return (
    <div className="panel">
      <h2>{titre}</h2>
      <table className="table">
        <thead>
          <tr>
            <ThTri cle="compte" tri={tri.tri} onTri={tri.changerTri}>
              Compte
            </ThTri>
            <ThTri cle="libelle" tri={tri.tri} onTri={tri.changerTri}>
              Libellé
            </ThTri>
            <ThTri cle="classe" tri={tri.tri} onTri={tri.changerTri}>
              Classe
            </ThTri>
            <ThTri cle="devise" tri={tri.tri} onTri={tri.changerTri}>
              Devise
            </ThTri>
            <ThTri
              cle="debit"
              tri={tri.tri}
              onTri={tri.changerTri}
              className="num"
            >
              Débit
            </ThTri>
            <ThTri
              cle="credit"
              tri={tri.tri}
              onTri={tri.changerTri}
              className="num"
            >
              Crédit
            </ThTri>
            <ThTri
              cle="solde"
              tri={tri.tri}
              onTri={tri.changerTri}
              className="num"
            >
              Solde
            </ThTri>
          </tr>
        </thead>
        <tbody>
          {tri.lignesTriees.map((l) => {
            const devise = (l.devise || "CDF").toUpperCase();
            return (
              <tr key={`${titre}-${l.numero}-${devise}`}>
                <td>
                  <NumeroCompte numero={l.numero} />
                </td>
                <td>{l.libelle}</td>
                <td>{l.classe}</td>
                <td>{devise}</td>
                <td className="num">
                  {money(
                    Number(l.total_debit),
                    devise === "USD" ? "USD" : "CDF"
                  )}
                </td>
                <td className="num">
                  {money(
                    Number(l.total_credit),
                    devise === "USD" ? "USD" : "CDF"
                  )}
                </td>
                <td className="num">
                  {money(Number(l.solde), devise === "USD" ? "USD" : "CDF")}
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
      </table>
    </div>
  );
}

function deviseLigneEtat(l: { devise?: string }) {
  return String(l.devise || "CDF").toUpperCase() === "USD" ? "USD" : "CDF";
}

function totauxCdrNatif(lignes: Ligne[]) {
  let chargesCdf = 0;
  let chargesUsd = 0;
  let produitsCdf = 0;
  let produitsUsd = 0;
  for (const l of lignes) {
    const usd = deviseLigneEtat(l) === "USD";
    if (l.classe === 6) {
      const montant = Number(l.total_debit) - Number(l.total_credit);
      if (usd) chargesUsd += montant;
      else chargesCdf += montant;
    }
    if (l.classe === 7) {
      const montant = Number(l.total_credit) - Number(l.total_debit);
      if (usd) produitsUsd += montant;
      else produitsCdf += montant;
    }
  }
  return {
    chargesCdf,
    chargesUsd,
    produitsCdf,
    produitsUsd,
    resultatCdf: produitsCdf - chargesCdf,
    resultatUsd: produitsUsd - chargesUsd,
  };
}

function CdrBlock({
  lignes,
  totalChargesN1,
  totalProduitsN1,
  resultatN1,
}: {
  lignes: Ligne[];
  totalChargesN1?: number;
  totalProduitsN1?: number;
  resultatN1?: number;
}) {
  const totaux = totauxCdrNatif(lignes);
  const tri = useTriTableau(
    lignes,
    (l, cle) => {
      switch (cle) {
        case "compte":
          return l.numero;
        case "libelle":
          return l.libelle;
        case "classe":
          return l.classe;
        case "devise":
          return deviseLigneEtat(l);
        case "debit":
          return montantDeviseTri(l.total_debit, l.devise);
        case "credit":
          return montantDeviseTri(l.total_credit, l.devise);
        case "solde":
          return montantDeviseTri(l.solde, l.devise);
        default:
          return "";
      }
    },
    {
      classe: "nombre",
      debit: "nombre",
      credit: "nombre",
      solde: "nombre",
    }
  );
  return (
    <div className="panel etat-formel">
      <div className="etat-formel-brand">
        DINAC · Comptabilité OHADA SYCEBNL
      </div>
      <h2>Compte de résultat (CDR) — classes 6 et 7</h2>
      <p className="muted">USD et CDF restent séparés. Aucun total ne mélange les deux devises.</p>
      <table className="table">
        <thead>
          <tr>
            <ThTri cle="compte" tri={tri.tri} onTri={tri.changerTri}>
              Compte
            </ThTri>
            <ThTri cle="libelle" tri={tri.tri} onTri={tri.changerTri}>
              Libellé
            </ThTri>
            <ThTri cle="classe" tri={tri.tri} onTri={tri.changerTri}>
              Classe
            </ThTri>
            <ThTri cle="devise" tri={tri.tri} onTri={tri.changerTri}>
              Devise
            </ThTri>
            <ThTri
              cle="debit"
              tri={tri.tri}
              onTri={tri.changerTri}
              className="num"
            >
              Débit
            </ThTri>
            <ThTri
              cle="credit"
              tri={tri.tri}
              onTri={tri.changerTri}
              className="num"
            >
              Crédit
            </ThTri>
            <ThTri
              cle="solde"
              tri={tri.tri}
              onTri={tri.changerTri}
              className="num"
            >
              Solde
            </ThTri>
          </tr>
        </thead>
        <tbody>
          {tri.lignesTriees.map((l) => {
            const devise = deviseLigneEtat(l);
            return (
              <tr key={`cdr-${l.numero}-${devise}`}>
                <td>
                  <NumeroCompte numero={l.numero} />
                </td>
                <td>{l.libelle}</td>
                <td>{l.classe}</td>
                <td>{devise}</td>
                <td className="num">{money(Number(l.total_debit), devise)}</td>
                <td className="num">{money(Number(l.total_credit), devise)}</td>
                <td className="num">{money(Number(l.solde), devise)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <div className="grid-form" style={{ marginTop: "0.75rem" }}>
        <div>
          <span className="muted">Total charges N</span>
          <div className="num">{money(totaux.chargesUsd, "USD")}</div>
          <div className="num">{money(totaux.chargesCdf, "CDF")}</div>
          {typeof totalChargesN1 === "number" ? (
            <div className="muted">N−1 : {money(totalChargesN1, "CDF")}</div>
          ) : null}
        </div>
        <div>
          <span className="muted">Total produits N</span>
          <div className="num">{money(totaux.produitsUsd, "USD")}</div>
          <div className="num">{money(totaux.produitsCdf, "CDF")}</div>
          {typeof totalProduitsN1 === "number" ? (
            <div className="muted">N−1 : {money(totalProduitsN1, "CDF")}</div>
          ) : null}
        </div>
        <div>
          <span className="muted">Résultat N</span>
          <div className="num">
            <strong>{money(totaux.resultatUsd, "USD")}</strong>
          </div>
          <div className="num">
            <strong>{money(totaux.resultatCdf, "CDF")}</strong>
          </div>
          {typeof resultatN1 === "number" ? (
            <div className="muted">N−1 : {money(resultatN1, "CDF")}</div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export function EtatsClient({
  type,
  dateDebut,
  dateFin,
  axeProjetId,
  axeFondsId,
  axeBailleurId,
  axesProjet,
  axesFonds,
  axesBailleur,
  lignes,
  lignesBalance = [],
  bilan,
  emploisRessources,
  compteExploitation,
  recoTresorerie,
  executionBudgetaire,
  controles,
  totalChargesN1,
  totalProduitsN1,
  resultatN1,
}: {
  type: string;
  dateDebut: string;
  dateFin: string;
  axeProjetId: string;
  axeFondsId: string;
  axeBailleurId: string;
  axesProjet: AxeProjet[];
  axesFonds: AxeProjet[];
  axesBailleur: AxeProjet[];
  lignes: Ligne[];
  lignesBalance?: Ligne[];
  bilan: Bilan | null;
  emploisRessources: EmploisRessources | null;
  compteExploitation: CompteExploitation | null;
  recoTresorerie: RecoTresorerie | null;
  executionBudgetaire: ExecutionBudgetaire | null;
  controles?: ControlesEtats | null;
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
    const projet = String(fd.get("axeProjetId") || "");
    const fonds = String(fd.get("axeFondsId") || "");
    const bailleur = String(fd.get("axeBailleurId") || "");
    if (d) q.set("debut", d);
    if (f) q.set("fin", f);
    if (projet) q.set("projet", projet);
    if (fonds) q.set("fonds", fonds);
    if (bailleur) q.set("bailleur", bailleur);
    router.push(`/etats?${q.toString()}`);
  }

  const exportQs = (() => {
    const q = new URLSearchParams();
    if (dateDebut) q.set("debut", dateDebut);
    if (dateFin) q.set("fin", dateFin);
    if (axeProjetId) q.set("projet", axeProjetId);
    if (axeFondsId) q.set("fonds", axeFondsId);
    if (axeBailleurId) q.set("bailleur", axeBailleurId);
    const s = q.toString();
    return s ? `?${s}` : "";
  })();

  const exportTypeMap: Record<string, string> = {
    bilan: "bilan",
    "emplois-ressources": "emplois-ressources",
    "execution-budgetaire": "execution-budgetaire",
    "reco-tresorerie": "reco-tresorerie",
    "compte-exploitation": "compte-exploitation",
    cdr: "cdr",
    balance: "balance",
  };
  const exportType = exportTypeMap[type] || "bilan";
  const exportLabel =
    type === "execution-budgetaire"
      ? "Export exécution CSV"
      : type === "reco-tresorerie"
        ? "Export trésorerie CSV"
        : type === "compte-exploitation"
          ? "Export exploitation CSV"
          : type === "emplois-ressources"
            ? "Export emplois–ressources CSV"
            : type === "bilan" || type === "tout"
              ? "Export Bilan CSV"
              : type === "cdr"
                ? "Export CDR CSV"
                : "Export CSV";

  function printDoc() {
    if (controles && !controles.toutOk) {
      window.alert(
        "État non validable : les contrôles de recoupement ne sont pas alignés. Corrigez les écarts avant impression ou clôture."
      );
      return;
    }
    document.body.classList.add("print-etats");
    window.print();
    setTimeout(() => document.body.classList.remove("print-etats"), 400);
  }

  const showBilan = (type === "bilan" || tout) && !!bilan;
  const showEr = (type === "emplois-ressources" || tout) && !!emploisRessources;
  const showExec =
    (type === "execution-budgetaire" || tout) && !!executionBudgetaire;
  const showReco = (type === "reco-tresorerie" || tout) && !!recoTresorerie;
  const showExpl =
    (type === "compte-exploitation" || tout) && !!compteExploitation;
  const showCdr = type === "cdr";
  const showAnnexes = (type === "annexes" || tout) && !!bilan?.annexes;
  const showBalance = type === "balance";
  const showSituation = type === "situation";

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
            État SYCEBNL
            <select name="type" defaultValue={type}>
              {TYPES_SYCEBNL.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
              <option value="tout">Tout voir (5 états)</option>
              <optgroup label="Autres consultations">
                <option value="cdr">Compte de résultat (CDR)</option>
                <option value="annexes">Annexes / notes</option>
                <option value="balance">Balance générale</option>
                <option value="situation">Situation (classes 1–5)</option>
              </optgroup>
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
            {axesProjet.length > 0 ? (
              <select name="axeProjetId" defaultValue={axeProjetId}>
                <option value="">Tous les projets</option>
                {axesProjet.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.code} — {a.libelle}
                  </option>
                ))}
              </select>
            ) : (
              <span className="page-sub">
                Aucun projet actif —{" "}
                <Link href="/parametres-projets">Paramètres → Projets</Link>
              </span>
            )}
          </label>
          <label>
            Fonds
            <select name="axeFondsId" defaultValue={axeFondsId}>
              <option value="">Tous les fonds</option>
              {axesFonds.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.code} — {a.libelle}
                </option>
              ))}
            </select>
          </label>
          <label>
            Bailleur
            <select name="axeBailleurId" defaultValue={axeBailleurId}>
              <option value="">Tous les bailleurs</option>
              {axesBailleur.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.code} — {a.libelle}
                </option>
              ))}
            </select>
          </label>
          <button className="btn" type="submit">
            Afficher
          </button>
          {type !== "annexes" ? (
            controles && !controles.toutOk ? (
              <span className="btn secondary" aria-disabled="true">
                Export bloqué (écarts)
              </span>
            ) : (
              <Link
                className="btn secondary"
                href={`/api/export/${exportType}${exportQs}`}
              >
                {exportLabel}
              </Link>
            )
          ) : null}
          {(type === "bilan" || type === "tout") &&
          !(controles && !controles.toutOk) ? (
            <>
              <Link
                className="btn secondary"
                href={`/api/export/bilan${exportQs}${exportQs ? "&" : "?"}forme=legal`}
              >
                Export bilan légal (francs)
              </Link>
              <Link
                className="btn secondary"
                href={`/api/export/bilan${exportQs}${exportQs ? "&" : "?"}forme=complet&devise=CDF`}
              >
                Export bilan complet CDF
              </Link>
              <Link
                className="btn secondary"
                href={`/api/export/bilan${exportQs}${exportQs ? "&" : "?"}forme=complet&devise=USD`}
              >
                Export bilan complet USD
              </Link>
              <Link
                className="btn secondary"
                href={`/api/export/bilan${exportQs}${exportQs ? "&" : "?"}forme=complet&devise=DEUX`}
              >
                Export bilan complet USD et CDF
              </Link>
            </>
          ) : null}
          <button className="btn secondary" type="button" onClick={printDoc}>
            Imprimer / PDF
          </button>
          {type !== "tout" ? (
            <Link
              className="btn secondary"
              href={`/etats?type=tout${dateDebut ? `&debut=${dateDebut}` : ""}${
                dateFin ? `&fin=${dateFin}` : ""
              }${axeProjetId ? `&projet=${axeProjetId}` : ""}${
                axeFondsId ? `&fonds=${axeFondsId}` : ""
              }${axeBailleurId ? `&bailleur=${axeBailleurId}` : ""}`}
            >
              Voir les cinq états
            </Link>
          ) : (
            <button className="btn secondary" type="button" onClick={printDoc}>
              Imprimer les cinq états
            </button>
          )}
          <Link className="btn secondary" href="/parametres-budget">
            Budget
          </Link>
        </form>
        <p className="page-sub" style={{ marginTop: "0.75rem" }}>
          Cinq états SYCEBNL projet / ONG : emplois–ressources, exécution
          budgétaire, réconciliation trésorerie, bilan, compte d’exploitation
          (solde opérations = 0, hors amortissements). Montants natifs CDF et
          USD.
        </p>
      </div>

      {controles ? <ControlesBlock data={controles} /> : null}

      {showEr && emploisRessources ? (
        <EmploisRessourcesBlock data={emploisRessources} />
      ) : null}

      {showExec && executionBudgetaire ? (
        <ExecutionBudgetaireBlock data={executionBudgetaire} />
      ) : null}

      {showReco && recoTresorerie ? (
        <RecoTresorerieBlock data={recoTresorerie} />
      ) : null}

      {showBilan && bilan ? (
        <BilanBlock bilan={bilan} comparatif={comparatif} />
      ) : null}

      {showExpl && compteExploitation ? (
        <CompteExploitationBlock data={compteExploitation} />
      ) : null}

      {showCdr ? (
        <CdrBlock
          lignes={lignes}
          totalChargesN1={totalChargesN1}
          totalProduitsN1={totalProduitsN1}
          resultatN1={resultatN1}
        />
      ) : null}

      {showAnnexes && bilan?.annexes ? (
        <AnnexesBlock annexes={bilan.annexes} />
      ) : null}

      {showBalance ? (
        <LignesConsultationBlock titre="Balance générale" lignes={lignes} />
      ) : null}

      {showSituation ? (
        <LignesConsultationBlock
          titre="Situation — classes 1 à 5"
          lignes={lignes}
        />
      ) : null}

      {tout && lignesBalance.length > 0 ? (
        <LignesConsultationBlock
          titre="Balance générale (aperçu)"
          lignes={lignesBalance}
        />
      ) : null}
    </>
  );
}
