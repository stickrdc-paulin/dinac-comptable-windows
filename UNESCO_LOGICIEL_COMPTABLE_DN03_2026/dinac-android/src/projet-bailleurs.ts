/** Règles bailleur / projet, alignées sur le web. */

export type LienProjetBailleur = {
  axe_projet_id: string;
  axe_bailleur_id: string;
};

export type AxeLite = {
  id: string;
  code: string;
  libelle: string;
  type_axe: string;
  actif?: boolean;
};

export function liensConnus(raw: unknown): LienProjetBailleur[] | null {
  if (!Array.isArray(raw)) return null;
  return raw
    .map((row) => {
      const lien = row as { axe_projet_id?: string; axe_bailleur_id?: string };
      return {
        axe_projet_id: String(lien?.axe_projet_id || "").trim(),
        axe_bailleur_id: String(lien?.axe_bailleur_id || "").trim(),
      };
    })
    .filter((lien) => lien.axe_projet_id && lien.axe_bailleur_id);
}

export function idsBailleursDuProjet(
  liens: LienProjetBailleur[],
  projetId: string
): string[] {
  const id = String(projetId || "").trim();
  if (!id) return [];
  return [
    ...new Set(
      liens
        .filter((lien) => lien.axe_projet_id === id)
        .map((lien) => lien.axe_bailleur_id)
    ),
  ];
}

export function projetsPourSaisie(
  axes: AxeLite[],
  liens: LienProjetBailleur[] | null
): AxeLite[] {
  const projets = axes.filter(
    (axe) => axe.type_axe === "projet" && axe.actif !== false
  );
  if (!liens) return projets;
  const bailleursActifs = new Set(
    axes
      .filter((axe) => axe.type_axe === "bailleur" && axe.actif !== false)
      .map((axe) => axe.id)
  );
  return projets.filter((projet) =>
    idsBailleursDuProjet(liens, projet.id).some((id) => bailleursActifs.has(id))
  );
}

export function bailleursPourProjet(
  axes: AxeLite[],
  liens: LienProjetBailleur[] | null,
  projetId: string
): AxeLite[] {
  const bailleurs = axes.filter(
    (axe) => axe.type_axe === "bailleur" && axe.actif !== false
  );
  if (!projetId) return [];
  if (!liens) return bailleurs;
  const ids = new Set(idsBailleursDuProjet(liens, projetId));
  return bailleurs.filter((bailleur) => ids.has(bailleur.id));
}

/** Un seul bailleur du projet s’ouvre déjà choisi. Plusieurs : aucun prérempli. */
export function idBailleurSiUnique(bailleurs: { id: string }[]): string {
  return bailleurs.length === 1 ? String(bailleurs[0]?.id || "") : "";
}

export function codesBailleursProjet(
  axes: AxeLite[],
  liens: LienProjetBailleur[] | null,
  projetId: string
): string {
  if (!liens) return "—";
  const ids = new Set(idsBailleursDuProjet(liens, projetId));
  const codes = axes
    .filter((axe) => ids.has(axe.id))
    .map((axe) => axe.code);
  return codes.join(", ") || "aucun";
}

export function messageProjetSansBailleur() {
  return "Ce projet n’a aucun bailleur. Un projet sans bailleur n’est pas opérationnel : aucune écriture n’y est acceptée.";
}
