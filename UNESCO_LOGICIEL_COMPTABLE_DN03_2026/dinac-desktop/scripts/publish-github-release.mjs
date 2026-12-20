/**
 * Publie l'installeur NSIS sur GitHub Releases (stickrdc-paulin/dinac-comptable-windows).
 * Prérequis : GH_TOKEN (ou gh auth login) + artefacts dans release/
 *
 * Assets attendus par electron-updater (provider github) :
 *   - DINAC-Comptable-Setup-<version>.exe
 *   - DINAC-Comptable-Setup-<version>.exe.blockmap
 *   - latest.yml
 * + alias DINAC-Comptable-Setup.exe (= dernière Release, canal site / CTA)
 */
import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, "..");
const releaseDir = path.join(root, "release");
const OWNER = "stickrdc-paulin";
const REPO = "dinac-comptable-windows";
const TAG_PREFIX = "v";

const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const version = pkg.version;
const tag = `${TAG_PREFIX}${version}`;
const setupName = `DINAC-Comptable-Setup-${version}.exe`;
const setupPath = path.join(releaseDir, setupName);
const blockPath = path.join(releaseDir, `${setupName}.blockmap`);
const stableName = "DINAC-Comptable-Setup.exe";

const ghCandidates = [
  process.env.GH_BIN,
  path.join(root, "..", "..", ".tools", "gh", "gh.exe"),
  "E:\\STICKHOSTING\\.tools\\gh\\gh.exe",
  "gh",
].filter(Boolean);

function findGh() {
  for (const c of ghCandidates) {
    try {
      execFileSync(c, ["--version"], { stdio: "ignore" });
      return c;
    } catch {
      /* try next */
    }
  }
  throw new Error("gh CLI introuvable — installer ou définir GH_BIN");
}

function gh(ghBin, args, opts = {}) {
  return execFileSync(ghBin, args, {
    encoding: "utf8",
    stdio: opts.stdio || ["ignore", "pipe", "pipe"],
    env: process.env,
  });
}

function sha512File(file) {
  const buf = fs.readFileSync(file);
  return crypto.createHash("sha512").update(buf).digest("base64");
}

function ensureLatestYml() {
  const size = fs.statSync(setupPath).size;
  const sha512 = sha512File(setupPath);
  const yml = `version: ${version}
files:
  - url: ${setupName}
    sha512: ${sha512}
    size: ${size}
path: ${setupName}
sha512: ${sha512}
releaseDate: '${new Date().toISOString()}'
`;
  const ymlPath = path.join(releaseDir, "latest.yml");
  fs.writeFileSync(ymlPath, yml, "utf8");
  return ymlPath;
}

