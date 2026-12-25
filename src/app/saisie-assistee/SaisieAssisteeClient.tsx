"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  aidePorteSaisie,
  compteAutorisePorte,
  journalEnregistrementTreso,
  journalImposePorte,
  journalLibelleAvecCode,
  libellePorteSaisie,
  porteSaisieDepuisCode,
  portesSaisieVisibles,
  type PorteSaisie,
} from "@/lib/saisie-journal";
import {
  libelleTypeLigne,
  lignesProposeesPourSaisie,
  typeLigneEnregistre,
} from "@/lib/budget-saisie-regles";
import { EcrituresClient } from "@/app/ecritures/EcrituresClient";
import type { PrefillSaisie } from "@/lib/relances-suivi";
import { BoutonImprimer } from "@/components/BoutonImprimer";
import { BoutonCsv } from "@/components/BoutonCsv";
import {
  ORIGINES_BROUILLARD,
  equilibreNatif,
  justificatifBrouillard,
  devisePropositionReleve,
  deviseReleveEnregistree,
  type DeviseNative,
  type LigneAssistee,
} from "@/lib/saisie-assistee";
import {
  depensePhasePermiseADate,
  libellePhaseProjet,
  phraseDatesProjet,
} from "@/lib/projet-periode";

type Compte = { id: string; numero: string; libelle: string };
type Projet = {
  id: string;
  code: string;
  libelle: string;
  date_ouverture?: string | null;
  date_debut_preparation?: string | null;
  date_debut_execution?: string | null;
  date_fin?: string | null;
  clos?: boolean;
};

function ligneVide(): LigneAssistee {
  return { compteId: "", debit: 0, credit: 0, devise: "USD" };
}

function totauxPiece(lignes: LigneAssistee[] | undefined): string {
  const eq = equilibreNatif(Array.isArray(lignes) ? lignes : []);
  const parts: string[] = [];
  if (eq.usd.debit > 0) parts.push(`${eq.usd.debit.toFixed(2)} USD`);
  if (eq.cdf.debit > 0) parts.push(`${eq.cdf.debit.toFixed(2)} CDF`);
  return parts.join(" · ") || "—";
}

