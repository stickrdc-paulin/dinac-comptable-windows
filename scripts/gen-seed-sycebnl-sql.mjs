import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, "..", "..", "dinac-referentiel-sycebnl");
const out = path.join(__dirname, "tmp-seed-sycebnl.sql");

const profil = JSON.parse(fs.readFileSync(path.join(root, "profil.defaults.json"), "utf8"));
const plan = JSON.parse(fs.readFileSync(path.join(root, "plan-smt-projet.json"), "utf8"));
const journaux = JSON.parse(fs.readFileSync(path.join(root, "journaux.json"), "utf8"));
const axes = JSON.parse(fs.readFileSync(path.join(root, "axes.defaults.json"), "utf8"));

const esc = (s) => String(s ?? "").replace(/'/g, "''");
const lines = [];
lines.push("BEGIN;");
lines.push(
  "INSERT INTO exercices (code, libelle, date_debut, date_fin) SELECT '2026','Exercice 2026','2026-01-01','2026-12-31' WHERE NOT EXISTS (SELECT 1 FROM exercices WHERE code = '2026');"
);
for (const j of journaux.journaux) {
  lines.push(
    `INSERT INTO journaux (code, libelle, type_journal) VALUES ('${esc(j.code)}','${esc(j.libelle)}','${esc(j.type_journal)}') ON CONFLICT (code) DO UPDATE SET libelle=EXCLUDED.libelle, type_journal=EXCLUDED.type_journal;`
  );
}
const adminSub =
  "(SELECT id FROM utilisateurs WHERE role='administrateur' AND actif=TRUE ORDER BY cree_le NULLS LAST LIMIT 1)";
const nums = plan.comptes.map((c) => `'${esc(c.numero)}'`).join(",");
for (const c of plan.comptes) {
  const aut = c.autorise_saisie === false ? "FALSE" : "TRUE";
  lines.push(
    `INSERT INTO comptes (numero, libelle, classe, type_compte, sens_solde, cree_par, referentiel, autorise_saisie, compte_systeme) VALUES ('${esc(c.numero)}','${esc(c.libelle)}',${c.classe},'${esc(c.type_compte)}','${esc(c.sens_solde)}',${adminSub},'SYCEBNL',${aut},TRUE) ON CONFLICT (numero) DO UPDATE SET libelle=EXCLUDED.libelle, classe=EXCLUDED.classe, type_compte=EXCLUDED.type_compte, sens_solde=EXCLUDED.sens_solde, referentiel='SYCEBNL', autorise_saisie=EXCLUDED.autorise_saisie, compte_systeme=TRUE, actif=TRUE, modifie_le=NOW();`
  );
}
lines.push(
  `UPDATE comptes SET autorise_saisie=FALSE, modifie_le=NOW() WHERE numero <> ALL(ARRAY[${nums}]::text[]);`
);
lines.push(`INSERT INTO organisation_profil (referentiel, type_entite, regime, libelle, code_projet, bailleur_defaut, devise, notes)
SELECT '${esc(profil.referentiel)}','${esc(profil.type_entite)}','${esc(profil.regime)}','${esc(profil.libelle)}','${esc(profil.code_projet)}','${esc(profil.bailleur_defaut)}','${esc(profil.devise)}','${esc(profil.notes)}'
WHERE NOT EXISTS (SELECT 1 FROM organisation_profil);
UPDATE organisation_profil SET referentiel='${esc(profil.referentiel)}', type_entite='${esc(profil.type_entite)}', regime='${esc(profil.regime)}', libelle='${esc(profil.libelle)}', code_projet='${esc(profil.code_projet)}', bailleur_defaut='${esc(profil.bailleur_defaut)}', devise='${esc(profil.devise)}', notes='${esc(profil.notes)}', modifie_le=NOW();`);
for (const a of axes.axes) {
  lines.push(
    `INSERT INTO axes_analytiques (code, libelle, type_axe) VALUES ('${esc(a.code)}','${esc(a.libelle)}','${esc(a.type_axe)}') ON CONFLICT (code) DO UPDATE SET libelle=EXCLUDED.libelle, type_axe=EXCLUDED.type_axe, actif=TRUE;`
  );
}
lines.push("COMMIT;");
fs.writeFileSync(out, lines.join("\n") + "\n");
console.log("WROTE", out, "lines", lines.length);
