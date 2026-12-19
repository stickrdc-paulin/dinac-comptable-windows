/**
 * Ancienne migration 701/751 → 462.
 * Désactivée en 0.1.12 : toute écriture future passe par le journal unique
 * (Saisie d’écritures / POST /api/ecritures / sync de la même saisie).
 */
console.error(
  "Écriture refusée : toutes les pièces passent par Saisie d’écritures (journal unique). Ce script de migration ne poste plus."
);
process.exit(1);
