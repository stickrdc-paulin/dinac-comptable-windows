/** Règles pures : un projet n’est opérationnel qu’avec au moins un bailleur. */

export type LienProjetBailleur = {
  axe_projet_id: string;
  axe_bailleur_id: string;
};

export function idsBailleursDuProjet(
  liens: LienProjetBailleur[],
  projetId: string | null | undefined
): string[] {
  const id = String(projetId || "").trim();
  if (!id) return [];
  return [
    ...new Set(
      liens
        .filter((l) => l.axe_projet_id === id)
        .map((l) => String(l.axe_bailleur_id || "").trim())
        .filter(Boolean)
    ),
  ];
}

export function projetAUnBailleur(
  liens: LienProjetBailleur[],
  projetId: string | null | undefined
): boolean {
  return idsBailleursDuProjet(liens, projetId).length > 0;
}

export function bailleurAppartientAuProjet(
  liens: LienProjetBailleur[],
  projetId: string | null | undefined,
  bailleurId: string | null | undefined
): boolean {
  const bailleur = String(bailleurId || "").trim();
  if (!bailleur) return false;
  return idsBailleursDuProjet(liens, projetId).includes(bailleur);
}

export function projetsOperationnels<T extends { id: string }>(
  projets: T[],
  liens: LienProjetBailleur[]
): T[] {
  return projets.filter((p) => projetAUnBailleur(liens, p.id));
}

export function bailleursProposesPourProjet<T extends { id: string }>(
  bailleurs: T[],
  liens: LienProjetBailleur[],
  projetId: string | null | undefined
): T[] {
  const ids = new Set(idsBailleursDuProjet(liens, projetId));
  if (!ids.size) return [];
  return bailleurs.filter((b) => ids.has(b.id));
}

/** Un seul bailleur du projet s’ouvre déjà choisi. Plusieurs : aucun prérempli. */
export function idBailleurSiUniqueProjet(
  bailleurs: { id: string }[]
): string {
  return bailleurs.length === 1 ? String(bailleurs[0]?.id || "") : "";
}

export function messageProjetSansBailleur() {
  return "Ce projet n’a aucun bailleur. Un projet sans bailleur n’est pas opérationnel : aucune écriture n’y est acceptée.";
}

export function messageBailleurRequis() {
  return "Le bailleur du projet est obligatoire sur chaque écriture.";
}

export function messageBailleurHorsProjet() {
  return "Ce bailleur n’est pas rattaché au projet choisi.";
}
