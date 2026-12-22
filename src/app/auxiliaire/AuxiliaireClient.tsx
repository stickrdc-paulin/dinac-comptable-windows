"use client";

import { FormEvent, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  TIERS_COMPTE_SUGGERE,
  TIERS_TYPE_LABELS,
  TIERS_TYPES_AJOUT,
  type TiersType,
  type TiersTypeAjout,
  prochainCodeTiers,
} from "@/lib/tiers";
import { beginSubmit, endSubmit } from "@/lib/submit-guard";
import { formatMontantDevise, normalizeDevise } from "@/lib/currency";
import { journalLibelleAvecCode } from "@/lib/saisie-journal";
import { ThTri, useTriTableau } from "@/components/TriTableau";
import { BoutonImprimer } from "@/components/BoutonImprimer";
import { BoutonCsv } from "@/components/BoutonCsv";
import { montantDeviseTri } from "@/lib/tri-tableau";
import {
  analyserSelectionLettrage,
  estCodePreLettrage,
  SEUIL_ECART_DEFAUT,
  type GroupeLettrage,
  type MouvementEcarte,
} from "@/lib/lettrage-auto";

type Compte = { id: string; numero: string; libelle: string };
type Tiers = {
  id: string;
  code: string;
  nom: string;
  type_tiers: string;
  actif: boolean;
  telephone: string | null;
  email: string | null;
  compte_id: string | null;
  compte_numero: string | null;
  compte_libelle: string | null;
};
type Mouvement = {
  ligne_id: string;
  ecriture_id: string;
  date_ecriture: string;
  journal_code: string;
  numero_ecriture: number;
  libelle: string;
  libelle_piece?: string;
  piece?: string | null;
  debit: string;
  credit: string;
  devise?: string;
  lettrage: string | null;
  compte_numero: string;
  tiers_id?: string | null;
};

