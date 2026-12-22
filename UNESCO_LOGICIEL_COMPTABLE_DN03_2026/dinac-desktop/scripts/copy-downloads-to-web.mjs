/**
 * Met à jour public/downloads/ avec un index léger pointant vers GitHub Releases.
 * Ne copie plus l’EXE (~90 Mo) sur Verpex.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const desktopRoot = path.join(__dirname, "..");
const webDownloads = path.join(
  desktopRoot,
  "..",
  "dinac-comptable",
  "public",
  "downloads"
);

const OWNER = "stickrdc-paulin";
const REPO = "dinac-comptable-windows";
const stableName = "DINAC-Comptable-Setup.exe";

const pkg = JSON.parse(
  fs.readFileSync(path.join(desktopRoot, "package.json"), "utf8")
);
const version = pkg.version;

const githubLatest = `https://github.com/${OWNER}/${REPO}/releases/latest`;
/** Toujours latest — pas de numéro de version figé dans les CTA site. */
const githubSetup = `${githubLatest}/download/${stableName}`;
const githubYml = `${githubLatest}/download/latest.yml`;
const githubVersioned = githubSetup;

fs.mkdirSync(webDownloads, { recursive: true });

// Supprimer les gros binaires locaux s’ils trainent
for (const name of [
  stableName,
  `${stableName}.blockmap`,
  `DINAC-Comptable-Setup-${version}.exe`,
  `DINAC-Comptable-Setup-${version}.exe.blockmap`,
]) {
  const p = path.join(webDownloads, name);
  if (fs.existsSync(p) && fs.statSync(p).size > 1024 * 1024) {
    fs.unlinkSync(p);
    console.log("Supprimé (alléger):", name);
  }
}

const index = {
  version,
  updated_at: new Date().toISOString(),
  provider: "github",
  owner: OWNER,
  repo: REPO,
  setup: githubSetup,
  setup_stable: githubSetup,
  setup_versioned: githubVersioned,
  latest_yml: githubYml,
  releases: githubLatest,
  feed: `https://github.com/${OWNER}/${REPO}`,
  note_fr:
    "Installateur et mises à jour hébergés sur GitHub Releases. Sans certificat EV, SmartScreen peut afficher « éditeur inconnu » malgré métadonnées STICK RDC SARLU.",
};
fs.writeFileSync(
  path.join(webDownloads, "index.json"),
  JSON.stringify(index, null, 2),
  "utf8"
);

const redirectHtml = `<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="utf-8" />
  <meta http-equiv="refresh" content="0;url=${githubSetup}" />
  <title>DINAC Comptable — téléchargement</title>
  <link rel="canonical" href="${githubSetup}" />
</head>
<body>
  <p>Redirection vers GitHub Releases…</p>
  <p><a href="${githubSetup}">Télécharger DINAC Comptable</a></p>
  <p><a href="${githubLatest}">Toutes les versions</a></p>
</body>
</html>
`;
fs.writeFileSync(path.join(webDownloads, "index.html"), redirectHtml, "utf8");

// Stub latest.yml : les clients 0.1.2 (feed Verpex) sont informés via note ;
// les nouveaux builds utilisent le provider GitHub natif.
const stubYml = `# Déplacé vers GitHub Releases — ne pas héberger l'EXE ici.
# ${githubYml}
version: ${version}
path: ${githubSetup}
`;
fs.writeFileSync(path.join(webDownloads, "latest.yml"), stubYml, "utf8");

const readme = `DINAC Comptable Windows
=======================

Les installateurs ne sont plus hébergés sur ce serveur (quota Verpex).

Téléchargement : ${githubSetup}
Releases       : ${githubLatest}

Éditeur : STICK RDC SARLU (stickrdc.cd)
SmartScreen : sans certificat EV Code Signing, Windows affiche « éditeur inconnu »
malgré les métadonnées éditeur. Contournement : Informations complémentaires → Exécuter quand même.
`;
fs.writeFileSync(path.join(webDownloads, "README.txt"), readme, "utf8");

console.log(`Index léger v${version} → GitHub ${OWNER}/${REPO}`);
console.log(githubSetup);
