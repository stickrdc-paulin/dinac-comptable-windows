-- Type budgétaire déduit du compte OHADA / SYCEBNL.
-- Les montants ne changent pas. Les écritures ne changent pas.
-- 164 et les autres fonds du plan deviennent Ressource.
-- 401, 467 et la classe 5 restent sans type : contrepartie ou trésorerie.

UPDATE budget_lignes
SET type_ligne = 'ressource'
WHERE compte_prefixe ~ '^7'
   OR compte_prefixe ~ '^(101|161|162|163|164|165|462|463|464)';

UPDATE budget_lignes
SET type_ligne = 'depense'
WHERE compte_prefixe ~ '^[268]';

UPDATE budget_lignes
SET type_ligne = NULL
WHERE type_ligne IS NOT NULL
  AND compte_prefixe !~ '^7'
  AND compte_prefixe !~ '^(101|161|162|163|164|165|462|463|464)'
  AND compte_prefixe !~ '^[268]';
