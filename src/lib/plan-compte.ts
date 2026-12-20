/** Gestes du plan comptable : nature, report, lettrage. Référentiel SYCEBNL. */

export function reportCompte(classe: number) {
  return classe >= 1 && classe <= 5 ? "Oui" : "Non";
}

export function lettrableCompte(classe: number) {
  return classe === 4 ? "Oui" : "Non";
}

export function natureCompte(numero: string, classe: number, typeCompte?: string) {
  const n = String(numero || "").replace(/\D/g, "");
  if (n.startsWith("40") || n.startsWith("481")) return "Fournisseur";
  if (n.startsWith("41")) return "Client";
  if (n.startsWith("42")) return "Personnel";
  if (n.startsWith("52")) return "Banque";
  if (n.startsWith("53") || n.startsWith("57")) return "Caisse";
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
