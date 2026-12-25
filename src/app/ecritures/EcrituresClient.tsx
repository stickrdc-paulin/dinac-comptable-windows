"use client";

import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  buildLignesChange,
  buildLignesReglement,
  estCompteReglementAvecEcartChange,
  buildLignesSommeUnique,
  cdfPourCouvrirUsd,
  estContrepartieSalaire,
  DeviseCode,
  formatMontantDevise,
  montantChampSaisie,
  nombreMontantSaisi,
  soldeApresLignes,
  isBalancedNatifParDevise,
  normalizeDevise,
  roundMoney,
  usdPourCouvrirCdf,
  type SensChange,
  type SensReglement,
} from "@/lib/currency";
import { montantsReglementAuto } from "@/lib/change-auto";
import {
  isCompteTresorerieDisponible,
  sortieNettePiece,
} from "@/lib/fonds-prealables";
import { libelleCompteChoix } from "@/lib/compte-hierarchie";
import {
  depensePhasePermiseADate,
  libellePhaseProjet,
  phraseDatesProjet,
} from "@/lib/projet-periode";
import {
  isCompteFondsAdmin,
  isCompteQuotePart702,
  isCompteRessource,
} from "@/lib/sycebnl-rules.js";
import { beginSubmit, endSubmit } from "@/lib/submit-guard";
import { proposerLigneDepense, refusMontantAuDelaSolde } from "@/lib/relances-suivi";
import { ThTri, useTriTableau } from "@/components/TriTableau";
import { BoutonImprimer } from "@/components/BoutonImprimer";
import { BoutonCsv } from "@/components/BoutonCsv";
import { CompteNumeroChamp } from "@/components/CompteNumeroChamp";
import { montantDeviseTri } from "@/lib/tri-tableau";
import {
  afficherBadgeContrepassation,
  ariaSortTriListe,
  estEcritureContrepassation,
  formatDateListe,
  indicateurTriListe,
  listeMixteDevises,
  listeUsdSeul,
  prochainTriListe,
  totauxListeDepuisRow,
  TRI_LISTE_DEFAUT,
  trierEcrituresListe,
  type CleTriListe,
  type TotauxDeviseListe,
  type TriListeEcritures,
} from "@/lib/ecritures-liste";
import {
  estJournalTresorerie,
  filtrerTresoJournal,
  deviseBeneficiaireLigneAjoutee,
  compteContrepartiePorte,
  devisesSourceLigneAjoutee,
  ecartsEquilibreParDevise,
  journalEnregistrementTreso,
  idAxeSiUnique,
  montreSensReglementPiece,
  journalSaisieDepuisCode,
  journalVirementInterne,
  journauxVisiblesSaisie,
  legendLigneUnique,
  libelleEcartEquilibre,
  journalLibelleAvecCode,
  libelleModeJournal,
  libellesChoixComptes,
  lignesAvecSourcesSupplementaires,
  modeSaisieDepuisJournal,
  modesPrincipauxJournal,
  modesPrincipauxPorte,
  modesSecondairesJournal,
  modesSecondairesPorte,
  noteRoleJournal,
  operationDefautJournal,
  compteAutorisePorte,
  compteChargeOuImmoAchat,
  compteFournisseurAchat,
  refusAchatCredit,
  journalImposePorte,
  modePorteSaisie,
  sensPorteSaisie,
  type PorteSaisie,
  refusOperationDiverse,
  sensDefautJournal,
  sensReglementEffectif,
  type ModeJournal,
} from "@/lib/saisie-journal";
import {
  estLigneDepenseBudget,
  estLigneRessourceBudget,
  lignesProposeesPourSaisie,
  typeLigneEnregistre,
} from "@/lib/budget-saisie-regles";
import {
  bailleursProposesPourProjet,
  idBailleurSiUniqueProjet,
  projetAUnBailleur,
  type LienProjetBailleur,
} from "@/lib/projet-bailleurs-regles";

type Compte = {
  id: string;
  numero: string;
  libelle: string;
  devise?: string | null;
  classe?: number;
  sens_solde?: string | null;
};

function estCompteTreso(compte: Compte): boolean {
  return isCompteTresorerieDisponible({
    id: compte.id,
    numero: compte.numero,
    classe: Number(compte.classe || 0),
    sens_solde: compte.sens_solde || undefined,
  });
}

const MSG_RESSOURCE_AU_DEBIT =
  "Une ressource se saisit au crédit, pas au débit. Pour recevoir des fonds d’un projet, choisir le compte de fonds d’investissement ou de fonctionnement, puis la banque, la caisse ou le mobile money. À l’emploi, les fonds d’administration passent ensuite en produit. Le libellé officiel et le numéro restent affichés.";

function DispoTresoLignes({
  actuelCdf,
  actuelUsd,
  apresCdf,
  apresUsd,
  montrerApres,
  treso = true,
  pret = true,
}: {
  actuelCdf: number;
  actuelUsd: number;
  apresCdf: number;
  apresUsd: number;
  montrerApres: boolean;
  treso?: boolean;
  pret?: boolean;
}) {
  if (!pret) {
    return (
      <div
        className="muted saisie-dispo"
        data-testid={treso ? "disponible-treso" : "solde-compte"}
      >
        Disponible en cours de lecture…
      </div>
    );
  }
  return (
    <div
      className="muted saisie-dispo"
      data-testid={treso ? "disponible-treso" : "solde-compte"}
    >
      <div>
        {treso ? "Disponible actuel" : "Solde actuel"}{" "}
        {formatMontantDevise(actuelUsd, "USD")} ·{" "}
        {formatMontantDevise(actuelCdf, "CDF")}
      </div>
      {montrerApres ? (
        <div
          data-testid={
            treso ? "disponible-apres" : "solde-apres-enregistrement"
          }
        >
          {treso ? "Après opération" : "Solde après enregistrement"}{" "}
          {formatMontantDevise(apresUsd, "USD")} ·{" "}
          {formatMontantDevise(apresCdf, "CDF")}
        </div>
      ) : null}
    </div>
  );
}

type Journal = { code: string; libelle: string };
type Axe = {
  id: string;
  code: string;
  libelle: string;
  type_axe: string;
  clos?: boolean;
  date_ouverture?: string | null;
  date_debut_preparation?: string | null;
  date_debut_execution?: string | null;
  date_fin?: string | null;
};

type Ecriture = {
  id: string;
  numero: number;
  date_ecriture: string;
  piece: string | null;
  piece_jointe_nom: string | null;
  libelle: string;
  journal: string;
  saisi_par: string;
  cree_le?: string | null;
  total_debit: string;
  total_credit: string;
  debit_cdf?: string | null;
  credit_cdf?: string | null;
  debit_usd?: string | null;
  credit_usd?: string | null;
  axe_projet: string | null;
  devise?: string | null;
};

function MontantListeCell({
  totaux,
  sens,
}: {
  totaux: TotauxDeviseListe;
  sens: "debit" | "credit";
}) {
  const cdf = sens === "debit" ? totaux.debitCdf : totaux.creditCdf;
  const usd = sens === "debit" ? totaux.debitUsd : totaux.creditUsd;
  if (listeMixteDevises(totaux)) {
    return (
      <span className="montant-stack">
        <span>{formatMontantDevise(usd, "USD")}</span>
        <span>{formatMontantDevise(cdf, "CDF")}</span>
      </span>
    );
  }
  if (listeUsdSeul(totaux)) {
    return <>{formatMontantDevise(usd, "USD")}</>;
  }
  return <>{formatMontantDevise(cdf, "CDF")}</>;
}

type Ligne = {
  compteId: string;
  debit: string;
  credit: string;
  devise: DeviseCode;
};

type ModeSaisie = "simple" | "multi" | "change" | "reglement";

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

