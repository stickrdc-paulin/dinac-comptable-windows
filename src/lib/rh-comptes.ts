/** Paramètres comptes RH (trésorerie salaires, charge, salaires à payer). */

export const RH_COMPTE_CLES = [
  "compte_tresorerie_salaires",
  "compte_charge_salaires",
  "compte_salaires_a_payer",
] as const;

export type RhCompteCle = (typeof RH_COMPTE_CLES)[number];

export const RH_COMPTE_LABELS: Record<RhCompteCle, string> = {
  compte_tresorerie_salaires: "Compte trésorerie salaires",
  compte_charge_salaires: "Compte de charge salaires",
  compte_salaires_a_payer: "Compte salaires à payer",
};

export type RhComptesParams = {
  compteTresorerieSalairesId: string | null;
  compteChargeSalairesId: string | null;
  compteSalairesAPayerId: string | null;
};

export function buildRhComptesFromParams(
  rows: { cle: string; valeur_texte?: string | null }[]
): RhComptesParams {
  const map = new Map(
    rows.map((r) => [r.cle, r.valeur_texte ? String(r.valeur_texte).trim() : ""])
  );
  const pick = (cle: RhCompteCle) => {
    const v = map.get(cle) || "";
    return v || null;
  };
  return {
    compteTresorerieSalairesId: pick("compte_tresorerie_salaires"),
    compteChargeSalairesId: pick("compte_charge_salaires"),
    compteSalairesAPayerId: pick("compte_salaires_a_payer"),
  };
}

export function isRhCompteCle(v: string): v is RhCompteCle {
  return (RH_COMPTE_CLES as readonly string[]).includes(v);
}