export function SaisieAssisteeClient({
  canWrite,
  peutEcrireDirect = false,
  journaux,
  journalInitial,
  porteInitiale,
  achatCreditInitial = false,
  prefillRelance = null,
  role,
  comptesPiece,
  axes,
  projetBailleurs = [],
  ecritures,
  tiers = [],
  tauxAchatUsdInitial,
  tauxVenteUsdInitial,
  tauxDirectionUsdInitial,
  aujourdhui,
  comptes,
  projets,
  budgetLignes,
  modeles,
  abonnements,
  brouillard,
  releves,
  recentes,
}: {
  canWrite: boolean;
  peutEcrireDirect?: boolean;
  journaux: { code: string; libelle: string }[];
  journalInitial?: string;
  porteInitiale?: string;
  achatCreditInitial?: boolean;
  prefillRelance?: PrefillSaisie | null;
  role?: string;
  comptesPiece: {
    id: string;
    numero: string;
    libelle: string;
    devise?: string | null;
    classe?: number;
    sens_solde?: string | null;
  }[];
  axes: {
    id: string;
    code: string;
    libelle: string;
    type_axe: string;
    clos?: boolean;
    date_ouverture?: string | null;
    date_debut_preparation?: string | null;
    date_debut_execution?: string | null;
    date_fin?: string | null;
  }[];
  projetBailleurs?: { axe_projet_id: string; axe_bailleur_id: string }[];
  tiers?: {
    id: string;
    code: string;
    nom: string;
    type_tiers: string;
    actif?: boolean;
    compte_id?: string | null;
  }[];
  ecritures: {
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
  }[];
  tauxAchatUsdInitial?: number | null;
  tauxVenteUsdInitial?: number | null;
  tauxDirectionUsdInitial?: number | null;
  aujourdhui: string;
  comptes: Compte[];
  projets: Projet[];
  budgetLignes: {
    id: string;
    code: string;
    libelle: string;
    compte_prefixe: string;
    axe_projet_id: string | null;
    type_ligne?: string | null;
    phase_projet?: string | null;
  }[];
  modeles: { id: string; code: string; libelle: string; journal_code: string }[];
  abonnements: {
    id: string;
    libelle: string;
    journal_code: string;
    periodicite: string;
    date_prochaine: string;
    actif: boolean;
  }[];
  brouillard: {
    id: string;
    origine: string;
    journal_code: string;
    date_ecriture: string;
    libelle: string;
    piece: string | null;
    lignes: LigneAssistee[];
    motif_absence: string | null;
    piece_jointe_nom: string | null;
  }[];
  releves: {
    id: string;
    date_operation: string;
    libelle: string;
    montant: string;
    devise: string | null;
    banque: string;
  }[];
  recentes: {
    id: string;
    numero: number;
    date_ecriture: string;
    libelle: string;
    journal_code: string;
  }[];
}) {
  const router = useRouter();
  const [onglet, setOnglet] = useState<"modeles" | "abonnements" | "lot" | "brouillard" | "releves">(
    "brouillard"
  );
  const [erreur, setErreur] = useState("");
  const [message, setMessage] = useState("");
  const [alerte, setAlerte] = useState("");
  const [busy, setBusy] = useState(false);
  const journauxOuverts = useMemo(() => journaux.map((j) => j.code), [journaux]);
  const portesOuvertes = useMemo(
    () => portesSaisieVisibles(journauxOuverts, role),
    [journauxOuverts, role]
  );
  const porteDemandee = porteSaisieDepuisCode(porteInitiale || journalInitial || "");
  const [porteChoisie, setPorteChoisie] = useState<PorteSaisie | "">(
    porteDemandee && portesOuvertes.includes(porteDemandee) ? porteDemandee : ""
  );
  const [achatCredit, setAchatCredit] = useState(Boolean(achatCreditInitial));
  const [journalCode, setJournalCode] = useState<string>(
    porteChoisie ? journalImposePorte(porteChoisie) : "OD"
  );
  useEffect(() => {
    if (achatCreditInitial) {
      setAchatCredit(true);
      setPorteChoisie("");
      setJournalCode("OD");
      return;
    }
    if (porteDemandee && portesOuvertes.includes(porteDemandee)) {
      setAchatCredit(false);
      setPorteChoisie(porteDemandee);
      setJournalCode(journalImposePorte(porteDemandee));
    }
  }, [achatCreditInitial, porteDemandee, portesOuvertes]);
  const comptesPorte = useMemo(() => {
    if (!porteChoisie) return comptes;
    const autorises = new Set(
      comptesPiece
        .filter((c) => compteAutorisePorte(c, porteChoisie))
        .map((c) => c.id)
    );
    return comptes.filter((c) => autorises.has(c.id));
  }, [comptes, comptesPiece, porteChoisie]);
  const [dateEcriture, setDateEcriture] = useState(aujourdhui);
  const [piece, setPiece] = useState("");
  const [libelle, setLibelle] = useState("");
  const [codeModele, setCodeModele] = useState("");
  const [periodicite, setPeriodicite] = useState("mensuel");
  const [axeProjetId, setAxeProjetId] = useState(projets[0]?.id || "");
  const [budgetLigneId, setBudgetLigneId] = useState("");
  const [lignes, setLignes] = useState<LigneAssistee[]>([ligneVide(), ligneVide()]);
  const [lot, setLot] = useState(
    "date;journal;piece;libelle;compte;debit;credit;devise\n"
  );
  const [contrepartie, setContrepartie] = useState("");
  const [deviseReleve, setDeviseReleve] = useState<DeviseNative>("USD");
  const [motifAbsence, setMotifAbsence] = useState("");
  const [pieceJointeNom, setPieceJointeNom] = useState("");
  const [pieceJointeBase64, setPieceJointeBase64] = useState("");

  const projetDefaut = useMemo(() => axeProjetId || projets[0]?.id || "", [axeProjetId, projets]);
  const projetChoisi = projets.find((p) => p.id === projetDefaut);
  const lignesProjet = useMemo(
    () =>
      lignesProposeesPourSaisie({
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
        axeProjetId: projetDefaut,
        porteSaisie: achatCredit ? "ACHAT" : porteChoisie,
      }).filter((l) => {
        if (onglet === "lot") return true;
        if (typeLigneEnregistre(l) !== "depense") return true;
        if (
          !projetChoisi?.date_debut_preparation ||
          !projetChoisi.date_debut_execution
        ) {
          return true;
        }
        return depensePhasePermiseADate({
          dateEcriture,
          dateDebutPreparation: projetChoisi.date_debut_preparation,
          dateDebutExecution: projetChoisi.date_debut_execution,
          phaseLigne: l.phase_projet,
        });
      }),
    [
      budgetLignes,
      projetDefaut,
      achatCredit,
      porteChoisie,
      projetChoisi,
      dateEcriture,
      onglet,
    ]
  );
  const ligneDefaut = lignesProjet.some((l) => l.id === budgetLigneId)
    ? budgetLigneId
    : "";
  const equilibre = equilibreNatif(lignes.filter((l) => l.compteId));

  async function poster(url: string, body?: unknown) {
    if (busy) return false;
    setBusy(true);
    setErreur("");
    setMessage("");
    setAlerte("");
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: body ? JSON.stringify(body) : undefined,
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 409 && data.doublon) {
        const suite = window.confirm(data.erreur || "Pièce déjà présente. La placer quand même ?");
        if (!suite) {
          setErreur(data.erreur || "Pièce déjà présente.");
          return false;
        }
        const retry = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...(body as Record<string, unknown>), confirmerDoublon: true }),
        });
        const encore = await retry.json().catch(() => ({}));
        if (!retry.ok) {
          setErreur(encore.erreur || "Action impossible.");
          return false;
        }
        router.refresh();
        if (encore.alerteDepassement) setAlerte(String(encore.alerteDepassement));
        return encore;
      }
      if (!res.ok) {
        setErreur(data.erreur || "Action impossible.");
        return false;
      }
      router.refresh();
      if (data.alerteDepassement) setAlerte(String(data.alerteDepassement));
      return data;
    } finally {
      setBusy(false);
    }
  }

  function journalPiece(): string {
    if (porteChoisie === "DIVERSES") return "OD";
    if (porteChoisie === "REPORT") return "AN";
    if (porteChoisie === "ENTREE" || porteChoisie === "SORTIE") {
      for (const ligne of lignes) {
        const compte = comptesPiece.find((c) => c.id === ligne.compteId);
        const journal = journalEnregistrementTreso(
          compte?.numero || "",
          compte?.libelle
        );
        if (journal) return journal;
      }
      return "BQ";
    }
    return journalCode;
  }

  function pieceCommune() {
    return {
      journalCode: journalPiece(),
      dateEcriture,
      piece: piece || undefined,
      libelle,
      lignes: lignes.filter((l) => l.compteId),
      axeProjetId: projetDefaut,
      budgetLigneId: ligneDefaut || undefined,
      motifAbsence: motifAbsence || undefined,
      pieceJointeNom: pieceJointeNom || undefined,
      pieceJointeBase64: pieceJointeBase64 || undefined,
    };
  }

  async function placerBrouillard(e: FormEvent) {
    e.preventDefault();
    const ok = await poster("/api/saisie-assistee/brouillard", pieceCommune());
    if (ok) setMessage("Pièce placée au brouillard. Les livres ne sont pas modifiés.");
  }

  function choisirPieceJointe(file: File | undefined) {
    if (!file) {
      setPieceJointeNom("");
      setPieceJointeBase64("");
      return;
    }
    const lecteur = new FileReader();
    lecteur.onload = () => {
      const texte = String(lecteur.result || "");
      const base64 = texte.includes(",") ? texte.slice(texte.indexOf(",") + 1) : texte;
      setPieceJointeNom(file.name);
      setPieceJointeBase64(base64);
    };
    lecteur.readAsDataURL(file);
  }

  async function enregistrerModele(e: FormEvent) {
    e.preventDefault();
    const ok = await poster("/api/saisie-assistee/modeles", {
      ...pieceCommune(),
      code: codeModele,
    });
    if (ok) setMessage("Modèle enregistré. Les livres ne sont pas modifiés.");
  }

  async function enregistrerAbonnement(e: FormEvent) {
    e.preventDefault();
    const ok = await poster("/api/saisie-assistee/abonnements", {
      ...pieceCommune(),
      periodicite,
      dateProchaine: dateEcriture,
    });
    if (ok) setMessage("Abonnement enregistré. Rien n’est encore dans les livres.");
  }

  const formulairePiece = canWrite ? (
    <form
      onSubmit={
        onglet === "brouillard"
          ? placerBrouillard
          : onglet === "modeles"
            ? enregistrerModele
            : enregistrerAbonnement
      }
    >
      <div className="saisie-grid saisie-grid-3">
        {onglet === "modeles" ? (
          <label>
            Code
            <input value={codeModele} onChange={(e) => setCodeModele(e.target.value)} required />
          </label>
        ) : null}
        {onglet === "abonnements" ? (
          <label>
            Périodicité
            <select value={periodicite} onChange={(e) => setPeriodicite(e.target.value)}>
              <option value="mensuel">Mensuel</option>
              <option value="trimestriel">Trimestriel</option>
              <option value="annuel">Annuel</option>
            </select>
          </label>
        ) : null}
        <label>
          Porte
          <select
            value={porteChoisie}
            onChange={(e) => {
              const porte = porteSaisieDepuisCode(e.target.value);
              setPorteChoisie(porte);
              if (porte) setJournalCode(journalImposePorte(porte));
            }}
          >
            <option value="">Choisir une porte…</option>
            {portesOuvertes.map((porte) => (
              <option key={porte} value={porte}>
                {libellePorteSaisie(porte)}
              </option>
            ))}
          </select>
        </label>
        <label>
          {onglet === "modeles" ? "Date de reprise" : onglet === "abonnements" ? "Première échéance" : "Date"}
          <input
            type="date"
            value={dateEcriture}
            onChange={(e) => setDateEcriture(e.target.value)}
            required
          />
        </label>
        {onglet === "brouillard" ? (
          <label>
            Pièce
            <input value={piece} onChange={(e) => setPiece(e.target.value)} />
          </label>
        ) : null}
        {onglet === "brouillard" ? (
          <label>
            Pièce jointe
            <input
              type="file"
              onChange={(e) => choisirPieceJointe(e.target.files?.[0])}
            />
          </label>
        ) : null}
        {onglet === "brouillard" ? (
          <label>
            Motif si la pièce manque
            <input
              value={motifAbsence}
              onChange={(e) => setMotifAbsence(e.target.value)}
              placeholder="Obligatoire sans pièce jointe"
            />
          </label>
        ) : null}
        <label>
          Libellé
          <input value={libelle} onChange={(e) => setLibelle(e.target.value)} required />
        </label>
        <label>
          Projet
          <select value={projetDefaut} onChange={(e) => setAxeProjetId(e.target.value)}>
            {projets.map((p) => (
              <option key={p.id} value={p.id}>
                {p.code} — {p.libelle}
              </option>
            ))}
          </select>
        </label>
        {projetChoisi ? (
          <p className="page-sub">{phraseDatesProjet(projetChoisi, dateEcriture)}</p>
        ) : null}
        <label>
          Ligne budgétaire
          <select
            required
            value={ligneDefaut}
            onChange={(e) => setBudgetLigneId(e.target.value)}
          >
            <option value="">— choisir une ligne du projet —</option>
            {lignesProjet.map((l) => (
              <option key={l.id} value={l.id}>
                {l.code} — {l.libelle} · {libelleTypeLigne(typeLigneEnregistre(l))}
                {typeLigneEnregistre(l) === "depense"
                  ? ` · ${libellePhaseProjet(budgetLignes.find((b) => b.id === l.id)?.phase_projet)}`
                  : ""}
              </option>
            ))}
          </select>
        </label>
      </div>
      {lignes.map((ligne, index) => (
        <div className="saisie-grid saisie-grid-3" key={index}>
          <label>
            Compte
            <select
              value={ligne.compteId}
              onChange={(e) => {
                const next = [...lignes];
                next[index] = { ...ligne, compteId: e.target.value };
                setLignes(next);
              }}
            >
              <option value="">Choisir…</option>
              {comptesPorte.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.numero} — {c.libelle}
                </option>
              ))}
            </select>
          </label>
          <label>
            Débit
            <input
              type="number"
              step="0.01"
              value={ligne.debit || ""}
              onChange={(e) => {
                const next = [...lignes];
                next[index] = { ...ligne, debit: Number(e.target.value || 0), credit: 0 };
                setLignes(next);
              }}
            />
          </label>
          <label>
            Crédit
            <input
              type="number"
              step="0.01"
              value={ligne.credit || ""}
              onChange={(e) => {
                const next = [...lignes];
                next[index] = { ...ligne, credit: Number(e.target.value || 0), debit: 0 };
                setLignes(next);
              }}
            />
          </label>
          <label>
            Devise
            <select
              value={ligne.devise}
              onChange={(e) => {
                const next = [...lignes];
                next[index] = { ...ligne, devise: e.target.value === "USD" ? "USD" : "CDF" };
                setLignes(next);
              }}
            >
              <option value="USD">USD</option>
              <option value="CDF">CDF</option>
            </select>
          </label>
        </div>
      ))}
      <p className="muted">
        USD {equilibre.usd.debit.toFixed(2)} / {equilibre.usd.credit.toFixed(2)}
        {" · "}
        CDF {equilibre.cdf.debit.toFixed(2)} / {equilibre.cdf.credit.toFixed(2)}
        {equilibre.ok ? " · pièce équilibrée" : " · chaque devise doit s’équilibrer"}
      </p>
      <button type="button" className="btn secondary" onClick={() => setLignes([...lignes, ligneVide()])}>
        Ajouter une ligne
      </button>{" "}
      <button type="submit" className="btn" disabled={busy}>
        {onglet === "brouillard"
          ? "Placer au brouillard"
          : onglet === "modeles"
            ? "Enregistrer le modèle"
            : "Enregistrer l’abonnement"}
      </button>
    </form>
  ) : null;

  return (
    <div>
      <fieldset className="saisie-groupe" data-testid="portes-saisie">
        <legend>Portes de saisie</legend>
        <div className="saisie-journaux">
          {canWrite ? (
            <a
              href="/saisie-assistee?parcours=achat-credit"
              className={achatCredit ? "btn" : "btn secondary"}
              data-testid="achat-credit"
            >
              Achats à crédit
            </a>
          ) : null}
          {portesOuvertes.map((porte) => (
            <a
              key={porte}
              href={`/saisie-assistee?porte=${encodeURIComponent(porte)}`}
              className={!achatCredit && porteChoisie === porte ? "btn" : "btn secondary"}
            >
              {libellePorteSaisie(porte)}
            </a>
          ))}
        </div>
        <p className="muted">
          {achatCredit
            ? "Achat à crédit : charge ou immobilisation contre fournisseur. Ce n’est pas une sortie de trésorerie. Fournisseur, projet, ligne budgétaire de dépense et date d’échéance obligatoires. USD et CDF restent séparés."
            : porteChoisie
              ? aidePorteSaisie(porteChoisie)
              : "Choisir Achats à crédit, Sortie, Entrée, Interne ou Report. La porte filtre les comptes et le parcours. Le journal suit la pièce, sans devenir l’écran d’entrée."}
        </p>
      </fieldset>
      {achatCredit && canWrite ? (
        <EcrituresClient
          key="achat-credit"
          comptes={comptesPiece}
          journaux={journaux}
          axes={axes}
          projetBailleurs={projetBailleurs}
          ecritures={ecritures}
          tiers={tiers}
          canWrite={canWrite}
          achatCredit
          journalInitial="OD"
          journauxAutorises={journaux.map((j) => j.code)}
          budgetLignes={budgetLignes}
          tauxAchatUsdInitial={tauxAchatUsdInitial}
          tauxVenteUsdInitial={tauxVenteUsdInitial}
          tauxDirectionUsdInitial={tauxDirectionUsdInitial}
          versBrouillard
          peutEcrireDirect={peutEcrireDirect}
          masquerListe
        />
      ) : null}
      {porteChoisie && canWrite && !achatCredit ? (
        <EcrituresClient
          key={porteChoisie}
          comptes={comptesPiece}
          journaux={journaux}
          axes={axes}
          projetBailleurs={projetBailleurs}
          ecritures={ecritures}
          tiers={tiers}
          canWrite={canWrite}
          porteSaisie={porteChoisie}
          journalInitial={journalImposePorte(porteChoisie)}
          journauxAutorises={journaux.map((j) => j.code)}
          budgetLignes={budgetLignes}
          tauxAchatUsdInitial={tauxAchatUsdInitial}
          tauxVenteUsdInitial={tauxVenteUsdInitial}
          tauxDirectionUsdInitial={tauxDirectionUsdInitial}
          versBrouillard
          peutEcrireDirect={peutEcrireDirect}
          masquerListe
          prefillRelance={prefillRelance}
        />
      ) : null}
      {!porteChoisie && !achatCredit ? (
        <p className="muted">Choisir une porte pour ouvrir la pièce.</p>
      ) : null}

      <div className="saisie-journaux" style={{ marginBottom: "1rem" }}>
        {(
          [
            ["brouillard", "Brouillard"],
            ["modeles", "Modèles"],
            ["abonnements", "Abonnements"],
            ["lot", "Saisie par lot"],
            ["releves", "Relevé bancaire"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            className={onglet === id ? "btn" : "btn secondary"}
            onClick={() => setOnglet(id)}
          >
            {label}
          </button>
        ))}
      </div>

      {erreur ? <p className="error">{erreur}</p> : null}
      {alerte ? <p className="error">{alerte}</p> : null}
      {message ? <p className="muted">{message}</p> : null}
      {!canWrite ? (
        <p className="muted">Consultation seule. Le Lecteur ne saisit pas. La saisie des écritures est réservée à l’Ordonnateur, au Validateur et au Préparateur.</p>
      ) : null}

      {onglet === "brouillard" ? (
        <section className="panel">
          <h2>Brouillard</h2>
          <p className="no-print">
            <BoutonImprimer label="Imprimer le brouillard" />{" "}
            <BoutonCsv
              label="Exporter le brouillard CSV"
              nomFichier="brouillard.csv"
              entetes={["date", "journal", "piece", "libelle", "montant", "justificatif", "origine"]}
              lignes={brouillard.map((p) => [
                p.date_ecriture,
                journalLibelleAvecCode(p.journal_code),
                p.piece || "",
                p.libelle,
                totauxPiece(p.lignes),
                justificatifBrouillard(p.piece_jointe_nom, p.motif_absence),
                ORIGINES_BROUILLARD[p.origine] || p.origine,
              ])}
            />
          </p>
          <p className="muted">
            Les pièces ci-dessous ne sont pas encore dans les journaux, le grand
            livre ni la balance. Valider les fait entrer dans les livres, avec les
            mêmes contrôles que la saisie.
          </p>
          {peutEcrireDirect && brouillard.length > 0 ? (
            <p>
              <button
                type="button"
                className="btn"
                disabled={busy}
                onClick={async () => {
                  const data = await poster("/api/saisie-assistee/brouillard/valider", { tous: true });
                  if (data) setMessage(`${data.pieces} pièce(s) validée(s) dans les livres.`);
                }}
              >
                Valider tout le brouillard
              </button>
            </p>
          ) : null}
          <table className="table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Journal</th>
                <th>Pièce</th>
                <th>Libellé</th>
                <th>Montant</th>
                <th>Justificatif</th>
                <th>Origine</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {brouillard.length === 0 ? (
                <tr>
                  <td colSpan={8}>Aucune pièce au brouillard.</td>
                </tr>
              ) : (
                brouillard.map((p) => (
                  <tr key={p.id}>
                    <td>{p.date_ecriture}</td>
                    <td>{journalLibelleAvecCode(p.journal_code)}</td>
                    <td>{p.piece || "—"}</td>
                    <td>{p.libelle}</td>
                    <td>{totauxPiece(p.lignes)}</td>
                    <td>{justificatifBrouillard(p.piece_jointe_nom, p.motif_absence)}</td>
                    <td>{ORIGINES_BROUILLARD[p.origine] || p.origine}</td>
                    <td>
                      {canWrite ? (
                        <>
                          {peutEcrireDirect ? (
                          <button
                            type="button"
                            className="btn"
                            disabled={busy}
                            onClick={async () => {
                              const ok = await poster("/api/saisie-assistee/brouillard/valider", { id: p.id });
                              if (ok) setMessage("Pièce validée dans les livres.");
                            }}
                          >
                            Valider
                          </button>
                          ) : null}{" "}
                          <button
                            type="button"
                            className="btn secondary"
                            disabled={busy}
                            onClick={async () => {
                              const ok = await poster("/api/saisie-assistee/brouillard/abandonner", { id: p.id });
                              if (ok) setMessage("Pièce retirée du brouillard. Les livres sont inchangés.");
                            }}
                          >
                            Abandonner
                          </button>
                        </>
                      ) : null}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </section>
      ) : null}

      {onglet === "modeles" || onglet === "abonnements" ? (
        <section className="panel">
          <h2>{onglet === "modeles" ? "Modèles d’écritures" : "Abonnements comptables"}</h2>
          <p className="muted">
            {onglet === "modeles"
              ? "Un modèle reprend une pièce habituelle. Le reprendre la place au brouillard."
              : "Un abonnement prépare la même pièce à chaque échéance. La génération la place au brouillard, sans écrire dans les livres."}
          </p>
          <p className="no-print">
            <BoutonImprimer
              label={onglet === "modeles" ? "Imprimer les modèles" : "Imprimer les abonnements"}
            />{" "}
            {onglet === "modeles" ? (
              <BoutonCsv
                label="Exporter les modèles CSV"
                nomFichier="modeles.csv"
                entetes={["code", "libelle", "journal"]}
                lignes={modeles.map((m) => [
                  m.code,
                  m.libelle,
                  journalLibelleAvecCode(m.journal_code),
                ])}
              />
            ) : (
              <BoutonCsv
                label="Exporter les abonnements CSV"
                nomFichier="abonnements.csv"
                entetes={["libelle", "journal", "periodicite", "prochaine"]}
                lignes={abonnements.map((a) => [
                  a.libelle,
                  journalLibelleAvecCode(a.journal_code),
                  a.periodicite,
                  a.date_prochaine,
                ])}
              />
            )}
          </p>
          {formulairePiece}

          {onglet === "modeles" ? (
            <table className="table">
              <thead>
                <tr>
                  <th>Code</th>
                  <th>Libellé</th>
                  <th>Journal</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {modeles.length === 0 ? (
                  <tr>
                    <td colSpan={4}>Aucun modèle.</td>
                  </tr>
                ) : (
                  modeles.map((m) => (
                    <tr key={m.id}>
                      <td>{m.code}</td>
                      <td>{m.libelle}</td>
                      <td>{journalLibelleAvecCode(m.journal_code)}</td>
                      <td>
                        {canWrite ? (
                          <button
                            type="button"
                            className="btn"
                            disabled={busy}
                            onClick={async () => {
                              const ok = await poster("/api/saisie-assistee/modeles/brouillard", {
                                id: m.id,
                                dateEcriture,
                              });
                              if (ok) setMessage("Modèle placé au brouillard. Les livres sont inchangés.");
                            }}
                          >
                            Mettre au brouillard
                          </button>
                        ) : null}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          ) : (
            <>
              {canWrite ? (
                <p>
                  <button
                    type="button"
                    className="btn"
                    disabled={busy}
                    onClick={async () => {
                      const data = await poster("/api/saisie-assistee/abonnements/generer");
                      if (data) setMessage(`${data.crees} pièce(s) d’abonnement placée(s) au brouillard.`);
                    }}
                  >
                    Préparer les échéances dues
                  </button>
                </p>
              ) : null}
              <table className="table">
                <thead>
                  <tr>
                    <th>Libellé</th>
                    <th>Journal</th>
                    <th>Périodicité</th>
                    <th>Prochaine</th>
                  </tr>
                </thead>
                <tbody>
                  {abonnements.length === 0 ? (
                    <tr>
                      <td colSpan={4}>Aucun abonnement.</td>
                    </tr>
                  ) : (
                    abonnements.map((a) => (
                      <tr key={a.id}>
                        <td>{a.libelle}</td>
                        <td>{journalLibelleAvecCode(a.journal_code)}</td>
                        <td>{a.periodicite}</td>
                        <td>{a.date_prochaine}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </>
          )}
        </section>
      ) : null}

      {onglet === "lot" ? (
        <section className="panel">
          <h2>Saisie par lot</h2>
          <p className="muted">
            Une ligne = date;journal;pièce;libellé;compte;débit;crédit;devise.
            Les lignes d’une même pièce vont ensemble au brouillard.             Les journaux s’écrivent avec leur code réel : BQ, CA, MM, OD, AN,
            ou le code d’un journal créé ensuite.
          </p>
          {canWrite ? (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const data = await poster("/api/saisie-assistee/lot", {
                  texte: lot,
                  axeProjetId: projetDefaut,
                  budgetLigneId: ligneDefaut,
                });
                if (data) setMessage(`${data.pieces} pièce(s) placée(s) au brouillard.`);
              }}
            >
              <label>
                Projet
                <select value={projetDefaut} onChange={(e) => setAxeProjetId(e.target.value)}>
                  {projets.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.code} — {p.libelle}
                    </option>
                  ))}
                </select>
              </label>
              {projetChoisi ? (
                <p className="page-sub">{phraseDatesProjet(projetChoisi)}</p>
              ) : null}
              <label>
                Ligne budgétaire
                <select
                  required
                  value={ligneDefaut}
                  onChange={(e) => setBudgetLigneId(e.target.value)}
                >
                  <option value="">— choisir une ligne du projet —</option>
                  {lignesProjet.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.code} — {l.libelle} · {libelleTypeLigne(typeLigneEnregistre(l))}
                      {typeLigneEnregistre(l) === "depense"
                        ? ` · ${libellePhaseProjet(budgetLignes.find((b) => b.id === l.id)?.phase_projet)}`
                        : ""}
                    </option>
                  ))}
                </select>
              </label>
              <textarea rows={8} value={lot} onChange={(e) => setLot(e.target.value)} style={{ width: "100%" }} />
              <button type="submit" className="btn" disabled={busy}>
                Placer le lot au brouillard
              </button>
            </form>
          ) : null}
        </section>
      ) : null}

      {onglet === "releves" ? (
        <section className="panel">
          <h2>Écritures depuis le relevé</h2>
          <p className="muted">
            Montant positif = crédit banque = entrée : la banque est débitée.
            Montant négatif = sortie : la banque est créditée. La proposition
            reste au brouillard. La devise du relevé est reprise telle quelle,
            sans conversion. Le sélecteur ne sert que si le relevé n’a pas de
            devise.
          </p>
          {canWrite ? (
            <div className="saisie-grid saisie-grid-3">
              <label>
                Contrepartie
                <select value={contrepartie} onChange={(e) => setContrepartie(e.target.value)}>
                  <option value="">Choisir…</option>
                  {comptes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.numero} — {c.libelle}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Devise si le relevé n’en a pas
                <select
                  value={deviseReleve}
                  onChange={(e) => setDeviseReleve(e.target.value === "USD" ? "USD" : "CDF")}
                >
                  <option value="USD">USD</option>
                  <option value="CDF">CDF</option>
                </select>
              </label>
              <label>
                Projet
                <select value={projetDefaut} onChange={(e) => setAxeProjetId(e.target.value)}>
                  {projets.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.code} — {p.libelle}
                    </option>
                  ))}
                </select>
              </label>
              {projetChoisi ? (
                <p className="page-sub">{phraseDatesProjet(projetChoisi, dateEcriture)}</p>
              ) : null}
              <label>
                Ligne budgétaire
                <select
                  required
                  value={ligneDefaut}
                  onChange={(e) => setBudgetLigneId(e.target.value)}
                >
                  <option value="">— choisir une ligne du projet —</option>
                  {lignesProjet.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.code} — {l.libelle} · {libelleTypeLigne(typeLigneEnregistre(l))}
                      {typeLigneEnregistre(l) === "depense"
                        ? ` · ${libellePhaseProjet(budgetLignes.find((b) => b.id === l.id)?.phase_projet)}`
                        : ""}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          ) : null}
          <table className="table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Banque</th>
                <th>Libellé</th>
                <th>Montant</th>
                <th>Devise</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {releves.length === 0 ? (
                <tr>
                  <td colSpan={6}>Aucun relevé à proposer. Importez d’abord un relevé dans Rapprochement bancaire.</td>
                </tr>
              ) : (
                releves.map((r) => {
                  const deviseLigne = devisePropositionReleve(r.devise, deviseReleve);
                  return (
                  <tr key={r.id}>
                    <td>{r.date_operation}</td>
                    <td>{r.banque}</td>
                    <td>{r.libelle}</td>
                    <td>{r.montant}</td>
                    <td>{deviseReleveEnregistree(r.devise) || `${deviseLigne} (à choisir)`}</td>
                    <td>
                      {canWrite ? (
                        <button
                          type="button"
                          className="btn"
                          disabled={busy}
                          onClick={async () => {
                            const ok = await poster("/api/saisie-assistee/releves/proposer", {
                              releveId: r.id,
                              compteContrepartieId: contrepartie,
                              devise: deviseLigne,
                              axeProjetId: projetDefaut,
                              budgetLigneId: ligneDefaut,
                            });
                            if (ok) setMessage("Proposition placée au brouillard. Les livres sont inchangés.");
                          }}
                        >
                          Proposer
                        </button>
                      ) : null}
                    </td>
                  </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </section>
      ) : null}

      <details className="panel">
        <summary>Pièces déjà dans les livres et extourne</summary>
        <EcrituresClient
          comptes={comptesPiece}
          journaux={journaux}
          axes={axes}
          projetBailleurs={projetBailleurs}
          ecritures={ecritures}
          canWrite={false}
          journauxAutorises={journaux.map((j) => j.code)}
          listeSeule
        />
        <h3>Extourne</h3>
        <p className="muted">
          L’extourne inverse une pièce déjà dans les livres. Elle reste au
          brouillard tant qu’elle n’est pas validée.
        </p>
        <table className="table">
          <thead>
            <tr>
              <th>Date</th>
              <th>Journal</th>
              <th>N°</th>
              <th>Libellé</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {recentes.length === 0 ? (
              <tr>
                <td colSpan={5}>Aucune pièce récente.</td>
              </tr>
            ) : (
              recentes.map((e) => (
                <tr key={e.id}>
                  <td>{e.date_ecriture}</td>
                  <td>{journalLibelleAvecCode(e.journal_code)}</td>
                  <td>{e.numero}</td>
                  <td>{e.libelle}</td>
                  <td>
                    {canWrite ? (
                      <button
                        type="button"
                        className="btn secondary"
                        disabled={busy}
                        onClick={async () => {
                          const ok = await poster("/api/saisie-assistee/extourne", {
                            ecritureId: e.id,
                            dateEcriture: aujourdhui,
                          });
                          if (ok) setMessage("Extourne placée au brouillard. Les livres ne sont pas modifiés.");
                        }}
                      >
                        Préparer l’extourne
                      </button>
                    ) : null}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </details>
    </div>
  );
}
