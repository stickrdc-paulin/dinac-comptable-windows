"use client";

import { Fragment } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  formatMoneyNumber,
  formatMontantDevise,
  type DeviseCode,
} from "@/lib/currency";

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
  variation?: number | null;
};

type BilanPoste = {
  code: string;
  libelle: string;
  montant: number;
  montantCdf?: number | null;
  montantUsd?: number | null;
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
    variation?: number | null;
    postes: BilanPoste[];
  };
  passif: {
    total: number;
    totalCdf?: number | null;
    totalUsd?: number | null;
    totalN1?: number | null;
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
  nature?: string;
  code?: string;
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
  lignesChargesExclues: LigneMontant[];
  totalChargesExclues: number;
};

type CompteTresoLigne = {
  numero: string;
  libelle: string;
  famille: string;
  ouverture: number;
  debits: number;
  credits: number;
  cloture: number;
};

type RecoTresorerie = {
  titre: string;
  norme: string;
  lignes: CompteTresoLigne[];
  totalOuverture: number;
  totalDebits: number;
  totalCredits: number;
  totalCloture: number;
  equilibreMouvements: boolean;
  banques: { ouverture: number; debits: number; credits: number; cloture: number };
  caisse: { ouverture: number; debits: number; credits: number; cloture: number };
  mobile: { ouverture: number; debits: number; credits: number; cloture: number };
};

type BudgetExecLigne = {
  id: string;
  code: string;
  libelle: string;
  compte_prefixe: string;
  previsionnel: number;
  decaissement?: number;
  engagement?: number;
  realisation?: number;
  disponible?: number;
  realise: number;
  ecart: number;
  tauxExecution: number | null;
};