export function EcrituresClient({
  comptes,
  journaux,
  axes,
  projetBailleurs = [],
  ecritures,
  tiers = [],
  canWrite,
  journalInitial,
  porteSaisie,
  achatCredit = false,
  journauxAutorises,
  budgetLignes = [],
  tauxAchatUsdInitial,
  tauxVenteUsdInitial,
  tauxDirectionUsdInitial,
  versBrouillard = false,
  peutEcrireDirect = false,
  masquerListe = false,
  listeSeule = false,
  prefillRelance = null,
}: {
  comptes: Compte[];
  journaux: Journal[];
  axes: Axe[];
  projetBailleurs?: LienProjetBailleur[];
  ecritures: Ecriture[];
  tiers?: {
    id: string;
    code: string;
    nom: string;
    type_tiers: string;
    actif?: boolean;
    compte_id?: string | null;
  }[];
  canWrite: boolean;
  journalInitial?: string;
  porteSaisie?: PorteSaisie;
  achatCredit?: boolean;
  journauxAutorises?: string[] | null;
  budgetLignes?: {
    id: string;
    code: string;
    libelle: string;
    compte_prefixe: string;
    axe_projet_id: string | null;
    type_ligne?: string | null;
    phase_projet?: string | null;
  }[];
  tauxAchatUsdInitial?: number | null;
  tauxVenteUsdInitial?: number | null;
  tauxDirectionUsdInitial?: number | null;
  versBrouillard?: boolean;
  peutEcrireDirect?: boolean;
  masquerListe?: boolean;
  listeSeule?: boolean;
  prefillRelance?: {
    porte: "SORTIE" | "ENTREE";
    tiersId?: string;
    nomOccasionnel?: string;
    compteId?: string;
    montant: string;
    devise: "CDF" | "USD";
    libelle: string;
    date: string;
    projetId?: string;
    budgetLigneId?: string;
    plafond: string;
    jours: number;
  } | null;
}) {
  const router = useRouter();
  const journauxSaisie = journauxVisiblesSaisie(journaux).filter((j) => {
    if (!journauxAutorises || journauxAutorises.length === 0) return true;
    const ouverts = new Set(
      journauxAutorises.flatMap((code) => {
        const c = String(code || "").toUpperCase();
        if (c === "TR" || c === "OI" || c === "VE" || c === "ET" || c === "AC" || c === "ST") {
          return ["BQ", "CA", "MM"];
        }
        return [c];
      })
    );
    return ouverts.has(j.code);
  });
  const journalInitialSaisie = achatCredit
    ? "OD"
    : porteSaisie
    ? journalImposePorte(porteSaisie)
    : journalInitial
      ? journalSaisieDepuisCode(journalInitial)
      : "";
  const defaultJournal =
    journalInitialSaisie &&
    (porteSaisie || journauxSaisie.some((j) => j.code === journalInitialSaisie))
      ? journalInitialSaisie
      : journauxSaisie[0]?.code || "OD";

  const [journalCode, setJournalCode] = useState(defaultJournal);
  const [dateEcriture, setDateEcriture] = useState(todayIso());
  const [dateEcheance, setDateEcheance] = useState("");
  const [piece, setPiece] = useState("");
  const [libelle, setLibelle] = useState("");
  const [axeProjetId, setAxeProjetId] = useState("");
  const [personnelOrganisation, setPersonnelOrganisation] = useState(false);
  const [budgetLigneId, setBudgetLigneId] = useState("");
  const [axeFondsId, setAxeFondsId] = useState("");
  const [axeBailleurId, setAxeBailleurId] = useState("");
  const [motifAbsencePiece, setMotifAbsencePiece] = useState("");
  const [pieceJointeNom, setPieceJointeNom] = useState("");
  const [pieceJointeBase64, setPieceJointeBase64] = useState("");
  const [modeJournal, setModeJournal] = useState<ModeJournal>(
    achatCredit ? "od" : porteSaisie ? modePorteSaisie(porteSaisie) : operationDefautJournal(defaultJournal)
  );
  const [reglementEtendu, setReglementEtendu] = useState(false);
  const [sourcesExtra, setSourcesExtra] = useState<
    {
      compteId: string;
      montant: string;
      montantCdf: string;
      montantUsd: string;
    }[]
  >([]);
  const [beneficiairesExtra, setBeneficiairesExtra] = useState<
    { compteId: string; montant: string }[]
  >([]);
  const [montantTresoReglement, setMontantTresoReglement] = useState("");
  const [compteChangeId, setCompteChangeId] = useState("");
  const [sensChange, setSensChange] = useState<SensChange>("USD_VERS_CDF");
  const [montantChange, setMontantChange] = useState("");
  const [compteDebitId, setCompteDebitId] = useState("");
  const [compteCreditId, setCompteCreditId] = useState("");
  const [montantUnique, setMontantUnique] = useState("");
  const [deviseSaisie, setDeviseSaisie] = useState<DeviseCode>("USD");
  const [tauxAchatUsd, setTauxAchatUsd] = useState(
    tauxAchatUsdInitial && tauxAchatUsdInitial > 0
      ? String(tauxAchatUsdInitial)
      : ""
  );
  const [tauxVenteUsd, setTauxVenteUsd] = useState(
    tauxVenteUsdInitial && tauxVenteUsdInitial > 0
      ? String(tauxVenteUsdInitial)
      : ""
  );
  const [tauxDirectionUsd, setTauxDirectionUsd] = useState(
    tauxDirectionUsdInitial && tauxDirectionUsdInitial > 0
      ? String(tauxDirectionUsdInitial)
      : tauxAchatUsdInitial && tauxAchatUsdInitial > 0
        ? String(tauxAchatUsdInitial)
        : ""
  );
  const [sensReglement, setSensReglement] = useState<SensReglement>(
    porteSaisie ? sensPorteSaisie(porteSaisie) : sensDefautJournal(defaultJournal)
  );
  const [compteReglementId, setCompteReglementId] = useState("");
  const [tiersChoisiId, setTiersChoisiId] = useState("");
  const [nomOccasionnel, setNomOccasionnel] = useState("");
  const [filtreListe, setFiltreListe] = useState("");
  const [triListe, setTriListe] = useState<TriListeEcritures>(TRI_LISTE_DEFAUT);
  const [compteTresoReglementId, setCompteTresoReglementId] = useState("");
  const [montantObligation, setMontantObligation] = useState("");
  const [deviseObligation, setDeviseObligation] = useState<DeviseCode>("USD");
  const [montantRegleCdf, setMontantRegleCdf] = useState("");
  const [montantRegleUsd, setMontantRegleUsd] = useState("");
  const [modeReglementDevise, setModeReglementDevise] = useState<
    "meme" | "autre" | "mixte"
  >("meme");
  const [soldesTreso, setSoldesTreso] = useState<Record<string, number>>({});
  const [soldesTresoPrets, setSoldesTresoPrets] = useState(false);
  const [fondsProjet, setFondsProjet] = useState<
    Record<string, { disponibleUsd: number; disponibleCdf: number }>
  >({});
  const modeReglementManuel = useRef(false);
  const [changeOuvertAuto, setChangeOuvertAuto] = useState(false);
  const modeSaisie: ModeSaisie = modeSaisieDepuisJournal(modeJournal);
  const sensPiece = sensReglementEffectif(journalCode, sensReglement);
  const libellesPiece = libellesChoixComptes(journalCode, sensReglement);
  const [lignes, setLignes] = useState<Ligne[]>([
    { compteId: "", debit: "", credit: "", devise: "USD" },
    { compteId: "", debit: "", credit: "", devise: "USD" },
  ]);
  const lignesSaisie = useMemo(
    () => lignes.map((l, idx) => ({ ...l, idx })),
    [lignes]
  );
  const triSaisie = useTriTableau(
    lignesSaisie,
    (l, cle) => {
      switch (cle) {
        case "compte": {
          const c = comptes.find((x) => x.id === l.compteId);
          return c ? libelleCompteChoix(c) : "";
        }
        case "devise":
          return l.devise;
        case "debit":
          return montantDeviseTri(
            String(l.debit).replace(",", ".") || 0,
            l.devise
          );
        case "credit":
          return montantDeviseTri(
            String(l.credit).replace(",", ".") || 0,
            l.devise
          );
        default:
          return "";
      }
    },
    { debit: "nombre", credit: "nombre" }
  );
  const [erreur, setErreur] = useState("");
  const [ok, setOk] = useState("");
  const [busy, setBusy] = useState(false);
  const submitLock = useRef(false);

  const compteDebit = useMemo(
    () => comptes.find((c) => c.id === compteDebitId) || null,
    [comptes, compteDebitId]
  );
  const compteCredit = useMemo(
    () => comptes.find((c) => c.id === compteCreditId) || null,
    [comptes, compteCreditId]
  );
  const deviseDebit = deviseSaisie;
  const deviseCredit = deviseSaisie;
  const mixte = !!compteDebit && !!compteCredit && deviseDebit !== deviseCredit;
  const journauxOrdonnes = useMemo(
    () =>
      journauxVisiblesSaisie(journaux).filter(
        (j) =>
          !journauxAutorises ||
          journauxAutorises.length === 0 ||
          journauxAutorises.includes(j.code)
      ),
    [journaux, journauxAutorises]
  );
  const comptesPorte = useMemo(() => {
    const horsResultatChange = (c: { numero: string }) =>
      !/^(676|776)/.test(String(c.numero || ""));
    if (achatCredit) {
      return comptes.filter(
        (c) =>
          horsResultatChange(c) &&
          (compteChargeOuImmoAchat(c) || compteFournisseurAchat(c))
      );
    }
    if (!porteSaisie) return comptes.filter(horsResultatChange);
    return comptes.filter(
      (c) => horsResultatChange(c) && compteAutorisePorte(c, porteSaisie)
    );
  }, [comptes, porteSaisie, achatCredit]);
  const comptesDebitAchat = useMemo(
    () => comptes.filter((c) => compteChargeOuImmoAchat(c)),
    [comptes]
  );
  const comptesCreditAchat = useMemo(
    () => comptes.filter((c) => compteFournisseurAchat(c)),
    [comptes]
  );
  const comptesTreso = useMemo(() => {
    const classe5 = comptes.filter((c) => Number(c.classe) === 5);
    if (modeSaisie === "change") {
      return classe5.filter((c) => /^(52|53|55|57)/.test(String(c.numero || "")));
    }
    if (porteSaisie === "ENTREE" || porteSaisie === "SORTIE") {
      return classe5.filter((c) => /^(52|53|55|57)/.test(String(c.numero || "")));
    }
    return filtrerTresoJournal(classe5, journalCode);
  }, [comptes, journalCode, porteSaisie, modeSaisie]);
  const idCompteNumero = (numero: string) =>
    comptes.find((c) => c.numero === numero)?.id || "";
  const compteContrepartie =
    comptes.find((c) => c.id === (achatCredit ? compteCreditId : compteReglementId)) || null;
  const paiementSalaire =
    sensPiece === "PAIEMENT" &&
    estContrepartieSalaire(compteContrepartie?.numero);
  const tauxReglementPaiement = Number(tauxDirectionUsd) || 0;
  const lignesBudgetProjet = useMemo(() => {
    if (personnelOrganisation) {
      const porte = String(achatCredit ? "ACHAT" : porteSaisie || "")
        .trim()
        .toUpperCase();
      return budgetLignes.filter((l) => {
        if (l.axe_projet_id) return false;
        if (porte === "ENTREE") return estLigneRessourceBudget(l);
        if (porte === "SORTIE" || porte === "ACHAT") return estLigneDepenseBudget(l);
        return true;
      });
    }
    const projet = axes.find((a) => a.id === axeProjetId);
    return lignesProposeesPourSaisie({
      lignes: budgetLignes.map((l) => ({
        id: l.id,
        code: l.code,
        libelle: l.libelle,
        compte_prefixe: l.compte_prefixe,
        axe_projet_id: l.axe_projet_id,
        type_ligne: l.type_ligne,
        phase_projet: l.phase_projet,
        actif: true,
      })),
      axeProjetId,
      porteSaisie: achatCredit ? "ACHAT" : porteSaisie,
    }).filter((l) => {
      if (typeLigneEnregistre(l) !== "depense") return true;
      if (!projet?.date_debut_preparation || !projet.date_debut_execution) {
        return true;
      }
      return depensePhasePermiseADate({
        dateEcriture,
        dateDebutPreparation: projet.date_debut_preparation,
        dateDebutExecution: projet.date_debut_execution,
        phaseLigne: l.phase_projet,
      });
    });
  }, [
    budgetLignes,
    axeProjetId,
    personnelOrganisation,
    achatCredit,
    porteSaisie,
    axes,
    dateEcriture,
  ]);
  const receptionRessources = porteSaisie === "ENTREE";
  const typeTiersContrepartie = String(compteContrepartie?.numero || "").startsWith("40")
    ? "fournisseur"
    : String(compteContrepartie?.numero || "").startsWith("41")
      ? "client"
      : "";
  const tiersProposes = tiers.filter((t) => {
    if (t.actif === false) return false;
    if (t.compte_id && t.compte_id === (achatCredit ? compteCreditId : compteReglementId)) return true;
    if (typeTiersContrepartie === "client") return t.type_tiers === "client";
    if (typeTiersContrepartie === "fournisseur") {
      return t.type_tiers === "fournisseur" || t.type_tiers === "prestataire";
    }
    return false;
  });
  const nomTiersPiece = (() => {
    const choisi = tiers.find((t) => t.id === tiersChoisiId);
    if (choisi) return choisi.nom;
    return nomOccasionnel.trim();
  })();

  const axesProjet = useMemo(
    () =>
      axes.filter(
        (a) =>
          a.type_axe === "projet" &&
          !a.clos &&
          projetAUnBailleur(projetBailleurs, a.id)
      ),
    [axes, projetBailleurs]
  );
  const axesFonds = useMemo(
    () => axes.filter((a) => a.type_axe === "fonds"),
    [axes]
  );
  const axesBailleur = useMemo(
    () =>
      bailleursProposesPourProjet(
        axes.filter((a) => a.type_axe === "bailleur"),
        projetBailleurs,
        axeProjetId
      ),
    [axes, projetBailleurs, axeProjetId]
  );
  const ecrituresFiltrees = useMemo(() => {
    const q = filtreListe.trim().toLowerCase();
    const base = !q
      ? ecritures
      : ecritures.filter((e) =>
          [
            e.date_ecriture,
            formatDateListe(e.date_ecriture),
            e.journal,
            journalLibelleAvecCode(e.journal),
            String(e.numero),
            e.libelle,
            e.axe_projet,
            e.piece,
            e.piece_jointe_nom,
            e.saisi_par,
          ]
            .filter(Boolean)
            .join(" ")
            .toLowerCase()
            .includes(q)
        );
    const copies = base.map((e) => ({
      ...e,
      journal: journalLibelleAvecCode(e.journal),
    }));
    const ordre = trierEcrituresListe(copies, triListe);
    const parId = new Map(base.map((e) => [e.id, e]));
    return ordre.map((e) => parId.get(e.id) || e);
  }, [ecritures, filtreListe, triListe]);

  function changerTriListe(cle: CleTriListe) {
    setTriListe((actuel) => prochainTriListe(actuel, cle));
  }

  function choisirJournal(code: string) {
    setJournalCode(code);
    setModeJournal(operationDefautJournal(code));
    setSensReglement(sensDefautJournal(code));
    setCompteReglementId("");
    setReglementEtendu(false);
    setSourcesExtra([]);
    setBeneficiairesExtra([]);
    setMontantTresoReglement("");
  }

  useEffect(() => {
    if (!budgetLigneId || lignesBudgetProjet.length === 0) return;
    if (!lignesBudgetProjet.some((l) => l.id === budgetLigneId)) {
      setBudgetLigneId("");
    }
  }, [budgetLigneId, lignesBudgetProjet]);

  useEffect(() => {
    if (achatCredit) {
      setJournalCode("OD");
      setModeJournal("od");
      setCompteReglementId("");
      return;
    }
    if (porteSaisie) {
      setJournalCode(journalImposePorte(porteSaisie));
      setModeJournal(modePorteSaisie(porteSaisie));
      setSensReglement(sensPorteSaisie(porteSaisie));
      modeReglementManuel.current = false;
      setChangeOuvertAuto(false);
      setModeReglementDevise("meme");
      if (!prefillRelance) setCompteReglementId("");
      setReglementEtendu(false);
      setSourcesExtra([]);
      setBeneficiairesExtra([]);
      setMontantTresoReglement("");
      return;
    }
    const initial = journalInitial
      ? journalSaisieDepuisCode(journalInitial)
      : "";
    if (initial && journauxVisiblesSaisie(journaux).some((j) => j.code === initial)) {
      setJournalCode(initial);
      setModeJournal(operationDefautJournal(initial));
      setSensReglement(sensDefautJournal(initial));
      setCompteReglementId("");
      setReglementEtendu(false);
      setSourcesExtra([]);
      setBeneficiairesExtra([]);
      setMontantTresoReglement("");
    }
  }, [journalInitial, journaux, porteSaisie, achatCredit, prefillRelance]);

  useEffect(() => {
    if (modeJournal !== "reglement" && modeJournal !== "paiement" && modeJournal !== "encaissement") {
      setReglementEtendu(false);
      setSourcesExtra([]);
      setBeneficiairesExtra([]);
      setMontantTresoReglement("");
    }
  }, [modeJournal]);

  useEffect(() => {
    const ids = new Set(comptesTreso.map((c) => c.id));
    if (estJournalTresorerie(journalCode)) {
      const premier = comptesTreso[0]?.id || "";
      setCompteTresoReglementId((prev) => (ids.has(prev) ? prev : premier));
      setCompteChangeId((prev) => (ids.has(prev) ? prev : premier));
      return;
    }
    setCompteTresoReglementId((prev) => (ids.has(prev) ? prev : ""));
    setCompteChangeId((prev) => (ids.has(prev) ? prev : ""));
  }, [journalCode, comptesTreso]);

  useEffect(() => {
    setAxeProjetId((prev) => prev || idAxeSiUnique(axesProjet));
  }, [axesProjet]);

  useEffect(() => {
    setAxeBailleurId((prev) => {
      if (prev && axesBailleur.some((b) => b.id === prev)) return prev;
      return idBailleurSiUniqueProjet(axesBailleur);
    });
  }, [axesBailleur]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/taux-change?date=${dateEcriture}`);
        const data = await res.json().catch(() => ({}));
        if (!cancelled) {
          setTauxAchatUsd(
            data.tauxAchatUsd && Number(data.tauxAchatUsd) > 0
              ? String(data.tauxAchatUsd)
              : ""
          );
          setTauxVenteUsd(
            data.tauxVenteUsd && Number(data.tauxVenteUsd) > 0
              ? String(data.tauxVenteUsd)
              : ""
          );
          const dir =
            data.tauxDirectionUsd && Number(data.tauxDirectionUsd) > 0
              ? Number(data.tauxDirectionUsd)
              : data.tauxAchatUsd && Number(data.tauxAchatUsd) > 0
                ? Number(data.tauxAchatUsd)
                : 0;
          setTauxDirectionUsd(dir > 0 ? String(dir) : "");
        }
      } catch {
        /* ignore */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [dateEcriture]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/comptes/soldes");
        const data = await res.json().catch(() => ({}));
        if (cancelled || !Array.isArray(data.soldes)) return;
        const map: Record<string, number> = {};
        for (const s of data.soldes) {
          if (!s?.compteId) continue;
          const id = String(s.compteId);
          const cdf = Number(s.soldeCdf != null ? s.soldeCdf : s.solde || 0);
          const usd = Number(s.soldeUsd || 0);
          map[`${id}:CDF`] = cdf;
          map[`${id}:USD`] = usd;
          map[`${id}:USD-DC`] = Number(s.usdDebitMoinsCredit || 0);
          map[`${id}:CV`] = Number(s.contrevaleurDebitMoinsCredit || 0);
          map[id] = cdf;
        }
        setSoldesTreso(map);
        setSoldesTresoPrets(true);
      } catch {
        /* ignore */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [ok]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/projets/fonds");
        const data = await res.json().catch(() => ({}));
        if (cancelled || !data?.fonds || typeof data.fonds !== "object") return;
        setFondsProjet(data.fonds);
      } catch {
        /* ignore */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [ok, axeProjetId]);

  useEffect(() => {
    if (!prefillRelance) return;
    if (prefillRelance.date) setDateEcriture(prefillRelance.date);
    if (prefillRelance.libelle) setLibelle(prefillRelance.libelle);
    if (prefillRelance.devise) {
      setDeviseSaisie(prefillRelance.devise);
      setDeviseObligation(prefillRelance.devise);
    }
    if (prefillRelance.montant) {
      const plafond = Number(prefillRelance.plafond || prefillRelance.montant);
      const demande = Number(prefillRelance.montant);
      const borne =
        plafond > 0 && demande > plafond
          ? Number(prefillRelance.plafond)
          : demande;
      setMontantObligation(montantChampSaisie(borne));
      setMontantUnique(montantChampSaisie(borne));
    }
    if (prefillRelance.projetId) setAxeProjetId(prefillRelance.projetId);
    if (prefillRelance.tiersId) {
      setTiersChoisiId(prefillRelance.tiersId);
      setNomOccasionnel("");
    } else if (prefillRelance.nomOccasionnel) {
      setTiersChoisiId("");
      setNomOccasionnel(prefillRelance.nomOccasionnel);
    }
    const choisi = prefillRelance.tiersId
      ? tiers.find((t) => t.id === prefillRelance.tiersId)
      : undefined;
    const compte =
      prefillRelance.compteId || choisi?.compte_id || "";
    if (compte) setCompteReglementId(compte);
  }, [prefillRelance, tiers, porteSaisie, journalCode]);

  useEffect(() => {
    if (!prefillRelance) return;
    if (prefillRelance.projetId && axeProjetId !== prefillRelance.projetId) return;
    if (prefillRelance.budgetLigneId) {
      setBudgetLigneId(prefillRelance.budgetLigneId);
      return;
    }
    const proposee = proposerLigneDepense({
      projetId: prefillRelance.projetId || axeProjetId,
      lignes: budgetLignes,
    });
    if (proposee) setBudgetLigneId(proposee.id);
  }, [prefillRelance, axeProjetId, budgetLignes]);

  useEffect(() => {
    if (!prefillRelance) return;
    const champ = document.querySelector("[data-testid='montant-obligation']");
    champ?.scrollIntoView({ block: "center" });
  }, [prefillRelance, montantObligation]);

  const previewSimple = useMemo(() => {
    if (modeSaisie !== "simple") return null;
    if (!compteDebitId || !compteCreditId || !(nombreMontantSaisi(montantUnique) > 0)) {
      return null;
    }
    try {
      return buildLignesSommeUnique({
        compteDebitId,
        compteCreditId,
        deviseDebit,
        deviseCredit,
        montant: nombreMontantSaisi(montantUnique),
        deviseSaisie,
        tauxAchatUsd: Number(tauxAchatUsd) || 0,
        tauxVenteUsd: Number(tauxVenteUsd) || 0,
      });
    } catch {
      return null;
    }
  }, [
    modeSaisie,
    compteDebitId,
    compteCreditId,
    deviseDebit,
    deviseCredit,
    montantUnique,
    deviseSaisie,
    tauxAchatUsd,
    tauxVenteUsd,
  ]);

  const previewChange = useMemo(() => {
    if (modeSaisie !== "change") return null;
    if (!compteChangeId || !(Number(montantChange) > 0)) return null;
    try {
      return buildLignesChange({
        compteTresoId: compteChangeId,
        sens: sensChange,
        montantSource: Number(montantChange),
        tauxDirectionUsd: Number(tauxDirectionUsd) || 0,
      });
    } catch {
      return null;
    }
  }, [
    modeSaisie,
    compteChangeId,
    sensChange,
    montantChange,
    tauxDirectionUsd,
    comptes,
  ]);

  const montantsReglementEffectifs = useMemo(() => {
    const obligation = roundMoney(nombreMontantSaisi(montantObligation));
    const taux = tauxReglementPaiement;
    if (!(obligation > 0) || !(taux > 0)) {
      return { cdf: 0, usd: 0 };
    }
    if (modeReglementDevise === "mixte") {
      return {
        cdf: roundMoney(Number(montantRegleCdf || 0)),
        usd: roundMoney(Number(montantRegleUsd || 0)),
      };
    }
    const payerUsd =
      modeReglementDevise === "autre"
        ? deviseObligation === "CDF"
        : deviseObligation === "USD";
    if (payerUsd) {
      const { montantUsd, residuCdf } = usdPourCouvrirCdf(
        deviseObligation === "CDF"
          ? obligation
          : cdfPourCouvrirUsd(obligation, taux),
        taux
      );
      if (deviseObligation === "USD") {
        return { cdf: 0, usd: obligation };
      }
      return { cdf: residuCdf > 0.009 ? residuCdf : 0, usd: montantUsd };
    }
    if (deviseObligation === "CDF") {
      return { cdf: obligation, usd: 0 };
    }
    return { cdf: cdfPourCouvrirUsd(obligation, taux), usd: 0 };
  }, [
    montantObligation,
    tauxReglementPaiement,
    modeReglementDevise,
    deviseObligation,
    montantRegleCdf,
    montantRegleUsd,
  ]);

  const previewReglement = useMemo(() => {
    if (modeSaisie !== "reglement") return null;
    if (!compteReglementId || !compteTresoReglementId) return null;
    if (!(nombreMontantSaisi(montantObligation) > 0)) return null;
    if (!(tauxReglementPaiement > 0)) return null;
    try {
      const contre = comptes.find((c) => c.id === compteReglementId);
      const perte = comptes.find((c) => c.numero === "676000");
      const gain = comptes.find((c) => c.numero === "776000");
      return buildLignesReglement({
        compteContrepartieId: compteReglementId,
        compteTresoId: compteTresoReglementId,
        comptePerteChangeId: perte?.id,
        compteGainChangeId: gain?.id,
        numeroContrepartie: contre?.numero,
        soldeUsdDebitMoinsCredit: estCompteReglementAvecEcartChange(contre?.numero)
          ? Number(soldesTreso[`${compteReglementId}:USD-DC`] || 0)
          : undefined,
        contrevaleurDebitMoinsCredit: estCompteReglementAvecEcartChange(contre?.numero)
          ? Number(soldesTreso[`${compteReglementId}:CV`] || 0)
          : undefined,
        sens: sensPiece,
        montantObligation: nombreMontantSaisi(montantObligation),
        deviseObligation,
        montantCdf: montantsReglementEffectifs.cdf,
        montantUsd: montantsReglementEffectifs.usd,
        tauxDirectionUsd: tauxReglementPaiement,
      });
    } catch {
      return null;
    }
  }, [
    modeSaisie,
    compteReglementId,
    compteTresoReglementId,
    montantObligation,
    deviseObligation,
    montantsReglementEffectifs,
    tauxReglementPaiement,
    sensPiece,
    comptes,
    soldesTreso,
  ]);

  const lignesReglementEffectives = useMemo(() => {
    if (!previewReglement) return null;
    if (!reglementEtendu) return previewReglement.lignes;
    const deviseBeneficiaire = deviseBeneficiaireLigneAjoutee(deviseObligation);
    const devisesSource = devisesSourceLigneAjoutee(
      deviseObligation,
      modeReglementDevise
    );
    const sourcesAjoutees = sourcesExtra.flatMap((s) => {
      if (modeReglementDevise === "mixte") {
        return [
          {
            compteId: s.compteId,
            montant: Number(s.montantUsd || 0),
            devise: "USD",
          },
          {
            compteId: s.compteId,
            montant: Number(s.montantCdf || 0),
            devise: "CDF",
          },
        ];
      }
      return [
        {
          compteId: s.compteId,
          montant: Number(s.montant || 0),
          devise: devisesSource[0],
        },
      ];
    });
    const beneficiairesAjoutes = beneficiairesExtra.map((s) => ({
      compteId: s.compteId,
      montant: Number(s.montant || 0),
      devise: deviseBeneficiaire,
    }));
    const lignes = lignesAvecSourcesSupplementaires(
      previewReglement.lignes,
      compteTresoReglementId,
      sourcesAjoutees,
      sensPiece,
      montantTresoReglement === ""
        ? null
        : Number(montantTresoReglement),
      beneficiairesAjoutes
    );
    return lignes;
  }, [
    previewReglement,
    reglementEtendu,
    compteTresoReglementId,
    sourcesExtra,
    beneficiairesExtra,
    sensPiece,
    montantTresoReglement,
    deviseObligation,
    modeReglementDevise,
    tauxDirectionUsd,
    comptes,
  ]);

  function soldesCompteTreso(compteId: string) {
    return {
      cdf: Number(soldesTreso[`${compteId}:CDF`] || 0),
      usd: Number(soldesTreso[`${compteId}:USD`] || 0),
    };
  }

  useEffect(() => {
    if (modeSaisie !== "reglement") return;
    if (modeReglementManuel.current) return;
    if (!soldesTresoPrets) return;
    if (!compteTresoReglementId) return;
    const obligation = roundMoney(nombreMontantSaisi(montantObligation));
    const taux = tauxReglementPaiement;
    if (!(obligation > 0) || !(taux > 0)) return;
    const soldes = soldesCompteTreso(compteTresoReglementId);
    const projet = axeProjetId ? fondsProjet[axeProjetId] : undefined;
    const contre = comptes.find((c) => c.id === compteReglementId);
    const classeContre = Number(contre?.classe || 0);
    const choisi = montantsReglementAuto({
      sens: sensPiece,
      deviseObligation,
      montantObligation: obligation,
      tauxDirectionUsd: taux,
      soldeTresoCdf: soldes.cdf,
      soldeTresoUsd: soldes.usd,
      disponibleProjetCdf: projet?.disponibleCdf,
      disponibleProjetUsd: projet?.disponibleUsd,
      controlerFondsProjet:
        Boolean(axeProjetId) && (classeContre === 2 || classeContre === 6),
    });
    setChangeOuvertAuto(false);
    setModeReglementDevise("meme");
  }, [
    modeSaisie,
    soldesTresoPrets,
    compteTresoReglementId,
    compteReglementId,
    montantObligation,
    deviseObligation,
    tauxReglementPaiement,
    paiementSalaire,
    soldesTreso,
    fondsProjet,
    axeProjetId,
    sensPiece,
    comptes,
  ]);

  function passerReglementEnMultiLignes() {
    setErreur("");
    if (
      !compteReglementId ||
      !compteTresoReglementId ||
      !(nombreMontantSaisi(montantObligation) > 0)
    ) {
      setErreur(
        libellesPiece.avantLigne
      );
      return;
    }
    const deja = new Set([
      compteTresoReglementId,
      ...sourcesExtra.map((s) => s.compteId).filter(Boolean),
    ]);
    const autreTreso = comptes.find(
      (c) =>
        estCompteTreso(c) &&
        !deja.has(c.id) &&
        (sensPiece === "PAIEMENT"
          ? String(c.numero).startsWith("53")
          : String(c.numero).startsWith("53") ||
            String(c.numero).startsWith("52"))
    );
    setSourcesExtra((prev) => [
      ...prev,
      {
        compteId: autreTreso?.id || "",
        montant: "",
        montantCdf: "",
        montantUsd: "",
      },
    ]);
    setBeneficiairesExtra((prev) => [
      ...prev,
      {
        compteId: "",
        montant: "",
      },
    ]);
    setMontantTresoReglement((prev) => {
      if (prev !== "") return prev;
      const ligneTreso = previewReglement?.lignes.find(
        (l) => l.compteId === compteTresoReglementId
      );
      const montant =
        sensPiece === "PAIEMENT"
          ? Number(ligneTreso?.credit || 0)
          : Number(ligneTreso?.debit || 0);
      return montant > 0 ? String(montant) : montantObligation;
    });
    setReglementEtendu(true);
  }

  const totaux = useMemo(() => {
    if (modeSaisie === "simple" && previewSimple) {
      const debit = previewSimple.lignes.reduce(
        (s, l) => s + l.debit * l.taux_cdf,
        0
      );
      const credit = previewSimple.lignes.reduce(
        (s, l) => s + l.credit * l.taux_cdf,
        0
      );
      return {
        debit: roundMoney(debit),
        credit: roundMoney(credit),
        montantDebit: previewSimple.conversion.montantDebit,
        montantCredit: previewSimple.conversion.montantCredit,
      };
    }
    if (modeSaisie === "change" && previewChange) {
      const debit = previewChange.lignes.reduce(
        (s, l) => s + l.debit * l.taux_cdf,
        0
      );
      const credit = previewChange.lignes.reduce(
        (s, l) => s + l.credit * l.taux_cdf,
        0
      );
      return {
        debit: roundMoney(debit),
        credit: roundMoney(credit),
        montantDebit: previewChange.montantCdf,
        montantCredit: previewChange.montantUsd,
      };
    }
    if (modeSaisie === "reglement" && previewReglement) {
      const debit = previewReglement.lignes.reduce(
        (s, l) => s + l.debit * l.taux_cdf,
        0
      );
      const credit = previewReglement.lignes.reduce(
        (s, l) => s + l.credit * l.taux_cdf,
        0
      );
      return {
        debit: roundMoney(debit),
        credit: roundMoney(credit),
        montantDebit: previewReglement.montantCdf,
        montantCredit: previewReglement.montantUsd,
      };
    }
    const debit = lignes.reduce((s, l) => s + Number(l.debit || 0), 0);
    const credit = lignes.reduce((s, l) => s + Number(l.credit || 0), 0);
    return {
      debit: roundMoney(debit),
      credit: roundMoney(credit),
      montantDebit: roundMoney(debit),
      montantCredit: roundMoney(credit),
    };
  }, [modeSaisie, previewSimple, previewChange, previewReglement, lignes]);

  const equilibree = useMemo(() => {
    if (modeSaisie === "simple") {
      return !!previewSimple;
    }
    if (modeSaisie === "change") {
      return !!previewChange;
    }
    if (modeSaisie === "reglement") {
      if (!previewReglement || !lignesReglementEffectives) return false;
      if (!reglementEtendu) return true;
      const devises = new Set(
        lignesReglementEffectives.map((l) => normalizeDevise(l.devise || "CDF"))
      );
      return isBalancedNatifParDevise(
        lignesReglementEffectives.map((l) => ({
          debit: l.debit,
          credit: l.credit,
          devise: l.devise,
        }))
      );
    }
    const mapped = lignes
      .filter((l) => l.compteId)
      .map((l) => ({
        debit: Number(l.debit || 0),
        credit: Number(l.credit || 0),
        devise: l.devise,
      }));
    return isBalancedNatifParDevise(mapped);
  }, [
    modeSaisie,
    previewSimple,
    previewChange,
    previewReglement,
    lignes,
    lignesReglementEffectives,
    reglementEtendu,
  ]);

  const ecartsEquilibre = useMemo(() => {
    if (modeSaisie === "reglement" && lignesReglementEffectives) {
      return ecartsEquilibreParDevise(lignesReglementEffectives);
    }
    if (modeSaisie === "multi") {
      return ecartsEquilibreParDevise(
        lignes
          .filter((l) => l.compteId)
          .map((l) => ({
            debit: Number(l.debit || 0),
            credit: Number(l.credit || 0),
            devise: l.devise,
          }))
      );
    }
    if (modeSaisie === "simple" && previewSimple) {
      return ecartsEquilibreParDevise(previewSimple.lignes);
    }
    if (modeSaisie === "change" && previewChange) {
      return ecartsEquilibreParDevise(previewChange.lignes);
    }
    return [];
  }, [
    modeSaisie,
    lignesReglementEffectives,
    lignes,
    previewSimple,
    previewChange,
  ]);

  const texteEcartEquilibre = libelleEcartEquilibre(
    ecartsEquilibre,
    (montant, devise) =>
      formatMontantDevise(montant, devise === "USD" ? "USD" : "CDF")
  );

  const alerteRessourceAuDebit = useMemo(() => {
    if (modeSaisie === "simple") {
      const cDeb = comptes.find((c) => c.id === compteDebitId);
      const cCred = comptes.find((c) => c.id === compteCreditId);
      if (cDeb && isCompteRessource(cDeb)) {
        if (isCompteQuotePart702(cDeb) && cCred && isCompteFondsAdmin(cCred)) {
          return "";
        }
        return `${cDeb.numero} — ${MSG_RESSOURCE_AU_DEBIT}`;
      }
      return "";
    }
    const lignesUi = lignes
      .filter((l) => l.compteId)
      .map((l) => ({
        compteId: l.compteId,
        debit: Number(l.debit || 0),
        credit: Number(l.credit || 0),
      }));
    let debit702 = false;
    let creditAdmin = false;
    for (const l of lignesUi) {
      const c = comptes.find((x) => x.id === l.compteId);
      if (!c) continue;
      if (isCompteQuotePart702(c) && l.debit > 0) debit702 = true;
      if (isCompteFondsAdmin(c) && l.credit > 0) creditAdmin = true;
    }
    for (const l of lignes) {
      if (!(Number(l.debit || 0) > 0) || !l.compteId) continue;
      const c = comptes.find((x) => x.id === l.compteId);
      if (c && isCompteRessource(c)) {
        if (isCompteQuotePart702(c) && debit702 && creditAdmin) continue;
        return `${c.numero} — ${MSG_RESSOURCE_AU_DEBIT}`;
      }
    }
    return "";
  }, [modeSaisie, compteDebitId, compteCreditId, lignes, comptes]);

  const alerteFonds = useMemo(() => {
    if (!soldesTresoPrets) return [];
    const avis: string[] = [];
    const check = (
      compte: Compte | null | undefined,
      debit: number,
      credit: number,
      deviseLigne?: string
    ) => {
      if (!compte) return;
      // Seule la trésorerie (caisse, banque, MM) envoie des fonds.
      if (!estCompteTreso(compte)) return;
      const devise = normalizeDevise(deviseLigne || deviseSaisie);
      const cle = `${compte.id}:${devise}`;
      const sortie = sortieNettePiece(debit, credit, compte.sens_solde || "debiteur");
      if (!(sortie > 0.009)) return;
      const dispo = roundMoney(
        Number(
          soldesTreso[cle] != null ? soldesTreso[cle] : soldesTreso[compte.id] || 0
        )
      );
      if (dispo + 0.009 >= sortie) return;
      avis.push(
        `${compte.numero} — ${compte.libelle} : disponible ${formatMontantDevise(dispo, devise)}, sortie ${formatMontantDevise(sortie, devise)}`
      );
    };

    if (modeSaisie === "simple" && previewSimple) {
      for (const l of previewSimple.lignes) {
        const c = comptes.find((x) => x.id === l.compteId);
        check(c, l.debit, l.credit, l.devise);
      }
    } else if (modeSaisie === "change" && previewChange) {
      for (const l of previewChange.lignes) {
        const c = comptes.find((x) => x.id === l.compteId);
        check(c, l.debit, l.credit, l.devise);
      }
    } else if (modeSaisie === "reglement" && lignesReglementEffectives) {
      for (const l of lignesReglementEffectives) {
        const c = comptes.find((x) => x.id === l.compteId);
        check(c, l.debit, l.credit, l.devise);
      }
    } else if (modeSaisie === "multi") {
      const agregat = new Map<string, { debit: number; credit: number }>();
      for (const l of lignes) {
        if (!l.compteId) continue;
        const cur = agregat.get(l.compteId) || { debit: 0, credit: 0 };
        cur.debit = roundMoney(cur.debit + Number(l.debit || 0));
        cur.credit = roundMoney(cur.credit + Number(l.credit || 0));
        agregat.set(l.compteId, cur);
      }
      for (const [id, m] of agregat) {
        const ligne = lignes.find((l) => l.compteId === id);
        check(
          comptes.find((c) => c.id === id),
          m.debit,
          m.credit,
          ligne?.devise
        );
      }
    }
    return avis;
  }, [
    modeSaisie,
    previewSimple,
    previewChange,
    previewReglement,
    lignes,
    comptes,
    soldesTreso,
    soldesTresoPrets,
    lignesReglementEffectives,
  ]);

  function resetApresOk() {
    setCompteDebitId("");
    setCompteCreditId("");
    setMontantUnique("");
    setLignes([
      { compteId: "", debit: "", credit: "", devise: "USD" },
      { compteId: "", debit: "", credit: "", devise: "USD" },
    ]);
    setCompteChangeId("");
    setMontantChange("");
    setCompteReglementId("");
    setCompteTresoReglementId("");
    setMontantObligation("");
    setMontantRegleCdf("");
    setMontantRegleUsd("");
    setReglementEtendu(false);
    setSourcesExtra([]);
    setBeneficiairesExtra([]);
    setMontantTresoReglement("");
    setPiece("");
    setLibelle("");
    setPieceJointeNom("");
    setPieceJointeBase64("");
    setMotifAbsencePiece("");
    setDateEcheance("");
  }

  async function soumettre(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!beginSubmit(submitLock)) return;
    setErreur("");
    setOk("");
    setBusy(true);
    const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    const ecrireDansLesLivres =
      peutEcrireDirect && submitter?.value === "livres";
    const posterBrouillard = versBrouillard && !ecrireDansLesLivres;
    try {
      if (prefillRelance) {
        const demande =
          modeSaisie === "reglement"
            ? nombreMontantSaisi(montantObligation)
            : nombreMontantSaisi(montantUnique);
        const refus = refusMontantAuDelaSolde(
          demande,
          Number(prefillRelance.plafond || 0),
          prefillRelance.devise
        );
        if (refus) {
          setErreur(refus);
          return;
        }
      }
      if (!axeProjetId && !personnelOrganisation) {
        setErreur("Axe projet obligatoire sur chaque écriture.");
        return;
      }
      if (!personnelOrganisation && !axeBailleurId) {
        setErreur("Le bailleur du projet est obligatoire sur chaque écriture.");
        return;
      }
      if (!budgetLigneId) {
        setErreur("Ligne budgétaire obligatoire sur chaque écriture.");
        return;
      }
      if (achatCredit && !/^\d{4}-\d{2}-\d{2}$/.test(dateEcheance)) {
        setErreur("La date d’échéance est obligatoire pour un achat à crédit.");
        return;
      }
      if (!lignesBudgetProjet.some((l) => l.id === budgetLigneId)) {
        setErreur(
          personnelOrganisation
            ? "La ligne du personnel de l’organisation ne porte pas de projet."
            : "La ligne budgétaire doit appartenir au budget du projet choisi."
        );
        return;
      }
      let journalPoster = journalCode;
      if (
        journalCode === "TR" ||
        porteSaisie === "ENTREE" ||
        porteSaisie === "SORTIE"
      ) {
        const compteTresoId =
          modeSaisie === "change"
            ? compteChangeId
            : modeSaisie === "reglement"
              ? compteTresoReglementId
              : "";
        const compteTreso =
          comptes.find((c) => c.id === compteTresoId) ||
          lignes
            .map((l) => comptes.find((c) => c.id === l.compteId))
            .find((c) => c && estCompteTreso(c));
        const journalCompte = journalEnregistrementTreso(
          compteTreso?.numero || "",
          compteTreso?.libelle
        );
        if (!journalCompte) {
          setErreur("Choisir la caisse, la banque ou le mobile money.");
          return;
        }
        journalPoster = journalCompte;
      } else if (porteSaisie === "DIVERSES" || achatCredit) {
        journalPoster = "OD";
      } else if (porteSaisie === "REPORT") {
        journalPoster = "AN";
      }
      let payloadLignes: {
        compteId: string;
        debit: number;
        credit: number;
        devise?: string;
        taux_cdf?: number;
        montant_saisi?: number;
        devise_saisie?: string;
        libelle?: string;
        tiersId?: string;
      }[] = [];

      if (modeSaisie === "reglement") {
        if (journalVirementInterne(journalCode)) {
          const origine = comptes.find((c) => c.id === compteTresoReglementId);
          const destination = comptes.find((c) => c.id === compteReglementId);
          if (
            !origine ||
            !destination ||
            !estCompteTreso(origine) ||
            !estCompteTreso(destination) ||
            origine.id === destination.id
          ) {
            setErreur(
              "Choisir le compte trésorerie d’origine et le compte trésorerie de destination."
            );
            return;
          }
        }
        if (modeReglementDevise !== "meme") {
          setErreur(
            "Pas de conversion automatique. Passez d’abord une écriture de change, puis réglez dans la devise de l’obligation."
          );
          return;
        }
        if (!previewReglement) {
          setErreur(
            libellesPiece.incomplet
          );
          return;
        }
        if (!soldesTresoPrets) {
          setErreur(
            "Le disponible des comptes n’est pas encore lu. Attendez l’affichage avant de confirmer."
          );
          return;
        }
        if (alerteFonds.length > 0) {
          setErreur(
            `Fonds insuffisants : ${alerteFonds.join(" ; ")}. Corrigez le montant ou le compte de trésorerie.`
          );
          return;
        }
        const cContre = comptes.find((c) => c.id === compteReglementId);
        if (
          cContre &&
          isCompteRessource(cContre) &&
          sensPiece === "PAIEMENT"
        ) {
          setErreur(
            `${cContre.numero} — ${MSG_RESSOURCE_AU_DEBIT}`
          );
          return;
        }
        if (sensPiece === "PAIEMENT") {
          for (const extra of beneficiairesExtra) {
            if (!extra.compteId || !(Number(extra.montant) > 0)) continue;
            const cExtra = comptes.find((c) => c.id === extra.compteId);
            if (cExtra && isCompteRessource(cExtra)) {
              setErreur(`${cExtra.numero} — ${MSG_RESSOURCE_AU_DEBIT}`);
              return;
            }
          }
        }
        payloadLignes = lignesReglementEffectives || previewReglement.lignes;
        if (typeTiersContrepartie && !nomTiersPiece) {
          setErreur(
            typeTiersContrepartie === "fournisseur"
              ? "Choisir un fournisseur dans la liste, ou saisir le nom occasionnel."
              : "Choisir un client dans la liste, ou saisir le nom occasionnel."
          );
          return;
        }
        if (nomTiersPiece) {
          payloadLignes = payloadLignes.map((l) =>
            l.compteId === compteReglementId
              ? {
                  ...l,
                  libelle: `${libelle} — ${nomTiersPiece}`,
                  tiersId: tiersChoisiId || undefined,
                }
              : l
          );
        }
      } else if (modeSaisie === "simple") {
        if (!compteDebitId || !compteCreditId) {
          setErreur("Choisir le compte à débiter et le compte à créditer.");
          return;
        }
        if (achatCredit) {
          const debit = comptes.find((c) => c.id === compteDebitId);
          const credit = comptes.find((c) => c.id === compteCreditId);
          if (!debit || !compteChargeOuImmoAchat(debit)) {
            setErreur("Le débit d’un achat à crédit est une charge ou une immobilisation.");
            return;
          }
          if (!credit || !compteFournisseurAchat(credit)) {
            setErreur("Le crédit d’un achat à crédit est un compte fournisseur.");
            return;
          }
          if (!nomTiersPiece) {
            setErreur("Choisir un fournisseur dans la liste, ou saisir le nom occasionnel.");
            return;
          }
        }
        if (compteDebitId === compteCreditId) {
          setErreur("La contrepartie doit être un compte différent.");
          return;
        }
        const m = roundMoney(nombreMontantSaisi(montantUnique));
        if (!(m > 0)) {
          setErreur("Saisir une somme supérieure à zéro.");
          return;
        }
        if (mixte) {
          setErreur(
            "Saisie mixte USD/CDF refusée. Un dépôt USD va sur le solde USD de la trésorerie, avec crédit d’une ressource USD. La conversion se fait uniquement par une écriture de change."
          );
          return;
        }
        if (deviseSaisie === "USD" && !(Number(tauxAchatUsd) > 0)) {
          setErreur(
            "Taux admin manquant (achat USD) : l’ordonnateur doit le valider dans Paramètres → Taux de change."
          );
          return;
        }
        if (alerteRessourceAuDebit) {
          setErreur(alerteRessourceAuDebit);
          return;
        }
        if (!soldesTresoPrets) {
          setErreur(
            "Le disponible des comptes n’est pas encore lu. Attendez l’affichage avant de confirmer."
          );
          return;
        }
        if (alerteFonds.length > 0) {
          setErreur(
            `Fonds insuffisants : ${alerteFonds.join(" ; ")}. Corrigez le montant ou le compte de trésorerie.`
          );
          return;
        }
        try {
          const built = buildLignesSommeUnique({
            compteDebitId,
            compteCreditId,
            deviseDebit,
            deviseCredit,
            montant: m,
            deviseSaisie,
            tauxAchatUsd: Number(tauxAchatUsd) || 0,
            tauxVenteUsd: Number(tauxVenteUsd) || 0,
            libelle,
          });
          payloadLignes = built.lignes;
          if (achatCredit && nomTiersPiece) {
            payloadLignes = payloadLignes.map((l) =>
              l.compteId === compteCreditId
                ? {
                    ...l,
                    libelle: `${libelle} — ${nomTiersPiece}`,
                    tiersId: tiersChoisiId || undefined,
                  }
                : l
            );
            const refusAchat = refusAchatCredit(payloadLignes, comptes);
            if (refusAchat) {
              setErreur(refusAchat);
              return;
            }
          }
        } catch (err) {
          const code = err instanceof Error ? err.message : "ECRITURE_INVALIDE";
          setErreur(
            code === "TAUX_MANQUANT"
              ? "Taux admin manquant : validez l’achat et la vente USD (FC pour 1 USD) dans Paramètres → Taux de change."
              : code === "DEVISES_MIXTES_INTERDITES"
                ? "Saisie mixte USD/CDF refusée. Pas de conversion automatique."
                : code === "DEVISE_SAISIE_INCOMPATIBLE"
                  ? "La devise de la somme doit correspondre aux comptes (sans conversion)."
                  : code === "ECRITURE_NON_EQUILIBREE"
                    ? "Écriture non équilibrée dans chaque devise native."
                    : "Saisie refusée."
          );
          return;
        }
      } else if (modeSaisie === "change") {
        if (!compteChangeId) {
          setErreur("Choisir le compte de trésorerie pour le change.");
          return;
        }
        if (!(Number(tauxDirectionUsd) > 0)) {
          setErreur(
            "Taux direction USD manquant : l’ordonnateur doit le valider dans Paramètres → Taux de change."
          );
          return;
        }
        try {
          const built = buildLignesChange({
            compteTresoId: compteChangeId,
            sens: sensChange,
            montantSource: Number(montantChange),
            tauxDirectionUsd: Number(tauxDirectionUsd) || 0,
            libelle,
          });
          payloadLignes = built.lignes;
        } catch (err) {
          const code = err instanceof Error ? err.message : "ECRITURE_INVALIDE";
          setErreur(
            code === "TAUX_MANQUANT"
              ? "Taux admin manquant : validez l’achat et la vente USD dans Paramètres → Taux de change."
              : "Écriture de change refusée."
          );
          return;
        }
      } else {
        if (alerteRessourceAuDebit) {
          setErreur(alerteRessourceAuDebit);
          return;
        }
        if (!soldesTresoPrets) {
          setErreur(
            "Le disponible des comptes n’est pas encore lu. Attendez l’affichage avant de confirmer."
          );
          return;
        }
        if (alerteFonds.length > 0) {
          setErreur(
            `Fonds insuffisants : ${alerteFonds.join(" ; ")}. Corrigez le montant ou le compte de trésorerie.`
          );
          return;
        }
        payloadLignes = lignes.map((l) => ({
          compteId: l.compteId,
          debit: Number(l.debit || 0),
          credit: Number(l.credit || 0),
          devise: l.devise,
          devise_saisie: l.devise,
        }));
      }

      if (!equilibree) {
        setErreur(
          "Écriture refusée : pièce non équilibrée (débit ≠ crédit). Le bilan ne peut pas être déséquilibré."
        );
        return;
      }

      const refusDiverse = refusOperationDiverse(
        journalPoster,
        payloadLignes.map((l) => {
          const c = comptes.find((compte) => compte.id === l.compteId);
          return {
            compteId: l.compteId,
            numero: c?.numero,
            classe: c?.classe,
            debit: l.debit,
            credit: l.credit,
          };
        })
      );
      if (refusDiverse) {
        setErreur(refusDiverse);
        return;
      }

      const corps = {
          journalCode: journalPoster,
          dateEcriture,
          piece,
          libelle:
            nomTiersPiece && !String(libelle).includes(nomTiersPiece)
              ? `${libelle} — ${nomTiersPiece}`
              : libelle,
          axeProjetId: axeProjetId || undefined,
          budgetLigneId: budgetLigneId || undefined,
          porteSaisie: achatCredit ? "ACHAT" : porteSaisie || undefined,
          axeFondsId: axeFondsId || undefined,
          axeBailleurId: axeBailleurId || undefined,
          pieceJointeNom: pieceJointeNom || undefined,
          pieceJointeBase64: pieceJointeBase64 || undefined,
          motifAbsencePiece: motifAbsencePiece || undefined,
          motifAbsence: motifAbsencePiece || undefined,
          pieceJustifieeAbsence:
            !piece && !pieceJointeNom && !!motifAbsencePiece,
          lignes: payloadLignes,
          achatCredit: achatCredit || undefined,
          dateEcheance: achatCredit ? dateEcheance : undefined,
          ecritureChange: modeSaisie === "change",
          ecritureReglement:
            modeSaisie === "reglement" && !reglementEtendu,
          reglement:
            modeSaisie === "reglement" && !reglementEtendu
              ? {
                  sens: sensPiece,
                  compteContrepartieId: compteReglementId,
                  compteTresoId: compteTresoReglementId,
                  montantObligation: nombreMontantSaisi(montantObligation),
                  deviseObligation,
                  montantCdf: montantsReglementEffectifs.cdf,
                  montantUsd: montantsReglementEffectifs.usd,
                }
              : undefined,
        };
      const res = await fetch(
        posterBrouillard ? "/api/saisie-assistee/brouillard" : "/api/ecritures",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(corps),
        }
      );
      const data = await res.json().catch(() => ({}));
      if (res.status === 409 && data.doublon && posterBrouillard) {
        const suite = window.confirm(data.erreur || "Pièce déjà présente. La placer quand même ?");
        if (!suite) {
          setErreur(data.erreur || "Pièce déjà présente.");
          return;
        }
        const retry = await fetch("/api/saisie-assistee/brouillard", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...corps, confirmerDoublon: true }),
        });
        const encore = await retry.json().catch(() => ({}));
        if (!retry.ok) {
          setErreur(encore.erreur || "Saisie refusée.");
          return;
        }
        setOk(
          encore.alerteDepassement
            ? `Pièce placée au brouillard. Les livres ne sont pas modifiés. ${encore.alerteDepassement}`
            : "Pièce placée au brouillard. Les livres ne sont pas modifiés."
        );
        resetApresOk();
        router.refresh();
        return;
      }
      if (!res.ok) {
        setErreur(data.erreur || "Saisie refusée.");
        return;
      }
      const succes = posterBrouillard
        ? "Pièce placée au brouillard. Les livres ne sont pas modifiés."
        : `Écriture n° ${data.ecriture.numero} enregistrée — ${journalLibelleAvecCode(journalPoster)} conservé.`;
      setOk(data.alerteDepassement ? `${succes} ${data.alerteDepassement}` : succes);
      resetApresOk();
      router.refresh();
    } finally {
      endSubmit(submitLock, setBusy);
    }
  }

  return (
    <>
      {listeSeule ? null : canWrite ? (
        <form className="panel saisie-form" onSubmit={soumettre}>
          {prefillRelance ? (
            <p className="okmsg" data-testid="prefill-relance">
              Formulaire prérempli depuis une ligne en retard
              {prefillRelance.jours
                ? ` (${prefillRelance.jours} jour${prefillRelance.jours > 1 ? "s" : ""})`
                : ""}
              . Vérifiez le tiers, le compte à payer, le montant{" "}
              {formatMontantDevise(Number(prefillRelance.montant), prefillRelance.devise)},
              le projet et la ligne, puis confirmez. Rien n’est écrit avant
              confirmation. Le montant ne peut pas dépasser le solde ouvert{" "}
              {formatMontantDevise(Number(prefillRelance.plafond), prefillRelance.devise)}.
            </p>
          ) : null}
          <h2>{achatCredit ? "Achat à crédit · SYCEBNL" : "Nouvelle écriture · SYCEBNL"}</h2>
          <div className="saisie-aide">
            <p>
              {achatCredit
                ? "Charge ou immobilisation contre fournisseur. Ce n’est pas une sortie de trésorerie. Fournisseur, projet, ligne budgétaire de dépense et date d’échéance obligatoires. L’échéance part au suivi des paiements. USD et CDF restent séparés."
                : peutEcrireDirect
                ? "Date, pièce, libellé, montant, puis Écrire dans les livres ou Placer au brouillard. USD et CDF restent séparés."
                : "Date, pièce, libellé, montant, puis Placer au brouillard. USD et CDF restent séparés. Les livres ne changent qu’après validation."}
            </p>
            <details>
              <summary>Rappel SYCEBNL</summary>
              <p>
                Recevoir des fonds d’un projet de développement. Si les fonds
                servent aux investissements, choisir le compte{" "}
                <strong>Fonds affectés aux investissements</strong>{" "}
                (<strong>162000</strong> à <strong>164000</strong>). S’ils
                servent au fonctionnement, choisir le compte{" "}
                <strong>Fonds d’administration</strong> (<strong>462000</strong>{" "}
                à <strong>464000</strong>). Les fonds arrivent sur{" "}
                <strong>Banques locales</strong> (<strong>521000</strong>),{" "}
                <strong>Caisse en monnaie nationale</strong> (
                <strong>571000</strong>) ou{" "}
                <strong>Monnaie électronique – téléphone portable</strong> (
                <strong>552000</strong>). À l’emploi des charges, les fonds
                d’administration passent en produit. Les autres ressources
                restent des produits selon leur nature.{" "}
                <strong>Cotisations des adhérents</strong> (
                <strong>701000</strong>) et{" "}
                <strong>Profits sur créances</strong> (<strong>751000</strong>)
                ne reçoivent plus de fonds. Le gestionnaire choisit le compte
                par son nom. Le comptable voit le libellé officiel et le
                numéro.
              </p>
            </details>
          </div>

          {versBrouillard ? null : (
          <fieldset
            className="saisie-groupe mode-saisie-toggle"
            data-testid="journal-porte"
          >
            <legend>Journaux</legend>
            <div className="saisie-journaux">
              {journauxOrdonnes.map((j) => (
                <label
                  key={j.code}
                  className={
                    journalCode === j.code
                      ? "mode-saisie-opt active"
                      : "mode-saisie-opt"
                  }
                  onClick={() => choisirJournal(j.code)}
                >
                  <input
                    type="radio"
                    name="journalCode"
                    value={j.code}
                    checked={journalCode === j.code}
                    onChange={() => choisirJournal(j.code)}
                    onClick={() => choisirJournal(j.code)}
                  />
                  {journalLibelleAvecCode(j.code, j.libelle)}
                </label>
              ))}
            </div>
            <p className="saisie-porte-note muted">{noteRoleJournal(journalCode)}</p>
          </fieldset>
          )}

          <fieldset className="saisie-groupe">
            <legend>Pièce</legend>
            <div className="saisie-grid saisie-grid-3">
              <label>
                Date
                <input
                  name="dateEcriture"
                  type="date"
                  required
                  value={dateEcriture}
                  onChange={(e) => setDateEcriture(e.target.value)}
                />
              </label>
              <label>
                N° pièce
                <input
                  name="piece"
                  placeholder="N° facture / reçu"
                  value={piece}
                  onChange={(e) => setPiece(e.target.value)}
                />
              </label>
              <label className="saisie-span-all">
                Libellé
                <input
                  name="libelle"
                  required
                  value={libelle}
                  onChange={(e) => setLibelle(e.target.value)}
                />
              </label>
            </div>
            <details
              className="saisie-justificatif"
              open={!!pieceJointeNom || !!motifAbsencePiece}
            >
              <summary>Justificatif</summary>
              <div className="saisie-grid saisie-grid-3">
                <label>
                  Fichier pièce (stocké en local)
                  <input
                    type="file"
                    accept="image/*,.pdf"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (!f) {
                        setPieceJointeNom("");
                        setPieceJointeBase64("");
                        return;
                      }
                      setPieceJointeNom(f.name);
                      const buf = await f.arrayBuffer();
                      const bytes = new Uint8Array(buf);
                      let binary = "";
                      for (let i = 0; i < bytes.length; i += 1) {
                        binary += String.fromCharCode(bytes[i]);
                      }
                      setPieceJointeBase64(btoa(binary));
                    }}
                  />
                </label>
                <label className="saisie-span-2">
                  Motif si pas de pièce
                  <input
                    placeholder="ex. reçu oral en attente"
                    value={motifAbsencePiece}
                    onChange={(e) => setMotifAbsencePiece(e.target.value)}
                  />
                </label>
              </div>
            </details>
          </fieldset>

          <fieldset className="saisie-groupe">
            <legend>Axes</legend>
            <div className="saisie-grid saisie-grid-3">
              <label>
                Axe projet (obligatoire)
                <select
                  required
                  value={personnelOrganisation ? "__organisation__" : axeProjetId}
                  onChange={(e) => {
                    const valeur = e.target.value;
                    setPersonnelOrganisation(valeur === "__organisation__");
                    setAxeProjetId(valeur === "__organisation__" ? "" : valeur);
                    setBudgetLigneId("");
                    setAxeBailleurId("");
                  }}
                >
                  <option value="">— choisir un projet —</option>
                  {peutEcrireDirect ? (
                    <option value="__organisation__">Personnel de l’organisation</option>
                  ) : null}
                  {axesProjet.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.code} — {a.libelle}
                    </option>
                  ))}
                </select>
                {axesProjet.length === 0 ? (
                  <span className="page-sub">
                    Aucun projet opérationnel — un projet sans bailleur n’accepte
                    pas d’écriture.{" "}
                    <Link href="/parametres-projets">Paramètres → Projets</Link>
                  </span>
                ) : null}
                {axeProjetId ? (
                  <span className="page-sub">
                    {phraseDatesProjet(
                      axes.find((a) => a.id === axeProjetId),
                      dateEcriture
                    )}
                  </span>
                ) : null}
              </label>
              <label>
                Ligne budgétaire (obligatoire)
                <select
                  required
                  data-testid="ligne-budgetaire"
                  value={budgetLigneId}
                  onChange={(e) => setBudgetLigneId(e.target.value)}
                >
                  <option value="">— choisir une ligne du projet —</option>
                  {lignesBudgetProjet.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.code} — {l.libelle}
                      {typeLigneEnregistre(l) === "ressource"
                        ? " · Ressource"
                        : typeLigneEnregistre(l) === "depense"
                          ? ` · Dépense · ${libellePhaseProjet(l.phase_projet)}`
                          : " · Type à préciser"}
                    </option>
                  ))}
                </select>
                {(axeProjetId || personnelOrganisation) && lignesBudgetProjet.length === 0 ? (
                  <span className="page-sub">
                    Aucune ligne pour ce projet —{" "}
                    <Link href="/parametres-budget">Paramètres → Budget</Link>
                  </span>
                ) : null}
                {(axeProjetId || personnelOrganisation) && lignesBudgetProjet.length > 0 ? (
                  <span className="page-sub" data-testid="lignes-budget-projet">
                    {receptionRessources
                      ? `${lignesBudgetProjet.length} ligne${
                          lignesBudgetProjet.length > 1 ? "s" : ""
                        } Ressource de ce projet`
                      : achatCredit || porteSaisie === "SORTIE"
                        ? `${lignesBudgetProjet.length} ligne${
                            lignesBudgetProjet.length > 1 ? "s" : ""
                          } Dépense de ce projet`
                        : `${lignesBudgetProjet.length} ligne${
                            lignesBudgetProjet.length > 1 ? "s" : ""
                          } de ce projet`}
                  </span>
                ) : null}
              </label>
              <label>
                Axe fonds
                <select
                  value={axeFondsId}
                  onChange={(e) => setAxeFondsId(e.target.value)}
                >
                  <option value="">—</option>
                  {axesFonds.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.code} — {a.libelle}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Axe bailleur (obligatoire)
                <select
                  required={!personnelOrganisation}
                  value={axeBailleurId}
                  onChange={(e) => setAxeBailleurId(e.target.value)}
                >
                  <option value="">
                    {axeProjetId
                      ? "— choisir un bailleur du projet —"
                      : "— choisir d’abord un projet —"}
                  </option>
                  {axesBailleur.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.code} — {a.libelle}
                    </option>
                  ))}
                </select>
                {axeProjetId && axesBailleur.length === 0 ? (
                  <span className="page-sub">
                    Ce projet n’a aucun bailleur —{" "}
                    <Link href="/parametres-projets">Paramètres → Projets</Link>
                  </span>
                ) : null}
                {axeProjetId && axesBailleur.length === 1 ? (
                  <span className="page-sub">
                    Bailleur unique de ce projet, déjà proposé.
                  </span>
                ) : null}
              </label>
            </div>
          </fieldset>

          <div
            className="saisie-operations"
            data-testid="operations-journal"
            data-journal={journalCode}
            data-porte={porteSaisie || ""}
            data-achat-credit={achatCredit ? "1" : ""}
            data-mode={modeSaisie}
          >
            {(() => {
              const rendreOperation = (modeOp: ModeJournal) => {
              const actif = modeJournal === modeOp;
              const montrerSimple =
                actif && (modeOp === "cloture" || modeOp === "od" || modeOp === "simple");
              const montrerChange = actif && modeOp === "change";
              const montrerReglement =
                actif &&
                (modeOp === "reglement" || modeOp === "paiement" || modeOp === "encaissement");
              const montrerMulti = actif && modeOp === "multi";
              return (
                <details
                  key={modeOp}
                  className="saisie-operation"
                  open={actif}
                  data-mode={modeOp}
                >
                  <summary
                    onClick={(e) => {
                      e.preventDefault();
                      setModeJournal(modeOp);
                      if (modeOp === "paiement") setSensReglement("PAIEMENT");
                      if (modeOp === "encaissement") setSensReglement("ENCAISSEMENT");
                    }}
                  >
                    {achatCredit ? "Achat à crédit" : libelleModeJournal(modeOp)}
                  </summary>
                  {montrerSimple ? (
            <fieldset
              className="saisie-groupe mode-panel mode-panel-simple"
              hidden={modeSaisie !== "simple"}
              aria-hidden={modeSaisie !== "simple"}
              data-testid={achatCredit ? "form-achat-credit" : undefined}
            >
              <legend>{achatCredit ? "Charge contre fournisseur" : legendLigneUnique(modeJournal)}</legend>
              <div className="saisie-grid saisie-grid-2">
                <label>
                  {achatCredit
                    ? "Charge ou immobilisation"
                    : porteSaisie === "ENTREE"
                      ? "Où arrivent les fonds"
                      : porteSaisie === "SORTIE"
                        ? "Banque, caisse ou mobile money"
                        : "Compte à débiter"}
                  <CompteNumeroChamp
                    testId="compte-debit"
                    comptes={achatCredit ? comptesDebitAchat : comptesPorte}
                    value={compteDebitId}
                    onChange={setCompteDebitId}
                    required={modeSaisie === "simple"}
                    disabled={modeSaisie !== "simple"}
                  />
                </label>
                <label>
                  {achatCredit
                    ? "Compte fournisseur"
                    : porteSaisie === "ENTREE"
                      ? "D’où viennent les fonds"
                      : porteSaisie === "SORTIE"
                        ? "Ce qui est payé"
                        : "Compte à créditer"}
                  <CompteNumeroChamp
                    testId="compte-credit"
                    comptes={achatCredit ? comptesCreditAchat : comptesPorte}
                    value={compteCreditId}
                    onChange={(id) => {
                      setCompteCreditId(id);
                      if (achatCredit) {
                        setTiersChoisiId("");
                        setNomOccasionnel("");
                      }
                    }}
                    required={modeSaisie === "simple"}
                    disabled={modeSaisie !== "simple"}
                  />
                </label>
              </div>
              {achatCredit ? (
              <div className="saisie-grid saisie-grid-2" data-testid="choix-tiers-achat">
                <label>
                  Fournisseurs enregistrés
                  <select
                    data-testid="liste-tiers"
                    value={tiersChoisiId}
                    onChange={(e) => {
                      setTiersChoisiId(e.target.value);
                      if (e.target.value) setNomOccasionnel("");
                    }}
                    disabled={modeSaisie !== "simple"}
                  >
                    <option value="">Aucun — tiers occasionnel</option>
                    {tiers
                      .filter((t) => t.actif !== false && (t.type_tiers === "fournisseur" || t.type_tiers === "prestataire"))
                      .map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.code} — {t.nom}
                      </option>
                    ))}
                  </select>
                  {tiers.filter((t) => t.actif !== false && (t.type_tiers === "fournisseur" || t.type_tiers === "prestataire")).length === 0 ? (
                    <span className="muted">
                      Aucun fournisseur enregistré. Saisir le nom occasionnel, ou créer la fiche dans l’auxiliaire tiers.
                    </span>
                  ) : null}
                </label>
                <label>
                  Nom occasionnel
                  <input
                    data-testid="nom-occasionnel"
                    value={nomOccasionnel}
                    onChange={(e) => {
                      setNomOccasionnel(e.target.value);
                      if (e.target.value) setTiersChoisiId("");
                    }}
                    placeholder="Fournisseur occasionnel…"
                    disabled={modeSaisie !== "simple" || Boolean(tiersChoisiId)}
                  />
                </label>
                <p className="muted">
                  Le nom figure sur la pièce. Une fiche tiers permanente reste possible, sans être obligatoire.
                </p>
                <label>
                  Date d’échéance
                  <input
                    data-testid="date-echeance-achat"
                    type="date"
                    required
                    value={dateEcheance}
                    onChange={(e) => setDateEcheance(e.target.value)}
                    disabled={modeSaisie !== "simple"}
                  />
                </label>
                <p className="muted">
                  L’échéance sert au suivi des paiements dans Échéances et retards.
                </p>
              </div>
              ) : null}
              <div className="saisie-grid saisie-grid-4">
                <label>
                  Devise de la somme
                  <select
                    value={deviseSaisie}
                    onChange={(e) =>
                      setDeviseSaisie(normalizeDevise(e.target.value))
                    }
                    disabled={modeSaisie !== "simple"}
                  >
                    <option value="USD">USD</option>
                    <option value="CDF">CDF</option>
                  </select>
                </label>
                <p className="muted" style={{ gridColumn: "1 / -1", margin: 0 }}>
                  La devise de la somme s’applique aux deux comptes. Un numéro
                  accepte USD et CDF.
                </p>
                <label>
                  Somme
                  <input
                    className="num"
                    inputMode="decimal"
                    required={modeSaisie === "simple"}
                    disabled={modeSaisie !== "simple"}
                    placeholder="0,00"
                    value={montantUnique}
                    onChange={(e) => setMontantUnique(e.target.value)}
                  />
                </label>
                <label>
                  Taux d’achat USD (admin)
                  <input
                    className="num"
                    readOnly
                    tabIndex={-1}
                    title="Fixé par l’ordonnateur — Paramètres → Taux de change"
                    placeholder="Non défini"
                    value={tauxAchatUsd}
                    aria-readonly="true"
                  />
                </label>
                <label>
                  Taux de vente USD (admin)
                  <input
                    className="num"
                    readOnly
                    tabIndex={-1}
                    title="Fixé par l’ordonnateur — Paramètres → Taux de change"
                    placeholder="Non défini"
                    value={tauxVenteUsd}
                    aria-readonly="true"
                  />
                </label>
              </div>
              <p className="saisie-taux-note muted">
                Taux en FC pour 1 USD, lecture seule ·{" "}
                <Link href="/parametres-change">Paramètres → Taux de change</Link>
              </p>
              <div className="saisie-statut muted">
                {mixte ? (
                  <span className="badge warn">
                    Mixte {deviseDebit}/{deviseCredit} — refusé. Utilisez le
                    solde de la même devise, ou une écriture de change.
                  </span>
                ) : compteDebit && compteCredit ? (
                  <span className="badge ok">
                    Même devise ({deviseDebit}) — pas de conversion
                  </span>
                ) : (
                  <span className="badge warn">Choisir les comptes</span>
                )}
                {[compteCredit, compteDebit]
                  .filter(
                    (c, i, arr): c is Compte =>
                      !!c && arr.findIndex((x) => x?.id === c.id) === i
                  )
                  .map((c) => {
                    const actuel = soldesCompteTreso(c.id);
                    const apres = previewSimple
                      ? soldeApresLignes({
                          compteId: c.id,
                          soldeCdf: actuel.cdf,
                          soldeUsd: actuel.usd,
                          lignes: previewSimple.lignes,
                          sensSolde: c.sens_solde,
                        })
                      : actuel;
                    return (
                      <div key={c.id} style={{ marginTop: "0.35rem" }}>
                        <div>
                          {libelleCompteChoix(c)}
                        </div>
                        <DispoTresoLignes
                          actuelCdf={actuel.cdf}
                          actuelUsd={actuel.usd}
                          apresCdf={apres.cdf}
                          apresUsd={apres.usd}
                          montrerApres={!!previewSimple}
                          treso={estCompteTreso(c)}
                          pret={soldesTresoPrets}
                        />
                      </div>
                    );
                  })}
                {equilibree && previewSimple ? (
                  <div style={{ marginTop: "0.35rem" }}>
                    Débit {formatMontantDevise(totaux.montantDebit, deviseDebit)}{" "}
                    · Crédit{" "}
                    {formatMontantDevise(totaux.montantCredit, deviseCredit)}
                    {" "}
                    · équilibre natif {deviseDebit}
                  </div>
                ) : null}
                {alerteRessourceAuDebit ? (
                  <div className="error" style={{ marginTop: "0.35rem" }} role="alert">
                    {alerteRessourceAuDebit}
                  </div>
                ) : null}
                {alerteFonds.length > 0 ? (
                  <div className="error" style={{ marginTop: "0.35rem" }}>
                    Fonds insuffisants : {alerteFonds.join(" ; ")}
                  </div>
                ) : null}
              </div>
            </fieldset>
                  ) : null}
                  {montrerChange ? (
            <fieldset
              className="saisie-groupe mode-panel mode-panel-change"
              hidden={modeSaisie !== "change"}
              aria-hidden={modeSaisie !== "change"}
            >
              <legend>Convertir des dollars et des francs</legend>
              <p className="saisie-aide">
                Convertir sur le même compte de banque, de caisse ou de
                mobile money, choisi par son nom. Indiquer si l’on cède des
                dollars pour recevoir des francs, ou l’inverse. Le cours est
                celui fixé par la direction. Cette pièce n’enregistre ni gain
                ni perte. Le libellé officiel et le numéro restent affichés.
              </p>
              <div className="saisie-grid saisie-grid-3">
              <label>
                Banque, caisse ou mobile money
                <CompteNumeroChamp
                  testId="compte-change"
                  comptes={comptesTreso}
                  value={compteChangeId}
                  onChange={setCompteChangeId}
                  required={modeSaisie === "change"}
                  disabled={modeSaisie !== "change"}
                />
              </label>
              <label>
                Sens de la conversion
                <select
                  value={sensChange}
                  onChange={(e) =>
                    setSensChange(e.target.value as SensChange)
                  }
                  disabled={modeSaisie !== "change"}
                >
                  <option value="USD_VERS_CDF">
                    Céder des dollars, recevoir des francs
                  </option>
                  <option value="CDF_VERS_USD">
                    Céder des francs, recevoir des dollars
                  </option>
                </select>
              </label>
              <label>
                Montant cédé
                <input
                  className="num"
                  inputMode="decimal"
                  required={modeSaisie === "change"}
                  disabled={modeSaisie !== "change"}
                  placeholder="0,00"
                  value={montantChange}
                  onChange={(e) => setMontantChange(e.target.value)}
                />
                <span className="muted" style={{ fontSize: "0.85em" }}>
                  {sensChange === "USD_VERS_CDF" ? "USD" : "CDF"}
                </span>
              </label>
              </div>
              {compteChangeId ? (
                (() => {
                  const actuel = soldesCompteTreso(compteChangeId);
                  const cChange = comptes.find((x) => x.id === compteChangeId);
                  const apres = previewChange
                    ? soldeApresLignes({
                        compteId: compteChangeId,
                        soldeCdf: actuel.cdf,
                        soldeUsd: actuel.usd,
                        lignes: previewChange.lignes,
                        sensSolde: cChange?.sens_solde,
                      })
                    : actuel;
                  return (
                    <DispoTresoLignes
                      actuelCdf={actuel.cdf}
                      actuelUsd={actuel.usd}
                      apresCdf={apres.cdf}
                      apresUsd={apres.usd}
                      montrerApres={!!previewChange}
                      treso={cChange ? estCompteTreso(cChange) : true}
                      pret={soldesTresoPrets}
                    />
                  );
                })()
              ) : null}
              {previewChange ? (
                <div className="muted saisie-preview">
                  <p>
                    Conversion · {previewChange.lignes.length} lignes · cours
                    du jour {previewChange.tauxApplique} FC pour 1 USD · la
                    pièce s’équilibre en francs. Aucun gain ni perte.
                    {Math.abs(previewChange.ecartCdf) >= 0.005
                      ? ` · écart ${formatMontantDevise(previewChange.ecartCdf, "CDF")}`
                      : ""}
                  </p>
                  <ul>
                    {previewChange.lignes.map((l, i) => {
                      const c = comptes.find((x) => x.id === l.compteId);
                      const sens = l.debit > 0 ? "Débit" : "Crédit";
                      const m = l.debit > 0 ? l.debit : l.credit;
                      return (
                        <li key={`${l.compteId}-${i}`}>
                          {sens} {c ? libelleCompteChoix(c) : l.compteId}{" "}
                          {formatMontantDevise(m, l.devise)}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ) : null}
            </fieldset>
                  ) : null}
                  {montrerReglement ? (
            <fieldset
              className="saisie-groupe mode-panel mode-panel-reglement"
              hidden={modeSaisie !== "reglement"}
              aria-hidden={modeSaisie !== "reglement"}
            >
              <legend>{libellesPiece.legend}</legend>
              <p className="saisie-aide">{libellesPiece.aide}</p>
              {montreSensReglementPiece(journalCode, modeJournal) ? (
              <div className="saisie-grid saisie-grid-2">
              <label>
                Sens du règlement
                <select
                  data-testid="sens-reglement"
                  value={sensReglement}
                  onChange={(e) =>
                    setSensReglement(
                      e.target.value === "ENCAISSEMENT"
                        ? "ENCAISSEMENT"
                        : "PAIEMENT"
                    )
                  }
                  disabled={modeSaisie !== "reglement"}
                >
                  <option value="PAIEMENT">Sortie de fonds (paiement)</option>
                  <option value="ENCAISSEMENT">Réception de fonds (encaissement)</option>
                </select>
              </label>
              </div>
              ) : null}
              <div className="saisie-grid saisie-grid-2">
              {journalVirementInterne(journalCode) ? (
              <label>
                Banque, caisse ou mobile money d’origine
                <CompteNumeroChamp
                  testId="compte-treso-origine"
                  comptes={comptesTreso}
                  value={compteTresoReglementId}
                  onChange={setCompteTresoReglementId}
                  required={modeSaisie === "reglement"}
                  disabled={modeSaisie !== "reglement"}
                />
              </label>
              ) : (
              <label>
                {libellesPiece.compteContrepartie}
                <CompteNumeroChamp
                  testId="compte-contrepartie"
                  comptes={comptes.filter((c) =>
                    compteContrepartiePorte(c, journalCode, sensPiece)
                  )}
                  value={compteReglementId}
                  onChange={(id) => {
                    setCompteReglementId(id);
                    setTiersChoisiId("");
                    setNomOccasionnel("");
                    const choisi = comptes.find((c) => c.id === id);
                    if (estContrepartieSalaire(choisi?.numero)) {
                      setDeviseObligation("CDF");
                    }
                  }}
                  required={modeSaisie === "reglement"}
                  disabled={modeSaisie !== "reglement"}
                />
              </label>
              )}
              <label>
                {journalVirementInterne(journalCode)
                  ? "Banque, caisse ou mobile money de destination"
                  : "Banque, caisse ou mobile money"}
                <CompteNumeroChamp
                  testId={
                    journalVirementInterne(journalCode)
                      ? "compte-treso-destination"
                      : "compte-tresorerie"
                  }
                  comptes={
                    journalVirementInterne(journalCode)
                      ? comptesTreso.filter((c) => c.id !== compteTresoReglementId)
                      : comptesTreso
                  }
                  value={
                    journalVirementInterne(journalCode)
                      ? compteReglementId
                      : compteTresoReglementId
                  }
                  onChange={
                    journalVirementInterne(journalCode)
                      ? setCompteReglementId
                      : setCompteTresoReglementId
                  }
                  required={modeSaisie === "reglement"}
                  disabled={modeSaisie !== "reglement"}
                />
              </label>
              </div>
              {typeTiersContrepartie ? (
              <div className="saisie-grid saisie-grid-2" data-testid="choix-tiers-paiement">
                <label>
                  {typeTiersContrepartie === "fournisseur"
                    ? "Fournisseurs enregistrés"
                    : "Clients enregistrés"}
                  <select
                    data-testid="liste-tiers"
                    value={tiersChoisiId}
                    onChange={(e) => {
                      setTiersChoisiId(e.target.value);
                      if (e.target.value) setNomOccasionnel("");
                    }}
                    disabled={modeSaisie !== "reglement"}
                  >
                    <option value="">Aucun — tiers occasionnel</option>
                    {tiersProposes.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.code} — {t.nom}
                      </option>
                    ))}
                  </select>
                  {typeTiersContrepartie === "fournisseur" && tiersProposes.length === 0 ? (
                    <span className="muted">
                      Aucun fournisseur enregistré. Saisir le nom occasionnel, ou créer la fiche dans l’auxiliaire tiers.
                    </span>
                  ) : null}
                </label>
                <label>
                  Nom occasionnel
                  <input
                    data-testid="nom-occasionnel"
                    value={nomOccasionnel}
                    onChange={(e) => {
                      setNomOccasionnel(e.target.value);
                      if (e.target.value) setTiersChoisiId("");
                    }}
                    placeholder="Taxi, main-d’œuvre occasionnelle…"
                    disabled={modeSaisie !== "reglement" || Boolean(tiersChoisiId)}
                  />
                </label>
                <p className="muted">
                  Le nom figure sur la pièce. Une fiche tiers permanente reste possible, sans être obligatoire.
                </p>
              </div>
              ) : null}
              {reglementEtendu
                ? beneficiairesExtra.map((ben, idx) => {
                    const src = sourcesExtra[idx] || {
                      compteId: "",
                      montant: "",
                      montantCdf: "",
                      montantUsd: "",
                    };
                    const deviseBeneficiaire =
                      deviseBeneficiaireLigneAjoutee(deviseObligation);
                    const devisesSource = devisesSourceLigneAjoutee(
                      deviseObligation,
                      modeReglementDevise
                    );
                    return (
                    <div
                      key={`ajout-deux-cotes-${idx}`}
                      className="saisie-grid saisie-grid-2"
                      data-testid="ligne-ajout-deux-cotes"
                      style={{ marginTop: "0.55rem" }}
                    >
                      <div data-testid="ligne-beneficiaire-extra">
                        <label>
                          {libellesPiece.autreContrepartie}
                          <CompteNumeroChamp
                            testId={`compte-beneficiaire-extra-${idx}`}
                            comptes={comptes.filter((c) =>
                              compteContrepartiePorte(c, journalCode, sensPiece)
                            )}
                            value={ben.compteId}
                            onChange={(id) => {
                              const next = [...beneficiairesExtra];
                              next[idx] = { ...ben, compteId: id };
                              setBeneficiairesExtra(next);
                            }}
                          />
                        </label>
                        <label>
                          Montant ({deviseBeneficiaire})
                          <input
                            className="num"
                            inputMode="decimal"
                            placeholder="0,00"
                            value={ben.montant}
                            onChange={(e) => {
                              const next = [...beneficiairesExtra];
                              next[idx] = { ...ben, montant: e.target.value };
                              setBeneficiairesExtra(next);
                            }}
                          />
                        </label>
                      </div>
                      <div data-testid="ligne-source-extra">
                        <label>
                          {libellesPiece.autreTreso}
                          <CompteNumeroChamp
                            testId={`compte-source-extra-${idx}`}
                            comptes={[
                              ...comptesTreso,
                              ...comptes.filter(
                                (c) =>
                                  estCompteTreso(c) &&
                                  !comptesTreso.some((t) => t.id === c.id)
                              ),
                            ]}
                            value={src.compteId}
                            onChange={(id) => {
                              const next = [...sourcesExtra];
                              next[idx] = { ...src, compteId: id };
                              setSourcesExtra(next);
                            }}
                          />
                        </label>
                        {modeReglementDevise === "mixte" ? (
                          <>
                            <label>
                              Montant USD
                              <input
                                className="num"
                                inputMode="decimal"
                                placeholder="0,00"
                                value={src.montantUsd}
                                onChange={(e) => {
                                  const next = [...sourcesExtra];
                                  next[idx] = {
                                    ...src,
                                    montantUsd: e.target.value,
                                  };
                                  setSourcesExtra(next);
                                }}
                              />
                            </label>
                            <label>
                              Montant CDF
                              <input
                                className="num"
                                inputMode="decimal"
                                placeholder="0,00"
                                value={src.montantCdf}
                                onChange={(e) => {
                                  const next = [...sourcesExtra];
                                  next[idx] = {
                                    ...src,
                                    montantCdf: e.target.value,
                                  };
                                  setSourcesExtra(next);
                                }}
                              />
                            </label>
                          </>
                        ) : (
                          <label>
                            Montant ({devisesSource[0]})
                            <input
                              className="num"
                              inputMode="decimal"
                              placeholder="0,00"
                              value={src.montant}
                              onChange={(e) => {
                                const next = [...sourcesExtra];
                                next[idx] = { ...src, montant: e.target.value };
                                setSourcesExtra(next);
                              }}
                            />
                          </label>
                        )}
                      </div>
                    </div>
                    );
                  })
                : null}
              <div className="saisie-grid saisie-grid-3">
              <label>
                {libellesPiece.montant}
                <input
                  className="num"
                  data-testid="montant-obligation"
                  inputMode="decimal"
                  required={modeSaisie === "reglement"}
                  disabled={modeSaisie !== "reglement"}
                  placeholder="0,00"
                  value={montantObligation}
                  onChange={(e) => setMontantObligation(e.target.value)}
                />
              </label>
              <label>
                {libellesPiece.devise}
                <select
                  data-testid="devise-obligation"
                  value={deviseObligation}
                  onChange={(e) =>
                    setDeviseObligation(normalizeDevise(e.target.value))
                  }
                  disabled={modeSaisie !== "reglement"}
                >
                  <option value="USD">USD</option>
                  <option value="CDF">CDF</option>
                </select>
              </label>
              <label>
                {libellesPiece.comment}
                <select
                  value={modeReglementDevise}
                  onChange={(e) => {
                    modeReglementManuel.current = true;
                    setChangeOuvertAuto(false);
                    setModeReglementDevise(
                      e.target.value as "meme" | "autre" | "mixte"
                    );
                  }}
                  disabled={modeSaisie !== "reglement"}
                >
                  <option value="meme">Dans la même devise</option>
                </select>
              </label>
              {modeReglementDevise === "mixte" ? (
                <>
                  <label>
                    Montant réglé en CDF
                    <input
                      className="num"
                      inputMode="decimal"
                      disabled={modeSaisie !== "reglement"}
                      value={montantRegleCdf}
                      onChange={(e) => setMontantRegleCdf(e.target.value)}
                    />
                  </label>
                  <label>
                    Montant réglé en USD
                    <input
                      className="num"
                      inputMode="decimal"
                      disabled={modeSaisie !== "reglement"}
                      value={montantRegleUsd}
                      onChange={(e) => setMontantRegleUsd(e.target.value)}
                    />
                  </label>
                </>
              ) : null}
              <p className="muted">
                Le règlement se fait dans la devise due. Pour payer ou
                encaisser dans l’autre devise, convertir d’abord sur la
                banque, la caisse ou le mobile money. Le libellé officiel et
                le numéro restent affichés.
              </p>
              {modeReglementDevise === "meme" ? null : (
              <label>
                {paiementSalaire ? "Taux de vente USD (admin)" : "Taux direction (admin)"}
                <input
                  className="num"
                  readOnly
                  tabIndex={-1}
                  value={paiementSalaire ? tauxVenteUsd : tauxDirectionUsd}
                  aria-readonly="true"
                />
                <span className="muted" style={{ fontSize: "0.85em" }}>
                  FC pour 1 USD — lecture seule ·{" "}
                  <Link href="/parametres-change">Paramètres → Taux de change</Link>
                </span>
              </label>
              )}
              {compteTresoReglementId ? (
                (() => {
                  const actuel = soldesCompteTreso(compteTresoReglementId);
                  const cTreso = comptes.find(
                    (x) => x.id === compteTresoReglementId
                  );
                  const apres = previewReglement
                    ? soldeApresLignes({
                        compteId: compteTresoReglementId,
                        soldeCdf: actuel.cdf,
                        soldeUsd: actuel.usd,
                        lignes: lignesReglementEffectives || previewReglement.lignes,
                        sensSolde: cTreso?.sens_solde,
                      })
                    : actuel;
                  return (
                    <DispoTresoLignes
                      actuelCdf={actuel.cdf}
                      actuelUsd={actuel.usd}
                      apresCdf={apres.cdf}
                      apresUsd={apres.usd}
                      montrerApres={!!previewReglement}
                      treso={cTreso ? estCompteTreso(cTreso) : true}
                      pret={soldesTresoPrets}
                    />
                  );
                })()
              ) : null}
              {compteReglementId && compteReglementId !== compteTresoReglementId ? (
                (() => {
                  const cContre = comptes.find((x) => x.id === compteReglementId);
                  if (!cContre) return null;
                  const actuel = soldesCompteTreso(compteReglementId);
                  const apres = previewReglement
                    ? soldeApresLignes({
                        compteId: compteReglementId,
                        soldeCdf: actuel.cdf,
                        soldeUsd: actuel.usd,
                        lignes: lignesReglementEffectives || previewReglement.lignes,
                        sensSolde: cContre.sens_solde,
                      })
                    : actuel;
                  return (
                    <div style={{ marginTop: "0.35rem" }}>
                      <div>{libelleCompteChoix(cContre)}</div>
                      <DispoTresoLignes
                        actuelCdf={actuel.cdf}
                        actuelUsd={actuel.usd}
                        apresCdf={apres.cdf}
                        apresUsd={apres.usd}
                        montrerApres={!!previewReglement}
                        treso={estCompteTreso(cContre)}
                        pret={soldesTresoPrets}
                      />
                    </div>
                  );
                })()
              ) : null}
              </div>
              {previewReglement ? (
                <div className="muted saisie-preview">
                  <p>
                    Pièce unique · {(lignesReglementEffectives || previewReglement.lignes).length} lignes ·
                    règlement{" "}
                    {formatMontantDevise(previewReglement.montantUsd, "USD")} +{" "}
                    {formatMontantDevise(previewReglement.montantCdf, "CDF")} ·
                    cours du jour {previewReglement.tauxDirectionUsd} FC pour 1
                    USD
                    {previewReglement.ecartChangeCdf > 0
                      ? ` · l’écart entre le cours du jour et le coût d’origine, ${formatMontantDevise(previewReglement.ecartChangeCdf, "CDF")}, est isolé en francs sur Pertes de change financières (676000) ou Gains de change financiers (776000)`
                      : " · le cours du jour est le même que le coût d’origine, aucun écart de change n’est isolé"}
                  </p>
                  <ul>
                    {(lignesReglementEffectives || previewReglement.lignes).map((l, i) => {
                      const c = comptes.find((x) => x.id === l.compteId);
                      const sens = l.debit > 0 ? "Débit" : "Crédit";
                      const m = l.debit > 0 ? l.debit : l.credit;
                      return (
                        <li key={`${l.compteId}-${i}`}>
                          {sens} {c ? libelleCompteChoix(c) : l.compteId}{" "}
                          {formatMontantDevise(m, l.devise)}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ) : null}
              {alerteFonds.length > 0 && modeSaisie === "reglement" ? (
                <p className="error">
                  Fonds insuffisants : {alerteFonds.join(" ; ")}
                </p>
              ) : null}
              {previewReglement ? (
                <p style={{ marginTop: "0.45rem" }} data-testid="ecart-equilibre">
                  {ecartsEquilibre.length === 0 ? (
                    <span className="badge ok">Équilibrée</span>
                  ) : (
                    <>
                      <span className="badge warn">Non équilibrée</span>{" "}
                      <span>{texteEcartEquilibre}</span>
                    </>
                  )}
                </p>
              ) : null}
              {reglementEtendu ? (
                <label style={{ display: "block", marginTop: "0.55rem" }}>
                  Montant de cette trésorerie
                  <input
                    className="num"
                    inputMode="decimal"
                    data-testid="montant-treso-reglement"
                    value={montantTresoReglement}
                    onChange={(e) => setMontantTresoReglement(e.target.value)}
                  />
                </label>
              ) : null}
              <div className="actions" style={{ marginTop: "0.55rem" }}>
                <button
                  type="button"
                  className="btn secondary"
                  data-testid="ajouter-ligne-paiement"
                  onClick={passerReglementEnMultiLignes}
                >
                  Ajouter une ligne
                </button>
              </div>
            </fieldset>
                  ) : null}
                  {montrerMulti ? (
            <fieldset
              className="saisie-groupe mode-panel mode-panel-multi"
              hidden={modeSaisie !== "multi"}
              aria-hidden={modeSaisie !== "multi"}
            >
              <legend>Lignes débit / crédit</legend>
              <table className="table saisie-lignes">
                <thead>
                  <tr>
                    <ThTri
                      cle="compte"
                      tri={triSaisie.tri}
                      onTri={triSaisie.changerTri}
                    >
                      Compte
                    </ThTri>
                    <ThTri
                      cle="devise"
                      tri={triSaisie.tri}
                      onTri={triSaisie.changerTri}
                    >
                      Devise
                    </ThTri>
                    <ThTri
                      cle="debit"
                      tri={triSaisie.tri}
                      onTri={triSaisie.changerTri}
                      className="num"
                    >
                      Débit
                    </ThTri>
                    <ThTri
                      cle="credit"
                      tri={triSaisie.tri}
                      onTri={triSaisie.changerTri}
                      className="num"
                    >
                      Crédit
                    </ThTri>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {triSaisie.lignesTriees.map((l) => {
                    const idx = l.idx;
                    const ligne = lignes[idx];
                    return (
                      <tr key={idx}>
                        <td>
                          <CompteNumeroChamp
                            testId={`compte-ligne-${idx}`}
                            comptes={comptesPorte}
                            value={ligne.compteId}
                            onChange={(id) => {
                              const next = [...lignes];
                              next[idx] = {
                                ...ligne,
                                compteId: id,
                              };
                              setLignes(next);
                            }}
                            required={modeSaisie === "multi"}
                            disabled={modeSaisie !== "multi"}
                          />
                        </td>
                        <td>
                          <select
                            value={ligne.devise}
                            disabled={modeSaisie !== "multi"}
                            onChange={(e) => {
                              const next = [...lignes];
                              next[idx] = {
                                ...ligne,
                                devise: normalizeDevise(e.target.value),
                              };
                              setLignes(next);
                            }}
                          >
                            <option value="USD">USD</option>
                            <option value="CDF">CDF</option>
                          </select>
                        </td>
                        <td>
                          <input
                            className="num"
                            inputMode="decimal"
                            value={ligne.debit}
                            onChange={(e) => {
                              const next = [...lignes];
                              next[idx] = {
                                ...ligne,
                                debit: e.target.value,
                                credit: e.target.value ? "" : ligne.credit,
                              };
                              setLignes(next);
                            }}
                          />
                        </td>
                        <td>
                          <input
                            className="num"
                            inputMode="decimal"
                            value={ligne.credit}
                            onChange={(e) => {
                              const next = [...lignes];
                              next[idx] = {
                                ...ligne,
                                credit: e.target.value,
                                debit: e.target.value ? "" : ligne.debit,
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
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr>
                    <th>Totaux</th>
                    <th className="num">
                      {formatMontantDevise(totaux.debit, deviseSaisie)}
                    </th>
                    <th className="num">
                      {formatMontantDevise(totaux.credit, deviseSaisie)}
                    </th>
                    <th>
                      {equilibree ? (
                        <span className="badge ok">Équilibrée</span>
                      ) : (
                        <>
                          <span className="badge warn">Non équilibrée</span>{" "}
                          <span data-testid="ecart-equilibre-multi">
                            {texteEcartEquilibre}
                          </span>
                        </>
                      )}
                    </th>
                  </tr>
                </tfoot>
              </table>
              {alerteRessourceAuDebit ? (
                <p className="error" style={{ marginTop: "0.55rem" }} role="alert">
                  {alerteRessourceAuDebit}
                </p>
              ) : null}
              {alerteFonds.length > 0 ? (
                <p className="error" style={{ marginTop: "0.55rem" }}>
                  Fonds insuffisants sur trésorerie : {alerteFonds.join(" ; ")}
                </p>
              ) : null}
              {[
                ...new Set(
                  lignes.map((l) => l.compteId).filter((id) => !!id)
                ),
              ].map((id) => {
                const c = comptes.find((x) => x.id === id);
                const actuel = soldesCompteTreso(id);
                const mapped = lignes
                  .filter((l) => l.compteId)
                  .map((l) => ({
                    compteId: l.compteId,
                    debit: Number(l.debit || 0),
                    credit: Number(l.credit || 0),
                    devise: l.devise,
                  }));
                const apres = soldeApresLignes({
                  compteId: id,
                  soldeCdf: actuel.cdf,
                  soldeUsd: actuel.usd,
                  lignes: mapped,
                  sensSolde: c?.sens_solde,
                });
                const aMouvement = mapped.some(
                  (l) =>
                    l.compteId === id && (l.debit > 0 || l.credit > 0)
                );
                return (
                  <div key={id} style={{ marginTop: "0.45rem" }}>
                    {c ? (
                      <div className="muted">
                        {libelleCompteChoix(c)}
                      </div>
                    ) : null}
                    <DispoTresoLignes
                      actuelCdf={actuel.cdf}
                      actuelUsd={actuel.usd}
                      apresCdf={apres.cdf}
                      apresUsd={apres.usd}
                      montrerApres={aMouvement}
                      treso={c ? estCompteTreso(c) : false}
                      pret={soldesTresoPrets}
                    />
                  </div>
                );
              })}
              <div className="actions" style={{ marginTop: "0.55rem" }}>
                <button
                  type="button"
                  className="btn secondary"
                  onClick={() =>
                    setLignes([
                      ...lignes,
                      { compteId: "", debit: "", credit: "", devise: "USD" },
                    ])
                  }
                >
                  Ajouter une ligne
                </button>
              </div>
            </fieldset>
                  ) : null}
                </details>
              );
              };
              const secondaires = achatCredit
                ? []
                : porteSaisie
                ? modesSecondairesPorte(porteSaisie)
                : modesSecondairesJournal(journalCode);
              return (
                <>
                  {(achatCredit
                    ? (["od"] as ModeJournal[])
                    : porteSaisie
                    ? modesPrincipauxPorte(porteSaisie)
                    : modesPrincipauxJournal(journalCode)
                  ).map(rendreOperation)}
                  {achatCredit ? null : (
                  <details
                    className="saisie-autres"
                    open={secondaires.includes(modeJournal)}
                  >
                    <summary>Autres opérations</summary>
                    {secondaires.map(rendreOperation)}
                  </details>
                  )}
                </>
              );
            })()}
          </div>

          <div className="actions" style={{ marginTop: "0.75rem" }} data-testid="choix-destination">
            {peutEcrireDirect ? (
              <button
                className="btn"
                type="submit"
                name="destination"
                value="livres"
                disabled={busy || !!alerteRessourceAuDebit}
              >
                {busy ? "Enregistrement…" : "Écrire dans les livres"}
              </button>
            ) : null}
            {peutEcrireDirect ? " " : null}
            <button
              className={peutEcrireDirect ? "btn secondary" : "btn"}
              type="submit"
              name="destination"
              value="brouillard"
              disabled={busy || !!alerteRessourceAuDebit}
            >
              {busy ? "Placement…" : "Placer au brouillard"}
            </button>
          </div>
        </form>
      ) : (
        <div className="panel muted">
          Consultation seule — saisie non autorisée.
        </div>
      )}

      {erreur ? <p className="error">{erreur}</p> : null}
      {ok ? <p className="muted">{ok}</p> : null}

      {masquerListe && !listeSeule ? null : (
      <div className="panel">
        <h2>Dernières écritures</h2>
        <p className="page-sub" style={{ marginTop: 0 }}>
          Cliquez une ligne pour ouvrir le détail (lignes débit / crédit).
          Cliquez un en-tête pour changer l’ordre. Par défaut, la date la plus
          récente d’abord ; à date égale, la saisie la plus récente.
          Montants en devise native USD ou CDF.
        </p>
        <div className="liste-ecritures-toolbar no-print">
          <BoutonImprimer label="Imprimer les écritures" />{" "}
          <label>
            Rechercher
            <input
              type="search"
              value={filtreListe}
              onChange={(ev) => setFiltreListe(ev.target.value)}
              placeholder="Libellé, pièce, journal, projet…"
            />
          </label>{" "}
          <BoutonCsv
            label="Exporter les écritures CSV"
            nomFichier="ecritures.csv"
            entetes={["date", "journal", "numero", "libelle", "projet", "piece", "debit", "credit", "saisi_par"]}
            lignes={ecrituresFiltrees.map((e) => {
              const totaux = totauxListeDepuisRow(e);
              const debit = [
                totaux.debitUsd ? formatMontantDevise(totaux.debitUsd, "USD") : "",
                totaux.debitCdf ? formatMontantDevise(totaux.debitCdf, "CDF") : "",
              ]
                .filter(Boolean)
                .join(" · ");
              const credit = [
                totaux.creditUsd ? formatMontantDevise(totaux.creditUsd, "USD") : "",
                totaux.creditCdf ? formatMontantDevise(totaux.creditCdf, "CDF") : "",
              ]
                .filter(Boolean)
                .join(" · ");
              return [
                e.date_ecriture,
                journalLibelleAvecCode(e.journal),
                e.numero,
                e.libelle,
                e.axe_projet || "",
                e.piece_jointe_nom || e.piece || "",
                debit,
                credit,
                e.saisi_par,
              ];
            })}
          />
        </div>
        <table className="table table-ecritures">
          <thead>
            <tr>
              {(
                [
                  ["date", "Date", ""],
                  ["journal", "Journal", ""],
                  ["numero", "N°", ""],
                  ["libelle", "Libellé", ""],
                  ["projet", "Projet", ""],
                  ["piece", "Pièce", ""],
                  ["debit", "Débit", "num"],
                  ["credit", "Crédit", "num"],
                  ["saisi_par", "Saisi par", ""],
                ] as const
              ).map(([cle, libelle, extra]) => (
                <th
                  key={cle}
                  className={extra || undefined}
                  aria-sort={ariaSortTriListe(triListe, cle)}
                >
                  <button
                    type="button"
                    className="tri-entete"
                    onClick={() => changerTriListe(cle)}
                  >
                    {libelle}
                    {indicateurTriListe(triListe, cle)}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ecrituresFiltrees.map((e) => {
                const totaux = totauxListeDepuisRow(e);
                const pieceAffichee = e.piece_jointe_nom || e.piece || "—";
                const contrepassation = estEcritureContrepassation(
                  e.libelle,
                  e.piece
                );
                const badgeContrepassation = afficherBadgeContrepassation(
                  e.libelle,
                  e.piece
                );
                return (
                  <tr
                    key={e.id}
                    className={
                      contrepassation
                        ? "clickable row-contrepassation"
                        : "clickable"
                    }
                    onClick={() => router.push(`/ecritures/${e.id}`)}
                  >
                    <td className="nowrap" title={e.date_ecriture}>
                      {formatDateListe(e.date_ecriture)}
                    </td>
                    <td className="nowrap">{journalLibelleAvecCode(e.journal)}</td>
                    <td className="nowrap">{e.numero}</td>
                    <td className="col-libelle">
                      {badgeContrepassation ? (
                        <span className="badge contrepassation">
                          Contrepassation
                        </span>
                      ) : null}
                      <Link
                        href={`/ecritures/${e.id}`}
                        title={e.libelle}
                        onClick={(ev) => ev.stopPropagation()}
                      >
                        {e.libelle}
                      </Link>
                    </td>
                    <td className="nowrap">{e.axe_projet || "—"}</td>
                    <td className="col-piece" title={pieceAffichee}>
                      {pieceAffichee}
                    </td>
                    <td className="num">
                      <MontantListeCell totaux={totaux} sens="debit" />
                    </td>
                    <td className="num">
                      <MontantListeCell totaux={totaux} sens="credit" />
                    </td>
                    <td className="nowrap">{e.saisi_par}</td>
                  </tr>
                );
              })}
            {ecritures.length === 0 ? (
              <tr>
                <td colSpan={9} className="muted">
                  Aucune écriture pour le moment.
                </td>
              </tr>
            ) : null}
            {ecritures.length > 0 &&
            filtreListe.trim() &&
            ecrituresFiltrees.length === 0 ? (
              <tr>
                <td colSpan={9} className="muted">
                  Aucune écriture ne correspond au filtre.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
      )}
    </>
  );
}
