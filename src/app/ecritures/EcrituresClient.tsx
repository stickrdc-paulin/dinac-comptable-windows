"use client";

import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  buildLignesSommeUnique,
  DeviseCode,
  formatMontantDevise,
  normalizeDevise,
  roundMoney,
} from "@/lib/currency";
import {
  isCompteTresorerieDisponible,
  sortieNettePiece,
} from "@/lib/fonds-prealables";
import { isCompteRessource } from "@/lib/sycebnl-rules.js";
import { beginSubmit, endSubmit } from "@/lib/submit-guard";

type Compte = {
  id: string;
  numero: string;
  libelle: string;
  devise?: string | null;
  classe?: number;
};

function isTresoMultiUi(c: Compte | null): boolean {
  if (!c) return false;
  if (c.devise == null || String(c.devise).trim() === "") return true;
  return Number(c.classe) === 5;
}

function deviseComptePourSaisie(
  c: Compte | null,
  deviseSaisie: DeviseCode
): DeviseCode {
  if (!c) return deviseSaisie;
  if (isTresoMultiUi(c)) return deviseSaisie;
  return normalizeDevise(c.devise);
}

const MSG_RESSOURCE_AU_DEBIT =
  "Compte ressource (classe 7, ex. 702000) : saisir au crédit, pas au débit. Encaissement bailleur : D 52 · C 162/462 ; à l’emploi D 462 · C 702.";
type Journal = { code: string; libelle: string };
type Axe = { id: string; code: string; libelle: string; type_axe: string };
type Ecriture = {
  id: string;
  numero: number;
  date_ecriture: string;
  piece: string | null;
  piece_jointe_nom: string | null;
  libelle: string;
  journal: string;
  saisi_par: string;
  total_debit: string;
  total_credit: string;
  axe_projet: string | null;
  devise?: string | null;
};

type Ligne = {
  compteId: string;
  debit: string;
  credit: string;
};

type ModeSaisie = "simple" | "multi";

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

