/**
 * Publie l'APK sur GitHub Releases (stickrdc-paulin/dinac-comptable-android).
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, "..");
const OWNER = "stickrdc-paulin";
const REPO = "dinac-comptable-android";

const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const version = pkg.version;
const tag = `v${version}`;
const releaseDir = path.join(root, "release");
const apkVersioned = path.join(releaseDir, `DINAC-Comptable-${version}.apk`);
const apkStable = path.join(releaseDir, "DINAC-Comptable.apk");

const ghCandidates = [
  process.env.GH_BIN,
  "E:\\STICKHOSTING\\.tools\\gh\\gh.exe",
  "gh",
].filter(Boolean);

function findGh() {
  for (const c of ghCandidates) {
    try {
      execFileSync(c, ["--version"], { stdio: "ignore" });
      return c;
    } catch {
      /* next */
    }
  }
  throw new Error("gh CLI introuvable");
}

function gh(bin, args, opts = {}) {
  return execFileSync(bin, args, {
    encoding: "utf8",
    stdio: opts.stdio || ["ignore", "pipe", "pipe"],
    env: process.env,
  });
}

if (!fs.existsSync(apkVersioned)) {
  console.error("MANQUANT:", apkVersioned, "— npm run apk d’abord");
  process.exit(1);
}
if (!fs.existsSync(apkStable)) fs.copyFileSync(apkVersioned, apkStable);

const ghBin = findGh();

try {
  gh(ghBin, ["repo", "view", `${OWNER}/${REPO}`, "--json", "name"]);
} catch {
  gh(ghBin, [
    "repo",
    "create",
    `${OWNER}/${REPO}`,
    "--public",
    "--description",
    "DINAC Comptable Android — APK (STICK RDC SARLU). Releases only.",
    "--clone=false",
  ]);
}

// GitHub refuse les Releases sur un dépôt complètement vide
try {
  gh(ghBin, ["api", `repos/${OWNER}/${REPO}/commits?per_page=1`], {
    stdio: "ignore",
  });
} catch {
  console.log("Repo vide — seed README via API");
  const readme = `# DINAC Comptable Android\n\nAPK Releases — STICK RDC SARLU.\n`;
  const b64 = Buffer.from(readme, "utf8").toString("base64");
  gh(ghBin, [
    "api",
    "-X",
    "PUT",
    `repos/${OWNER}/${REPO}/contents/README.md`,
    "-f",
    "message=docs: seed README",
    "-f",
    `content=${b64}`,
  ]);
}

try {
  gh(ghBin, ["release", "view", tag, "--repo", `${OWNER}/${REPO}`], {
    stdio: "ignore",
  });
  gh(ghBin, ["release", "delete", tag, "--repo", `${OWNER}/${REPO}`, "--yes"]);
} catch {
  /* new */
}

const notesFile = path.join(releaseDir, `_notes-${version}.md`);
fs.writeFileSync(
  notesFile,
  `DINAC Comptable Android ${version}

Aligné sur le web 0.1.55 (https://dinac.stickrdc.cd).

- Si le chargement des échéances échoue, l’écran d’états ne relance plus la même demande en boucle
- États de suivi : l’âge part de la date d’échéance lorsqu’une échéance ouverte est liée à l’écriture, sinon de la date d’écriture
- L’échéancier et la balance âgée laissent de côté les remises à zéro de trésorerie
- Saisie assistée : le brouillard montre la pièce jointe ou le motif d’absence
- Une extourne se prépare sur le web et n’entre dans les livres qu’après validation
- Lettrage des comptes, relances et clôture d’exercice restent disponibles
- Journaux affichés avec les codes ET, ST, OI, OD et AN
- CDF et USD restent séparés. L’écran de clôture n’écrit rien sans confirmation
- Sync automatique, statut Connecté / Hors ligne
- Version installée visible, vérification manuelle des mises à jour
- APK de mise à jour retiré après installation

Éditeur : STICK RDC SARLU · https://stickrdc.cd
`,
  "utf8"
);

gh(
  ghBin,
  [
    "release",
    "create",
    tag,
    apkVersioned,
    apkStable,
    "--repo",
    `${OWNER}/${REPO}`,
    "--title",
    `DINAC Comptable Android ${version}`,
    "--notes-file",
    notesFile,
  ],
  { stdio: "inherit" }
);

console.log(
  "OK",
  `https://github.com/${OWNER}/${REPO}/releases/latest/download/DINAC-Comptable.apk`
);
