/** Gestes du plan comptable : nature, report, lettrage. Référentiel SYCEBNL. */

export type FiltreListePlan = "tous" | "actifs" | "sommeil";

export function reportCompte(classe: number) {
  return classe >= 1 && classe <= 5 ? "Oui" : "Non";
}

export function lettrableCompte(classe: number) {
  return classe === 4 ? "Oui" : "Non";
}

/** Sage 100 : Détail si le compte se saisit, Total s’il regroupe. */
export function typeListeCompte(autoriseSaisie?: boolean) {
  return autoriseSaisie === false ? "Total" : "Détail";
}

export function compteEstActif(actif?: boolean) {
  return actif !== false;
}

export function comptePasseFiltreListe(
  actif: boolean | undefined,
  filtre: FiltreListePlan
) {
  switch (filtre) {
    case "tous":
      return true;
    case "actifs":
      return compteEstActif(actif);
    case "sommeil":
      return !compteEstActif(actif);
    default: {
      const _never: never = filtre;
      return _never;
    }
  }
}

export function trouverCompteAtteindre<
  T extends { numero: string; libelle?: string },
>(comptes: T[], saisie: string): T | null {
  const q = saisie.trim();
  if (!q) return null;
  const exact = comptes.find((c) => c.numero === q);
  if (exact) return exact;
  const forme = q.match(/^(.*) — (\S+)$/);
  if (forme) {
    const parFin = comptes.find((c) => c.numero === forme[2]);
    if (parFin) return parFin;
    const parDebut = comptes.find((c) => c.numero === forme[1]);
    if (parDebut) return parDebut;
  }
  const qn = q.toLowerCase();
  const parLibelle = comptes.filter(
    (c) => String(c.libelle || "").trim().toLowerCase() === qn
  );
  if (parLibelle.length === 1) return parLibelle[0];
  const prefixe = comptes.find((c) => c.numero.startsWith(q));
  if (prefixe) return prefixe;
  const inclus = comptes.filter((c) =>
    String(c.libelle || "")
      .toLowerCase()
      .includes(qn)
  );
  return inclus[0] || null;
}

export type SensFichePlan = "precedent" | "suivant";

/** Sage 100 : fiche précédent / suivant dans la liste affichée. */
export function compteVoisinFiche<T extends { id: string }>(
  comptes: T[],
  ficheId: string,
  sens: SensFichePlan
): T | null {
  const i = comptes.findIndex((c) => c.id === ficheId);
  if (i < 0) return null;
  switch (sens) {
    case "precedent":
      return i > 0 ? comptes[i - 1] : null;
    case "suivant":
      return i < comptes.length - 1 ? comptes[i + 1] : null;
    default: {
      const _never: never = sens;
      return _never;
    }
  }
}

export function natureCompte(numero: string, classe: number, typeCompte?: string) {
  const n = String(numero || "").replace(/\D/g, "");
  if (n.startsWith("40") || n.startsWith("481")) return "Fournisseur";
  if (n.startsWith("41")) return "Client";
  if (n.startsWith("42")) return "Personnel";
  if (n.startsWith("52") || n.startsWith("53") || n.startsWith("54")) return "Banque";
  if (n.startsWith("55")) return "Mobile money";
  if (n.startsWith("57")) return "Caisse";
  if (classe === 6) return "Charge";
  if (classe === 7) return "Produit";
  if (classe === 1) return "Ressources";
  if (classe === 2) return "Immobilisation";
  if (classe === 4) return "Tiers";
  if (classe === 5) return "Trésorerie";
  const t = String(typeCompte || "").toLowerCase();
  if (t === "charge") return "Charge";
  if (t === "produit") return "Produit";
  if (t === "actif") return "Actif";
  if (t === "passif") return "Passif";
  return "Général";
}