export function EcrituresClient({
  comptes,
  journaux,
  axes,
  ecritures,
  canWrite,
  journalInitial,
  tauxAchatUsdInitial,
  tauxVenteUsdInitial,
}: {
  comptes: Compte[];
  journaux: Journal[];
  axes: Axe[];
  ecritures: Ecriture[];
  canWrite: boolean;
  journalInitial?: string;
  tauxAchatUsdInitial?: number | null;
  tauxVenteUsdInitial?: number | null;
}) {
  const router = useRouter();
  const defaultJournal =
    journalInitial && journaux.some((j) => j.code === journalInitial)
      ? journalInitial
      : journaux[0]?.code || "OD";

  const [journalCode, setJournalCode] = useState(defaultJournal);
  const [dateEcriture, setDateEcriture] = useState(todayIso());
  const [piece, setPiece] = useState("");
  const [libelle, setLibelle] = useState("");
  const [axeProjetId, setAxeProjetId] = useState("");
  const [axeFondsId, setAxeFondsId] = useState("");
  const [axeBailleurId, setAxeBailleurId] = useState("");
  const [motifAbsencePiece, setMotifAbsencePiece] = useState("");
  const [pieceJointeNom, setPieceJointeNom] = useState("");
  const [pieceJointeBase64, setPieceJointeBase64] = useState("");
  const [modeSaisie, setModeSaisie] = useState<ModeSaisie>("simple");
  const [compteDebitId, setCompteDebitId] = useState("");
  const [compteCreditId, setCompteCreditId] = useState("");
  const [montantUnique, setMontantUnique] = useState("");
  const [deviseSaisie, setDeviseSaisie] = useState<DeviseCode>("CDF");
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
  const [soldesTreso, setSoldesTreso] = useState<Record<string, number>>({});
  const [lignes, setLignes] = useState<Ligne[]>([
    { compteId: "", debit: "", credit: "" },
    { compteId: "", debit: "", credit: "" },
  ]);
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
  const deviseDebit = deviseComptePourSaisie(compteDebit, deviseSaisie);
  const deviseCredit = deviseComptePourSaisie(compteCredit, deviseSaisie);
  const mixte = !!compteDebit && !!compteCredit && deviseDebit !== deviseCredit;

  const axesProjet = useMemo(
    () => axes.filter((a) => a.type_axe === "projet"),
    [axes]
  );
  const axesFonds = useMemo(
    () => axes.filter((a) => a.type_axe === "fonds"),
    [axes]
  );
  const axesBailleur = useMemo(
    () => axes.filter((a) => a.type_axe === "bailleur"),
    [axes]
  );

  useEffect(() => {
    if (journalInitial && journaux.some((j) => j.code === journalInitial)) {
      setJournalCode(journalInitial);
    }
  }, [journalInitial, journaux]);

  useEffect(() => {
    if (compteDebit && !isTresoMultiUi(compteDebit)) {
      setDeviseSaisie(normalizeDevise(compteDebit.devise));
    }
  }, [compteDebitId]); // eslint-disable-line react-hooks/exhaustive-deps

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
          if (s?.compteId) map[String(s.compteId)] = Number(s.solde || 0);
        }
        setSoldesTreso(map);
      } catch {
        /* ignore */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [ok]);

  const previewSimple = useMemo(() => {
    if (modeSaisie !== "simple") return null;
    if (!compteDebitId || !compteCreditId || !(Number(montantUnique) > 0)) {
      return null;
    }
    try {
      return buildLignesSommeUnique({
        compteDebitId,
        compteCreditId,
        deviseDebit,
        deviseCredit,
        montant: Number(montantUnique),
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
    const debit = lignes.reduce((s, l) => s + Number(l.debit || 0), 0);
    const credit = lignes.reduce((s, l) => s + Number(l.credit || 0), 0);
    return {
      debit: roundMoney(debit),
      credit: roundMoney(credit),
      montantDebit: roundMoney(debit),
      montantCredit: roundMoney(credit),
    };
  }, [modeSaisie, previewSimple, lignes]);

  const equilibree =
    Math.abs(totaux.debit - totaux.credit) < 0.005 && totaux.debit > 0;

  const alerteRessourceAuDebit = useMemo(() => {
    if (modeSaisie === "simple") {
      const cDeb = comptes.find((c) => c.id === compteDebitId);
      if (cDeb && isCompteRessource(cDeb)) {
        return `${cDeb.numero} — ${MSG_RESSOURCE_AU_DEBIT}`;
      }
      return "";
    }
    for (const l of lignes) {
      if (!(Number(l.debit || 0) > 0) || !l.compteId) continue;
      const c = comptes.find((x) => x.id === l.compteId);
      if (c && isCompteRessource(c)) {
        return `${c.numero} — ${MSG_RESSOURCE_AU_DEBIT}`;
      }
    }
    return "";
  }, [modeSaisie, compteDebitId, lignes, comptes]);

  const alerteFonds = useMemo(() => {
    const avis: string[] = [];
    const check = (
      compte: Compte | null | undefined,
      debit: number,
      credit: number
    ) => {
      if (!compte) return;
      // Soldes API = classe 5 uniquement ; hors trésorerie → pas d’alerte fonds.
      if (soldesTreso[compte.id] == null) {
        if (
          compte.classe != null &&
          isCompteTresorerieDisponible({
            id: compte.id,
            numero: compte.numero,
            classe: Number(compte.classe),
          })
        ) {
          // Compte trésorerie sans solde chargé → traité comme 0.
        } else {
          return;
        }
      }
      const sortie = sortieNettePiece(debit, credit, "debiteur");
      if (!(sortie > 0.009)) return;
      const dispo = roundMoney(Number(soldesTreso[compte.id] || 0));
      if (dispo + 0.009 >= sortie) return;
      avis.push(
        `${compte.numero} — ${compte.libelle} : disponible ${formatMontantDevise(dispo, deviseSaisie)}, sortie ${formatMontantDevise(sortie, deviseSaisie)}`
      );
    };

    if (modeSaisie === "simple" && previewSimple) {
      for (const l of previewSimple.lignes) {
        const c = comptes.find((x) => x.id === l.compteId);
        check(c, l.debit, l.credit);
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
        check(
          comptes.find((c) => c.id === id),
          m.debit,
          m.credit
        );
      }
    }
    return avis;
  }, [
    modeSaisie,
    previewSimple,
    lignes,
    comptes,
    soldesTreso,
  ]);

  function resetApresOk() {
    setCompteDebitId("");
    setCompteCreditId("");
    setMontantUnique("");
    setLignes([
      { compteId: "", debit: "", credit: "" },
      { compteId: "", debit: "", credit: "" },
    ]);
    setPiece("");
    setLibelle("");
    setPieceJointeNom("");
    setPieceJointeBase64("");
    setMotifAbsencePiece("");
  }

  async function soumettre(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!beginSubmit(submitLock)) return;
    setErreur("");
    setOk("");
    setBusy(true);
    try {
      let payloadLignes: {
        compteId: string;
        debit: number;
        credit: number;
        devise?: string;
        taux_cdf?: number;
        montant_saisi?: number;
        devise_saisie?: string;
      }[] = [];

      if (modeSaisie === "simple") {
        if (!compteDebitId || !compteCreditId) {
          setErreur("Choisir le compte à débiter et le compte à créditer.");
          return;
        }
        if (compteDebitId === compteCreditId) {
          setErreur("La contrepartie doit être un compte différent.");
          return;
        }
        const m = roundMoney(Number(montantUnique || 0));
        if (!(m > 0)) {
          setErreur("Saisir une somme supérieure à zéro.");
          return;
        }
        if (mixte) {
          const needAchat =
            deviseSaisie === "USD" ||
            deviseDebit === "CDF" ||
            deviseCredit === "CDF";
          const needVente =
            deviseSaisie === "CDF" &&
            (deviseDebit === "USD" || deviseCredit === "USD");
          if (
            (needAchat && !(Number(tauxAchatUsd) > 0)) ||
            (needVente && !(Number(tauxVenteUsd) > 0))
          ) {
            setErreur(
              "Taux admin manquant (achat et/ou vente USD) : l’ordonnateur doit les valider dans Paramètres → Taux de change."
            );
            return;
          }
        }
        if (alerteRessourceAuDebit) {
          setErreur(alerteRessourceAuDebit);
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
        } catch (err) {
          const code = err instanceof Error ? err.message : "ECRITURE_INVALIDE";
          setErreur(
            code === "TAUX_MANQUANT"
              ? "Taux admin manquant : validez l’achat et la vente USD (FC pour 1 USD) dans Paramètres → Taux de change."
              : code === "ECRITURE_NON_EQUILIBREE"
                ? "Écriture non équilibrée après conversion."
                : "Saisie refusée."
          );
          return;
        }
      } else {
        if (alerteRessourceAuDebit) {
          setErreur(alerteRessourceAuDebit);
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
        }));
      }

      if (!equilibree) {
        setErreur(
          "Écriture refusée : pièce non équilibrée (débit ≠ crédit). Le bilan ne peut pas être déséquilibré."
        );
        return;
      }

      const res = await fetch("/api/ecritures", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          journalCode,
          dateEcriture,
          piece,
          libelle,
          axeProjetId: axeProjetId || undefined,
          axeFondsId: axeFondsId || undefined,
          axeBailleurId: axeBailleurId || undefined,
          pieceJointeNom: pieceJointeNom || undefined,
          pieceJointeBase64: pieceJointeBase64 || undefined,
          motifAbsencePiece: motifAbsencePiece || undefined,
          pieceJustifieeAbsence:
            !piece && !pieceJointeNom && !!motifAbsencePiece,
          lignes: payloadLignes,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErreur(data.erreur || "Saisie refusée.");
        return;
      }
      setOk(
        `Écriture n° ${data.ecriture.numero} enregistrée — journal ${journalCode} conservé.`
      );
      resetApresOk();
      router.refresh();
    } finally {
      endSubmit(submitLock, setBusy);
    }
  }

  return (
    <>
      {canWrite ? (
        <form className="panel" onSubmit={soumettre}>
          <h2>Nouvelle écriture · SYCEBNL</h2>
          <p className="page-sub" style={{ marginTop: 0 }}>
            Une seule somme : débit + contrepartie. Fonds bailleur (App. 8
            SYCEBNL) : débit banque <strong>521000</strong> / caisse{" "}
            <strong>531000</strong>, crédit <strong>162000</strong>{" "}
            (investissements) + <strong>462000</strong> (administration) ; à
            l’emploi des charges, neutralisation auto{" "}
            <strong>462 → 702</strong>. Autres : <strong>161000</strong>{" "}
            (prêt), <strong>101000</strong> (fonds propres),{" "}
            <strong>707000</strong> (accessoires). Les sorties de trésorerie
            exigent un solde suffisant ; les entrées non. Pièce obligatoire
            pour journal CA / BQ / MM et charges.
          </p>
          <div className="grid-form">
            <label>
              Journal
              <select
                name="journalCode"
                value={journalCode}
                onChange={(e) => setJournalCode(e.target.value)}
              >
                {journaux.map((j) => (
                  <option key={j.code} value={j.code}>
                    {j.code} — {j.libelle}
                  </option>
                ))}
              </select>
            </label>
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
            <label>
              Libellé
              <input
                name="libelle"
                required
                value={libelle}
                onChange={(e) => setLibelle(e.target.value)}
              />
            </label>
            <label>
              Axe projet
              <select
                value={axeProjetId}
                onChange={(e) => setAxeProjetId(e.target.value)}
              >
                <option value="">—</option>
                {axesProjet.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.code} — {a.libelle}
                  </option>
                ))}
              </select>
              {axesProjet.length === 0 ? (
                <span className="page-sub">
                  Aucun projet actif —{" "}
                  <Link href="/parametres-projets">Paramètres → Projets</Link>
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
              Axe bailleur
              <select
                value={axeBailleurId}
                onChange={(e) => setAxeBailleurId(e.target.value)}
              >
                <option value="">—</option>
                {axesBailleur.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.code} — {a.libelle}
                  </option>
                ))}
              </select>
            </label>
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
            <label>
              Motif si pas de pièce
              <input
                placeholder="ex. reçu oral en attente"
                value={motifAbsencePiece}
                onChange={(e) => setMotifAbsencePiece(e.target.value)}
              />
            </label>
          </div>

          <fieldset className="mode-saisie-toggle" data-testid="mode-saisie">
            <legend className="sr-only">Mode de saisie</legend>
            <label
              className={
                modeSaisie === "simple" ? "mode-saisie-opt active" : "mode-saisie-opt"
              }
              onClick={() => setModeSaisie("simple")}
            >
              <input
                id="mode-saisie-simple"
                type="radio"
                name="modeSaisie"
                value="simple"
                checked={modeSaisie === "simple"}
                onChange={() => setModeSaisie("simple")}
                onClick={() => setModeSaisie("simple")}
              />
              Somme unique
            </label>
            <label
              className={
                modeSaisie === "multi" ? "mode-saisie-opt active" : "mode-saisie-opt"
              }
              onClick={() => setModeSaisie("multi")}
            >
              <input
                id="mode-saisie-multi"
                type="radio"
                name="modeSaisie"
                value="multi"
                checked={modeSaisie === "multi"}
                onChange={() => setModeSaisie("multi")}
                onClick={() => setModeSaisie("multi")}
              />
              Multi-lignes
            </label>
          </fieldset>

          <div
            className="mode-saisie-panels"
            data-mode={modeSaisie}
          >
            <div
              className="mode-panel mode-panel-simple grid-form"
              style={{ marginTop: "0.75rem" }}
              hidden={modeSaisie !== "simple"}
              aria-hidden={modeSaisie !== "simple"}
            >
              <label>
                Compte à débiter
                <select
                  value={compteDebitId}
                  onChange={(e) => setCompteDebitId(e.target.value)}
                  required={modeSaisie === "simple"}
                  disabled={modeSaisie !== "simple"}
                >
                  <option value="">Choisir…</option>
                  {comptes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.numero} — {c.libelle} (
                      {c.devise == null || String(c.devise).trim() === ""
                        ? "MULTI"
                        : c.devise}
                      {Number(c.classe) === 5 && c.devise
                        ? " · tréso"
                        : ""}
                      )
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Compte à créditer (contrepartie)
                <select
                  value={compteCreditId}
                  onChange={(e) => setCompteCreditId(e.target.value)}
                  required={modeSaisie === "simple"}
                  disabled={modeSaisie !== "simple"}
                >
                  <option value="">Choisir…</option>
                  {comptes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.numero} — {c.libelle} (
                      {c.devise == null || String(c.devise).trim() === ""
                        ? "MULTI"
                        : c.devise}
                      {Number(c.classe) === 5 && c.devise
                        ? " · tréso"
                        : ""}
                      )
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Devise de la somme
                <select
                  value={deviseSaisie}
                  onChange={(e) =>
                    setDeviseSaisie(normalizeDevise(e.target.value))
                  }
                  disabled={modeSaisie !== "simple"}
                >
                  <option value="CDF">CDF</option>
                  <option value="USD">USD</option>
                </select>
              </label>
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
                <span className="muted" style={{ fontSize: "0.85em" }}>
                  Lecture seule — FC pour 1 USD (achat)
                </span>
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
                <span className="muted" style={{ fontSize: "0.85em" }}>
                  Lecture seule — FC pour 1 USD (vente) ·{" "}
                  <Link href="/parametres-change">Paramètres → Taux de change</Link>
                </span>
              </label>
              <div
                className="muted"
                style={{ alignSelf: "end", paddingBottom: "0.35rem" }}
              >
                {mixte ? (
                  <span className="badge warn">
                    Mixte {deviseDebit}/{deviseCredit} — conversion au taux
                    admin
                  </span>
                ) : compteDebit && compteCredit ? (
                  <span className="badge ok">
                    Même devise ({deviseDebit}) — pas de conversion
                  </span>
                ) : (
                  <span className="badge warn">Choisir les comptes</span>
                )}
                {compteCredit && soldesTreso[compteCredit.id] != null ? (
                  <div style={{ marginTop: "0.35rem" }}>
                    Solde {compteCredit.numero} :{" "}
                    {formatMontantDevise(
                      soldesTreso[compteCredit.id],
                      deviseCredit
                    )}
                  </div>
                ) : null}
                {compteDebit && soldesTreso[compteDebit.id] != null ? (
                  <div style={{ marginTop: "0.2rem" }}>
                    Solde {compteDebit.numero} :{" "}
                    {formatMontantDevise(
                      soldesTreso[compteDebit.id],
                      deviseDebit
                    )}
                  </div>
                ) : null}
                {equilibree && previewSimple ? (
                  <div style={{ marginTop: "0.35rem" }}>
                    Débit {formatMontantDevise(totaux.montantDebit, deviseDebit)}{" "}
                    · Crédit{" "}
                    {formatMontantDevise(totaux.montantCredit, deviseCredit)}
                    {mixte
                      ? ` · conversion ${formatMontantDevise(totaux.debit, "CDF")}`
                      : ""}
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
            </div>
            <div
              className="mode-panel mode-panel-multi"
              hidden={modeSaisie !== "multi"}
              aria-hidden={modeSaisie !== "multi"}
            >
              <table className="table saisie-grid" style={{ marginTop: "0.75rem" }}>
                <thead>
                  <tr>
                    <th>Compte</th>
                    <th className="num">Débit</th>
                    <th className="num">Crédit</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {lignes.map((l, idx) => (
                    <tr key={idx}>
                      <td>
                        <select
                          value={l.compteId}
                          onChange={(e) => {
                            const next = [...lignes];
                            next[idx] = { ...l, compteId: e.target.value };
                            setLignes(next);
                          }}
                          required={modeSaisie === "multi"}
                          disabled={modeSaisie !== "multi"}
                        >
                          <option value="">Choisir…</option>
                          {comptes.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.numero} — {c.libelle}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td>
                        <input
                          className="num"
                          inputMode="decimal"
                          value={l.debit}
                          onChange={(e) => {
                            const next = [...lignes];
                            next[idx] = {
                              ...l,
                              debit: e.target.value,
                              credit: e.target.value ? "" : l.credit,
                            };
                            setLignes(next);
                          }}
                        />
                      </td>
                      <td>
                        <input
                          className="num"
                          inputMode="decimal"
                          value={l.credit}
                          onChange={(e) => {
                            const next = [...lignes];
                            next[idx] = {
                              ...l,
                              credit: e.target.value,
                              debit: e.target.value ? "" : l.debit,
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
                  ))}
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
                        <span className="badge warn">Non équilibrée</span>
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
              <div className="actions" style={{ marginTop: "0.55rem" }}>
                <button
                  type="button"
                  className="btn secondary"
                  onClick={() =>
                    setLignes([
                      ...lignes,
                      { compteId: "", debit: "", credit: "" },
                    ])
                  }
                >
                  Ajouter une ligne
                </button>
              </div>
            </div>
          </div>

          <div className="actions" style={{ marginTop: "0.75rem" }}>
            <button
              className="btn"
              type="submit"
              disabled={busy || !!alerteRessourceAuDebit}
            >
              {busy ? "Enregistrement…" : "Enregistrer"}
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

      <div className="panel">
        <h2>Dernières écritures</h2>
        <p className="page-sub" style={{ marginTop: 0 }}>
          Cliquez une ligne pour ouvrir le détail (lignes débit / crédit).
        </p>
        <table className="table">
          <thead>
            <tr>
              <th>Date</th>
              <th>Journal</th>
              <th>N°</th>
              <th>Libellé</th>
              <th>Projet</th>
              <th>Pièce</th>
              <th className="num">Débit</th>
              <th className="num">Crédit</th>
              <th>Saisi par</th>
            </tr>
          </thead>
          <tbody>
            {ecritures.map((e) => (
              <tr
                key={e.id}
                className="clickable"
                onClick={() => router.push(`/ecritures/${e.id}`)}
              >
                <td>{e.date_ecriture}</td>
                <td>{e.journal}</td>
                <td>{e.numero}</td>
                <td>
                  <Link
                    href={`/ecritures/${e.id}`}
                    onClick={(ev) => ev.stopPropagation()}
                  >
                    {e.libelle}
                  </Link>
                </td>
                <td>{e.axe_projet || "—"}</td>
                <td>{e.piece_jointe_nom || e.piece || "—"}</td>
                <td className="num">
                  {formatMontantDevise(e.total_debit, e.devise || "CDF")}
                </td>
                <td className="num">
                  {formatMontantDevise(e.total_credit, e.devise || "CDF")}
                </td>
                <td>{e.saisi_par}</td>
              </tr>
            ))}
            {ecritures.length === 0 ? (
              <tr>
                <td colSpan={9} className="muted">
                  Aucune écriture pour le moment.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </>
  );
}
