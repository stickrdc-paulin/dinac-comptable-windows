-- Reclass Stick-safe 701/751 → 462 (tout en admin ; RATIO_INVEST=0)
-- Historique conservé ; axes repris de la dernière ligne crédit source.
-- Idempotent via pièce MIG-SYCEBNL-*

DO $$
DECLARE
  v_exercice uuid;
  v_exercice_code text;
  v_date date;
  v_od uuid;
  v_user uuid;
  v_src text;
  v_src_id uuid;
  v_462 uuid;
  v_702 uuid;
  v_net numeric(18,2);
  v_num int;
  v_ecriture uuid;
  v_piece text;
  v_axe_projet uuid;
  v_axe_fonds uuid;
  v_axe_bailleur uuid;
  v_charges numeric(18,2);
  v_dispo462 numeric(18,2);
  v_deja702 numeric(18,2);
  v_besoin numeric(18,2);
BEGIN
  SELECT id, code,
         CASE
           WHEN CURRENT_DATE BETWEEN date_debut AND date_fin THEN CURRENT_DATE
           ELSE date_fin
         END
    INTO v_exercice, v_exercice_code, v_date
  FROM exercices
  WHERE cloture = FALSE
  ORDER BY date_debut DESC
  LIMIT 1;

  IF v_exercice IS NULL THEN
    RAISE EXCEPTION 'AUCUN_EXERCICE';
  END IF;

  SELECT id INTO v_od FROM journaux WHERE code = 'OD' LIMIT 1;
  IF v_od IS NULL THEN
    RAISE EXCEPTION 'JOURNAL_OD_MANQUANT';
  END IF;

  SELECT id INTO v_user
  FROM utilisateurs
  WHERE role = 'administrateur' AND actif = TRUE
  ORDER BY cree_le NULLS LAST
  LIMIT 1;

  SELECT id INTO v_462 FROM comptes WHERE numero = '462000' AND actif LIMIT 1;
  SELECT id INTO v_702 FROM comptes WHERE numero = '702000' AND actif LIMIT 1;
  IF v_462 IS NULL OR v_702 IS NULL THEN
    RAISE EXCEPTION 'COMPTES_462_702_MANQUANTS';
  END IF;

  FOREACH v_src IN ARRAY ARRAY['701000', '751000']
  LOOP
    SELECT id INTO v_src_id FROM comptes WHERE numero = v_src LIMIT 1;
    IF v_src_id IS NULL THEN
      CONTINUE;
    END IF;

    SELECT ROUND(COALESCE(SUM(
             ROUND(l.credit * COALESCE(NULLIF(l.taux_cdf, 0), 1), 2) -
             ROUND(l.debit * COALESCE(NULLIF(l.taux_cdf, 0), 1), 2)
           ), 0)::numeric, 2)
      INTO v_net
    FROM lignes_ecriture l
    JOIN ecritures e ON e.id = l.ecriture_id
    WHERE l.compte_id = v_src_id AND e.exercice_id = v_exercice;

    IF COALESCE(v_net, 0) <= 0.009 THEN
      RAISE NOTICE 'skip % net=%', v_src, v_net;
      CONTINUE;
    END IF;

    v_piece := 'MIG-SYCEBNL-' || v_src || '-' || v_exercice_code;
    IF EXISTS (SELECT 1 FROM ecritures WHERE piece = v_piece) THEN
      RAISE NOTICE 'already %', v_piece;
      CONTINUE;
    END IF;

    SELECT l.axe_projet_id, l.axe_fonds_id, l.axe_bailleur_id
      INTO v_axe_projet, v_axe_fonds, v_axe_bailleur
    FROM lignes_ecriture l
    JOIN ecritures e ON e.id = l.ecriture_id
    WHERE l.compte_id = v_src_id AND e.exercice_id = v_exercice AND l.credit > 0
    ORDER BY e.date_ecriture DESC, l.id DESC
    LIMIT 1;

    SELECT COALESCE(MAX(numero), 0) + 1 INTO v_num
    FROM ecritures WHERE exercice_id = v_exercice AND journal_id = v_od;

    INSERT INTO ecritures (
      exercice_id, journal_id, numero, date_ecriture, piece, libelle, cree_par,
      piece_justifiee_absence, motif_absence_piece
    ) VALUES (
      v_exercice, v_od, v_num, v_date, v_piece,
      'Reclass SYCEBNL officiel ' || v_src || ' → 462 (App. 8)',
      v_user, TRUE,
      'Migration plan officiel 162/462 — historique 701/751 conservé'
    ) RETURNING id INTO v_ecriture;

    INSERT INTO lignes_ecriture (
      ecriture_id, compte_id, libelle, debit, credit,
      axe_projet_id, axe_fonds_id, axe_bailleur_id, devise, taux_cdf
    ) VALUES (
      v_ecriture, v_src_id, 'Reclass débit ' || v_src, v_net, 0,
      v_axe_projet, v_axe_fonds, v_axe_bailleur, 'CDF', 1
    );

    INSERT INTO lignes_ecriture (
      ecriture_id, compte_id, libelle, debit, credit,
      axe_projet_id, axe_fonds_id, axe_bailleur_id, devise, taux_cdf
    ) VALUES (
      v_ecriture, v_462, 'Reclass crédit 462000', 0, v_net,
      v_axe_projet, v_axe_fonds, v_axe_bailleur, 'CDF', 1
    );

    IF NOT verifier_equilibre_ecriture(v_ecriture) THEN
      RAISE EXCEPTION 'EQUILIBRE_KO %', v_piece;
    END IF;

    RAISE NOTICE 'reclass % net=% piece=%', v_src, v_net, v_piece;
  END LOOP;

  -- Neutralisation 462→702 pour charges déjà saisies
  SELECT ROUND(COALESCE(SUM(
           ROUND(l.debit * COALESCE(NULLIF(l.taux_cdf, 0), 1), 2) -
           ROUND(l.credit * COALESCE(NULLIF(l.taux_cdf, 0), 1), 2)
         ), 0)::numeric, 2)
    INTO v_charges
  FROM lignes_ecriture l
  JOIN ecritures e ON e.id = l.ecriture_id
  JOIN comptes c ON c.id = l.compte_id
  WHERE e.exercice_id = v_exercice AND c.classe = 6
    AND c.numero NOT LIKE '68%' AND c.numero NOT LIKE '69%';

  SELECT ROUND(COALESCE(SUM(l.credit - l.debit), 0)::numeric, 2)
    INTO v_dispo462
  FROM lignes_ecriture l
  JOIN ecritures e ON e.id = l.ecriture_id
  WHERE l.compte_id = v_462 AND e.exercice_id = v_exercice;

  SELECT ROUND(COALESCE(SUM(l.credit - l.debit), 0)::numeric, 2)
    INTO v_deja702
  FROM lignes_ecriture l
  JOIN ecritures e ON e.id = l.ecriture_id
  WHERE l.compte_id = v_702 AND e.exercice_id = v_exercice;

  v_besoin := LEAST(GREATEST(COALESCE(v_charges,0) - COALESCE(v_deja702,0), 0), GREATEST(COALESCE(v_dispo462,0), 0));
  v_piece := 'MIG-SYCEBNL-N702-' || v_exercice_code;

  IF v_besoin > 0.009 AND NOT EXISTS (SELECT 1 FROM ecritures WHERE piece = v_piece) THEN
    SELECT COALESCE(MAX(numero), 0) + 1 INTO v_num
    FROM ecritures WHERE exercice_id = v_exercice AND journal_id = v_od;

    INSERT INTO ecritures (
      exercice_id, journal_id, numero, date_ecriture, piece, libelle, cree_par,
      piece_justifiee_absence, motif_absence_piece
    ) VALUES (
      v_exercice, v_od, v_num, v_date, v_piece,
      'Neutralisation App. 8 post-migration (462→702)',
      v_user, TRUE,
      'Migration — rattrapage quote-part fonds admin'
    ) RETURNING id INTO v_ecriture;

    INSERT INTO lignes_ecriture (
      ecriture_id, compte_id, libelle, debit, credit, devise, taux_cdf
    ) VALUES
      (v_ecriture, v_462, 'Quote-part fonds admin', v_besoin, 0, 'CDF', 1),
      (v_ecriture, v_702, 'Quote-part fonds admin', 0, v_besoin, 'CDF', 1);

    IF NOT verifier_equilibre_ecriture(v_ecriture) THEN
      RAISE EXCEPTION 'EQUILIBRE_KO %', v_piece;
    END IF;

    RAISE NOTICE 'neutralise 462→702 montant=%', v_besoin;
  ELSE
    RAISE NOTICE 'skip N702 besoin=% deja702=% charges=%', v_besoin, v_deja702, v_charges;
  END IF;
END $$;