export function AuxiliaireClient({
  comptes,
  tiers,
  selectedId,
  mouvements,
  canWrite,
}: {
  comptes: Compte[];
  tiers: Tiers[];
  selectedId: string;
  mouvements: Mouvement[];
  canWrite: boolean;
}) {
  const router = useRouter();
  const [erreur, setErreur] = useState("");
  const [ok, setOk] = useState("");
  const [busy, setBusy] = useState(false);
  const submitLock = useRef(false);
  const [selectedLignes, setSelectedLignes] = useState<string[]>([]);
  const [codeLettrage, setCodeLettrage] = useState("A");
  const [typeTiers, setTypeTiers] = useState<TiersTypeAjout>("fournisseur");
  const codeSuivant = prochainCodeTiers(typeTiers, tiers);
  const [seuilEcart, setSeuilEcart] = useState(String(SEUIL_ECART_DEFAUT));
  const [propositions, setPropositions] = useState<GroupeLettrage[] | null>(
    null
  );
  const [groupesCoches, setGroupesCoches] = useState<string[]>([]);
  const [prePropositions, setPrePropositions] = useState<GroupeLettrage[] | null>(
    null
  );
  const [preCoches, setPreCoches] = useState<string[]>([]);
  const [ecartes, setEcartes] = useState<MouvementEcarte[]>([]);
  const [filtreMouvements, setFiltreMouvements] = useState("tous");
  const [recherche, setRecherche] = useState("");
  const [rechercheTiers, setRechercheTiers] = useState("");

  const selected = useMemo(
    () => tiers.find((t) => t.id === selectedId) || null,
    [tiers, selectedId]
  );

  const compteSuggereId = useMemo(() => {
    const numero = TIERS_COMPTE_SUGGERE[typeTiers];
    return comptes.find((c) => c.numero === numero)?.id || "";
  }, [comptes, typeTiers]);

  const mouvementsAffiches = useMemo(() => {
    const q = recherche.trim().toLowerCase();
    return mouvements.filter((m) => {
      const code = String(m.lettrage || "").trim();
      if (filtreMouvements === "ouvert" && code) return false;
      if (filtreMouvements === "lettre" && !code) return false;
      if (!q) return true;
      const hay = [
        m.piece,
        m.libelle,
        String(m.numero_ecriture),
        m.journal_code,
        m.compte_numero,
        m.lettrage,
      ]
        .map((v) => String(v || "").toLowerCase())
        .join(" ");
      return hay.includes(q);
    });
  }, [mouvements, filtreMouvements, recherche]);
  const totauxAux = useMemo(() => {
    const t = { debitCdf: 0, creditCdf: 0, debitUsd: 0, creditUsd: 0 };
    for (const m of mouvementsAffiches) {
      if (normalizeDevise(m.devise) === "USD") {
        t.debitUsd += Number(m.debit);
        t.creditUsd += Number(m.credit);
      } else {
        t.debitCdf += Number(m.debit);
        t.creditCdf += Number(m.credit);
      }
    }
    return t;
  }, [mouvementsAffiches]);
  const tiersFiltres = useMemo(() => {
    const q = rechercheTiers.trim().toLowerCase();
    if (!q) return tiers;
    return tiers.filter((t) =>
      [
        t.code,
        t.nom,
        TIERS_TYPE_LABELS[t.type_tiers as TiersType] || t.type_tiers,
        t.compte_numero || "",
        t.actif ? "oui" : "non",
      ]
        .join(" ")
        .toLowerCase()
        .includes(q)
    );
  }, [tiers, rechercheTiers]);
  const triTiers = useTriTableau(
    tiersFiltres,
    (t, cle) => {
      switch (cle) {
        case "code":
          return t.code;
        case "nom":
          return t.nom;
        case "type":
          return TIERS_TYPE_LABELS[t.type_tiers as TiersType] || t.type_tiers;
        case "compte":
          return t.compte_numero || "";
        case "actif":
          return t.actif;
        default:
          return "";
      }
    }
  );
  const triMouvements = useTriTableau(
    mouvementsAffiches,
    (m, cle) => {
      switch (cle) {
        case "date":
          return m.date_ecriture;
        case "journal":
          return journalLibelleAvecCode(m.journal_code);
        case "numero":
          return m.numero_ecriture;
        case "piece":
          return m.piece || "";
        case "compte":
          return m.compte_numero;
        case "libelle":
          return m.libelle;
        case "debit":
          return montantDeviseTri(m.debit, m.devise);
        case "credit":
          return montantDeviseTri(m.credit, m.devise);
        case "lettrage":
          return m.lettrage || "";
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

  async function creer(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!beginSubmit(submitLock)) return;
    setErreur("");
    setOk("");
    setBusy(true);
    const form = e.currentTarget;
    try {
      const fd = new FormData(form);
      const res = await fetch("/api/tiers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nom: fd.get("nom"),
          typeTiers: fd.get("typeTiers"),
          compteId: fd.get("compteId") || null,
          telephone: fd.get("telephone") || null,
          email: fd.get("email") || null,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErreur(data.erreur || "Création impossible.");
        return;
      }
      setOk(`Tiers ${data.tiers.code} créé.`);
      form.reset();
      router.refresh();
    } finally {
      endSubmit(submitLock, setBusy);
    }
  }

  async function desactiver(id: string) {
    if (!confirm("Désactiver ce tiers ?")) return;
    await fetch(`/api/tiers/${id}`, { method: "DELETE" });
    router.push("/auxiliaire");
    router.refresh();
  }

  async function lettrer(clear = false) {
    setErreur("");
    const res = await fetch("/api/tiers/lettrage", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ligneIds: selectedLignes,
        code: codeLettrage,
        clear,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setErreur(data.erreur || "Lettrage impossible.");
      return;
    }
    setSelectedLignes([]);
    setOk(clear ? "Lettrage retiré." : `Lettré : ${codeLettrage}`);
    router.refresh();
  }

  function toggleLigne(id: string) {
    setSelectedLignes((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  const mouvementsLettrage = useMemo(
    () =>
      mouvements.map((m) => ({
        ligneId: m.ligne_id,
        date: m.date_ecriture,
        debit: m.debit,
        credit: m.credit,
        devise: m.devise,
        lettrage: m.lettrage,
        libelle: m.libelle,
        libellePiece: m.libelle_piece,
        piece: m.piece,
        numero: m.numero_ecriture,
        tiersId: m.tiers_id,
      })),
    [mouvements]
  );
  const selectionEcart = useMemo(
    () =>
      analyserSelectionLettrage(
        mouvementsLettrage,
        selectedLignes,
        Number(String(seuilEcart).replace(",", ".")) || 0
      ),
    [mouvementsLettrage, selectedLignes, seuilEcart]
  );

  async function proposerAuto() {
    if (!selected) return;
    setErreur("");
    setOk("");
    const res = await fetch("/api/tiers/lettrage/proposer", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        tiersId: selected.id,
        seuilEcart: Number(String(seuilEcart).replace(",", ".")) || 0,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setErreur(data.erreur || "Proposition impossible.");
      return;
    }
    const groupes = Array.isArray(data.groupes) ? data.groupes : [];
    setPropositions(groupes);
    setEcartes(Array.isArray(data.ecartes) ? data.ecartes : []);
    setGroupesCoches(
      groupes
        .filter((g: GroupeLettrage) => g.equilibre)
        .map((g: GroupeLettrage) => g.code)
    );
    setOk(
      groupes.length === 0
        ? "Aucun rapprochement proposé. Rien n’a été lettré."
        : `${groupes.length} rapprochement(s) proposé(s). Rien n’est lettré tant que vous ne validez pas.`
    );
  }

  async function proposerPre() {
    if (!selected) return;
    setErreur("");
    setOk("");
    const res = await fetch("/api/tiers/lettrage/prelettrage/proposer", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        tiersId: selected.id,
        seuilEcart: Number(String(seuilEcart).replace(",", ".")) || 0,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setErreur(data.erreur || "Pré-lettrage impossible.");
      return;
    }
    const groupes = Array.isArray(data.groupes) ? data.groupes : [];
    setPrePropositions(groupes);
    setEcartes(Array.isArray(data.ecartes) ? data.ecartes : []);
    setPreCoches(groupes.map((g: GroupeLettrage) => g.code));
    setOk(
      groupes.length === 0
        ? "Aucun pré-lettrage proposé. Rien n’a été pré-lettré ni lettré."
        : `${groupes.length} pré-lettrage(s) proposé(s). Ce n’est pas un lettrage définitif. Rien n’est écrit tant que vous ne retenez pas.`
    );
  }

  async function retenirPre() {
    if (!selected || !prePropositions) return;
    const groupes = prePropositions.filter((g) => preCoches.includes(g.code));
    if (groupes.length === 0) {
      setErreur("Cochez au moins un pré-lettrage à retenir.");
      return;
    }
    setErreur("");
    const res = await fetch("/api/tiers/lettrage/prelettrage/retenir", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        tiersId: selected.id,
        seuilEcart: Number(String(seuilEcart).replace(",", ".")) || 0,
        groupes: groupes.map((g) => ({ code: g.code, ligneIds: g.ligneIds })),
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setErreur(data.erreur || "Pré-lettrage impossible.");
      return;
    }
    setPrePropositions(null);
    setPreCoches([]);
    setOk(
      `Pré-lettrage retenu : ${(data.codes || []).join(", ")}. Ce n’est pas encore un lettrage définitif.`
    );
    router.refresh();
  }

  async function confirmerPre() {
    if (!selected) return;
    const codes = [
      ...new Set(
        mouvements
          .map((m) => String(m.lettrage || "").trim())
          .filter((c) => estCodePreLettrage(c))
      ),
    ];
    if (codes.length === 0) {
      setErreur("Aucun pré-lettrage à passer en lettrage définitif.");
      return;
    }
    setErreur("");
    const res = await fetch("/api/tiers/lettrage/prelettrage/confirmer", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tiersId: selected.id, codes }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setErreur(data.erreur || "Confirmation impossible.");
      return;
    }
    setOk(`Lettrage définitif : ${(data.codes || []).join(", ")}`);
    router.refresh();
  }

  function afficherLettrage(code: string | null) {
    if (!code) return "—";
    if (estCodePreLettrage(code)) return `pré-lettrage ${code}`;
    return code;
  }

  async function validerPropositions() {
    if (!selected || !propositions) return;
    const groupes = propositions.filter(
      (g) => g.equilibre && groupesCoches.includes(g.code)
    );
    if (groupes.length === 0) {
      setErreur("Cochez au moins un rapprochement équilibré à valider.");
      return;
    }
    setErreur("");
    const res = await fetch("/api/tiers/lettrage/appliquer", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        tiersId: selected.id,
        groupes: groupes.map((g) => ({ code: g.code, ligneIds: g.ligneIds })),
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setErreur(data.erreur || "Validation impossible.");
      return;
    }
    setPropositions(null);
    setGroupesCoches([]);
    setOk(`Lettrage validé : ${(data.codes || []).join(", ")}`);
    router.refresh();
  }

  async function enregistrerEcart(groupe: GroupeLettrage) {
    if (!selected || !groupe.ecritureEcart) return;
    if (
      !confirm(
        `Enregistrer l’écriture d’écart de ${formatMontantDevise(
          groupe.ecritureEcart.montant,
          groupe.devise
        )} et lettrer ces mouvements ?`
      )
    ) {
      return;
    }
    setErreur("");
    const res = await fetch("/api/tiers/lettrage/ecart", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        tiersId: selected.id,
        ligneIds: groupe.ligneIds,
        code: groupe.code === "SEL" ? codeLettrage : groupe.code,
        seuilEcart: Number(String(seuilEcart).replace(",", ".")) || 0,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setErreur(data.erreur || "Écriture d’écart impossible.");
      return;
    }
    setPropositions(null);
    setSelectedLignes([]);
    setOk(
      `Écriture d’écart n° ${data.numero} enregistrée. Lettrage ${data.code}.`
    );
    router.refresh();
  }

  function libelleLigne(id: string) {
    const m = mouvements.find((x) => x.ligne_id === id);
    if (!m) return id;
    const montant =
      Number(m.debit) > 0
        ? formatMontantDevise(m.debit, normalizeDevise(m.devise))
        : formatMontantDevise(m.credit, normalizeDevise(m.devise));
    const sens = Number(m.debit) > 0 ? "Débit" : "Crédit";
    return `${m.date_ecriture} · n° ${m.numero_ecriture} · ${sens} ${montant} · ${m.libelle}`;
  }

  return (
    <>
      {canWrite ? (
        <form className="panel" onSubmit={creer}>
          <h2>Nouveau tiers</h2>
          <div className="grid-form">
            <label>
              Code
              <input
                name="code"
                data-testid="code-tiers-suivant"
                value={codeSuivant}
                readOnly
              />
              <span className="hint">Automatique, selon le type. Il suit le dernier code de cette série.</span>
            </label>
            <label>
              Nom
              <input name="nom" required />
            </label>
            <label>
              Type
              <select
                name="typeTiers"
                value={typeTiers}
                onChange={(e) => setTypeTiers(e.target.value as TiersTypeAjout)}
              >
                {TIERS_TYPES_AJOUT.map((t) => (
                  <option key={t} value={t}>
                    {TIERS_TYPE_LABELS[t]}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Compte collectif
              <select
                key={`${typeTiers}-${compteSuggereId}`}
                name="compteId"
                defaultValue={compteSuggereId}
              >
                <option value="">—</option>
                {comptes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.numero} — {c.libelle}
                    {c.numero === TIERS_COMPTE_SUGGERE[typeTiers]
                      ? " (suggéré)"
                      : ""}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Téléphone
              <input name="telephone" />
            </label>
            <label>
              E-mail
              <input name="email" type="email" />
            </label>
          </div>
          <button className="btn" type="submit" disabled={busy}>
            {busy ? "Enregistrement…" : "Enregistrer le tiers"}
          </button>
        </form>
      ) : null}

      {erreur ? <p className="error">{erreur}</p> : null}
      {ok ? <p className="muted">{ok}</p> : null}

      <div className="panel">
        <h2>Liste des tiers</h2>
        <p className="no-print">
          <BoutonImprimer label="Imprimer la liste des tiers" />{" "}
          <label>
            Rechercher{" "}
            <input
              value={rechercheTiers}
              onChange={(e) => setRechercheTiers(e.target.value)}
              placeholder="Code, nom, type ou compte"
            />
          </label>{" "}
          <BoutonCsv
            label="Exporter la liste des tiers CSV"
            nomFichier="liste-tiers.csv"
            entetes={["code", "nom", "type", "compte", "actif"]}
            lignes={triTiers.lignesTriees.map((t) => [
              t.code,
              t.nom,
              TIERS_TYPE_LABELS[t.type_tiers as TiersType] || t.type_tiers,
              t.compte_numero || "",
              t.actif ? "Oui" : "Non",
            ])}
          />
        </p>
        <table className="table">
          <thead>
            <tr>
              <ThTri cle="code" tri={triTiers.tri} onTri={triTiers.changerTri}>
                Code
              </ThTri>
              <ThTri cle="nom" tri={triTiers.tri} onTri={triTiers.changerTri}>
                Nom
              </ThTri>
              <ThTri cle="type" tri={triTiers.tri} onTri={triTiers.changerTri}>
                Type
              </ThTri>
              <ThTri cle="compte" tri={triTiers.tri} onTri={triTiers.changerTri}>
                Compte collectif
              </ThTri>
              <ThTri cle="actif" tri={triTiers.tri} onTri={triTiers.changerTri}>
                Actif
              </ThTri>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {triTiers.lignesTriees.map((t) => (
              <tr
                key={t.id}
                className="clickable"
                onClick={() => router.push(`/auxiliaire?tiersId=${t.id}`)}
              >
                <td>
                  <Link
                    href={`/auxiliaire?tiersId=${t.id}`}
                    onClick={(e) => e.stopPropagation()}
                  >
                    {t.code}
                  </Link>
                </td>
                <td>{t.nom}</td>
                <td>
                  {TIERS_TYPE_LABELS[t.type_tiers as TiersType] || t.type_tiers}
                </td>
                <td>
                  {t.compte_numero
                    ? `${t.compte_numero} — ${t.compte_libelle}`
                    : "—"}
                </td>
                <td>{t.actif ? "Oui" : "Non"}</td>
                <td>
                  {canWrite && t.actif ? (
                    <button
                      type="button"
                      className="btn secondary"
                      onClick={(e) => {
                        e.stopPropagation();
                        desactiver(t.id);
                      }}
                    >
                      Désactiver
                    </button>
                  ) : null}
                </td>
              </tr>
            ))}
            {triTiers.lignesTriees.length === 0 ? (
              <tr>
                <td colSpan={6} className="muted">
                  {tiers.length === 0 ? "Aucun tiers." : "Aucun tiers pour cette recherche."}
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      {selected ? (
        <div className="panel">
          <h2>
            Mouvements — {selected.code} {selected.nom}
          </h2>
          <p className="page-sub" style={{ marginTop: 0 }}>
            Lignes liées au tiers ou au compte collectif{" "}
            {selected.compte_numero || "—"}. Cochez pour lettrer.
          </p>
          {canWrite ? (
            <div
              className="panel"
              style={{ marginBottom: "0.75rem", padding: "0.75rem" }}
              data-testid="pre-lettrage"
            >
              <h3 style={{ marginTop: 0 }}>Pré-lettrage</h3>
              <p className="muted" style={{ marginTop: 0 }}>
                Propose un rapprochement provisoire des mouvements ouverts de
                ce tiers, en USD ou en CDF, sans convertir une devise dans
                l’autre. Le pré-lettrage reste distinct du lettrage définitif.
                Rien n’est pré-lettré ni lettré tant que vous n’agissez pas.
              </p>
              <div className="actions" style={{ marginBottom: "0.5rem" }}>
                <button
                  type="button"
                  className="btn"
                  onClick={() => proposerPre()}
                >
                  Proposer le pré-lettrage
                </button>
                <button
                  type="button"
                  className="btn secondary"
                  disabled={!prePropositions || preCoches.length === 0}
                  onClick={() => retenirPre()}
                >
                  Retenir le pré-lettrage coché
                </button>
                <button
                  type="button"
                  className="btn secondary"
                  disabled={
                    !mouvements.some((m) => estCodePreLettrage(m.lettrage))
                  }
                  onClick={() => confirmerPre()}
                >
                  Passer en lettrage définitif
                </button>
              </div>
              {prePropositions ? (
                prePropositions.length === 0 ? (
                  <p className="muted">Aucun pré-lettrage à proposer.</p>
                ) : (
                  <table className="table">
                    <thead>
                      <tr>
                        <th></th>
                        <th>Code provisoire</th>
                        <th>Devise</th>
                        <th>Mouvements</th>
                        <th className="num">Débit</th>
                        <th className="num">Crédit</th>
                        <th>Écart</th>
                      </tr>
                    </thead>
                    <tbody>
                      {prePropositions.map((g) => (
                        <tr key={`pre-${g.code}`}>
                          <td>
                            <input
                              type="checkbox"
                              checked={preCoches.includes(g.code)}
                              onChange={() =>
                                setPreCoches((prev) =>
                                  prev.includes(g.code)
                                    ? prev.filter((c) => c !== g.code)
                                    : [...prev, g.code]
                                )
                              }
                            />
                          </td>
                          <td>{g.code}</td>
                          <td>{g.devise}</td>
                          <td>
                            {g.ligneIds.map((id) => (
                              <div key={id}>{libelleLigne(id)}</div>
                            ))}
                          </td>
                          <td className="num">
                            {formatMontantDevise(g.debit, g.devise)}
                          </td>
                          <td className="num">
                            {formatMontantDevise(g.credit, g.devise)}
                          </td>
                          <td>
                            {g.equilibre
                              ? formatMontantDevise(0, g.devise)
                              : formatMontantDevise(Math.abs(g.ecart), g.devise)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )
              ) : null}
              {ecartes.length > 0 ? (
                <div style={{ marginTop: "0.5rem" }}>
                  <p style={{ marginBottom: "0.35rem" }}>
                    Mouvements écartés du rapprochement
                  </p>
                  {ecartes.map((e) => (
                    <p key={e.ligneId} className="muted" style={{ margin: 0 }}>
                      {libelleLigne(e.ligneId)} — {e.motif}
                    </p>
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}
          {canWrite ? (
            <div
              className="panel"
              style={{ marginBottom: "0.75rem", padding: "0.75rem" }}
              data-testid="lettrage-auto"
            >
              <h3 style={{ marginTop: 0 }}>Lettrage automatique</h3>
              <p className="muted" style={{ marginTop: 0 }}>
                Propose le rapprochement des mouvements de ce tiers quand les
                montants se compensent, en USD ou en CDF, sans convertir une
                devise dans l’autre. Rien n’est lettré tant que vous ne validez
                pas.
              </p>
              <div className="actions" style={{ marginBottom: "0.5rem" }}>
                <label
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: "0.35rem",
                  }}
                >
                  Écart maximal
                  <input
                    value={seuilEcart}
                    onChange={(e) => setSeuilEcart(e.target.value)}
                    style={{ width: "4.5rem" }}
                  />
                </label>
                <button
                  type="button"
                  className="btn"
                  onClick={() => proposerAuto()}
                >
                  Proposer les rapprochements
                </button>
                <button
                  type="button"
                  className="btn secondary"
                  disabled={
                    !propositions ||
                    propositions.filter(
                      (g) => g.equilibre && groupesCoches.includes(g.code)
                    ).length === 0
                  }
                  onClick={() => validerPropositions()}
                >
                  Valider les rapprochements cochés
                </button>
              </div>
              {propositions ? (
                propositions.length === 0 ? (
                  <p className="muted">Aucun rapprochement à proposer.</p>
                ) : (
                  <table className="table">
                    <thead>
                      <tr>
                        <th></th>
                        <th>Code</th>
                        <th>Devise</th>
                        <th>Mouvements</th>
                        <th className="num">Débit</th>
                        <th className="num">Crédit</th>
                        <th>Écart</th>
                      </tr>
                    </thead>
                    <tbody>
                      {propositions.map((g) => (
                        <tr key={g.code}>
                          <td>
                            {g.equilibre ? (
                              <input
                                type="checkbox"
                                checked={groupesCoches.includes(g.code)}
                                onChange={() =>
                                  setGroupesCoches((prev) =>
                                    prev.includes(g.code)
                                      ? prev.filter((c) => c !== g.code)
                                      : [...prev, g.code]
                                  )
                                }
                              />
                            ) : null}
                          </td>
                          <td>{g.code}</td>
                          <td>{g.devise}</td>
                          <td>
                            {g.ligneIds.map((id) => (
                              <div key={id}>{libelleLigne(id)}</div>
                            ))}
                            {g.ecritureEcart ? (
                              <p className="muted" style={{ margin: "0.35rem 0 0" }}>
                                Écriture d’écart proposée :{" "}
                                {g.ecritureEcart.sens === "charge"
                                  ? "charge"
                                  : "produit"}{" "}
                                {g.ecritureEcart.compteEcart} pour{" "}
                                {formatMontantDevise(
                                  g.ecritureEcart.montant,
                                  g.devise
                                )}
                                . Elle ne sera enregistrée que si vous la
                                validez.
                              </p>
                            ) : null}
                            {g.ecritureEcart ? (
                              <button
                                type="button"
                                className="btn secondary"
                                onClick={() => enregistrerEcart(g)}
                              >
                                Enregistrer l’écriture d’écart
                              </button>
                            ) : null}
                          </td>
                          <td className="num">
                            {formatMontantDevise(g.debit, g.devise)}
                          </td>
                          <td className="num">
                            {formatMontantDevise(g.credit, g.devise)}
                          </td>
                          <td>
                            {g.equilibre
                              ? formatMontantDevise(0, g.devise)
                              : formatMontantDevise(Math.abs(g.ecart), g.devise)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )
              ) : null}
            </div>
          ) : null}
          {canWrite ? (
            <div className="actions" style={{ marginBottom: "0.5rem" }}>
              <label style={{ flexDirection: "row", alignItems: "center", gap: "0.35rem" }}>
                Code
                <input
                  value={codeLettrage}
                  onChange={(e) => setCodeLettrage(e.target.value)}
                  style={{ width: "4rem" }}
                />
              </label>
              <button
                type="button"
                className="btn"
                disabled={selectedLignes.length === 0}
                onClick={() => lettrer(false)}
              >
                Lettrer ({selectedLignes.length})
              </button>
              <button
                type="button"
                className="btn secondary"
                disabled={selectedLignes.length === 0}
                onClick={() => lettrer(true)}
              >
                Délettrer
              </button>
            </div>
          ) : null}
          {canWrite && selectionEcart.some((g) => Math.abs(g.ecart) >= 0.005) ? (
            <div className="panel" style={{ marginBottom: "0.75rem" }}>
              <p style={{ marginTop: 0 }}>
                La sélection manuelle ne se compense pas entièrement.
              </p>
              {selectionEcart.map((g) => (
                <div key={`sel-${g.devise}`}>
                  <p>
                    {g.devise} : débit {formatMontantDevise(g.debit, g.devise)},
                    crédit {formatMontantDevise(g.credit, g.devise)}, écart{" "}
                    {formatMontantDevise(Math.abs(g.ecart), g.devise)}.
                  </p>
                  {g.ecritureEcart ? (
                    <button
                      type="button"
                      className="btn secondary"
                      onClick={() => enregistrerEcart(g)}
                    >
                      Proposer puis enregistrer l’écriture d’écart{" "}
                      {g.devise}
                    </button>
                  ) : (
                    <p className="muted">
                      Écart trop grand pour une écriture d’écart automatique.
                      Le lettrage manuel reste disponible.
                    </p>
                  )}
                </div>
              ))}
            </div>
          ) : null}
          <div className="actions no-print" style={{ marginBottom: "0.75rem" }}>
            <label>
              Mouvements
              <select
                value={filtreMouvements}
                onChange={(e) => {
                  setFiltreMouvements(e.target.value);
                  setSelectedLignes([]);
                }}
              >
                <option value="tous">Tous</option>
                <option value="ouvert">Non lettrés</option>
                <option value="lettre">Lettrés</option>
              </select>
            </label>
            <label>
              Rechercher
              <input
                type="search"
                value={recherche}
                onChange={(e) => {
                  setRecherche(e.target.value);
                  setSelectedLignes([]);
                }}
                placeholder="Pièce, libellé, n° ou compte"
              />
            </label>
            <BoutonImprimer label="Imprimer les mouvements" />
            <BoutonCsv
              label="Exporter les mouvements CSV"
              nomFichier="auxiliaire-mouvements.csv"
              entetes={[
                "date",
                "journal",
                "numero",
                "piece",
                "compte",
                "libelle",
                "debit",
                "credit",
                "devise",
                "lettrage",
              ]}
              lignes={triMouvements.lignesTriees.map((m) => [
                m.date_ecriture,
                journalLibelleAvecCode(m.journal_code),
                m.numero_ecriture,
                m.piece || "",
                m.compte_numero,
                m.libelle,
                m.debit,
                m.credit,
                normalizeDevise(m.devise),
                m.lettrage || "",
              ])}
            />
          </div>
          <table className="table">
            <thead>
              <tr>
                <th></th>
                <ThTri
                  cle="date"
                  tri={triMouvements.tri}
                  onTri={triMouvements.changerTri}
                >
                  Date
                </ThTri>
                <ThTri
                  cle="journal"
                  tri={triMouvements.tri}
                  onTri={triMouvements.changerTri}
                >
                  Jnl
                </ThTri>
                <ThTri
                  cle="numero"
                  tri={triMouvements.tri}
                  onTri={triMouvements.changerTri}
                >
                  N°
                </ThTri>
                <ThTri
                  cle="piece"
                  tri={triMouvements.tri}
                  onTri={triMouvements.changerTri}
                >
                  Pièce
                </ThTri>
                <ThTri
                  cle="compte"
                  tri={triMouvements.tri}
                  onTri={triMouvements.changerTri}
                >
                  Compte
                </ThTri>
                <ThTri
                  cle="libelle"
                  tri={triMouvements.tri}
                  onTri={triMouvements.changerTri}
                >
                  Libellé
                </ThTri>
                <ThTri
                  cle="debit"
                  tri={triMouvements.tri}
                  onTri={triMouvements.changerTri}
                  className="num"
                >
                  Débit
                </ThTri>
                <ThTri
                  cle="credit"
                  tri={triMouvements.tri}
                  onTri={triMouvements.changerTri}
                  className="num"
                >
                  Crédit
                </ThTri>
                <ThTri
                  cle="lettrage"
                  tri={triMouvements.tri}
                  onTri={triMouvements.changerTri}
                >
                  Lettrage
                </ThTri>
              </tr>
            </thead>
            <tbody>
              {triMouvements.lignesTriees.map((m) => (
                <tr key={m.ligne_id}>
                  <td>
                    <input
                      type="checkbox"
                      checked={selectedLignes.includes(m.ligne_id)}
                      onChange={() => toggleLigne(m.ligne_id)}
                    />
                  </td>
                  <td>{m.date_ecriture}</td>
                  <td>{journalLibelleAvecCode(m.journal_code)}</td>
                  <td>
                    <Link href={`/ecritures/${m.ecriture_id}`}>
                      {m.numero_ecriture}
                    </Link>
                  </td>
                  <td>{m.piece || "—"}</td>
                  <td>{m.compte_numero}</td>
                  <td>{m.libelle}</td>
                  <td className="num">
                    {formatMontantDevise(m.debit, normalizeDevise(m.devise))}
                  </td>
                  <td className="num">
                    {formatMontantDevise(m.credit, normalizeDevise(m.devise))}
                  </td>
                  <td>{afficherLettrage(m.lettrage)}</td>
                </tr>
              ))}
              {mouvementsAffiches.length === 0 ? (
                <tr>
                    <td colSpan={10} className="muted">
                    Aucun mouvement pour ce tiers.
                  </td>
                </tr>
              ) : null}
            </tbody>
            <tfoot>
              <tr>
                <th colSpan={7}>Totaux USD</th>
                <th className="num">{formatMontantDevise(totauxAux.debitUsd, "USD")}</th>
                <th className="num">{formatMontantDevise(totauxAux.creditUsd, "USD")}</th>
                <th className="num">
                  {formatMontantDevise(totauxAux.debitUsd - totauxAux.creditUsd, "USD")}
                </th>
              </tr>
              <tr>
                <th colSpan={7}>Totaux CDF</th>
                <th className="num">{formatMontantDevise(totauxAux.debitCdf, "CDF")}</th>
                <th className="num">{formatMontantDevise(totauxAux.creditCdf, "CDF")}</th>
                <th className="num">
                  {formatMontantDevise(totauxAux.debitCdf - totauxAux.creditCdf, "CDF")}
                </th>
              </tr>
            </tfoot>
          </table>
        </div>
      ) : (
        <div className="panel muted">
          Sélectionnez un tiers pour voir les mouvements et le lettrage.
        </div>
      )}
    </>
  );
}