function main() {
  if (!fs.existsSync(setupPath)) {
    console.error("MANQUANT:", setupPath, "— lancer npm run dist d’abord");
    process.exit(1);
  }

  const ghBin = findGh();
  console.log("gh:", ghBin);
  console.log("version:", version, "tag:", tag);

  // Repo public (crée si absent)
  try {
    gh(ghBin, ["repo", "view", `${OWNER}/${REPO}`, "--json", "name"]);
    console.log("Repo OK:", `${OWNER}/${REPO}`);
  } catch {
    console.log("Création repo", `${OWNER}/${REPO}`);
    gh(ghBin, [
      "repo",
      "create",
      `${OWNER}/${REPO}`,
      "--public",
      "--description",
      "DINAC Comptable Windows — installateurs (STICK RDC SARLU). Releases only.",
      "--clone=false",
    ]);
  }

  // README minimal via API si repo vide
  try {
    gh(ghBin, ["api", `repos/${OWNER}/${REPO}/readme`], { stdio: "ignore" });
  } catch {
    const readme = `# DINAC Comptable — Windows

Installateurs NSIS publiés par **STICK RDC SARLU** (\`stickrdc.cd\`).

- Téléchargement (toujours latest) : [DINAC-Comptable-Setup.exe](https://github.com/${OWNER}/${REPO}/releases/latest/download/${stableName})
- Site métier : https://dinac.stickrdc.cd

## SmartScreen

Sans certificat **EV Code Signing**, Windows affiche **éditeur inconnu** malgré les métadonnées éditeur STICK RDC SARLU. Contournement : Informations complémentaires → Exécuter quand même.
`;
    const b64 = Buffer.from(readme, "utf8").toString("base64");
    gh(ghBin, [
      "api",
      "-X",
      "PUT",
      `repos/${OWNER}/${REPO}/contents/README.md`,
      "-f",
      `message=docs: README releases DINAC Windows`,
      "-f",
      `content=${b64}`,
    ]);
  }

  const ymlPath = ensureLatestYml();
  const stablePath = path.join(releaseDir, stableName);
  fs.copyFileSync(setupPath, stablePath);

  const files = [setupPath, ymlPath, stablePath];
  if (fs.existsSync(blockPath)) files.push(blockPath);

  // Supprimer release existante même tag (re-publish)
  try {
    gh(ghBin, ["release", "view", tag, "--repo", `${OWNER}/${REPO}`], {
      stdio: "ignore",
    });
    console.log("Suppression release existante", tag);
    gh(ghBin, ["release", "delete", tag, "--repo", `${OWNER}/${REPO}`, "--yes"]);
  } catch {
    /* pas encore de release */
  }

  const notes = `DINAC Comptable Windows ${version}

Aligné sur le web 0.1.55 (https://dinac.stickrdc.cd).

- Si le chargement des échéances échoue, l’écran d’états ne relance plus la même demande en boucle
- États de suivi : l’âge part de la date d’échéance lorsqu’une échéance ouverte est liée à l’écriture, sinon de la date d’écriture
- L’échéancier et la balance âgée laissent de côté les remises à zéro de trésorerie
- Saisie assistée : le brouillard montre la pièce jointe ou le motif d’absence
- Une extourne se prépare sur le web et n’entre dans les livres qu’après validation
- Lettrage des comptes, relances et clôture d’exercice restent disponibles
- Le compte Lecteur ouvre l’écran sans s’arrêter sur le bouton Importer, réservé aux rôles qui écrivent
- Journaux affichés avec les codes ET, ST, OI, OD et AN
- CDF et USD restent séparés. L’écran de clôture n’écrit rien sans confirmation
- Sync automatique, statut Connecté / Hors ligne
- Version installée visible, vérification manuelle des mises à jour

Éditeur : STICK RDC SARLU · https://stickrdc.cd
Feed autoupdate : GitHub Releases (ce dépôt)

SmartScreen : sans certificat EV, Windows peut afficher « éditeur inconnu ». Utiliser Informations complémentaires → Exécuter quand même.
`;
  const notesFile = path.join(releaseDir, `_release-notes-${version}.md`);
  fs.writeFileSync(notesFile, notes, "utf8");

  // Créer la release sans assets, puis upload un par un (évite timeout 408 sur gros EXE)
  const createArgs = [
    "release",
    "create",
    tag,
    "--repo",
    `${OWNER}/${REPO}`,
    "--title",
    `DINAC Comptable ${version}`,
    "--notes-file",
    notesFile,
  ];
  console.log("Création release", tag);
  gh(ghBin, createArgs, { stdio: "inherit" });

  function uploadOne(file, tries = 3) {
    const name = path.basename(file);
    for (let i = 1; i <= tries; i++) {
      try {
        console.log(`Upload ${name} (essai ${i}/${tries})…`);
        gh(
          ghBin,
          [
            "release",
            "upload",
            tag,
            file,
            "--repo",
            `${OWNER}/${REPO}`,
            "--clobber",
          ],
          { stdio: "inherit" }
        );
        console.log("OK", name);
        return;
      } catch (e) {
        console.warn(`Échec ${name}:`, e instanceof Error ? e.message : e);
        if (i === tries) throw e;
      }
    }
  }

  // Ordre : yml + blockmap d’abord, EXE versionné (feed updater), alias stable en dernier
  uploadOne(ymlPath);
  if (fs.existsSync(blockPath)) uploadOne(blockPath);
  uploadOne(setupPath);
  try {
    uploadOne(stablePath, 4);
  } catch {
    console.warn(
      "Alias stable non uploadé — l’updater utilise quand même",
      setupName,
      "via latest.yml"
    );
  }

  const latestSetup = `https://github.com/${OWNER}/${REPO}/releases/latest/download/${setupName}`;
  const latestYml = `https://github.com/${OWNER}/${REPO}/releases/latest/download/latest.yml`;
  console.log("OK release", tag);
  console.log("setup:", latestSetup);
  console.log("yml:", latestYml);
}

main();
