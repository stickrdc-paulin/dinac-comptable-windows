"use client";

import { useEffect, useMemo, useState } from "react";
import {
  formatMontantDevise,
  formatMoneyNumber,
  nombreMontantSaisi,
} from "@/lib/currency";
import {
  complementDernierBailleur,
  formatPourcentage,
  pourcentageDuTotal,
  totalRessourceProjet,
  type DevisePart,
  type LigneRessourceTotal,
} from "@/lib/bailleur-complement-regles";
import type { LienProjetBailleur } from "@/lib/projet-bailleurs-regles";
import { idsBailleursDuProjet } from "@/lib/projet-bailleurs-regles";

type AxeOption = {
  id: string;
  code: string;
  libelle: string;
  type_axe: "projet" | "fonds" | "bailleur";
};

type Part = {
  axe_projet_id: string;
  axe_bailleur_id: string;
  montant_usd: number;
  montant_cdf: number;
};

type Ligne = LigneRessourceTotal & {
  montant_previsionnel: number;
  montant_previsionnel_usd?: number;
};

function montantPart(part: Part | undefined, devise: DevisePart): number {
  if (!part) return 0;
  return devise === "USD" ? part.montant_usd : part.montant_cdf;
}

export function ComplementBailleursBudget({
  projets,
  bailleurs,
  liens,
  lignes,
  parts: partsInitiales,
  canWrite,
  exerciceCode,
  edition,
}: {
  projets: AxeOption[];
  bailleurs: AxeOption[];
  liens: LienProjetBailleur[];
  lignes: Ligne[];
  parts: Part[];
  canWrite: boolean;
  exerciceCode: string;
  edition?: { id: string; projetId: string; montantUsd: number; montantCdf: number } | null;
}) {
  const [projetId, setProjetId] = useState("");
  const [parts, setParts] = useState(partsInitiales);
  const [saisie, setSaisie] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState("");
  const [erreur, setErreur] = useState("");

  useEffect(() => {
    setParts(partsInitiales);
  }, [partsInitiales]);

  const bailleursProjet = useMemo(() => {
    const ids = new Set(idsBailleursDuProjet(liens, projetId));
    return bailleurs
      .filter((b) => ids.has(b.id))
      .slice()
      .sort((a, b) => a.code.localeCompare(b.code, "fr"));
  }, [bailleurs, liens, projetId]);

  const editionProjet =
    edition && edition.projetId === projetId ? edition : null;

  const dernier = bailleursProjet.length >= 2 ? bailleursProjet[bailleursProjet.length - 1] : null;
  const saufDernier = dernier ? bailleursProjet.slice(0, -1) : bailleursProjet;

  function cle(bailleurId: string, devise: DevisePart) {
    return `${bailleurId}:${devise}`;
  }

  function partDe(bailleurId: string): Part | undefined {
    return parts.find(
      (p) => p.axe_projet_id === projetId && p.axe_bailleur_id === bailleurId
    );
  }

  function valeurSaisie(bailleurId: string, devise: DevisePart): string {
    const key = cle(bailleurId, devise);
    if (saisie[key] != null) return saisie[key];
    return formatMoneyNumber(montantPart(partDe(bailleurId), devise));
  }

  function pretsPourReste(devise: DevisePart): boolean {
    if (!dernier) return false;
    const dejaEnregistre = parts.some((p) => p.axe_projet_id === projetId);
    return saufDernier.every((b) => saisie[cle(b.id, devise)] != null || dejaEnregistre);
  }

  function montantsSaufDernier(devise: DevisePart): number[] {
    return saufDernier.map((b) => nombreMontantSaisi(valeurSaisie(b.id, devise)));
  }

  async function enregistrer(devise: DevisePart) {
    if (!canWrite || !dernier || !pretsPourReste(devise)) return;
    const total = totalRessourceProjet(lignes, projetId, devise, editionProjet);
    const complement = complementDernierBailleur({
      nombreBailleurs: bailleursProjet.length,
      totalRessource: total,
      montantsSaufDernier: montantsSaufDernier(devise),
    });
    if (complement.statut !== "complete") return;
    const partsEnvoi = bailleursProjet.map((b) => {
      const actuel = partDe(b.id);
      const saisi = nombreMontantSaisi(valeurSaisie(b.id, devise));
      const montantDevise =
        b.id === dernier.id ? complement.montantDernier : saisi;
      return {
        bailleurId: b.id,
        montantUsd: devise === "USD" ? montantDevise : montantPart(actuel, "USD"),
        montantCdf: devise === "CDF" ? montantDevise : montantPart(actuel, "CDF"),
      };
    });
    setErreur("");
    try {
      const res = await fetch("/api/budget", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "parts_bailleurs",
          exercice: exerciceCode,
          projetId,
          parts: partsEnvoi,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErreur(data.erreur || "Les parts n’ont pas été enregistrées.");
        return;
      }
      if (Array.isArray(data.parts)) setParts(data.parts);
      setMsg("Montants enregistrés. Seul le dernier bailleur reçoit le reste. Les pourcentages restent un affichage.");
    } catch {
      setErreur("Erreur réseau.");
    }
  }

  function onSaisie(bailleurId: string, devise: DevisePart, brut: string) {
    if (dernier && bailleurId === dernier.id) return;
    setSaisie((prev) => ({ ...prev, [cle(bailleurId, devise)]: brut }));
    setMsg("");
  }

  function onBlur(devise: DevisePart) {
    void enregistrer(devise);
  }

  return (
    <div className="panel" data-testid="complement-bailleurs">
      <h2>Part des bailleurs</h2>
      <p className="page-sub">
        Pour un projet à plusieurs bailleurs, chaque bailleur sauf le dernier
        reçoit un montant saisi à la main. Son pourcentage s’affiche à côté.
        Seul le dernier bailleur reçoit le montant restant, pour que la somme
        fasse le total des lignes Ressource actives du projet, dans la même
        devise. USD et CDF restent séparés, sans conversion. Le montant
        enregistré reste un montant.
      </p>
      <label>
        Projet
        <select
          data-testid="complement-projet"
          value={projetId}
          onChange={(e) => {
            setProjetId(e.target.value);
            setSaisie({});
            setMsg("");
            setErreur("");
          }}
        >
          <option value="">— Choisir un projet —</option>
          {projets.map((p) => (
            <option key={p.id} value={p.id}>
              {p.code} — {p.libelle}
            </option>
          ))}
        </select>
      </label>

      {projetId && bailleursProjet.length < 2 ? (
        <p className="page-sub" data-testid="complement-pas-plusieurs">
          Ce projet a {bailleursProjet.length} bailleur
          {bailleursProjet.length > 1 ? "s" : ""}. Le reste du dernier bailleur
          s’applique à partir de deux bailleurs.
        </p>
      ) : null}

      {projetId && bailleursProjet.length >= 2
        ? (["USD", "CDF"] as DevisePart[]).map((devise) => {
            const total = totalRessourceProjet(
              lignes,
              projetId,
              devise,
              editionProjet
            );
            const pret = pretsPourReste(devise);
            const complement = complementDernierBailleur({
              nombreBailleurs: bailleursProjet.length,
              totalRessource: total,
              montantsSaufDernier: montantsSaufDernier(devise),
            });
            return (
              <div key={devise} style={{ marginTop: "0.75rem" }}>
                <h3>
                  {devise} · total Ressource{" "}
                  {formatMontantDevise(total, devise)}
                </h3>
                {total === 0 ? (
                  <p className="page-sub" data-testid={`complement-total-nul-${devise}`}>
                    Le total Ressource {devise} est encore{" "}
                    {formatMontantDevise(0, devise)}. Le reste et le
                    pourcentage ne sont pas calculés.
                  </p>
                ) : null}
                {pret && complement.statut === "depasse" ? (
                  <p
                    className="page-sub"
                    data-testid={`part-ecart-${devise}`}
                    style={{ color: "#8b2e2e" }}
                  >
                    La somme des bailleurs déjà saisis dépasse le total
                    Ressource de {formatMontantDevise(complement.ecart, devise)}.
                    Le dernier bailleur n’est pas mis à un montant négatif.
                  </p>
                ) : null}
                <div className="grid-form">
                  {bailleursProjet.map((b, index) => {
                    const estDernier = index === bailleursProjet.length - 1;
                    let montantMontre = nombreMontantSaisi(valeurSaisie(b.id, devise));
                    let brut = valeurSaisie(b.id, devise);
                    if (estDernier && pret && complement.statut === "complete") {
                      montantMontre = complement.montantDernier;
                      brut = formatMoneyNumber(complement.montantDernier);
                    }
                    const pct =
                      total === 0
                        ? null
                        : pourcentageDuTotal(montantMontre, total);
                    return (
                      <label key={b.id}>
                        {b.code} — {b.libelle}
                        {estDernier ? " · dernier bailleur" : ""}
                        <input
                          data-testid={`part-${b.code}-${devise}`}
                          inputMode="decimal"
                          disabled={!canWrite || estDernier}
                          readOnly={estDernier}
                          value={brut}
                          onChange={(e) =>
                            onSaisie(b.id, devise, e.target.value)
                          }
                          onBlur={() => onBlur(devise)}
                        />
                        <span className="page-sub" data-testid={`part-affiche-${b.code}-${devise}`}>
                          {formatMontantDevise(montantMontre, devise)}
                          {pct != null && (!estDernier || (pret && complement.statut === "complete"))
                            ? ` · ${formatPourcentage(pct)}`
                            : ""}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>
            );
          })
        : null}
      {msg ? <p className="page-sub">{msg}</p> : null}
      {erreur ? <p style={{ color: "#8b2e2e" }}>{erreur}</p> : null}
    </div>
  );
}
