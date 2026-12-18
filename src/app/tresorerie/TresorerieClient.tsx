"use client";

import { FormEvent, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { beginSubmit, endSubmit } from "@/lib/submit-guard";
import type { ContrepartieDepot, FamilleTreso } from "@/lib/tresorerie-ops";

type Solde = {
  id: string;
  numero: string;
  libelle: string;
  devise: string;
  famille: FamilleTreso;
  solde: number;
};

type Axe = {
  id: string;
  code: string;
  libelle: string;
  type_axe: string;
};

type Charge = {
  id: string;
  numero: string;
  libelle: string;
};

function fileToBase64(file: File): Promise<{ nom: string; base64: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const raw = String(reader.result || "");
      const base64 = raw.includes(",") ? raw.split(",")[1] || "" : raw;
      resolve({ nom: file.name, base64 });
    };
    reader.onerror = () => reject(new Error("lecture fichier"));
    reader.readAsDataURL(file);
  });
}

function labelFamille(f: FamilleTreso): string {
  if (f === "caisse") return "Caisse";
  if (f === "banque") return "Banque";
  if (f === "mobile") return "Mobile Money";
  return "Autre";
}

export function TresorerieClient({
  soldesInitial,
  charges,
  axes,
  canWrite,
  canReset,
  dateInitiale,
}: {
  soldesInitial: Solde[];
  charges: Charge[];
  axes: Axe[];
  canWrite: boolean;
  canReset: boolean;
  dateInitiale: string;
}) {
  const router = useRouter();
  const submitLock = useRef(false);
  const [soldes, setSoldes] = useState(soldesInitial);
  const [busy, setBusy] = useState(false);
  const [erreur, setErreur] = useState("");
  const [ok, setOk] = useState("");

  const caisses = useMemo(
    () => soldes.filter((s) => s.famille === "caisse" || s.famille === "mobile"),
    [soldes]
  );
  const banques = useMemo(
    () => soldes.filter((s) => s.famille === "banque"),
    [soldes]
  );
  const destDepot = useMemo(
    () =>
      soldes.filter(
        (s) =>
          s.famille === "caisse" ||
          s.famille === "banque" ||
          s.famille === "mobile"
      ),
    [soldes]
  );

  const axesProjet = axes.filter((a) => a.type_axe === "projet");
  const axesFonds = axes.filter((a) => a.type_axe === "fonds");
  const axesBailleur = axes.filter((a) => a.type_axe === "bailleur");

  // ——— Reset ———
  const [confirmReset, setConfirmReset] = useState("");

  // ——— Reçu de fonds ———
  const [destId, setDestId] = useState(
    () =>
      destDepot.find((s) => s.famille === "caisse")?.id ||
      destDepot.find((s) => s.famille === "banque")?.id ||
      destDepot[0]?.id ||
      ""
  );
  const [contrepartie, setContrepartie] =
    useState<ContrepartieDepot>("bailleur_701");
  const [montantDepot, setMontantDepot] = useState("");
  const [dateDepot, setDateDepot] = useState(dateInitiale);
  const [pieceDepot, setPieceDepot] = useState("");
  const [fichierDepot, setFichierDepot] = useState<File | null>(null);
  const [libelleDepot, setLibelleDepot] = useState("");
  const [axeProjetId, setAxeProjetId] = useState(axesProjet[0]?.id || "");
  const [axeFondsId, setAxeFondsId] = useState("");
  const [axeBailleurId, setAxeBailleurId] = useState("");

  // ——— Retour caisse → banque ———
  const [caisseId, setCaisseId] = useState(caisses[0]?.id || "");
  const [banqueId, setBanqueId] = useState(banques[0]?.id || "");
  const [montantRetour, setMontantRetour] = useState("");
  const [dateRetour, setDateRetour] = useState(dateInitiale);
  const [pieceRetour, setPieceRetour] = useState("");
  const [fichierRetour, setFichierRetour] = useState<File | null>(null);
  const [libelleRetour, setLibelleRetour] = useState("");

  // ——— Avance logisticien ———
  const [caisseAvanceId, setCaisseAvanceId] = useState(caisses[0]?.id || "");
  const [montantAvance, setMontantAvance] = useState("");
  const [dateAvance, setDateAvance] = useState(dateInitiale);
  const [nomLogisticien, setNomLogisticien] = useState("");
  const [pieceAvance, setPieceAvance] = useState("");
  const [fichierAvance, setFichierAvance] = useState<File | null>(null);

  // ——— Retour avance logisticien ———
  const [caisseRetourAvId, setCaisseRetourAvId] = useState(
    caisses[0]?.id || ""
  );
  const [chargeId, setChargeId] = useState(charges[0]?.id || "");
  const [montantDepense, setMontantDepense] = useState("");
  const [montantRendu, setMontantRendu] = useState("");
  const [dateRetourAv, setDateRetourAv] = useState(dateInitiale);
  const [nomRetourAv, setNomRetourAv] = useState("");
  const [pieceRetourAv, setPieceRetourAv] = useState("");
  const [fichierRetourAv, setFichierRetourAv] = useState<File | null>(null);

  async function refreshSoldes() {
    const res = await fetch("/api/tresorerie/soldes");
    const data = await res.json().catch(() => ({}));
    if (res.ok && Array.isArray(data.soldes)) {
      setSoldes(data.soldes);
    }
  }

  async function viderCaisses(e: FormEvent) {
    e.preventDefault();
    if (!beginSubmit(submitLock)) return;
    setErreur("");
    setOk("");
    setBusy(true);
    try {
      const res = await fetch("/api/tresorerie/reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirmation: confirmReset }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErreur(data.erreur || "Reset refusé.");
        return;
      }
      setOk(
        data.message ||
          `Trésorerie remise à zéro (${(data.ecritures || []).length} écriture(s)).`
      );
      setConfirmReset("");
      if (Array.isArray(data.soldesApres)) setSoldes(data.soldesApres);
      else await refreshSoldes();
      router.refresh();
    } finally {
      endSubmit(submitLock, setBusy);
    }
  }

  async function soumettreRecu(e: FormEvent) {
    e.preventDefault();
    if (!beginSubmit(submitLock)) return;
    setErreur("");
    setOk("");
    setBusy(true);
    try {
      if (!destId) {
        setErreur("Choisir la caisse ou la banque à approvisionner.");
        return;
      }
      if (!pieceDepot.trim() && !fichierDepot) {
        setErreur(
          "Reçu de fonds : pièce obligatoire (n° de reçu et/ou fichier justificatif)."
        );
        return;
      }
      let pieceJointeNom: string | undefined;
      let pieceJointeBase64: string | undefined;
      if (fichierDepot) {
        const f = await fileToBase64(fichierDepot);
        pieceJointeNom = f.nom;
        pieceJointeBase64 = f.base64;
      }
      const res = await fetch("/api/tresorerie/recu-fonds", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          destinationCompteId: destId,
          contrepartie,
          montant: Number(montantDepot),
          dateEcriture: dateDepot,
          piece: pieceDepot.trim() || undefined,
          pieceJointeNom,
          pieceJointeBase64,
          libelle: libelleDepot.trim() || undefined,
          axeProjetId: axeProjetId || undefined,
          axeFondsId: axeFondsId || undefined,
          axeBailleurId: axeBailleurId || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErreur(data.erreur || "Reçu de fonds refusé.");
        return;
      }
      const dest = data.destination;
      setOk(
        `Reçu de fonds enregistré (écriture n° ${data.ecriture?.numero}) — ` +
          `${dest?.numero} ${dest?.libelle} · ${data.contrepartie?.libelle} · ` +
          `${Number(data.montant).toFixed(2)} · journal ${data.journalCode}.`
      );
      setMontantDepot("");
      setPieceDepot("");
      setFichierDepot(null);
      setLibelleDepot("");
      await refreshSoldes();
      router.refresh();
    } finally {
      endSubmit(submitLock, setBusy);
    }
  }

  async function soumettreAvance(e: FormEvent) {
    e.preventDefault();
    if (!beginSubmit(submitLock)) return;
    setErreur("");
    setOk("");
    setBusy(true);
    try {
      if (!caisseAvanceId) {
        setErreur("Choisir la caisse de mise à disposition.");
        return;
      }
      if (!pieceAvance.trim() && !fichierAvance) {
        setErreur(
          "Mise à disposition : pièce obligatoire (bon de caisse / reçu logisticien)."
        );
        return;
      }
      let pieceJointeNom: string | undefined;
      let pieceJointeBase64: string | undefined;
      if (fichierAvance) {
        const f = await fileToBase64(fichierAvance);
        pieceJointeNom = f.nom;
        pieceJointeBase64 = f.base64;
      }
      const res = await fetch("/api/tresorerie/avance-logisticien", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          caisseCompteId: caisseAvanceId,
          montant: Number(montantAvance),
          dateEcriture: dateAvance,
          logisticienNom: nomLogisticien.trim() || undefined,
          piece: pieceAvance.trim() || undefined,
          pieceJointeNom,
          pieceJointeBase64,
          axeProjetId: axeProjetId || undefined,
          axeFondsId: axeFondsId || undefined,
          axeBailleurId: axeBailleurId || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErreur(data.erreur || "Avance refusée.");
        return;
      }
      setOk(
        `Mise à disposition enregistrée (écriture n° ${data.ecriture?.numero}) — ` +
          `D 467100 / C ${data.caisse?.numero} · ${Number(data.montant).toFixed(2)}` +
          (data.logisticienNom ? ` · ${data.logisticienNom}` : "") +
          `.`
      );
      setMontantAvance("");
      setPieceAvance("");
      setFichierAvance(null);
      await refreshSoldes();
      router.refresh();
    } finally {
      endSubmit(submitLock, setBusy);
    }
  }

  async function soumettreRetourAvance(e: FormEvent) {
    e.preventDefault();
    if (!beginSubmit(submitLock)) return;
    setErreur("");
    setOk("");
    setBusy(true);
    try {
      if (!caisseRetourAvId || !chargeId) {
        setErreur("Choisir la caisse de rendu et le compte de charge.");
        return;
      }
      if (!pieceRetourAv.trim() && !fichierRetourAv) {
        setErreur(
          "Retour avance : pièces d’achat obligatoires (n° et/ou fichier)."
        );
        return;
      }
      let pieceJointeNom: string | undefined;
      let pieceJointeBase64: string | undefined;
      if (fichierRetourAv) {
        const f = await fileToBase64(fichierRetourAv);
        pieceJointeNom = f.nom;
        pieceJointeBase64 = f.base64;
      }
      const res = await fetch("/api/tresorerie/retour-avance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          caisseCompteId: caisseRetourAvId,
          chargeCompteId: chargeId,
          montantDepense: Number(montantDepense || 0),
          montantRendu: Number(montantRendu || 0),
          dateEcriture: dateRetourAv,
          logisticienNom: nomRetourAv.trim() || undefined,
          piece: pieceRetourAv.trim() || undefined,
          pieceJointeNom,
          pieceJointeBase64,
          axeProjetId: axeProjetId || undefined,
          axeFondsId: axeFondsId || undefined,
          axeBailleurId: axeBailleurId || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErreur(data.erreur || "Retour avance refusé.");
        return;
      }
      setOk(
        `Retour avance enregistré (écriture n° ${data.ecriture?.numero}) — ` +
          `dépense ${Number(data.montantDepense).toFixed(2)} (${data.charge?.numero})` +
          ` + rendu ${Number(data.montantRendu).toFixed(2)} → clôture 467100 ${Number(data.avanceCloturee).toFixed(2)}.`
      );
      setMontantDepense("");
      setMontantRendu("");
      setPieceRetourAv("");
      setFichierRetourAv(null);
      await refreshSoldes();
      router.refresh();
    } finally {
      endSubmit(submitLock, setBusy);
    }
  }

  async function soumettreRetour(e: FormEvent) {
    e.preventDefault();
    if (!beginSubmit(submitLock)) return;
    setErreur("");
    setOk("");
    setBusy(true);
    try {
      if (!caisseId || !banqueId) {
        setErreur("Choisir la caisse source et la banque destination.");
        return;
      }
      if (!pieceRetour.trim() && !fichierRetour) {
        setErreur("Retour caisse : pièce obligatoire.");
        return;
      }
      let pieceJointeNom: string | undefined;
      let pieceJointeBase64: string | undefined;
      if (fichierRetour) {
        const f = await fileToBase64(fichierRetour);
        pieceJointeNom = f.nom;
        pieceJointeBase64 = f.base64;
      }
      const res = await fetch("/api/tresorerie/retour-caisse", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          caisseCompteId: caisseId,
          banqueCompteId: banqueId,
          montant: Number(montantRetour),
          dateEcriture: dateRetour,
          piece: pieceRetour.trim() || undefined,
          pieceJointeNom,
          pieceJointeBase64,
          libelle: libelleRetour.trim() || undefined,
          axeProjetId: axeProjetId || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErreur(data.erreur || "Retour caisse refusé.");
        return;
      }
      setOk(
        `Retour caisse → banque enregistré (écriture n° ${data.ecriture?.numero}) — ` +
          `${data.caisse?.numero} → ${data.banque?.numero} · ${Number(data.montant).toFixed(2)}.`
      );
      setMontantRetour("");
      setPieceRetour("");
      setFichierRetour(null);
      setLibelleRetour("");
      await refreshSoldes();
      router.refresh();
    } finally {
      endSubmit(submitLock, setBusy);
    }
  }

  return (
    <>
      {erreur ? <p className="erreur">{erreur}</p> : null}
      {ok ? <p className="okmsg">{ok}</p> : null}

      <div className="panel">
        <h2>Soldes trésorerie (classe 5)</h2>
        <p className="page-sub" style={{ marginTop: 0 }}>
          Disponibles pour les sorties. Un solde négatif ou nul bloque les
          paiements — d’abord un reçu de fonds (pièce obligatoire).
        </p>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Compte</th>
                <th>Famille</th>
                <th>Devise</th>
                <th className="num">Solde disponible</th>
              </tr>
            </thead>
            <tbody>
              {soldes.length === 0 ? (
                <tr>
                  <td colSpan={4} className="muted">
                    Aucun compte trésorerie actif.
                  </td>
                </tr>
              ) : (
                soldes.map((s) => (
                  <tr key={s.id}>
                    <td>
                      {s.numero} — {s.libelle}
                    </td>
                    <td>{labelFamille(s.famille)}</td>
                    <td>{s.devise}</td>
                    <td className="num">
                      {s.solde < -0.009 ? (
                        <span className="badge warn">{s.solde.toFixed(2)}</span>
                      ) : (
                        s.solde.toFixed(2)
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {canReset ? (
        <form className="panel" onSubmit={viderCaisses}>
          <h2>Vider les caisses / banque / mobile</h2>
          <p className="page-sub" style={{ marginTop: 0 }}>
            Remet à zéro les soldes classe 5 de l’exercice ouvert (écriture OD
            de régularisation, contrepartie 467000). L’historique n’est pas
            effacé. Réservé à l’ordonnateur — taper{" "}
            <strong>VIDER</strong> pour confirmer.
          </p>
          <div className="grid-form">
            <label>
              Confirmation
              <input
                value={confirmReset}
                onChange={(e) => setConfirmReset(e.target.value)}
                placeholder="VIDER"
                autoComplete="off"
              />
            </label>
          </div>
          <div className="actions">
            <button
              type="submit"
              className="btn danger"
              disabled={busy || confirmReset.trim().toUpperCase() !== "VIDER"}
            >
              Remettre la trésorerie à zéro
            </button>
          </div>
        </form>
      ) : null}

      {canWrite ? (
        <form className="panel" onSubmit={soumettreRecu}>
          <h2>Reçu de fonds — encaissement tiers</h2>
          <p className="page-sub" style={{ marginTop: 0 }}>
            Introduire l’argent reçu : débit caisse <strong>531000</strong> ou
            banque <strong>521000</strong> · crédit selon l’origine —
            subvention <strong>701000</strong>, prêt / emprunt{" "}
            <strong>161000</strong>, créance bailleur <strong>408000</strong>,
            fonds propres <strong>101000</strong>. Une entrée de trésorerie
            (débit caisse/banque) n’exige pas de solde préalable. Pièce
            obligatoire.
          </p>
          <div className="grid-form">
            <label>
              Destination (caisse ou banque)
              <select
                value={destId}
                onChange={(e) => setDestId(e.target.value)}
                required
              >
                <option value="">—</option>
                {destDepot.map((s) => (
                  <option key={s.id} value={s.id}>
                    [{labelFamille(s.famille)}] {s.numero} — {s.libelle} (
                    {s.solde.toFixed(2)} {s.devise})
                  </option>
                ))}
              </select>
            </label>
            <label>
              Origine des fonds (contrepartie crédit)
              <select
                value={contrepartie}
                onChange={(e) =>
                  setContrepartie(e.target.value as ContrepartieDepot)
                }
              >
                <option value="bailleur_701">
                  Subvention / don — 701000
                </option>
                <option value="emprunt_161">
                  Prêt / emprunt reçu — 161000
                </option>
                <option value="bailleur_408">
                  Créance bailleur — 408000
                </option>
                <option value="fonds_propres">
                  Fonds propres — 101000
                </option>
              </select>
            </label>
            <label>
              Montant
              <input
                type="number"
                min="0.01"
                step="0.01"
                required
                value={montantDepot}
                onChange={(e) => setMontantDepot(e.target.value)}
              />
            </label>
            <label>
              Date
              <input
                type="date"
                required
                value={dateDepot}
                onChange={(e) => setDateDepot(e.target.value)}
              />
            </label>
            <label>
              N° pièce / reçu
              <input
                value={pieceDepot}
                onChange={(e) => setPieceDepot(e.target.value)}
                placeholder="Ex. RF-2026-001"
              />
            </label>
            <label>
              Fichier justificatif
              <input
                type="file"
                onChange={(e) =>
                  setFichierDepot(e.target.files?.[0] || null)
                }
              />
            </label>
            <label>
              Libellé
              <input
                value={libelleDepot}
                onChange={(e) => setLibelleDepot(e.target.value)}
                placeholder="Reçu de fonds — …"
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
          </div>
          <div className="actions">
            <button type="submit" className="btn" disabled={busy}>
              Enregistrer le reçu de fonds
            </button>
          </div>
        </form>
      ) : null}

      {canWrite ? (
        <form className="panel" onSubmit={soumettreAvance}>
          <h2>Mise à disposition — logisticien</h2>
          <p className="page-sub" style={{ marginTop: 0 }}>
            Le logisticien reçoit l’argent en caisse avant achat : débit{" "}
            <strong>467100</strong> (avance / régie), crédit caisse. Contrôle
            des fonds sur la caisse. Pièce obligatoire.
          </p>
          <div className="grid-form">
            <label>
              Caisse source
              <select
                value={caisseAvanceId}
                onChange={(e) => setCaisseAvanceId(e.target.value)}
                required
              >
                <option value="">—</option>
                {caisses.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.numero} — {s.libelle} ({s.solde.toFixed(2)})
                  </option>
                ))}
              </select>
            </label>
            <label>
              Montant mis à disposition
              <input
                type="number"
                min="0.01"
                step="0.01"
                required
                value={montantAvance}
                onChange={(e) => setMontantAvance(e.target.value)}
              />
            </label>
            <label>
              Date
              <input
                type="date"
                required
                value={dateAvance}
                onChange={(e) => setDateAvance(e.target.value)}
              />
            </label>
            <label>
              Nom du logisticien
              <input
                value={nomLogisticien}
                onChange={(e) => setNomLogisticien(e.target.value)}
                placeholder="Ex. Jean Mukendi"
              />
            </label>
            <label>
              N° pièce / bon de caisse
              <input
                value={pieceAvance}
                onChange={(e) => setPieceAvance(e.target.value)}
                placeholder="Ex. MAD-2026-001"
              />
            </label>
            <label>
              Fichier justificatif
              <input
                type="file"
                onChange={(e) =>
                  setFichierAvance(e.target.files?.[0] || null)
                }
              />
            </label>
          </div>
          <div className="actions">
            <button type="submit" className="btn" disabled={busy}>
              Enregistrer la mise à disposition
            </button>
          </div>
        </form>
      ) : null}

      {canWrite ? (
        <form className="panel" onSubmit={soumettreRetourAvance}>
          <h2>Retour avance logisticien (justification)</h2>
          <p className="page-sub" style={{ marginTop: 0 }}>
            Après achat : dépenses justifiées (compte de charge) + solde rendu
            en caisse = clôture de l’avance 467100. Total dépense + rendu =
            montant de l’avance. Pièces d’achat obligatoires.
          </p>
          <div className="grid-form">
            <label>
              Compte de charge (achats)
              <select
                value={chargeId}
                onChange={(e) => setChargeId(e.target.value)}
                required
              >
                <option value="">—</option>
                {charges.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.numero} — {c.libelle}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Montant dépensé (justifié)
              <input
                type="number"
                min="0"
                step="0.01"
                value={montantDepense}
                onChange={(e) => setMontantDepense(e.target.value)}
              />
            </label>
            <label>
              Solde rendu en caisse
              <input
                type="number"
                min="0"
                step="0.01"
                value={montantRendu}
                onChange={(e) => setMontantRendu(e.target.value)}
              />
            </label>
            <label>
              Caisse (rendu)
              <select
                value={caisseRetourAvId}
                onChange={(e) => setCaisseRetourAvId(e.target.value)}
                required
              >
                <option value="">—</option>
                {caisses.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.numero} — {s.libelle} ({s.solde.toFixed(2)})
                  </option>
                ))}
              </select>
            </label>
            <label>
              Date
              <input
                type="date"
                required
                value={dateRetourAv}
                onChange={(e) => setDateRetourAv(e.target.value)}
              />
            </label>
            <label>
              Nom du logisticien
              <input
                value={nomRetourAv}
                onChange={(e) => setNomRetourAv(e.target.value)}
              />
            </label>
            <label>
              N° pièces d’achat
              <input
                value={pieceRetourAv}
                onChange={(e) => setPieceRetourAv(e.target.value)}
                placeholder="Ex. FACT-12 + TICKET-3"
              />
            </label>
            <label>
              Fichier(s) justificatif(s)
              <input
                type="file"
                onChange={(e) =>
                  setFichierRetourAv(e.target.files?.[0] || null)
                }
              />
            </label>
          </div>
          <p className="muted">
            Total clôturé :{" "}
            {(
              Number(montantDepense || 0) + Number(montantRendu || 0)
            ).toFixed(2)}{" "}
            (doit égaler l’avance remise).
          </p>
          <div className="actions">
            <button type="submit" className="btn" disabled={busy}>
              Enregistrer le retour d’avance
            </button>
          </div>
        </form>
      ) : null}

      {canWrite ? (
        <form className="panel" onSubmit={soumettreRetour}>
          <h2>Remise caisse → banque</h2>
          <p className="page-sub" style={{ marginTop: 0 }}>
            Sortie de caisse déposée en banque : débit banque, crédit caisse
            (journal BQ). Le contrôle des fonds vérifie le solde caisse. Pièce
            obligatoire.
          </p>
          <div className="grid-form">
            <label>
              Caisse (source)
              <select
                value={caisseId}
                onChange={(e) => setCaisseId(e.target.value)}
                required
              >
                <option value="">—</option>
                {caisses.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.numero} — {s.libelle} ({s.solde.toFixed(2)})
                  </option>
                ))}
              </select>
            </label>
            <label>
              Banque (destination)
              <select
                value={banqueId}
                onChange={(e) => setBanqueId(e.target.value)}
                required
              >
                <option value="">—</option>
                {banques.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.numero} — {s.libelle} ({s.solde.toFixed(2)})
                  </option>
                ))}
              </select>
            </label>
            <label>
              Montant
              <input
                type="number"
                min="0.01"
                step="0.01"
                required
                value={montantRetour}
                onChange={(e) => setMontantRetour(e.target.value)}
              />
            </label>
            <label>
              Date
              <input
                type="date"
                required
                value={dateRetour}
                onChange={(e) => setDateRetour(e.target.value)}
              />
            </label>
            <label>
              N° pièce
              <input
                value={pieceRetour}
                onChange={(e) => setPieceRetour(e.target.value)}
                placeholder="Ex. REMISE-001"
              />
            </label>
            <label>
              Fichier justificatif
              <input
                type="file"
                onChange={(e) =>
                  setFichierRetour(e.target.files?.[0] || null)
                }
              />
            </label>
            <label>
              Libellé
              <input
                value={libelleRetour}
                onChange={(e) => setLibelleRetour(e.target.value)}
              />
            </label>
          </div>
          <div className="actions">
            <button type="submit" className="btn" disabled={busy}>
              Enregistrer le retour caisse
            </button>
          </div>
        </form>
      ) : (
        <div className="panel">
          <p className="muted">
            Lecture seule — seuls Ordonnateur, Validateur et Préparateur
            enregistrent un reçu de fonds ou un retour caisse.
          </p>
        </div>
      )}
    </>
  );
}
