"use client";

import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { beginSubmit, endSubmit } from "@/lib/submit-guard";
import { libelleDevisesCompte } from "@/lib/compte-hierarchie";
import { formatCsvMontant, formatMontantDevise } from "@/lib/currency";
import {
  comptePasseFiltreListe,
  lettrableCompte,
  natureCompte,
  reportCompte,
  trouverCompteAtteindre,
  compteVoisinFiche,
  typeListeCompte,
  type FiltreListePlan,
} from "@/lib/plan-compte";
import { ThTri, useTriTableau } from "@/components/TriTableau";
import { BoutonImprimer } from "@/components/BoutonImprimer";
import { BoutonCsv } from "@/components/BoutonCsv";

type Compte = {
  id: string;
  numero: string;
  libelle: string;
  classe: number;
  type_compte: string;
  sens_solde: string;
  actif: boolean;
  referentiel?: string;
  autorise_saisie?: boolean;
  devise?: string | null;
  parent_id?: string | null;
  officiel?: boolean;
};

type SoldeCompte = {
  compteId: string;
  soldeCdf: number;
  soldeUsd: number;
};

type EditDraft = {
  numero: string;
  libelle: string;
  classe: string;
  type_compte: string;
  sens_solde: string;
  devise: string;
};

export function PlanComptableClient({
  initial,
  canWrite,
}: {
  initial: Compte[];
  canWrite: boolean;
}) {
  const router = useRouter();
  const [comptes, setComptes] = useState<Compte[]>(initial);
  const [numeroDraft, setNumeroDraft] = useState("");
  const [libelleDraft, setLibelleDraft] = useState("");
  const [classeDraft, setClasseDraft] = useState("6");
  const [typeDraft, setTypeDraft] = useState("charge");
  const [sensDraft, setSensDraft] = useState("debiteur");
  const [erreur, setErreur] = useState("");
  const [ok, setOk] = useState("");
  const [busy, setBusy] = useState(false);
  const submitLock = useRef(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<EditDraft | null>(null);
  const [editBusy, setEditBusy] = useState(false);
  const editLock = useRef(false);
  const [delBusyId, setDelBusyId] = useState<string | null>(null);
  const delLock = useRef(false);
  const [filtrePlan, setFiltrePlan] = useState("");
  const [filtreClasse, setFiltreClasse] = useState("");
  const [filtreListe, setFiltreListe] = useState<FiltreListePlan>("tous");
  const [atteindreDraft, setAtteindreDraft] = useState("");
  const [ficheId, setFicheId] = useState<string | null>(null);
  const [soldes, setSoldes] = useState<Record<string, SoldeCompte>>({});

  useEffect(() => {
    setComptes(initial);
  }, [initial]);

  useEffect(() => {
    let actif = true;
    void fetch("/api/comptes/soldes", {
      credentials: "include",
      headers: { Accept: "application/json" },
    })
      .then((res) => (res.ok ? res.json() : { soldes: [] }))
      .then((data: { soldes?: SoldeCompte[] }) => {
        if (!actif) return;
        const next: Record<string, SoldeCompte> = {};
        for (const s of data.soldes || []) next[s.compteId] = s;
        setSoldes(next);
      })
      .catch(() => {
        if (actif) setSoldes({});
      });
    return () => {
      actif = false;
    };
  }, []);

  const comptesAffiches = useMemo(() => {
    const byParent = new Map<string, Compte[]>();
    for (const c of comptes) {
      if (c.parent_id) {
        const list = byParent.get(c.parent_id) || [];
        list.push(c);
        byParent.set(c.parent_id, list);
      }
    }
    const roots = comptes
      .filter((c) => !c.parent_id)
      .sort((a, b) => a.numero.localeCompare(b.numero, "fr"));
    const out: { compte: Compte; niveau: number }[] = [];
    for (const r of roots) {
      out.push({ compte: r, niveau: 0 });
      const kids = (byParent.get(r.id) || []).sort((a, b) =>
        a.numero.localeCompare(b.numero, "fr")
      );
      for (const k of kids) out.push({ compte: k, niveau: 1 });
    }
    // Orphelins (parent manquant)
    for (const c of comptes) {
      if (c.parent_id && !comptes.some((p) => p.id === c.parent_id)) {
        out.push({ compte: c, niveau: 0 });
      }
    }
    return out;
  }, [comptes]);
  const comptesFiltres = useMemo(() => {
    const q = filtrePlan.trim().toLowerCase();
    const classe = filtreClasse.trim();
    return comptesAffiches.filter((row) => {
      if (classe && String(row.compte.classe) !== classe) return false;
      if (!comptePasseFiltreListe(row.compte.actif, filtreListe)) return false;
      if (!q) return true;
      return (
        row.compte.numero.toLowerCase().includes(q) ||
        row.compte.libelle.toLowerCase().includes(q)
      );
    });
  }, [comptesAffiches, filtrePlan, filtreClasse, filtreListe]);
  const fiche = comptes.find((c) => c.id === ficheId) || null;
  function atteindreCompte() {
    const trouve = trouverCompteAtteindre(comptes, atteindreDraft);
    if (!trouve) {
      setErreur("Aucun compte de ce nom ni de ce numéro.");
      setFicheId(null);
      return;
    }
    setErreur("");
    setFicheId(trouve.id);
  }
  const triPlan = useTriTableau(
    comptesFiltres,
    (row, cle) => {
      const c = row.compte;
      switch (cle) {
        case "numero":
          return c.numero;
        case "libelle":
          return c.libelle;
        case "classe":
          return c.classe;
        case "liste":
          return typeListeCompte(c.autorise_saisie);
        case "type":
          return c.type_compte;
        case "ref":
          return c.referentiel || "";
        case "sens":
          return c.sens_solde;
        case "devise":
          return libelleDevisesCompte(c);
        case "saisie":
          return c.autorise_saisie !== false;
        case "actif":
          return c.actif;
        case "report":
          return reportCompte(c.classe);
        case "lettrable":
          return lettrableCompte(c.classe);
        case "nature":
          return natureCompte(c.numero, c.classe, c.type_compte);
        case "soldeCdf":
          return soldes[c.id]?.soldeCdf || 0;
        case "soldeUsd":
          return soldes[c.id]?.soldeUsd || 0;
        default:
          return "";
      }
    },
    { classe: "nombre", soldeCdf: "nombre", soldeUsd: "nombre" }
  );
  const fichesListe = triPlan.lignesTriees.map((row) => row.compte);
  function ouvrirFicheVoisine(sens: "precedent" | "suivant") {
    if (!ficheId) return;
    const voisin = compteVoisinFiche(fichesListe, ficheId, sens);
    if (!voisin) return;
    setFicheId(voisin.id);
    setAtteindreDraft(voisin.numero);
  }

  function soldeAffiche(compteId: string, devise: "CDF" | "USD") {
    const s = soldes[compteId];
    if (!s) return "—";
    return formatMontantDevise(devise === "USD" ? s.soldeUsd : s.soldeCdf, devise);
  }

  function findDoublon(numero: string, exceptId?: string | null) {
    const n = numero.trim();
    if (!n) return null;
    return (
      comptes.find(
        (c) =>
          c.id !== exceptId &&
          c.numero.trim().toLowerCase() === n.toLowerCase()
      ) || null
    );
  }

  function viderFormulaire() {
    setNumeroDraft("");
    setLibelleDraft("");
    setClasseDraft("6");
    setTypeDraft("charge");
    setSensDraft("debiteur");
  }

  function ouvrirEdit(c: Compte) {
    setEditId(c.id);
    setEditDraft({
      numero: c.numero,
      libelle: c.libelle,
      classe: String(c.classe),
      type_compte: c.type_compte,
      sens_solde: c.sens_solde,
      devise:
        c.devise == null || c.devise === ""
          ? "MULTI"
          : c.devise === "USD"
            ? "USD"
            : "CDF",
    });
    setErreur("");
    setOk("");
  }

  const doublon = findDoublon(numeroDraft);
  const alerteDoublon = doublon
    ? `Numéro de compte déjà utilisé${
        doublon.libelle ? ` — ${doublon.libelle}` : ""
      }.`
    : "";

  async function creer(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!beginSubmit(submitLock)) return;
    setErreur("");
    setOk("");
    const payload: Record<string, unknown> = {
      numero: numeroDraft.trim(),
      libelle: libelleDraft.trim(),
      classe: Number(classeDraft),
      type_compte: typeDraft,
      sens_solde: sensDraft,
    };
    payload.devise = null;
    if (!payload.numero || !payload.libelle) {
      setErreur("Numéro et libellé sont obligatoires.");
      endSubmit(submitLock);
      return;
    }
    const existant = findDoublon(String(payload.numero));
    if (existant) {
      setErreur(
        `Numéro de compte déjà utilisé${
          existant.libelle ? ` — ${existant.libelle}` : ""
        }.`
      );
      endSubmit(submitLock);
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/comptes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErreur(data.erreur || "Création impossible.");
        return;
      }
      const compte = data.compte as Compte | undefined;
      if (compte?.id) {
        setComptes((prev) =>
          [...prev.filter((c) => c.id !== compte.id), compte].sort((a, b) =>
            a.numero.localeCompare(b.numero, "fr")
          )
        );
      }
      setOk(
        `Compte ${payload.numero} « ${payload.libelle} » ajouté (USD + CDF).`
      );
      viderFormulaire();
      router.refresh();
    } catch (err) {
      setErreur(
        err instanceof Error ? err.message : "Création impossible (réseau)."
      );
    } finally {
      endSubmit(submitLock, setBusy);
    }
  }

  async function sauverEdit(id: string) {
    if (!editDraft || !beginSubmit(editLock)) return;
    setErreur("");
    setOk("");
    const payload = {
      numero: editDraft.numero.trim(),
      libelle: editDraft.libelle.trim(),
      classe: Number(editDraft.classe),
      type_compte: editDraft.type_compte,
      sens_solde: editDraft.sens_solde,
      devise: null,
      actif: true,
    };
    if (!payload.numero || !payload.libelle) {
      setErreur("Numéro et libellé sont obligatoires.");
      endSubmit(editLock);
      return;
    }
    const existant = findDoublon(payload.numero, id);
    if (existant) {
      setErreur(
        `Numéro de compte déjà utilisé${
          existant.libelle ? ` — ${existant.libelle}` : ""
        }.`
      );
      endSubmit(editLock);
      return;
    }
    setEditBusy(true);
    try {
      const res = await fetch(`/api/comptes/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErreur(data.erreur || "Modification impossible.");
        return;
      }
      const compte = data.compte as Compte | undefined;
      setComptes((prev) =>
        prev
          .map((c) => (c.id === id ? { ...c, ...(compte || payload) } : c))
          .sort((a, b) => a.numero.localeCompare(b.numero, "fr"))
      );
      setEditId(null);
      setEditDraft(null);
      setOk(
        `Compte ${payload.numero} enregistré (USD + CDF).`
      );
      router.refresh();
    } catch (err) {
      setErreur(
        err instanceof Error ? err.message : "Modification impossible (réseau)."
      );
    } finally {
      endSubmit(editLock, setEditBusy);
    }
  }

  async function supprimer(id: string) {
    if (delLock.current) return;
    if (!confirm("Supprimer ou désactiver ce compte ?")) return;
    if (!beginSubmit(delLock)) return;
    setErreur("");
    setOk("");
    setDelBusyId(id);
    try {
      const res = await fetch(`/api/comptes/${id}`, { method: "DELETE" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErreur(data.erreur || "Suppression impossible.");
        return;
      }
      setComptes((prev) =>
        prev.map((c) => (c.id === id ? { ...c, actif: false } : c))
      );
      setOk("Compte désactivé.");
      router.refresh();
    } catch (err) {
      setErreur(
        err instanceof Error ? err.message : "Suppression impossible (réseau)."
      );
    } finally {
      delLock.current = false;
      setDelBusyId(null);
    }
  }

  return (
    <>
      {canWrite ? (
        <form className="panel" onSubmit={creer}>
          <h2 style={{ marginTop: 0, fontSize: "1.05rem" }}>Nouveau compte</h2>
          <p className="muted" style={{ marginTop: 0 }}>
            Un compte porte les dollars et les francs. La devise de la
            ligne décide. Un compte nouveau prolonge un compte officiel, sans
            séparer les devises. La conversion se fait seulement sur la
            banque, la caisse ou le mobile money. Le libellé officiel et le
            numéro restent ceux du plan.
          </p>
          <div className="grid-form">
            <label>
              Numéro
              <input
                name="numero"
                required
                placeholder="ex. 521000"
                value={numeroDraft}
                aria-invalid={!!doublon}
                onChange={(e) => {
                  setNumeroDraft(e.target.value);
                  setErreur("");
                  setOk("");
                }}
              />
            </label>
            <label>
              Libellé
              <input
                name="libelle"
                required
                value={libelleDraft}
                onChange={(e) => {
                  setLibelleDraft(e.target.value);
                  setOk("");
                }}
              />
            </label>
            <label>
              Classe
              <select
                name="classe"
                value={classeDraft}
                onChange={(e) => setClasseDraft(e.target.value)}
              >
                {[1, 2, 3, 4, 5, 6, 7, 8].map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Type
              <select
                name="type_compte"
                value={typeDraft}
                onChange={(e) => setTypeDraft(e.target.value)}
              >
                <option value="actif">Actif</option>
                <option value="passif">Passif</option>
                <option value="charge">Charge</option>
                <option value="produit">Produit</option>
                <option value="hors_bilan">Hors bilan</option>
              </select>
            </label>
            <label>
              Sens solde
              <select
                name="sens_solde"
                value={sensDraft}
                onChange={(e) => setSensDraft(e.target.value)}
              >
                <option value="debiteur">Débiteur</option>
                <option value="crediteur">Créditeur</option>
              </select>
            </label>
            <label>
              Soldes
              <input
                readOnly
                value="USD + CDF sur ce numéro (pas de sous-compte)"
              />
            </label>
          </div>
          {alerteDoublon ? <p className="error">{alerteDoublon}</p> : null}
          {ok ? <p className="okmsg">{ok}</p> : null}
          {erreur ? <p className="error">{erreur}</p> : null}
          <button
            className="btn"
            type="submit"
            disabled={
              busy ||
              !!doublon ||
              !numeroDraft.trim() ||
              !libelleDraft.trim()
            }
          >
            {busy ? "Ajout…" : "Ajouter"}
          </button>
        </form>
      ) : (
        <div className="panel muted">
          Lecture seule — création réservée Ordonnateur / Validateur.
        </div>
      )}

      <div className="panel">
        <div className="actions no-print" style={{ marginBottom: "0.75rem" }}>
          <label>
            Filtrer
            <input
              type="search"
              value={filtrePlan}
              onChange={(e) => setFiltrePlan(e.target.value)}
              placeholder="Nom ou numéro"
            />
          </label>
          <label>
            Classe
            <select
              value={filtreClasse}
              onChange={(e) => setFiltreClasse(e.target.value)}
            >
              <option value="">Toutes</option>
              {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                <option key={n} value={String(n)}>
                  {n}
                </option>
              ))}
            </select>
          </label>
          <label>
            Liste
            <select
              data-testid="filtre-liste-plan"
              value={filtreListe}
              onChange={(e) => {
                const v = e.target.value;
                if (v === "actifs" || v === "sommeil" || v === "tous") {
                  setFiltreListe(v);
                }
              }}
            >
              <option value="tous">Tous les comptes</option>
              <option value="actifs">Comptes actifs</option>
              <option value="sommeil">Comptes mis en sommeil</option>
            </select>
          </label>
          <label>
            Atteindre un compte
            <input
              data-testid="atteindre-compte"
              value={atteindreDraft}
              onChange={(e) => setAtteindreDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  atteindreCompte();
                }
              }}
              placeholder="Nom ou numéro, ex. Banques locales"
              autoComplete="off"
            />
          </label>
          <button
            type="button"
            className="btn secondary"
            data-testid="btn-atteindre-compte"
            onClick={() => atteindreCompte()}
          >
            Atteindre
          </button>
          <BoutonImprimer label="Imprimer le plan" />
          <BoutonCsv
            label="Exporter le plan CSV"
            nomFichier="plan-comptable.csv"
            entetes={[
              "numero",
              "libelle",
              "liste",
              "classe",
              "type",
              "nature",
              "sens",
              "devise",
              "saisie",
              "actif",
              "report",
              "lettrable",
              "solde_cdf",
              "solde_usd",
            ]}
            lignes={triPlan.lignesTriees.map((row) => [
              row.compte.numero,
              row.compte.libelle,
              typeListeCompte(row.compte.autorise_saisie),
              row.compte.classe,
              row.compte.type_compte,
              natureCompte(
                row.compte.numero,
                row.compte.classe,
                row.compte.type_compte
              ),
              row.compte.sens_solde,
              libelleDevisesCompte(row.compte),
              row.compte.autorise_saisie === false ? "Non" : "Oui",
              row.compte.actif ? "Oui" : "Non",
              reportCompte(row.compte.classe),
              lettrableCompte(row.compte.classe),
              formatCsvMontant(soldes[row.compte.id]?.soldeCdf ?? 0),
              formatCsvMontant(soldes[row.compte.id]?.soldeUsd ?? 0),
            ])}
          />
        </div>
        {fiche ? (
          <div className="panel fiche-compte" data-testid="fiche-compte">
            <h2>Fiche du compte</h2>
            <p>
              <strong>
                {fiche.numero} — {fiche.libelle}
              </strong>
            </p>
            <p>
              {typeListeCompte(fiche.autorise_saisie)} · Nature{" "}
              {natureCompte(fiche.numero, fiche.classe, fiche.type_compte)} ·
              Classe {fiche.classe} ·{" "}
              {fiche.actif ? "Compte actif" : "Compte mis en sommeil"}
            </p>
            <p>
              Solde {soldeAffiche(fiche.id, "USD")} · {soldeAffiche(fiche.id, "CDF")}
            </p>
            <p className="actions">
              <button
                type="button"
                className="btn secondary"
                data-testid="fiche-precedent"
                disabled={!compteVoisinFiche(fichesListe, fiche.id, "precedent")}
                onClick={() => ouvrirFicheVoisine("precedent")}
              >
                Compte précédent
              </button>
              <button
                type="button"
                className="btn secondary"
                data-testid="fiche-suivant"
                disabled={!compteVoisinFiche(fichesListe, fiche.id, "suivant")}
                onClick={() => ouvrirFicheVoisine("suivant")}
              >
                Compte suivant
              </button>
              <Link
                className="btn secondary"
                href={`/grand-livre?compteId=${fiche.id}`}
              >
                Interroger
              </Link>
              <button
                type="button"
                className="btn secondary"
                onClick={() => setFicheId(null)}
              >
                Fermer la fiche
              </button>
            </p>
          </div>
        ) : null}
        <table className="table">
          <thead>
            <tr>
              <ThTri cle="liste" tri={triPlan.tri} onTri={triPlan.changerTri}>
                Type
              </ThTri>
              <ThTri cle="numero" tri={triPlan.tri} onTri={triPlan.changerTri}>
                Numéro
              </ThTri>
              <ThTri cle="libelle" tri={triPlan.tri} onTri={triPlan.changerTri}>
                Libellé
              </ThTri>
              <ThTri cle="classe" tri={triPlan.tri} onTri={triPlan.changerTri}>
                Classe
              </ThTri>
              <ThTri cle="type" tri={triPlan.tri} onTri={triPlan.changerTri}>
                Catégorie
              </ThTri>
              <ThTri cle="nature" tri={triPlan.tri} onTri={triPlan.changerTri}>
                Nature
              </ThTri>
              <ThTri cle="ref" tri={triPlan.tri} onTri={triPlan.changerTri}>
                Réf.
              </ThTri>
              <ThTri cle="sens" tri={triPlan.tri} onTri={triPlan.changerTri}>
                Sens
              </ThTri>
              <ThTri cle="devise" tri={triPlan.tri} onTri={triPlan.changerTri}>
                Devise
              </ThTri>
              <ThTri cle="saisie" tri={triPlan.tri} onTri={triPlan.changerTri}>
                Saisie
              </ThTri>
              <ThTri cle="actif" tri={triPlan.tri} onTri={triPlan.changerTri}>
                Actif
              </ThTri>
              <ThTri cle="report" tri={triPlan.tri} onTri={triPlan.changerTri}>
                Report
              </ThTri>
              <ThTri cle="lettrable" tri={triPlan.tri} onTri={triPlan.changerTri}>
                Lettrable
              </ThTri>
              <ThTri
                cle="soldeUsd"
                tri={triPlan.tri}
                onTri={triPlan.changerTri}
                className="num"
              >
                Solde USD
              </ThTri>
              <ThTri
                cle="soldeCdf"
                tri={triPlan.tri}
                onTri={triPlan.changerTri}
                className="num"
              >
                Solde CDF
              </ThTri>
              <th>Interroger</th>
              {canWrite ? <th>Actions</th> : null}
            </tr>
          </thead>
          <tbody>
            {triPlan.lignesTriees.map(({ compte: c, niveau }) => (
              <tr key={c.id}>
                {editId === c.id && editDraft ? (
                  <>
                    <td>{typeListeCompte(c.autorise_saisie)}</td>
                    <td>
                      <input
                        value={editDraft.numero}
                        onChange={(e) =>
                          setEditDraft({ ...editDraft, numero: e.target.value })
                        }
                        aria-label="Numéro du compte"
                      />
                    </td>
                    <td>
                      <input
                        value={editDraft.libelle}
                        onChange={(e) =>
                          setEditDraft({
                            ...editDraft,
                            libelle: e.target.value,
                          })
                        }
                        aria-label="Libellé du compte"
                      />
                    </td>
                    <td>
                      <select
                        value={editDraft.classe}
                        onChange={(e) =>
                          setEditDraft({
                            ...editDraft,
                            classe: e.target.value,
                          })
                        }
                        aria-label="Classe"
                      >
                        {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                          <option key={n} value={n}>
                            {n}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>
                      <select
                        value={editDraft.type_compte}
                        onChange={(e) =>
                          setEditDraft({
                            ...editDraft,
                            type_compte: e.target.value,
                          })
                        }
                        aria-label="Type"
                      >
                        <option value="actif">Actif</option>
                        <option value="passif">Passif</option>
                        <option value="charge">Charge</option>
                        <option value="produit">Produit</option>
                        <option value="hors_bilan">Hors bilan</option>
                      </select>
                    </td>
                    <td>
                      {natureCompte(c.numero, c.classe, c.type_compte)}
                    </td>
                    <td>{c.referentiel || "SYCEBNL"}</td>
                    <td>
                      <select
                        value={editDraft.sens_solde}
                        onChange={(e) =>
                          setEditDraft({
                            ...editDraft,
                            sens_solde: e.target.value,
                          })
                        }
                        aria-label="Sens solde"
                      >
                        <option value="debiteur">Débiteur</option>
                        <option value="crediteur">Créditeur</option>
                      </select>
                    </td>
                    <td>
                      {c.autorise_saisie === false
                        ? "Regroupement"
                        : "USD + CDF"}
                    </td>
                    <td>{c.autorise_saisie === false ? "Non" : "Oui"}</td>
                    <td>{c.actif ? "Oui" : "Non"}</td>
                    <td>{reportCompte(c.classe)}</td>
                    <td>{lettrableCompte(c.classe)}</td>
                    <td className="num">{soldeAffiche(c.id, "USD")}</td>
                    <td className="num">{soldeAffiche(c.id, "CDF")}</td>
                    <td>
                      <Link
                        className="btn secondary"
                        href={`/grand-livre?compteId=${c.id}`}
                      >
                        Interroger
                      </Link>
                    </td>
                    <td>
                      <div className="actions">
                        <button
                          type="button"
                          className="btn"
                          disabled={editBusy}
                          onClick={() => sauverEdit(c.id)}
                        >
                          {editBusy ? "Enregistrement…" : "Enregistrer"}
                        </button>
                        <button
                          type="button"
                          className="btn secondary"
                          disabled={editBusy}
                          onClick={() => {
                            setEditId(null);
                            setEditDraft(null);
                          }}
                        >
                          Annuler
                        </button>
                      </div>
                    </td>
                  </>
                ) : (
                  <>
                    <td>{typeListeCompte(c.autorise_saisie)}</td>
                    <td
                      style={
                        niveau > 0
                          ? { paddingLeft: `${1 + niveau * 1.25}rem` }
                          : undefined
                      }
                    >
                      <button
                        type="button"
                        className="btn secondary"
                        data-testid={`ouvrir-fiche-${c.numero}`}
                        onClick={() => setFicheId(c.id)}
                      >
                        {niveau > 0 ? "↳ " : ""}
                        {c.numero}
                      </button>
                    </td>
                    <td>{c.libelle}</td>
                    <td>{c.classe}</td>
                    <td>{c.type_compte}</td>
                    <td>{natureCompte(c.numero, c.classe, c.type_compte)}</td>
                    <td>{c.referentiel || "SYCEBNL"}</td>
                    <td>{c.sens_solde}</td>
                    <td>{libelleDevisesCompte(c)}</td>
                    <td>{c.autorise_saisie === false ? "Non" : "Oui"}</td>
                    <td>{c.actif ? "Oui" : "Non"}</td>
                    <td>{reportCompte(c.classe)}</td>
                    <td>{lettrableCompte(c.classe)}</td>
                    <td className="num">{soldeAffiche(c.id, "USD")}</td>
                    <td className="num">{soldeAffiche(c.id, "CDF")}</td>
                    <td>
                      <Link
                        className="btn secondary"
                        href={`/grand-livre?compteId=${c.id}`}
                      >
                        Interroger
                      </Link>
                    </td>
                    {canWrite ? (
                      <td>
                        {c.officiel ? (
                          <span className="muted">Compte officiel</span>
                        ) : (
                          <div className="actions">
                            <button
                              type="button"
                              className="btn secondary"
                              disabled={delBusyId === c.id}
                              onClick={() => ouvrirEdit(c)}
                            >
                              Modifier
                            </button>
                            <button
                              type="button"
                              className="btn danger"
                              disabled={delBusyId === c.id}
                              onClick={() => supprimer(c.id)}
                            >
                              {delBusyId === c.id ? "Suppression…" : "Supprimer"}
                            </button>
                          </div>
                        )}
                      </td>
                    ) : null}
                  </>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
