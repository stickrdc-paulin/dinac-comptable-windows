import { query } from "./db";
import { ensureSycebnlSchema } from "./ensure-sycebnl-schema";
import { getAxeById } from "./axes";
import {
  dateJourLubumbashi,
  refusProrogation,
} from "./projet-periode";

export type ProrogationProjet = {
  id: string;
  axe_projet_id: string;
  ancienne_date_fin: string;
  nouvelle_date_fin: string;
  motif: string;
  utilisateur_id: string | null;
  utilisateur_nom: string | null;
  cree_le: string;
};

export async function listProrogationsProjet(
  axeProjetId?: string | null
): Promise<ProrogationProjet[]> {
  await ensureSycebnlSchema();
  const res = await query<ProrogationProjet>(
    `SELECT p.id, p.axe_projet_id,
            p.ancienne_date_fin::text, p.nouvelle_date_fin::text,
            p.motif, p.utilisateur_id,
            u.nom_complet AS utilisateur_nom,
            p.cree_le::text
     FROM projet_prorogations p
     LEFT JOIN utilisateurs u ON u.id = p.utilisateur_id
     WHERE ($1::uuid IS NULL OR p.axe_projet_id = $1)
     ORDER BY p.cree_le`,
    [axeProjetId || null]
  );
  return res.rows;
}

export async function prorogerProjet(opts: {
  axeProjetId: string;
  nouvelleDateFin: string;
  motif: string;
  utilisateurId: string;
}) {
  await ensureSycebnlSchema();
  const projet = await getAxeById(opts.axeProjetId);
  if (!projet || projet.type_axe !== "projet") {
    throw new Error("AXE_INTROUVABLE");
  }
  const refus = refusProrogation({
    projet: {
      code: projet.code,
      dateOuverture: projet.date_ouverture,
      dateDebutPreparation: projet.date_debut_preparation,
      dateDebutExecution: projet.date_debut_execution,
      dateFin: projet.date_fin,
      clos: projet.clos,
    },
    nouvelleDateFin: opts.nouvelleDateFin,
    motif: opts.motif,
    aujourdhui: dateJourLubumbashi(),
  });
  if (refus) throw new Error(refus);

  const ancienne = String(projet.date_fin);
  await query(
    `UPDATE axes_analytiques
     SET date_fin = $2::date
     WHERE id = $1 AND type_axe = 'projet' AND COALESCE(clos, FALSE) = FALSE`,
    [projet.id, opts.nouvelleDateFin]
  );
  await query(
    `INSERT INTO projet_prorogations
       (axe_projet_id, ancienne_date_fin, nouvelle_date_fin, motif, utilisateur_id)
     VALUES ($1, $2::date, $3::date, $4, $5)`,
    [
      projet.id,
      ancienne,
      opts.nouvelleDateFin,
      String(opts.motif).trim(),
      opts.utilisateurId,
    ]
  );
  await query(
    `INSERT INTO journal_audit (utilisateur_id, action, entite, entite_id, detail)
     VALUES ($1, 'prorogation', 'axe_analytique', $2, $3::jsonb)`,
    [
      opts.utilisateurId,
      projet.id,
      JSON.stringify({
        code: projet.code,
        ancienne_date_fin: ancienne,
        nouvelle_date_fin: opts.nouvelleDateFin,
        motif: String(opts.motif).trim(),
        date_ouverture: projet.date_ouverture,
      }),
    ]
  );
  return getAxeById(projet.id);
}