type ExecutionBudgetaire = {
  titre: string;
  norme: string;
  lignes: BudgetExecLigne[];
  totalPrevisionnel: number;
  totalDecaissement?: number;
  totalEngagement?: number;
  totalRealise: number;
  totalDisponible?: number;
  totalEcart: number;
  tauxGlobal: number | null;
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
  total,
  totalCdf,
  totalUsd,
  totalN1,
  variation,
  comparatif,
}: {
  titre: string;
  postes: BilanPoste[];
  total: number;
  totalCdf?: number | null;
  totalUsd?: number | null;
  totalN1?: number | null;
  variation?: number | null;
  comparatif?: boolean;
}) {
  const colSpanLabel = 2;
  return (
    <div className="panel">
      <h2>{titre}</h2>
      <table className="table">
        <thead>
          {comparatif ? (
            <tr>
              <th>N°</th>
              <th>Poste / compte</th>
              <th className="num">N</th>
              <th className="num">N−1</th>
              <th className="num">Var.</th>
            </tr>
          ) : (
            <tr>
              <th>N°</th>
              <th>Poste / compte</th>
              <th className="num">CDF</th>
              <th className="num">USD</th>
            </tr>
          )}
        </thead>
        <tbody>
          {postes.map((p) => (
            <Fragment key={`p-${p.code}`}>
              <tr>
                <td colSpan={colSpanLabel}>
                  <strong>{p.libelle}</strong>
                </td>
                {comparatif ? (
                  <>
                    <td className="num">
                      <strong>{money(p.montant)}</strong>
                    </td>
                    <td className="num">
                      <strong>{money(p.montantN1 || 0)}</strong>
                    </td>
                    <td className="num">
                      <strong>{money(p.variation || 0)}</strong>
                    </td>
                  </>
                ) : (
                  <>
                    <td className="num">
                      <strong>
                        {fmtBilanCell(
                          p.montantCdf != null ? p.montantCdf : 0,
                          "CDF"
                        )}
                      </strong>
                    </td>
                    <td className="num">
                      <strong>{fmtBilanCell(p.montantUsd, "USD")}</strong>
                    </td>
                  </>
                )}
              </tr>
              {p.lignes.map((l) => {
                // Natifs uniquement (jamais la contrevaleur `montant` en colonne CDF).
                const cdfAffiche =
                  l.montantCdf != null ? l.montantCdf : 0;
                const usdAffiche =
                  l.montantUsd != null ? l.montantUsd : 0;
                return (
                  <tr key={`${p.code}-${l.numero}`}>
                    <td>{l.numero}</td>
                    <td>{l.libelle}</td>
                    {comparatif ? (
                      <>
                        <td className="num">{money(l.montant)}</td>
                        <td className="num">{money(l.montantN1 || 0)}</td>
                        <td className="num">{money(l.variation || 0)}</td>
                      </>
                    ) : (
                      <>
                        <td className="num">
                          {fmtBilanCell(cdfAffiche, "CDF")}
                        </td>
                        <td className="num">
                          {fmtBilanCell(usdAffiche, "USD")}
                        </td>
                      </>
                    )}
                  </tr>
                );
              })}
            </Fragment>
          ))}
          <tr>
            <td colSpan={colSpanLabel}>
              <strong>Total {titre.toLowerCase()}</strong>
            </td>
            {comparatif ? (
              <>
                <td className="num">
                  <strong>{money(total)}</strong>
                </td>
                <td className="num">
                  <strong>{money(totalN1 || 0)}</strong>
                </td>
                <td className="num">
                  <strong>{money(variation || 0)}</strong>
                </td>
              </>
            ) : (
              <>
                <td className="num">
                  <strong>{money(totalCdf != null ? totalCdf : total, "CDF")}</strong>
                </td>
                <td className="num">
                  <strong>{fmtBilanCell(totalUsd, "USD")}</strong>
                </td>
              </>
            )}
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
        <p
          style={{
            color: bilan.equilibre ? "#1f5c3a" : "#8b2e2e",
            fontWeight: 600,
          }}
        >
          {bilan.equilibre
            ? "Bilan équilibré (actif = passif en CDF et en USD)"
            : `Bilan déséquilibré — écart CDF : ${money(bilan.ecartCdf ?? bilan.ecart, "CDF")} · écart USD : ${money(bilan.ecartUsd ?? 0, "USD")}. Vérifiez les écritures (chaque devise doit équilibrer) et les comptes inactifs avec solde.`}
        </p>
        {bilan.multiDevises && bilan.tresorerie ? (
          <p className="page-sub" style={{ marginBottom: 0 }}>
            Soldes natifs (comme la Balance) — trésorerie{" "}
            <strong>{money(bilan.tresorerie.CDF, "CDF")}</strong> ·{" "}
            <strong>{money(bilan.tresorerie.USD, "USD")}</strong>
            {" "}· colonnes CDF|USD = natifs réels (pas de contrevaleur fictive) ;
            totaux Actif=Passif en CDF et en USD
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
          totalCdf={bilan.actif.totalCdf}
          totalUsd={bilan.actif.totalUsd}
          totalN1={bilan.actif.totalN1}
          variation={bilan.actif.variation}
          comparatif={comparatif}
        />
        <BilanTable
          titre="PASSIF"
          postes={bilan.passif.postes}
          total={bilan.passif.total}
          totalCdf={bilan.passif.totalCdf}
          totalUsd={bilan.passif.totalUsd}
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

function EmploisRessourcesBlock({ data }: { data: EmploisRessources }) {
  return (
    <div className="panel etat-formel">
      <div className="etat-formel-brand">DINAC · Comptabilité OHADA SYCEBNL</div>
      <h2>{data.titre}</h2>
      <p className="page-sub">{data.norme}</p>
      <div className="grid-form" style={{ marginBottom: "1rem" }}>
        <div>
          <span className="muted">I. Ressources (FA–FD)</span>
          <div className="num">{money(data.totalRessources ?? data.ressources)}</div>
        </div>
        <div>
          <span className="muted">II. Emplois (caisse, notes 2–8)</span>
          <div className="num">{money(data.totalEmplois ?? data.emplois)}</div>
        </div>
        <div>
          <span className="muted">III. Excédent / déficit (GV)</span>
          <div className="num">
            {money(data.excedentDeficit ?? data.solde)}
          </div>
        </div>
        <div>
          <span className="muted">IV. Fonds dispo début (GW)</span>
          <div className="num">{money(data.fondsDisponibleDebut ?? 0)}</div>
        </div>
        <div>
          <span className="muted">V. Net encaissé disponible (GX)</span>
          <div className="num">{money(data.montantNetEncaisse ?? 0)}</div>
        </div>
        <div>
          <span className="muted">VI. Fonds dispo fin (GY)</span>
          <div className="num">{money(data.fondsDisponibleFin ?? 0)}</div>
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
            ? "VII. Contrôle OK : total V = total VI."
            : "VII. Écart de contrôle V ≠ VI — vérifier trésorerie / axes."}
        </p>
      ) : null}
      <table className="table">
        <thead>
          <tr>
            <th>Côté</th>
            <th>Code</th>
            <th>Compte</th>
            <th>Libellé</th>
            <th>Nature</th>
            <th className="num">Montant</th>
          </tr>
        </thead>
        <tbody>
          {data.lignesRessources.map((l) => (
            <tr key={`r-${l.numero}`}>
              <td>Ressource</td>
              <td>{l.code || ""}</td>
              <td>{l.numero}</td>
              <td>{l.libelle}</td>
              <td>{l.nature}</td>
              <td className="num">{money(l.montant)}</td>
            </tr>
          ))}
          {data.lignesEmplois.map((l) => (
            <tr key={`e-${l.numero}`}>
              <td>Emploi</td>
              <td>{l.code || ""}</td>
              <td>{l.numero}</td>
              <td>{l.libelle}</td>
              <td>{l.nature}</td>
              <td className="num">{money(l.montant)}</td>
            </tr>
          ))}
          {data.lignesRessources.length === 0 &&
          data.lignesEmplois.length === 0 ? (
            <tr>
              <td colSpan={6} className="muted">
                Aucun mouvement emplois / ressources sur la période.
              </td>
            </tr>
          ) : null}
        </tbody>
        <tfoot>
          <tr>
            <th colSpan={5}>I. Total ressources</th>
            <th className="num">{money(data.ressources)}</th>
          </tr>
          <tr>
            <th colSpan={5}>II. Total emplois (après notes 2–8)</th>
            <th className="num">{money(data.emplois)}</th>
          </tr>
          <tr>
            <th colSpan={5}>III. Excédent / déficit (I − II)</th>
            <th className="num">{money(data.solde)}</th>
          </tr>
        </tfoot>
      </table>
      {data.retraitements && data.retraitements.length > 0 ? (
        <>
          <h3 style={{ marginTop: "1.25rem" }}>Retraitements App. 21 (2)–(8)</h3>
          <table className="table">
            <thead>
              <tr>
                <th>Note</th>
                <th>Libellé</th>
                <th>Cible</th>
                <th className="num">Hausse dettes / mvt (déduit)</th>
              </tr>
            </thead>
            <tbody>
              {data.retraitements.map((r) => (
                <tr key={`${r.note}-${r.cible}`}>
                  <td>{r.note}</td>
                  <td>{r.libelle}</td>
                  <td>{r.cible}</td>
                  <td className="num">{money(r.montant)}</td>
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
  return (
    <div className="panel etat-formel">
      <div className="etat-formel-brand">DINAC · Comptabilité OHADA SYCEBNL</div>
      <h2>{data.titre}</h2>
      <p className="page-sub">{data.norme}</p>
      <p
        style={{
          color: data.equilibre
            ? "#1f5c3a"
            : data.soldeOperations < 0
              ? "#8b2e2e"
              : "#6b4e16",
          fontWeight: 600,
        }}
      >
        {data.equilibre
          ? "Solde des opérations de l’exercice = 0 (conforme SYCEBNL projet)."
          : data.soldeOperations < 0
            ? `Alerte déficit : solde des opérations = ${money(data.soldeOperations)}. Vérifier la neutralisation 462→702 (App. 8) ou un produit saisi au débit.`
            : `Ressources > charges (${money(data.soldeOperations)}) : fonds reçus non encore employés — normal tant que les dépenses / 702 n’ont pas été constatés. Solde cible = 0 en fin de cycle.`}
      </p>
      <table className="table">
        <thead>
          <tr>
            <th>Côté</th>
            <th>Compte</th>
            <th>Libellé</th>
            <th className="num">Montant</th>
          </tr>
        </thead>
        <tbody>
          {data.lignesCharges.map((l) => (
            <tr key={`c-${l.numero}`}>
              <td>Charge</td>
              <td>{l.numero}</td>
              <td>{l.libelle}</td>
              <td className="num">{money(l.montant)}</td>
            </tr>
          ))}
          {data.lignesRessources.map((l) => (
            <tr key={`p-${l.numero}`}>
              <td>Ressource</td>
              <td>{l.numero}</td>
              <td>{l.libelle}</td>
              <td className="num">{money(l.montant)}</td>
            </tr>
          ))}
          {data.lignesCharges.length === 0 &&
          data.lignesRessources.length === 0 ? (
            <tr>
              <td colSpan={4} className="muted">
                Aucun mouvement d’exploitation sur la période.
              </td>
            </tr>
          ) : null}
        </tbody>
        <tfoot>
          <tr>
            <th colSpan={3}>Total charges (hors amort. / dépréc.)</th>
            <th className="num">{money(data.totalCharges)}</th>
          </tr>
          <tr>
            <th colSpan={3}>Total ressources</th>
            <th className="num">{money(data.totalRessources)}</th>
          </tr>
          <tr>
            <th colSpan={3}>Solde des opérations de l’exercice</th>
            <th className="num">{money(data.soldeOperations)}</th>
          </tr>
        </tfoot>
      </table>
      {data.lignesChargesExclues.length > 0 ? (
        <p className="page-sub" style={{ marginTop: "0.75rem" }}>
          Exclus (amortissements / dépréciations) :{" "}
          {money(data.totalChargesExclues)} —{" "}
          {data.lignesChargesExclues
            .map((l) => `${l.numero} ${l.libelle}`)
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
  return (
    <div className="panel etat-formel">
      <div className="etat-formel-brand">DINAC · Comptabilité OHADA SYCEBNL</div>
      <h2>{data.titre}</h2>
      <p className="page-sub">{data.norme}</p>
      <div className="grid-form" style={{ marginBottom: "1rem" }}>
        <div>
          <span className="muted">Banques — clôture</span>
          <div className="num">{money(data.banques.cloture)}</div>
        </div>
        <div>
          <span className="muted">Caisse — clôture</span>
          <div className="num">{money(data.caisse.cloture)}</div>
        </div>
        <div>
          <span className="muted">Mobile Money — clôture</span>
          <div className="num">{money(data.mobile.cloture)}</div>
        </div>
        <div>
          <span className="muted">Total trésorerie clôture</span>
          <div className="num">
            <strong>{money(data.totalCloture)}</strong>
          </div>
        </div>
      </div>
      <table className="table">
        <thead>
          <tr>
            <th>Compte</th>
            <th>Libellé</th>
            <th>Famille</th>
            <th className="num">Ouverture</th>
            <th className="num">Débits</th>
            <th className="num">Crédits</th>
            <th className="num">Clôture</th>
          </tr>
        </thead>
        <tbody>
          {data.lignes.map((l) => (
            <tr key={l.numero}>
              <td>{l.numero}</td>
              <td>{l.libelle}</td>
              <td>{l.famille}</td>
              <td className="num">{money(l.ouverture)}</td>
              <td className="num">{money(l.debits)}</td>
              <td className="num">{money(l.credits)}</td>
              <td className="num">{money(l.cloture)}</td>
            </tr>
          ))}
          {data.lignes.length === 0 ? (
            <tr>
              <td colSpan={7} className="muted">
                Aucun mouvement de trésorerie sur la période.
              </td>
            </tr>
          ) : null}
        </tbody>
        <tfoot>
          <tr>
            <th colSpan={3}>Totaux</th>
            <th className="num">{money(data.totalOuverture)}</th>
            <th className="num">{money(data.totalDebits)}</th>
            <th className="num">{money(data.totalCredits)}</th>
            <th className="num">{money(data.totalCloture)}</th>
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
            <th>Code</th>
            <th>Ligne budgétaire</th>
            <th>Préfixe</th>
            <th className="num">Budget</th>
            <th className="num">Décaissement</th>
            <th className="num">Engagement</th>
            <th className="num">Réalisation</th>
            <th className="num">Disponible</th>
            <th className="num">Exéc. %</th>
          </tr>
        </thead>
        <tbody>
          {data.lignes.map((l) => {
            const decaissement = l.decaissement ?? l.realise;
            const engagement = l.engagement ?? 0;
            const realisation = l.realisation ?? l.realise;
            const disponible =
              l.disponible ?? roundMoneySafe(l.previsionnel - realisation);
            return (
              <tr key={l.id}>
                <td>{l.code}</td>
                <td>{l.libelle}</td>
                <td>{l.compte_prefixe}</td>
                <td className="num">{money(l.previsionnel)}</td>
                <td className="num">{money(decaissement)}</td>
                <td className="num">{money(engagement)}</td>
                <td className="num">{money(realisation)}</td>
                <td className="num">{money(disponible)}</td>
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
            <th colSpan={3}>Totaux</th>
            <th className="num">{money(data.totalPrevisionnel)}</th>
            <th className="num">
              {money(data.totalDecaissement ?? data.totalRealise)}
            </th>
            <th className="num">{money(data.totalEngagement ?? 0)}</th>
            <th className="num">{money(data.totalRealise)}</th>
            <th className="num">
              {money(
                data.totalDisponible ??
                  roundMoneySafe(data.totalPrevisionnel - data.totalRealise)
              )}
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
        Réalisé = mouvements des comptes dont le numéro commence par le préfixe
        (contrevaleur CDF).{" "}
        <Link href="/parametres-budget">Modifier le budget</Link>
      </p>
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
      <div className="etat-formel-brand">DINAC · Comptabilité OHADA SYCEBNL</div>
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

function LignesConsultationBlock({
  titre,
  lignes,
}: {
  titre: string;
  lignes: Ligne[];
}) {
  return (
    <div className="panel">
      <h2>{titre}</h2>
      <table className="table">
        <thead>
          <tr>
            <th>Compte</th>
            <th>Libellé</th>
            <th>Classe</th>
            <th>Devise</th>
            <th className="num">Débit</th>
            <th className="num">Crédit</th>
            <th className="num">Solde</th>
          </tr>
        </thead>
        <tbody>
          {lignes.map((l) => {
            const devise = (l.devise || "CDF").toUpperCase();
            return (
              <tr key={`${titre}-${l.numero}`}>
                <td>{l.numero}</td>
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

export function EtatsClient({
  type,
  dateDebut,
  dateFin,
  axeProjetId,
  axesProjet,
  lignes,
  lignesBalance = [],
  totalCharges,
  totalProduits,
  resultat,
  bilan,
  emploisRessources,
  compteExploitation,
  recoTresorerie,
  executionBudgetaire,
  totalChargesN1,
  totalProduitsN1,
  resultatN1,
}: {
  type: string;
  dateDebut: string;
  dateFin: string;
  axeProjetId: string;
  axesProjet: AxeProjet[];
  lignes: Ligne[];
  lignesBalance?: Ligne[];
  totalCharges: number;
  totalProduits: number;
  resultat: number;
  bilan: Bilan | null;
  emploisRessources: EmploisRessources | null;
  compteExploitation: CompteExploitation | null;
  recoTresorerie: RecoTresorerie | null;
  executionBudgetaire: ExecutionBudgetaire | null;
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
    if (d) q.set("debut", d);
    if (f) q.set("fin", f);
    if (projet) q.set("projet", projet);
    router.push(`/etats?${q.toString()}`);
  }

  const exportQs = (() => {
    const q = new URLSearchParams();
    if (dateDebut) q.set("debut", dateDebut);
    if (dateFin) q.set("fin", dateFin);
    if (axeProjetId) q.set("projet", axeProjetId);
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
          <button className="btn" type="submit">
            Afficher
          </button>
          {type !== "annexes" ? (
            <Link
              className="btn secondary"
              href={`/api/export/${exportType}${exportQs}`}
            >
              {exportLabel}
            </Link>
          ) : null}
          <button className="btn secondary" type="button" onClick={printDoc}>
            Imprimer / PDF
          </button>
          <Link className="btn secondary" href="/parametres-budget">
            Budget
          </Link>
        </form>
        <p className="page-sub" style={{ marginTop: "0.75rem" }}>
          Cinq états SYCEBNL projet / ONG : emplois–ressources, exécution
          budgétaire, réconciliation trésorerie, bilan, compte d’exploitation
          (solde opérations = 0, hors amortissements).
        </p>
      </div>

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
        <div className="panel etat-formel">
          <div className="etat-formel-brand">
            DINAC · Comptabilité OHADA SYCEBNL
          </div>
          <h2>Compte de résultat (CDR) — classes 6 et 7</h2>
          <table className="table">
            <thead>
              <tr>
                <th>Compte</th>
                <th>Libellé</th>
                <th>Classe</th>
                <th className="num">Débit</th>
                <th className="num">Crédit</th>
                <th className="num">Solde</th>
              </tr>
            </thead>
            <tbody>
              {lignes.map((l) => (
                <tr key={`cdr-${l.numero}`}>
                  <td>{l.numero}</td>
                  <td>{l.libelle}</td>
                  <td>{l.classe}</td>
                  <td className="num">
                    {money(Number(l.total_debit), "CDF")}
                  </td>
                  <td className="num">
                    {money(Number(l.total_credit), "CDF")}
                  </td>
                  <td className="num">{money(Number(l.solde), "CDF")}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="grid-form" style={{ marginTop: "0.75rem" }}>
            <div>
              <span className="muted">Total charges N</span>
              <div className="num">{money(totalCharges, "CDF")}</div>
              {typeof totalChargesN1 === "number" ? (
                <div className="muted">
                  N−1 : {money(totalChargesN1, "CDF")}
                </div>
              ) : null}
            </div>
            <div>
              <span className="muted">Total produits N</span>
              <div className="num">{money(totalProduits, "CDF")}</div>
              {typeof totalProduitsN1 === "number" ? (
                <div className="muted">
                  N−1 : {money(totalProduitsN1, "CDF")}
                </div>
              ) : null}
            </div>
            <div>
              <span className="muted">Résultat N</span>
              <div className="num">
                <strong>{money(resultat, "CDF")}</strong>
              </div>
              {typeof resultatN1 === "number" ? (
                <div className="muted">N−1 : {money(resultatN1, "CDF")}</div>
              ) : null}
            </div>
          </div>
        </div>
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
